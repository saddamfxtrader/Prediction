"""python3 -I mockups/event-clock/tools/dates.py : the moments of the events, from the official lists saved in .data/cal (St. Louis Fed: FRED's release calendar for 2025 and 2026 with its hours, ALFRED's release dates for 2024;
federalreserve.gov: the FOMC's calendar) → data/events.json { kind: [UTC, …] }. ALFRED also lists days on which only an old series was revised: those of 2024 are left out by hand (REVISED)."""
import datetime as dt, html, json, pathlib, re
from zoneinfo import ZoneInfo
HERE = pathlib.Path(__file__).resolve().parent.parent; CAL = HERE / '.data/cal'; NY, CT, UTC = ZoneInfo('America/New_York'), ZoneInfo('America/Chicago'), dt.timezone.utc
REVISED = {'cpi': ['2024-02-09'], 'jobs': ['2024-01-10', '2024-08-21'], 'ppi': ['2024-02-14'], 'retail': ['2024-04-23'], 'gdp': ['2024-10-02']}; HOUR = {'jolts': (10, 0)}
def text(p): s = p.read_text('utf8', 'replace'); s = re.sub(r'<script.*?</script>|<style.*?</style>', '', s, flags=re.S); return re.sub(r'[\s|]*\|[\s|]*', '|', html.unescape(re.sub(r'<[^>]+>', '|', s)))
iso = lambda t: t.astimezone(UTC).strftime('%Y-%m-%dT%H:%MZ'); out = {}
for kind in ('cpi', 'jobs', 'ppi', 'pce', 'retail', 'gdp', 'jolts', 'claims'):
    L = [dt.datetime(*map(int, d.split('-')), *HOUR.get(kind, (8, 30)), tzinfo=NY) for d in re.findall(r'^(2024-\d\d-\d\d)', (CAL / f'dates-{kind}.txt').read_text(), re.M) if d not in REVISED.get(kind, [])]
    for y in (2025, 2026):
        for d, h in re.findall(r'\|\w+day (\w+ \d+, \d{4})\|Updated\|([\d:]+ [ap]m)\|', text(CAL / f'{kind}-{y}.html')):
            t = dt.datetime.strptime(f'{d} {h}', '%B %d, %Y %I:%M %p').replace(tzinfo=CT); usual = HOUR.get(kind, (8, 30)); n = t.astimezone(NY)
            if (n.hour, n.minute) != usual:
                print(kind, 'at another hour:', n.strftime('%Y-%m-%d %H:%M'), 'New York', '(a yearly revision: left out)' if kind == 'retail' else '')
                if kind == 'retail': continue
            L.append(t)
    out[kind] = sorted({iso(t) for t in L})
F = text(CAL / 'fomc.html'); MONTHS = {m: i + 1 for i, m in enumerate('Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split())}; out.update(fomc=[], talk=[], minutes=[])
for y in (2024, 2025, 2026, 2027):
    i = F.index(f'{y} FOMC Meetings'); part = F[i:]; j = re.search(r'\d{4} FOMC Meetings', part[10:]); part = part[: j.start() + 10] if j else part
    for m, a, b in re.findall(r'\|([A-Z][a-z]+(?:/[A-Z][a-z]+)?)\|(\d+)-(\d+)\*?(?=\|)', part):
        mm = MONTHS[m.split('/')[-1][:3]]; t = dt.datetime(y, mm, int(b), 14, 0, tzinfo=NY); out['fomc'].append(iso(t)); out['talk'].append(iso(t + dt.timedelta(minutes=30)))
    for d in re.findall(r'\(Released (\w+ \d+, \d{4})\)', part): out['minutes'].append(iso(dt.datetime.strptime(d, '%B %d, %Y').replace(hour=14, tzinfo=NY)))
for k in out: out[k] = sorted(set(out[k])); print(k, len(out[k]), {y: sum(x.startswith(str(y)) for x in out[k]) for y in (2024, 2025, 2026, 2027)}, out[k][:2], out[k][-1])
(HERE / 'data/events.json').write_text(json.dumps(out, indent=0))
