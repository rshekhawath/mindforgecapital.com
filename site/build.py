#!/usr/bin/env python3
"""Builds the MindForge Capital website into docs/.

    python3 site/build.py              build everything
    python3 site/build.py --check      change nothing; report problems and anything in docs/ that is not from here
    python3 site/build.py --contact    ask which email address the site shows (or take it from MF_CONTACT), then build.
                                       Later builds keep it
    python3 site/build.py --release    build, and refuse while the live backend is missing

GitHub runs --check before it publishes and is as strict as --release.

What goes in:
    site/pages/*.html    one file per page: a few "key: value" lines, a line of ---, then the page body
    site/guides/*.md     one file per library guide, in the small Markdown described in md()
    site/glossary.txt    term | definition | optional guide slug
    site/static/         copied as it is (styles, scripts, pictures, downloads)

Standard library only, so it runs on any Mac or on GitHub without installing anything.
"""
import ast
import filecmp
import hashlib
import html
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DOCS = os.path.join(ROOT, 'docs')
SITE = 'https://mindforgecapital.com'
VERSION = '1.0.4'
CHECKED, CHECKED_ISO = '30 December 2026', '2026-12-30'

TOPICS = [
    # key, name, one line, icon
    ('ideas', 'Ideas and founders', 'Find a problem worth years of your life, and the right person to solve it with.', 'bulb'),
    ('building', 'Building', 'Get something small into people’s hands, then learn from what they do.', 'wrench'),
    ('customers', 'Customers', 'Sell it yourself, price it, get paid, and see whether each sale makes money.', 'chat'),
    ('company', 'Company and law', 'What Indian law asks of a young company, in plain words and in order.', 'doc'),
    ('money', 'Raising money', 'How angel money works, what it costs you, and how a round closes in India.', 'rupee'),
    ('running', 'Running it', 'Runway, first hires, shares for the team, and what to do when it goes wrong.', 'gauge'),
]
TOPIC = {t[0]: t for t in TOPICS}
# the documents an investor asks for: the same list as in the Excel file, read from make_downloads.py
CHECKLIST = next(ast.literal_eval(n.value) for n in ast.parse(open(os.path.join(HERE, 'make_downloads.py'), encoding='utf-8').read()).body
                 if isinstance(n, ast.Assign) and getattr(n.targets[0], 'id', '') == 'CHECKLIST')

ERRORS = []
# The address shown to the public. The owner gives it once (--contact); later builds take it from the
# finished pages. Without one the pages use their other wording: {{if contact}} with it {{else}} without it {{/if}}
CONTACT = ''


def contact():
    # A long address stays on one line where it fits; on a narrow screen it may break before the @, nowhere else.
    return '<a class="mail" href="mailto:%s">%s</a>' % (html.escape(CONTACT, quote=True), html.escape(CONTACT).replace('@', '<wbr>@'))



def err(msg):
    ERRORS.append(msg)


# ── text ─────────────────────────────────────────────────────────────────────
def esc(s):
    return html.escape(str(s), quote=True)


_UNITS = r'(?:lakh|crore|years?|months?|weeks?|days?|hours?|minutes?|people|customers|users|per cent|a year|a month)'


def smart(s):
    """Curly quotes, and no line break between a number and its unit. Works on text, never on tags."""
    s = re.sub(r"(\w)'(\w)", r'\1’\2', s)
    s = re.sub(r"(^|[\s(\[—–/])'", r'\1‘', s)
    s = s.replace("'", '’')
    s = re.sub(r'(^|[\s(\[—–/])"', r'\1“', s)
    s = s.replace('"', '”')
    s = re.sub(r'(\d) (' + _UNITS + r')\b', '\\1\u00a0\\2', s)
    s = re.sub(r'\b(\d{1,2}) (January|February|March|April|May|June|July|August|September|October|November|December)\b',
               '\\1\u00a0\\2', s)
    return s


def smart_html(s):
    """smart() on the text between tags only, leaving code, scripts and attributes alone."""
    out, skip, inside = [], 0, False
    for part in re.split(r'(<[^>]+>)', s):
        if part.startswith('<'):
            tag = re.match(r'</?\s*([a-zA-Z0-9]+)', part)
            name = tag.group(1).lower() if tag else ''
            if name in ('code', 'pre', 'script', 'style', 'textarea'):
                skip += -1 if part.startswith('</') else 1
            inside = part.startswith('</') and name in ('strong', 'em', 'b', 'a', 'code', 'span')
            out.append(part)
        else:
            out.append(part if skip > 0 else smart('x' + part)[1:] if inside else smart(part))  # a quote right after bold text closes it
    return ''.join(out)


def slugify(s):
    return re.sub(r'[^a-z0-9]+', '-', re.sub(r'<[^>]+>', '', s).lower().replace('’', '').replace("'", '')).strip('-')


GUIDES = {}


def link(m):
    text, url = m.group(1), m.group(2)
    if url.startswith('g:'):
        slug = url[2:]
        if GUIDES and slug not in GUIDES:
            err('link to a guide that does not exist: ' + slug)
        url = '/library/%s/' % slug
    ext = ' rel="noopener"' if url.startswith('http') else ''
    return '<a href="%s"%s>%s</a>' % (esc(url), ext, text)


def inline(s):
    s = esc(s).replace('&quot;', '"').replace('&#x27;', "'")
    keep = []

    def hold(m):
        keep.append('<code>%s</code>' % m.group(1))
        return '\x00%d\x00' % (len(keep) - 1)
    s = re.sub(r'`([^`]+)`', hold, s)
    s = re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', link, s)
    s = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', s)
    s = re.sub(r'(?<![\w*])\*([^*\n]+)\*(?![\w*])', r'<em>\1</em>', s)
    s = smart_html(s)
    return re.sub('\x00(\\d+)\x00', lambda m: keep[int(m.group(1))], s)


CALLOUTS = {'example': 'Example', 'note': 'Note', 'watch': 'Watch out', 'india': 'In India', 'try': 'Try it', 'do': 'Do this next',
            'short': 'In short'}
CALLOUT_ICONS = {'example': 'eye', 'note': 'doc', 'watch': 'alert', 'india': 'pin', 'try': 'wrench', 'do': 'flag', 'short': 'list'}


def table(rows):
    cells = [[c.strip() for c in r.strip().strip('|').split('|')] for r in rows]
    head, align, body = cells[0], cells[1], cells[2:]
    right = [a.endswith(':') for a in align]
    for r in body:
        if len(r) != len(head):
            err('table row with %d cells under %d headings: %s' % (len(r), len(head), ' | '.join(r)[:80]))

    def tr(row, tag):
        return '<tr>%s</tr>' % ''.join(
            '<%s%s%s>%s</%s>' % (tag, ' class="num"' if right[i] else '', ' scope="col"' if tag == 'th' else '', inline(c), tag)
            for i, c in enumerate(row))
    return ('<div class="table-wrap" tabindex="0" role="region" aria-label="Table"><table><thead>%s</thead><tbody>%s</tbody></table></div>'
            % (tr(head, 'th'), ''.join(tr(r, 'td') for r in body)))


def md(src, heads=None):
    """Small Markdown: ## and ### headings, paragraphs, - and 1. lists, | tables |, > [!example] boxes,
    ``` copyable text ```, {{fig:name}}, **bold**, *italic*, `code`, [text](url), [text](g:guide-slug)."""
    lines, out, i = src.strip('\n').split('\n'), [], 0
    while i < len(lines):
        ln = lines[i]
        if not ln.strip():
            i += 1
        elif ln.startswith('```'):
            title, buf, i = ln[3:].strip(), [], i + 1
            while i < len(lines) and not lines[i].startswith('```'):
                buf.append(lines[i])
                i += 1
            i += 1
            title = title or 'Text to copy'
            out.append('<figure class="copybox" id="text-%s"><figcaption>%s<button type="button" class="copy" data-copy aria-label="Copy: %s">Copy</button></figcaption>'
                       '<pre>%s</pre></figure>' % (slugify(title), inline(title), esc(title), esc('\n'.join(buf))))
        elif re.match(r'\{\{fig:([\w-]+)\}\}', ln):
            name = re.match(r'\{\{fig:([\w-]+)\}\}', ln).group(1)
            if name not in FIGS:
                err('unknown figure: ' + name)
            else:
                out.append(FIGS[name]())
            i += 1
        elif ln.startswith('### ') or ln.startswith('## '):
            lvl = 3 if ln.startswith('### ') else 2
            text = ln[lvl + 1:].strip()
            hid = slugify(text)
            if heads is not None:
                heads.append((lvl, hid, text))
            out.append('<h%d id="%s">%s</h%d>' % (lvl, hid, inline(text), lvl))
            i += 1
        elif ln.startswith('|'):
            buf = []
            while i < len(lines) and lines[i].startswith('|'):
                buf.append(lines[i])
                i += 1
            out.append(table(buf))
        elif ln.startswith('>'):
            buf = []
            while i < len(lines) and lines[i].startswith('>'):
                buf.append(lines[i][1:].lstrip(' ') if lines[i][1:2] == ' ' else lines[i][1:])
                i += 1
            m = re.match(r'\[!(\w+)\]\s*(.*)', buf[0])
            kind, title = (m.group(1), m.group(2)) if m else ('note', '')
            if m:
                buf = buf[1:]
            if kind not in CALLOUTS:
                err('unknown box: ' + kind)
                kind = 'note'
            out.append('<div class="box box-%s"><p class="box-t">%s%s</p>%s</div>'
                       % (kind, icon(CALLOUT_ICONS[kind]), inline(title or CALLOUTS[kind]), md('\n'.join(buf))))
        elif re.match(r'(- |\d+\. )', ln):
            ordered = bool(re.match(r'\d+\. ', ln))
            items = []
            while i < len(lines) and re.match(r'(- |\d+\. )', lines[i]):
                items.append(re.sub(r'^(- |\d+\. )', '', lines[i]))
                i += 1
                while i < len(lines) and lines[i].startswith('  ') and lines[i].strip():
                    items[-1] += ' ' + lines[i].strip()
                    i += 1
            tag = 'ol' if ordered else 'ul'
            out.append('<%s>%s</%s>' % (tag, ''.join('<li>%s</li>' % inline(t) for t in items), tag))
        else:
            buf = []
            while i < len(lines) and lines[i].strip() and not re.match(r'(#{2,3} |- |\d+\. |\||>|```|\{\{fig:)', lines[i]):
                buf.append(lines[i].strip())
                i += 1
            if not buf:
                err('could not read this line: ' + ln[:80])
                i += 1
                continue
            out.append('<p>%s</p>' % inline(' '.join(buf)))
    return '\n'.join(out)


# ── numbers in Indian format ─────────────────────────────────────────────────
def inr(n):
    n = int(round(n))
    s = str(abs(n))
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        head = re.sub(r'(?<=\d)(?=(\d\d)+$)', ',', head)
        s = head + ',' + tail
    return ('−' if n < 0 else '') + '₹' + s


# ── figures, drawn from numbers so that they cannot disagree with the text ───
def fig(title, body, caption=''):
    return '<figure class="fig"><figcaption>%s</figcaption>%s%s</figure>' % (
        inline(title), body, '<p class="fig-note">%s</p>' % inline(caption) if caption else '')


def stack(rows):
    """Horizontal bars that each add up to 100%. rows: (label, [(name, pct, colour class)])"""
    out = []
    for label, parts in rows:
        total = sum(p[1] for p in parts)
        if abs(total - 100) > 0.11:
            err('figure bar "%s" adds up to %.2f, not 100' % (label, total))
        segs = ''.join('<span class="seg %s%s" style="flex-basis:%.4f%%"><b>%s</b></span>'
                       % (cls, ' n' if pct < 9.5 else ' m' if pct < 13 else '', pct, ('%g<i>%%</i>' % round(pct, 1)) if pct >= 7 else '') for name, pct, cls in parts)
        out.append('<div class="stk"><span class="stk-l">%s</span><span class="stk-b" role="img" aria-label="%s">%s</span></div>' % (
            esc(label), esc(label + ': ' + ', '.join('%s %g%%' % (n, round(p, 1)) for n, p, c in parts)), segs))
    names = []
    for _, parts in rows:
        for n, p, c in parts:
            if (n, c) not in names:
                names.append((n, c))
    key = '<p class="key">%s</p>' % ''.join('<span><i class="%s"></i>%s</span>' % (c, esc(n)) for n, c in names)
    return '<div class="stks">%s</div>%s' % (''.join(out), key)


def dilute(owners, new, pct):
    """Everyone shrinks to make room for a new holder with pct of the company after the round."""
    k = 1 - pct / 100
    return [(n, p * k, c) for n, p, c in owners] + [(new[0], pct, new[1])]


def fig_dilution():
    a = [('Founder A', 60, 'c1'), ('Founder B', 40, 'c2')]
    b = [(n, p * .9, c) for n, p, c in a] + [('Option pool', 10, 'c4')]
    c = dilute(b, ('Angels', 'c3'), 10)
    d = dilute(c, ('Seed investors', 'c5'), 20)
    return fig('Two founders, one option pool, two rounds',
               stack([('Day one', a), ('After a 10% option pool', b), ('After angels buy 10%', c), ('After a seed round for 20%', d)]),
               'Founder A goes from 60%% to %g%% without selling a single share.' % round(d[0][1], 1))


def both(draw):
    """The same chart twice: for wide screens and for phones. The styles show one of them."""
    return draw(640, 'wd') + draw(330, 'nw')


def line_chart(series, **k):
    key = '' if len(series) < 2 else '<p class="key">%s</p>' % ''.join('<span><i class="%s"></i>%s</span>' % (c, esc(nm)) for nm, _, c in series)
    return both(lambda w, cls: lines(series, w, cls, **k)) + key


def lines(series, w, name, h=250, xlab='', zero=True, marks=()):
    """series: [(name, [y...], colour class)] with x = 0, 1, 2 ... Values in lakh."""
    pl, pr, pt, pb = 54, 14, 16, 34
    ys = [y for _, v, _ in series for y in v]
    lo, hi = min(ys + [0]) if zero else min(ys), max(ys)
    step = next(s for s in (1, 2, 5, 10, 20, 25, 50, 100, 200, 500) if (hi - lo) / s <= 5)
    lo, hi = math.floor(lo / step) * step, math.ceil(hi / step) * step
    n = max(len(v) for _, v, _ in series) - 1

    def X(i):
        return pl + (w - pl - pr) * i / n

    def Y(v):
        return pt + (h - pt - pb) * (1 - (v - lo) / (hi - lo))
    g = []
    v = lo
    while v <= hi + 1e-9:
        g.append('<line class="%s" x1="%d" x2="%d" y1="%.1f" y2="%.1f"/><text class="ax" x="%d" y="%.1f" text-anchor="end">%s</text>'
                 % ('ax0' if abs(v) < 1e-9 else 'gr', pl, w - pr, Y(v), Y(v), pl - 8, Y(v) + 4, ('−' if v < 0 else '') + '₹%gL' % abs(v)))
        v += step
    every = max(1, round(n / 6))
    for i in range(0, n + 1, every):
        g.append('<text class="ax" x="%.1f" y="%d" text-anchor="middle">%d</text>' % (X(i), h - 14, i))
    g.append('<text class="ax" x="%d" y="%d" text-anchor="end">%s</text>' % (w - pr, h - 1, esc(xlab)))
    for _, vals, cls in series:
        g.append('<path class="ln %s" d="%s"/>' % (cls, 'M' + 'L'.join('%.1f %.1f' % (X(i), Y(y)) for i, y in enumerate(vals))))
    for i, y, text, anchor, dy in marks:
        g.append('<circle class="dot" cx="%.1f" cy="%.1f" r="4.5"/><text class="mk" x="%.1f" y="%.1f" text-anchor="%s">%s</text>'
                 % (X(i), Y(y), X(i), Y(y) + dy, anchor, esc(text)))
    return '<svg class="chart %s" viewBox="0 0 %d %d" role="img" aria-label="%s">%s</svg>' % (
        name, w, h, esc('; '.join('%s: from ₹%g lakh to ₹%g lakh over %d %s' % (nm, v[0], round(v[-1], 1), len(v) - 1, xlab or 'steps') for nm, v, _ in series)), ''.join(g))


def fig_runway():
    # 30 lakh in the bank, 4 lakh going out, 1 lakh coming in, growing 10% a month
    flat, grow, cash1, cash2, inc = [30], [30], 30.0, 30.0, 1.0
    for m in range(1, 13):
        cash1 -= 3
        cash2 -= 4 - inc
        inc *= 1.10
        flat.append(max(cash1, -6))
        grow.append(cash2)
    return fig('₹30 lakh in the bank, ₹4 lakh going out each month, ₹1 lakh coming in',
               line_chart([('Income stays at ₹1 lakh', flat[:12], 'l1'), ('Income grows 10% a month', grow, 'l2')], xlab='months',
                          marks=[(10, 0, 'Money runs out', 'end', 22)]),
               'With flat income the money lasts exactly 10 months. With 10%% monthly growth, ₹%s lakh is still there after a year.' % ('%.1f' % grow[12]))


def fig_round():
    steps = [('Agree', 'Term sheet signed. Price, amount and rights are settled.'),
             ('Check', 'The investor looks through your papers. You fix what is missing.'),
             ('Approve', 'Board and shareholders approve. Offer letters (PAS-4) go out.'),
             ('Receive', 'Money arrives in a separate bank account. You do not touch it yet.'),
             ('Allot', 'Within 60 days the board allots the shares.'),
             ('File', 'Return of allotment (PAS-3) within 15 days. Now you may spend the money.')]
    return fig('How a small angel round closes', '<ol class="flow">%s</ol>' % ''.join(
        '<li><b>%s</b><span>%s</span></li>' % (a, inline(b)) for a, b in steps))


def fig_vesting():
    return fig('Four-year vesting with a one-year cliff', both(vesting_chart),
               'Someone who leaves after 18 months keeps 37.5%: the first 25%, plus six months of the rest.')


def vesting_chart(w, name):
    vals = [0] * 12 + [25 + 75 * i / 36 for i in range(0, 37)]
    h, pl, pr, pt, pb = 230, 48, 14, 14, 34

    def X(i):
        return pl + (w - pl - pr) * i / 48

    def Y(v):
        return pt + (h - pt - pb) * (1 - v / 100)
    g = []
    for v in (0, 25, 50, 75, 100):
        g.append('<line class="%s" x1="%d" x2="%d" y1="%.1f" y2="%.1f"/><text class="ax" x="%d" y="%.1f" text-anchor="end">%d%%</text>'
                 % ('ax0' if v == 0 else 'gr', pl, w - pr, Y(v), Y(v), pl - 8, Y(v) + 4, v))
    for i in range(0, 49, 12):
        g.append('<text class="ax" x="%.1f" y="%d" text-anchor="%s">%s</text>' % (
            X(i), h - 12, 'start' if i == 0 else 'end' if i == 48 else 'middle', 'Start' if i == 0 else 'Year %d' % (i // 12)))
    d = 'M%.1f %.1fL%.1f %.1fL%.1f %.1f' % (X(0), Y(0), X(12), Y(0), X(12), Y(25)) + ''.join(
        'L%.1f %.1f' % (X(12 + i), Y(vals[12 + i])) for i in range(1, 37))
    g.append('<path class="ln l1" d="%s"/>' % d)
    g.append('<circle class="dot" cx="%.1f" cy="%.1f" r="4.5"/><text class="mk" x="%.1f" y="%.1f">One-year cliff: 25%% at once</text>' % (X(12), Y(25), X(12) + 10, Y(25) + 18))
    return ('<svg class="chart %s" viewBox="0 0 %d %d" role="img" aria-label="Nothing is earned for the first twelve months, then 25 per cent '
            'at once, then an equal part every month until 100 per cent after four years">%s</svg>' % (name, w, h, ''.join(g)))


def fig_funnel():
    rows = [('People you wrote to', 100, '100'), ('Replied', 30, '30'), ('Had a call', 18, '18'), ('Tried it', 9, '9'), ('Paid', 3, '3')]
    return fig('A first month of selling, as an example', '<div class="bars">%s</div>' % ''.join(
        '<div class="bar"><span>%s</span><i style="width:%d%%"></i><b>%s</b></div>' % (a, max(n, 2), t) for a, n, t in rows),
        'Read it backwards: at these rates, ten paying customers need about 330 messages.')


def fig_unit():
    price, serve = 1000, 300
    contrib = price - serve
    rows = [('Customer pays', price, 'c1', inr(price)), ('Cost to serve them', serve, 'c5', '−' + inr(serve)), ('What is left', contrib, 'c3', inr(contrib))]
    return fig('One customer, one month', '<div class="bars">%s</div>' % ''.join(
        '<div class="bar"><span>%s</span><i class="%s" style="width:%d%%"></i><b>%s</b></div>' % (a, c, n / 10, t) for a, n, c, t in rows),
        'If it cost ₹4,200 to win this customer, the money is back after six months: ₹4,200 ÷ ₹700.')


FIGS = {'dilution': fig_dilution, 'runway': fig_runway, 'round': fig_round, 'vesting': fig_vesting, 'funnel': fig_funnel, 'unit': fig_unit}

# ── icons (drawn for this site, 24 by 24, one stroke width) ──────────────────
_I = {
    'bulb': '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
    'wrench': '<path d="M14.5 6.5a4 4 0 0 1 5-1.3l-2.7 2.7 1.6 1.6 2.6-2.6a4 4 0 0 1-5.2 5.1L9 18.8a2 2 0 1 1-2.8-2.8l6.8-6.8a4 4 0 0 1 1.5-2.7z"/>',
    'chat': '<path d="M4 5h16v11H9l-4 3.5V16H4z"/><path d="M8 9h8M8 12h5"/>',
    'doc': '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    'rupee': '<path d="M7 4h10M7 8.5h10M8 4c5.5 0 5.5 9 0 9H7l7 7"/>',
    'gauge': '<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/><path d="M4 20h16"/>',
    'pen': '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>',
    'eye': '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    'video': '<rect x="3" y="6" width="12" height="12" rx="2"/><path d="M15 10.5l6-3v9l-6-3z"/>',
    'check': '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    'cal': '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
    'clock': '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    'chip': '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 4v3M14 4v3M10 17v3M14 17v3M4 10h3M4 14h3M17 10h3M17 14h3"/>',
    'pie': '<path d="M12 3.5V12h8.5A8.5 8.5 0 1 1 12 3.5z"/><path d="M15 3.9A8.5 8.5 0 0 1 20.1 9H15z"/>',
    'scale': '<path d="M12 4v16M7 20h10M5 7h14M5 7l-2.5 6h5zM19 7l-2.5 6h5z"/>',
    'path': '<circle cx="6" cy="6" r="2.2"/><circle cx="18" cy="18" r="2.2"/><path d="M8.2 6H15a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h6.8"/>',
    'book': '<path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13"/>',
    'list': '<path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 1.5-2M4 12l1 1 1.5-2M4 18l1 1 1.5-2"/>',
    'mail': '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>',
    'search': '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    'menu': '<path d="M4 7h16M4 12h16M4 17h16"/>',
    'close': '<path d="M6 6l12 12M18 6 6 18"/>',
    'moon': '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    'arrow': '<path d="M5 12h14M13 6l6 6-6 6"/>',
    'alert': '<path d="M12 4L2.8 19.5h18.4zM12 10v4.5"/><path d="M12 17v.1"/>',
    'pin': '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
    'flag': '<path d="M5.5 21V4h12l-2.5 4.3L17.5 13h-12"/>',
    'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/>',
    'cheque': '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h6.5M6 14h3.5M13.5 14.5l1.6-1.8 1 1.8 1.7-1.8"/>',
    'stairs': '<path d="M3.5 19.5H8v-4.7h4.500V10H17V5.500h3.500"/>',
    'person': '<circle cx="12" cy="8" r="3.8"/><path d="M4.500 20c.7-4 3.700-6 7.500-6s6.800 2 7.500 6"/>',
    'tag': '<path d="M4 12.500V4h8.500l7.500 7.500-8.500 8.500z"/><path d="M8.300 8.300v.1"/>',
}


def icon(name, cls='i'):
    if name not in _I:
        err('unknown icon: ' + name)
        return ''
    return ('<svg class="%s" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" '
            'stroke-linejoin="round" aria-hidden="true">%s</svg>' % (cls, _I[name]))


def emblem(topic, cls='', href=''):
    """The ornament of a library topic with its sign in the middle"""
    a = '<%s class="em em-%s%s" aria-hidden="true"%s>' % ('a' if href else 'span', topic, cls and ' ' + cls, ' tabindex="-1" href="%s"' % href if href else '')
    return a + icon(TOPIC[topic][3]) + ('</a>' if href else '</span>')


# ── small scenes with real words: a piece of the form, a letter, a calendar, the files. The words are those of the site itself and of the
#    example company in the templates (Kirana AI, which is invented). Every size is in em, so a scene grows and shrinks as one piece ──
def _at(x, y, w, turn=0):
    return 'style="left:%gem;top:%gem;width:%gem%s"' % (x, y, w, ';transform:rotate(%gdeg)' % turn if turn else '')


def _paper(place, body, cls=''):
    return '<span class="vp%s" %s>%s</span>' % (cls and ' ' + cls, place, body)


FACE = '<img src="/assets/sagar-s.webp" width="32" height="32" alt="">'


def _slide(place, title, line, foot, cls=''):
    return _paper(place, '<b>%s</b><span>%s</span><small>%s</small>' % (title, line, foot), 'vd' + cls)


def _letter(place):
    rows = (('Shops active', '58', '49'), ('Paying', '21', '18'), ('Income', '₹10,500', '₹9,000'), ('In the bank', '₹22 lakh', '₹23.8 lakh'))
    return _paper(place, '<b class="vt">Kirana AI, February 2027</b><span class="vg three">%s</span><b class="vl">Went well</b><span>First four shops in Ajmer, all through one wholesaler</span><b class="vl">One request</b><span>Who knows someone at a wholesaler in Kota or Udaipur?</span>'
                  % ''.join('<span>%s</span><b>%s</b><span>%s</span>' % r for r in (('', 'February', 'January'),) + rows), 'vs')


def _checks(place, n):
    docs = [d for _, group in CHECKLIST for d, _ in group]
    return _paper(place, '<b class="vt">Documents an investor asks for</b>' + ''.join('<span class="vk%s">%s</span>' % ('' if k < 3 else ' no', esc(d.partition(' (')[0])) for k, d in enumerate(docs[:n])), 'vs')


def _plan(place):
    rows = (('Month', '1', '2', '3', '4'), ('Customers', '48', '54', '60', '66'), ('Income', '22,580', '25,677', '28,650', '31,504'), ('Costs together', '2,86,774', '1,87,703', '1,88,595', '1,89,451'),
            ('New money', '0', '31,00,000', '0', '0'), ('In the bank', '35,806', '29,73,780', '28,13,835', '26,55,887'))
    ask = (('In the bank today', '3,00,000'), ('New money', '31,00,000'), ('Customers today', '42'))
    return _paper(place, '<b class="vt">Plan for 18 months</b><span class="vg two">%s</span><span class="vg five">%s</span>' % (
        ''.join('<span>%s</span><b class="y">%s</b>' % r for r in ask), ''.join('<b>%s</b>' % r[0] + ''.join('<span>%s</span>' % c for c in r[1:]) for r in rows)), 'vs')


def runway(cash, out, inc, grow):
    """The balance month by month until it is used up: the same sum as in tools.js"""
    bal, end = [cash], None
    while end is None and len(bal) < 61:
        lost = out - inc
        if bal[-1] < lost:
            end = len(bal) - 1 + bal[-1] / lost
        bal.append(bal[-1] - lost)
        inc *= 1 + grow / 100
    return bal, end


def _result(place):
    bal, end = runway(30e5, 4e5, 1e5, 5)  # the numbers that stand in the calculator when it is opened
    X, Y = (lambda i: 6 + 168 * i / (end + 1)), (lambda v: 8 + 62 * (1 - v / 30e5))
    pts = [(X(i), Y(v)) for i, v in enumerate(bal) if i < end] + [(X(end), Y(0))]
    d = 'M' + 'L'.join('%.1f %.1f' % p for p in pts)
    return _paper(place, '<b>%d months</b><span>of runway</span><svg viewBox="0 0 180 80" fill="none"><path d="M6 8h168M6 39h168" stroke="#fff" stroke-opacity=".14"/><path d="M6 70h168" stroke="#fff" stroke-opacity=".5"/>'
                  '<path d="%sL6 70z" fill="#2dd4bf" fill-opacity=".2"/><path d="%s" stroke="#2dd4bf" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><circle cx="%.1f" cy="70" r="4.500" fill="#0b1636" stroke="#2dd4bf" stroke-width="3"/></svg>' % (int(end), d, d, X(end)), 'vn')


def _word(name):
    for ln in open(os.path.join(HERE, 'glossary.txt'), encoding='utf-8'):
        p = [x.strip() for x in ln.split(' | ')]
        if p[0] == name:
            return '<b class="vt">%s</b><span>%s</span>' % (esc(name), inline(p[1]))
    err('a picture shows a word that is not in the glossary: ' + name)
    return ''


def _torn(side):
    return ('<span class="cq %s"><span class="cq-top"><img src="/assets/mark.webp" width="42" height="36" alt="">MindForge Capital</span><span class="cq-l">Pay<b>Nobody we know</b></span>'
            '<span class="cq-m"><span class="cq-l">Rupees<b>Four hundred and four</b></span><span class="cq-n"><span>₹</span><b>404</b></span></span><span class="cq-e">SPECIMEN 0000 0404 NOT A REAL CHEQUE</span></span>' % side)


ROUTE = ('<svg viewBox="0 0 320 214" fill="none"><path d="M36 184c62 0 34-62 92-62s44-54 96-54c24 0 34-10 40-22" stroke="#fff" stroke-opacity=".16" stroke-width="28" stroke-linecap="round"/><path d="M36 184c62 0 34-62 92-62s44-54 96-54c24 0 34-10 40-22" stroke="#7ff5e1" stroke-width="3.500" stroke-dasharray="1 11" stroke-linecap="round"/>'
         + ''.join('<circle cx="%d" cy="%d" r="21" fill="%s"/>' % (x, y, '#2dd4bf' if k < 2 else '#fff') + ('<path d="M%g %gl6 6 11-12.500" stroke="#063b3a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' % (x - 8.5, y + .5) if k < 2 else '<text x="%d" y="%d" text-anchor="middle">%d</text>' % (x, y + 7, k + 1))
                   for k, (x, y) in enumerate(((42, 183), (128, 122), (214, 69))))
         + '<path d="M270 64V8" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path fill="#2dd4bf" d="M273 9h42l-10 13 10 13h-42z"/></svg>')

SCENES = {
    'form': lambda: _paper(_at(3.1, 1.7, 20.5, -1.5), '<b class="vl">What it is, in one line</b><span class="vf on">Small shops film a shelf and get their stock list.<i></i></span><b class="vl">Where can I try it?</b><span class="vf">kirana-ai.example</span><span class="vk">Saved on this device</span>'),
    'read': lambda: _paper(_at(2, 1.5, 19.6, -1), '<b class="vl">Who uses it, and how?</b><span>58 shops used it last week, and <mark>21 of them pay</mark>. Most film their shelves after closing.</span>')
            + _paper(_at(6.6, 10.1, 18.2, 1.2), FACE + '<span>How did the last three find you?</span>', 'vq'),
    'talk': lambda: _paper(_at(2.9, 1.7, 20.9, -1), '<span class="vday"><b>Thursday</b>14 January</span><span class="vg vtimes"><i>10:00 am</i><i>10:30 am</i><i class="on">11:00 am</i><i>2:00 pm</i><i>3:30 pm</i><i>4:30 pm</i></span><span class="vm">%sGoogle Meet, 30 minutes</span>' % icon('video')),
    'answer': lambda: '<span class="vr"><i>Sent</i><i>Reading</i><i>Call</i><i>Decision</i></span>' + _paper(_at(2.6, 5.4, 21.5, -1), '<span class="vw">%s<b>Sagar Shekhawath</b><span>to you</span></span><b class="vy">Yes to Kirana AI</b><span>I would like to invest in Kirana AI.</span>' % FACE),
    'agenda': lambda: _paper(_at(2.4, 1.6, 21.9, 1.2), '<b class="vt">Thirty minutes</b><span class="vb"><i></i><i></i><i></i><i></i></span>' + ''.join('<span class="ve"><b>%s</b>%s</span>' % x for x in (('2 min', 'What you make, and for whom'), ('10 min', 'You show the product'), ('10 min', 'My questions'), ('The rest', 'Your questions to me')))),
    'calc': lambda: _paper(_at(1.7, 1.5, 14.6), ''.join('<b class="vl">%s</b><span class="vf"><em>₹</em>%s</span>' % x for x in (('In the bank today', '30,00,000'), ('Going out each month', '4,00,000'), ('Coming in each month', '1,00,000')))) + _result(_at(12.6, 4.5, 12.8)),
    'deck': lambda: _slide(_at(5.1, .7, 19.2, 3), 'Film the shelf, get the list, order in one tap', '', '', ' lt') + _slide(_at(2.1, 5.8, 19.4, -2), 'Kirana AI', 'We turn a film of a shelf into a stock list for small shops', 'Asha Rao &nbsp; January 2027'),
    'plan': lambda: _plan(_at(1.6, 1.3, 33)),
    'letter': lambda: _letter(_at(3.4, 1.3, 21.5, 1)),
    'checks': lambda: _checks(_at(3.6, 1.3, 19.5, -1), 9),
    'files': lambda: _letter(_at(.9, 1.6, 16, -5)) + _checks(_at(10.2, 1.2, 15.6, 5), 8) + _slide(_at(4.2, 6.6, 17.6, -1), 'Kirana AI', 'A stock list from a film of a shelf', 'Asha Rao &nbsp; January 2027'),
    'words': lambda: _paper(_at(3.4, .6, 21, 3), '&nbsp;', 'vz') + _paper(_at(2.2, 1.2, 21.6, -1.5), _word('Runway') + _word('Dilution') + _word('Vesting'), 'vo'),
    'ask': lambda: _paper(_at(1.6, 1.8, 16.4, -2), '<b>Is there any fee?</b>', 'vi') + _paper(_at(6.4, 7.5, 18.4, 1), FACE + '<span>None, at any point.</span>', 'vq'),
    'label': lambda: _paper(_at(3, 1.4, 20.6, 1.5), '<b class="vt">In short</b>' + ''.join('<span class="vk">%s</span>' % x for x in ('No advertising', 'No cookies', 'Nobody is followed', 'You can delete everything yourself')), 'vo'),
    'doc': lambda: _paper(_at(3.2, 1.3, 20.4, -1.5), '<b class="vt">An invitation to talk</b><span>It does not oblige you or me to anything. Only a document we have both signed does that.</span><span class="vj"><i>You</i><i>Me</i></span>', 'vo'),
    'lost': lambda: _torn('lf') + _torn('rg'),
    'route': lambda: ROUTE,
}


def pic(name):
    if name not in SCENES:
        err('unknown picture: ' + name)
        return ''
    return '<span class="v v-%s" aria-hidden="true"><span>%s</span></span>' % (name, SCENES[name]())


def note(key, href='', tag='h3'):
    """A topic of the library as a banknote: with its own colour and ornament, and the number of its guides as its value"""
    _, name, line, _ = TOPIC[key]
    n = len(in_topic(key))
    value = ('<svg class="nv" viewBox="0 0 %d 74" aria-hidden="true"><defs><pattern id="h-%s" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(-40)"><path d="M0 1h4" stroke="currentColor" stroke-width="1.500"/></pattern></defs>'
             '<text x="1" y="71" fill="url(#h-%s)" stroke="currentColor" stroke-width="2">%d</text></svg>' % (62 if n < 10 else 124, key, key, n))
    return '<%s class="nt t-%s"%s>%s<span class="val">%s<span class="vh">%d </span>guides</span><%s>%s</%s><p>%s</p></%s>' % (
        'a' if href else 'div', key, ' href="%s"' % href if href else '', emblem(key), value, n, tag, name, tag, line, 'a' if href else 'div')


def toc(heads):
    """The list "On this page". On a small screen it opens and closes (site.js), so that the text comes first"""
    return ('<nav class="toc" aria-label="On this page"><button type="button" class="toc-t" disabled>On this page</button><ol>%s</ol></nav>'
            % ''.join('<li><a href="#%s">%s</a></li>' % x for x in heads))


# ── the page around every page ───────────────────────────────────────────────
NAV = [('/how-it-works/', 'How it works', 'From your form to my answer'), ('/library/', 'Library', '%d free guides for founders'), ('/tools/', 'Tools', 'Calculators and templates'),
       ('/about/', 'About', 'Who I am and how I invest'), ('/dashboard/', 'Sign in', 'See where your application stands')]
FOOT = [('Startups', [('/apply/', 'Apply'), ('/how-it-works/', 'How it works'), ('/interview/', 'Interview guide'), ('/faq/', 'Questions'), ('/dashboard/', 'Sign in')]),
        ('Learn', [('/library/', 'Library'), ('/library/path/', 'Beginner’s path'), ('/glossary/', 'Glossary')]),
        ('Tools', [('/tools/#calculators', 'Calculators'), ('/templates/', 'Templates')]),
        ('MindForge', [('/about/', 'About'), ('/privacy/', 'Privacy'), ('/terms/', 'Terms')])]

ASSETS = {}
FIELD = {'ideas': ('#4a1f00', '#331500'), 'customers': ('#4d0a2a', '#36061d'), 'company': ('#25136a', '#1a0d4c'), 'money': ('#03403a', '#022c28'), 'running': ('#1c3b0b', '#132907')}


def asset(name):
    if name not in ASSETS:
        p = os.path.join(HERE, 'static', 'assets', name)
        if not os.path.exists(p):
            err('missing file: assets/' + name)
            return '/assets/' + name
        ASSETS[name] = hashlib.sha256(open(p, 'rb').read()).hexdigest()[:8]
    return '/assets/%s?v=%s' % (name, ASSETS[name])


CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
       "connect-src 'self' https://script.google.com https://script.googleusercontent.com; "
       "base-uri 'self'; form-action 'self'; object-src 'none'")


def layout(p):
    url = p['url']
    title = p['title'] if p.get('bare_title') else '%s | MindForge Capital' % p['title']
    desc = p.get('desc', '')
    if not desc and not p.get('noindex'):
        err('page without a description: ' + url)
    if len(desc) > 165:
        err('description too long for a search result (%d): %s' % (len(desc), url))
    section = p.get('nav', '')
    me = lambda u: ' data-me' if u == '/dashboard/' else ''  # site.js turns it into "Your page" for somebody who is signed in
    nav = ''.join('<a href="%s"%s%s>%s<small>%s</small></a>' % (u, me(u), ' aria-current="page"' if u == section else '', t, x % len(GUIDES) if '%' in x else x) for u, t, x in NAV)
    foot = ''.join('<div><h2>%s</h2><ul>%s</ul></div>' % (h, ''.join('<li><a href="%s"%s>%s</a></li>' % (u, me(u), t) for u, t in ls)) for h, ls in FOOT)
    crumbs = ''
    if p.get('crumbs'):
        crumbs = '<nav class="crumbs" aria-label="You are here"><a href="/">Home</a>%s</nav>' % ''.join(
            '<span aria-hidden="true">›</span>%s' % (('<a href="%s">%s</a>' % (u, esc(t))) if u else '<span>%s</span>' % esc(t)) for u, t in p['crumbs'])
    ld = ''.join('<script type="application/ld+json">%s</script>' % json.dumps(x, ensure_ascii=False).replace('</', '<\\/') for x in p.get('ld', []))
    scripts = ''.join('<script src="%s" defer></script>' % asset(s) for s in ['site.js', 'visits.js'] + p.get('js', []))
    robots = '<meta name="robots" content="noindex,nofollow">' if p.get('noindex') else '<link rel="canonical" href="%s%s">' % (SITE, url)
    og = '' if p.get('noindex') else (
        '<meta property="og:type" content="%s"><meta property="og:site_name" content="MindForge Capital"><meta property="og:title" content="%s">'
        '<meta property="og:description" content="%s"><meta property="og:url" content="%s%s"><meta property="og:image" content="%s/assets/share.jpg">'
        '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:locale" content="en_IN">'
        '<meta name="twitter:card" content="summary_large_image">' % ('article' if p.get('article') else 'website', esc(smart(p['title'])), esc(smart(desc)), SITE, url, SITE))
    top = FIELD.get(p.get('topic'), ('#0b1f66', '#0a1748'))  # the colour of the strip above the page: the same as --top in site.css
    return '''<!DOCTYPE html>
<html lang="en-IN"%(root)s>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta http-equiv="Content-Security-Policy" content="%(csp)s">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>%(title)s</title>
<meta name="description" content="%(desc)s">
%(robots)s
<meta name="theme-color" content="%(top)s" data-dark="%(topd)s">
%(og)s
<link rel="icon" href="/assets/favicon-32.png" type="image/png" sizes="32x32">
<link rel="icon" href="/assets/favicon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="manifest" href="/manifest.json">
<style>@media (prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}</style>
<script src="%(theme)s"></script>
<link rel="stylesheet" href="%(css)s">
%(ld)s
</head>
<body class="%(body)s" data-page="%(url)s">
<a class="skip" href="#main">Skip to the page</a>
<header class="nav"><div class="nav-in">
%(logo)s
<nav id="menu" aria-label="Main"><button type="button" class="m-only m-find" data-find>%(search)s<span>Search the site</span></button>%(nav)s<button type="button" class="m-only m-theme" data-theme-switch>%(moon)s<span>Light or dark</span></button></nav>
<button type="button" class="ico" data-find aria-label="Search the site">%(search)s</button>
<button type="button" class="ico" id="theme" data-theme-switch aria-label="Switch between light and dark">%(moon)s</button>
<a class="btn btn-s" href="/apply/"%(here)s>Apply</a>
<button type="button" class="ico burger" id="burger" aria-expanded="false" aria-controls="menu" aria-label="Menu">%(menu)s%(close)s</button>
</div></header>
<main id="main">
%(crumbs)s
%(main)s
</main>
<footer class="foot night"><div class="wrap">
<div class="foot-g"><div class="foot-b">%(logo)s<p>Early cheques for founders who have already built something.</p>%(contact)s</div>%(foot)s</div>
<div class="foot-l"><p>MindForge Capital is how Sagar Shekhawath invests personal money in startups. It does not raise money from the public, manage money for others or recommend investments. The library is general information, not legal, tax or investment advice.</p><p>© MindForge Capital</p></div>
</div></footer>
%(scripts)s
</body>
</html>
''' % {'root': ' class="f-%s"' % p['topic'] if p.get('topic') in FIELD else '', 'top': top[0], 'topd': top[1], 'csp': CSP, 'title': esc(smart(title)), 'desc': esc(smart(desc)), 'robots': robots, 'og': og, 'theme': asset('theme.js'), 'css': asset('site.css'), 'ld': ld,
       'body': p.get('body', ''), 'url': url, 'nav': nav, 'moon': icon('moon', 'i i-moon') + icon('sun', 'i i-sun'), 'search': icon('search'), 'here': ' aria-current="page"' if url == '/apply/' else '',
       'logo': '<a class="logo" href="/" aria-label="MindForge Capital, home"><img src="/assets/mark.webp" width="46" height="40" alt=""><span>MindForge <span>Capital</span></span></a>', 'menu': icon('menu'), 'close': icon('close'), 'crumbs': '<div class="wrap">%s</div>' % crumbs if crumbs else '',
       'main': p['main'], 'foot': foot, 'scripts': scripts, 'contact': '<p>%s</p>' % contact() if CONTACT else ''}


# ── reading the sources ──────────────────────────────────────────────────────
def front(path):
    s = open(path, encoding='utf-8').read()
    head, _, body = s.partition('\n---\n')
    meta = {}
    for ln in head.split('\n'):
        if ln.strip():
            k, _, v = ln.partition(':')
            meta[k.strip()] = v.strip()
    return meta, body


def load_guides():
    d = os.path.join(HERE, 'guides')
    for f in sorted(os.listdir(d)):
        if not f.endswith('.md'):
            continue
        meta, body = front(os.path.join(d, f))
        slug = f[:-3]
        for k in ('title', 'summary', 'topic', 'level', 'order'):
            if not meta.get(k):
                err('%s: no %s' % (f, k))
        if meta.get('topic') not in TOPIC:
            err('%s: unknown topic %s' % (f, meta.get('topic')))
            continue
        meta.update(slug=slug, body=body, order=int(meta.get('order', 99)), url='/library/%s/' % slug)
        GUIDES[slug] = meta
    for g in GUIDES.values():
        g['next'] = [x.strip() for x in g.get('next', '').split(',') if x.strip()]
        for n in g['next']:
            if n not in GUIDES:
                err('%s: "next" names a guide that does not exist: %s' % (g['slug'], n))
        g['heads'] = []
        g['html'] = md(g['body'], g['heads'])
        words = len(re.sub(r'<[^>]+>', ' ', g['html']).split())
        g['words'] = words
        g['minutes'] = max(2, round(words / 200))


def in_topic(key):
    return sorted((g for g in GUIDES.values() if g['topic'] == key), key=lambda g: g['order'])


def length(g, more=''):
    """How long a guide takes, and for whom it is written"""
    return '<span class="meta">%s%d min%s%s</span>' % (icon('clock'), g['minutes'], more, ' · for beginners' if g['level'] == 'beginner' else '')


def guide_card(g, h='h3'):
    return ('<a class="gcard t-%s" href="%s"><span class="tag t-%s">%s</span><%s>%s</%s><p>%s</p>%s</a>'
            % (g['topic'], g['url'], g['topic'], TOPIC[g['topic']][1], h, inline(g['title']), h, inline(g['summary']), length(g)))


def guide_row(k, g):
    return '<li><a class="rowl" href="%s"><b class="no" aria-hidden="true">%d</b><div><h3>%s</h3><p>%s</p>%s</div>%s</a></li>' % (g['url'], k, inline(g['title']), inline(g['summary']), length(g), icon('arrow'))


def guide_page(g):
    t = TOPIC[g['topic']]
    sources = ''
    if g.get('sources'):
        items = []
        for s in g['sources'].split(' ; '):
            name, _, u = s.rpartition(' = ')
            items.append('<li><a href="%s" rel="noopener">%s</a></li>' % (esc(u.strip()), inline(name.strip())))
        sources = ('<section class="sources"><h2>Where this comes from</h2><ul>%s</ul><p>Checked on %s. Rules change: confirm the current text, '
                   'and ask a chartered accountant or company secretary before you act on it.</p></section>' % (''.join(items), CHECKED.replace(' ', '\u00a0')))
    sib = in_topic(g['topic'])
    i = sib.index(g)
    nxt = [GUIDES[n] for n in g['next'] if n in GUIDES] or [x for x in (sib[i + 1:i + 3] or sib[:2]) if x is not g]
    side = toc((i2, inline(x)) for lvl, i2, x in g['heads'] if lvl == 2)
    # a guide on the beginner's path says which step it is, and leads on to the next one
    path = [x for _, _, gs in load_path()[1] for x, _ in gs]
    step = path.index(g) + 1 if g in path else 0
    on = '<span>%s<span>Step %d of the <a href="/library/path/">beginner’s path</a></span></span>' % (icon('path'), step) if step else ''
    if step and step < len(path):
        sources += '<div class="step"><div><p>Beginner’s path, step %d of %d. Next comes</p><b>%s</b></div><a class="btn" href="%s" data-done="%s">Done, go to step %d%s</a></div>' % (
            step, len(path), inline(path[step]['title']), path[step]['url'], g['slug'], step + 1, icon('arrow'))
    elif step:
        sources += '<div class="step"><div><p>Beginner’s path, step %d of %d</p><b>That was the last one. Well done</b></div><a class="btn" href="/library/path/" data-done="%s">See the whole path</a></div>' % (step, len(path), g['slug'])
    main = '''<article class="wrap guide t-%s" data-guide="%s"><header class="guide-h has-art"><div><p class="in">%s<a href="/library/#%s">%s</a></p><h1>%s</h1><p class="lead">%s</p><p class="meta"><span>%s%d min read</span>%s%s</p></div>%s</header>
<div class="guide-g">%s<div class="prose">%s%s</div></div></article>
<section class="wrap next"><h2 class="small">%s</h2><div class="g%d">%s</div></section>''' % (
        t[0], g['slug'], emblem(t[0]), t[0], t[1], inline(g['title']), inline(g['summary']), icon('clock'), g['minutes'], '<span>%sGood for beginners</span>' % icon('check') if g['level'] == 'beginner' and not step else '', on, emblem(t[0], 'big'),
        side, g['html'], sources, 'Also worth reading' if step and step < len(path) else 'Read next', max(2, len(nxt[:3])), ''.join(guide_card(n) for n in nxt[:3]))
    ld = [{'@context': 'https://schema.org', '@type': 'Article', 'headline': smart(g['title']), 'description': smart(g['summary']), 'inLanguage': 'en-IN',
           'datePublished': CHECKED_ISO, 'dateModified': CHECKED_ISO, 'author': {'@type': 'Person', 'name': 'Sagar Shekhawath', 'url': SITE + '/about/'},
           'publisher': {'@type': 'Organization', 'name': 'MindForge Capital', 'logo': SITE + '/assets/favicon-192.png'}, 'mainEntityOfPage': SITE + g['url']}]
    return {'url': g['url'], 'title': g['title'], 'desc': g.get('desc') or g['summary'], 'nav': '/library/', 'article': True, 'topic': t[0], 'ld': ld, 'main': main,
            'crumbs': [('/library/', 'Library'), ('/library/#' + t[0], t[1]), ('', g['title'])]}


def library_page():
    _, _, total, mins = load_path()
    secs = []
    for key, name, line, ic in TOPICS:
        gs = in_topic(key)
        secs.append('<section class="topic t-%s" id="%s"><div class="topic-h">%s</div><ol class="rows">%s</ol></section>'
                    % (key, key, note(key, tag='h2'), ''.join(guide_row(k + 1, g) for k, g in enumerate(gs))))
    chips = ''.join('<a class="chip t-%s" href="#%s">%s <span>%d</span></a>' % (k, k, n, len(in_topic(k))) for k, n, _, _ in TOPICS)
    six = '<div class="six">%s</div>' % ''.join(emblem(t[0], 't-' + t[0], '#' + t[0]) for t in TOPICS)
    n = len(GUIDES)
    main = '''<section class="wrap page-h has-art"><div><h1>Learn how startups actually work</h1>
<p class="lead">%d short guides for India, from the first idea to closing a round. Free, no <span class="keep">sign-up.</span></p>
<div class="search"><label class="vh" for="q">Search the library</label>%s<input id="q" type="search" placeholder="Runway, GST, hiring" autocomplete="off" aria-controls="found"></div>
<div class="chips" id="topics">%s</div></div>%s</section>
<div class="wrap" id="results" hidden><h2 class="vh">What the search found</h2><p class="search-n" id="found-n" role="status"></p><div class="g3" id="found" hidden></div></div>
<section class="wrap" id="begin"><a class="wide" href="/library/path/"><span class="tile">%s</span><span><b>Never started anything before?</b><span>Follow the beginner’s path: %d guides in order, about %d minutes in all.</span></span>%s</a></section>
<div class="wrap" id="all">%s</div>
<section class="wrap sec"><div class="g3"><a class="wide" href="/glossary/"><span class="tile">%s</span><span><b>Glossary</b><span>Every startup word in one plain sentence.</span></span></a><a class="wide" href="/tools/"><span class="tile">%s</span><span><b>Calculators</b><span>Runway, dilution and unit economics.</span></span></a><a class="wide" href="/templates/"><span class="tile">%s</span><span><b>Templates</b><span>Pitch deck, investor update, checklist.</span></span></a></div></section>''' % (
        n, icon('search'), chips, six, icon('path'), total, mins, icon('arrow'), ''.join(secs), icon('book'), icon('pie'), icon('list'))
    return {'url': '/library/', 'title': 'Startup library for India', 'nav': '/library/', 'js': ['library.js'], 'main': main,
            'desc': '%d plain guides on starting a company in India: ideas, building, first customers, company law, raising money and running it.' % n,
            'crumbs': [('', 'Library')]}


def load_path():
    meta, body = front(os.path.join(HERE, 'path.txt'))
    stages = []
    for ln in body.strip().split('\n'):
        ln = ln.strip()
        if ln.startswith('# '):
            name, _, line = ln[2:].partition(' | ')
            stages.append((name, line, []))
        elif ln:
            slug, _, why = ln.partition(' | ')
            if slug in GUIDES:
                stages[-1][2].append((GUIDES[slug], why))
            else:
                err('path names a guide that does not exist: ' + slug)
    total = sum(len(s[2]) for s in stages)
    mins = int(round(sum(g['minutes'] for s in stages for g, _ in s[2]) / 5.0) * 5)
    return meta, stages, total, mins


def end(title, line, button='Apply for a cheque', href='/apply/'):
    """The last word on a page: a full blue field with one button"""
    return '<section class="full blue end"><div class="wrap"><h2>%s</h2><p>%s</p><div class="acts"><a class="btn" href="%s">%s%s</a></div></div></section>' % (title, line, href, button, icon('arrow'))


def path_page():
    meta, stages, total, mins = load_path()
    k, out = 0, []
    for name, line, gs in stages:
        items = []
        for g, why in gs:
            k += 1
            items.append('<li class="pstep" data-step="%s"><button type="button" class="tick" aria-pressed="false" aria-label="Mark as read: %s">%s<span>%d</span></button>'
                         '<div><h3><a href="%s">%s</a></h3><p>%s</p><span class="meta">%d min</span></div></li>' % (
                             g['slug'], esc(smart(g['title'])), icon('check'), k, g['url'], inline(g['title']), inline(why), g['minutes']))
        out.append('<section class="stage"><div class="stage-h"><h2>%s</h2><p>%s</p></div><ol>%s</ol></section>' % (inline(name), inline(line), ''.join(items)))
    main = '''<section class="wrap page-h has-art"><div><h1>From “I have an idea” to first customers</h1><p class="lead">%s</p>
<div class="prog" id="path-prog" data-total="%d"><div><i></i></div><p role="status"><b>0 of %d</b> read</p></div></div>{{art:route}}</section>
<div class="wrap path">%s</div>
%s''' % (
        inline(meta['lead'].replace('{n}', str(total)).replace('{m}', str(mins))), total, total, ''.join(out), end('Built something people use?', 'That is when I would like to hear from you.', 'See how to apply'))
    return {'url': '/library/path/', 'title': 'A beginner’s path into startups', 'nav': '/library/', 'js': ['library.js'], 'main': fill(main),
            'desc': 'New to startups? %d short guides in the right order, from finding an idea to your first paying customers in India.' % total,
            'crumbs': [('/library/', 'Library'), ('', 'Beginner’s path')]}


def glossary_page():
    terms = []
    for ln in open(os.path.join(HERE, 'glossary.txt'), encoding='utf-8'):
        ln = ln.strip()
        if not ln or ln.startswith('#'):
            continue
        parts = [x.strip() for x in ln.split(' | ')]
        if len(parts) < 2:
            err('glossary line without a definition: ' + ln[:60])
            continue
        g = parts[2] if len(parts) > 2 else ''
        if g and g not in GUIDES:
            err('glossary names a guide that does not exist: ' + g)
            g = ''
        terms.append((parts[0], parts[1], g))
    terms.sort(key=lambda t: t[0].lower())
    seen = {}
    for t in terms:
        if t[0].lower() in seen:
            err('glossary has this twice: ' + t[0])
        seen[t[0].lower()] = 1
    letters = []
    for t in terms:
        c = t[0][0].upper()
        if c not in letters:
            letters.append(c)
    out = []
    for c in letters:
        out.append('<section id="letter-%s"><h2>%s</h2><dl>%s</dl></section>' % (c, c, ''.join(
            '<div class="term" id="%s"><dt>%s</dt><dd>%s%s</dd></div>' % (
                slugify(re.sub(r'\s*\(.*?\)', '', n)), inline(n), inline(d), ' <a href="/library/%s/">Read the guide<span class="vh"> “%s”</span></a>' % (g, esc(GUIDES[g]['title'])) if g else '')
            for n, d, g in terms if n[0].upper() == c)))
    main = '''<section class="wrap page-h has-art"><div><h1>Startup words in plain English</h1><p class="lead">%d terms you will meet in India, one sentence each.</p>
<div class="search"><label class="vh" for="gq">Find a word</label>%s<input id="gq" type="search" placeholder="Find a word" autocomplete="off"></div><p class="search-n" id="gn" role="status"></p>
</div>{{art:words}}</section><div class="wrap gloss" id="gloss"><nav class="chips az" aria-label="Letters">%s</nav>%s</div>''' % (
        len(terms), icon('search'), ''.join('<a class="chip" href="#letter-%s">%s</a>' % (c, c) for c in letters), ''.join(out))
    return {'url': '/glossary/', 'title': 'Startup glossary', 'nav': '/library/', 'js': ['library.js'], 'main': fill(main),
            'desc': '%d startup words in plain English for founders in India: cap table, CCPS, vesting, runway, term sheet and more.' % len(terms),
            'crumbs': [('/library/', 'Library'), ('', 'Glossary')]}, terms


def checklist():
    """The documents an investor asks for, to tick off"""
    out, total = [], 0
    for folder, docs in CHECKLIST:
        total += len(docs)
        out.append('<section class="card"><h3>%s</h3><ul class="checks">%s</ul></section>' % (esc(re.sub(r'^\d+ ', '', folder)), ''.join(
            '<li><label><input type="checkbox" data-k="%s"><span>%s<small>%s</small></span></label></li>' % (slugify(a), esc(a), esc(b)) for a, b in docs)))
    return total, ''.join(out)


def texts():
    """Every text to copy in the guides"""
    out = []
    for g in GUIDES.values():
        for t in re.findall(r'^``` (.+)$', g['body'], flags=re.M):
            out.append('<li><a href="/library/%s/#text-%s"><b>%s</b><span>%s</span>%s</a></li>' % (g['slug'], slugify(t), inline(t), inline(g['title']), icon('arrow')))
    return '<ul class="textlist">%s</ul>' % ''.join(out)


def size(name):
    f = os.path.join(HERE, 'static', 'downloads', name)
    if not os.path.isfile(f):
        err('a page offers a file that is missing: ' + name)
        return ''
    return '%d KB' % max(1, round(os.path.getsize(f) / 1024))


def fill(s):
    """Small helpers inside site/pages/*.html"""
    s = re.sub(r'\{\{if contact\}\}(.*?)(?:\{\{else\}\}(.*?))?\{\{/if\}\}', lambda m: m.group(1) if CONTACT else m.group(2) or '', s, flags=re.S)
    if '{{checklist}}' in s:
        n, h = checklist()
        s = s.replace('{{checklist}}', h).replace('{{checklist-n}}', str(n))
    if '{{texts}}' in s:
        s = s.replace('{{texts}}', texts())
    s = re.sub(r'\{\{size:([\w.-]+)\}\}', lambda m: size(m.group(1)), s)
    s = re.sub(r'\{\{icon:(\w+)\}\}', lambda m: icon(m.group(1)), s)
    s = re.sub(r'\{\{pic:(\w+)\}\}', lambda m: pic(m.group(1)), s)
    s = re.sub(r'\{\{art:(\w+)\}\}', lambda m: '<div class="art">%s</div>' % pic(m.group(1)), s)
    s = re.sub(r'\{\{end:([^|}]+)\|([^|}]+)\|?([^}]*)\}\}', lambda m: end(m.group(1), m.group(2), *([m.group(3)] if m.group(3) else [])), s)
    s = re.sub(r'\{\{fig:([\w-]+)\}\}', lambda m: FIGS[m.group(1)](), s)
    s = re.sub(r'\{\{cards:([\w,-]+)\}\}', lambda m: ''.join(guide_card(GUIDES[x]) if x in GUIDES else (err('page names a missing guide: ' + x) or '') for x in m.group(1).split(',')), s)
    s = s.replace('{{topics}}', ''.join(note(t[0], '/library/#' + t[0]) for t in TOPICS)) if '{{topics}}' in s else s
    s = s.replace('{{count}}', str(len(GUIDES))).replace('{{checked}}', CHECKED.replace(' ', '\u00a0')).replace('{{version}}', VERSION)
    s = re.sub(r'\{\{md\}\}(.*?)\{\{/md\}\}', lambda m: md(m.group(1)), s, flags=re.S)
    s = s.replace('{{contact}}', contact())
    s = re.sub(r'<details><summary>(.*?)</summary>', lambda m: '<details id="%s"><summary>%s</summary>' % (slugify(m.group(1)), m.group(1)), s)  # every question has an address
    if '{{toc}}' in s:
        s = s.replace('{{toc}}', toc(re.findall(r'<h2[^>]*? id="([^"]+)"[^>]*>(.*?)</h2>', s)))
    left = re.search(r'\{\{.*?\}\}', s)
    if left:
        err('unknown placeholder ' + left.group(0))
    return s


def strip(x):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', x))).strip()


def places(pages):
    """What the search window finds besides the library: pages, calculators, files and questions. "p" keeps them out of the search on the library page"""
    out = []
    add = lambda u, t, s, c, k='': out.append({'u': u, 't': smart(strip(t)), 's': smart(strip(s)), 'c': c, 'm': 0, 'k': k, 'p': 1})
    more = {'/apply/': 'form application pitch money funding invest', '/how-it-works/': 'steps process decision', '/about/': 'sagar shekhawath contact who investor', '/interview/': 'call meet prepare', '/faq/': 'help questions',
            '/tools/': 'calculator', '/templates/': 'download files', '/privacy/': 'data delete cookies', '/terms/': 'conditions legal', '/library/path/': 'start begin learn course steps', '/glossary/': 'words dictionary terms meaning', '/library/': 'guides learn'}
    for p in pages:
        if p['url'] in more:
            add(p['url'], p['title'], p['desc'], 'Page', more[p['url']])
        if p['url'] == '/tools/':
            for i, t, s in re.findall(r'<section class="card calc" id="(\w+)"><div class="calc-h"><h2>(.*?)</h2><p>(.*?) Explained', p['main'], flags=re.S):
                add('/tools/#' + i, t, s, 'Calculator', i + ' calculator ' + {'runway': 'cash burn months', 'dilution': 'shares ownership round pool', 'unit': 'economics ltv cac churn margin'}[i])
        elif p['url'] == '/templates/':
            for i, t, s in re.findall(r'<article class="card dl" id="([\w-]+)">.*?<h3>(.*?)</h3><p>(.*?)</p>', p['main'], flags=re.S):
                add('/templates/#' + i, t, s, 'Template', 'template download')
        elif p['url'] == '/faq/':
            for i, q, a in re.findall(r'<details id="([^"]+)"><summary>(.*?)</summary>\s*<div>(.*?)</div>', p['main'], flags=re.S):
                add('/faq/#' + i, q, a, 'Question')
    return out


def faq_ld(body):
    qs = re.findall(r'<summary>(.*?)</summary>\s*<div>(.*?)</div>', body, flags=re.S)
    return {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [
        {'@type': 'Question', 'name': smart(strip(q)), 'acceptedAnswer': {'@type': 'Answer', 'text': smart(strip(a))}} for q, a in qs]}


def load_pages():
    out, d = [], os.path.join(HERE, 'pages')
    for f in sorted(os.listdir(d)):
        if not f.endswith('.html'):
            continue
        meta, body = front(os.path.join(d, f))
        body = smart_html(fill(body))
        p = {'url': meta['url'], 'title': meta['title'], 'desc': meta.get('desc', ''), 'nav': meta.get('nav', ''), 'main': body, 'body': meta.get('body', '')}
        if meta.get('js'):
            p['js'] = [x.strip() for x in meta['js'].split(',')]
        if meta.get('noindex'):
            p['noindex'] = True
        if meta.get('bare_title'):
            p['bare_title'] = True
        if meta.get('crumbs'):
            p['crumbs'] = [tuple(x.strip() for x in c.partition('=')[::2])[::-1] if '=' in c else ('', c.strip()) for c in meta['crumbs'].split('>')]
        if meta.get('faq'):
            p['ld'] = [faq_ld(body)]
        if meta['url'] == '/':
            p['ld'] = p.get('ld', []) + [{'@context': 'https://schema.org', '@type': 'Organization', 'name': 'MindForge Capital', 'url': SITE + '/', 'logo': SITE + '/assets/favicon-192.png',
                                          'founder': {'@type': 'Person', 'name': 'Sagar Shekhawath'}, 'description': smart(meta['desc'])}]
        out.append(p)
    return out


def write(root, rel, text):
    p = os.path.join(root, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'w', encoding='utf-8') as f:
        f.write(text)


def build(out):
    load_guides()
    pages = load_pages()
    glossary, terms = glossary_page()
    pages += [library_page(), path_page(), glossary] + [guide_page(g) for g in GUIDES.values()]
    shutil.copytree(os.path.join(HERE, 'static'), out, dirs_exist_ok=True, ignore=shutil.ignore_patterns('.DS_Store'))
    urls = set()
    for p in pages:
        if p['url'] in urls:
            err('two pages share the address ' + p['url'])
        urls.add(p['url'])
        rel = p['url'].strip('/')
        write(out, rel if rel.endswith('.html') else (rel + '/index.html').lstrip('/'), layout(p))
    idx = [{'u': g['url'], 't': smart(g['title']), 's': smart(g['summary']), 'c': TOPIC[g['topic']][1], 'm': g['minutes'],
            'k': ' '.join([x for _, _, x in g['heads']] + [g.get('keywords', '')]).lower()} for g in sorted(GUIDES.values(), key=lambda g: ([t[0] for t in TOPICS].index(g['topic']), g['order']))]
    idx += [{'u': '/glossary/#' + slugify(re.sub(r'\s*\(.*?\)', '', n)), 't': smart(n), 's': smart(d), 'c': 'Glossary', 'm': 0, 'k': ''} for n, d, _ in terms]
    idx += places(pages)
    write(out, 'assets/library.json', json.dumps(idx, ensure_ascii=False, separators=(',', ':')))
    live = [p['url'] for p in pages if not p.get('noindex')]
    write(out, 'sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s</urlset>\n' % ''.join(
        '<url><loc>%s%s</loc></url>\n' % (SITE, u) for u in sorted(live)))
    return pages, urls


def check(out, urls):
    """Every link on every page must lead somewhere, and every #anchor must exist."""
    ids, links = {}, []
    for dp, _, fs in os.walk(out):
        for f in fs:
            if f.endswith('.html'):
                p = os.path.join(dp, f)
                s = open(p, encoding='utf-8').read()
                rel = '/' + os.path.relpath(p, out)
                url = rel[:-len('index.html')] if rel.endswith('/index.html') else rel
                found = re.findall(r'\sid="([^"]+)"', s)
                for x in set(found):
                    if found.count(x) > 1:
                        err('%s: id "%s" used twice' % (url, x))
                ids[url] = set(found)
                links += [(url, h) for h in re.findall(r'(?:href|src)="([^"]+)"', s)]
    for page, h in links:
        if re.match(r'(https?:|mailto:|data:|tel:)', h):
            continue
        path, _, frag = h.partition('#')
        path = path.partition('?')[0] or page
        if not path.startswith('/'):
            err('%s: link is not from the root: %s' % (page, h))
            continue
        target = path if path.endswith('.html') or path.endswith('/') else None
        if target:
            if target not in ids:
                err('%s: broken link %s' % (page, h))
            elif frag and frag not in ids[target]:
                err('%s: no such place on the page: %s' % (page, h))
        elif not os.path.exists(os.path.join(out, path.lstrip('/'))):
            err('%s: missing file %s' % (page, h))


def published_contact():
    """The address on the finished pages, so that a check compares like with like."""
    try:
        m = re.search(r'href="mailto:([^"]+)"', open(os.path.join(DOCS, 'index.html'), encoding='utf-8').read())
    except OSError:
        return None
    return html.unescape(m.group(1)) if m else None


def files(top):
    return {os.path.relpath(os.path.join(d, f), top) for d, _, x in os.walk(top) for f in x if f != '.DS_Store'}


def put(out):
    """Bring docs/ in line with the new build. A file that is no longer part of it goes only if git can bring it back:
    any other file is somebody's own."""
    held = subprocess.run(['git', 'ls-files', '-z', 'docs'], cwd=ROOT, capture_output=True, text=True).stdout.split('\0')
    new = files(out)
    for f in files(DOCS) - new:
        if 'docs/' + f in held:
            os.remove(os.path.join(DOCS, f))
    for d, _, _ in os.walk(DOCS, topdown=False):
        if d != DOCS and set(os.listdir(d)) <= {'.DS_Store'}:
            shutil.rmtree(d)
    for f in new:
        a, b = os.path.join(out, f), os.path.join(DOCS, f)
        if not os.path.exists(b) or not filecmp.cmp(a, b, shallow=False):
            os.makedirs(os.path.dirname(b), exist_ok=True)
            shutil.copy(a, b)


def same(out):
    """docs/ must be exactly what site/ produces: nothing old, nothing added, nothing changed by hand.
    Files that git ignores may lie there, because they are private and never published."""
    a, b = files(out), files(DOCS)
    for f in sorted(b - a):
        if subprocess.run(['git', 'check-ignore', '-q', 'docs/' + f], cwd=ROOT).returncode:
            err('docs/%s does not come from site/' % f)
    for f in sorted(a - b):
        err('docs/%s is missing: run python3 site/build.py' % f)
    for f in sorted(a & b):
        if not filecmp.cmp(os.path.join(out, f), os.path.join(DOCS, f), shallow=False):
            err('docs/%s is not up to date: run python3 site/build.py' % f)


def main(argv):
    global CONTACT
    only_check, strict = '--check' in argv, '--release' in argv or bool(os.environ.get('GITHUB_ACTIONS'))
    CONTACT = published_contact() or ''
    if '--contact' in argv:
        CONTACT = (os.environ.get('MF_CONTACT') or input('Which email address should the website show? ')).strip()
        if not re.fullmatch(r'[^\s@<>"\'&]+@[a-z0-9.-]+\.[a-z]{2,}', CONTACT, re.I):
            print('That does not look like an email address. Nothing was changed.')
            return 1
    out = tempfile.mkdtemp()
    pages, urls = build(out)
    check(out, urls)
    if not only_check:
        put(out)
    same(out)
    print('%d pages, %d guides, %d words in the library' % (len(pages), len(GUIDES), sum(g['words'] for g in GUIDES.values())))
    if strict:
        if not re.search(r"'https://script\.google\.com/macros/s/[\w-]{40,}/exec'", open(os.path.join(HERE, 'static', 'assets', 'site.js'), encoding='utf-8').read()):
            err('no live backend: put the web app address into MF_API in site/static/assets/site.js')
    shutil.rmtree(out)
    if ERRORS:
        print('\n%d to fix:' % len(ERRORS))
        for e in ERRORS[:80]:
            print('  ' + e)
        return 1
    print('No problems found.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
