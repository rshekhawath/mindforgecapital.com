#!/usr/bin/env python3
"""
screener/sample_prices.py  (v1.1.0 — the sample dashboard shows real closing prices)
====================================================================================
One small PUBLIC data file for the sample dashboard (/dashboard.html?demo=day|first|bad):

    docs/screener/sample-prices.json

The sample's fifteen companies are well-known names that are not in our lists; its ETFs are MultiAsset's
eight. This file gives each one two real closes, so the sample moves the way real money moves:

    day   the last close before this month's list, and the latest close: two ordinary weeks. In the first
          week of a month (or with fewer than five sessions so far) it is last month's first two weeks,
          so the view never shows a day on which nothing has moved.
          With it, what every company in the sample's earlier month closed at one list before, and what the ones
          that leave close at now: the "later month" view sells and buys at those.
    bad   the worst full month on file for that portfolio's sample: its opening and closing prices.

Nothing here is ours: no list, no weight, no result. It reads docs/screener/hist/<SYMBOL>.json (written by
the daily refresh) and docs/screener/closes-etf.json, and makes no request of its own.

Run by commands/refresh-stocks.command after market_data.py, and by runner/publish.py. NON-FATAL: on any
error nothing is written and the previous file stands.

    python3 screener/sample_prices.py          # build and write
    python3 screener/sample_prices.py --dry    # build, print a summary, write nothing
"""
import json, os, sys
from datetime import date, timedelta

ROOT = os.environ.get('MFC_ROOT') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'docs', 'screener')
OUT = os.path.join(DATA, 'sample-prices.json')
DRY = '--dry' in sys.argv
MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

# the sample's names, the same as _demoData() in docs/assets/mfc-dash.js (a test holds the two together)
BOOKS = {
    'sm': 'CDSL CYIENT CASTROLIND CHAMBLFERT RITES ZENSARTECH CUB SOBHA FINCABLES CESC BLS REDINGTON CROMPTON EIDPARRY GRANULES'.split(),
    'lm': 'INFY TCS HDFCBANK ICICIBANK MARUTI M&M RELIANCE BHARTIARTL SUNPHARMA LT BAJFINANCE ULTRACEMCO NTPC POWERGRID HINDALCO'.split(),
    'ma': 'MON100 HDFCSML250 JUNIORBEES MID150BEES GILT5YBEES GOLDBEES SILVERBEES NIFTYBEES'.split(),
}
# the companies the sample's earlier month held and this one sells (_DEMO_SM_LEAVE, _DEMO_LM_LEAVE)
LEAVE = {
    'sm': 'NBCC BRIGADE TRITURBINE GESHIP BATAINDIA DEVYANI NATCOPHARM'.split(),
    'lm': 'TITAN ASIANPAINT NESTLEIND HINDUNILVR COALINDIA ONGC GRASIM'.split(),
    'ma': [],
}


def closes_stock(t):
    """{date: close} from the stock's own history file (the same file-name rule as export_static.py)."""
    name = ''.join(c if c.isalnum() or c in '-.' else '_' for c in t)
    with open(os.path.join(DATA, 'hist', name + '.json'), encoding='utf-8') as f:
        return {r[0]: float(r[1]) for r in json.load(f) if r and r[1]}


def closes_etf():
    with open(os.path.join(DATA, 'closes-etf.json'), encoding='utf-8') as f:
        j = json.load(f)
    out = {}
    for t, row in j['rows'].items():
        out[t.replace('.NS', '')] = {d: float(c) for d, c in zip(j['dates'], row) if c}
    return out


def at(rows, day):
    """The last close on or before a day."""
    ds = [d for d in rows if d <= day]
    return (max(ds), rows[max(ds)]) if ds else None


def view(cl, a, b):
    """Every name's close at a and at b. None if one is missing: a sample with a gap is not shown."""
    px, froms, tos = {}, [], []
    for t, rows in cl.items():
        p, q = at(rows, a), at(rows, b)
        if not p or not q or p[0] == q[0]:
            return None
        px[t] = [round(p[1], 2), round(q[1], 2)]
        froms.append(p[0]); tos.append(q[0])
    return {'from': max(froms), 'to': max(tos), 'px': px}


def ret(v):
    return sum(q / p - 1 for p, q in v['px'].values()) / len(v['px']) * 100


def month_start(d):
    return d.replace(day=1)


def book(cl, gone):
    last = min(max(rows) for rows in cl.values())                 # every name has a close up to here
    today = date.fromisoformat(last)
    m0 = month_start(today)
    start = (m0 - timedelta(days=1)).isoformat()
    sessions = len([d for d in next(iter(cl.values())) if d >= m0.isoformat()])
    day = view(cl, start, last) if sessions >= 5 else None
    if not day:                                                   # the first days of a month: last month's first two weeks
        p0 = month_start(m0 - timedelta(days=1))
        day = view(cl, (p0 - timedelta(days=1)).isoformat(), (p0 + timedelta(days=13)).isoformat())
    bad, m = None, m0
    first = max(min(rows) for rows in cl.values())
    while True:                                                   # full months only, newest first
        e = m - timedelta(days=1); b = month_start(e); a = b - timedelta(days=1)
        if a.isoformat() < first:
            break
        v = view(cl, a.isoformat(), e.isoformat())
        if v:
            v['label'] = '%s %d' % (MONTH[b.month - 1], b.year)
            if bad is None or ret(v) < ret(bad):
                bad = v
        m = b
    if not day or not bad or ret(bad) >= 0:
        return None
    before = (month_start(date.fromisoformat(day['from'])) - timedelta(days=1)).isoformat()
    was = {t: at(rows, before) for t, rows in list(cl.items()) + list(gone.items())}
    out = {t: at(rows, day['from']) for t, rows in gone.items()}
    if all(was.values()) and all(out.values()):
        day['was'] = {t: round(v[1], 2) for t, v in was.items()}
        day['out'] = {t: round(v[1], 2) for t, v in out.items()}
    return {'day': day, 'bad': bad}


def main():
    out, etf = {}, None
    for k, names in BOOKS.items():
        try:
            if k == 'ma':
                etf = etf or closes_etf()
                cl, gone = {t: etf[t] for t in names}, {}
            else:
                cl, gone = {t: closes_stock(t) for t in names}, {t: closes_stock(t) for t in LEAVE[k]}
            b = book(cl, gone)
            if b:
                out[k] = b
                for n in ('day', 'bad'):
                    v = b[n]; up = sum(q > p for p, q in v['px'].values()); dn = sum(q < p for p, q in v['px'].values())
                    print('  %s %-3s %s to %s  %+.2f%% (equal weight)  %d up, %d down  %s' % (k, n, v['from'], v['to'], ret(v), up, dn, v.get('label', '')))
            else:
                print('  %s: not enough history for both views, left out' % k)
        except Exception as e:                                    # one portfolio's gap never stops the others
            print('  %s: skipped (%s)' % (k, e))
    if 'sm' not in out or 'lm' not in out:
        print('  sample-prices.json NOT written: the two stock samples are needed'); return 1
    body = json.dumps(dict({'note': 'Real closes of well-known companies. Not our lists, not our results.'}, **out), separators=(',', ':'))
    if DRY:
        print('  --dry: nothing written (%d bytes)' % len(body)); return 0
    tmp = OUT + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        f.write(body + '\n')
    os.replace(tmp, OUT)
    print('  wrote docs/screener/sample-prices.json (%d bytes)' % len(body))
    return 0


if __name__ == '__main__':
    sys.exit(main())
