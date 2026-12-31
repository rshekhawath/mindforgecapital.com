# mindforgecapital.com

The website of MindForge Capital: how Sagar Shekhawath invests personal money in young startups in India, a free startup library, and the application form.

| Folder | What it holds |
|---|---|
| `site/` | The source. Guides in `guides/*.md`, pages in `pages/*.html`, words in `glossary.txt`, the beginner's path in `path.txt`, styles and scripts in `static/` |
| `docs/` | The finished site. **Built from `site/`, never edited by hand** |
| `.github/` | Publishes `docs/` when it changes on `main`, after `site/build.py --check` has found nothing wrong |

## Change something

1. Edit a file in `site/`.
2. Run `python3 site/build.py`. It writes `docs/` and lists broken links, missing pages and wrong headings. Nothing to install.
3. Commit and push `site/` and `docs/` together.

The contact address is typed once with `python3 site/build.py --contact`; later builds keep it. Until then the pages show no address and use their other wording.

The templates offered for download are made by `site/make_downloads.py`, the share picture by `site/make_share.py`, and the line drawings, the logo symbol and the tab icons by `site/make_art.py` (the last two from `site/originals/logo.png`). All three need extra Python packages, named at the top of each file.
