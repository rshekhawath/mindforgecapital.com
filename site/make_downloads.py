#!/usr/bin/env python3
"""Builds the four files offered on /templates/ into site/static/downloads/.

    python3 site/make_downloads.py

Needs python-pptx, python-docx and XlsxWriter. Run it only when a template changes;
site/build.py copies the finished files and needs none of these.
The company in the examples, Kirana AI, is invented.
"""
import datetime
import os
import re

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn as wqn
from docx.shared import Pt as WPt, RGBColor as WRGB, Cm
from lxml import etree
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE, XL_LABEL_POSITION
from pptx.enum.dml import MSO_THEME_COLOR as T
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt
import xlsxwriter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'static', 'downloads')
WHEN = datetime.datetime(2026, 12, 30, 12, 0, 0)
INK, BLUE, TEAL, SOFT, GREY = '0C1831', '1A50D8', '0E7490', 'EEF4FF', '475569'

# ── the pitch deck ───────────────────────────────────────────────────────────
THEME = {'dk1': INK, 'lt1': 'FFFFFF', 'dk2': '26406F', 'lt2': SOFT, 'accent1': BLUE, 'accent2': TEAL, 'accent3': 'B45309',
         'accent4': GREY, 'accent5': '5B8DEF', 'accent6': '0F766E', 'hlink': BLUE, 'folHlink': '6D28D9'}


def deck():
    prs = Presentation()
    prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
    master = prs.slide_master
    theme = next(r.target_part for r in master.part.rels.values() if r.reltype.endswith('/theme'))
    x = etree.fromstring(theme.blob)
    ns = {'a': 'http://schemas.openxmlformats.org/drawingml/2006/main'}
    x.set('name', 'Pitch deck')
    for k, v in THEME.items():
        el = x.find('.//a:clrScheme/a:' + k, ns)
        for c in list(el):
            el.remove(c)
        etree.SubElement(el, '{%s}srgbClr' % ns['a']).set('val', v)
    for f in ('majorFont', 'minorFont'):
        x.find('.//a:fontScheme/a:%s/a:latin' % f, ns).set('typeface', 'Calibri')
    theme._blob = etree.tostring(x, xml_declaration=True, encoding='UTF-8', standalone=True)

    # keep three layouts: cover, page, empty
    keep = {'Title Slide': 'Cover', 'Title Only': 'Page', 'Blank': 'Empty'}
    lst = master.slide_layouts
    for lay in list(lst):
        if lay.name in keep:
            lay._element.cSld.set('name', keep[lay.name])
        else:
            lst.remove(lay)
    cover, page = lst.get_by_name('Cover'), lst.get_by_name('Page')

    def place(sh, l, t, w, h):
        sh.left, sh.top, sh.width, sh.height = Inches(l), Inches(t), Inches(w), Inches(h)

    for holder in (master, cover, page, lst.get_by_name('Empty')):
        for ph in list(holder.placeholders):
            if ph.placeholder_format.type in (13, 15, 16):  # number, footer, date
                ph._element.getparent().remove(ph._element)
    for holder in (master, page):
        for ph in holder.placeholders:
            if ph.placeholder_format.type in (1, 3):  # title
                place(ph, 0.75, 0.85, 11.8, 1.25)
            elif holder is master:
                place(ph, 0.75, 2.4, 11.8, 4.3)
    for ph in cover.placeholders:
        if ph.placeholder_format.type == 3:
            place(ph, 0.85, 1.9, 6.3, 1.3)
        else:
            place(ph, 0.85, 3.25, 6.1, 1.5)
            ph.text_frame.margin_left = ph.text_frame.margin_right = 0
    cover.background.fill.solid()
    cover.background.fill.fore_color.theme_color = T.TEXT_1
    ts = master._element.find(qn('p:txStyles')).find(qn('p:titleStyle')).find(qn('a:lvl1pPr'))
    ts.set('algn', 'l')
    d = ts.find(qn('a:defRPr'))
    d.set('sz', '3600')
    d.set('b', '1')
    for ph in list(master.placeholders) + list(page.placeholders):
        if ph.placeholder_format.type in (1, 3):
            ph.text_frame.vertical_anchor = MSO_ANCHOR.TOP
            b = ph.text_frame._txBody.find(qn('a:bodyPr'))
            for k in ('lIns', 'rIns', 'tIns', 'bIns'):
                b.set(k, '0')
            for c in list(b):
                b.remove(c)

    def text(slide, l, t, w, h, runs, size=16, color=T.TEXT_2, bold=False, align=None, anchor=MSO_ANCHOR.TOP, name='', gap=6):
        """runs: a string, or a list of paragraphs; a paragraph is a string or [(text, {size, bold, color})]"""
        s = slide.shapes.add_textbox(Inches(l), Inches(t), Inches(w), Inches(h))
        s.name = name or 'Text'
        tf = s.text_frame
        tf.word_wrap = True
        tf.vertical_anchor = anchor
        tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
        paras = runs if isinstance(runs, list) else [runs]
        for i, p in enumerate(paras):
            para = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
            para.space_after = Pt(gap if i < len(paras) - 1 else 0)
            if align:
                para.alignment = align
            for tx, o in ([(p, {})] if isinstance(p, str) else p):
                r = para.add_run()
                r.text = tx
                r.font.size = Pt(o.get('size', size))
                r.font.bold = o.get('bold', bold)
                r.font.color.theme_color = o.get('color', color)
        return s

    def box(slide, l, t, w, h, fill=T.BACKGROUND_2, name='Card'):
        # square corners on purpose: Apple's preview repeats rounded and oval shapes on later slides
        s = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(l), Inches(t), Inches(w), Inches(h))
        s.name = name
        s.fill.solid()
        s.fill.fore_color.theme_color = fill
        s.line.fill.background()
        s.shadow.inherit = False
        return s

    def new(n, label, title, notes):
        s = prs.slides.add_slide(page)
        s.shapes.title.text = title
        text(s, 0.75, 0.45, 9, 0.3, '%d   %s' % (n, label), 12, T.ACCENT_1, True, name='Page label')
        s.notes_slide.notes_text_frame.text = notes
        return s

    def picture(slide, l, t, w, h, what):
        b = box(slide, l, t, w, h, name='Picture: ' + what)
        tf = b.text_frame
        tf.word_wrap = True
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = tf.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        r = p.add_run()
        r.text = what
        r.font.size, r.font.color.theme_color = Pt(14), T.TEXT_2
        return b

    # 1
    s = prs.slides.add_slide(cover)
    s.shapes.title.text = 'Kirana AI'
    s.placeholders[1].text = 'We turn a film of a shelf into a stock list for small shops'
    for ph, size in ((s.shapes.title, 54), (s.placeholders[1], 24)):
        ph.text_frame.vertical_anchor = MSO_ANCHOR.TOP
        for p in ph.text_frame.paragraphs:
            p.alignment = PP_ALIGN.LEFT
            for r in p.runs:
                r.font.size, r.font.color.theme_color, r.font.bold = Pt(size), T.BACKGROUND_1, size > 40
    text(s, 0.85, 5.95, 6, 0.4, 'Asha Rao   98xxx xxxxx   asha@example.com   January 2027', 14, T.BACKGROUND_2, name='Contact')
    picture(s, 7.9, 1.1, 4.6, 5.3, 'Your best picture of the product in use')
    s.notes_slide.notes_text_frame.text = (
        'HOW TO USE THIS TEMPLATE\nAll text and numbers are an invented example. Replace every one of them.\n'
        'To change the colours everywhere at once: Design, Variants, Colours.\n\n'
        'THIS PAGE\nYour name, one sentence, and how to reach you. The sentence says what you do and for whom. '
        'Test it on someone outside your field: can they repeat it a minute later?')
    # 2
    s = new(2, 'Problem', 'Counting stock costs a small shop four hours a week',
            'MUST DO: show who has the problem, how often, and what it costs them.\nWRITE: one number you measured or were told by several customers, and one real case. Ask before you use a name.\n'
            'LEAVE OUT: market reports, your solution, more than one problem.')
    text(s, 0.75, 2.55, 4.6, 1.6, [[('4 hours', {'size': 72, 'bold': True, 'color': T.ACCENT_1})]], name='Main number')
    text(s, 0.75, 4.1, 4.4, 1.6, ['every week, in the evening, after a day of twelve hours', 'Told to us by 31 of the 40 shopkeepers we asked'], 18, name='What it means', gap=10)
    box(s, 6.0, 2.5, 6.55, 3.4)
    text(s, 6.45, 2.5, 5.65, 3.4, [[('“I write it into a notebook, my son types it in on Sunday. By then half of it is wrong.”', {'size': 28, 'color': T.TEXT_1})],
                                [('Mr Gupta, grocery shop in Jaipur', {'size': 16})]], anchor=MSO_ANCHOR.MIDDLE, name='A real case', gap=14)
    # 3
    s = new(3, 'Product', 'Film the shelf, get the list, order in one tap',
            'MUST DO: let people see it. Three pictures of the real product, in the order in which it is used.\nWRITE: one line below each picture.\nLEAVE OUT: a list of functions, and technology. If you use AI, say what it does and what a person still checks.')
    for i, (a, b) in enumerate((('Film', 'One minute with any phone'), ('Check', 'The list, with doubtful items marked'), ('Order', 'What is missing, sent to the wholesaler'))):
        l = 0.75 + i * 4.05
        picture(s, l, 2.45, 3.7, 3.0, 'Screen %d' % (i + 1))
        text(s, l, 5.7, 3.7, 1.0, [[(a, {'size': 20, 'bold': True, 'color': T.TEXT_1})], b], 16, name='Caption %d' % (i + 1), gap=2)
    # 4
    s = new(4, 'Proof', '42 shops have tried it, and 31 of them used it last week',
            'MUST DO: prove that people use it, come back and pay.\nWRITE: a curve of real use, week by week, and three numbers. Say what counts as "using".\n'
            'LEAVE OUT: sign-ups, downloads, followers. If a number fell, show it and say why.\nTHE CHART: click on it, then Edit data.')
    cd = CategoryChartData()
    cd.categories = ['Week %d' % i for i in range(1, 13)]
    cd.add_series('Shops that finished a count', (3, 4, 6, 7, 9, 12, 14, 13, 18, 22, 27, 31))
    gf = s.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(0.65), Inches(2.3), Inches(7.7), Inches(4.4), cd)
    gf.name = 'Chart: weekly use'
    ch = gf.chart
    ch.has_legend = False
    ch.has_title = True
    ch.chart_title.include_in_layout = False
    ch.chart_title.text_frame.text = 'Shops that finished a count, by week'
    r = ch.chart_title.text_frame.paragraphs[0].runs[0]
    r.font.size, r.font.bold, r.font.color.theme_color = Pt(14), False, T.TEXT_2
    pl = ch.plots[0]
    pl.gap_width = 45
    pl.has_data_labels = True
    pl.data_labels.position = XL_LABEL_POSITION.OUTSIDE_END
    pl.data_labels.font.size = Pt(12)
    pl.data_labels.font.color.theme_color = T.TEXT_1
    pl.series[0].format.fill.solid()
    pl.series[0].format.fill.fore_color.theme_color = T.ACCENT_1
    ch.value_axis.visible = False
    ch.value_axis.has_major_gridlines = False
    ch.category_axis.tick_labels.font.size = Pt(10)
    ch.category_axis.tick_labels.font.color.theme_color = T.TEXT_2
    ch.category_axis.format.line.color.theme_color = T.ACCENT_4
    for i, (a, b) in enumerate((('42', 'shops have tried it'), ('31', 'used it last week'), ('12', 'pay ₹500 a month'))):
        t = 2.45 + i * 1.45
        text(s, 8.95, t, 1.5, 1.0, [[(a, {'size': 48, 'bold': True, 'color': T.ACCENT_1})]], name='Number %d' % (i + 1))
        text(s, 10.45, t + 0.12, 2.15, 1.0, b, 16, name='What number %d means' % (i + 1))
    # 5
    s = new(5, 'Price', 'A shop pays ₹500 a month, and ₹350 of it is left',
            'MUST DO: show that each customer earns you money, or when it will.\nWRITE: price, cost of serving one customer, what is left, what it costs to win one and how fast that comes back.\n'
            'LEAVE OUT: a price nobody has paid yet, unless you say so.\nCHECK: the calculator at mindforgecapital.com/tools does these sums.')
    for i, (a, b, c, col) in enumerate((('₹500', 'A shop pays', 'each month, by UPI AutoPay', T.ACCENT_1), ('₹150', 'It costs us', 'servers, AI, support, payment fees', T.ACCENT_4), ('₹350', 'Is left', '70% of the price', T.ACCENT_6))):
        l = 0.75 + i * 4.05
        box(s, l, 2.45, 3.7, 2.75)
        text(s, l + 0.35, 2.45, 3.0, 2.75, [[(b, {'size': 18})], [(a, {'size': 60, 'bold': True, 'color': col})], [(c, {'size': 14})]], anchor=MSO_ANCHOR.MIDDLE, name=b, gap=0)
    text(s, 0.75, 5.65, 11.6, 0.9, [[('Winning a shop costs ₹1,200. ', {'bold': True, 'color': T.TEXT_1}), ('It is back after less than four months. Of 100 shops, 4 leave each month.', {})]], 20, name='Cost to win')
    # 6
    s = new(6, 'Size', '1,20,000 shops in 20 cities make this ₹72 crore a year',
            'MUST DO: show that this can become large, with a sum anyone can check.\nWRITE: number of customers times yearly price. Say how you counted.\n'
            'LEAVE OUT: "if we win only 1% of a market of 40 billion dollars".\nCHECK: do the two numbers multiply to the third?')
    for i, (a, b, l, w) in enumerate((('1,20,000', 'shops with 500 or more products in the 20 largest cities', 0.75, 3.6), ('₹6,000', 'what a shop pays in a year', 5.05, 3.1), ('₹72 crore', 'a year, if all of them used it', 8.85, 3.7))):
        box(s, l, 2.45, w, 2.45, fill=T.ACCENT_1 if i == 2 else T.BACKGROUND_2)
        text(s, l + 0.3, 2.45, w - 0.6, 2.45, [[(a, {'size': 36, 'bold': True, 'color': T.BACKGROUND_1 if i == 2 else T.TEXT_1})],
                                            [(b, {'size': 16, 'color': T.BACKGROUND_1 if i == 2 else T.TEXT_2})]], anchor=MSO_ANCHOR.MIDDLE, name=a, gap=4)
    for sign, l in (('×', 4.42), ('=', 8.22)):
        text(s, l, 3.3, 0.55, 0.8, sign, 36, T.TEXT_1, True, PP_ALIGN.CENTER, name='Sign ' + sign)
    text(s, 0.75, 5.35, 11.6, 1.5, [[('How we counted: ', {'bold': True, 'color': T.TEXT_1}), ('member lists of three associations and a street count in Jaipur, scaled by population.', {})],
                                   [('What comes next: ', {'bold': True, 'color': T.TEXT_1}), ('ordering through us, then pharmacies and hardware shops.', {})]], 18, name='Explanation', gap=8)
    # 7
    s = new(7, 'Winning customers', 'One trainer brings ten shops a week, street by street',
            'MUST DO: show that you know how to win the next hundred customers, because you have won the first ones that way.\nWRITE: the steps with real rates, what one customer costs, what you try next.\n'
            'LEAVE OUT: a list of six channels you have not tried.')
    for i, (a, b, c) in enumerate((('60', 'shops visited', 'a quiet street, late morning'), ('25', 'see their own shelf counted', 'five minutes, on their phone'), ('14', 'try it for two weeks', 'we enter the first list for them'), ('10', 'pay', 'on the third visit'))):
        l = 0.75 + i * 3.02
        sh = box(s, l, 2.5, 2.75, 1.5, fill=T.ACCENT_1 if i == 3 else T.BACKGROUND_2, name='Step %d' % (i + 1))
        tf = sh.text_frame
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
        p = tf.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        r = p.add_run()
        r.text = a
        r.font.size, r.font.bold, r.font.color.theme_color = Pt(44), True, T.BACKGROUND_1 if i == 3 else T.ACCENT_1
        text(s, l, 4.2, 2.75, 1.0, [[(b, {'size': 18, 'bold': True, 'color': T.TEXT_1})], c], 14, name='About step %d' % (i + 1), gap=2)
    text(s, 0.75, 5.75, 11.6, 0.9, [[('Next: ', {'bold': True, 'color': T.TEXT_1}), ('wholesalers recommend us to their shops. The first one in Ajmer has begun.', {})]], 18, name='Next')
    # 8
    s = new(8, 'Others', 'Most shops still use a notebook, and that is our real rival',
            'MUST DO: show that you know what people do today, including paper and doing nothing.\nWRITE: three or four alternatives and the two or three things customers care about.\n'
            'LEAVE OUT: "no competitors", and a table in which you win every line. Say where others are better.')
    rows = [('', 'Notebook', 'Large billing software', 'Kirana AI'), ('Time each week', '4 hours', '3 hours, someone types', '20 minutes'), ('Price', 'Nothing', '₹800 to ₹2,000 a month', '₹500 a month'),
            ('To begin', 'At once', 'Two days of training', 'Ten minutes'), ('Where others are better', 'Works without power', 'Full bookkeeping', 'Only stock, no bookkeeping')]
    tb = s.shapes.add_table(len(rows), 4, Inches(0.75), Inches(2.4), Inches(11.8), Inches(3.9))
    tb.name = 'Comparison'
    tbl = tb.table
    tbl._tbl.tblPr.set('bandRow', '0')
    for i, w in enumerate((2.9, 2.7, 3.3, 2.9)):
        tbl.columns[i].width = Inches(w)
    for i, row in enumerate(rows):
        for j, v in enumerate(row):
            c = tbl.cell(i, j)
            c.text = v
            c.vertical_anchor = MSO_ANCHOR.MIDDLE
            c.fill.solid()
            c.fill.fore_color.theme_color = T.TEXT_1 if i == 0 else T.BACKGROUND_2 if j == 3 else T.BACKGROUND_1
            for r in c.text_frame.paragraphs[0].runs:
                r.font.size = Pt(16)
                r.font.bold = i == 0 or j in (0, 3)
                r.font.color.theme_color = T.BACKGROUND_1 if i == 0 else T.TEXT_1 if j in (0, 3) else T.TEXT_2
    # 9
    s = new(9, 'Team', 'We ran nine shops before we built this',
            'MUST DO: answer one question. Why will exactly these people manage it?\nWRITE: two lines each. What did you build, sell or run before?\nLEAVE OUT: advisers who are not really involved, and school marks.\n'
            'Say openly who is still missing.')
    for i, (a, b, c) in enumerate((('Asha Rao', 'Customers and sales', 'Ran her family’s chain of nine grocery shops for six years. Visited every one of the 42 shops herself.'),
                                   ('Vikram Shah', 'Product and technology', 'Built image software for a parts maker for six years. Wrote the first version in nine days.'),
                                   ('Still missing', 'Training of shops', 'One person who likes shops more than desks. First hire after this round.'))):
        l = 0.75 + i * 4.05
        box(s, l, 2.45, 3.7, 3.95)
        o = box(s, l + 0.35, 2.8, 0.95, 0.95, fill=T.ACCENT_4 if i == 2 else T.ACCENT_1, name='Photo of ' + a)
        p = o.text_frame.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        r = p.add_run()
        r.text = '?' if i == 2 else ''.join(w[0] for w in a.split())
        r.font.size, r.font.bold, r.font.color.theme_color = Pt(20), True, T.BACKGROUND_1
        text(s, l + 0.35, 3.95, 3.0, 2.3, [[(a, {'size': 20, 'bold': True, 'color': T.TEXT_1})], [(b, {'size': 14, 'bold': True, 'color': T.ACCENT_1})], [(c, {'size': 14})]], name=a, gap=4)
    # 10
    s = new(10, 'What we need', '₹40 lakh takes us from 42 to 300 shops by March 2028',
            'MUST DO: say how much, what you will have reached with it, and by when.\nWRITE: the amount, three or four uses in rupees, two or three milestones with dates.\n'
            'LEAVE OUT: a value for the company, unless someone has already agreed to it. A range is fine in the talk.\nCHECK: do the uses add up to the amount?')
    cd = CategoryChartData()
    cd.categories = ['Founders’ pay', 'Three trainers', 'Servers and AI', 'Travel, fees, reserve']
    cd.add_series('₹ lakh', (13, 16, 5, 6))
    gf = s.shapes.add_chart(XL_CHART_TYPE.BAR_CLUSTERED, Inches(0.6), Inches(2.3), Inches(6.3), Inches(4.3), cd)
    gf.name = 'Chart: use of money'
    ch = gf.chart
    ch.has_legend = False
    ch.has_title = True
    ch.chart_title.include_in_layout = False
    ch.chart_title.text_frame.text = 'What the money does, in ₹ lakh'
    r = ch.chart_title.text_frame.paragraphs[0].runs[0]
    r.font.size, r.font.bold, r.font.color.theme_color = Pt(14), False, T.TEXT_2
    pl = ch.plots[0]
    pl.gap_width = 50
    pl.has_data_labels = True
    pl.data_labels.position = XL_LABEL_POSITION.OUTSIDE_END
    pl.data_labels.font.size = Pt(14)
    pl.data_labels.font.color.theme_color = T.TEXT_1
    pl.series[0].format.fill.solid()
    pl.series[0].format.fill.fore_color.theme_color = T.ACCENT_1
    ch.value_axis.visible = False
    ch.value_axis.has_major_gridlines = False
    ch.category_axis.reverse_order = True
    ch.category_axis.tick_labels.font.size = Pt(14)
    ch.category_axis.tick_labels.font.color.theme_color = T.TEXT_2
    ch.category_axis.format.line.fill.background()
    text(s, 7.5, 2.4, 5, 0.4, 'What we will have reached', 14, name='Milestones')
    for i, (a, b) in enumerate((('June 2027', '100 shops, 60 of them paying'), ('October 2027', 'Second city, won without a founder on the spot'), ('March 2028', '300 shops, 200 paying: costs of the shops covered'))):
        t = 2.95 + i * 1.2
        o = box(s, 7.5, t + 0.05, 0.55, 0.55, fill=T.ACCENT_1, name='Milestone %d' % (i + 1))
        p = o.text_frame.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        o.text_frame.margin_left = o.text_frame.margin_right = 0
        r = p.add_run()
        r.text = str(i + 1)
        r.font.size, r.font.bold, r.font.color.theme_color = Pt(16), True, T.BACKGROUND_1
        text(s, 8.3, t, 4.25, 1.0, [[(a, {'size': 18, 'bold': True, 'color': T.TEXT_1})], b], 16, name='About milestone %d' % (i + 1), gap=2)
    text(s, 0.75, 6.75, 11.6, 0.4, 'Asha Rao   98xxx xxxxx   asha@example.com', 14, name='Contact')

    # python-pptx adds a notes master without listing it in the presentation; Keynote and iPhone previews refuse such a file
    root = prs.part._element
    rid = next(r.rId for r in prs.part.rels.values() if r.reltype.endswith('/notesMaster'))
    if root.find(qn('p:notesMasterIdLst')) is None:
        ids = etree.SubElement(root, qn('p:notesMasterIdLst'))
        etree.SubElement(ids, qn('p:notesMasterId')).set(qn('r:id'), rid)
        root.find(qn('p:sldMasterIdLst')).addnext(ids)
    # one number per shape in the whole deck: Apple's preview repeats shapes that share a number with one on another slide
    k = 100
    for sl in prs.slides:
        for el in sl.shapes._spTree.iter(qn('p:cNvPr')):
            k += 1
            el.set('id', str(k))
    for sl in prs.slides:
        for sh in sl.shapes:
            if sh.has_chart:
                cs = sh.chart._chartSpace
                frame = etree.fromstring('<c:spPr xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="%s"><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>' % ns['a'])
                cs.find(qn('c:chart')).addnext(frame)
                sh.chart.font.name = '+mn-lt'
    cp = prs.core_properties
    cp.title, cp.author, cp.subject, cp.keywords, cp.comments = 'Pitch deck template, ten pages', 'MindForge Capital', 'Template for founders', '', ''
    cp.last_modified_by, cp.created, cp.modified = 'MindForge Capital', WHEN, WHEN
    prs.save(os.path.join(OUT, 'pitch-deck-template.pptx'))


# ── the investor update ──────────────────────────────────────────────────────
def update():
    d = Document()
    sec = d.sections[0]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.left_margin = sec.right_margin = Cm(2.2)
    sec.top_margin = sec.bottom_margin = Cm(1.9)
    st = d.styles['Normal']
    st.font.name, st.font.size, st.font.color.rgb = 'Calibri', WPt(11), WRGB.from_string('1F2D4A')
    st.element.rPr.rFonts.set(wqn('w:eastAsia'), 'Calibri')
    st.paragraph_format.space_after, st.paragraph_format.line_spacing = WPt(4), 1.1
    for name, size, before, after in (('Title', 24, 0, 2), ('Heading 1', 13, 11, 3)):
        h = d.styles[name]
        h.font.name, h.font.size, h.font.bold, h.font.color.rgb = 'Calibri', WPt(size), True, WRGB.from_string(INK)
        rf = h.element.get_or_add_rPr().get_or_add_rFonts()
        for a in list(rf.attrib):
            if 'Theme' in a:
                del rf.attrib[a]
        for a in ('ascii', 'hAnsi', 'eastAsia', 'cs'):
            rf.set(wqn('w:' + a), 'Calibri')
        h.paragraph_format.space_before, h.paragraph_format.space_after, h.paragraph_format.keep_with_next = WPt(before), WPt(after), True
        b = h.element.pPr.find(wqn('w:pBdr')) if h.element.pPr is not None else None
        if b is not None:
            h.element.pPr.remove(b)
    bl = d.styles['List Bullet']
    bl.paragraph_format.space_after = WPt(2)

    d.add_paragraph('Kirana AI, February 2027', style='Title')
    p = d.add_paragraph()
    r = p.add_run('In one line: ')
    r.bold = True
    p.add_run('58 shops, 21 of them pay. A good month for new shops, a bad one for payments.')
    p.paragraph_format.space_after = WPt(8)

    rows = [('', 'February', 'January', 'What it means'), ('Shops active', '58', '49', 'finished a count in the last 7 days'), ('Paying', '21', '18', 'at ₹500 a month'),
            ('Income', '₹10,500', '₹9,000', 'received, not invoiced'), ('Money going out', '₹1.9 lakh', '₹1.8 lakh', 'everything, taxes included'), ('In the bank', '₹22 lakh', '₹23.8 lakh', 'on the last day of the month'),
            ('Lasts until', 'Feb 2028', 'Feb 2028', 'at this speed')]
    t = d.add_table(rows=len(rows), cols=4)
    t.alignment = WD_TABLE_ALIGNMENT.LEFT
    t.autofit = False
    widths = (3.6, 3.2, 3.2, 6.6)
    for j, w in enumerate(widths):
        t.columns[j].width = Cm(w)
    for i, row in enumerate(rows):
        for j, v in enumerate(row):
            c = t.cell(i, j)
            c.width = Cm(widths[j])
            p = c.paragraphs[0]
            p.paragraph_format.space_after = p.paragraph_format.space_before = WPt(3)
            p.alignment = 2 if j in (1, 2) else 0
            r = p.add_run(v)
            r.bold = i == 0 or j == 1
            if j == 3 and i:
                r.font.color.rgb = WRGB.from_string(GREY)
            if j:
                p.paragraph_format.left_indent = Cm(0.5)  # a gap also in viewers that ignore the widths
            pr = c._tc.get_or_add_tcPr()
            bd = OxmlElement('w:tcBorders')
            e = OxmlElement('w:bottom')
            for k, v2 in (('val', 'single'), ('sz', '6' if i == 0 else '4'), ('space', '0'), ('color', BLUE if i == 0 else 'C9D7F2')):
                e.set(wqn('w:' + k), v2)
            bd.append(e)
            pr.append(bd)
    head = t.rows[0]._tr.get_or_add_trPr()
    head.append(OxmlElement('w:tblHeader'))

    def section(title, items):
        d.add_paragraph(title, style='Heading 1')
        for it in items:
            d.add_paragraph(it, style='List Bullet')
    section('Went well', ['First four shops in Ajmer, all through one wholesaler', 'The count is right in 96 of 100 tests (January: 93)'])
    section('Went badly', ['9 shops did not renew. We called all of them: 6 simply forgot to pay, 2 closed, 1 did not trust the count. Automatic payments start by 15 March'])
    section('Next month', ['Automatic payments', '10 more shops in Ajmer', 'Decide whether we hire a second trainer'])
    d.add_paragraph('One request', style='Heading 1')
    d.add_paragraph('Who knows someone at a wholesaler for groceries in Kota or Udaipur? An introduction by message is enough.')
    d.add_paragraph('Asha')

    d.add_paragraph('How to use this page (delete before sending)', style='Heading 1')
    for it in ('This is an invented example. Replace every word and number', 'Send it on the same day each month, as an email. The text matters, not the file',
               'Keep the same numbers in the same order, also when they fall', 'Bad news goes in the second part, together with what you do about it', 'One request each month, so concrete that someone can do it in five minutes'):
        p = d.add_paragraph(it, style='List Bullet')
        for r in p.runs:
            r.font.color.rgb = WRGB.from_string(GREY)
    cp = d.core_properties
    cp.title, cp.author, cp.subject, cp.comments, cp.keywords = 'Monthly investor update, template', 'MindForge Capital', 'Template for founders', '', ''
    cp.last_modified_by, cp.created, cp.modified = 'MindForge Capital', WHEN, WHEN
    z = d.settings.element.find(wqn('w:zoom'))
    if z is not None:
        z.set(wqn('w:percent'), '100')
    d.save(os.path.join(OUT, 'investor-update-template.docx'))


# ── the checklist ────────────────────────────────────────────────────────────
# (folder, [(document, why an investor asks)]). The page /templates/ shows the same list: build.py reads it from here.
CHECKLIST = [
    ('1 Company', [('Certificate of incorporation', 'The company exists'), ('Memorandum and articles', 'What it may do, and its rules'), ('PAN and TAN', 'Tax numbers'),
                   ('Declaration of start of business (INC-20A)', 'Without it, the company may not trade'), ('Startup recognition (DPIIT)', 'Needed for convertible notes and several benefits'), ('Udyam and GST registration', 'If you have them')]),
    ('2 Shares', [('List of shareholders with numbers and dates', 'Who owns what'), ('Share certificates, with stamp duty paid', 'Proof of it'), ('Proof that each shareholder paid', 'Shares that were never paid for cause trouble'),
                  ('Founders’ agreement', 'Earning the shares, leaving, ownership of the work'), ('Every promise of shares, also by message', 'Surprises here delay more rounds than anything else')]),
    ('3 Minutes', [('Board minutes since the beginning', 'Decisions were made properly'), ('Shareholder resolutions', 'The same'), ('Yearly filings (AOC-4, MGT-7A) and auditor (ADT-1)', 'Nothing is late')]),
    ('4 Money', [('Bank statements of the last 12 months', 'What really came in and went out'), ('Accounts, and the auditor’s report if there is one', 'The official picture'), ('Tax returns, GST returns, tax deducted', 'No debts to the state'),
                 ('List of loans and open bills', 'Who is owed what'), ('Plan for the next 18 months', 'What the new money will do')]),
    ('5 Product', [('Signed papers that hand the work to the company', 'From founders, staff and freelancers'), ('List of open-source parts and licences', 'Nothing that forces you to publish your code'), ('Trademark application', 'The name is yours'),
                   ('Domains, app stores, cloud: accounts in the company’s name', 'Nobody can walk away with them')]),
    ('6 Customers', [('List of paying customers with amounts', 'The numbers in your deck'), ('The five largest contracts', 'How long, and how they end'), ('Two or three customers for a phone call', 'Ask them first')]),
    ('7 People', [('Appointment letters and freelancer contracts', 'Everyone has one'), ('List of staff with pay and start date', 'What the team costs'), ('Provident fund and insurance, if they apply', 'Paid on time')]),
    ('8 Read me', [('What is missing, and by when it comes', 'The page that builds the most trust'), ('Disputes and legal letters, or “none”', 'Better from you than from someone else')]),
]


def props(wb, title):
    wb.set_properties({'title': title, 'author': 'MindForge Capital', 'subject': 'Template for founders', 'created': WHEN})


def checklist():
    wb = xlsxwriter.Workbook(os.path.join(OUT, 'document-checklist.xlsx'))
    props(wb, 'Documents an investor asks for')
    ws = wb.add_worksheet('Checklist')
    F = lambda **k: wb.add_format(dict({'font_name': 'Arial', 'font_size': 10, 'valign': 'vcenter', 'text_wrap': True, 'font_color': '#1F2D4A'}, **k))
    line = {'bottom': 1, 'bottom_color': '#C9D7F2'}
    ws.hide_gridlines(2)
    ws.set_column('A:A', 44)
    ws.set_column('B:B', 40)
    ws.set_column('C:C', 14)
    ws.set_column('D:D', 14)
    ws.set_column('E:E', 40)
    ws.set_row(0, 28)
    ws.write('A1', 'Documents an investor asks for', F(bold=True, font_size=16, font_color='#' + INK, text_wrap=False))
    ws.merge_range('A2:E2', 'Fill in the yellow columns. “Not needed” counts as done. Share the folder with view-only access, and leave out customers’ personal data.', F(font_color='#' + GREY))
    ws.set_row(1, 20)
    total = sum(len(x[1]) for x in CHECKLIST)
    first, last = 6, 5 + total + len(CHECKLIST) + 1
    rng = 'C%d:C%d' % (first + 1, last)
    ws.write('A4', 'Ready', F(bold=True))
    ws.write_formula('B4', '=COUNTIF(%s,"Yes")+COUNTIF(%s,"Not needed")&" of %d"' % (rng, rng, total), F(bold=True, font_size=14, font_color='#' + BLUE), '1 of %d' % total)
    hd = F(bold=True, font_color='#FFFFFF', bg_color='#' + INK)
    for j, v in enumerate(('Document', 'Why it is asked', 'Ready?', 'By when', 'Where it is, or what is missing')):
        ws.write(5, j, v, hd)
    ws.set_row(5, 22)
    ws.freeze_panes(6, 1)
    r = first
    sect = F(bold=True, bg_color='#DCE8FF', font_color='#' + INK, font_size=11)
    a, b = F(**line), F(font_color='#' + GREY, **line)
    y, yd = F(bg_color='#FFF9DB', align='center', **line), F(bg_color='#FFF9DB', align='center', num_format='d mmm yyyy', **line)
    yl = F(bg_color='#FFF9DB', **line)
    example = True
    for folder, docs in CHECKLIST:
        for j in range(5):
            ws.write(r, j, folder if j == 0 else '', sect)
        ws.set_row(r, 21)
        r += 1
        for doc, why in docs:
            ws.write(r, 0, doc, a)
            ws.write(r, 1, why, b)
            if example:
                ws.write(r, 2, 'Yes', y)
                ws.write_datetime(r, 3, datetime.datetime(2027, 1, 15), yd)
                ws.write(r, 4, 'Example: folder 1, file “certificate.pdf”', yl)
                example = False
            else:
                ws.write_blank(r, 2, None, y)
                ws.write_blank(r, 3, None, yd)
                ws.write_blank(r, 4, None, yl)
            ws.set_row(r, 29 if len(doc) > 44 or len(why) > 41 else 20)
            r += 1
    assert r == last, (r, last)
    ws.data_validation(first, 2, last - 1, 2, {'validate': 'list', 'source': ['Yes', 'No', 'Not needed'], 'error_title': 'Please choose', 'error_message': 'Yes, No or Not needed'})
    ws.data_validation(first, 3, last - 1, 3, {'validate': 'date', 'criteria': '>=', 'value': datetime.date(2020, 1, 1), 'error_title': 'Please enter a date', 'error_message': 'For example 15 Jan 2027'})
    ws.conditional_format(first, 2, last - 1, 2, {'type': 'cell', 'criteria': '==', 'value': '"Yes"', 'format': wb.add_format({'font_color': '#065F46', 'bg_color': '#D1FAE5'})})
    ws.conditional_format(first, 2, last - 1, 2, {'type': 'cell', 'criteria': '==', 'value': '"No"', 'format': wb.add_format({'font_color': '#991B1B', 'bg_color': '#FEE2E2'})})
    ws.set_landscape()
    ws.set_paper(9)
    ws.fit_to_pages(1, 0)
    ws.repeat_rows(5)
    ws.set_footer('&L&9mindforgecapital.com/templates&R&9Page &P of &N')
    wb.close()


# ── the 18-month plan ────────────────────────────────────────────────────────
def plan():
    wb = xlsxwriter.Workbook(os.path.join(OUT, '18-month-plan.xlsx'))
    props(wb, 'Plan for 18 months')
    ws = wb.add_worksheet('Plan')
    base = {'font_name': 'Arial', 'font_size': 10, 'valign': 'vcenter', 'font_color': '#1F2D4A'}
    F = lambda **k: wb.add_format(dict(base, **k))
    money = '#,##0;(#,##0);-'
    inp = {'font_color': '#0000FF', 'bg_color': '#FFF9DB'}
    col = lambda j: xlsxwriter.utility.xl_col_to_name(j)
    ws.hide_gridlines(2)
    ws.set_column(0, 0, 38)
    ws.set_column(1, 1, 13)
    ws.set_column(2, 19, 10.5)
    ws.set_row(0, 28)
    ws.write(0, 0, 'Plan for 18 months', F(bold=True, font_size=16, font_color='#' + INK))
    ws.write(1, 0, 'Change the yellow cells with blue numbers. Everything else is worked out. All amounts in rupees. The figures are an invented example.', F(font_color='#' + GREY))
    bold = F(bold=True)
    # assumptions
    A = [('In the bank today', 300000, money, None), ('New money', 3100000, money, None), ('New money arrives in month', 2, '0', None), ('Customers today', 42, '0', None), ('New customers each month', 8, '0', None),
         ('Of 100 customers, how many leave each month', 0.04, '0%', None), ('A customer pays each month', 500, money, None), ('Serving one customer costs each month', 150, money, None), ('One-time bills, in month 1', 100000, money, None)]
    ws.write(3, 0, 'What we assume', bold)
    for i, (n, v, f, _) in enumerate(A):
        ws.write(4 + i, 0, n, F(bottom=1, bottom_color='#C9D7F2'))
        ws.write_number(4 + i, 1, v, F(num_format=f, bottom=1, bottom_color='#C9D7F2', **inp))
    bank, new, when, cust, add, leave, price, serve, once = ('$B$%d' % (5 + i) for i in range(9))
    v = [x[1] for x in A]
    # months
    H = 18  # header row (0-based) for the months
    ws.write(3, 3, 'What comes out', bold)
    ws.write(H, 0, 'Month', F(bold=True, font_color='#FFFFFF', bg_color='#' + INK))
    ws.write(H, 1, 'Each month', F(bold=True, font_color='#FFFFFF', bg_color='#' + INK, align='right'))
    hd = F(bold=True, font_color='#FFFFFF', bg_color='#' + INK, align='right', num_format='0')
    for m in range(18):
        ws.write_number(H, 2 + m, m + 1, hd)
    fixed = [('Founders’ pay, two people', 80000), ('Trainers', 60000), ('Servers and tools, basic cost', 15000), ('Travel and phone', 15000), ('Accountant, lawyer, fees', 10000), ('Something else', 0)]
    rC, rI, rF, rS, rO, rT, rN, rM, rB = H + 1, H + 2, H + 4, H + 10, H + 11, H + 12, H + 13, H + 14, H + 15
    lab, num = F(bottom=1, bottom_color='#E5ECFA'), F(num_format=money, bottom=1, bottom_color='#E5ECFA')
    whole = F(num_format='0', bottom=1, bottom_color='#E5ECFA')
    strong, snum = F(bold=True, top=1, bottom=1), F(bold=True, top=1, bottom=1, num_format=money)
    vals = {}

    def put(r, c, formula, fmt, value):
        ws.write_formula(r, c, formula, fmt, value)
        vals[(r, c)] = value

    names = [(rC, 'Customers at the end of the month'), (rI, 'Income from customers'), (rS, 'Serving customers'), (rO, 'One-time bills')]
    for r, n in names:
        ws.write(r, 0, n, lab)
        ws.write_blank(r, 1, None, lab)
    ws.write(rF - 1, 0, 'Costs', bold)
    for i, (n, amt) in enumerate(fixed):
        ws.write(rF + i, 0, n, lab)
        ws.write_number(rF + i, 1, amt, F(num_format=money, bottom=1, bottom_color='#E5ECFA', **inp))
    ws.write(rT, 0, 'Costs together', strong)
    ws.write_blank(rT, 1, None, strong)
    ws.write(rN, 0, 'Income minus costs', lab)
    ws.write_blank(rN, 1, None, lab)
    ws.write(rM, 0, 'New money', lab)
    ws.write_blank(rM, 1, None, lab)
    ws.write(rB, 0, 'In the bank at the end of the month', strong)
    ws.write_blank(rB, 1, None, strong)
    c_prev, b_prev = v[3], v[0]
    for m in range(18):
        c, L = 2 + m, col(2 + m)
        P = col(1 + m)
        cv = c_prev * (1 - v[5]) + v[4]
        put(rC, c, '=%s*(1-%s)+%s' % (cust if m == 0 else '%s%d' % (P, rC + 1), leave, add), whole, cv)
        iv = (c_prev + cv) / 2 * v[6]
        put(rI, c, '=(%s+%s%d)/2*%s' % (cust if m == 0 else '%s%d' % (P, rC + 1), L, rC + 1, price), num, iv)
        for i, (_, amt) in enumerate(fixed):
            put(rF + i, c, '=$B%d' % (rF + i + 1), num, amt)
        sv = (c_prev + cv) / 2 * v[7]
        put(rS, c, '=(%s+%s%d)/2*%s' % (cust if m == 0 else '%s%d' % (P, rC + 1), L, rC + 1, serve), num, sv)
        ov = v[8] if m == 0 else 0
        put(rO, c, '=IF(%s$%d=1,%s,0)' % (L, H + 1, once), num, ov)
        tv = sum(a for _, a in fixed) + sv + ov
        put(rT, c, '=SUM(%s%d:%s%d)' % (L, rF + 1, L, rO + 1), snum, tv)
        put(rN, c, '=%s%d-%s%d' % (L, rI + 1, L, rT + 1), num, iv - tv)
        mv = v[1] if m + 1 == v[2] else 0
        put(rM, c, '=IF(%s$%d=%s,%s,0)' % (L, H + 1, when, new), num, mv)
        bv = b_prev + iv - tv + mv
        put(rB, c, '=%s+%s%d+%s%d' % (bank if m == 0 else '%s%d' % (P, rB + 1), L, rN + 1, L, rM + 1), snum, bv)
        c_prev, b_prev = cv, bv
    row = lambda r: '$C$%d:$T$%d' % (r + 1, r + 1)
    get = lambda r: [vals[(r, 2 + m)] for m in range(18)]
    low = min(get(rB))
    neg = [m + 1 for m, x in enumerate(get(rB)) if x < 0]
    out = [('Lowest balance', '=MIN(%s)' % row(rB), low, money), ('In month', '=INDEX(%s,MATCH(MIN(%s),%s,0))' % (row(H), row(rB), row(rB)), get(rB).index(low) + 1, '0'),
           ('Customers after 18 months', '=$T$%d' % (rC + 1), get(rC)[-1], '0'), ('Income in month 18', '=$T$%d' % (rI + 1), get(rI)[-1], money),
           ('Costs in 18 months', '=SUM(%s)' % row(rT), sum(get(rT)), money), ('Income in 18 months', '=SUM(%s)' % row(rI), sum(get(rI)), money),
           ('Money needed, with 15% reserve', '=MAX(0,SUM(%s)-SUM(%s)-%s)*1.15' % (row(rT), row(rI), bank), max(0, sum(get(rT)) - sum(get(rI)) - v[0]) * 1.15, money)]
    for i, (n, f, val, nf) in enumerate(out):
        ws.merge_range(4 + i, 3, 4 + i, 6, n, lab)
        ws.merge_range(4 + i, 7, 4 + i, 8, '', num)
        ws.write_formula(4 + i, 7, f, F(bold=True, num_format=nf, bottom=1, bottom_color='#E5ECFA', font_color='#' + BLUE), val)
    ws.merge_range(12, 3, 12, 12, '', lab)
    ws.write_formula(12, 3, '=IF(MIN(%s)<0,"The money runs out in month "&INDEX(%s,MATCH(TRUE,INDEX(%s<0,0),0))&". Change something.","The money lasts for all 18 months.")' % (row(rB), row(H), row(rB)),
                     F(bold=True, font_color='#' + INK), 'The money runs out in month %d. Change something.' % neg[0] if neg else 'The money lasts for all 18 months.')
    ws.conditional_format(rB, 2, rB, 19, {'type': 'cell', 'criteria': '<', 'value': 0, 'format': wb.add_format({'font_color': '#991B1B', 'bg_color': '#FEE2E2'})})
    ws.write(14, 0, 'Reserve: 15% for surprises, a rule of thumb. Change it in cell H11.', F(font_color='#' + GREY, italic=True))
    ch = wb.add_chart({'type': 'column'})
    ch.add_series({'name': 'In the bank', 'categories': "=Plan!%s" % row(H), 'values': "=Plan!%s" % row(rB), 'fill': {'color': '#' + BLUE}, 'gap': 60, 'invert_if_negative': True, 'invert_if_negative_color': '#DC2626'})
    font = {'name': 'Arial', 'size': 9, 'color': '#' + GREY}
    ch.set_title({'name': 'In the bank at the end of each month', 'name_font': {'name': 'Arial', 'size': 11, 'bold': False, 'color': '#1F2D4A'}, 'overlay': False})
    ch.set_legend({'none': True})
    ch.set_y_axis({'num_format': '#,##0', 'major_gridlines': {'visible': True, 'line': {'color': '#E5ECFA'}}, 'num_font': font, 'line': {'none': True}})
    ch.set_x_axis({'num_font': font, 'name': 'Month', 'name_font': font, 'label_position': 'low'})
    ch.set_size({'width': 1010, 'height': 300})
    ws.insert_chart(rB + 2, 0, ch, {'description': 'Bank balance at the end of each of the 18 months'})
    ws.freeze_panes(0, 2)
    ws.set_landscape()
    ws.set_paper(9)
    ws.fit_to_pages(1, 1)
    ws.set_footer('&L&9mindforgecapital.com/templates')
    wb.close()
    return out


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    deck()
    update()
    checklist()
    for n, _, val, _ in plan():
        print('   %-34s %s' % (n, round(val, 1)))
    for f in sorted(os.listdir(OUT)):
        print('%-34s %5.0f KB' % (f, os.path.getsize(os.path.join(OUT, f)) / 1024))
