"""Render a captured terminal transcript (.txt) as a terminal-style PNG for the README.

Usage: pip install rich cairosvg
       python docs/render_screenshot.py transcript.txt docs/img/out.png "window title"
"""
import sys, re
from rich.console import Console
from rich.text import Text
import cairosvg
src, out, title = sys.argv[1:4]
con = Console(record=True, width=118, file=open('/dev/null','w'))
for line in open(src).read().rstrip('\n').split('\n'):
    t = Text(line)
    if line.startswith('$'): t.stylize('bold green')
    elif line.startswith('---') and '(' in line: t.stylize('bold cyan')
    elif line.startswith('hybrid'): t.stylize('bold yellow')
    elif line.startswith('Mode'): t.stylize('bold')
    elif line.startswith(('Files:', 'Gold set', 'Q:')): t.stylize('bold')
    elif line.startswith('#'): t.stylize('dim')
    elif line.startswith('STALE'): t.stylize('bold red')
    elif line.startswith(('Up to date', 'Re-indexed')): t.stylize('bold green')
    elif line.lstrip().startswith('*['): t.stylize('bold'); t.highlight_regex(r'https://\S+', 'blue'); t.highlight_regex(r'src/\S+', 'blue')
    elif re.match(r'^\s+\[\d', line): t.highlight_regex(r'https://\S+', 'blue'); t.highlight_regex(r'src/\S+', 'blue')
    elif re.match(r'^\d+\. ', line): t.highlight_regex(r'src/\S+', 'blue'); t.highlight_regex(r'\s-?\d+\.\d{3}\s', 'magenta')
    con.print(t, highlight=False, soft_wrap=False)
svg = con.export_svg(title=title)
svg = re.sub(r'@font-face \{.*?\}\s*', '', svg, flags=re.S).replace('Fira Code, monospace', '"JetBrains Mono"').replace('"Fira Code"', '"JetBrains Mono"')
cairosvg.svg2png(bytestring=svg.encode(), write_to=out, scale=1.6)
