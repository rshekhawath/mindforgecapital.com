#!/usr/bin/env python3
"""Makes site/static/assets/share.jpg, the picture shown when someone shares a link. Uses the website's own styles, so build the website first.
Needs Pillow, and Google Chrome on a Mac.

    python3 site/build.py && python3 site/make_share.py
"""
import os
import shutil
import subprocess
import tempfile

from PIL import Image

SITE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.join(os.path.dirname(SITE), 'docs')
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
PAGE = """<!DOCTYPE html><html lang="en"><meta charset="utf-8"><link rel="stylesheet" href="site.css"><style>
body{margin:0;width:1200px;height:630px;overflow:hidden}
.sh{position:relative;isolation:isolate;width:1200px;height:630px;box-sizing:border-box;padding:54px 64px;color:#fff;background:radial-gradient(circle at 50% 100%,#fff 5px,transparent 5.7px) 50% 100%/20px 11px repeat-x,var(--field)}
.sh::before{content:"";position:absolute;z-index:-1;left:380px;top:-190px;width:1010px;height:1010px;background:url(rosette.svg) center/contain no-repeat;-webkit-mask:linear-gradient(90deg,transparent 18%,#000 50%);mask:linear-gradient(90deg,transparent 18%,#000 50%)}
.sh .lg{display:flex;align-items:center;gap:17px;font:700 33px/1 var(--display);letter-spacing:-.022em}.sh .lg img{width:68px;height:60px;padding:5px 8px;border-radius:17px;background:#fff;object-fit:contain}.sh .lg span{font-weight:500;opacity:.85}
.sh h1{margin:62px 0 0;width:600px;color:#fff;font-size:64px;line-height:1.03;letter-spacing:-.038em;max-width:none;text-wrap:balance}
.sh p.w{position:absolute;left:64px;bottom:52px;margin:0;font:600 25px/1 var(--display);color:#dbe7ff}
.sh .cq{position:absolute;right:50px;top:178px;width:470px;font-size:15.4px;animation:none;transform:rotate(-4deg)}.sh .cq-date,.sh .cq::after{display:none}.sh .cq-n b{min-width:0}
</style><body><div class="sh"><div class="lg"><img src="mark.webp" alt=""><b>MindForge <span>Capital</span></b></div>
<h1>Early cheques for founders who have already built something.</h1><p class="w">mindforgecapital.com</p>
<div class="cq"><div class="cq-top"><img src="mark.webp" alt="">MindForge Capital</div><p class="cq-l">Pay<b>The founders</b></p>
<div class="cq-m"><p class="cq-l">Rupees<b>Fifteen lakh</b></p><div class="cq-n">₹<b>15,00,000</b></div></div>
<p class="cq-s"><span>For something people<br>can already use</span><span>&nbsp;</span></p><p class="cq-e">SPECIMEN 0000 0000 NOT A REAL CHEQUE</p></div></div>"""

tmp = tempfile.mkdtemp()
try:
    for name in ('site.css', 'rosette.svg', 'waves.svg', 'e-money.svg', 'mark.webp'):
        shutil.copy(os.path.join(DOCS, 'assets', name), tmp)
    css = os.path.join(tmp, 'site.css')
    with open(css, encoding='utf-8') as f:
        text = f.read().replace('/assets/', '')
    with open(css, 'w', encoding='utf-8') as f:
        f.write(text)
    with open(os.path.join(tmp, 'share.html'), 'w', encoding='utf-8') as f:
        f.write(PAGE)
    shot = os.path.join(tmp, 'share.png')
    subprocess.run([CHROME, '--headless=new', '--user-data-dir=' + os.path.join(tmp, 'profile'), '--no-first-run', '--hide-scrollbars', '--force-device-scale-factor=2',
                    '--window-size=1200,630', '--screenshot=' + shot, 'file://' + os.path.join(tmp, 'share.html')], check=True, capture_output=True, timeout=50)
    img = Image.open(shot).convert('RGB').resize((1200, 630), Image.LANCZOS)
    out = os.path.join(SITE, 'static', 'assets', 'share.jpg')
    img.save(out, quality=90, optimize=True, progressive=True, subsampling=0)
    print('share.jpg', img.size, os.path.getsize(out) // 1024, 'KB')
finally:
    shutil.rmtree(tmp, ignore_errors=True)
