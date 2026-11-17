"""Bundle the prototype into one self-contained HTML page for sharing.

Usage:  python tools/build_share_page.py <output.html>

The hosted share page allows no separate CSS/JS files, so this inlines
css/styles.css, js/data.js and js/app.js into a single file. The page shell
(tab bar, toast) is taken from index.html so the two never drift apart.
"""
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
out = Path(sys.argv[1])

index = (root / 'index.html').read_text(encoding='utf-8')
css = (root / 'css' / 'styles.css').read_text(encoding='utf-8')
js = '\n'.join((root / 'js' / name).read_text(encoding='utf-8') for name in ('data.js', 'app.js'))
assert '</script' not in js.lower() and '</style' not in css.lower()

title = re.search(r'<title>.*?</title>', index, re.S).group(0)
font = re.search(r'<link href="https://fonts\.googleapis\.com[^>]*>', index).group(0)
body = re.search(r'<body>(.*?)</body>', index, re.S).group(1)
body = re.sub(r'\s*<script src="[^"]*"></script>', '', body)

out.write_text(
    f'{title}\n{font}\n<style>\n{css}</style>\n{body.strip()}\n<script>\n{js}</script>\n',
    encoding='utf-8',
    newline='\n',
)
print(f'wrote {out} ({out.stat().st_size // 1024} KB)')
