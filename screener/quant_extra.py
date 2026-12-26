"""
screener/quant_extra.py — v1.3.0: the data behind Quant view 2 (the stock dossier, the monitor and the risk model).

Every file covers the WHOLE universe and nothing in it says which names are on any list.

  docs/screener/qx-extra.json   trading conditions and owners, one row per symbol:
                                delivery %, price band, circuit days, opening gaps, a spread estimate, Amihud
                                illiquidity, surveillance stage (ASM/GSM), F&O lot, promoter pledge, the promoter
                                holding by quarter, and the five most-correlated stocks in the market
  docs/screener/events.json     upcoming board meetings and corporate actions, the past year's results dates,
                                and 90 days of bulk and block deals
  docs/screener/rm.json         a factor risk model fitted on the whole market each session: sector factors plus the
                                11 textbook styles the Quant view already shows; EWMA factor covariance with a
                                Newey-West correction, shrunk specific risk, its daily factor returns, the benchmarks'
                                exposures, and an out-of-sample check of its own forecasts
  docs/screener/macro.json      USD/INR, Brent and gold, daily, on the Quant view's sessions
  events.json "macro"           (v1.3.3) the market's own dates for the Calendar card: RBI policy, the Union Budget,
                                India's CPI and GDP releases, the US Fed and US CPI, Nifty's monthly expiry, NSE
                                holidays and SEBI's results deadlines. See macro_events() for where each comes from.

screener/quant_data.py runs this at its end (it reads qx/ and quant-base.json). A feed that fails keeps the previous
file's block for that feed and says so in the log. The one exception is the macro calendar's official tables
(RBI, US CPI), copied from each publisher's own schedule; the log says when one is about to run out.

    python3 screener/quant_extra.py             # everything
    python3 screener/quant_extra.py --no-net    # rebuild from the caches only (no NSE or Yahoo calls)
    python3 screener/quant_extra.py --shp-all   # fetch every company's shareholding history now (about 30 min)

IP: textbook statistics on public data only. No model factor, window, weight, score or rank is used here.
"""
import csv, io, json, math, os, re, sys, time, random
from datetime import date, datetime, timedelta, timezone

import numpy as np

ROOT  = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCR   = os.path.join(ROOT, 'docs', 'screener')
QX    = os.path.join(SCR, 'qx')
CACHE = os.environ.get('MFC_CACHE') or os.path.join(ROOT, 'screener', 'data')
FULL  = os.path.join(CACHE, 'nsefull')          # sec_bhavdata_full_DDMMYYYY.csv, one per session
SHP   = os.path.join(CACHE, 'shp')              # shareholding history per company
NONET = '--no-net' in sys.argv
SHP_BUDGET = 10 ** 6 if '--shp-all' in sys.argv else 320
N_FULL = 60                                     # sessions of OHLC + delivery kept for gaps, circuits, spread
UA = {'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) '
                    'Chrome/120.0 Safari/537.36', 'Accept': 'application/json, text/plain, */*',
      'Accept-Language': 'en-US,en;q=0.9'}
HL_VAR, HL_SPEC, NW_LAGS, SPEC_FLOOR = 90, 90, 2, 0.10
STYLES = ['size', 'ey', 'bp', 'roe', 'growth', 'mom12', 'vol120', 'liq', 'de', 'dy', 'beta']


def log(*a):
    print(*a, flush=True)


def safe_name(sym):
    return re.sub(r'[^A-Za-z0-9._-]', '_', str(sym))


def num(x):
    try:
        v = float(str(x).replace(',', '').strip())
        return v if math.isfinite(v) else None
    except Exception:
        return None


def load(path, default=None):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return default


def dump(path, doc):
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(doc, f, separators=(',', ':'), ensure_ascii=False, allow_nan=False)
    os.replace(tmp, path)
    log(f'  wrote {os.path.relpath(path, ROOT)} ({os.path.getsize(path) / 1024:.0f} KB)')


def dmy(d):                                     # date -> 17-12-2026
    return d.strftime('%d-%m-%Y')


def iso(s):                                     # '03-Feb-2027' / '17-NOV-2026' / '18-12-2026' -> '2027-02-03'
    for fmt in ('%d-%b-%Y', '%d-%m-%Y', '%d-%b-%Y %H:%M:%S'):
        try:
            return datetime.strptime(str(s).strip().title() if 'b' in fmt else str(s).strip(), fmt).date().isoformat()
        except Exception:
            pass
    return None


# ── NSE, with the homepage cookie (the same session fii_dii.py and market_data.write_holidays() use) ─────────────
_S = None


def nse():
    global _S
    if _S is None:
        import requests
        _S = requests.Session()
        _S.headers.update(UA)
        try:
            _S.get('https://www.nseindia.com/', timeout=20)
            time.sleep(1)
        except Exception as e:
            log('  NSE homepage:', e)
    return _S


def get(url, js=True, tries=3):
    if NONET:
        return None
    for k in range(tries):
        try:
            r = nse().get(url, timeout=30)
            if r.status_code == 200:
                time.sleep(0.45)
                return r.json() if js else r.text
            log(f'  {r.status_code} {url[:110]}')
        except Exception as e:
            log(f'  {url[:110]}: {e}')
        time.sleep(1.5 * (k + 1))
        if k == 0:
            global _S
            _S = None                           # a fresh cookie on the retry
    return None


# ── inputs ────────────────────────────────────────────────────────────────────────────────────────────────────────
def inputs():
    base = load(os.path.join(SCR, 'quant-base.json'))
    if not base or not base.get('sessions'):
        raise SystemExit('quant-base.json is missing — run screener/quant_data.py first')
    lite = load(os.path.join(SCR, 'stocks-lite.json'))
    stocks = lite['stocks'] if isinstance(lite, dict) else lite
    by = {s['symbol']: s for s in stocks if s.get('symbol')}
    sig = load(os.path.join(SCR, 'signals.json'), {'cols': [], 'rows': {}})
    iadv = sig['cols'].index('adv') if 'adv' in sig['cols'] else None
    adv = {k: num(v[iadv]) for k, v in sig['rows'].items()} if iadv is not None else {}
    qx = {}
    for fn in os.listdir(QX):
        if fn.endswith('.json'):
            d = load(os.path.join(QX, fn))
            if d and d.get('c'):
                qx[fn[:-5]] = d
    # qx/ files are named by safe_name(sym): map back through the snapshot (M&M -> M_M.json)
    sym_of = {safe_name(s): s for s in by}
    closes = {sym_of.get(k, k): v for k, v in qx.items()}
    return base, by, adv, closes


# ── trading conditions: delivery, OHLC, bands, circuits, gaps, spread ────────────────────────────────────────────
def full_day(d):
    os.makedirs(FULL, exist_ok=True)
    p = os.path.join(FULL, d.replace('-', '') + '.csv')
    if os.path.exists(p) and os.path.getsize(p) > 10000:
        return open(p, encoding='utf-8', errors='replace').read()
    dd = datetime.strptime(d, '%Y-%m-%d')
    t = get(f'https://nsearchives.nseindia.com/products/content/sec_bhavdata_full_{dd:%d%m%Y}.csv', js=False)
    if t and t.startswith('SYMBOL'):
        open(p, 'w', encoding='utf-8').write(t)
        return t
    return None


def rebase(L, splits):
    """v1.3.7: NSE's file prints the previous close as it traded, so on an ex-date a 1:1 bonus read as a share that
    "opened 50% away from the previous close", and the same jump went into its spread and illiquidity estimates. Every
    price before an ex-date is put on the footing after it, with the factors quant_data.py found. (NSE restates that
    previous close itself for a consolidation: then the ex-date's own row is right as it stands.)"""
    for ex, f in splits or []:
        was = [r[5] for r in L if r[0] < ex and r[5]][-1:]
        L = [r if r[0] > ex or (r[0] == ex and was and r[1] and abs(r[1] / was[0] - 1) > 0.25) else
             (r[0], r[1] / f if r[1] else r[1]) + (tuple(v / f if v else v for v in r[2:6]) if r[0] < ex else r[2:6]) + r[6:]
             for r in L]
    return L


def trading(sessions, closes):
    # v1.3.7: weekdays only. The weekend sessions quant_data.py now counts are mostly one hour long (Diwali), and an
    # hour says nothing about a normal day's delivery, spread or turnover
    days = [d for d in sessions if date.fromisoformat(d).weekday() < 5][-N_FULL:]
    rows = {}                                   # sym -> list of (date, prev, open, high, low, close, deliv%, turnover lacs)
    got = 0
    for d in days:
        t = full_day(d)
        if not t:
            continue
        got += 1
        for r in csv.reader(io.StringIO(t)):
            if len(r) < 15 or r[0] == 'SYMBOL':
                continue
            sym, ser = r[0].strip(), r[1].strip()
            if ser not in ('EQ', 'BE', 'BZ', 'SM', 'ST'):
                continue
            v = [num(x) for x in (r[3], r[4], r[5], r[6], r[8], r[14], r[11])]
            rows.setdefault(sym, []).append((d,) + tuple(v))
    log(f'  delivery + OHLC: {got} of {len(days)} sessions')
    out = {}
    for sym, L in rows.items():
        L = rebase(sorted(L), (closes.get(sym) or {}).get('x'))
        dl = [x[6] for x in L[-20:] if x[6] is not None]
        gaps = [(x[2] / x[1] - 1, x[0]) for x in L if x[1] and x[2]]
        g = max(gaps, key=lambda y: abs(y[0])) if gaps else (None, None)      # signed: below or above, the page says which
        cs = []
        for a, b in zip(L, L[1:]):
            if not (a[3] and a[4] and b[3] and b[4]) or a[4] <= 0 or b[4] <= 0:
                continue
            beta = math.log(a[3] / a[4]) ** 2 + math.log(b[3] / b[4]) ** 2
            gam = math.log(max(a[3], b[3]) / min(a[4], b[4])) ** 2
            k = 3 - 2 * math.sqrt(2)
            al = (math.sqrt(2 * beta) - math.sqrt(beta)) / k - math.sqrt(gam / k)
            cs.append(max(0.0, 2 * (math.exp(al) - 1) / (1 + math.exp(al))))
        ami = [abs(x[5] / x[1] - 1) / (x[7] / 100) for x in L if x[1] and x[5] and x[7] and x[7] > 0]
        out[sym] = {'d20': round(sum(dl) / len(dl), 1) if dl else None,
                    'gap': round(g[0], 5) if g[0] is not None else None, 'gapd': g[1],
                    'cs': round(sum(cs) / len(cs), 5) if cs else None,
                    'ami': sum(ami) / len(ami) if ami else None, 'L': L}
    return out, got


def circuits(tr, band):
    for sym, o in tr.items():
        b = band.get(sym)
        lc = uc = 0
        last = None
        if b:
            for x in o['L']:
                prev, low, high, close = x[1], x[4], x[3], x[5]
                if not (prev and close):
                    continue
                r = close / prev - 1
                if r <= -(b / 100) + 0.0015 and low and abs(close - low) / close < 0.0005:
                    lc += 1
                    last = x[0]
                elif r >= b / 100 - 0.0015 and high and abs(close - high) / close < 0.0005:
                    uc += 1
        lc20 = sum(1 for x in o['L'][-20:] if b and x[1] and x[5] and x[5] / x[1] - 1 <= -(b / 100) + 0.0015
                   and x[4] and abs(x[5] - x[4]) / x[5] < 0.0005)
        o.update({'lc': lc, 'uc': uc, 'lcd': last, 'lc20': lc20})


def bands():
    t = get('https://nsearchives.nseindia.com/content/equities/sec_list.csv', js=False)
    out = {}
    if t:
        for r in csv.DictReader(io.StringIO(t)):
            v = num(r.get('Band'))
            if v:
                out[(r.get('Symbol') or '').strip()] = v
    log(f'  price bands: {len(out)}')
    return out


def surveillance():
    out = {}
    j = get('https://www.nseindia.com/api/reportASM')
    if j:
        for part in ('longterm', 'shortterm'):
            for r in (j.get(part) or {}).get('data') or []:
                s = (r.get('symbol') or '').strip()
                if s:
                    out[s] = ('LT' if part == 'longterm' else 'ST') + '-ASM ' + str(r.get('asmSurvIndicator') or '').replace('Stage ', '')
    g = get('https://www.nseindia.com/api/reportGSM')
    if isinstance(g, list):
        for r in g:
            s = (r.get('symbol') or '').strip()
            if s:
                out[s] = ((out.get(s) + ' · ') if out.get(s) else '') + 'GSM ' + str(r.get('gsmStage') or '')
    log(f'  surveillance (ASM/GSM): {len(out)}')
    return out, j is not None


def fo_lots():
    t = get('https://nsearchives.nseindia.com/content/fo/fo_mktlots.csv', js=False)
    out = {}
    if t:
        for r in csv.reader(io.StringIO(t)):
            if len(r) > 2 and r[1].strip() and r[1].strip() != 'SYMBOL':
                v = num(r[2])
                if v:
                    out[r[1].strip()] = int(v)
    log(f'  F&O lots: {len(out)}')
    return out


def pledges():
    j = get('https://www.nseindia.com/api/corporate-pledgedata?index=equities')
    out = {}
    if j and j.get('data'):
        names = {}
        for r in j['data']:
            out[r.get('comName')] = r
    log(f'  pledge rows: {len(out)}')
    return out


def shareholding(syms, by):
    os.makedirs(SHP, exist_ok=True)
    now = time.time()
    todo = []
    for s in syms:
        p = os.path.join(SHP, safe_name(s) + '.json')
        if not os.path.exists(p) or now - os.path.getmtime(p) > 45 * 86400:
            todo.append(s)
    todo.sort(key=lambda s: -(num((by.get(s) or {}).get('market_cap_cr')) or 0))   # larger companies first
    done = 0
    for s in todo[:SHP_BUDGET]:
        j = get('https://www.nseindia.com/api/corporate-share-holdings-master?index=equities&symbol=' + s.replace('&', '%26'))
        if isinstance(j, list):
            rows = []
            for r in j:
                d = iso(r.get('date'))
                if d:
                    rows.append([d, num(r.get('pr_and_prgrp'))])
            rows.sort()
            seen, ded = set(), []
            for r in rows:
                if r[0] not in seen:
                    seen.add(r[0]); ded.append(r)
            json.dump(ded[-8:], open(os.path.join(SHP, safe_name(s) + '.json'), 'w'))
            done += 1
    out = {}
    for s in syms:
        d = load(os.path.join(SHP, safe_name(s) + '.json'))
        if d:
            out[s] = [r[:2] for r in d]                # date, promoter %
    log(f'  shareholding: fetched {done} now ({len(todo) - done} still to fetch), {len(out)} on hand')
    return out


def relatives(closes, syms):
    R, keep = [], []
    for s in syms:
        c = np.array([x if x is not None else np.nan for x in closes[s]['c']], dtype=float)
        r = c[1:] / c[:-1] - 1
        if np.isfinite(r).sum() >= 200:
            R.append(r); keep.append(s)
    X = np.array(R)                                  # n x T
    X = X - np.nanmean(X, axis=1, keepdims=True)
    M = np.isfinite(X).astype(float)
    X = np.where(np.isfinite(X), X, 0.0)
    V = (X * X) @ M.T                                # v1.4.9: each pair over the days both traded; a listing's missing days counted as days of no move
    C = (X @ X.T) / (np.sqrt(V * V.T) + 1e-12)
    np.fill_diagonal(C, -2)
    out = {}
    for i, s in enumerate(keep):
        idx = np.argpartition(-C[i], 5)[:5]
        idx = idx[np.argsort(-C[i][idx])]
        out[s] = [[keep[j], round(float(C[i][j]), 2)] for j in idx]
    log(f'  relatives: {len(out)} names')
    return out


# ── events ────────────────────────────────────────────────────────────────────────────────────────────────────────
def ca_text(t):
    """NSE's own words for a corporate action, in plain ones: 'Bonus 3:1', 'Face Value Split (Sub-Division) - From
    Rs 10/- Per Share To Rs 2/- Per Share'."""
    t = re.sub(r'\s+', ' ', t or '').strip()
    m = re.search(r'split.*?from r[se]\.? ?([\d.]+).*?to r[se]\.? ?([\d.]+)', t, re.I)
    if m and float(m.group(2)) > 0:
        n = float(m.group(1)) / float(m.group(2))
        if n > 1 and abs(n - round(n)) < 1e-6:
            return f'split, each share becomes {round(n)}'
    m = re.fullmatch(r'bonus (?:issue )?(\d+) ?: ?(\d+)', t, re.I)
    if m:
        return f'bonus, {m.group(1)} new share{"" if m.group(1) == "1" else "s"} for every {m.group(2)} held'
    return t[:70]


def events(prev):
    today = date.today()
    up, res, deals, ok = {}, {}, {}, {'board': False, 'ca': False, 'deals': False}
    j = get(f'https://www.nseindia.com/api/corporate-board-meetings?index=equities&from_date={dmy(today)}&to_date={dmy(today + timedelta(days=75))}')
    if isinstance(j, list):
        ok['board'] = True
        for r in j:
            s, d = (r.get('bm_symbol') or '').strip(), iso(r.get('bm_date'))
            if s and d:
                pur = (r.get('bm_purpose') or '') + ' ' + (r.get('bm_desc') or '')
                kind = 'results' if 'financial result' in pur.lower() else 'board'
                txt = 'Results' if kind == 'results' else 'Board meeting: ' + re.sub(r'\s+', ' ', (r.get('bm_purpose') or 'other business'))[:60]
                up.setdefault(s, []).append([d, kind, txt])
    # the past year's results dates, in monthly pieces
    for k in range(13):
        a, b = today - timedelta(days=30 * (k + 1)), today - timedelta(days=30 * k + 1)
        j = get(f'https://www.nseindia.com/api/corporate-board-meetings?index=equities&from_date={dmy(a)}&to_date={dmy(b)}')
        if not isinstance(j, list):
            continue
        for r in j:
            s, d = (r.get('bm_symbol') or '').strip(), iso(r.get('bm_date'))
            pur = ((r.get('bm_purpose') or '') + ' ' + (r.get('bm_desc') or '')).lower()
            if s and d and 'financial result' in pur:
                res.setdefault(s, set()).add(d)
    res = {s: sorted(v) for s, v in res.items()}
    j = get(f'https://www.nseindia.com/api/corporates-corporateActions?index=equities&from_date={dmy(today)}&to_date={dmy(today + timedelta(days=75))}')
    if isinstance(j, list):
        ok['ca'] = True
        for r in j:
            s, d = (r.get('symbol') or '').strip(), iso(r.get('exDate'))
            if s and d and (r.get('series') or 'EQ') in ('EQ', 'BE', 'BZ', 'SM', 'ST'):
                up.setdefault(s, []).append([d, 'ex', 'Ex-date: ' + ca_text(r.get('subject'))])
    for kind, opt in (('bulk', 'bulk_deals'), ('block', 'block_deals')):
        for k in range(13):
            a, b = today - timedelta(days=7 * (k + 1)), today - timedelta(days=7 * k)
            j = get(f'https://www.nseindia.com/api/historicalOR/bulk-block-short-deals?optionType={opt}&from={dmy(a)}&to={dmy(b)}')
            if not j or not isinstance(j.get('data'), list):
                continue
            ok['deals'] = True
            for r in j['data']:
                s, d = (r.get('BD_SYMBOL') or '').strip(), iso(r.get('BD_DT_DATE'))
                if s and d:
                    deals.setdefault(s, []).append([d, kind, (r.get('BD_CLIENT_NAME') or '')[:60], r.get('BD_BUY_SELL') or '',
                                                    num(r.get('BD_QTY_TRD')), num(r.get('BD_TP_WATP'))])
    for s in deals:
        seen, ded = set(), []
        for x in sorted(deals[s], reverse=True):
            key = tuple(x)
            if key not in seen:
                seen.add(key); ded.append(x)
        deals[s] = ded[:12]
    for s in up:
        up[s] = sorted({tuple(x) for x in up[s]})
        up[s] = [list(x) for x in up[s]]
    p = prev or {}
    doc = {'generated_utc': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
           'basis': 'NSE corporate filings: board meetings, corporate actions, bulk and block deals.',
           'up': up if ok['board'] or ok['ca'] else p.get('up', {}), 'up_as_of': today.isoformat() if ok['board'] else p.get('up_as_of'),
           'res': res or p.get('res', {}), 'deals': deals if ok['deals'] else p.get('deals', {}),
           'deals_as_of': today.isoformat() if ok['deals'] else p.get('deals_as_of')}
    log(f'  events: {len(doc["up"])} names with something coming, {len(doc["res"])} with past results, {len(doc["deals"])} with deals')
    return doc


# ── v1.3.3: the market's calendar ───────────────────────────────────────────────────────────────────────────────
# What the Quant view's Calendar shows besides the companies' own dates. A rule covers what recurs on a known day; a
# table holds what its publisher fixes a year ahead. Each table names its source, and macro_events() logs a warning
# when one has under 75 days left, so the next year's dates are added before the calendar runs dry.
RBI_MPC = ['2026-04-08', '2026-06-05', '2026-08-05', '2026-10-07', '2026-12-04', '2027-02-05']
#   the last day of each meeting, when the decision is announced. RBI press release 2025-2026/2306 (23 Mar 2026),
#   "Meeting Schedule of the Monetary Policy Committee for 2026-2027". RBI publishes the next year's in March.
US_CPI = ['2026-11-10', '2026-12-10', '2027-01-13', '2027-02-11', '2027-03-10', '2027-04-13', '2027-05-12', '2027-06-10',
          '2027-07-14', '2027-08-11', '2027-09-14', '2027-10-14', '2027-11-10', '2027-12-10']
#   BLS, "Schedule of Releases for the Consumer Price Index" (bls.gov/schedule/news_release/cpi.htm), 8:30 am New York.
FOMC = ['2026-12-09', '2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-11-17']
#   the second day of each meeting, 2 pm New York. Read afresh from the Fed's own calendar each run (fomc_days());
#   this copy is only the fallback. The Fed's 26-27 Oct 2027 meeting is a strategy meeting, not a rate decision.
NSE_FIXED = {'01-26': 'Republic Day', '05-01': 'Maharashtra Day', '08-15': 'Independence Day', '10-02': 'Gandhi Jayanti',
             '12-25': 'Christmas'}
#   NSE is shut on these every year; the rest of its holidays come from nse-holidays.json (market_data.py), which
#   holds a year only once NSE has published it.
MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November',
          'December']
QUARTER = {2: 'October–December', 5: 'January–March', 8: 'April–June', 11: 'July–September'}


def fomc_days():
    """FOMC decision days from federalreserve.gov's calendar, merged with the table above."""
    out = set(FOMC)
    if NONET:
        return out
    try:
        import requests
        r = requests.get('https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm',
                         headers={'User-Agent': UA['User-Agent']}, timeout=25)
        t = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', r.text)))
        mo = '|'.join(MONTHS)
        got = 0
        for y, block in re.findall(r'(\d{4}) FOMC Meetings(.*?)(?=\d{4} FOMC Meetings|Back to Top|$)', t):
            # a note under a year can name the next year's first meeting ("... January 25-26, 2028"): its own year wins
            for m in re.finditer(r'\b(' + mo + r')\s+(\d{1,2})(?:\s*-\s*(?:(' + mo + r')\s+)?(\d{1,2}))?(?:,\s*(\d{4}))?\*?(?=(.{0,48}))', block):   # the tail is looked at, not consumed
                tail, pre = m.group(6).lower(), block[max(0, m.start() - 14):m.start()].lower()
                if 'released' in pre:                    # "Minutes (Released February 18, 2026)": not a meeting
                    continue
                if 'strategy' in tail or 'unscheduled' in tail or 'notation' in tail or 'cancel' in tail:
                    continue
                mon = MONTHS.index(m.group(3) or m.group(1)) + 1
                day = int(m.group(4) or m.group(2))
                out.add(date(int(m.group(5) or y), mon, day).isoformat())
                got += 1
        log(f'  fomc: {got} meetings read from the Fed')
    except Exception as e:
        log(f'  fomc: the Fed\'s calendar was not read ({e}); using the table')
    return out


def macro_events(today=None, days=400):
    """[[date, kind, region, label], ...] from today for `days` days. region: 'in' India, 'gl' global."""
    today = today or date.today()
    end = today + timedelta(days=days)
    hol = dict((load(os.path.join(SCR, 'nse-holidays.json'), {}) or {}).get('holidays') or {})
    for y in range(today.year, end.year + 1):
        for md, name in NSE_FIXED.items():
            hol.setdefault(f'{y}-{md}', name)

    def shut(d):
        return d.weekday() >= 5 or d.isoformat() in hol

    def nxt(d):                                      # the next working day, from d itself
        while shut(d):
            d += timedelta(days=1)
        return d

    def prv(d):                                      # the previous trading day, from d itself
        while shut(d):
            d -= timedelta(days=1)
        return d

    out = []

    def add(d, kind, reg, label):
        if isinstance(d, date):
            d = d.isoformat()
        if today.isoformat() <= d <= end.isoformat():
            out.append([d, kind, reg, label])

    for d in RBI_MPC:
        add(d, 'rbi', 'in', 'RBI policy: the repo rate decision')
    for d in sorted(fomc_days()):
        add(d, 'fed', 'gl', 'US Fed rate decision (after India’s close)')
    for i, d in enumerate(US_CPI):
        add(d, 'uscpi', 'gl', 'US inflation (CPI) for ' + MONTHS[(date.fromisoformat(d).month - 2) % 12] + ' (evening in India)')
    for k, v in sorted(hol.items()):
        d = date.fromisoformat(k)
        if d.weekday() < 5:
            add(d, 'holiday', 'in', 'NSE closed: ' + v)
    y, m = today.year, today.month
    while date(y, m, 1) <= end:
        first = date(y, m, 1)
        last = (date(y + (m == 12), m % 12 + 1, 1) - timedelta(days=1))
        add(nxt(date(y, m, 12)), 'cpi', 'in', 'India inflation (CPI) for ' + MONTHS[(m - 2) % 12])
        tue = last - timedelta(days=(last.weekday() - 1) % 7)            # the month's last Tuesday
        add(prv(tue), 'expiry', 'in', 'Nifty monthly F&O expiry')
        if m in QUARTER:
            add(prv(last), 'gdp', 'in', 'India GDP, the ' + QUARTER[m] + ' quarter')
            dl = date(y, m, 30) if m == 5 else date(y, m, 14)
            add(dl, 'results', 'in', 'Results due for the ' + QUARTER[m] + ' quarter' + (' and the year' if m == 5 else '') + ' (SEBI’s deadline)')
        if m == 1:
            add(nxt(date(y, 1, 7)), 'gdp', 'in', 'India GDP: the first estimate for the year')
        if m == 2:
            add(first, 'budget', 'in', 'Union Budget')
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    for name, tbl in (('RBI', RBI_MPC), ('US CPI', US_CPI), ('FOMC', FOMC)):
        left = (date.fromisoformat(max(tbl)) - today).days
        if left < 75:
            log(f'  ⚠ macro: the {name} dates end {max(tbl)} ({left} days): add its next schedule to quant_extra.py '
                f'as soon as it is published' + (' (RBI: usually in March)' if name == 'RBI' else ''))
    out.sort()
    return out


# ── the risk model ───────────────────────────────────────────────────────────────────────────────────────────────
def ewma_w(n, hl):
    lam = 0.5 ** (1 / hl)
    w = lam ** np.arange(n - 1, -1, -1)
    return w / w.sum()


def style_params(F, mc, est):
    """Per style: winsor bounds (1st/99th percentile), cap-weighted mean, equal-weighted s.d., over the estimation
    universe. The page applies the same numbers to any name, so a holding's exposure matches the model's."""
    P = {'lo': [], 'hi': [], 'mu': [], 'sd': []}
    for j in range(F.shape[1]):
        v = F[est, j]
        m = np.isfinite(v)
        lo, hi = np.percentile(v[m], 1), np.percentile(v[m], 99)
        vv = np.clip(v[m], lo, hi)
        w = mc[est][m]
        mu = float((vv * w).sum() / w.sum())
        sd = float(vv.std()) or 1.0
        for k, x in zip(('lo', 'hi', 'mu', 'sd'), (lo, hi, mu, sd)):
            P[k].append(round(float(x), 6))
    return P


def expose(F, P):
    Z = np.zeros_like(F)
    for j in range(F.shape[1]):
        v = np.clip(F[:, j], P['lo'][j], P['hi'][j])
        z = (v - P['mu'][j]) / P['sd'][j]
        Z[:, j] = np.where(np.isfinite(z), np.clip(z, -3, 3), 0.0)
    return Z


def risk_model(base, by, adv, closes):
    sessions = base['sessions']
    T = len(sessions) - 1
    syms = [s for s in closes if s in by]
    sec_of = {s: (by[s].get('sector') or 'Other') for s in syms}
    secs = sorted(set(sec_of.values()))
    n = len(syms)
    Rm = np.full((n, T), np.nan)
    for i, s in enumerate(syms):
        c = np.array([x if x is not None else np.nan for x in closes[s]['c']], dtype=float)
        if len(c) == T + 1:
            Rm[i] = c[1:] / c[:-1] - 1
    Rm[np.abs(Rm) > 0.6] = np.nan                    # a bad print, not a return
    Fm = np.array([[x if x is not None else np.nan for x in (closes[s].get('f') or [None] * 11)] for s in syms], dtype=float)
    mc = np.array([num(by[s].get('market_cap_cr')) or 0 for s in syms], dtype=float)
    fl = np.array([(num(by[s].get('float_pct')) or 100) / 100 for s in syms])
    ffmc = mc * np.clip(fl, 0.05, 1)
    have = np.isfinite(Rm).sum(axis=1)
    est = (have >= 120) & (mc > 0) & np.array([(adv.get(s) or 0) >= 0.5 for s in syms])
    P = style_params(Fm, mc, est)
    Z = expose(Fm, P)
    S = np.zeros((n, len(secs)))
    for i, s in enumerate(syms):
        S[i, secs.index(sec_of[s])] = 1
    X = np.hstack([S, Z])                            # sectors (they sum to the market) + styles
    K = X.shape[1]
    w = np.sqrt(np.maximum(ffmc, 1e-6))
    fr = np.zeros((T, K))
    U = np.full((n, T), np.nan)
    for t in range(T):
        y = Rm[:, t]
        m = est & np.isfinite(y)
        if m.sum() < K * 3:
            continue
        sw = np.sqrt(w[m])
        A = X[m] * sw[:, None]
        b = y[m] * sw
        f, *_ = np.linalg.lstsq(A, b, rcond=None)
        fr[t] = f
        mm = np.isfinite(y)
        U[mm, t] = y[mm] - X[mm] @ f
    # factor covariance: EWMA (half-life 90 sessions) + Newey-West, 2 lags; annualised
    wt = ewma_w(T, HL_VAR)
    Fc = (fr * wt[:, None]).T @ fr
    for l in range(1, NW_LAGS + 1):
        wl = ewma_w(T - l, HL_VAR)
        C = (fr[l:] * wl[:, None]).T @ fr[:-l]
        Fc += (1 - l / (NW_LAGS + 1)) * (C + C.T)
    Fc = (Fc + Fc.T) / 2 * 252
    # specific risk: EWMA of squared residuals, shrunk 30% toward its size decile, with a floor
    ws = ewma_w(T, HL_SPEC)
    U2 = np.where(np.isfinite(U), U * U, np.nan)
    num_ = np.nansum(U2 * ws[None, :], axis=1)
    den_ = np.nansum(np.where(np.isfinite(U2), 1.0, 0.0) * ws[None, :], axis=1)
    sv = np.where(den_ > 0.2, num_ / np.maximum(den_, 1e-12) * 252, np.nan)
    dec = np.zeros(n, dtype=int)
    okm = mc > 0
    if okm.sum() > 20:
        qs = np.percentile(mc[okm], np.arange(10, 100, 10))
        dec = np.searchsorted(qs, mc)
    dm = {d: np.nanmean(sv[(dec == d) & np.isfinite(sv)]) for d in range(10)}
    sv = np.array([0.7 * v + 0.3 * dm.get(dec[i], v) if np.isfinite(v) else np.nan for i, v in enumerate(sv)])
    sv = np.where(np.isfinite(sv), np.maximum(sv, SPEC_FLOOR ** 2), np.nan)
    idx = {s: i for i, s in enumerate(syms)}
    # benchmarks
    bench = {}
    for b, cons in (base.get('cons') or {}).items():
        xb, spec, tw = np.zeros(K), 0.0, 0.0
        for s, wgt in cons.items():
            i = idx.get(s)
            if i is None or not np.isfinite(sv[i]):
                continue
            xb += wgt * X[i]; spec += wgt * wgt * sv[i]; tw += wgt
        if tw > 0.8:
            xb /= tw; spec /= tw * tw
            bench[b] = {'x': [round(float(v), 5) for v in xb], 'spec': round(float(spec), 7),
                        'sigma': round(float(math.sqrt(xb @ Fc @ xb + spec)), 5), 'cover': round(tw, 3)}
    cal = calibrate(fr, U, X, Rm, base, idx, est)
    names = ['Sector: ' + s for s in secs] + ['Size', 'Value (earnings)', 'Value (book)', 'Quality (ROE)', 'Growth',
                                               'Momentum (12 months)', 'Volatility (120 sessions)', 'Liquidity',
                                               'Leverage', 'Dividend yield', 'Beta']
    doc = {'generated_utc': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'as_of': sessions[-1],
           'basis': 'Each session, a weighted cross-sectional regression of NSE stock returns (weights: the square root of '
                    'free-float market value) on sector memberships and 11 textbook style exposures, standardised over the '
                    'estimation universe. Exposures are today\'s; prices are official closes.',
           'est_n': int(est.sum()), 'hl': {'var': HL_VAR, 'spec': HL_SPEC, 'nw': NW_LAGS, 'floor': SPEC_FLOOR},
           'sectors': secs, 'factors': names, 'nsec': len(secs), 'styles': STYLES, 'P': P,
           'F': [[round(float(v), 8) for v in row] for row in Fc],
           'fr': [[round(float(v), 6) for v in row] for row in fr],
           'sym': {s: [secs.index(sec_of[s]), round(float(sv[i]), 6) if np.isfinite(sv[i]) else None] for s, i in idx.items()},
           'bench': bench, 'cal': cal}
    log(f'  risk model: {int(est.sum())} names in the estimation universe, {K} factors, {len(bench)} benchmarks; '
        f'calibration {cal}')
    return doc


def calibrate(fr, U, X, Rm, base, idx, est):
    """Out of sample: from session 126 on, forecast each day's volatility with only the days before it, then compare.
    For the SmallMicro benchmark (its constituents, cap-weighted) and 100 random 15-stock equal-weight portfolios."""
    T, K = fr.shape
    t0 = 126
    lam = 0.5 ** (1 / HL_VAR)
    lam_s = 0.5 ** (1 / HL_SPEC)
    rng = random.Random(7)
    cons = (base.get('cons') or {}).get('sm') or {}
    full = [i for i in range(Rm.shape[0]) if np.isfinite(Rm[i]).all()]
    ports = []
    ci = [(idx[s], w) for s, w in cons.items() if s in idx and idx[s] in full]
    if ci:
        tw = sum(w for _, w in ci)
        ports.append(('bench', np.array([i for i, _ in ci]), np.array([w / tw for _, w in ci])))
    pool = [i for i in full if est[i]]
    for k in range(100):
        sel = np.array(rng.sample(pool, 15))
        ports.append(('rand', sel, np.full(15, 1 / 15)))
    Fc = np.cov(fr[:t0].T)
    Ut = U[:, :t0]
    cnt = np.isfinite(Ut).sum(axis=1)
    D = np.where(cnt > 10, np.nansum(np.where(np.isfinite(Ut), Ut * Ut, 0.0), axis=1) / np.maximum(cnt, 1), np.nan)
    D = np.where(np.isfinite(D), D, np.nanmean(D))
    z = {i: [] for i in range(len(ports))}
    br = {i: 0 for i in range(len(ports))}
    for t in range(t0, T):
        for k, (kind, sel, wv) in enumerate(ports):
            xp = wv @ X[sel]
            s2 = xp @ Fc @ xp + (wv * wv) @ D[sel]
            r = float(wv @ Rm[sel, t])
            sd_ = math.sqrt(max(s2, 1e-12))
            z[k].append(r / sd_)
            if r < -1.6449 * sd_:
                br[k] += 1
        f = fr[t][:, None]
        Fc = lam * Fc + (1 - lam) * (f @ f.T)
        u = U[:, t]
        D = np.where(np.isfinite(u), lam_s * D + (1 - lam_s) * u * u, D)
    n = T - t0
    out = {'days': n, 'from': base['sessions'][t0 + 1], 'to': base['sessions'][-1]}
    bias = [float(np.std(z[k])) for k in range(len(ports))]
    if ports and ports[0][0] == 'bench':
        out['bench'] = {'bias': round(bias[0], 3), 'breach': round(br[0] / n, 4)}
        rb = bias[1:]; rbr = [br[k] / n for k in range(1, len(ports))]
    else:
        rb = bias; rbr = [br[k] / n for k in range(len(ports))]
    out['rand'] = {'n': len(rb), 'bias': round(float(np.median(rb)), 3), 'bias_p10': round(float(np.percentile(rb, 10)), 3),
                   'bias_p90': round(float(np.percentile(rb, 90)), 3), 'breach': round(float(np.mean(rbr)), 4)}
    return out


# ── macro ────────────────────────────────────────────────────────────────────────────────────────────────────────
def macro(base, prev):
    if NONET:
        return prev
    try:
        import yfinance as yf
    except Exception as e:
        log('  macro: yfinance missing,', e)
        return prev
    sessions = base['sessions']
    out = {'generated_utc': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'as_of': sessions[-1],
           'basis': 'Yahoo Finance daily closes, each taken on or before the NSE session.', 'sessions': sessions, 'series': {}}
    for key, tk, name in (('usdinr', 'INR=X', 'USD/INR'), ('brent', 'BZ=F', 'Brent crude ($)'), ('gold', 'GC=F', 'Gold ($/oz)')):
        try:
            h = yf.download(tk, start=sessions[0], end=(datetime.strptime(sessions[-1], '%Y-%m-%d') + timedelta(days=2)).strftime('%Y-%m-%d'),
                            progress=False, auto_adjust=False)
            col = h['Close']
            if hasattr(col, 'columns'):
                col = col.iloc[:, 0]
            ser = {d.strftime('%Y-%m-%d'): float(v) for d, v in col.dropna().items()}
            ds = sorted(ser)
            al, j, last = [], 0, None
            for d in sessions:
                while j < len(ds) and ds[j] <= d:
                    last = ser[ds[j]]; j += 1
                al.append(round(last, 4) if last is not None else None)
            if sum(1 for v in al if v is not None) > 200:
                out['series'][key] = {'name': name, 'c': al}
        except Exception as e:
            log(f'  macro {tk}:', e)
        time.sleep(1)
    if len(out['series']) < 2 and prev:
        return prev
    log(f'  macro: {list(out["series"])}')
    return out


# ── main ─────────────────────────────────────────────────────────────────────────────────────────────────────────
def main():
    t0 = time.time()
    base, by, adv, closes = inputs()
    sessions = base['sessions']
    log(f'quant_extra: {len(closes)} names, sessions {sessions[0]} -> {sessions[-1]}' + (' (no network)' if NONET else ''))
    prev_x = load(os.path.join(SCR, 'qx-extra.json'), {}) or {}
    pcol = prev_x.get('cols') or []
    prow = prev_x.get('rows') or {}

    def old(sym, k):
        r = prow.get(sym)
        return r[pcol.index(k)] if r and k in pcol else None

    tr, got = trading(sessions, closes)
    band = bands() or {s: old(s, 'band') for s in prow}
    circuits(tr, band)
    surv, surv_ok = surveillance()
    lots = fo_lots()
    pl = pledges()
    syms = sorted(closes)
    shp = shareholding([s for s in syms if s in by], by)
    rel = relatives(closes, [s for s in syms if s in by])          # stocks only: an index fund is not a peer
    ami = {s: o['ami'] for s, o in tr.items() if o.get('ami') is not None}
    av = sorted(ami.values())
    d20s = sorted(o['d20'] for o in tr.values() if o.get('d20') is not None)
    name_of = {s: (by.get(s) or {}).get('name') for s in syms}
    pl_by_name = {}
    for k, r in pl.items():
        pl_by_name[re.sub(r'[^a-z0-9]', '', str(k).lower().replace('limited', '').replace('ltd', ''))] = r
    cols = ['d20', 'band', 'lc', 'lc20', 'lcd', 'uc', 'gap', 'gapd', 'cs', 'illp', 'surv', 'fo', 'plp', 'plt', 'pld', 'shp', 'nb']
    rows = {}
    for s in syms:
        o = tr.get(s) or {}
        pr = None
        nm = name_of.get(s)
        if nm:
            pr = pl_by_name.get(re.sub(r'[^a-z0-9]', '', nm.lower().replace('limited', '').replace('ltd', '')))
        illp = None
        if s in ami and av:
            illp = round(100 * (np.searchsorted(av, ami[s]) / len(av)))
        row = [o.get('d20', old(s, 'd20')), band.get(s), o.get('lc'), o.get('lc20'), o.get('lcd'), o.get('uc'),
               o.get('gap'), o.get('gapd'), o.get('cs'), illp,
               (surv.get(s) or '') if surv_ok else old(s, 'surv'), lots.get(s) if lots else old(s, 'fo'),
               num(pr.get('percPromoterShares')) if pr else (old(s, 'plp') if not pl else None),
               num(pr.get('percTotShares')) if pr else (old(s, 'plt') if not pl else None),
               iso(pr.get('shp')) if pr else None, shp.get(s), rel.get(s)]
        rows[s] = row
    doc = {'generated_utc': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'as_of': sessions[-1],
           'basis': f'NSE: security-wise delivery and OHLC ({got} sessions), the price-band list, ASM/GSM reports, F&O lots, '
                    'promoter pledges and the shareholding pattern; correlations from the Quant view\'s year of closes.',
           'd20_median': d20s[len(d20s) // 2] if d20s else None, 'cols': cols, 'rows': rows}
    dump(os.path.join(SCR, 'qx-extra.json'), doc)
    ev = events(load(os.path.join(SCR, 'events.json')))
    try:
        ev['macro'], ev['macro_as_of'] = macro_events(), date.today().isoformat()
        log(f"  macro: {len(ev['macro'])} market dates")
    except Exception as e:
        log(f'  macro failed: {e}')
        prev_ev = load(os.path.join(SCR, 'events.json')) or {}
        ev['macro'], ev['macro_as_of'] = prev_ev.get('macro') or [], prev_ev.get('macro_as_of')
    dump(os.path.join(SCR, 'events.json'), ev)
    rm = risk_model(base, by, adv, closes)
    dump(os.path.join(SCR, 'rm.json'), rm)
    mac = macro(base, load(os.path.join(SCR, 'macro.json')))
    if mac:
        dump(os.path.join(SCR, 'macro.json'), mac)
    log(f'quant_extra done in {time.time() - t0:.0f}s')


if __name__ == '__main__':
    main()
