#!/usr/bin/env python3
"""Draws the fine line pattern of the site (the kind printed on cheques and banknotes) and cuts the
symbol out of the logo, for the menu, the tabs and the home screens. Run by hand after a change; the results are kept in site/static/assets/.
The two portraits there (sagar.webp, 800 by 1000, and sagar-s.webp, 192 by 192) are plain cuts from the original photo.

    python3 site/make_art.py          needs Pillow for the logo part only
"""
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'static', 'assets')


def smooth(pts, closed=True):
    """A soft curve through all points (Catmull-Rom, written as Bezier curves with whole numbers)."""
    n, d, x0, y0 = len(pts), [], round(pts[0][0]), round(pts[0][1])
    d.append('M%d %d' % (x0, y0))
    for i in range(n if closed else n - 1):
        p = [pts[(i + k) % n] if closed else pts[min(max(i + k, 0), n - 1)] for k in (-1, 0, 1, 2)]
        c1 = (p[1][0] + (p[2][0] - p[0][0]) / 6, p[1][1] + (p[2][1] - p[0][1]) / 6)
        c2 = (p[2][0] - (p[3][0] - p[1][0]) / 6, p[2][1] - (p[3][1] - p[1][1]) / 6)
        v = [round(c1[0]) - x0, round(c1[1]) - y0, round(c2[0]) - x0, round(c2[1]) - y0, round(p[2][0]) - x0, round(p[2][1]) - y0]
        d.append('c' + ''.join((' ' if k and q >= 0 else '') + str(q) for k, q in enumerate(v)))
        x0, y0 = round(p[2][0]), round(p[2][1])
    return ''.join(d) + ('z' if closed else '')


def line(r, a, n, turns=1, petals=0, height=0):
    """One line of an engraving lathe. It swings n times between r-a and r+a while it goes `turns` times round
    the middle; petals and height bend the whole ring into a flower."""
    out = []
    for i in range(n * 8):
        t = 2 * math.pi * turns * i / (n * 8)
        q = r + a * math.sin(n * t / turns) + (height * math.cos(petals * t) if petals else 0)
        out.append((1000 + q * math.cos(t), 1000 + q * math.sin(t)))
    return smooth(out)


def bands(spec, letter):
    """Every line is drawn once and repeated a few degrees further, until the copies fill the gap to its next swing."""
    parts = []
    for i, (r, a, n, turns, petals, height, copies, width) in enumerate(spec):
        step = 360 / petals if petals else 360 * turns / n
        parts.append('<path id="%s%d" stroke-width="%s" d="%s"/>' % (letter, i, width, line(r, a, n, turns, petals, height)))
        parts += ['<use href="#%s%d" transform="rotate(%.3f 1000 1000)"/>' % (letter, i, step / copies * k) for k in range(1, copies)]
    return ''.join(parts)


def rosette():
    """The large ornament on the blue fields: mint in the middle, pale blue outside, so that it seems to glow."""
    glow = ('<defs><radialGradient id="g" gradientUnits="userSpaceOnUse" cx="1000" cy="1000" r="1000"><stop offset=".08" stop-color="#7ff5e1"/>'
            '<stop offset=".34" stop-color="#5fd6ee" stop-opacity=".85"/><stop offset=".62" stop-color="#8fb6ff" stop-opacity=".6"/>'
            '<stop offset="1" stop-color="#cfe0ff" stop-opacity=".3"/></radialGradient></defs>')
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2000 2000" fill="none" stroke="url(#g)">%s%s</svg>\n'
            % (glow, bands([(800, 180, 31, 4, 0, 0, 7, 2.2), (520, 150, 23, 4, 0, 0, 6, 2.2), (270, 120, 17, 4, 0, 0, 5, 2.2)], 'r')))


# Every topic of the library has its own ornament, the way every banknote has. The stylesheet gives each its colour.
# radius, height of the swing, swings, turns, petals, height of the petals, copies, width of the line
EMBLEMS = {
    'ideas': [(700, 190, 27, 4, 0, 0, 6, 7), (470, 60, 8, 1, 8, 60, 6, 7)],
    'building': [(720, 230, 16, 1, 0, 0, 9, 7), (420, 70, 12, 1, 0, 0, 7, 7)],
    'customers': [(640, 90, 18, 1, 6, 160, 8, 7.5), (420, 60, 12, 1, 6, 60, 6, 7.5)],
    'company': [(780, 170, 23, 4, 0, 0, 5, 7), (500, 110, 17, 3, 0, 0, 5, 7)],
    'money': [(680, 260, 29, 6, 0, 0, 6, 7), (400, 60, 10, 1, 10, 40, 5, 7)],
    'running': [(660, 300, 13, 3, 0, 0, 9, 7), (400, 50, 20, 1, 0, 0, 4, 7)],
}
# The small seal round a sign on a card: few lines and wide ones, so that it stays clear at the size of a coin
SEAL = [(700, 230, 12, 1, 0, 0, 3, 34)]


def emblem(spec):
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2000 2000" fill="none" stroke="#000">%s</svg>\n' % bands(spec, 'e')


def waves():
    """A tile of crossing waves that repeats sideways: the ground of the cheque."""
    w, lines = 480, []
    for k in range(9):
        pts = [(x, 60 + 34 * math.sin(2 * math.pi * (x / w * 2) + k * math.pi / 4.5) + 9 * math.sin(2 * math.pi * x / w * 4 - k * .7)) for x in range(0, w + 1, 12)]
        lines.append('<path d="%s"/>' % smooth(pts, False))
    return '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="120" viewBox="0 0 480 120" fill="none" stroke="#1a50d8" stroke-width="1" stroke-opacity=".17">%s</svg>\n' % ''.join(lines)


def ribbon(w, h, n, turns, swing, twist, phase, step, look, tail=''):
    """A band of fine lines that turns over itself on its way across, like the one round the edge of a banknote.
    Every line swings `turns` times from side to side; a second, slower swing makes the band narrow and wide."""
    lines = []
    for k in range(n):
        f = phase * k / n
        pts = [(x, h / 2 + h * .47 * math.sin(2 * math.pi * x / w * turns + f) * (1 - swing + swing * math.cos(4 * math.pi * x / w + f * twist))) for x in range(0, w + 1, step)]
        lines.append('<path d="%s"/>' % smooth(pts, False))
    return '<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" fill="none" %s>%s%s</svg>\n' % (w, h, w, h, look, tail, ''.join(lines))


def flow():
    """The large ribbon behind the cheque on the homepage: mint where it starts, pale blue where it ends."""
    glow = ('<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1600" y2="0"><stop stop-color="#7ff5e1" stop-opacity=".25"/>'
            '<stop offset=".45" stop-color="#7ff5e1"/><stop offset="1" stop-color="#a9c6ff"/></linearGradient></defs>')
    return ribbon(1600, 640, 34, 3, .4, 2, math.pi, 40, 'stroke="url(#g)" stroke-width="1.1"', glow)


def band():
    """A woven band that repeats sideways. The stylesheet uses it as a stencil and gives it the colour of the topic."""
    return ribbon(800, 260, 22, 2, .3, -1, 2 * math.pi, 40, 'stroke="#000" stroke-width="1.3"')


def icons(mark):
    """The symbol on a white tile for tabs, bookmarks and home screens. The lettering of the logo cannot be read at that size."""
    from PIL import Image, ImageDraw
    for name, side, wide, corner in (('favicon-32.png', 32, 29, 7), ('favicon-192.png', 192, 158, 42), ('apple-touch-icon.png', 180, 134, 0)):
        tile = Image.new('L', (side * 4, side * 4), 0)
        ImageDraw.Draw(tile).rounded_rectangle((0, 0, side * 4 - 1, side * 4 - 1), corner * 4, fill=255)
        im = Image.new('RGBA', (side, side), (255, 255, 255, 0))
        im.paste((255, 255, 255, 255), (0, 0), tile.resize((side, side), Image.LANCZOS))
        m = mark.resize((wide, round(wide * mark.height / mark.width)), Image.LANCZOS)
        im.alpha_composite(m, ((side - m.width) // 2, (side - m.height) // 2))
        if not corner:
            im = im.convert('RGB')  # the telephone rounds the corners by itself
        im.save(os.path.join(OUT, name), optimize=True)
        print(name, im.size)


def symbol():
    """The symbol alone, without the ground and the soft shadow of the logo. Everything light that hangs together
    with the outside is ground; what is left keeps its colours, and white turns into nothing."""
    from collections import deque
    from PIL import Image
    im = Image.open(os.path.join(HERE, 'originals', 'logo.png')).convert('RGB').crop((330, 225, 700, 540))
    w, h = im.size
    px = im.load()
    rim = [(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)]
    ground, todo = set(rim), deque(rim)
    while todo:
        x, y = todo.popleft()
        for p in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= p[0] < w and 0 <= p[1] < h and p not in ground:
                r, g, b = px[p]
                if (r > 150 and g > 165 and b > 190) or (p[1] > 262 and b > 120):  # the shadow lies below, and the symbol is dark there
                    ground.add(p)
                    todo.append(p)
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    to = out.load()
    for y in range(h):
        for x in range(w):
            inside = (x, y) not in ground
            if inside or y < 270 and any((x + i, y + j) not in ground for i in (-1, 0, 1) for j in (-1, 0, 1) if 0 <= x + i < w and 0 <= y + j < h):
                a = 255 - min(px[x, y])
                if a > 7:
                    to[x, y] = tuple(max(0, min(255, round(255 - (255 - c) * 255 / a))) for c in px[x, y]) + (a,)
    out = out.crop(out.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
    icons(out)
    out = out.resize((168, round(168 * out.height / out.width)), Image.LANCZOS)  # four times its size on the page
    out.save(os.path.join(OUT, 'mark.webp'), quality=90, method=6)
    print('mark.webp', out.size)


if __name__ == '__main__':
    for name, text in [('rosette.svg', rosette()), ('waves.svg', waves()), ('flow.svg', flow()), ('band.svg', band()), ('seal.svg', emblem(SEAL))] + [('e-%s.svg' % k, emblem(v)) for k, v in EMBLEMS.items()]:
        with open(os.path.join(OUT, name), 'w', encoding='utf-8') as f:
            f.write(text)
        print(name, len(text), 'characters')
    symbol()
