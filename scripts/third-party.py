#!/usr/bin/env python3
"""Writes docs/licences/THIRD-PARTY.txt: the licence texts of everything open source inside Helium.

Run from the project folder after changing a dependency:   python3 scripts/third-party.py
With --check it writes nothing and fails if the file no longer matches the lock files, which is part of the release steps (docs/RELEASING.md).

Every Rust package that can end up in the app on any system is listed (build tools and tests are not).
Where a package offers a choice, MIT is taken. Identical texts are printed once.
"""
import collections, json, pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'docs/licences/THIRD-PARTY.txt'
OWN = {'calendar', 'helium-mcp'}
WANT = re.compile(r'^(licen[cs]e|copying|copyright|notice|unlicense)', re.I)
RULE = '=' * 78

def packages(manifest):
    """The packages reached through normal dependencies, on every target."""
    meta = json.loads(subprocess.run(['cargo', 'metadata', '--locked', '--format-version', '1', '--manifest-path', manifest],
                                     cwd=ROOT, check=True, capture_output=True, text=True).stdout)
    nodes = {n['id']: n for n in meta['resolve']['nodes']}
    seen, todo = set(), [meta['resolve']['root']]
    while todo:
        here = todo.pop()
        if here in seen: continue
        seen.add(here)
        todo += [d['pkg'] for d in nodes[here]['deps'] if any(k['kind'] is None for k in d['dep_kinds'])]
    return [p for p in meta['packages'] if p['id'] in seen and p['name'] not in OWN]

def texts(p):
    """The licence files a package carries: the MIT one when it offers a choice, and any notice."""
    files = sorted(f for f in pathlib.Path(p['manifest_path']).parent.iterdir() if f.is_file() and WANT.match(f.name))
    mit = [f for f in files if 'mit' in f.name.lower()]
    if mit and re.search(r'\bOR\b|/', p['license'] or ''):
        files = mit + [f for f in files if re.match(r'(notice|copyright)', f.name, re.I)]
    return [f.read_text(encoding='utf-8', errors='replace').replace('\r\n', '\n').strip() for f in files]

def main():
    found = {}
    for m in ('src-tauri/Cargo.toml', 'mcp-helper/Cargo.toml'):
        for p in packages(m): found[(p['name'], p['version'])] = p
    names = [f'{n} {v}' for n, v in sorted(found)]
    if '--check' in sys.argv:
        have = re.findall(r'^  - (\S+ \S+) \(', OUT.read_text(encoding='utf-8').split(RULE)[0], re.M)
        if sorted(have) != sorted(names):
            print('third-party: the list is out of date; run python3 scripts/third-party.py', *sorted(set(have) ^ set(names)), sep='\n  ')
            sys.exit(1)
        print(f'third-party: {len(names)} packages, up to date')
        return
    by_text, bare = collections.OrderedDict(), []
    for key in sorted(found):
        t = texts(found[key])
        if not t: bare.append(key)
        for one in t: by_text.setdefault(re.sub(r'\s+', ' ', one), [one, []])[1].append(' '.join(key))
    out = ['Open-source parts of Helium Workspace', '',
           'Helium Workspace is MIT licensed (LICENSE). It is built from the parts below, each under its own licence.', '',
           'Packages under MPL-2.0 are used unchanged; their source is at the address beside each.',
           'The Linux AppImage also carries system libraries copied unchanged from Ubuntu 22.04, among them WebKitGTK,',
           'GTK, GLib and GStreamer (LGPL). Their source and licences: https://packages.ubuntu.com/jammy/', '',
           'Rust packages:']
    for key in sorted(found):
        p = found[key]
        out.append(f"  - {' '.join(key)} ({p['license'] or 'see its text below'}) {p['repository'] or 'https://crates.io/crates/' + key[0]}")
    if bare:
        out += ['', 'These carry no licence file of their own; the licence named above applies, held by their authors:']
        for key in bare: out.append(f"  {' '.join(key)}: {', '.join(re.sub(r' *<[^>]*>', '', a) for a in found[key]['authors']) or 'the contributors at the address above'}")
        out += ['', 'Where that is MIT, these are its terms:', '', (ROOT / 'LICENSE').read_text(encoding='utf-8').split('\n\n', 2)[2].strip()]
    for title, f in [('luau-lsp', 'docs/licences/luau-lsp-LICENSE.txt'), ('webR 0.6.1, with R 4.6.0 (GPL-3). A separate program that Lab › R starts; Helium itself is MIT. Its source: https://github.com/r-wasm/webr and https://cran.r-project.org/src/base/R-4/', 'docs/licences/webR-LICENSE.txt'), ('libgit2', 'docs/licences/libgit2-COPYING.txt'),
                     ('whisper.cpp', 'src-tauri/vendor/whisper-rs-sys/whisper.cpp/LICENSE'),
                     ('Monaco editor', 'web/vendor/monaco/LICENSE'), ('Monaco editor, its own parts', 'web/vendor/monaco/ThirdPartyNotices.txt'),
                     ('PDF.js', 'web/vendor/pdfjs/LICENSE'), ('The document and slide editors of Office', 'web/vendor/office/LICENSES.txt'), ('three.js and three-vrm', 'web/vendor/vrm/LICENSE.txt'),
                     ('pixi.js and pixi-live2d-display', 'web/vendor/live2d/LICENSE.txt')] + [
                     (f'PDF.js: {g.parent.name}/{g.name}', str(g.relative_to(ROOT))) for g in sorted((ROOT / 'web/vendor/pdfjs').glob('*/LICENSE*'))]:
        path = ROOT / f
        if not path.is_file(): sys.exit(f'third-party: {f} is missing')
        out += ['', RULE, title, RULE, '', path.read_text(encoding='utf-8', errors='replace').replace('\r\n', '\n').strip()]
    for one, who in by_text.values(): out += ['', RULE, ', '.join(who), RULE, '', one]
    OUT.write_text('\n'.join(out) + '\n', encoding='utf-8', newline='\n')
    print(f'{OUT.relative_to(ROOT)}: {len(found)} packages, {len(by_text)} texts, {len(bare)} without a file, {OUT.stat().st_size // 1024} KB')

main()
