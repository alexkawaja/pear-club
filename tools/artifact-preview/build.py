"""Packs the PEAR Society site into one page for sharing as a private Claude preview.

    python3 tools/artifact-preview/build.py <output-folder>

The output folder gets index.html (page content only: the preview host adds
<html>, <head> and <body>), _local.html (the same inside a full page, for
checking locally), and copies of the assets and content. Not needed for the
real site.
"""
import pathlib, re, shutil, sys

src = pathlib.Path(__file__).resolve().parents[2]
out = pathlib.Path(sys.argv[1]).resolve()
here = pathlib.Path(__file__).resolve().parent

PAGES = [('home', 'index.html'), ('speakers', 'speakers.html'), ('log', 'log.html'),
         ('reflections', 'reflections.html'), ('submit', 'submit.html'), ('history', 'history.html')]

if out.exists():
    shutil.rmtree(out)
(out / 'assets' / 'img').mkdir(parents=True)
shutil.copytree(src / 'assets' / 'css', out / 'assets' / 'css')
shutil.copytree(src / 'assets' / 'js', out / 'assets' / 'js')
for name in ['logo.webp', 'logo-mark.webp']:
    shutil.copy(src / 'assets' / 'img' / name, out / 'assets' / 'img' / name)
shutil.copytree(src / 'content' / 'princeton', out / 'content' / 'princeton')
shutil.copy(here / 'preview-router.js', out / 'assets' / 'js' / 'preview-router.js')

views, seen_ids, scripts = [], set(), []
for view, filename in PAGES:
    html = (src / filename).read_text()
    main = re.search(r'<main id="main">(.*?)</main>', html, re.S).group(1)
    # Element ids must stay unique once the pages share one document.
    for ident in re.findall(r'\sid="([^"]+)"', main):
        if ident in seen_ids:
            main = main.replace(f'id="{ident}"', f'id="{ident}--{view}"')
            print(f'renamed duplicate id "{ident}" in {filename}')
    seen_ids.update(re.findall(r'\sid="([^"]+)"', main))
    for s in re.findall(r'<script src="assets/js/([\w-]+)\.js" defer></script>', html):
        if s not in scripts:
            scripts.append(s)
    hidden = '' if view == 'home' else ' hidden'
    views.append(f'<div class="view" data-view="{view}"{hidden}>{main}</div>')

index = (src / 'index.html').read_text()
fonts = re.search(r'<link rel="stylesheet" href="https://fonts\.googleapis\.com[^>]*>', index).group(0)
theme = re.search(r'<script>try\{.*?</script>', index).group(0)
# Load order: libraries first, page scripts after, the router last.
order = ['markdown', 'content', 'forms']
scripts = order + [s for s in scripts if s not in order] + ['preview-router']

page = '\n'.join([
    '<title>PEAR Society</title>',
    '<meta name="description" content="Preview of the PEAR Society website.">',
    '<link rel="preconnect" href="https://fonts.googleapis.com">',
    '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
    fonts,
    '<link rel="stylesheet" href="assets/css/site.css">',
    theme,
    '<script src="assets/js/site.js"></script>',
    '<main id="main">',
    *views,
    '</main>',
    '<footer class="site-footer" id="site-footer"></footer>',
    *[f'<script src="assets/js/{s}.js" defer></script>' for s in scripts],
    '',
])
(out / 'index.html').write_text(page)
(out / '_local.html').write_text(
    '<!doctype html><html><head><meta charset="utf-8">'
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"></head><body>\n'
    + page + '</body></html>\n')
files = sorted(str(p.relative_to(out)) for p in out.rglob('*') if p.is_file() and p.name not in ('index.html', '_local.html'))
print('built', out, '-', len(files), 'supporting files; scripts:', ', '.join(scripts))
