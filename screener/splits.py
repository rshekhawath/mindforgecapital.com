#!/usr/bin/env python3
"""
splits.py — splits and bonuses, for every program of the daily refresh (v1.3.9 (split fix))
===============================================================================
A split or bonus multiplies the share count and divides every per-share figure. Yahoo restates its price history at
once and the rest when it gets to it: days later for some companies, never for others. Measured on 23 Dec 2026:

  * book value per share left on the old count, so P/B read 5 to 20 times too low;
  * the share count itself left at the old one seven months after a 1:1 bonus, so the market cap read half;
  * forward EPS and analysts' targets unchanged after a 1:1 bonus, so forward P/E read half.

Two official sources say what is true, and nothing here guesses from a price alone:
  * NSE's list of corporate actions (quant_data.corporate_actions): every ex-date with its terms;
  * NSE's daily market-cap file: the issued share count of every listed company.

fix_info() corrects Yahoo's answer before server.py derives anything from it, so every ratio follows. A figure is
changed only when it is out by the factor of a real split, or by the same wrong share count Yahoo used for cash per
share. Anything else is left as Yahoo gives it.
"""
import csv, glob, io, json, math, os, subprocess, time, zipfile
from datetime import date, datetime, timedelta

ROOT  = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.environ.get('MFC_CACHE') or os.path.join(ROOT, 'screener', 'data')
UA = {'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 '
                    '(KHTML, like Gecko) Chrome/126.0 Safari/537.36', 'Accept': '*/*'}
_MEMO = {}


# ── the two official sources ──────────────────────────────────────────────────
def actions():
    """{symbol: [(ex-date, new shares per old share)]}, oldest first, up to today. A split and a bonus on one day are
    one entry, multiplied. {} when NSE's list cannot be read and none is kept."""
    if 'acts' not in _MEMO:
        out = {}
        try:
            import quant_data as Q
            today = date.today()
            acts, _ = Q.corporate_actions(f'{today.year - 4}-04-01', today.isoformat(), today.isoformat())
            for sym, rows in acts.items():
                k = {}
                for ex, x in rows:
                    if x[0] == 'n' and ex <= today.isoformat():
                        k[ex] = k.get(ex, 1.0) * x[1]
                k = {ex: f for ex, f in k.items() if abs(f - 1) > 1e-6}
                if k:
                    out[sym] = sorted(k.items())
            # A consolidation (ten shares into one) is not on that list. quant_data.py reads it from the previous close
            # NSE restates in its daily file; the last run's per-stock files carry it.
            for sym, rows in _consolidations().items():
                out[sym] = sorted(out.get(sym, []) + [(ex, k) for ex, k in rows if ex not in dict(out.get(sym, []))])
        except Exception as e:
            print(f'  splits: NSE’s corporate-action list unavailable ({e})', flush=True)
        _MEMO['acts'] = out
    return _MEMO['acts']


def _consolidations():
    """{symbol: [(session, factor below 1)]} from the published per-stock quant files ("x")."""
    out = {}
    for f in glob.glob(os.path.join(ROOT, 'docs', 'screener', 'qx', '*.json')):
        try:
            with open(f, encoding='utf-8') as h:
                x = [(ex, k) for ex, k in json.load(h).get('x') or [] if k < 0.7]
        except Exception:
            continue
        if x:
            out[os.path.basename(f)[:-5]] = x
    return out


def factor(sym, after, upto):
    """New shares per old share over the ex-dates in (after, upto]."""
    k = 1.0
    for ex, f in actions().get(sym, ()):
        if after < ex <= upto:
            k *= f
    return k


def _mcap_file():
    """(session, {symbol: issued shares}) from NSE's newest daily market-cap file, cached."""
    if 'mcap' in _MEMO:
        return _MEMO['mcap']
    d = os.path.join(CACHE, 'mcap')
    os.makedirs(d, exist_ok=True)
    day, got = date.today(), None
    for _ in range(9):
        p = os.path.join(d, f'mcap_{day:%Y%m%d}.csv')
        if os.path.exists(p):
            got = p
        elif day.weekday() < 5:
            try:
                import requests
                r = requests.get(f'https://nsearchives.nseindia.com/archives/equities/bhavcopy/pr/PR{day:%d%m%y}.zip',
                                 headers=UA, timeout=30)
                if r.status_code == 200 and r.content[:2] == b'PK':
                    z = zipfile.ZipFile(io.BytesIO(r.content))
                    n = next(x for x in z.namelist() if x.lower().startswith('mcap'))
                    rows = list(csv.reader(io.StringIO(z.read(n).decode('latin-1'))))
                    keep = [f'{x[1].strip()},{x[2].strip()},{int(x[7])}' for x in rows[1:]
                            if len(x) > 7 and x[7].strip().isdigit()]
                    if len(keep) > 1500:
                        with open(p, 'w', encoding='utf-8') as f:
                            f.write('\n'.join(keep) + '\n')
                        got = p
            except Exception:
                pass
        if got:
            break
        day -= timedelta(days=1)
    if not got:                                              # NSE unreachable: the newest one kept
        kept = sorted(glob.glob(os.path.join(d, 'mcap_*.csv')))
        got = kept[-1] if kept else None
    if not got:
        _MEMO['mcap'] = (None, {})
        return _MEMO['mcap']
    for old in sorted(glob.glob(os.path.join(d, 'mcap_*.csv')))[:-5]:
        os.remove(old)
    iso = datetime.strptime(os.path.basename(got)[5:13], '%Y%m%d').date().isoformat()
    out = {}
    with open(got, encoding='utf-8') as f:
        for sym, series, n in csv.reader(f):
            if int(n) > 0 and (sym not in out or series == 'EQ'):
                out[sym] = int(n)
    _MEMO['mcap'] = (iso, out)
    return _MEMO['mcap']


def issued(sym, on=None):
    """Issued shares per NSE, on the basis of a day (today when not given), or None."""
    iso, n = _mcap_file()
    if sym not in n:
        return None
    on = on or date.today().isoformat()
    return n[sym] * factor(sym, iso, on) if on >= iso else n[sym] / factor(sym, on, iso)


# ── what the site printed before a split ──────────────────────────────────────
def before(sym, ex, path='co'):
    """The company's published file (co/ or fin/) as last committed before an ex-date, or {}."""
    key = (sym, ex, path)
    if key not in _MEMO:
        doc = {}
        try:
            name = ''.join(c if c.isalnum() or c in '._-' else '_' for c in sym)
            rel = f'docs/screener/{path}/{name}.json'
            git = lambda *a: subprocess.run(['git', '-C', ROOT, *a], capture_output=True, text=True, timeout=30).stdout
            c = git('log', '-1', '--format=%H', f'--before={ex}T00:00:00+05:30', '--', rel).strip()
            doc = json.loads(git('show', f'{c}:{rel}')) if c else {}
        except Exception:
            doc = {}
        _MEMO[key] = doc
    return _MEMO[key]


# ── the correction ────────────────────────────────────────────────────────────
def _f(v):
    try:
        v = float(v)
        return v if math.isfinite(v) else None
    except (TypeError, ValueError):
        return None


def _near(r, ks, tol):
    """The factor r is out by, when it is one of ks (new shares per old) to within tol."""
    if not r or r <= 0:
        return None
    best = min(ks, key=lambda k: abs(math.log(r / k)), default=None)
    return best if best and abs(math.log(r / best)) <= tol and abs(math.log(r)) > 0.15 else None


def _runs(rows):
    """Every factor a figure can be behind by: the last split, the last two together, and so on."""
    out, k = [], 1.0
    for _, f in reversed(rows):
        k *= f
        out.append(k)
    return out


def price_day(sym, price, prev_close):
    """The day whose share basis the price is on. On an ex-date Yahoo's price is still the old one until the first
    trade, and the row must then stay whole on the old basis."""
    today = date.today().isoformat()
    k = factor(sym, (date.today() - timedelta(days=1)).isoformat(), today)
    if abs(k - 1) < 0.05 or not price or not prev_close:
        return today
    old = abs(math.log(price / prev_close)) < abs(math.log(price * k / prev_close))
    return (date.today() - timedelta(days=1)).isoformat() if old else today


def raw_close(sym):
    """The last official close before today, as traded, from the newest bhavcopy market_data.py kept, or None."""
    if 'raw' not in _MEMO:
        out, t = {}, f'cm_{date.today():%Y%m%d}.csv'
        fs = sorted(p for p in glob.glob(os.path.join(CACHE, 'bhav', 'cm_*.csv')) if os.path.basename(p) < t)
        if fs:
            with open(fs[-1], encoding='utf-8') as f:
                for r in csv.DictReader(f):
                    if r['TckrSymb'] not in out or r.get('SctySrs') == 'EQ':
                        out[r['TckrSymb']] = _f(r.get('ClsPric'))
        _MEMO['raw'] = out
    return _MEMO['raw'].get(sym)


def fix_info(sym, i, equity=None, quarterly=None):
    """Correct Yahoo's quote dictionary `i` in place; returns what was changed, in words.
    equity: stockholders' equity from the annual statement. quarterly(): (equity, share count) of the newest one,
    asked for only when needed."""
    did, price = [], _f(i.get('currentPrice')) or _f(i.get('regularMarketPrice'))
    cur, fin = str(i.get('currency') or '').upper(), str(i.get('financialCurrency') or '').upper()
    if not price or (cur and fin and cur != fin):
        return did
    on = price_day(sym, price, raw_close(sym))
    rows = [(ex, k) for ex, k in actions().get(sym, ()) if ex <= on]
    ks = _runs(rows)
    n, sh = issued(sym, on), _f(i.get('sharesOutstanding'))
    if not n or not sh:                            # not in NSE's file (suspended, say): nothing to judge by
        return did

    # 1. The share count, against NSE's. The market cap, the enterprise value and Yahoo's multiples of them follow.
    k = _near(n / sh, ks, 0.04)
    if k:
        mc, ev = _f(i.get('marketCap')), _f(i.get('enterpriseValue'))
        i['sharesOutstanding'] = sh = n
        if mc:
            i['marketCap'] = new = round(price * n)
            if _f(i.get('priceToSalesTrailing12Months')):
                i['priceToSalesTrailing12Months'] *= new / mc
            if ev:
                i['enterpriseValue'] = ev2 = round(ev + new - mc)
                for m in ('enterpriseToRevenue', 'enterpriseToEbitda'):
                    if _f(i.get(m)):
                        i[m] = i[m] * ev2 / ev
        did.append(f'shares ×{k:g}')
    base = sh
    if abs(math.log(base / n)) > 0.15:    # NSE and Yahoo disagree and no split explains it: not ours to settle
        return did

    # 2. Book value, against the newest balance sheet. Yahoo divides it, and cash, by the count of an old filing.
    bv, cash, cps = _f(i.get('bookValue')), _f(i.get('totalCash')), _f(i.get('totalCashPerShare'))
    off = cps * base / cash if cash and cps and cash > 0 else None        # how far cash per share is out
    stale = off if off and abs(math.log(off)) > 0.35 else None
    ra = bv * base / equity if bv and equity and bv > 0 and equity > 0 else None
    if ra and (_near(ra, ks, 0.7) or (stale and abs(math.log(ra)) > 0.35)):
        eq, filed = quarterly() if quarterly else (None, None)
        eq, filed = _f(eq), _f(filed)
        r = bv * base / eq if eq and eq > 0 else ra
        tol = 0.07 if eq and eq > 0 else 0.25
        # With no split behind it, the balance sheet's own share count must agree with today's: a DVR share has a count
        # of its own, and a rights issue since the filing brought in money the filing does not show.
        same = filed and abs(math.log(filed / base)) < 0.05
        k = _near(r, ks, tol) or (stale if stale and same and abs(math.log(r / stale)) < 0.04 else None)
        if k:
            i['bookValue'] = bv / k
            i['priceToBook'] = price / i['bookValue']
            did.append(f'book value ÷{k:.4g}')
    if stale and (_near(off, ks, 0.07) or any(x.startswith('book') for x in did)):
        i['totalCashPerShare'] = cash / base
        did.append(f'cash per share ÷{off:.4g}')
    rev, rps = _f(i.get('totalRevenue')), _f(i.get('revenuePerShare'))
    if rev and rps and rev > 0 and _near(rps * base / rev, ks, 0.07):
        i['revenuePerShare'] = rev / base
        did.append('revenue per share')

    # 3. Earnings per share: only a large factor can be told from a change in profit.
    eps, ni = _f(i.get('trailingEps')), _f(i.get('netIncomeToCommon'))
    k = _near(eps * base / ni, [x for x in ks if x >= 1.9], 0.1) if eps and ni and eps * ni > 0 else None
    if k:
        i['trailingEps'] = eps / k
        i['trailingPE'] = price / i['trailingEps'] if eps > 0 else None
        did.append(f'EPS ÷{k:g}')

    # 4. Forward EPS has nothing to be checked against, but one that is still, to the paisa, what this site printed
    #    before the ex-date has not been restated.
    fe = _f(i.get('forwardEps'))
    for ex, k in reversed(rows):
        if not fe or ex < (date.today() - timedelta(days=200)).isoformat():
            break
        was = _f(before(sym, ex).get('eps_forward'))
        if was and abs(fe / was - 1) < 0.002 and k > 1.05:
            i['forwardEps'] = fe / k
            i['forwardPE'] = price / i['forwardEps']
            did.append(f'forward EPS ÷{k:g}')
            break
    return did


def fix_targets(sym, analyst, today_price=None):
    """Analysts' targets that Yahoo has not restated: unchanged since before the ex-date. Corrected in place."""
    t = _f(analyst.get('target_mean'))
    for ex, k in reversed(actions().get(sym, ())):
        if not t or ex < (date.today() - timedelta(days=200)).isoformat():
            break
        was = _f((before(sym, ex, 'fin').get('analyst') or {}).get('target_mean'))
        if was and abs(t / was - 1) < 0.002 and k > 1.05:
            for f in ('target_mean', 'target_high', 'target_low'):
                if _f(analyst.get(f)):
                    analyst[f] = round(analyst[f] / k, 2)
            return k
    return None


def restate_years(sym, annual, now_shares, today=None):
    """Annual EPS and share counts on today's basis. Yahoo leaves a year as filed until the next annual report, so a
    split since then sits between the last year and today's price. A year already restated is left alone."""
    today, hit = today or date.today().isoformat(), 0
    for a in annual:
        s = _f(a.get('shares'))
        k = factor(sym, f"{a.get('year')}-03-31", today)
        if not s or not now_shares or abs(k - 1) < 0.05:
            continue
        if abs(math.log(now_shares / (s * k))) < abs(math.log(now_shares / s)):
            a['shares'] = round(s * k)
            if _f(a.get('eps')) is not None:
                e, ni = a['eps'], _f(a.get('net_income'))
                # the EPS of a year can be restated while its share count is not: go by which count it was made with
                if not ni or not e or e * ni <= 0 or abs(math.log(ni / e / s)) <= abs(math.log(ni / e / (s * k))):
                    a['eps'] = round(e / k, 2)
            hit += 1
    return hit


def adjust_sessions(sessions):
    """[(iso, {symbol: (close, traded value)})] with every close on today's share basis; traded value is unchanged."""
    today, n = date.today().isoformat(), 0
    if not sessions:
        return sessions
    first, out = sessions[0][0], [(d, dict(b)) for d, b in sessions]
    for sym, rows in actions().items():
        for ex, k in rows:
            if not first < ex <= today:
                continue
            pre = [b for d, b in out if d < ex and sym in b]
            post = [b for d, b in out if d >= ex and sym in b]
            if not pre:
                continue
            if post:                                        # as quant_data.adjusted(): listed, but the price did not move
                m = post[0][sym][0] / pre[-1][sym][0]
                if abs(m * k - 1) > 0.4 > 0.25 > abs(m - 1):
                    continue
            n += 1
            for b in pre:
                b[sym] = (b[sym][0] / k, b[sym][1])
    print(f'  splits: closes restated for {n} splits and bonuses since {first}', flush=True)
    return out


def restate_hist(sym, pts):
    """A company's price-history rows [[day, close, P/E], ...] on today's basis. Each split is applied once: afterwards
    the step it left is gone. True when something changed."""
    done = False
    for ex, k in actions().get(sym, ()):
        # Until v1.2.0 a row could hold the previous session's close, so the step can sit a row or two past the ex-date.
        d = date.fromisoformat(ex)
        lo, hi = (d - timedelta(days=12)).isoformat(), (d + timedelta(days=12)).isoformat()
        near = [(abs(math.log(a[1] / b[1]) - math.log(k)), b[0], a, b) for a, b in zip(pts, pts[1:])
                if a[1] and b[1] and lo <= a[0] and ((a[0] < ex <= b[0]) or b[0] <= hi)]
        if not near or abs(k - 1) < 0.05:
            continue
        miss, at, a, b = min(near)
        if miss < abs(math.log(a[1] / b[1])) and miss < 0.25 * abs(math.log(k)) + 0.05:
            for p in pts:
                if p[0] < at and p[1]:
                    p[1] = round(p[1] / k, 2)
            done = True
    return done
