"""screener/quant_data.py — v1.2.0, the Quant view's data (the quant-view plan of 16 Dec 2026, DP1–DP5).

Writes
  docs/screener/qx/<SYM>.json    one file per stock and ETF in the WHOLE universe, never just the lists, so no file
                                 says what is on a list:
      {"c": [adjusted official closes, aligned to quant-base.json's "sessions", null where it did not trade],
       "s": [its return in each stress window, null where it was not listed or no history was found],
       "f": [characteristics, in the order of quant-base.json's "fcols"]}
  docs/screener/quant-base.json  the sessions, the benchmarks' TRI, the style and size series, each benchmark's
                                 constituents with weights, the reference statistics for style tilts, industry peers,
                                 the stress windows and the risk-free rate.

ADJUSTED CLOSES WITHOUT A SECOND SOURCE. NSE's UDiFF bhavcopy carries PrvsClsgPric, and on an ex-date NSE sets it to the
previous close ADJUSTED for the split, bonus or rights issue. So ClsPric / PrvsClsgPric - 1 is the session's return with
the corporate action taken out, and chaining those returns back from the last close gives a split-adjusted series.
(Dividends are not added back: these are price returns, and the benchmarks below are TRI, so the comparison is
slightly conservative for the portfolio.)

THE STRESS WINDOWS (Q9) need history from 2008 onwards, which the bhavcopy archive here does not keep. `--stress`
fetches each name's weekly adjusted closes from Yahoo once (about 15 minutes) into screener/data/quant-stress.json;
the daily build only reads that file. A name with no history there is replayed from its beta, and the page says so.

IP: nothing here is a model factor. The characteristics are textbook ones on public data, and where a model input
uses a window, the statistic here uses a different standard one (checked against IP/).

    python3 screener/quant_data.py            # build and write
    python3 screener/quant_data.py --dry      # build, print a summary, write nothing
    python3 screener/quant_data.py --stress   # one-off: refresh the stress-window returns from Yahoo, then build
"""
import csv, io, json, math, os, re, sys, time, zipfile
from datetime import date, datetime, timedelta, timezone

ROOT  = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS  = os.path.join(ROOT, 'docs')
SCR   = os.path.join(DOCS, 'screener')
QX    = os.path.join(SCR, 'qx')
CACHE = os.environ.get('MFC_CACHE') or os.path.join(ROOT, 'screener', 'data')
DRY   = '--dry' in sys.argv
N_SESS = 253                      # 253 closes = 252 daily returns
RF_PCT = 5.50                     # the 91-day T-bill yield, % a year. Set by hand once a month (RF_SET below).
RF_SET = '2026-12-16'
UA = {'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
                    '(KHTML, like Gecko) Chrome/141.0 Safari/537.36'}
SERIES = ('EQ', 'BE', 'BZ', 'SM', 'ST')

# the benchmarks the dashboard measures each book against (as the strategy pages say)
BENCH = {
    'sm': ('NIFTY SMALLCAP 250', 'Nifty Smallcap 250 TRI'),
    'lm': ('NIFTY LARGEMIDCAP 250', 'Nifty LargeMidcap 250 TRI'),
    'ma': ('NIFTY 50', 'Nifty 50 TRI'),
    'n100': ('NIFTY 100', 'Nifty 100 TRI'),          # the large leg of the size spread
}
# public NSE style indices, through the ETFs that track them (closes from the same bhavcopy)
STYLE = {'mom': ('MOM30IETF', 'Nifty200 Momentum 30'), 'qual': ('QUAL30IETF', 'Nifty200 Quality 30'),
         'val': ('VAL30IETF', 'Nifty200 Value 30'), 'lowvol': ('LOWVOLIETF', 'Nifty 100 Low Volatility 30')}
MA_ETFS = ['NIFTYBEES', 'JUNIORBEES', 'MID150BEES', 'HDFCSML250', 'SILVERBEES', 'GOLDBEES', 'GILT5YBEES', 'MON100',
           'LIQUIDBEES', 'BANKBEES', 'ITBEES', 'CPSEETF', 'EBBETF0431', 'MAFANG'] + [v[0] for v in STYLE.values()]
CONS = {'sm': [('ind_niftysmallcap250list.csv', 1.0)],
        'lm': [('ind_nifty100list.csv', 0.5), ('ind_niftymidcap150list.csv', 0.5)],   # LargeMidcap 250 = 50/50 by design
        'ma': [('ind_nifty50list.csv', 1.0)]}
# Q9: windows on today's holdings. Dates are the benchmark's own peak and trough sessions, near enough.
WINDOWS = [
    {'k': 'gfc',  'label': 'The 2008 crisis',        'from': '2008-01-08', 'to': '2008-10-27'},
    {'k': 'covid', 'label': 'The Covid crash',       'from': '2020-02-19', 'to': '2020-03-23'},
    {'k': 'rate', 'label': 'The 2022 rate shock',    'from': '2022-01-17', 'to': '2022-06-17'},
    {'k': 'small', 'label': 'The 2024–25 small-cap fall', 'from': '2024-09-24', 'to': '2025-02-28'},
]
FCOLS = ['size', 'ey', 'bp', 'roe', 'growth', 'mom12', 'vol120', 'liq', 'de', 'dy', 'beta']


def log(*a):
    print(*a, flush=True)


def safe_name(sym):                              # the same rule export_static.py uses for co/ and hist/
    return re.sub(r'[^A-Za-z0-9._-]', '_', str(sym))


# ── NSE: the UDiFF bhavcopy, with the adjusted previous close ────────────────────────────────────────────────────
def fetch_day(day):
    """{sym: (close, prev_close, traded value ₹, series)} for one session, or None (a holiday, or not out yet)."""
    d = os.path.join(CACHE, 'bhavq')
    os.makedirs(d, exist_ok=True)
    p = os.path.join(d, f'cm_{day:%Y%m%d}.csv')
    miss = os.path.join(d, f'none_{day:%Y%m%d}')
    if os.path.exists(miss):
        return None
    if not os.path.exists(p):
        import requests
        u = f'https://nsearchives.nseindia.com/content/cm/BhavCopy_NSE_CM_0_0_0_{day:%Y%m%d}_F_0000.csv.zip'
        raw = None
        for attempt in range(3):
            try:
                r = requests.get(u, headers=UA, timeout=40)
                if r.status_code == 200 and r.content[:2] == b'PK':
                    z = zipfile.ZipFile(io.BytesIO(r.content))
                    raw = z.read(z.namelist()[0]).decode('utf-8', 'replace')
                    break
                if r.status_code == 404:
                    break
            except Exception:
                time.sleep(1.5 * (attempt + 1))
        if raw is None:
            if (date.today() - day).days > 4:    # an old day with no file is a holiday: remember it
                open(miss, 'w').close()
            return None
        keep = ['TckrSymb,SctySrs,ClsPric,PrvsClsgPric,TtlTrfVal']
        for row in csv.DictReader(io.StringIO(raw)):
            if row.get('SctySrs') in SERIES:
                keep.append(f"{row['TckrSymb']},{row['SctySrs']},{row['ClsPric']},{row.get('PrvsClsgPric') or ''},{row['TtlTrfVal']}")
        with open(p, 'w', encoding='utf-8') as f:
            f.write('\n'.join(keep) + '\n')
        time.sleep(0.35)
    out = {}
    with open(p, encoding='utf-8') as f:
        for row in csv.DictReader(f):
            try:
                c = float(row['ClsPric'] or 0)
                pv = float(row['PrvsClsgPric'] or 0)
                v = float(row['TtlTrfVal'] or 0)
            except Exception:
                continue
            s = row['TckrSymb']
            if c <= 0:
                continue
            if s not in out or row['SctySrs'] == 'EQ':
                out[s] = (c, pv, v, row['SctySrs'])
    return out


def load_sessions(n):
    got, day, checked = [], date.today(), 0
    while len(got) < n and checked < int(n * 1.6) + 20:
        if day.weekday() < 5:
            b = fetch_day(day)
            if b:
                got.append((day.isoformat(), b))
        checked += 1
        day -= timedelta(days=1)
    got.reverse()
    return got


# Split and bonus factors seen on NSE: 1:1 bonus = 2, 1:2 bonus = 1.5, FV 10 → 2 = 5, and so on; and consolidations.
FACTORS = sorted({1.2, 1.25, 4 / 3, 1.5, 5 / 3, 1.75, 2, 2.5, 3, 4, 5, 6, 7, 8, 10, 15, 20, 25, 50, 100} |
                 {1 / x for x in (2, 2.5, 3, 4, 5, 10, 20, 25, 50, 100)})


def split_factor(prev, close):
    """The corporate-action factor behind a move beyond ±25% (more than any daily price band allows for most
    names), or None. NSE's PrvsClsgPric is NOT adjusted on an ex-date (KOTAKBANK's 1:5 split, 14 Jan 2026, reads
    2132.60 → 421.00), so the factor is read from the jump: the 'nice' ratio that leaves the smallest real move,
    accepted only when that move is within ±12%."""
    r = close / prev - 1
    if abs(r) <= 0.25:
        return None
    best, bm = None, 1e9
    for k in FACTORS:
        m = abs(close * k / prev - 1)
        if m < bm:
            best, bm = k, m
    tol = 0.03 if 1 / 1.4 < best < 1.4 else 0.12   # a 1:4 or 1:3 bonus is rare, a −27% day is not: hold those to ±3%
    return best if bm <= tol else None


def adjusted(sessions, sym):
    """Adjusted closes for one symbol, aligned to the sessions, None where it did not trade; the splits found
    [(session, factor)]; and the moves beyond ±35% no factor explains (DP5)."""
    n = len(sessions)
    raw = [s[1].get(sym) for s in sessions]
    idx = [i for i in range(n) if raw[i]]
    out = [None] * n
    if not idx:
        return out, [], []
    splits, odd = [], []
    last = idx[-1]
    out[last] = raw[last][0]
    for a, b in zip(reversed(idx[:-1]), reversed(idx[1:])):
        cb = raw[b][0]
        pb = raw[b][1] if raw[b][1] > 0 else raw[a][0]
        k = split_factor(pb, cb)
        if k:
            splits.append((sessions[b][0], round(k, 4)))
            r = cb * k / pb - 1
        else:
            r = cb / pb - 1
            if abs(r) > 0.35:
                odd.append((sessions[b][0], round(r, 3)))
        out[a] = out[b] / (1 + r)
    return [None if x is None else round(x, 4 if x < 10 else 2) for x in out], splits, odd


# ── NSE Indices: total-return index closes (the same service index_nifty50.py reads) ────────────────────────────
def fetch_tri(name, start, end):
    import requests
    page = 'https://www.niftyindices.com/reports/historical-data'
    url = 'https://www.niftyindices.com/BackPage/getTotalReturnIndexString'
    s = requests.Session()
    s.get(page, headers={'User-Agent': UA['User-Agent']}, timeout=30)
    hdr = {'User-Agent': UA['User-Agent'], 'Content-Type': 'application/json; charset=utf-8',
           'Accept': 'application/json, text/javascript, */*; q=0.01', 'X-Requested-With': 'XMLHttpRequest',
           'Origin': 'https://www.niftyindices.com', 'Referer': page}
    out, a = {}, start
    while a <= end:
        b = min(a + timedelta(days=364), end)
        cinfo = ("{'name':'%s','startDate':'%s','endDate':'%s','indexName':'%s'}"
                 % (name, a.strftime('%d-%b-%Y'), b.strftime('%d-%b-%Y'), name))
        rows = None
        for attempt in range(4):
            try:
                r = s.post(url, headers=hdr, data=json.dumps({'cinfo': cinfo}), timeout=60)
                r.raise_for_status()
                rows = json.loads(r.text)
                if isinstance(rows, dict) and 'd' in rows:
                    rows = json.loads(rows['d'])
                if not isinstance(rows, list):
                    raise ValueError('unexpected reply')
                break
            except Exception:
                rows = None
                time.sleep(2.0 * (attempt + 1))
        if rows is None:
            raise RuntimeError(f'niftyindices.com gave no TRI for {name} {a}..{b}')
        for row in rows:
            try:
                d = datetime.strptime(str(row['Date']).strip(), '%d %b %Y').date()
                out[d.isoformat()] = float(str(row['TotalReturnsIndex']).replace(',', ''))
            except Exception:
                continue
        a = b + timedelta(days=1)
        time.sleep(0.6)
    return out


def tri_cached(key, start):
    """The TRI's daily closes since `start`, cached by year: past years are fetched once."""
    name = BENCH[key][0]
    p = os.path.join(CACHE, f'quant-tri-{key}.json')
    have = {}
    if os.path.exists(p):
        try:
            have = json.load(open(p))
        except Exception:
            have = {}
    today = date.today()
    years = range(start.year, today.year + 1)
    for y in years:
        got = [d for d in have if d.startswith(str(y))]
        done = y < today.year and len(got) > 200
        if done:
            continue
        a = max(date(y, 1, 1), start)
        b = min(date(y, 12, 31), today)
        try:
            have.update(fetch_tri(name, a, b))
        except Exception as e:
            log(f'  {name} {y}: {e}')
    if not DRY:
        with open(p, 'w') as f:
            json.dump(have, f, separators=(',', ':'))
    return have


# ── NSE constituents (cached by market_data.py; Nifty 50 fetched here if missing) ────────────────────────────────
def constituents(fn):
    p = os.path.join(CACHE, 'nse', fn)
    if not os.path.exists(p) or (time.time() - os.path.getmtime(p)) > 6 * 86400:
        try:
            import requests
            r = requests.get('https://nsearchives.nseindia.com/content/indices/' + fn, headers=UA, timeout=25)
            if r.status_code == 200 and 'Symbol' in r.text[:300]:
                os.makedirs(os.path.dirname(p), exist_ok=True)
                with open(p, 'w', encoding='utf-8') as f:
                    f.write(r.text)
        except Exception as e:
            log(f'  constituents {fn}: {e}')
    if not os.path.exists(p):
        return []
    with open(p, encoding='utf-8') as f:
        return [(r.get('Symbol') or '').strip() for r in csv.DictReader(f) if (r.get('Symbol') or '').strip()]


# ── Yahoo, once: each name's return in each stress window ───────────────────────────────────────────────────────
def stress_fetch(symbols):
    """Each name's return in each stress window, from Yahoo's weekly adjusted closes through yfinance (which keeps
    the session cookie Yahoo now wants). Batches of 60; a name Yahoo does not know is remembered as empty."""
    import warnings
    warnings.filterwarnings('ignore')
    import yfinance as yf
    p = os.path.join(CACHE, 'quant-stress.json')
    have = json.load(open(p)) if os.path.exists(p) else {}
    want = [s for s in symbols if s not in have or (time.time() - have[s].get('t', 0)) > 120 * 86400]
    t0 = time.time()
    for i in range(0, len(want), 60):
        part = want[i:i + 60]
        tick = {s + '.NS': s for s in part}
        d = None
        for attempt in range(3):
            try:
                d = yf.download(list(tick), start='2007-12-01', end='2025-04-01', interval='1wk', auto_adjust=True,
                                progress=False, group_by='ticker', threads=True)
                break
            except Exception as e:
                log(f'  yahoo batch {i}: {e}')
                time.sleep(20 * (attempt + 1))
        for t, sym in tick.items():
            rec = {'t': time.time(), 'w': {}}
            try:
                s = (d[t]['Close'] if len(tick) > 1 else d['Close']).dropna()
                pts = [(ix.strftime('%Y-%m-%d'), float(v)) for ix, v in s.items() if float(v) > 0]
                for w in WINDOWS:
                    a = [x for dd, x in pts if dd <= w['from']]
                    b = [x for dd, x in pts if dd <= w['to']]
                    if a and b and pts[0][0] <= w['from']:
                        rec['w'][w['k']] = round(b[-1] / a[-1] - 1, 4)
            except Exception:
                pass
            have[sym] = rec
        log(f'  stress {min(i + 60, len(want))}/{len(want)} ({time.time() - t0:.0f}s)')
        with open(p, 'w') as f:
            json.dump(have, f, separators=(',', ':'))
        time.sleep(1.5)
    return have


# ── statistics ──────────────────────────────────────────────────────────────────────────────────────────────────
def rets(c):
    out, last = [], None
    for x in c:
        if x is None:
            out.append(None)
            continue
        out.append(None if last is None else x / last - 1)
        last = x
    return out


def vol(c, n):
    r = [x for x in rets(c)[-n:] if x is not None]
    if len(r) < n * 0.6:
        return None
    m = sum(r) / len(r)
    return math.sqrt(sum((x - m) ** 2 for x in r) / (len(r) - 1)) * math.sqrt(252)


def ret12(c):
    v = [x for x in c if x is not None]
    if len(v) < 200 or c[-1] is None:
        return None
    first = next(x for x in c if x is not None)
    return c[-1] / first - 1


def num(x):
    try:
        x = float(x)
        return x if math.isfinite(x) else None
    except Exception:
        return None


def pctiles(vals, qs=(0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100)):
    v = sorted(x for x in vals if x is not None)
    if len(v) < 5:
        return None
    out = []
    for q in qs:
        k = (len(v) - 1) * q / 100
        f, c = math.floor(k), math.ceil(k)
        out.append(round(v[f] + (v[c] - v[f]) * (k - f), 4))
    return out


def window_rec(series, w):
    """Benchmark move in the window and months to get back to its starting level after it."""
    ds = sorted(series)
    a = [d for d in ds if d <= w['from']]
    b = [d for d in ds if d <= w['to']]
    if not a or not b:
        return None
    s0, s1 = series[a[-1]], series[b[-1]]
    back = None
    for d in ds:
        if d > b[-1] and series[d] >= s0:
            d0, d1 = date.fromisoformat(b[-1]), date.fromisoformat(d)
            back = round((d1 - d0).days / 30.44, 1)
            break
    return {'r': round(s1 / s0 - 1, 4), 'back': back}


def month_backs(ser):
    """v1.3.3 — for each month in long[k]['months'] (the same months, the same order): how long the index took, from the
    last session of that month, to get back to where it started the month (the previous month's last close). In months
    of 30.44 days, as window_rec() measures the stress windows; 0 for a month it did not fall, None if not back yet.
    The Quant view reads it for whichever month is the strategy's worst backtest month, so a new worst month needs no
    change here."""
    import bisect
    ds = sorted(ser)
    last = {}
    for d in ds:
        last[d[:7]] = d
    keys = sorted(last)
    out = []
    for i in range(1, len(keys)):
        e, p0 = last[keys[i]], ser[last[keys[i - 1]]]
        if ser[e] >= p0:
            out.append(0)
            continue
        back = None
        for d in ds[bisect.bisect_right(ds, e):]:
            if ser[d] >= p0:
                back = round((date.fromisoformat(d) - date.fromisoformat(e)).days / 30.44, 1)
                break
        out.append(back)
    return out


def main():
    t0 = time.time()
    lite = json.load(open(os.path.join(SCR, 'stocks-lite.json')))
    stocks = lite['stocks'] if isinstance(lite, dict) else lite
    by = {s.get('symbol'): s for s in stocks if s.get('symbol')}
    sig = json.load(open(os.path.join(SCR, 'signals.json')))
    srows = sig['rows'] if isinstance(sig['rows'], dict) else dict(sig['rows'])
    iadv = sig['cols'].index('adv')
    beta = {}
    try:
        bj = json.load(open(os.path.join(SCR, 'beta.json')))
        rows = bj['rows']
        if isinstance(rows, dict):
            beta = {k: (v[0] if isinstance(v, list) else v) for k, v in rows.items()}
        else:
            for r in rows:
                if isinstance(r, list) and len(r) >= 2:
                    beta[r[0]] = r[1]
                elif isinstance(r, dict):
                    beta[r.get('s') or r.get('symbol')] = r.get('b') or r.get('beta')
    except Exception as e:
        log('beta.json:', e)
    universe = sorted(set(by) | set(MA_ETFS))

    if '--stress' in sys.argv:
        log(f'stress windows: {len(universe)} names from Yahoo, weekly adjusted closes')
        stress_fetch(universe)

    log('sessions: fetching the bhavcopy (cached after the first run)')
    sessions = load_sessions(N_SESS)
    if len(sessions) < 200:
        raise SystemExit(f'only {len(sessions)} sessions — refusing to publish')
    dates = [d for d, _ in sessions]
    log(f'  {len(dates)} sessions, {dates[0]} -> {dates[-1]}')

    # DP5: the newest session must not be older than the market file's own date
    try:
        mk = json.load(open(os.path.join(SCR, 'market.json')))
        if mk.get('as_of') and dates[-1] < mk['as_of']:
            raise SystemExit(f'the bhavcopy ends {dates[-1]}, older than market.json ({mk["as_of"]}) — refusing to publish')
    except FileNotFoundError:
        pass

    closes, nsplit, odd = {}, 0, {}
    for sym in universe:
        c, sp, od = adjusted(sessions, sym)
        if any(x is not None for x in c):
            closes[sym] = c
        nsplit += len(sp)
        if od:
            odd[sym] = od
    cover = sum(1 for s in by if s in closes) / max(1, len(by))
    log(f'  closes for {len(closes)} names; {cover:.1%} of the snapshot; {nsplit} splits or bonuses adjusted; '
        f'{len(odd)} names with a move beyond ±35% that no factor explains')
    for s, od in list(odd.items())[:12]:
        log(f'    {s}: {od}')
    if cover < 0.95:
        raise SystemExit(f'qx/ would cover only {cover:.1%} of the universe — refusing to publish')
    if len(odd) > 25:                             # DP5: a split no factor explains, in more than a handful of names
        raise SystemExit(f'{len(odd)} names move beyond ±35% in a day with no split factor — refusing to publish')

    # characteristics, raw (style tilts are z-scored in the page against the benchmark's reference statistics)
    feats = {}
    for sym in closes:
        s = by.get(sym) or {}
        mc = num(s.get('market_cap_cr'))
        pe, pb = num(s.get('pe_ratio')), num(s.get('pb_ratio'))
        adv = None
        r = srows.get(sym)
        if r:
            adv = num(r[iadv])
        g = num(s.get('earnings_growth'))
        if g is None:
            g = num(s.get('revenue_growth'))
        f = [
            round(math.log10(mc), 3) if mc and mc > 0 else None,
            round(1 / pe, 4) if pe and pe > 0 else (num(s.get('earnings_yield')) / 100 if num(s.get('earnings_yield')) is not None else None),
            round(1 / pb, 4) if pb and pb > 0 else None,
            num(s.get('roe')),
            g,
            None if ret12(closes[sym]) is None else round(ret12(closes[sym]), 4),
            None if vol(closes[sym], 120) is None else round(vol(closes[sym], 120), 4),
            round(math.log10(adv), 3) if adv and adv > 0 else None,
            num(s.get('debt_to_equity')),
            num(s.get('dividend_yield')),
            None if beta.get(sym) is None else round(float(beta[sym]), 3),
        ]
        feats[sym] = f

    # constituents with weights: free-float market cap, the way bench-attr.json estimates them
    cons = {}
    for k, legs in CONS.items():
        w = {}
        for fn, share in legs:
            syms = constituents(fn)
            ff = {}
            for sym in syms:
                s = by.get(sym) or {}
                mc, fl = num(s.get('market_cap_cr')), num(s.get('float_pct'))
                if mc and mc > 0:
                    ff[sym] = mc * ((fl or 100) / 100)
            tot = sum(ff.values())
            for sym, v in ff.items():
                w[sym] = w.get(sym, 0) + share * v / tot
        cons[k] = {s: round(v, 6) for s, v in sorted(w.items(), key=lambda x: -x[1])}
        log(f'  constituents {k}: {len(cons[k])}')

    # reference statistics per benchmark: weighted mean and cross-sectional spread of each characteristic
    ref = {}
    for k, w in cons.items():
        st = []
        for j in range(len(FCOLS)):
            pts = [(feats[s][j], w[s]) for s in w if s in feats and feats[s][j] is not None]
            if len(pts) < 10:
                st.append(None)
                continue
            vs = sorted(x for x, _ in pts)
            lo, hi = vs[int(len(vs) * 0.02)], vs[int(len(vs) * 0.98) - 1]
            pts = [(min(max(x, lo), hi), ww) for x, ww in pts]
            tw = sum(ww for _, ww in pts)
            m = sum(x * ww for x, ww in pts) / tw
            xs = [x for x, _ in pts]
            mu = sum(xs) / len(xs)
            sd = math.sqrt(sum((x - mu) ** 2 for x in xs) / (len(xs) - 1)) or None
            st.append([round(m, 5), round(sd, 5) if sd else None, round(lo, 5), round(hi, 5)])
        ref[k] = st

    # industry peers over the whole universe
    peers = {}
    inds = {}
    for sym, s in by.items():
        inds.setdefault(s.get('industry') or 'Other', []).append(s)
    for ind, ss in inds.items():
        if len(ss) < 5:
            continue
        peers[ind] = {m: pctiles([num(x.get(f)) for x in ss])
                      for m, f in (('pe', 'pe_ratio'), ('roe', 'roe'), ('rg', 'revenue_growth'), ('nm', 'net_margin'))}
        peers[ind]['n'] = len(ss)

    # benchmarks: TRI daily for the window, long history for the stress windows
    bench, long = {}, {}
    for k in BENCH:
        try:
            ser = tri_cached(k, date(2007, 9, 1))
        except Exception as e:
            log(f'  TRI {k}: {e}')
            ser = {}
        if not ser:
            log(f'  TRI {k}: none — the page falls back to the price index')
            continue
        ds = sorted(ser)
        al, j, last = [], 0, None
        for d in dates:
            while j < len(ds) and ds[j] <= d:
                last = ser[ds[j]]
                j += 1
            al.append(round(last, 2) if last is not None and ds and ds[0] <= d else None)
        bench[k] = {'name': BENCH[k][1], 'c': al}
        long[k] = {w['k']: window_rec(ser, w) for w in WINDOWS}
        mo = {}
        for d in ds:
            mo[d[:7]] = ser[d]
        keys = sorted(mo)
        long[k]['months'] = [round(mo[keys[i]] / mo[keys[i - 1]] - 1, 4) for i in range(1, len(keys))]
        long[k]['m0'] = keys[0]
        long[k]['mback'] = month_backs(ser)
        log(f'  TRI {k}: {len(ds)} days since {ds[0]}')
    if 'sm' not in bench or 'lm' not in bench:
        raise SystemExit('no benchmark TRI for SmallMicro or LargeMidcap — refusing to publish')

    style = {}
    for k, (etf, name) in STYLE.items():
        if etf in closes:
            style[k] = {'name': name, 'etf': etf, 'c': closes[etf]}

    stress = {}
    sp = os.path.join(CACHE, 'quant-stress.json')
    if os.path.exists(sp):
        stress = json.load(open(sp))
    nstress = 0

    base = {
        'generated_utc': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'as_of': dates[-1],
        'basis': 'Official NSE closes from the daily bhavcopy, adjusted for splits, bonuses and rights with NSE’s own '
                 'adjusted previous close. Benchmarks are NSE Indices total-return indices (niftyindices.com).',
        'sessions': dates,
        'rf': {'pct': RF_PCT, 'set': RF_SET, 'name': '91-day T-bill'},
        'bench': bench,
        'style': style,
        'cons': cons,
        'fcols': FCOLS,
        'ref': ref,
        'peers': peers,
        'windows': WINDOWS,
        'long': long,
        'series': {s: v[3] for s, v in sessions[-1][1].items() if v[3] != 'EQ' and s in closes},
    }

    if DRY:
        log(f'--dry: {len(closes)} files, base {len(json.dumps(base)) / 1024:.0f} KB; nothing written')
        return
    os.makedirs(QX, exist_ok=True)
    keep = set()
    for sym, c in closes.items():
        w = (stress.get(sym) or {}).get('w') or {}
        s = [w.get(x['k']) for x in WINDOWS]
        if any(v is not None for v in s):
            nstress += 1
        doc = {'c': c, 's': s, 'f': feats.get(sym)}
        fn = safe_name(sym) + '.json'
        keep.add(fn)
        with open(os.path.join(QX, fn), 'w', encoding='utf-8') as f:
            json.dump(doc, f, separators=(',', ':'), allow_nan=False)
    for fn in os.listdir(QX):                     # a name that left the universe leaves qx/ too
        if fn.endswith('.json') and fn not in keep:
            os.remove(os.path.join(QX, fn))
    tmp = os.path.join(SCR, 'quant-base.json.tmp')
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(base, f, separators=(',', ':'), ensure_ascii=False, allow_nan=False)
    os.replace(tmp, os.path.join(SCR, 'quant-base.json'))
    log(f'wrote {len(closes)} qx/ files ({nstress} with stress history) and quant-base.json '
        f'({os.path.getsize(os.path.join(SCR, "quant-base.json")) / 1024:.0f} KB) in {time.time() - t0:.0f}s')


if __name__ == '__main__':
    main()
    # v1.3.0 — Quant view 2's whole-market files (qx-extra, events, rm, macro) are built from what main() just wrote, so
    # the daily refresh that runs this script runs that one too. A failure there never fails this script.
    if '--no-extra' not in sys.argv:
        try:
            import subprocess
            subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'quant_extra.py')], check=False, timeout=1800)
        except Exception as e:
            log('quant_extra skipped:', e)
