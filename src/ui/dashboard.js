import { SECTIONS, barRatio } from './cards.js';
import { icon } from './icons.js';
import { num, signed, usd, pct, btc, duration, clock, tone, NA } from './format.js';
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

export class Dashboard {
  constructor(root, { market, history }) {
    this.root = root;
    this.market = market;
    this.history = history;
    this.refs = {};
    this.cards = [];
    this.summaries = [];
    this.timelineKey = '';
    this.historyKey = '';
    root.querySelectorAll('[data-ref]').forEach((n) => { this.refs[n.dataset.ref] = n; });
    this.#buildSections();
    this.master = new MasterMeter(this.refs.masterFull, this.refs.masterCompact); // MASTER METER
    this.#bind();
    // re-fit the briefs as soon as the panel is resized
    if (globalThis.ResizeObserver) {
      const observer = new ResizeObserver(() => this.summaries.forEach((item) => this.#fitBrief(item)));
      this.summaries.forEach((item) => observer.observe(item.rows.parentNode));
    }
  }

  #buildSections() {
    for (const section of SECTIONS) {
      const box = el('section', 'section');
      box.id = `sec-${section.id}`;
      // everything below the header goes in `body`, which the title toggle hides
      const body = el('div', 'section-body');
      body.id = `body-${section.id}`;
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
        body.append(el('h3', null, 'Volume across the candle (5-minute blocks · green = taker buy)'));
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
    const name = el('span', section.id === 'volume' || section.id === 'momentum' ? 'title-text stack' : 'title-text');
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
      if (jump) this.root.querySelector(`#sec-${jump.dataset.jump}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      // the whole title line (brief included) opens and closes the section
      const toggle = e.target.closest('h2')?.querySelector('[data-toggle]');
      if (toggle) {
        const open = toggle.getAttribute('aria-expanded') !== 'true';
        toggle.setAttribute('aria-expanded', String(open));
        this.root.querySelector(`#${toggle.dataset.toggle}`).hidden = !open;
      }
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (action === 'export') this.#export();
      if (action === 'clear' && this.root.ownerDocument.defaultView.confirm('Delete all saved candle records?')) {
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
    a.download = 'btc-h1-history.json';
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
    set(refs.state, state);
    refs.state.dataset.tone = stateTone;
    set(refs.latency, status.latency == null || stale ? '— ms' : `${status.latency} ms`);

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

    this.#renderHistory();
    if (!session) return;

    const live = status.synced && !stale ? market.price : null;
    const s = session.snapshot(live);
    const elapsed = Math.min(3600, Math.max(0, (market.now() - s.openTime) / 1000));

    set(refs.price, usd(s.current));
    set(refs.change, `${signed(s.current - s.open)} (${signed(s.percent.change, 3, '%')})`);
    refs.change.dataset.tone = tone(s.current - s.open);
    const flat = Math.abs(s.current - s.open) <= (s.expectedMove || 0) * 0.15;
    set(refs.direction, flat ? 'NEUTRAL' : s.current > s.open ? 'GREEN' : 'RED');
    refs.direction.dataset.tone = flat ? 'warn' : tone(s.current - s.open);
    set(refs.open, usd(s.open));
    set(refs.high, usd(s.high));
    set(refs.low, usd(s.low));
    set(refs.timer, duration(3600 - elapsed));
    set(refs.progress, pct((elapsed / 3600) * 100));
    refs.bar.style.width = `${(elapsed / 3600) * 100}%`;
    set(refs.window, `${clock(s.openTime).slice(0, 5)} – ${clock(s.closeTime + 1).slice(0, 5)}`);

    for (const c of this.cards) this.#renderCard(c, s);
    for (const item of this.summaries) {
      this.#renderSummary(item, s);
      this.#renderBrief(item, s);
    }
    this.master.render(s); // MASTER METER
    this.#renderStrength(s);
    this.#renderVolume(s);
    this.#renderTimeline(session);
  }

  #renderStrength(s) {
    const { refs } = this;
    const st = s.strength;
    set(refs.side, st.side);
    refs.side.dataset.tone = st.side === 'Bullish' ? 'bull' : st.side === 'Bearish' ? 'bear' : 'warn';
    set(refs.bullScore, num(st.bull, 0));
    set(refs.bearScore, num(st.bear, 0));
    set(refs.net, signed(st.net, 0));
    refs.net.dataset.tone = tone(st.net);
    refs.gauge.style.left = `${50 + (st.net ?? 0) / 2}%`;
    set(refs.reliability, s.volatility.regime === 'Expanding'
      ? 'Volatility is expanding: scores can flip quickly.'
      : s.elapsedSec < 600 ? 'Early in the candle: low reliability.' : '');

    const p = s.probability;
    const show = (node, v) => set(node, p.ok ? pct(v * 100, 0) : NA);
    show(refs.pBull, p.bull);
    show(refs.pNeutral, p.neutral);
    show(refs.pBear, p.bear);
    refs.pbBull.style.width = p.ok ? `${p.bull * 100}%` : '0';
    refs.pbNeutral.style.width = p.ok ? `${p.neutral * 100}%` : '0';
    refs.pbBear.style.width = p.ok ? `${p.bear * 100}%` : '0';
    const cal = this.market.calibration;
    let note;
    if (cal === 'loading') note = 'Loading historical candles for calibration…';
    else if (cal === 'failed') note = 'Historical data unavailable. Retrying.';
    else if (!p.ok) note = `Insufficient similar history (n≈${p.n}).`;
    else note = `Historical frequency from ${num(this.market.samples.length, 0)} H1 candles · similar cases n≈${p.n} · green ±${pct(p.margin * 100, 0)}`;
    set(refs.pNote, note);

    const bt = this.market.backtest;
    set(refs.backtest, bt ? `Unseen-data test (Brier, lower is better): ${bt.map((r) =>
      r.brier == null ? `${r.minute}m N/A` : `${r.minute}m ${r.brier.toFixed(3)} vs ${r.baseline.toFixed(3)} no-skill`).join(' · ')}` : '');

    refs.factors.replaceChildren(...st.parts.map((part) => {
      const row = el('div', 'factor');
      const track = el('div', 'track');
      const fill = el('i');
      const v = part.value ?? 0;
      fill.style.width = `${Math.abs(v) * 50}%`;
      fill.style.left = v >= 0 ? '50%' : `${50 - Math.abs(v) * 50}%`;
      fill.dataset.tone = tone(v);
      track.append(fill);
      row.append(el('span', null, `${part.label} (${part.weight})`), track,
        el('b', null, part.value == null ? NA : signed(part.points, 1)));
      return row;
    }));
  }

  #renderVolume(s) {
    const v = s.volume;
    const max = Math.max(...v.segments.map((x) => x.v), 0);
    this.refs.segments.replaceChildren(...v.segments.map((x, i) => {
      const col = el('div', 'seg');
      col.title = `${i * 5}–${i * 5 + 5} min: ${btc(x.v)} (buy ${btc(x.bv)})`;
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
    const key = `${records.length}:${records[0]?.openTime}`;
    if (key === this.historyKey) return;
    this.historyKey = key;
    const stats = this.history.stats().map((x) => {
      const hit = x.calls ? `${x.hits}/${x.calls} side calls right` : 'no calls yet';
      return `${x.minute}m: ${hit}${x.brier == null ? '' : `, Brier ${x.brier.toFixed(3)}`}`;
    });
    set(this.refs.stats, records.length ? stats.join(' · ') : 'No finished candles recorded yet.');
    this.refs.history.replaceChildren(...records.slice(0, 48).map((r) => {
      const d = el('details', 'record');
      const sum = el('summary');
      const when = new Date(r.openTime).toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
      const res = el('b', null, `${r.result} ${signed(r.changePct, 2, '%')}`);
      res.dataset.tone = r.result === 'Green' ? 'bull' : r.result === 'Red' ? 'bear' : 'warn';
      sum.append(el('span', null, when), res, el('span', null, `score ${signed(r.strength.net, 0)}`));
      d.append(sum);
      const cp = [15, 30, 45].map((m) => {
        const c = r.checkpoints?.[m];
        return c ? `${m}m: ${c.side}${c.probability?.ok ? `, P(green) ${pct(c.probability.bull * 100, 0)}` : ''}` : `${m}m: —`;
      }).join(' | ');
      for (const line of [
        `O ${usd(r.ohlc.o)} · H ${usd(r.ohlc.h)} · L ${usd(r.ohlc.l)} · C ${usd(r.ohlc.c)}${r.official ? '' : ' (unofficial)'}`,
        `Calls → ${cp}`,
        `Final score: bull ${num(r.strength.bull, 0)} / bear ${num(r.strength.bear, 0)} (${r.strength.side})`,
        `Wicks: upper ${usd(r.wick.upper, 0)} · body ${usd(r.wick.body, 0)} · lower ${usd(r.wick.lower, 0)} · ${r.wick.dominance}`,
        `Volume ${btc(r.volume.total)} · delta ${signed(r.volume.delta, 1)} · top level ${usd(r.volume.poc, 0)}`,
        `Above ${duration(r.behavior.secAbove)} · below ${duration(r.behavior.secBelow)} · crosses ${r.behavior.crosses} · rejections H${r.behavior.highRejections}/L${r.behavior.lowRejections}`,
        `${r.events.length} events saved · data coverage ${pct(r.coverage, 0)}`,
      ]) d.append(el('p', null, line));
      return d;
    }));
  }
}
