import { sectionsFor, barRatio } from './cards.js';
import { timeframe } from '../config.js';
import { segmentMinutes } from '../analyzers/volume.js';
import { icon } from './icons.js';
import { num, signed, usd, pct, btc, duration, clock, hhmm, tone, NA } from './format.js';
import { EVENT_LABELS } from '../store/events.js';
import { sectionBias } from '../engine/sectionBias.js';
import { sectionBrief } from './briefs.js';
import { MasterMeter } from './masterMeter.js'; // MASTER METER

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };

/** "24 hours", "6 hours", "45 minutes" for a span in seconds. */
const span = (sec) => (sec % 3600 === 0 ? `${sec / 3600} hours` : `${sec / 60} minutes`);

/**
 * One dashboard = one timeframe (H8, H4, H1 or M15). Four of them run side by side.
 *  root   the timeframe's dashboard body (cloned from the template in index.html)
 *  mini   its card in the title bar (price, change, timer, compact meter)
 *  chrome shared title-bar nodes (connection state, latency), written only while active
 *  market its TimeframeEngine; history its own HistoryStore
 * Only the active dashboard draws its cards, timeline and history; every dashboard keeps
 * its mini card and Master Meter up to date, so the minimised window shows all four.
 */
export class Dashboard {
  constructor(root, { market, history, tf = null, mini = null, chrome = null, active = true }) {
    this.tf = timeframe(tf ?? market?.tf);
    this.prefix = `${this.tf.id.toLowerCase()}-`;
    this.root = root;
    this.mini = mini;
    this.market = market;
    this.history = history;
    this.active = active;
    this.refs = {};
    this.cards = [];
    this.summaries = [];
    this.timelineKey = '';
    this.historyKey = '';
    this.snap = null; // last snapshot drawn, for the phone's floating window
    this.feed = { state: 'Connecting', stateTone: 'bear', live: false };
    for (const scope of [chrome, mini, root]) {
      scope?.querySelectorAll('[data-ref]').forEach((n) => { this.refs[n.dataset.ref] = n; });
    }
    this.#buildSections();
    this.master = new MasterMeter(this.refs.masterFull, this.refs.masterCompact, { tf: this.tf, idPrefix: this.prefix }); // MASTER METER
    this.#bind();
    // re-fit the briefs as soon as the panel is resized
    if (globalThis.ResizeObserver) {
      const observer = new ResizeObserver(() => this.summaries.forEach((item) => this.#fitBrief(item)));
      this.summaries.forEach((item) => observer.observe(item.rows.parentNode));
    }
  }

  /** Shows or hides this dashboard; the active one also owns the shared title-bar texts. */
  setActive(on) {
    this.active = on;
    this.root.hidden = !on;
    this.mini?.classList.toggle('active', on);
    this.historyKey = '';
    this.timelineKey = '';
    if (on) this.render();
  }

  #buildSections() {
    for (const section of sectionsFor(this.tf)) {
      const box = el('section', 'section');
      box.id = `${this.prefix}sec-${section.id}`;
      // everything below the header goes in `body`, which the title toggle hides
      const body = el('div', 'section-body');
      body.id = `${this.prefix}body-${section.id}`;
      box.append(this.#buildHeader(section, body.id), body);
      const grid = el('div', 'grid');
      // A pair left alone before a full-width row also takes the full width, so wide layouts have no holes.
      let run = [];
      const closeRun = () => { if (run.length % 2) run[run.length - 1].classList.add('wide'); run = []; };
      for (const defs of section.rows) {
        const row = el('div', defs.length === 1 ? 'row full' : 'row');
        if (defs.length === 1) closeRun(); else run.push(row);
        defs.forEach((def, i) => row.append(this.#buildCard(def, defs[1 - i])));
        grid.append(row);
      }
      closeRun();
      body.append(grid);
      if (section.id === 'volume') {
        body.append(el('h3', null, `Volume across the candle (${segmentMinutes(this.tf.sec / 60)}-minute blocks · green = taker buy)`));
        this.refs.segments = el('div', 'segments');
        body.append(this.refs.segments);
        body.append(el('h3', null, 'Heaviest price levels'));
        this.refs.levels = el('div', 'levels');
        body.append(this.refs.levels);
      }
      this.refs.sections.append(box);
    }
  }

  /** Title with open/close triangle, divider, and the Bull/Bear summary line. */
  #buildHeader(section, bodyId) {
    const head = el('div', 'summary');
    const title = el('h2');
    const toggle = el('button', 'section-toggle');
    toggle.type = 'button';
    toggle.dataset.toggle = bodyId;
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-controls', bodyId);
    // two halves, so a narrow screen can stack the title and leave room for the brief
    const words = section.title.split(' ');
    // only the two sections with long briefs need it
    const name = el('span', ['volume', 'momentum', 'flow', 'liquidity', 'structure', 'vwap'].includes(section.id) ? 'title-text stack' : 'title-text');
    name.append(el('span', null, words.slice(0, -1).join(' ')), ' ', el('span', null, words.at(-1)));
    toggle.append(name, el('i'));
    const brief = el('div', 'brief');
    const rows = el('div', 'brief-lines');
    rows.textContent = NA;
    brief.append(rows);
    title.append(toggle, brief);

    const line = el('div', 'summary-line');
    line.append(el('span', 'summary-total', 'Total:'));
    const side = (key, label) => {
      const part = el('div', `summary-side ${key}`);
      const meter = el('div', 'summary-meter');
      const fill = el('i');
      const value = el('b', null, NA);
      fill.style.setProperty('--p', '0');
      meter.append(fill, value);
      part.append(el('span', null, `${label}:`), meter);
      line.append(part);
      return { fill, value };
    };
    this.summaries.push({ id: section.id, bull: side('bull', 'Bull'), bear: side('bear', 'Bear'), rows, briefKey: '', fit: 1 });
    head.append(title, line);
    return head;
  }

  #renderSummary(item, s) {
    const bias = sectionBias(item.id, s);
    for (const key of ['bull', 'bear']) {
      const { fill, value } = item[key];
      set(value, bias ? `${bias[key]}%` : NA);
      const p = String(bias ? bias[key] / 100 : 0);
      if (fill.style.getPropertyValue('--p') !== p) fill.style.setProperty('--p', p);
    }
  }

  /** Text beside the title: the cards that are not part of the Bull/Bear total. */
  #renderBrief(item, s) {
    const rows = sectionBrief(item.id, s);
    const key = JSON.stringify(rows);
    if (key === item.briefKey) { this.#fitBrief(item); return; }
    item.briefKey = key;
    item.rows.replaceChildren(...rows.map((row) => {
      const line = el('span', 'brief-row');
      line.append(...row.map(([label, value, kind]) => {
        const part = el('span', `brief-${kind}`);
        part.append(el('small', null, label), value);
        return part;
      }));
      return line;
    }));
    this.#fitBrief(item);
  }

  /** Shrinks the brief font just enough for its widest row, so nothing gets clipped. */
  #fitBrief(item) {
    const room = item.rows.parentNode.clientWidth;
    const boxes = [...item.rows.children].map((row) => row.getBoundingClientRect());
    // one-line mode (mobile) must fit both rows side by side; otherwise only the widest row matters
    const oneLine = getComputedStyle(item.rows).flexWrap === 'nowrap';
    const widest = !boxes.length ? 0 : oneLine
      ? boxes[boxes.length - 1].right - boxes[0].left
      : Math.max(...boxes.map((box) => box.width));
    if (!room || !widest) return;
    const fit = Math.min(1, ((room - 1) * item.fit) / widest);
    // ignore tiny gains so the text doesn't pulse on every update
    if (fit > item.fit && fit - item.fit < 0.03 && fit < 1) return;
    if (Math.abs(fit - item.fit) < 0.005) return;
    item.fit = fit;
    item.rows.style.setProperty('--fit', fit.toFixed(3));
  }

  #buildCard(def, partner) {
    const node = el('div', `card${def.kind ? ` is-${def.kind}` : ''}`);
    node.dataset.tone = 'na';
    const face = el('div', 'face');
    const box = el('span', 'icon');
    box.innerHTML = icon(def.icon); // static markup from icons.js
    const subRow = el('small', 'sub');
    if (def.subIcon) {
      const mark = el('span', 'sub-icon');
      mark.innerHTML = icon(def.subIcon);
      subRow.append(mark);
    }
    const sub = el('span');
    subRow.append(sub);
    const value = el('b', 'value', NA);
    face.append(box, el('i', 'divider'), el('span', 'name', def.label), value, subRow);
    let fill = null;
    if (def.bar) {
      const track = el('span', 'meter');
      fill = el('i');
      track.append(fill);
      face.append(track);
    }
    node.append(face);
    this.cards.push({ def, partner, node, value, sub, fill });
    return node;
  }

  #renderCard(c, s) {
    const [value, kind, sub] = c.def.get(s);
    set(c.value, value);
    set(c.sub, sub ?? '');
    const state = value === NA ? 'na' : kind;
    if (c.node.dataset.tone !== state) c.node.dataset.tone = state;
    // lets CSS shrink long numbers instead of wrapping or clipping them
    const chars = String(Math.max(5, value.length));
    if (c.node.dataset.chars !== chars) {
      c.node.dataset.chars = chars;
      c.node.style.setProperty('--chars', chars);
    }
    if (c.fill) {
      const ratio = value === NA ? null : barRatio(c.def, c.partner, s);
      const width = `${((ratio ?? 0) * 100).toFixed(1)}%`;
      if (c.fill.style.width !== width) c.fill.style.width = width;
    }
  }

  #bind() {
    this.root.addEventListener('click', (e) => {
      const jump = e.target.closest('[data-jump]');
      if (jump) this.root.querySelector(`#${this.prefix}sec-${jump.dataset.jump}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      // the whole title line (brief included) opens and closes the section
      const toggle = e.target.closest('h2')?.querySelector('[data-toggle]');
      if (toggle) {
        const open = toggle.getAttribute('aria-expanded') !== 'true';
        toggle.setAttribute('aria-expanded', String(open));
        this.root.querySelector(`#${toggle.dataset.toggle}`).hidden = !open;
      }
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (action === 'export') this.#export();
      if (action === 'clear' && this.root.ownerDocument.defaultView.confirm(`Delete all saved ${this.tf.label} candle records?`)) {
        this.history.clear();
        this.historyKey = '';
        this.render();
      }
    });
  }

  #export() {
    const doc = this.root.ownerDocument;
    const url = URL.createObjectURL(new Blob([JSON.stringify(this.history.records, null, 2)], { type: 'application/json' }));
    const a = doc.createElement('a');
    a.href = url;
    a.download = `btc-${this.tf.id.toLowerCase()}-history.json`;
    doc.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  render() {
    const { market, refs } = this;
    const { status, session } = market;
    const stale = market.isStale();

    let state = 'Live', stateTone = 'bull';
    if (status.connection !== 'live') { state = status.connection === 'offline' ? 'Offline' : 'Connecting'; stateTone = 'bear'; }
    else if (!status.synced) { state = 'Syncing'; stateTone = 'warn'; }
    else if (stale) { state = 'Stale'; stateTone = 'warn'; }
    this.feed = { state, stateTone, live: state === 'Live' };
    if (this.active && refs.state) {
      set(refs.state, state);
      refs.state.dataset.tone = stateTone;
      set(refs.latency, status.latency == null || stale ? '— ms' : `${status.latency} ms`);
    }

    let warning = '';
    if (status.connection === 'offline') warning = 'Data source disconnected. Reconnecting… values below are frozen.';
    else if (status.error) warning = `Sync problem: ${status.error}. Retrying…`;
    else if (session && !status.synced) warning = 'Rebuilding the candle from exchange data…';
    else if (session && stale) warning = 'No new trades for several seconds. Data may be stale.';
    else if (session && session.bars && session.bars < (session.lastBarT - session.openTime) / 1000 - 5) {
      warning = 'Some seconds are missing from this candle. Metrics may be incomplete.';
    }
    set(refs.warning, warning);
    refs.warning.hidden = !warning;
    this.root.classList.toggle('is-stale', stale || !status.synced);
    this.mini?.classList.toggle('is-stale', stale || !status.synced);
    // small ⚠ beside the price in the minimised window (the yellow warning box is hidden there)
    refs.miniWarn.hidden = !(stale || !status.synced);

    if (this.active) this.#renderHistory();
    if (!session) { this.snap = null; return; }

    const live = status.synced && !stale ? market.price : null;
    const s = session.snapshot(live);
    this.snap = s;
    const len = this.tf.sec;
    const elapsed = Math.min(len, Math.max(0, (market.now() - s.openTime) / 1000));

    set(refs.price, usd(s.current));
    // minimised window: price coloured by side of the open, plus the change from the open
    const sideTone = tone(s.current - s.open);
    refs.price.dataset.tone = sideTone;
    set(refs.miniChange, `${signed(s.current - s.open, 0)} (${signed(s.percent.change, 2, '%')})`);
    refs.miniChange.dataset.tone = sideTone;
    
    set(refs.change, `${signed(s.current - s.open)} (${signed(s.percent.change, 3, '%')})`);
    refs.change.dataset.tone = tone(s.current - s.open);
    const flat = Math.abs(s.current - s.open) <= (s.expectedMove || 0) * 0.15;
    set(refs.direction, flat ? 'NEUTRAL' : s.current > s.open ? 'GREEN' : 'RED');
    refs.direction.dataset.tone = flat ? 'warn' : tone(s.current - s.open);
    set(refs.open, usd(s.open));
    set(refs.high, usd(s.high));
    set(refs.low, usd(s.low));
    set(refs.timer, duration(len - elapsed));
    set(refs.progress, pct((elapsed / len) * 100));
    refs.bar.style.width = `${(elapsed / len) * 100}%`;
    set(refs.window, `${hhmm(s.openTime)} – ${hhmm(s.closeTime + 1)}`);

    this.master.render(s); // MASTER METER (the compact one is in the minimised window)
    if (!this.active) return; // hidden dashboard: only its mini card and meter are kept live

    for (const c of this.cards) this.#renderCard(c, s);
    for (const item of this.summaries) {
      this.#renderSummary(item, s);
      this.#renderBrief(item, s);
    }
    this.#renderVolume(s);
    this.#renderTimeline(session);
  }



  /**
   * What the phone's floating window shows for this timeframe (src/ui/pipModel.js): the
   * Master Meter model, the change from the open, time left and whether the data is live.
   * Time left is worked out now, so the countdown keeps moving between renders.
   */
  pipInfo() {
    const s = this.snap, len = this.tf.sec;
    const now = this.market?.now?.() ?? Date.now();
    const elapsed = s ? Math.min(len, Math.max(0, (now - s.openTime) / 1000)) : null;
    return {
      id: this.tf.id,
      label: this.tf.label,
      model: this.master.model,
      snap: s ? { open: s.open, current: s.current, changePct: s.percent?.change ?? null, regime: s.volatility?.regime ?? null } : null,
      remainingSec: s ? len - elapsed : null,
      progress: s ? elapsed / len : null,
      ...this.feed,
    };
  }

  #renderVolume(s) {
    const v = s.volume;
    const max = Math.max(...v.segments.map((x) => x.v), 0);
    const m = segmentMinutes(this.tf.sec / 60);
    this.refs.segments.replaceChildren(...v.segments.map((x, i) => {
      const col = el('div', 'seg');
      col.title = `${i * m}–${i * m + m} min: ${btc(x.v)} (buy ${btc(x.bv)})`;
      const bar = el('i');
      bar.style.height = max ? `${(x.v / max) * 100}%` : '0';
      const buy = el('em');
      buy.style.height = x.v ? `${(x.bv / x.v) * 100}%` : '0';
      bar.append(buy);
      col.append(bar);
      return col;
    }));
    const top = Math.max(...v.topLevels.map((x) => x.v), 0);
    this.refs.levels.replaceChildren(...[...v.topLevels].sort((a, b) => b.price - a.price).map((x) => {
      const row = el('div', 'level');
      const track = el('div', 'track');
      const fill = el('i');
      fill.style.width = `${(x.v / top) * 100}%`;
      fill.dataset.tone = tone(x.bv * 2 - x.v);
      track.append(fill);
      row.append(el('span', null, usd(x.price, 0)), track, el('b', null, btc(x.v)));
      return row;
    }));
  }

  #renderTimeline(session) {
    const items = session.timeline.items;
    const last = items[items.length - 1];
    const key = `${session.openTime}:${items.length}:${last?.time}:${last?.type}`;
    if (key === this.timelineKey) return;
    this.timelineKey = key;
    this.refs.timeline.replaceChildren(...items.slice(-80).reverse().map((e) => {
      const li = el('li');
      li.dataset.tone = e.side > 0 ? 'bull' : e.side < 0 ? 'bear' : 'info';
      li.append(el('time', null, clock(e.time)), el('span', null, EVENT_LABELS[e.type] ?? e.type),
        el('b', null, usd(e.price, 0)), el('small', null, e.detail));
      return li;
    }));
  }

  #renderHistory() {
    const records = this.history.records;
    const fill = this.market?.backfill?.state;
    const key = `${this.history.version}:${fill}:${records.length}:${records[0]?.openTime}`;
    if (key === this.historyKey) return;
    this.historyKey = key;
    // Meter = the weighted section consensus (needle); Strength = the old score, kept for comparison
    const stats = this.history.stats().map((x) => {
      const price = x.rule?.calls ? ` (price vs open ${x.rule.hits}/${x.rule.calls})` : '';
      const meter = x.meter?.calls ? `meter ${x.meter.hits}/${x.meter.calls}${price}` : null;
      const old = x.calls ? `strength ${x.hits}/${x.calls}` : null;
      const hit = meter || old ? `${[meter, old].filter(Boolean).join(', ')} right` : 'no calls yet';
      return `${x.minute}m: ${hit}${x.brier == null ? '' : `, Brier ${x.brier.toFixed(3)}`}`;
    });
    const back = span(this.tf.backfill * this.tf.sec);
    const note = fill === 'running' ? `Rebuilding the last ${back}… ` : fill === 'waiting' ? 'Rebuild paused, retrying in 5 min. ' : '';
    set(this.refs.stats, note + (records.length ? stats.join(' · ') : 'No finished candles recorded yet.'));
    this.refs.history.replaceChildren(...records.slice(0, 48).map((r) => {
      const d = el('details', 'record');
      const sum = el('summary');
      const when = new Date(r.openTime).toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
      const res = el('b', null, `${r.result} ${signed(r.changePct, 2, '%')}`);
      res.dataset.tone = r.result === 'Green' ? 'bull' : r.result === 'Red' ? 'bear' : 'warn';
      const score = r.consensus ? `meter ${signed(r.consensus.net, 0)}` : `score ${signed(r.strength.net, 0)}`;
      sum.append(el('span', null, when), res, el('span', null, score));
      d.append(sum);
      const cp = this.tf.checkpoints.map((m) => {
        const c = r.checkpoints?.[m];
        const side = c?.consensus?.side ?? c?.side;
        return c ? `${m}m: ${side ?? NA}${c.probability?.ok ? `, P(green) ${pct(c.probability.bull * 100, 0)}` : ''}${c.book === false ? ' (no book)' : ''}` : `${m}m: —`;
      }).join(' | ');
      for (const line of [
        `O ${usd(r.ohlc.o)} · H ${usd(r.ohlc.h)} · L ${usd(r.ohlc.l)} · C ${usd(r.ohlc.c)}${r.official ? '' : ' (unofficial)'}${r.backfilled ? ' · rebuilt from exchange data' : ''}`,
        `Calls → ${cp}`,
        ...(r.consensus ? [`Final meter: ${signed(r.consensus.net, 0)} (${r.consensus.side ?? NA}, coverage ${pct(r.consensus.coverage, 0)})`] : []),
        `Final strength: bull ${num(r.strength.bull, 0)} / bear ${num(r.strength.bear, 0)} (${r.strength.side})`,
        `Wicks: upper ${usd(r.wick.upper, 0)} · body ${usd(r.wick.body, 0)} · lower ${usd(r.wick.lower, 0)} · ${r.wick.dominance ?? NA}`,
        `Volume ${btc(r.volume.total)} · delta ${signed(r.volume.delta, 1)} · top level ${usd(r.volume.poc, 0)}`,
        `Above ${duration(r.behavior.secAbove)} · below ${duration(r.behavior.secBelow)} · crosses ${r.behavior.crosses} · rejections H${r.behavior.highRejections}/L${r.behavior.lowRejections}`,
        `${r.events.length} events saved · data coverage ${pct(r.coverage, 0)} · book ${r.bookCoverage == null ? 'none' : pct(r.bookCoverage, 0)}`,
      ]) d.append(el('p', null, line));
      return d;
    }));
  }
}
