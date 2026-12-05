import { PREDICT } from '../config.js';
import { pipModel } from './pipModel.js';

/**
 * The "5-Minute Prediction" panel at the top of the M5 dashboard: the same decision as the
 * floating window, plus what is behind it (each input's push in the model, the backtest
 * report, the forward-test journal) and the two settings that depend on the market:
 * payout (break-even) and the entry window.
 */
const el = (tag, cls, txt) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (txt != null) n.textContent = txt;
  return n;
};
const set = (n, t) => { if (n.textContent !== t) n.textContent = t; };
const pct = (x, d = 1) => (x == null || !Number.isFinite(x) ? 'N/A' : `${(x * 100).toFixed(d)}%`);
const fx = (x, d = 3) => (x == null || !Number.isFinite(x) ? 'N/A' : x.toFixed(d));
const day = (t) => (Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : 'N/A');

const LABELS = {
  base: 'Position vs strike (Φ(z))', mom1: '1-minute momentum', flow1: 'Taker flow, 1 min', flow3: 'Taker flow, 3 min',
  trend15: '15-minute trend', trend60: '1-hour trend', prev5: 'Previous 5m candle', volr: 'Flow × volume surge',
};

export class PredictPanel {
  constructor(root, predictor, feedOf) {
    this.p = predictor;
    this.feedOf = feedOf;
    this.root = root;
    this.reportAt = null;
    root.className = 'section sec-predict';
    root.append(el('h2', null, '5-Minute Prediction · BTC Up or Down 5M'));
    const top = el('div', 'pd-top');
    this.word = el('b', 'pd-word', 'N/A');
    this.prob = el('span', 'pd-prob', '');
    this.edge = el('span', 'pd-edge', '');
    this.max = el('span', 'pd-max', '');
    this.reason = el('span', 'pd-reason', '');
    const right = el('div', 'pd-right');
    right.append(this.prob, this.edge, this.max, this.reason);
    top.append(this.word, right);
    this.line = el('p', 'pd-line', '');
    root.append(top, this.line);

    // settings
    const form = el('div', 'pd-settings');
    const field = (label, value, step, min, max) => {
      const wrap = el('label', null, label);
      const input = el('input');
      Object.assign(input, { type: 'number', value, step, min, max, inputMode: 'decimal' });
      wrap.append(input);
      form.append(wrap);
      return input;
    };
    this.payout = field('Payout %', Math.round(predictor.settings.payout * 100), 1, 1, 1900);
    this.from = field('Entry from s', predictor.settings.entry.fromSec, 1, 0, 299);
    this.to = field('Entry until s', predictor.settings.entry.toSec, 1, 1, 300);
    const wrap = el('label', null, 'Share price');
    this.pricing = el('select');
    for (const [v, t] of [['market', 'moves with the odds (Predict.fun)'], ['fixed', 'fixed payout']]) {
      const o = el('option', null, t); o.value = v; this.pricing.append(o);
    }
    this.pricing.value = predictor.settings.pricing;
    wrap.append(this.pricing);
    form.append(wrap);
    const save = el('button', null, 'Save');
    save.type = 'button';
    save.addEventListener('click', () => {
      const okP = predictor.setPayout(Number(this.payout.value) / 100);
      const okE = predictor.setEntry(Number(this.from.value), Number(this.to.value));
      predictor.setPricing(this.pricing.value);
      set(this.saved, okP && okE ? 'Saved.' : 'Check the numbers: payout 1–1900%, 0 ≤ from < until ≤ 300.');
    });
    form.append(save);
    this.saved = el('span', 'note', '');
    form.append(this.saved);
    root.append(form);
    root.append(el('p', 'note', 'Payout = profit per 1 staked when right, as Binance shows it now (a share at 50¢ = 100%). Break-even = 1 ÷ (1 + payout). "Moves with the odds": a share can not be bought much below its fair price from the position alone, so only the extra information (flow, trend…) can give an edge, and "need" is at least that fair price. Never pay more than the "buy ≤" price.'));

    // inputs
    root.append(el('h3', null, 'What moves the probability now (logit units, + = towards UP)'));
    this.parts = el('div', 'pd-parts');
    root.append(this.parts);

    // backtest + forward test
    root.append(el('h3', null, 'Backtest (walk-forward, out of sample)'));
    this.report = el('div', 'pd-report');
    root.append(this.report);
    root.append(el('h3', null, 'Forward test on this device (first signal of each candle)'));
    this.journal = el('p', 'note', '');
    const clear = el('button', null, 'Clear journal');
    clear.type = 'button';
    clear.addEventListener('click', () => { if (confirm('Clear the forward-test journal?')) predictor.clearJournal(); });
    root.append(this.journal, clear);
  }

  render() {
    const r = this.p.read();
    const m = pipModel(r, this.feedOf());
    set(this.word, m.decision.text);
    this.word.dataset.tone = m.decision.tone;
    set(this.prob, m.prob);
    this.prob.dataset.tone = m.probTone;
    set(this.edge, m.edge);
    set(this.max, m.maxPrice);
    set(this.reason, m.reason);
    const fair = r.pred?.pBase;
    set(this.line, `${m.state.text} · ${m.price} · ${m.strike} · ${m.diff} · ${m.timer} left · ${m.entry.text} · ${m.model}${Number.isFinite(fair) ? ` · fair price from position: UP ${Math.round(fair * 100)}¢ / DOWN ${Math.round((1 - fair) * 100)}¢` : ''}`);

    // contributions
    const parts = r.pred?.parts ?? {};
    const rows = Object.entries(parts).map(([k, v]) => `${LABELS[k] ?? k}: ${v >= 0 ? '+' : ''}${v.toFixed(2)}`);
    const intercept = this.p.params.b;
    set(this.parts, rows.length ? `${rows.join(' · ')} · constant: ${intercept >= 0 ? '+' : ''}${intercept.toFixed(3)}` : 'Waiting for 2 hours of 1-minute history…');

    this.#renderReport();
    const j = this.p.journalStats();
    set(this.journal, j.n
      ? `${j.n} signals · ${j.wins} won · win rate ${pct(j.winRate)} (predicted ${pct(j.avgPredicted)}) · EV ${j.evPerTrade >= 0 ? '+' : ''}${fx(j.evPerTrade, 3)} per 1 staked · worst losing run ${j.maxLosingStreak}. Under ~200 signals this is mostly luck.`
      : 'No settled signals yet. Every UP/DOWN shown here is recorded with its result.');
  }

  #renderReport() {
    const rep = this.p.report;
    const key = `${this.p.model.state}|${this.p.model.at}|${this.p.model.error}`;
    if (key === this.reportAt) return;
    this.reportAt = key;
    this.report.replaceChildren();
    if (!rep?.ok) {
      this.report.append(el('p', 'note', this.p.model.state === 'loading'
        ? 'Downloading 30 days of 1-minute bars and fitting… (once; then every 6 hours, only new bars)'
        : `No backtest yet${this.p.model.error ? ` (${this.p.model.error})` : ''}. Using the base model Φ(z).`));
      return;
    }
    const verdict = rep.use
      ? `Fitted model is used: out-of-sample log loss ${fx(rep.model.logLoss, 4)} vs base ${fx(rep.base.logLoss, 4)} (gain ${fx(rep.gain, 4)}).`
      : `Fitted model did NOT beat the base out of sample (gain ${fx(rep.gain, 4)} < ${PREDICT.minLogLossGain}); the base model Φ(z) is used.`;
    this.report.append(el('p', null, `${rep.candles} candles (${day(rep.testFrom)} → ${day(rep.testTo)} tested), ${rep.oosRows} out-of-sample points. Up won ${pct(rep.upRate)}. ${verdict}`));
    const table = (head, rows) => {
      const t = el('table', 'pd-table');
      const tr = el('tr');
      head.forEach((h) => tr.append(el('th', null, h)));
      t.append(tr);
      rows.forEach((r) => { const row = el('tr'); r.forEach((c) => row.append(el('td', null, String(c)))); t.append(row); });
      return t;
    };
    const tm = rep.trading.model;
    const rowOf = (name, s) => [name, s.trades, pct(s.coverage, 0), pct(s.winRate), fx(s.evPerTrade, 3), s.maxLosingStreak];
    this.report.append(el('p', 'note', `Fixed payout ${Math.round(rep.payout * 100)}%, edge ≥ ${Math.round(rep.minEdge * 100)} points. Only the 0 s row is near a real 50¢ price; later rows assume a payout the market no longer offers (upper bound).`));
    this.report.append(table(['Entry at', 'Trades', 'Coverage', 'Win rate', 'EV / 1', 'Worst run'], [
      ...Object.entries(tm.byPoint).map(([sec, s]) => rowOf(`${sec} s`, s)),
      rowOf('first qualifying', tm.first),
    ]));
    const mk = rep.market;
    this.report.append(el('p', null, `With the live rule against a market that prices shares at the fair probability from the position (+${Math.round(PREDICT.marketSpread * 50)}¢): ${mk.trades} trades (${pct(mk.coverage)} of candles), win rate ${pct(mk.winRate)}, avg price ${fx(mk.avgPrice, 2)}, EV ${fx(mk.evPerTrade, 3)} per 1, worst run ${mk.maxLosingStreak}. Walk-forward fold models. This is the honest test of extra skill.`));
    this.report.append(table(['Predicted', 'Points', 'Up actually'], rep.reliability.model.filter((b) => b.n).map((b) => [`${pct(b.from, 0)}–${pct(b.to, 0)} (${pct(b.predicted)})`, b.n, pct(b.observed)])));
    this.report.append(el('p', 'note', `Coefficients: ${Object.entries(rep.coefficients).map(([k, v]) => `${k} ${v.toFixed(3)}`).join(', ')}; constant ${rep.intercept.toFixed(3)}.`));
  }
}
