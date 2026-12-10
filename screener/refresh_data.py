#!/usr/bin/env python3
"""
refresh_data.py
===============
Headless full-universe data refresh for the static screener.

Re-fetches every NSE symbol from Yahoo Finance into screener.db using the
same fetch_stock_info() the Flask app uses (1-hour cache TTL means stale
rows are re-pulled live), then re-exports docs/screener/stocks.json via
export_static.py.

Failed fetches are NOT cached, so the previous good snapshot for a symbol
survives a flaky run.

Usage
-----
    python3 refresh_data.py            # full universe (about an hour)
    python3 refresh_data.py 100        # first N symbols only (smoke test)
"""
import csv, io, json, os, subprocess, sys, time
from datetime import datetime, timedelta, timezone

import requests

import server            # Flask app object is created but never run
import export_static

NSE_ARCHIVE = "https://archives.nseindia.com/content/equities/"
NSE_HEADERS = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                             "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"}


def _yahoo_last_trade(sym):
    """The day Yahoo last saw this symbol trade, or None if it has no data for it."""
    try:
        r = requests.get(f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}.NS?range=5d&interval=1d",
                         headers={"User-Agent": "Mozilla/5.0"}, timeout=15)
        when = r.json()["chart"]["result"][0]["meta"]["regularMarketTime"]
        return datetime.fromtimestamp(when, timezone(timedelta(hours=5, minutes=30))).date()
    except Exception:
        return None


def check_nse_renames(universe) -> None:
    """Name every universe symbol NSE has renamed. Warns only; never blocks."""
    try:
        listed_csv = requests.get(NSE_ARCHIVE + "EQUITY_L.csv", headers=NSE_HEADERS, timeout=20)
        change_csv = requests.get(NSE_ARCHIVE + "symbolchange.csv", headers=NSE_HEADERS, timeout=20)
        listed_csv.raise_for_status(); change_csv.raise_for_status()
        listed = {r[0].strip() for r in csv.reader(io.StringIO(listed_csv.text)) if r}
        renames = {}
        for r in csv.reader(io.StringIO(change_csv.content.decode("latin-1"))):
            if len(r) >= 4:
                old, new, when = (x.strip() for x in r[-3:])
                renames[old] = (new, when)
    except Exception as e:
        print(f"  (NSE symbol-change check skipped: {e})")
        return
    if len(listed) < 1000:
        print(f"  (NSE symbol-change check skipped: EQUITY_L.csv had only {len(listed)} rows)")
        return
    found = 0
    for sym in universe:
        if sym in listed or sym not in renames:
            continue
        new, when = renames[sym]
        for _ in range(5):                      # follow A -> B -> C chains
            if new in listed or new not in renames:
                break
            new, when = renames[new]
        if new in listed:
            found += 1
            # V44.5 — ask Yahoo before saying so. NSE's file only says the symbol changed,
            # and Yahoo can be weeks behind it. For two weeks in Oct 2026 this line said
            # "frozen, replace it" while the new ticker had no data, and following it would
            # have dropped the stock from the site.
            was, now = _yahoo_last_trade(sym), _yahoo_last_trade(new)
            if now and (not was or was < now):
                print(f"  ⚠ NSE renamed {sym} -> {new} on {when}: Yahoo's {sym}.NS stopped on {was} and "
                      f"{new}.NS is live. Replace it in NSE_EQUITY_UNIVERSE (screener/server.py).")
            else:
                print(f"  · NSE renamed {sym} -> {new} on {when}, but {new}.NS is not the live one on Yahoo "
                      f"yet ({sym}.NS last traded {was}, {new}.NS {now or 'has no data'}). Leave it for now: "
                      f"switching would drop the stock from the site.")
    if not found:
        print("  NSE symbol-change check: no universe symbol has been renamed.")



# ── v1.0.9 — STATEMENT RECOVERY ──────────────────────────────────────────────
# On 10 Dec 2026 Yahoo's statements backend answered HTTP 500 for a stretch of
# the run. yfinance does not raise on that: it hands back EMPTY annual frames,
# so fetch_stock_info() derived every balance-sheet field as None and overwrote
# 172 good rows. The coverage gate then (rightly) refused to publish, and the
# whole hour-long run was wasted. Statements change once a year; one bad Yahoo
# morning must not erase them. Two steps, after the main pass:
#   1. RETRY  — re-fetch (bypassing the 1-hour cache) only the stocks that lost
#               statement fields against the last PUBLISHED snapshot (git HEAD).
#   2. CARRY  — any statement field still empty keeps its published value, for
#               at most CARRY_MAX_DAYS from the first day it was carried
#               (tracked in screener.db, table stmt_carry). After that it is
#               allowed to go empty, and the coverage gate judges it as real.
# Only fields computed from the annual statements alone are carried; anything
# that mixes in the price (P/E, EV/EBITDA, FCF yield…) is never carried.
STATEMENT_FIELDS = (
    "revenue", "revenue_cr", "gross_profit", "gross_profit_cr", "ebitda", "ebitda_cr",
    "net_profit", "net_profit_cr", "operating_cf", "operating_cf_cr", "free_cashflow", "fcf_cr",
    "total_cash", "total_cash_cr", "total_debt", "total_debt_cr", "net_debt", "net_debt_cr",
    "total_assets", "total_assets_cr", "working_capital_cr",
    "gross_margin", "ebitda_margin", "operating_margin", "net_margin", "opcf_margin",
    "roe", "roa", "roce", "current_ratio", "quick_ratio", "debt_to_equity", "debt_to_assets",
    "equity_multiplier", "net_debt_ebitda", "interest_coverage", "op_leverage",
    "asset_turnover", "inventory_turnover", "receivable_days", "payable_days",
    "cash_conv_cycle", "capex_to_revenue",
)
CARRY_MAX_DAYS = 120
RETRY_PAUSE_S = 60       # give a Yahoo hiccup a minute to clear before the retry pass
RETRY_PACING_S = 1.0


def _published_snapshot():
    """{symbol: record} from the last COMMITTED stocks.json (what the site serves)."""
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    try:
        out = subprocess.run(["git", "-C", root, "show", "HEAD:docs/screener/stocks.json"],
                             capture_output=True, text=True, timeout=60)
        if out.returncode == 0:
            return {r["symbol"]: r for r in json.loads(out.stdout).get("stocks", []) if r.get("symbol")}
    except Exception as e:
        print(f"  (statement recovery: could not read the published snapshot: {e})", flush=True)
    return {}


def _cached(conn, symbol):
    row = conn.execute("SELECT data FROM stock_cache WHERE symbol=?", (symbol,)).fetchone()
    try:
        d = json.loads(row["data"]) if row else None
    except Exception:
        d = None
    return d if d and "error" not in d else None


def _lost_fields(cur, pub):
    return [f for f in STATEMENT_FIELDS if cur.get(f) is None and pub.get(f) is not None]


def recover_statements(symbols) -> None:
    published = _published_snapshot()
    if not published:
        print("  statement recovery skipped (no published snapshot to compare with)", flush=True)
        return
    conn = server.get_db()
    conn.execute("CREATE TABLE IF NOT EXISTS stmt_carry ("
                 "symbol TEXT, field TEXT, since TEXT, PRIMARY KEY (symbol, field))")
    conn.commit()

    def losers():
        out = {}
        for sym in symbols:
            cur, pub = _cached(conn, sym), published.get(sym)
            if cur and pub:
                lost = _lost_fields(cur, pub)
                if lost:
                    out[sym] = lost
        return out

    lost = losers()
    retried = bool(lost)
    if lost:
        print(f"\nStatement recovery: {len(lost)} stocks came back with statement fields missing "
              f"that the live site has. Retrying them in {RETRY_PAUSE_S}s…", flush=True)
        conn.close()
        time.sleep(RETRY_PAUSE_S)
        for sym in list(lost):
            try:
                server.fetch_stock_info(sym, force=True)
            except Exception:
                pass
            time.sleep(RETRY_PACING_S)
        conn = server.get_db()
        still = losers()
        fixed = len(lost) - len(still)
        print(f"  retry pass: {fixed} recovered from Yahoo, {len(still)} still missing", flush=True)
        lost = still

    today = datetime.now().date()
    carried_rows = carried_fields = expired = 0
    for sym, fields in lost.items():
        cur = _cached(conn, sym)
        pub = published[sym]
        took = 0
        for f in fields:
            r = conn.execute("SELECT since FROM stmt_carry WHERE symbol=? AND field=?", (sym, f)).fetchone()
            since = datetime.fromisoformat(r["since"]).date() if r else today
            if (today - since).days > CARRY_MAX_DAYS:
                expired += 1
                continue
            cur[f] = pub[f]
            took += 1
            if not r:
                conn.execute("INSERT INTO stmt_carry (symbol, field, since) VALUES (?,?,?)",
                             (sym, f, today.isoformat()))
        if took:
            conn.execute("UPDATE stock_cache SET data=? WHERE symbol=?", (json.dumps(cur), sym))
            carried_rows += 1
            carried_fields += took
    # A field Yahoo answered again is no longer carried: forget its start date.
    for sym, f in conn.execute("SELECT symbol, field FROM stmt_carry").fetchall():
        cur = _cached(conn, sym)
        if cur and cur.get(f) is not None and f not in lost.get(sym, ()):
            conn.execute("DELETE FROM stmt_carry WHERE symbol=? AND field=?", (sym, f))
    conn.commit(); conn.close()
    if carried_rows or expired:
        print(f"  carried forward: {carried_fields} statement fields on {carried_rows} stocks "
              f"(last published values, at most {CARRY_MAX_DAYS} days); {expired} expired and left empty",
              flush=True)
    elif not retried:
        print("Statement recovery: nothing missing.", flush=True)

def main() -> int:
    # V29.7 — CREATE THE SCHEMA FIRST. server.py calls init_db() only under its
    # `if __name__ == "__main__"` guard, so importing it (as this script does)
    # never creates a table. On this Mac that has never mattered: screener.db has
    # existed since the Flask app was first run directly, so every refresh found
    # the schema already there. On a machine with NO database — a GitHub Actions
    # runner with a cold actions/cache, which is exactly how the V29.7 workflow
    # starts — the fetch loop writes nothing it can write, and export_static.main()
    # dies on `sqlite3.OperationalError: no such table: stock_cache`. Reproduced
    # from a bare clone before the workflow was trusted.
    # init_db() is idempotent (CREATE TABLE IF NOT EXISTS), so this is a no-op on
    # every machine that already has the file.
    server.init_db()

    symbols = server.NIFTY_UNIVERSE
    if len(sys.argv) > 1:
        symbols = symbols[: int(sys.argv[1])]

    total, ok, err = len(symbols), 0, 0
    t0 = time.time()
    for n, sym in enumerate(symbols, 1):
        t_call = time.time()
        try:
            d = server.fetch_stock_info(sym)
            if d and "error" not in d:
                ok += 1
            else:
                err += 1
                if err <= 20:
                    print(f"  ! {sym}: {(d or {}).get('error', 'no data')}", flush=True)
        except Exception as e:
            err += 1
            if err <= 20:
                print(f"  ! {sym}: {e}", flush=True)
        if n % 50 == 0 or n == total:
            el = time.time() - t0
            rate = n / el if el else 0
            eta = (total - n) / rate if rate else 0
            print(f"[{n}/{total}] ok={ok} err={err} "
                  f"elapsed={el/60:.1f}m eta={eta/60:.1f}m", flush=True)
        # v1.0.9 — pace only real Yahoo calls. A row served from the cache returns in
        # milliseconds; sleeping 0.3 s on each of those made a same-day rerun take 10+ min.
        if time.time() - t_call > 0.05:
            time.sleep(0.3)   # same pacing as the Flask bulk fetch

    print(f"\nFetch done: {ok} ok, {err} failed of {total}.")
    check_nse_renames(symbols)
    recover_statements(symbols)

    # V29.7 — say plainly when the run fetched nothing. Yahoo answers HTTP 429
    # once an IP has been hammered (this Mac hits it after back-to-back runs), and
    # fetch_stock_info() swallows that into {'error': …}, so a fully rate-limited
    # run looks identical to a successful one right up until the export is empty.
    # Nothing is aborted here on purpose: export_static.main() still writes what
    # the cache holds, which on a warm machine is the previous good snapshot. The
    # workflow's own row-count gate is what refuses to PUBLISH a truncated file.
    if total and ok == 0:
        print(f"!! every fetch failed ({err}/{total}) — likely a Yahoo rate limit (HTTP 429). "
              f"Exporting from cache only; nothing new was pulled.", flush=True)

    print("Exporting stocks.json ...")
    return export_static.main()


if __name__ == "__main__":
    raise SystemExit(main())
