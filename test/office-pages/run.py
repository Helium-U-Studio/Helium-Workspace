#!/usr/bin/env python3
"""Edits documents at random in the Word editor; after every change each page that was brought up to date in place
is compared with the same page drawn in full (office/src/check.mjs does the comparing).

  cd office && HELIUM_OFFICE_CHECK=1 HELIUM_OFFICE_OUT=/tmp/office-check/vendor/office node build.mjs && cd ..
  cp web/office.html web/office.css web/office-frame.js web/cite.js web/ooxml.js /tmp/office-check/
  python3 test/office-pages/run.py /tmp/office-check [--edits 150] [--seed 1] file.docx ...

Needs Chrome and Python's playwright. Prints one line for each document; the exit code is 1 if any page differed."""
import argparse, base64, functools, http.server, json, os, random, sys, threading
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser(); ap.add_argument('root'); ap.add_argument('files', nargs='+'); ap.add_argument('--edits', type=int, default=150); ap.add_argument('--seed', type=int, default=1)
ap.add_argument('--chrome', default='/usr/bin/google-chrome'); o = ap.parse_args()
HOST = b'<!doctype html><style>html,body,iframe{margin:0;width:100%;height:100%;border:0}</style><script src=/cite.js></script><script src=/ooxml.js></script><iframe id=f src=/office.html></iframe>'

class Serve(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path != '/host.html': return super().do_GET()
        self.send_response(200); self.send_header('Content-Type', 'text/html'); self.send_header('Content-Length', str(len(HOST))); self.end_headers(); self.wfile.write(HOST)

srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Serve, directory=o.root)); threading.Thread(target=srv.serve_forever, daemon=True).start()
OPEN = """async ([b, n]) => { const w = document.getElementById('f').contentWindow; for (let i = 0; i < 100 && !w.Office; i++) await new Promise((r) => setTimeout(r, 100));
  window.ed = await Promise.race([new Promise((_, no) => setTimeout(() => no(new Error('it did not open in 20 s')), 20000)), w.Office.open('word', Uint8Array.from(atob(b), (c) => c.charCodeAt(0)), { name: n, dark: false, reduceMotion: true, changed() {}, closed() {}, note() {}, error() {} })]); }"""
SEEN = "document.getElementById('f').contentWindow.heliumPages"
SPOT = """(r) => { const d = document.getElementById('f').contentDocument, root = [...d.querySelectorAll('*')].find((e) => e.shadowRoot).shadowRoot, l = [...root.querySelectorAll('.dve-print-line')].map((x) => x.getBoundingClientRect()).filter((q) => q.top > 190 && q.bottom < innerHeight - 40 && q.width > 4 && q.height > 4 && q.left >= 0);
  if (!l.length) return null; const q = l[Math.floor(r * l.length)]; return [q.left + Math.min(q.width - 2, q.width * ((r * 997) % 1)), q.top + q.height / 2]; }"""

HEAD = """() => { const f = document.getElementById('f').contentDocument, root = [...f.querySelectorAll('*')].find((e) => e.shadowRoot).shadowRoot;
  for (const s of root.querySelectorAll('.dve-print-page')) { const r = s.getBoundingClientRect(); if (r.top + 40 > 195 && r.top + 40 < innerHeight - 60) return [r.left + r.width / 2, r.top + 40]; if (r.bottom - 40 > 195 && r.bottom - 40 < innerHeight - 60) return [r.left + r.width / 2, r.bottom - 40]; } return null; }"""

def edits(pg, rnd):
    k = pg.keyboard
    word = lambda: ''.join(rnd.choice('etaoinshrdlucmfwypvbgkqjxz') for _ in range(rnd.randint(1, 9)))
    many = lambda key, n: [k.press(key) for _ in range(rnd.randint(1, n))]
    def click():
        s = pg.evaluate(SPOT, rnd.random())
        if s: pg.mouse.click(*s)
    def mark(): click(); many(rnd.choice(['Shift+ArrowRight', 'Shift+ArrowDown', 'Shift+Control+ArrowRight']), 5)
    return [(14, 'type', lambda: k.type(word() + ' ', delay=rnd.choice([0, 15, 40]))), (6, 'enter', lambda: many('Enter', 3)), (6, 'backspace', lambda: many('Backspace', 8)), (3, 'delete', lambda: many('Delete', 5)),
            (12, 'click', click), (4, 'mark and type', lambda: (mark(), k.type(word()))), (4, 'mark and delete', lambda: (mark(), k.press('Delete'))), (7, 'mark and format', lambda: (mark(), k.press(rnd.choice(['Control+b', 'Control+i', 'Control+u', 'Control+e', 'Control+l', 'Control+r', 'Control+j', 'Control+Alt+1', 'Control+Alt+2'])))),
            (3, 'copy and paste', lambda: (mark(), k.press('Control+c'), click(), k.press('Control+v'))), (2, 'cut and paste', lambda: (mark(), k.press('Control+x'), click(), k.press('Control+v'))), (8, 'undo', lambda: many('Control+z', 4)), (4, 'redo', lambda: many('Control+y', 3)),
            (2, 'write in the header', lambda: (pg.evaluate(HEAD) and pg.mouse.dblclick(*pg.evaluate(HEAD)), pg.wait_for_timeout(150), k.type(word()), pg.wait_for_timeout(rnd.choice([0, 200])), k.press('Escape'))),
            (2, 'page break', lambda: k.press('Control+Enter')), (2, 'tab', lambda: k.press(rnd.choice(['Tab', 'Shift+Tab']))), (3, 'line break', lambda: k.press('Shift+Enter')), (6, 'scroll', lambda: (pg.mouse.move(700, 560), pg.mouse.wheel(0, rnd.choice([-1500, -400, 400, 900, 2500])))), (1, 'end', lambda: k.press(rnd.choice(['Control+End', 'Control+Home']))), (3, 'keys', lambda: many(rnd.choice(['ArrowDown', 'ArrowUp', 'ArrowLeft', 'End', 'Home']), 6))]

bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=o.chrome)
    for f in o.files:
        name = os.path.basename(f); rnd = random.Random(f'{o.seed} {name}'); ctx = b.new_context(viewport={'width': 1500, 'height': 950}); pg = ctx.new_page(); errors = []; done = []
        pg.on('pageerror', lambda e: errors.append(str(e)[:300]))
        try:
            pg.goto(f'http://127.0.0.1:{srv.server_port}/host.html'); pg.evaluate(OPEN, [base64.b64encode(open(f, 'rb').read()).decode(), name]); pg.wait_for_timeout(900)
            todo = edits(pg, rnd); first = None; todo[4][2]()
            for i in range(o.edits):
                w, what, run = rnd.choices(todo, [t[0] for t in todo])[0]; done.append(what); run(); pg.wait_for_timeout(rnd.choice([0, 20, 60, 130, 260]))
                if pg.evaluate(f'{SEEN} ? {SEEN}.wrong.length : 0'): first = i; break
            if os.environ.get('SHOT'): pg.screenshot(path=os.environ['SHOT'])
            pg.wait_for_timeout(500); s = pg.evaluate(SEEN) or {'patched': 0, 'full': 0, 'wrong': []}
            print(f"{'WRONG' if s['wrong'] else 'ok   '} {name[:44]:44} patched {s['patched']:5}  in full {s['full']:4}  by shape {s.get('shaped', 0):4}" + (f"  errors {errors[:2]}" if errors else ''), flush=True)
            if s['wrong']:
                bad += 1; x = s['wrong'][0]; a, c = x.get('want', ''), x.get('got', ''); j = next((j for j, (m, n) in enumerate(zip(a, c)) if m != n), min(len(a), len(c)))
                print(f"      after {done[-4:]} (edit {first}), page {x['index'] + 1}: {x['why']}\n      in full  …{a[max(0, j - 160):j + 160]}\n      in place …{c[max(0, j - 160):j + 160]}")
        except Exception as e: print(f'--    {name[:44]:44} not edited: {str(e).splitlines()[0][:140]}', flush=True)
        ctx.close()
    b.close()
sys.exit(1 if bad else 0)
