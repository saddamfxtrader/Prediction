import test from 'node:test';
import assert from 'node:assert/strict';

/*
 * A tiny fake DOM, just enough for SessionBar to build and draw in Node. It counts the
 * writes, so a draw that changes nothing writes nothing.
 */
let writes = 0;
class Node {
  constructor(tag) {
    this.tagName = tag; this.children = []; this.className = ''; this.title = ''; this.hidden = false; this.attrs = {};
    this._text = ''; this._html = '';
    const style = {};
    this.style = new Proxy(style, { set: (o, k, v) => { o[k] = v; writes++; return true; } });
    this.dataset = new Proxy({}, { set: (o, k, v) => { o[k] = v; writes++; return true; } });
  }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); writes++; }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = v; writes++; }
  append(...kids) { this.children.push(...kids); }
  replaceChildren(...kids) { this.children = kids; writes++; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  all() { return [this, ...this.children.flatMap((c) => c.all())]; }
  find(cls) { return this.all().find((n) => n.className === cls); }
  findAll(cls) { return this.all().filter((n) => n.className === cls); }
}
globalThis.document = { createElement: (tag) => new Node(tag) };
const { SessionBar } = await import('../src/ui/sessionBar.js');

const at = (iso) => Date.parse(iso);
const BAD = /undefined|NaN|Infinity|null|\[object/;
const texts = (root) => root.all().flatMap((n) => [n.textContent, n.title, n.innerHTML, ...Object.values(n.dataset), ...Object.values(n.style)]).map(String);
const make = (viewTz = 'Asia/Dhaka') => {
  const root = new Node('section');
  const bar = new SessionBar(root, { viewTz });
  return { root, bar };
};

test('session bar: live overlap with its times, time left, progress, volatility and the day\'s lanes', () => {
  const { root, bar } = make();
  // before the first draw: no bad text
  for (const t of texts(root)) assert.doesNotMatch(t, BAD, t);
  bar.render(at('2026-12-09T14:38:20Z'));
  for (const t of texts(root)) assert.doesNotMatch(t, BAD, t);
  assert.deepEqual(root.children.map((n) => n.className), ['ss-head', 'ss-prog', 'ss-day']);
  assert.equal(root.dataset.kind, 'overlap');
  assert.equal(root.dataset.id, 'overlap');
  assert.equal(root.find('ss-live').hidden, false);
  assert.equal(root.find('ss-name').textContent, 'London–NY Overlap');
  assert.equal(root.find('ss-act').textContent, 'Max price movement');
  assert.equal(root.find('ss-left').textContent, '2h 21m left');
  assert.deepEqual(root.findAll('ss-time').map((n) => n.textContent), ['19:00', '23:00']);
  assert.equal(root.find('ss-bar').children[0].style.width, '40.97%'); // 98m 20s of 240m
  assert.equal(root.find('ss-heat').dataset.level, '4');
  assert.equal(root.find('ss-vol').textContent, 'Highest');
  assert.match(root.find('ss-icon').innerHTML, /^<svg/);
  // the lanes: London and New York lit, Asian not; their hours in the viewer's time
  const lanes = root.findAll('ss-lane');
  assert.deepEqual(lanes.map((l) => [l.dataset.id, l.dataset.live]), [['asia', '0'], ['london', '1'], ['ny', '1']]);
  assert.deepEqual(root.findAll('ss-hours').map((n) => n.textContent), ['06:00–15:00', '14:00–23:00', '19:00–04:00']);
  assert.deepEqual(root.findAll('ss-lvol').map((n) => [n.textContent, n.dataset.level]), [['Low', '1'], ['Med–High', '2'], ['High', '3']]);
  assert.deepEqual(root.findAll('ss-track').map((n) => n.children.length), [1, 1, 2]);
  assert.equal(root.find('ss-ovl').dataset.live, '1');
  assert.deepEqual(root.find('ss-ovl').children.map((b) => [b.style.left, b.style.width]), [['79.17%', '16.67%']]);
  assert.equal(root.find('ss-ovkey').textContent, '◆ Overlap 19:00–23:00');
  assert.equal(root.find('ss-now').style.left, '86.00%'); // 20:38 of 24h
  assert.deepEqual(root.find('ss-axis').children.map((n) => n.textContent), ['00', '06', '12', '18', '24']);
  assert.match(root.title, /^London–NY Overlap: 19:00–23:00 your time · volatility Highest/);
});

test('session bar: a draw that changes nothing writes nothing; the day is built once a day', () => {
  const { root, bar } = make();
  const t = at('2026-12-09T14:38:20Z');
  bar.render(t);
  const tracks = root.findAll('ss-track').map((n) => n.children);
  writes = 0;
  bar.render(t);
  assert.equal(writes, 0);
  // one second later: only the time left moves (the now line and the bar move by less than 0.01%)
  bar.render(t + 1000);
  assert.equal(root.find('ss-left').textContent, '2h 21m left');
  assert.ok(writes <= 1, `writes ${writes}`);
  // later the same day: the lanes are not built again
  const same = () => root.findAll('ss-track').every((n, i) => n.children === tracks[i]);
  bar.render(at('2026-12-09T16:59:00Z'));
  assert.ok(same());
  // after the overlap: New York alone, London no longer lit
  bar.render(at('2026-12-09T17:00:00Z'));
  assert.equal(root.find('ss-name').textContent, 'New York');
  assert.equal(root.find('ss-act').textContent, 'Strong moves');
  assert.equal(root.find('ss-vol').textContent, 'High');
  assert.deepEqual(root.findAll('ss-lane').map((l) => l.dataset.live), ['0', '0', '1']);
  assert.equal(root.find('ss-ovl').dataset.live, '0');
  // the next local day (Dhaka midnight): the day is built again
  bar.render(at('2026-12-09T18:00:00Z'));
  assert.ok(!root.findAll('ss-track').some((n, i) => n.children === tracks[i]));
  for (const x of texts(root)) assert.doesNotMatch(x, BAD, x);
});

test('session bar: off-session and the weekend say what opens next and when', () => {
  const { root, bar } = make();
  bar.render(at('2026-12-09T22:30:00Z'));
  assert.equal(root.dataset.kind, 'off');
  assert.equal(root.find('ss-live').hidden, true);
  assert.equal(root.find('ss-name').textContent, 'Off-session / Quiet');
  assert.equal(root.find('ss-act').textContent, '');
  assert.equal(root.find('ss-left').textContent, 'Asian opens in 1h 30m');
  assert.deepEqual(root.findAll('ss-time').map((n) => n.textContent), ['04:00', '06:00']);
  assert.equal(root.find('ss-vol').textContent, 'Low');
  assert.deepEqual(root.findAll('ss-lane').map((l) => l.dataset.live), ['0', '0', '0']);
  assert.match(root.title, /no session open until Asian at 06:00 your time/);

  bar.render(at('2026-12-12T12:00:00Z'));
  assert.equal(root.dataset.kind, 'weekend');
  assert.equal(root.find('ss-name').textContent, 'Weekend – low liquidity');
  assert.equal(root.find('ss-left').textContent, 'Asian opens in 1d 12h');
  assert.deepEqual(root.findAll('ss-time').map((n) => n.textContent), ['Sat 04:00', 'Mon 06:00']);
  assert.equal(root.find('ss-heat').dataset.level, '1');
  for (const x of texts(root)) assert.doesNotMatch(x, BAD, x);

  // Monday's Tokyo open ends it
  bar.render(at('2026-12-14T00:00:00Z'));
  assert.equal(root.find('ss-name').textContent, 'Asian');
  assert.deepEqual(root.findAll('ss-time').map((n) => n.textContent), ['06:00', '15:00']);
  assert.equal(root.find('ss-left').textContent, '9h 00m left');
});

test('session bar: times follow the viewer\'s zone; a bad clock draws nothing', () => {
  const { root, bar } = make('America/New_York');
  bar.render(at('2026-07-08T15:00:00Z')); // 11:00 in New York, summer
  assert.equal(root.find('ss-name').textContent, 'London–NY Overlap');
  assert.deepEqual(root.findAll('ss-time').map((n) => n.textContent), ['08:00', '12:00']);
  assert.deepEqual(root.findAll('ss-hours').map((n) => n.textContent), ['20:00–05:00', '03:00–12:00', '08:00–17:00']);
  writes = 0;
  bar.render(NaN);
  bar.render(undefined);
  assert.equal(writes, 0);
});
