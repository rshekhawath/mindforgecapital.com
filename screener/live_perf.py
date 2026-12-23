"""
screener/live_perf.py  (V24.2)
==============================
Generates docs/live-perf.json — the PUBLIC live-portfolio aggregate that powers
the site's "this cycle" figures (homepage hero + strategy pages).

What it publishes, and deliberately does NOT publish
----------------------------------------------------
Per strategy: the weight-weighted % return of the CURRENT model portfolio since
the last rebalance, the real benchmark index's return over the same window, the
holding count and currency. NO tickers, NO names, NO weights — members pay for
the picks; the public gets only the aggregate. Do not add per-stock fields.

Methodology — kept in lockstep with the member dashboard
--------------------------------------------------------
The dashboard's headline (dashboard.html renderProfitHeadline, V16.3) is
    Σ(weight · r) / Σweight   with   r = live / recommended_price − 1
where recommended_price was stamped by runner/publish.py as the LATEST CLOSE at
publish time. This script mirrors that: rec = last close on/before the publish
date (read from portfolio.csv's mtime — all the files come from one publish
run), live = latest close. Same picks (the same portfolio.csv files publish.py
POSTed), same weights, same basis → the public aggregate matches what members
see, minus intraday timing.

Benchmarks are the REAL index paths over the same window, reusing the V23.8
mapping in IP/shared/benchmark.py (reconstructed LargeMidcap 250 / Smallcap 250
/ Nifty 50).

Coverage guard: if fewer than 80% of a strategy's names return prices, that
strategy publishes null rather than a half-measured number.

Prices are Yahoo's closes. A pick Yahoo has not priced on the measuring day takes
NSE's official close for that exact day (V41.8, see main()). Each pick's baseline
is checked against the price it was published at (the book's file, where it has
one) or NSE's official close for that day, and the reference wins when Yahoo's bar
disagrees by more than 0.5% (V42.1, see main()), unless the gap is a split or bonus
factor, where Yahoo's adjusted basis stands (V44.5, see split_factor()).

Run: python3 screener/live_perf.py        (wired into refresh-stocks.command +
commands/refresh-stocks.command, so it refreshes with every data cycle)
"""
from __future__ import annotations

import csv
import json
import os
import sys
import warnings
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

warnings.filterwarnings("ignore")

ROOT = Path(__file__).resolve().parent.parent
IP = ROOT / "IP"
OUT = ROOT / "docs" / "live-perf.json"
# V35.3 — the same figures, kept instead of overwritten. See append_history().
HIST = ROOT / "docs" / "live-history.json"
HIST_MAX = 36
# v1.0.0 (re-baseline) — model performance is published through PaRRVA, not on this site. The public file keeps
# only what the dashboard needs to date a book (each book's publish day, the close the data runs to); the live
# figures, the benchmark legs and docs/live-history.json are no longer written. True brings all of them back.
PUBLISH_LIVE = False
PUBLIC_KEYS = ("name", "rebalance_date", "bench_name", "n", "currency")          # three years of monthly cycles; older ones drop off the front
sys.path.insert(0, str(IP))

from shared.benchmark import REAL_BENCHMARKS  # noqa: E402  (V23.8 real-index map)
from shared.nse_closes import close_on as nse_close_on  # noqa: E402  (V40.0 fallback)

# key → (folder, yahoo suffix, display name, currency) — keys match the site's
# MFSTAT shorthand (lm/sm/ma); suffixes mirror runner/publish.py.
STRATS = {
    "lm": ("largemidcap", ".NS", "LargeMidcap 250", "₹"),
    "sm": ("smallmicro",  ".NS", "SmallMicro 500",  "₹"),
    "ma": ("multiasset",  ".NS", "MultiAsset",      "₹"),
}
BENCH_SHORT = {
    "lm": "Nifty LargeMidcap 250", "sm": "Nifty Smallcap 250", "ma": "Nifty 50",
}
STRAT_TO_BENCHKEY = {
    "lm": "largemidcap", "sm": "smallmicro", "ma": "multiasset",
}


def load_picks(folder: str, suffix: str) -> list[dict]:
    p = IP / "strategies" / folder / "outputs" / "portfolio.csv"
    rows = []
    with p.open() as f:
        for row in csv.DictReader(f):
            sym = row["Ticker"].strip()
            bare = sym.removesuffix(suffix) if suffix else sym
            try:
                w = float(row.get("Weight %", "0") or 0)
            except ValueError:
                w = 0.0
            # V42.1 — the price the run recorded for the pick, where the book's own
            # file carries one ("Current Price"; the stock books' files do not). It is
            # the close the pick was published at, so it is the baseline members see.
            try:
                pub = float(row.get("Current Price", "") or 0) or None
            except ValueError:
                pub = None
            rows.append({"yahoo": bare + suffix, "w": w or 1.0, "pub": pub})
    return rows


def rebalance_date() -> datetime:
    """All the portfolio.csv files come from one publish run — take the newest
    mtime and insist the set is coherent (same run, within a day)."""
    mts = []
    for folder, *_ in STRATS.values():
        mts.append((IP / "strategies" / folder / "outputs" / "portfolio.csv").stat().st_mtime)
    if max(mts) - min(mts) > 86400:
        raise RuntimeError("portfolio.csv files span >1 day — mixed publish runs; refusing")
    return datetime.fromtimestamp(max(mts), IST)


def strategy_rebalance_date(key: str) -> str:
    """v1.1.0 — the day THIS book's list was published (its own portfolio.csv mtime).
    rebalance_date() is the newest of the three, which is right for the shared
    cycle in live-history.json but wrong for a book that was not re-published: on
    28 Nov 2026 a MultiAsset-only re-publish moved it to 28 Nov, and every monthly
    LargeMidcap and SmallMicro member on the 27 Nov list was told "a newer set
    published on 28 Nov". The dashboard compares a member's run against this."""
    p = IP / "strategies" / STRATS[key][0] / "outputs" / "portfolio.csv"
    return datetime.fromtimestamp(p.stat().st_mtime, IST).strftime("%Y-%m-%d")


# ── V39.3 — COMPLETED SESSIONS ONLY ─────────────────────────────────────────
# On 25 Sep 2026 this script ran at 09:12 IST, before the open. yfinance hands
# back TODAY's daily bar as soon as the session starts, `px()` took the last
# row, and every benchmark published was the 25 Sep OPENING print (Nifty 50
# −4.34%, LargeMidcap composite −4.34%, Smallcap 250 −1.08% — each equal to the
# open to the basis point) while the pages said "closes through 25 Sept". A
# sealed live-history row is final, so a pre-open run just before a publish
# would have frozen an opening print into the live record for good.
#
# The rule now: a bar counts only once its session has CLOSED and been printed
# as a close. Before 16:00 IST that means yesterday at the latest (NSE closes
# at 15:30; the extra half hour is for the closing price to settle at the data
# vendor). MFC_LIVE_NOW overrides the clock so the rule can be tested.
IST = ZoneInfo("Asia/Kolkata")
SESSION_FINAL = time(16, 0)


def now_ist() -> datetime:
    override = os.environ.get("MFC_LIVE_NOW", "").strip()
    if override:
        dt = datetime.fromisoformat(override)
        return dt if dt.tzinfo else dt.replace(tzinfo=IST)
    return datetime.now(IST)


def last_complete_day(now: datetime) -> date:
    """Newest calendar day whose session (if it had one) has closed."""
    now = now.astimezone(IST)
    return now.date() if now.time() >= SESSION_FINAL else now.date() - timedelta(days=1)


def baseline_day(published: datetime) -> date:
    """The session whose close the published picks were priced from.

    publish.py stamps each pick's recommended price as the latest close at
    publish time, and the dashboard measures from that price. A book published
    after the close (31 Aug 2026, 20:36) is priced off that day's close; one
    published before it is priced off the previous session's. The public figure
    has to start from the same close or it measures a different cycle from the
    one members see.

    V43.5 — a book published on a weekend is priced off the Friday close, so the
    baseline steps back over Saturday and Sunday, as publish.py's preflight does.
    The 1 Nov 2026 publish (a Sunday, before 16:00) would otherwise have dated its
    baseline Saturday 31 Oct: NSE has no close for that day to check a baseline
    against, and the sealing check below would have reported sessions "in no
    cycle" that never traded."""
    day = last_complete_day(published)
    while day.weekday() >= 5:              # no Saturday or Sunday session
        day -= timedelta(days=1)
    return day


# V44.5 — A SPLIT OR BONUS IS NOT A BAD BAR. Yahoo back-adjusts its history: after a
# 1:5 split every close before the ex-date reads a fifth of what NSE printed that day,
# and the adjustment can reach Yahoo before the ex-date does. The V42.1 check in main()
# took that gap for a wrong bar and went back to the unadjusted price, so one holding
# measured from its old price to its adjusted one read about −80%, about five points
# off a 15-name book. A sealed row is never corrected, so a figure like that must not
# reach the end of a cycle.
#
# Two prices for the same session that differ by one of these factors are on different
# bases; neither is wrong. The list covers share splits (face value 10 to 2 is 5) and
# bonus issues (1:2 is 1.5, 1:1 is 2). The tolerance leaves room for a small dividend
# in the same cycle and keeps the 4% bad bar V42.1 was written for outside every factor.
SPLIT_FACTORS = (1.1, 1.2, 1.25, 4 / 3, 1.5, 5 / 3, 1.75,
                 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 25, 50)
SPLIT_TOL = 0.01
# A holding this far from its baseline gets a warning in the run's output. It may be a
# real move. It may also be a corporate action no check here can see: Yahoo not yet
# adjusted, or NSE's closes on both sides of an ex-date, leave no gap between the
# baseline and the reference. Guessing could hide a real fall, so this only warns.
BIG_MOVE = 0.35


def members_have(key, yahoo, base):
    """v1.4.0: members' dashboards read docs/screener/splits.json by themselves. Say so, or say that it is not there yet."""
    sym = yahoo.rsplit(".", 1)[0]
    try:
        with open(os.path.join(ROOT, "docs", "screener", "splits.json"), encoding="utf-8") as f:
            rows = [r for r in json.load(f)["splits"].get(sym, []) if r[0] > str(base)]
    except Exception:
        rows = []
    if rows:
        print(f"  ✓  {key}: {sym}: {rows[-1][2]}, ex-date {rows[-1][0]}, is in splits.json, so members see it too")
    else:
        print(f"  !! {key}: {sym}: not in splits.json. screener/splits.py runs later in this refresh and should add it; if it "
              f"does not, set it by hand in the backend's SPLITS Script Property")


def nse_factor(yahoo: str, base, upto=None) -> tuple:
    """The factor of NSE's own splits and bonuses for a pick after the baseline day, up to a day (today), or ()."""
    try:
        import splits
        k = splits.factor(yahoo.replace(".NS", ""), str(base)[:10], str(upto or date.today())[:10])
        return (k,) if k > 1.05 else ()
    except Exception:
        return ()


def split_factor(ref: float, rec: float, extra=()) -> float | None:
    """The factor separating a reference price from Yahoo's close for the same
    session, or None when the gap does not look like a corporate action. Above 1 is
    a split or bonus (Yahoo reads lower); below 1 is a consolidation."""
    gap = ref / rec
    for f in (*SPLIT_FACTORS, *extra):
        if abs(gap / f - 1.0) <= SPLIT_TOL:
            return f
        if f >= 2 and abs(gap * f - 1.0) <= SPLIT_TOL:
            return 1.0 / f
    return None


def main() -> None:
    import pandas as pd
    import yfinance as yf

    dry = "--dry-run" in sys.argv          # V39.3 — compute and print, write nothing
    now = now_ist()
    done = pd.Timestamp(last_complete_day(now))   # newest bar allowed to count
    rebal = rebalance_date()
    base = baseline_day(rebal)
    rebal_ts = pd.Timestamp(base)          # baseline = last close on/before this day

    def completed(frame):
        """Drop any bar whose session has not closed yet (see SESSION_FINAL)."""
        return frame.loc[frame.index.normalize() <= done]

    all_syms = sorted({r["yahoo"] for k in STRATS for r in load_picks(*STRATS[k][:2])})
    print(f"live-perf: {len(all_syms)} tickers · rebalance {rebal:%Y-%m-%d %H:%M} · "
          f"baseline close {base} · completed sessions through {done.date()}"
          + (" · DRY RUN" if dry else ""))
    raw = yf.download(all_syms, start=(rebal_ts - pd.Timedelta(days=12)).date(),
                      auto_adjust=True, progress=False)
    close = raw["Close"] if "Close" in getattr(raw.columns, "levels", [raw.columns])[0] else raw
    if isinstance(close, pd.Series):
        close = close.to_frame(all_syms[0])
    if getattr(close.index, "tz", None) is not None:
        close.index = close.index.tz_localize(None)
    close = completed(close)

    # V39.3 — ONE DATE FOR EVERY FIGURE. Yahoo does not publish every
    # instrument's bar at the same moment: on 26 Sep 2026 the stocks had their
    # 25 Sep close while most MultiAsset ETFs still stopped at 24 Sep. Taking
    # each ticker's own last bar then measured the ETFs to the 24th against a
    # Nifty 50 to the 25th, under one "closes through 25 Sept" label. So find
    # the latest completed session on which EVERY strategy has at least 80% of
    # its picks priced (the same coverage rule the figures already use), and
    # measure everything — picks and benchmarks — through that one session.
    picks_by_key = {k: load_picks(*STRATS[k][:2]) for k in STRATS}

    def latest_covered(picks):
        cols = [r["yahoo"] for r in picks if r["yahoo"] in close.columns]
        if not picks or not cols:
            return None
        cov = close[cols].notna().sum(axis=1) / len(picks)
        ok = cov[cov >= 0.8]
        return ok.index[-1] if len(ok) else None

    covered = [d for d in (latest_covered(p) for p in picks_by_key.values()) if d is not None]
    common = min(covered) if covered else None

    # V41.8 — one download per benchmark leg, read by the measuring-day check
    # below and by the benchmark figures further down, so both see the same bars.
    bench_cache = {}

    def bench_series(tkr):
        if tkr not in bench_cache:
            b = yf.download(tkr, start=(rebal_ts - pd.Timedelta(days=12)).date(),
                            auto_adjust=True, progress=False)["Close"]
            if isinstance(b, pd.DataFrame):
                b = b.iloc[:, 0]
            b = b.dropna()
            if getattr(b.index, "tz", None) is not None:
                b.index = b.index.tz_localize(None)
            bench_cache[tkr] = completed(b)
        return bench_cache[tkr]

    # V41.8 — A PICK YAHOO HAS NOT PRICED ON THE MEASURING DAY TAKES NSE'S CLOSE
    # FOR THAT DAY. Yahoo's ETF bars do not only land late in the morning: at
    # 17:40 IST on Saturday 17 Oct 2026 it had Friday's close for every
    # LargeMidcap and SmallMicro stock but for only two of MultiAsset's eight
    # ETFs, so the rule above held all three books at Thursday's close. NSE's own
    # bhavcopy carried all eight, and on the Thursday both sources had, its
    # closes equalled Yahoo's to the paisa.
    #
    # So a session newer than the one above is measured when, counting NSE's
    # official close for exactly that day wherever Yahoo has none, every book the
    # rule above measured reaches the same 80%, and every benchmark leg has its
    # own Yahoo bar for that day (indices are not in the bhavcopy, and measuring
    # the picks a session past their benchmark is the mismatch V39.3 removed).
    # Yahoo's close wins wherever it exists. NSE's close for any other day is
    # never borrowed. A failed NSE fetch leaves the date where Yahoo alone put it.
    nse_filled = set()                       # V44.5 — these closes are unadjusted; see the baseline check
    if common is not None:
        legs = {t for k in STRATS for t in REAL_BENCHMARKS[STRAT_TO_BENCHKEY[k]]["tickers"]}
        books = {k: p for k, p in picks_by_key.items() if latest_covered(p) is not None}
        for day in sorted((d for d in close.index if d > common), reverse=True):
            if not all(day in bench_series(t).index for t in legs):
                continue
            yahoo = {s for s in close.columns if pd.notna(close.at[day, s])}
            try:
                nse = {r["yahoo"]: nse_close_on(r["yahoo"], day.date())
                       for p in books.values() for r in p if r["yahoo"] not in yahoo}
            except Exception as e:                   # the fallback must never stop a run
                print(f"  !! NSE close for {day.date()} unavailable ({e}); "
                      f"measuring through {common.date()}")
                break
            nse = {s: v for s, v in nse.items() if v}
            if all(sum(r["yahoo"] in yahoo or r["yahoo"] in nse for r in p) / len(p) >= 0.8
                   for p in books.values()):
                for s, v in nse.items():
                    close.loc[day, s] = v
                nse_filled.update(nse)
                for k, p in books.items():
                    from_nse = sorted(r["yahoo"] for r in p if r["yahoo"] in nse)
                    if from_nse:
                        print(f"  ↺  {k}: {len(from_nse)}/{len(p)} picks have no Yahoo close for "
                              f"{day.date()}; NSE's official close for that day: {', '.join(from_nse)}")
                common = day
                break

    if common is not None:
        close = close.loc[:common]
        print(f"  measuring every figure through the {common.date()} close")

    def px(sym, upto=None):
        if sym not in close.columns:
            return None
        s = close[sym].dropna()
        if upto is not None:
            s = s.loc[:upto]
        return float(s.iloc[-1]) if len(s) else None

    # V40.0 — A PICK YAHOO CANNOT PRICE IS PRICED FROM NSE, NOT DROPPED.
    # On 30 Sep 2026 Yahoo had lost MID150BEES's history before 22 Sep, so it had
    # no baseline close; the pick was skipped and the 80% guard let MultiAsset
    # publish on seven of its eight holdings — a figure that would have been sealed
    # into live-history.json for good. Such a pick now takes NSE's own bhavcopy
    # closes on the SAME two days (baseline and measured), both from one source so
    # the pair shares a basis. If NSE has not yet published the measured day's file,
    # the Yahoo close for that day stands beside NSE's baseline. Exact days only.
    measured = (common if common is not None else done).date()

    def nse_pair(sym, rec, live):
        try:
            n_rec, n_live = nse_close_on(sym, base), nse_close_on(sym, measured)
        except Exception as e:                   # the fallback must never stop a run
            print(f"  !! {sym}: NSE fallback failed ({e})")
            return rec, live
        if n_rec and n_live:
            return n_rec, n_live
        return (rec or n_rec), (live or n_live)

    # V42.1 — THE BASELINE IS THE PRICE MEMBERS WERE GIVEN, NOT YAHOO'S CURRENT
    # RECORD OF THAT DAY. A Yahoo bar for the baseline day can change after the
    # publish. On 18 Oct 2026 one ETF's 30 Sep bar read about 4% above both NSE's
    # official close and the price members had been given, which took 0.31 points
    # off the free book's public figure while every member dashboard measured from
    # the right price. Each pick's Yahoo baseline is now checked against a
    # reference: the price in the book's own file where it has one, else NSE's
    # official close for the baseline day. Beyond BASE_TOL the reference is the
    # baseline and the run says so. With no reference (no file price, NSE
    # unreachable or the pick not in its file) Yahoo's close stands, as before.
    # V44.5 — a gap that is a split or bonus factor keeps the adjusted basis instead
    # (see split_factor): the reference is restated on it, and an NSE close for a
    # session before the ex-date is too. Yahoo's own closes are already adjusted.
    BASE_TOL = 0.005
    nse_base = {"ok": True}

    # v1.0.7 — A FILE PRICE IS THE PUBLISHED PRICE ONLY IF IT IS THE BASELINE DAY'S CLOSE.
    # The MultiAsset builder's "Current Price" is its signal's MONTH-END close. That is
    # the price members were given only when the book is published on the first session
    # after the month-end; publish.py gives members the latest close. A book published
    # mid-month (27 Nov 2026) left the previous month-end's prices in the file, so the
    # new cycle opened above zero and a price gap read as a split. The file price now
    # stands only while NSE's official close for the baseline day agrees with it (or
    # NSE cannot be reached, the old behaviour); otherwise NSE's close is the reference.
    def _nse_base(r):
        if not nse_base["ok"]:
            return None
        try:
            return nse_close_on(r["yahoo"], base) or None
        except Exception as e:                   # the check must never stop a run
            print(f"  !! NSE close for {base} unavailable ({e}); Yahoo's baselines unchecked")
            nse_base["ok"] = False
            return None

    def base_ref(r):
        if r.get("pub"):
            v = _nse_base(r)
            if not v or abs(r["pub"] / v - 1.0) <= BASE_TOL:
                return r["pub"], "the published price"
            print(f"  ·  {r['yahoo']}: the file's price {r['pub']:.2f} is not the {base} close "
                  f"(NSE {v:.2f}), a month-end price from a mid-month publish; NSE's close is the reference")
            return v, "NSE's official close"
        v = _nse_base(r)
        return (v or None), ("NSE's official close" if v else "")

    strategies, as_of = {}, None
    for key, (folder, suffix, name, curr) in STRATS.items():
        picks = picks_by_key[key]
        w_sum = w_ret = 0.0
        priced = checked = moved = splits = 0
        for r in picks:
            rec, live = px(r["yahoo"], rebal_ts), px(r["yahoo"])
            live_is_nse = r["yahoo"] in nse_filled or not (rec and live)
            raw_rec = False
            if not rec or not live:
                was = rec
                rec, live = nse_pair(r["yahoo"], rec, live)
                raw_rec = rec != was                 # NSE's own price, as it traded that day
                print(f"  ↺  {key}: {r['yahoo']} not fully priced by Yahoo; NSE bhavcopy "
                      f"{base} → {measured}: " + ("priced" if rec and live else "still missing"))
            if not rec or not live:
                continue
            ref, src = base_ref(r)
            # v1.3.9 (split fix): with NSE's price on both sides there is no gap to read a split from. Its own list says.
            terms = nse_factor(r["yahoo"], base, measured) if raw_rec else ()
            if terms:
                rec /= terms[0]
                ref = ref / terms[0] if ref else ref
                splits += 1
                print(f"  ↺  {key}: {r['yahoo']} NSE lists a split or bonus of {terms[0]:g} since {base}; "
                      f"measuring from {rec:.2f}")
                members_have(key, r["yahoo"], base)
            if ref:
                checked += 1
                if abs(rec / ref - 1.0) > BASE_TOL:
                    # v1.3.9 (split fix): NSE's own terms too, for a factor the list above does not hold (a 10:1 bonus is 11)
                    factor = split_factor(ref, rec, nse_factor(r["yahoo"], base))
                    if factor:
                        print(f"  ↺  {key}: {r['yahoo']} Yahoo's {base} close {rec:.2f} and {src} "
                              f"{ref:.2f} differ by a factor of {factor:g}, a split or bonus; "
                              f"measuring from {ref / factor:.2f} on the adjusted basis")
                        rec = ref / factor
                        if live_is_nse and abs(live / factor / rec - 1.0) < abs(live / rec - 1.0):
                            print(f"  ↺  {key}: {r['yahoo']} NSE's {measured} close {live:.2f} is from "
                                  f"before the ex-date; {live / factor:.2f} on the adjusted basis")
                            live /= factor
                        splits += 1
                        members_have(key, r["yahoo"], base)
                    else:
                        print(f"  ↺  {key}: {r['yahoo']} Yahoo's {base} close {rec:.2f} differs from "
                              f"{src} {ref:.2f}; measuring from {ref:.2f}")
                        rec = ref
                        moved += 1
            if abs(live / rec - 1.0) > BIG_MOVE:
                print(f"  !! {key}: {r['yahoo']} reads {live / rec - 1.0:+.1%} since the baseline "
                      f"({rec:.2f} to {live:.2f}). If that is not a real move it is a corporate action "
                      f"this run cannot see: check it before this cycle seals, a sealed row is never corrected")
            priced += 1
            w_sum += r["w"]
            w_ret += r["w"] * (live / rec - 1.0)
        print(f"  {key}: baseline checked for {checked}/{priced} priced picks"
              + (f", {moved} measured from the reference" if moved else "")
              + (f", {splits} split or bonus kept on the adjusted basis" if splits else ""))
        ok = picks and priced / len(picks) >= 0.8 and w_sum > 0
        live_pct = round(w_ret / w_sum * 100, 2) if ok else None
        if not ok:
            print(f"  !! {key}: only {priced}/{len(picks)} priced — publishing null")

        bcfg = REAL_BENCHMARKS[STRAT_TO_BENCHKEY[key]]
        b_ret, b_ok, legs = 0.0, True, []
        for tkr, wt in bcfg["tickers"].items():
            b = bench_series(tkr)
            if common is not None:
                b = b.loc[:common]
            b0 = b.loc[:rebal_ts]
            if b0.empty or b.empty:
                b_ok = False
                break
            b_ret += wt * (float(b.iloc[-1]) / float(b0.iloc[-1]) - 1.0)
            # V39.3 — publish each leg's baseline level so the member dashboard
            # can price the benchmark at the SAME moment as the member's live
            # figure, instead of subtracting this run's close from a live price.
            legs.append({"t": tkr, "w": wt, "base": round(float(b0.iloc[-1]), 4)})
            as_of = max(as_of or b.index[-1], b.index[-1])
        strategies[key] = {
            "name": name,
            "rebalance_date": strategy_rebalance_date(key),   # v1.1.0 — this book's own publish day
            "live_pct": live_pct,
            "bench_pct": round(b_ret * 100, 2) if b_ok else None,
            "bench_name": BENCH_SHORT[key],
            "n": len(picks),
            "currency": curr,
        }
        if b_ok:
            strategies[key]["bench_legs"] = legs
        print(f"  {key}: live {live_pct}%  bench {strategies[key]['bench_pct']}%  ({priced}/{len(picks)} priced)")

    data_through = None
    for sym in all_syms:
        if sym in close.columns and len(close[sym].dropna()):
            d = close[sym].dropna().index[-1]
            data_through = max(data_through or d, d)

    out = {
        "generated_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "rebalance_date": rebal.strftime("%Y-%m-%d"),
        "baseline_date": base.isoformat(),
        "data_through": (max(data_through, as_of) if data_through is not None and as_of is not None
                         else data_through or as_of).strftime("%Y-%m-%d"),
        "basis": ("Weight-weighted model-portfolio movement since the last rebalance; "
                  "closing prices of completed sessions only; baseline = the close the "
                  "published picks were priced from. Model portfolio, not audited client returns."),
        "strategies": strategies,
    }
    # V38.9 — history first, so the cycle count it returns can be published
    # inside live-perf.json. append_history() only reads `out`; it never needed
    # the file on disk, so the reorder is safe and keeps the count derived in
    # exactly one place.
    if PUBLISH_LIVE:
        record = append_history(out, write=not dry)
        if record:
            out["record"] = record
    else:
        out.pop("basis", None)
        out["strategies"] = {k: {f: v[f] for f in PUBLIC_KEYS if f in v} for k, v in strategies.items()}
    if dry:
        print(json.dumps(out, ensure_ascii=False, indent=1))
        print("dry run — nothing written")
        return
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}")


def append_history(out: dict, write: bool = True) -> dict | None:
    """Roll this run's figures into docs/live-history.json — the LIVE track record.

    V35.3. Everything the member dashboard could say about performance was about
    the cycle in progress: one number, one benchmark comparison, both wiped by the
    next publish. A member on month seven had no record of months one to six, and
    the most credibility-bearing thing this service owns was invisible on the one
    page members actually open. The figures already existed and were already
    computed on the same basis the dashboard's own headline uses (see the module
    docstring) — they were simply overwritten every run.

    Shape: one entry per rebalance_date, newest last.

    THE CURRENT CYCLE IS PROVISIONAL AND IS REWRITTEN ON EVERY RUN — it is still
    moving. Every earlier entry is SEALED and never touched again: a published
    track record that silently restates itself is worth nothing. A sealed entry's
    figure is therefore the last one measured before the next rebalance published,
    and `data_through` on that entry says exactly which date that was, so the
    window a number describes is always recoverable from the file itself.

    Aggregate only — no tickers, no names, no weights, same rule as live-perf.json.
    Members pay for the picks; the public gets the shape of the result.
    """
    try:
        prev = json.loads(HIST.read_text()) if HIST.exists() else {}
        cycles = prev.get("cycles") or []
        if not isinstance(cycles, list):
            cycles = []
    except Exception as exc:                       # a corrupt file must not stop a publish
        print(f"  !! live-history: could not read existing file ({exc}) — starting fresh")
        cycles = []

    rebal = out["rebalance_date"]
    entry = {
        "rebalance_date": rebal,
        "data_through": out["data_through"],
        "sealed": False,
        "strategies": {
            k: {"live_pct": v["live_pct"], "bench_pct": v["bench_pct"],
                "bench_name": v["bench_name"], "n": v["n"]}
            for k, v in out["strategies"].items()
        },
    }
    # Replace the entry for this rebalance if we have written one before; a run
    # never appends a second row for a cycle it has already recorded.
    cycles = [c for c in cycles if c.get("rebalance_date") != rebal]
    cycles.append(entry)
    cycles.sort(key=lambda c: c.get("rebalance_date") or "")
    # V39.3 — a row is sealed at whatever the LAST run before the new book
    # measured. If that run stopped short of the close the new book is priced
    # from, the sessions in between belong to no cycle, and a sealed row can
    # never be corrected afterwards (the old picks are overwritten by then).
    # This cannot repair it; it makes sure nobody learns about it by accident.
    base = out.get("baseline_date") or ""
    for c in cycles:
        sealing = not c.get("sealed") and (c.get("rebalance_date") or "") < rebal
        if sealing and base and (c.get("data_through") or "") < base:
            print(f"  !! live-history: sealing the {c.get('rebalance_date')} cycle at "
                  f"{c.get('data_through')}, but the new book is priced from the {base} close — "
                  f"the sessions in between are in no cycle. Next time run the stock refresh "
                  f"AFTER the close and BEFORE runner/publish.py.")
    for c in cycles:
        c["sealed"] = (c.get("rebalance_date") or "") < rebal
    cycles = cycles[-HIST_MAX:]

    if not write:
        sealed = sum(1 for c in cycles if c.get("sealed"))
        return {"count": len(cycles), "sealed": sealed,
                "first_rebalance": (cycles[0].get("rebalance_date") if cycles else None)}

    HIST.write_text(json.dumps({
        "generated_utc": out["generated_utc"],
        "basis": ("One entry per monthly rebalance. Each figure is the weight-weighted "
                  "movement of the model portfolio over that cycle, against the same real "
                  "index, on the same basis as live-perf.json. The newest entry is the "
                  "cycle in progress and still moves; every earlier entry is final and is "
                  "never rewritten. Model portfolio, not audited client returns."),
        "cycles": cycles,
    }, ensure_ascii=False, indent=1) + "\n")
    sealed = sum(1 for c in cycles if c.get("sealed"))
    print(f"wrote {HIST.relative_to(ROOT)} — {len(cycles)} cycle(s), {sealed} sealed")
    # V38.9 — hand the counts back so live-perf.json can publish HOW YOUNG the
    # live record is beside the figure itself. Every surface that prints a live
    # cycle % was printing it without a sample size, and the first number a
    # first-time reader meets on this site is that one. "−0.04% this cycle"
    # reads as performance; "−0.04% this cycle · live record: 1 cycle" reads as
    # what it actually is. The count has to travel WITH the number, and it has
    # to be derived here, where the history is, or it goes stale the first month
    # nobody remembers to edit the HTML.
    return {
        "count": len(cycles),
        "sealed": sealed,
        "first_rebalance": (cycles[0].get("rebalance_date") if cycles else None),
    }


if __name__ == "__main__":
    main()
