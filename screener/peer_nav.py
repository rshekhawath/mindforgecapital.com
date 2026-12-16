"""screener/peer_nav.py — v1.2.0, D3 of the retention plan: the fund a member would otherwise hold.

Writes docs/screener/peer-nav.json: daily NAVs (direct plan, growth) of every fund in docs/assets/active-funds.json,
the list the homepage's fund map already shows, from 1 Sep 2026 (before the first members' first lists). The dashboard
compares a member's own shares with one of these funds over the SAME days, from the member's own first list, after 30
days, ahead or behind.

Scheme codes come from AMFI's NAVAll.txt (matched by name, direct plan, growth option). The first run backfills from
mfapi.in (AMFI's history, one request a fund); later runs add each day from NAVAll.txt (one request).

    python3 screener/peer_nav.py          # update and write
    python3 screener/peer_nav.py --dry
"""
import json, os, re, sys, time
from datetime import date, datetime, timezone

ROOT  = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT   = os.path.join(ROOT, 'docs', 'screener', 'peer-nav.json')
FUNDS = os.path.join(ROOT, 'docs', 'assets', 'active-funds.json')
START = '2026-09-01'
DRY   = '--dry' in sys.argv
UA = {'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36'}


def norm(s):
    s = s.lower().replace('&', 'and')
    s = re.sub(r'\b(fund|scheme|plan|option|the)\b', ' ', s)
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def navall():
    """[(code, name, plan, option, nav, date)] from AMFI's NAVAll.txt. Since late 2026 the file carries Plan and
    Option columns: Scheme Code;ISIN Growth;ISIN Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date."""
    import requests
    txt = None
    for attempt in range(6):                     # the portal resets the odd connection: retry
        try:
            r = requests.get('https://portal.amfiindia.com/spages/NAVAll.txt', headers=UA, timeout=60)
            r.raise_for_status()
            txt = r.text
            break
        except Exception:
            time.sleep(2 * (attempt + 1))
    if txt is None:
        raise SystemExit('AMFI NAVAll.txt did not answer — keeping the previous file')
    rows = []
    for line in txt.splitlines():
        p = [x.strip() for x in line.split(';')]
        if not p or not p[0].isdigit():
            continue
        if len(p) >= 8:
            rows.append((p[0], p[3], p[4], p[5], p[6], p[7]))
        elif len(p) >= 6:                         # the old layout: the plan and option live in the name
            rows.append((p[0], p[3], p[3], p[3], p[4], p[5]))
    return rows


def match(funds, rows):
    """name -> scheme code, for the direct plan's growth option"""
    cand = [(c, n) for c, n, plan, opt, _, _ in rows
            if re.search(r'direct', plan, re.I) and re.search(r'growth', opt, re.I)
            and not re.search(r'idcw|dividend|bonus|segregated', opt + ' ' + n, re.I)]
    idx = [(c, norm(re.split(r'\s+-\s+|\(', n)[0])) for c, n in cand]
    out = {}
    for f in funds:
        want = norm(f[0])
        best = [c for c, k in idx if k == want]
        if not best:
            best = [c for c, k in idx if k.startswith(want) or want.startswith(k)]
        if best:
            out[f[0]] = best[0]
    return out


def history(code):
    import requests
    r = requests.get(f'https://api.mfapi.in/mf/{code}', headers=UA, timeout=40)
    j = r.json()
    out = {}
    for x in j.get('data') or []:
        try:
            d = datetime.strptime(x['date'], '%d-%m-%Y').date().isoformat()
        except Exception:
            continue
        if d >= START:
            out[d] = float(x['nav'])
    return out


def main():
    funds = json.load(open(FUNDS))['funds']
    have = {}
    if os.path.exists(OUT):
        try:
            doc = json.load(open(OUT))
            for f in doc['funds']:
                have[f['n']] = {'code': f['code'], 'cat': f['cat'], 'nav': dict(zip(doc['dates'], f['v']))}
        except Exception:
            have = {}
    rows = navall()
    codes = match(funds, rows)
    print(f'{len(codes)} of {len(funds)} funds matched to a direct-growth scheme code')
    today = {c: (nav, dt) for c, _, _, _, nav, dt in rows}
    for f in funds:
        name, cat = f[0], f[1]
        code = codes.get(name)
        if not code:
            continue
        rec = have.get(name)
        if not rec or rec['code'] != code or len([v for v in rec['nav'].values() if v]) < 5:
            try:
                rec = {'code': code, 'cat': cat, 'nav': history(code)}
                time.sleep(0.25)
            except Exception as e:
                print('  history', name, e)
                continue
        nav, dt = today.get(code, (None, None))
        try:
            d = datetime.strptime(dt, '%d-%b-%Y').date().isoformat()
            rec['nav'][d] = float(nav)
        except Exception:
            pass
        rec['cat'] = cat
        have[name] = rec
    dates = sorted({d for r in have.values() for d in r['nav'] if d >= START})
    doc = {
        'generated_utc': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'source': 'AMFI NAVs (NAVAll.txt; history via mfapi.in), direct plans, growth option',
        'as_of': dates[-1] if dates else None,
        'dates': dates,
        'funds': [{'n': n, 'cat': r['cat'], 'code': r['code'],
                   'v': [None if r['nav'].get(d) is None else round(r['nav'][d], 4) for d in dates]}
                  for n, r in sorted(have.items())],
    }
    print(f'{len(doc["funds"])} funds, {len(dates)} dates, {dates[0] if dates else "-"} -> {doc["as_of"]}')
    if DRY:
        return
    tmp = OUT + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(doc, f, separators=(',', ':'), ensure_ascii=False, allow_nan=False)
    os.replace(tmp, OUT)
    print(f'wrote {os.path.relpath(OUT, ROOT)} ({os.path.getsize(OUT) / 1024:.0f} KB)')


if __name__ == '__main__':
    main()
