#!/usr/bin/env python3
"""Turns docs/functional-design.md into an illustrated page. Usage: build.py <out dir> <hero.jpg>   Needs: pip install markdown pillow"""
import html, json, pathlib, re, shutil, sys
import markdown
from PIL import Image
root = pathlib.Path(__file__).parents[2]
out = pathlib.Path(sys.argv[1]); (out / 'art').mkdir(parents=True, exist_ok=True)
shutil.copy(sys.argv[2], out / 'hero.jpg'); shutil.copy(root / 'docs/screens.jpg', out)
PICS = {'Command': 'command', 'Mine': 'icon-mine', 'Solar': 'icon-solar', 'Habitat': 'icon-habitat', 'Life dome': 'icon-life', 'Waterworks': 'icon-water', 'Ice': 'icon-seam-ice', 'Refinery': 'icon-refinery', 'Vault': 'icon-vault',
        'Turret': 'icon-turret', 'Shield': 'icon-shield', 'Reactor': 'icon-reactor', 'Silo': 'icon-silo', 'Engine': 'icon-engine', 'Greyline': 'icon-seam-selenium', 'Ember': 'icon-seam-asteros',
        'Verdite': 'icon-seam-crystalite', 'Nightglass': 'icon-seam-quazinc', 'Scout': 'icon-scout', 'Fighter': 'icon-fighter', 'Bastion': 'icon-bastion', 'Blast': 'icon-blast', 'Scatter': 'icon-scatter',
        'Burner': 'icon-burner', 'Breaker': 'icon-breaker', 'Decoy': 'icon-decoy'}
# What of a face always shows, from the back to the front.
PIECES = ('body', 'coat', 'collar', 'head', 'feeler1', 'feeler2', 'monocle', 'hat')
FACES = {'Magistrate Vex': 'kryll', 'Uncle Odo': 'motkaj', 'The Elder': 'brakkat', 'Wren': 'wren'}
def art(name): shutil.copy(root / f'design/art/{name}.webp', out / 'art'); return f'art/{name}.webp'
def face(name):
    """The game moves the pieces of a face, so here they are put together again. The ones that only show now and then are left out."""
    baked, sheet = json.loads((root / 'design/art/figures.json').read_text())[name], Image.open(root / f'design/art/figure-{name}.webp').convert('RGBA')
    whole = Image.new('RGBA', baked['frame'])
    for piece in PIECES:
        if piece in baked['parts']:
            x, y, w, h, left, top = baked['parts'][piece]
            whole.alpha_composite(sheet.crop((left, top, left + w, top + h)), (x, y))
    whole.save(out / f'art/{name}.webp'); return f'art/{name}.webp'
md = (root / 'docs/functional-design.md').read_text()
title, rest = md.split('<!-- hero -->', 1); intro, rest = rest.split('\n## ', 1)
body = markdown.markdown('## ' + rest, extensions=['tables', 'sane_lists'])
sections = re.findall(r'<h2>(.*?)</h2>', body); slug = lambda t: re.sub(r'[^a-z]+', '-', t.lower()).strip('-')
body = re.sub(r'<h2>(.*?)</h2>', lambda m: f'</section><section><h2 id="{slug(m[1])}">{m[1]}</h2>', body).replace('</section>', '', 1) + '</section>'
for word, pic in PICS.items():
    body = re.sub(rf'<td>{word}</td>', lambda m: f'<td class="pic"><img src="{art(pic)}" alt=""><span>{word}</span></td>', body, count=1)
for who, pic in FACES.items():
    body = body.replace(f'<td><strong>{who}</strong>, the', f'<td class="face"><img src="{face(pic)}" alt=""><strong>{who}</strong>, the', 1)
body = body.replace('<table>', '<div class="scroll"><table class="stack">').replace('</table>', '</table></div>')
body = body.replace('<img alt="The ten screens" src="screens.jpg" />', '<img alt="Ten phone screens: colony, scanner, ship fitting, hauler, contacts, a call, a barrage, a battle, a ramming run and a win" src="screens.jpg">')
steps = [['First rock'], ['Company'], ['Unclaimed', 'The long haul'], ['The Magistrate'], ['Dry dock', 'Answering fire'], ['Crossfire'], ['The harbour']]
route = '<ol class="route">' + ''.join('<li>' + '<i>or</i>'.join(f'<b>{html.escape(n)}</b>' for n in s) + '</li>' for s in steps) + '</ol>'
body = body.replace('<!-- route -->', route)
SHAPES = {  # rock positions in percent, with size; the first is yours and the last a rival
    'The ring': [(50, 86, 16), (18, 66, 11), (82, 66, 12), (16, 32, 12), (84, 32, 10), (50, 13, 15)],
    'Two clusters': [(18, 76, 16), (34, 88, 10), (14, 50, 11), (38, 64, 9), (66, 34, 10), (88, 46, 11), (82, 16, 16)],
    'The long drift': [(12, 82, 16), (28, 66, 10), (43, 56, 12), (58, 44, 11), (73, 32, 10), (88, 18, 16)],
    'The core': [(15, 82, 15), (50, 50, 30), (84, 84, 10), (13, 26, 10), (56, 11, 9), (87, 20, 15)],
    'The wreck field': [(16, 80, 14), (34, 60, 7), (50, 82, 8), (24, 32, 8), (48, 36, 7), (66, 60, 9), (84, 76, 7), (70, 28, 7), (46, 12, 8), (88, 14, 14)],
    'The slow orbit': [(24, 76, 16), (66, 82, 10), (86, 54, 11), (12, 40, 10), (40, 24, 9), (78, 20, 15)]}
def shape(name, rocks):
    kinds = ['ally'] + ['wild'] * (len(rocks) - 2) + ['kryll']
    pics = ''.join(f'<img src="{art("pebble-" + k)}" alt="" style="left:{x}%;top:{y}%;width:{w}%">' for (x, y, w), k in zip(rocks, kinds))
    return f'<figure><div>{"<i></i>" if name == "The slow orbit" else ""}{pics}</div><figcaption>{name}</figcaption></figure>'
body = body.replace('<!-- maps -->', '<div class="maps">' + ''.join(shape(*s) for s in SHAPES.items()) + '</div><p>Examples. Your rock is green and a rival is red.</p>')
body = re.sub(r'<h3>(\d)\. ', r'<h3 class="stage"><span>\1</span>', body)
css = (pathlib.Path(__file__).parent / 'page.css').read_text()
script = "new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true})"
(out / 'index.html').write_text(f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Asteroid Alliance design</title>
<meta name="claude:search" content="Functional design for a portrait asteroid colony game: story, characters, nine contracts, one mystery and two endings, colony needs, battles, rules and a quick game. A long illustrated page to read, dark, with rendered asteroids, ships and alien portraits. Also called a game design document or GDD.">
<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;600&family=Chakra+Petch:wght@600;700&display=swap">
<style>{css}</style><script>{script}</script></head><body>
<header><div><h1>Asteroid Alliance</h1>{markdown.markdown(intro)}</div></header>
<nav class="scroll">{''.join(f'<a href="#{slug(s)}">{s}</a>' for s in sections)}</nav><main>{body}</main></body></html>''')
