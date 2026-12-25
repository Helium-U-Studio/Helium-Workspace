'use strict';
const test = require('node:test'), assert = require('node:assert'), { spawnSync } = require('node:child_process'), R = require('../web/rtalk.js');
const hasR = spawnSync('Rscript', ['--version']).status === 0;
const inR = (code) => { const r = spawnSync('Rscript', ['--vanilla', '-e', code], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C.UTF-8' } }); assert.strictEqual(r.status, 0, r.stderr); return r.stdout; };
const spans = (code) => R.statements(code).map((s) => `${s.from}-${s.to}${s.open ? '…' : ''}`).join(' ');

test('text becomes one line of ASCII that R reads back the same', { skip: !hasR }, () => {
  for (const t of ['', 'x <- "a\\b"', "it's\n\ttab", 'é中😀 µ', '"; system("ls"); "', '\\n is not a line', '%s {x} $y `z`', '\u0001\u0002\u007f']) {
    const q = R.quote(t);
    assert.ok(!/[^\x20-\x7e]/.test(q), q);
    assert.strictEqual(inR(`cat(paste(utf8ToInt(${q}), collapse=" "))`), [...t].map((c) => c.codePointAt(0)).join(' ') || '', JSON.stringify(t));
  }
  assert.strictEqual(R.quote('a\0b\r\nc'), '"ab\\nc"');
});
test('messages are taken out of the output wherever the pieces are cut', () => {
  const whole = 'one\n\u0001{"t":"a"}\u0002\npartial\u0001{"t":"b","m":"x\\n"}\u0002\n more\n\u0001{"t":"c"}\u0002\r\n\nend';
  for (let cut = 1; cut < whole.length; cut++) {
    const r = new R.Reader(); let text = ''; const msgs = [];
    for (let i = 0; i < whole.length; i += cut) for (const p of r.feed(whole.slice(i, i + cut))) if (p.msg) msgs.push(p.msg.t + text.length); else text += p.text;
    assert.strictEqual(text, 'one\npartial more\n\nend', `cut ${cut}`);
    assert.deepStrictEqual(msgs, ['a4', 'b11', 'c17'], `cut ${cut}`);
  }
  assert.deepStrictEqual(new R.Reader().feed('\u0001not json\u0002'), [{ text: 'not json' }]);
  assert.deepStrictEqual([...R.bytes('00ff10')], [0, 255, 16]);
});
test('statements', () => {
  assert.strictEqual(spans('x <- 1\ny <- 2'), '1-1 2-2');
  assert.strictEqual(spans('# note\n\nx <- c(1,\n  2, # two )\n  3)\n\nmean(x)'), '3-5 7-7');
  assert.strictEqual(spans('ggplot(d) +\n  geom_line() +\n\n  theme_bw()\nx'), '1-4 5-5');
  assert.strictEqual(spans('d |>\n  head()\nd %>%\n  tail()'), '1-2 3-4');
  assert.strictEqual(spans('f <- function(a,\n   b)\n{\n  a + b\n}\nf(1, 2)'), '1-5 6-6');
  assert.strictEqual(spans('if (x > 1)\n  print(1)\ny'), '1-2 3-3');
  assert.strictEqual(spans('for (i in 1:3)\n  print(i)\nrepeat\n  break'), '1-2 3-4');
  assert.strictEqual(spans('s <- "a\nb # c ("\nt'), '1-2 3-3');
  assert.strictEqual(spans("r <- r\"(a ) \" ' \n )\"\nt"), '1-2 3-3');
  assert.strictEqual(spans("r <- R'--[ ]' ]- ]--'\nt"), '1-1 2-2');
  assert.strictEqual(spans('sapply(x, \\(k)\n k + 1)\n`odd name (` <- 2\nz'), '1-2 3-3 4-4');
  assert.strictEqual(spans('x <-'), '1-1…'); assert.strictEqual(spans('f(1,'), '1-1…'); assert.strictEqual(spans('"abc'), '1-1…'); assert.strictEqual(spans('if (a) b else'), '1-1…');
  assert.strictEqual(spans('x;y\nz'), '1-1 2-2'); assert.strictEqual(spans(''), ''); assert.strictEqual(spans('}\nx'), '1-1 2-2');
  assert.ok(R.whole('mean(x)') && R.whole('') && R.whole('# only') && !R.whole('mean(x') && !R.whole('x +') && !R.whole('function(a)'));
});
test('the statement under the caret, and where the caret goes', () => {
  const c = 'a <- 1\n\n# about b\nb <- c(1,\n  2)\n\nd';
  assert.deepStrictEqual(R.statementAt(c, 1), { from: 1, to: 1, next: 4 });
  assert.deepStrictEqual(R.statementAt(c, 2), { from: 4, to: 5, next: 7 }, 'from an empty line: the next one');
  assert.deepStrictEqual(R.statementAt(c, 5), { from: 4, to: 5, next: 7 }, 'from its middle: all of it');
  assert.deepStrictEqual(R.statementAt(c, 7), { from: 7, to: 7, next: 8 });
  assert.strictEqual(R.statementAt('x\n\n', 3), null);
  assert.strictEqual(R.wordAt('  stats::sd(x)', 9), 'stats::sd'); assert.strictEqual(R.wordAt('mean(x)', 7), '');
});
test('the statements are those R itself finds', { skip: !hasR }, () => {
  const code = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src-tauri/r/helium.R'), 'utf8') + '\nx <- 1\nif (x) y <- 2 else {\n z <- 3 }\n-1\nf <- function(x) x^2 -\n 1\n';
  // the helper is one local({…}); what is inside it is a better test
  const inside = code.replace(/^local\(\{$/m, '').replace(/^\}\)$/m, '');
  const fs = require('node:fs'), at = require('node:path').join(require('node:os').tmpdir(), `helium-rtalk-${process.pid}.R`);
  fs.writeFileSync(at, inside);
  const got = inR(`e <- parse(${R.quote(at)}, keep.source=TRUE, encoding="UTF-8"); s <- attr(e,"srcref"); a <- sapply(s, function(k) k[1]); b <- sapply(s, function(k) k[3]); cat(paste0(a,"-",b))`);
  fs.rmSync(at);
  // two on one line (a; b) are run together, so they are one here
  assert.strictEqual(spans(inside), [...new Set(got.trim().split(' '))].join(' '));
});
test('sheets named in code', { skip: !hasR }, () => {
  assert.deepStrictEqual(R.sheetsIn('x <- read_sheet("Growth 1")\n# read_sheet("no")\ny <- read_sheet( name = \'It\\\'s\' ); z <- read_sheet("Growth 1"); "read_sheet(\'text\')"'), ['Growth 1', "It's"]);
  assert.deepStrictEqual(R.sheetsIn('read_sheet(x)'), []);
  for (const n of ['Growth 1', 'é中😀', '', 'x'.repeat(80)]) {
    const f = inR(`n <- utf8ToInt(enc2utf8(${R.quote(n)})); h <- 7; for (k in n) h <- (h * 31 + k) %% 2147483647; cat(sprintf("s%.0f-%d.csv", h, length(n)))`);
    assert.strictEqual(R.sheetFile(n), f);
  }
  const rows = [['a', 'b "q"', 'c,d'], ['1', '', ' x '], [2.5, null, 'two\nlines']];
  assert.strictEqual(inR(`d <- read.csv(text=${R.quote(R.csv(rows))}, check.names=FALSE); cat(names(d), nrow(d), d[2,3], sep="|")`), 'a|b "q"|c,d|2|two\nlines');
  assert.strictEqual(R.varName('Growth curve (1)'), 'growth_curve_1'); assert.strictEqual(R.varName('2024 data'), 'x2024_data'); assert.strictEqual(R.varName('中文'), 'data1'); assert.strictEqual(R.varName('for'), 'xfor');
});
test('R Markdown in parts', () => {
  const r = R.report(['---', 'title: "My report"', 'author: Me', '---', '# One', 'Mean is `r mean(x)`.', '```{r setup, include=FALSE}', 'knitr::opts_chunk$set(echo = FALSE, fig.width = 6)', 'x <- 1', '```', 'Text', '```r', 'not_run()', '```', '```{r plot-a, fig.cap="A, B", echo=TRUE}', 'plot(x)', '```', '~~~ {r}', 'y', '~~~', '```{python}', 'no', '```', '```{r}', '#| echo: true', '#| fig-cap: "C"', 'z', '```'].join('\n'));
  assert.strictEqual(r.title, 'My report'); assert.strictEqual(r.author, 'Me');
  assert.deepStrictEqual(r.parts.map((p) => (p.md ? 'md' : p.label || 'code')), ['md', 'setup', 'md', 'plot-a', 'code', 'md', 'code']);
  const [, setup, text, a, y, , z] = r.parts;
  assert.ok(setup.opts.include === false && /x <- 1/.test(setup.code) && !/knitr/.test(setup.code) && setup.line === 8);
  assert.ok(/not_run/.test(text.md));
  assert.ok(a.opts.echo && a.opts['fig.cap'] === 'A, B' && a.opts['fig.width'] === 6 && a.line === 16);
  assert.ok(y.opts.echo === false && y.code === 'y');
  assert.ok(z.opts.echo === true && z.opts['fig.cap'] === 'C' && z.code.trim() === 'z', JSON.stringify(z));
  assert.deepStrictEqual(R.inline('a `r x` b `r y + 1` `code`').codes, ['x', 'y + 1']);
  assert.deepStrictEqual(R.report('').parts, []); assert.strictEqual(R.report('```{r}\nx').parts[0].code, 'x', 'a chunk that is never closed');
});
