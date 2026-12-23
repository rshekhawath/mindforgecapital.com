#!/usr/bin/env python3
"""
splits.py — splits and bonuses, for every program of the daily refresh and for members’ dashboards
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
        out, _MEMO['rights'] = {}, {}
        try:
            import quant_data as Q
            today = date.today()
            acts, _ = Q.corporate_actions(f'{today.year - 4}-04-01', today.isoformat(), today.isoformat())
            for sym, rows in acts.items():
                r = sorted((ex, x[1:]) for ex, x in rows if x[0] == 'r' and ex <= today.isoformat())
                if r:
                    _MEMO['rights'][sym] = r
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


def rights(sym):
    """[(ex-date, (new shares, for shares held, price))], oldest first, up to today."""
    actions()
    return _MEMO['rights'].get(sym, [])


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


def renames():
    """{old symbol: (new symbol, date of the change)} for the last 400 days, from NSE's list, kept for the day. A daily
    file from before the change carries the company under its old symbol."""
    if 'ren' not in _MEMO:
        p, txt = os.path.join(CACHE, 'symbolchange.csv'), ''
        try:
            if not os.path.exists(p) or time.time() - os.path.getmtime(p) > 12 * 3600:
                import requests
                r = requests.get('https://nsearchives.nseindia.com/content/equities/symbolchange.csv', headers=UA, timeout=20)
                if r.status_code == 200 and r.text.count('\n') > 500:
                    with open(p, 'w', encoding='utf-8') as f:
                        f.write(r.text)
        except Exception:
            pass
        out, since = {}, (date.today() - timedelta(days=400)).isoformat()
        try:
            with open(p, encoding='utf-8') as f:
                for row in csv.reader(f):
                    try:
                        old, new = row[-3].strip(), row[-2].strip()
                        on = datetime.strptime(row[-1].strip().title(), '%d-%b-%Y').date().isoformat()
                    except (IndexError, ValueError):
                        continue
                    if on >= since and old != new:
                        out[old] = (new, on)
        except OSError:
            pass
        _MEMO['ren'] = out
    return _MEMO['ren']


def symbol_on(sym, day):
    """Today's symbol for the one a daily file of `day` carries."""
    for _ in range(4):                                       # A became B, and B became C
        new, on = renames().get(sym, (None, ''))
        if not new or day >= on:
            break
        sym = new
    return sym


def behind(sym, after, upto):
    """What a price of the day `after` is divided by to stand beside one of `upto`: splits, bonuses and rights issues."""
    k = factor(sym, after, upto)
    for ex, f in _MEMO.get('rk', {}).get(sym, ()):
        if after < ex <= upto:
            k *= f
    return k


def _closes():
    """{symbol: [(session, close on today's share basis)]}, oldest first, from the daily files quant_data.py keeps. A
    rights issue counts too: the day it starts, the price falls to the average of the old shares and the cheaper new ones."""
    if 'closes' not in _MEMO:
        out, today, _MEMO['rk'] = {}, date.today().isoformat(), {}
        for f in sorted(glob.glob(os.path.join(CACHE, 'bhavq', 'cm_*.csv'))):
            d = os.path.basename(f)[3:11]
            d, seen = f'{d[:4]}-{d[4:6]}-{d[6:]}', {}
            with open(f, encoding='utf-8') as h:
                for row in csv.DictReader(h):
                    try:
                        c = float(row['ClsPric'] or 0)
                    except (TypeError, ValueError):
                        continue
                    s = symbol_on(row['TckrSymb'], d)
                    if c > 0 and (s not in seen or row['SctySrs'] == 'EQ'):
                        seen[s] = c
            for s, c in seen.items():
                out.setdefault(s, []).append((d, c))
        for s, raw in out.items():
            due = []
            for ex, (new, held, price) in rights(s):
                old = [c for d, c in raw if d < ex]
                if old and raw[-1][0] >= ex:
                    after = (held * old[-1] + new * price) / (held + new)
                    if after < old[-1]:
                        due.append((ex, old[-1] / after))
            _MEMO['rk'][s] = due
            out[s] = [(d, c / behind(s, d, today)) for d, c in raw]
        _MEMO['closes'] = out
    return _MEMO['closes']


def _year_range():
    """{symbol: (52-week high, its day, low, its day)} from NSE's own file, adjusted for splits, bonuses and rights issues;
    {} when it does not answer."""
    if 'yr' not in _MEMO:
        out, day = {}, date.today()
        for _ in range(7):
            try:
                import requests
                r = requests.get(f'https://nsearchives.nseindia.com/content/CM_52_wk_High_low_{day:%d%m%Y}.csv', headers=UA, timeout=20)
                if r.status_code == 200 and 'SYMBOL' in r.text:
                    for x in csv.reader(io.StringIO(r.text)):
                        try:
                            on = [datetime.strptime(x[i].strip().title(), '%d-%b-%Y').date().isoformat() for i in (3, 5)]
                            v = (float(x[2]), on[0], float(x[4]), on[1])
                        except (IndexError, ValueError):
                            continue
                        if x[0].strip() not in out or x[1].strip() == 'EQ':
                            out[x[0].strip()] = v
                    break
            except Exception:
                break
            day -= timedelta(days=1)
        _MEMO['yr'] = out
    return _MEMO['yr']


def fix_range(d):
    """Correct a snapshot row's 52-week range and its 50- and 200-day averages in place, for a company that had a split,
    a bonus, a rights issue or a new symbol in the last year; returns what was changed, in words.

    v1.4.0. Yahoo can leave the 52-week high on the old share count for good (Bansal Wire: 370 after a 1:5 split, where 74
    is right, so the page read "85% below its high"), does the same after a rights issue (Genesys: 464, where 323 is
    right), and starts the history again under a new symbol. NSE's daily closes are the referee: a figure goes when they
    rule it out, or when it is out from NSE's own by exactly what the split or the rights issue explains. In its place
    goes NSE's figure when the closes allow that one, else the closes' own."""
    sym, px, today = d.get('symbol'), _f(d.get('current_price')), date.today().isoformat()
    since = (date.today() - timedelta(days=370)).isoformat()
    if not px or not (any(ex >= since for ex, _ in actions().get(sym, []) + rights(sym))
                      or any(new == sym and on >= since for new, on in renames().values())):
        return []
    every = _closes()
    rows = [x for x in every.get(sym, ()) if x[0] >= (date.today() - timedelta(days=365)).isoformat()]
    c = [x for _, x in rows]
    # A company listed since the files begin has all its closes here, however few: Yahoo averages what there is too.
    if len(c) < 200 and not (len(c) >= 50 and every[sym][0][0] > (date.today() - timedelta(days=350)).isoformat()):
        return []
    k = factor(sym, rows[-1][0], today)          # on the morning of an ex-date the price is still the old one
    if k != 1 and abs(math.log(px / c[-1] / k)) < abs(math.log(px / c[-1])):
        c = [x * k for x in c]
    done, (nhi, hon, nlo, lon) = [], _year_range().get(sym, (None, '', None, ''))
    top, low = max(c + [px]), min(c + [px])
    nhi = nhi if nhi and top * .995 <= nhi <= top * 1.35 else None
    nlo = nlo if nlo and low / 1.35 <= nlo <= low * 1.005 else None

    def old_basis(v, nse, on):
        if not nse:
            return False
        out, k = math.log(v / nse), math.log(behind(sym, on, today))
        return abs(k) > .005 and abs(out) > .003 and abs(out - k) < min(.025, abs(out))

    def put(key, v):
        done.append(f'{key} {d.get(key)} -> {round(v, 2)}')
        d[key] = round(v, 2)
    h, l = _f(d.get('52w_high')), _f(d.get('52w_low'))
    if h and (not top * .995 <= h <= top * 1.15 or old_basis(h, nhi, hon)) and h != nhi:
        put('52w_high', nhi or top)
    if l and (not low / 1.15 <= l <= low * 1.005 or old_basis(l, nlo, lon)) and l != nlo:
        put('52w_low', nlo or low)
    for key, n in (('sma_50', 50), ('sma_200', 200)):
        v, mean = _f(d.get(key)), sum(c[-n:]) / len(c[-n:])
        if v and abs(v / mean - 1) > .02:
            put(key, mean)
    if done:
        h, l = d.get('52w_high'), d.get('52w_low')
        d['52w_from_high_pct'] = round((px - h) / h * 100, 2) if h else None
        d['52w_from_low_pct'] = round((px - l) / l * 100, 2) if l else None
        d['above_sma50'] = px > d['sma_50'] if d.get('sma_50') else None
        d['above_sma200'] = px > d['sma_200'] if d.get('sma_200') else None
    return done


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


# ── for members' dashboards (v1.4.0) ──────────────────────────────────────────
# A list's prices are stamped the day it is published, so a pick that splits after that needs its price and the
# member's share count restated. Until v1.4.0 somebody had to type each one into the backend, and one was three weeks
# late. The backend (splitsFor_ in runner/apps_script.gs) now reads this file. It holds the whole market and says
# nothing about any list.
OUT = os.path.join(ROOT, 'docs', 'screener', 'splits.json')
KEEP_DAYS, AHEAD_DAYS = 400, 60


def _nice(k):
    """The simple ratio a factor stands for: NSE prints odd face values for some ETFs (10.0019 is ten for one)."""
    from fractions import Fraction
    q = Fraction(k).limit_denominator(20) if k >= 1 else 1 / Fraction(1 / k).limit_denominator(20)
    return q if q > 0 and abs(float(q) / k - 1) < 0.005 else None


def _label(q, subject):
    """'Split 1:5', 'Bonus 3:1' or 'Merged 10 into 1'."""
    import re
    m = re.search(r'\bbonus (\d+) ?: ?(\d+)', re.sub(r'\s+', ' ', subject or '').lower())
    if m:
        return f'Bonus {m.group(1)}:{m.group(2)}'
    return f'Split {q.denominator}:{q.numerator}' if q > 1 else f'Merged {q.denominator} into {q.numerator}'


def _ahead():
    """Splits and bonuses NSE has announced with an ex-date still to come, or None when it does not answer."""
    import quant_data as Q
    a, b = date.today() + timedelta(days=1), date.today() + timedelta(days=AHEAD_DAYS)
    for attempt in range(3):
        try:
            s = Q.nse_session()
            return Q.nse_actions(s, 'equities', a, b) + Q.nse_actions(s, 'mf', a, b)
        except Exception:
            time.sleep(2 * (attempt + 1))
    return None


def _published():
    try:
        with open(OUT, encoding='utf-8') as f:
            return json.load(f)['splits']
    except Exception:
        return {}


def members_list():
    """{symbol: [[ex-date, new shares per old share, label]]}: the last 400 days and what is announced."""
    import quant_data as Q
    today = date.today().isoformat()
    lo = (date.today() - timedelta(days=KEEP_DAYS)).isoformat()
    actions()                                                  # brings quant-ca.json up to today
    with open(os.path.join(CACHE, 'quant-ca.json'), encoding='utf-8') as f:
        rows = [r for month in json.load(f).values() for r in month]
    ahead, days = _ahead(), {}
    for sym, ex, subject, face in rows + (ahead or []):
        x = Q.ca_parse(subject, face)
        if not x or x[0] != 'n':
            continue
        ex, q = datetime.strptime(ex, '%d-%b-%Y').date().isoformat(), _nice(x[1])
        if ex < lo or q == 1:
            continue
        if q is None:
            print(f'  splits: {sym} {ex}: a ratio of {x[1]:.4f} is not a simple one, left out: "{subject}"', flush=True)
            continue
        # one line per series, so the same words twice are one action; a split and a bonus on one day are two
        days.setdefault((sym, ex), {})[' '.join(subject.lower().split())] = (q, _label(q, subject))
    out = {}
    for (sym, ex), parts in sorted(days.items()):
        f, ls = 1, []
        for q, lab in sorted(parts.values(), key=lambda p: p[1], reverse=True):
            f, ls = f * q, ls + [lab]
        text = ls[0] + ''.join(' and ' + w[0].lower() + w[1:] for w in ls[1:])
        if f != 1:
            out.setdefault(sym, []).append([ex, int(f) if f.denominator == 1 else float(f), text])
    for sym, rows in _consolidations().items():                # not on NSE's list: read from its restated previous close
        for ex, k in rows:
            q = _nice(k)
            if lo <= ex <= today and q and q.numerator == 1 and all(ex != r[0] for r in out.get(sym, ())):
                out.setdefault(sym, []).append([ex, float(q), _label(q, '')])
    if ahead is None:                                          # NSE did not answer: what it had announced still stands
        print('  splits: NSE gave no list of coming ex-dates; the ones already published are kept', flush=True)
        for sym, rows in _published().items():
            for r in rows:
                if r[0] > today and all(r[0] != o[0] for o in out.get(sym, ())):
                    out.setdefault(sym, []).append(r)
    return {sym: sorted(out[sym]) for sym in sorted(out)}


def publish():
    """Write docs/screener/splits.json. A list much shorter than the last one is a bad answer, not news: it is refused,
    because a record that disappears would put members back on the old price."""
    new, old = members_list(), _published()
    since = (date.today() - timedelta(days=KEEP_DAYS)).isoformat()
    was = sum(1 for rows in old.values() for r in rows if r[0] >= since)
    n = sum(map(len, new.values()))
    if n < max(20, 0.9 * was):
        raise SystemExit(f'  ✗ splits.json: {n} records against {was} published. Refused, the last file stays')
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump({'source': 'NSE corporate actions: ex-date, new shares for each old share, terms', 'splits': new}, f,
                  ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    today = date.today().isoformat()
    print(f'  splits.json: {n} splits and bonuses, {sum(r[0] > today for x in new.values() for r in x)} still to come. '
          f'Members’ dashboards read it by themselves', flush=True)
    try:                                                       # what it means for the current lists, on this Mac only
        with open(os.path.join(ROOT, 'runner', 'list_history.json'), encoding='utf-8') as f:
            hist = json.load(f)
        month = max(hist)
        for sym in sorted({t for names in hist[month].values() for t in names}):
            for ex, k, lab in new.get(sym, ()):
                if ex > (date.fromisoformat(f'{month}-01') - timedelta(days=5)).isoformat():   # published late the month before
                    print(f'  ↺ on a current list: {sym}, {lab}, ex-date {ex}: each share '
                          f'{"became" if ex <= today else "becomes"} {k:g}', flush=True)
    except Exception:
        pass
    return new


def on_basis(sym, price, day=None):
    """A list's price on the share basis of the day it is published. Yahoo restates a close a day or so before the
    ex-date, and at other times after it; the backend takes a list's price to be on the basis of its own day."""
    day = day or date.today().isoformat()
    fs = sorted(glob.glob(os.path.join(CACHE, 'bhav', 'cm_*.csv')))
    fs = [p for p in fs if os.path.basename(p)[3:11] < day.replace('-', '')]
    ref = None
    if fs:
        with open(fs[-1], encoding='utf-8') as f:
            for r in csv.DictReader(f):
                if r['TckrSymb'] == sym and (ref is None or r.get('SctySrs') == 'EQ'):
                    ref = _f(r.get('ClsPric'))
    if not ref or not price:
        return price
    seen = datetime.strptime(os.path.basename(fs[-1])[3:11], '%Y%m%d').date().isoformat()
    far = (date.fromisoformat(day) + timedelta(days=10)).isoformat()
    near = [(ex, k) for ex, k, _ in _published().get(sym, ()) if seen < ex <= far and not 1 / 1.2 < k < 1.2]
    if not near:
        return price
    due, ks = 1.0, {1.0}
    for ex, k in near:
        due *= k if ex <= day else 1
        ks |= {x * k for x in ks}
    has = min(ks, key=lambda k: abs(math.log(price * k / ref)))   # the splits already in the price Yahoo gave
    return round(price * has / due, 2)


if __name__ == '__main__':
    import sys
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    publish()
