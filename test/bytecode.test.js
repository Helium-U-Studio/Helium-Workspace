// Compiled code read into lines (web/bytecode.js), with what luau-lsp 1.71.0 and Python's dis print.
const test = require('node:test'), assert = require('node:assert');
const B = require('../web/bytecode.js');
const LUAU = "Function 0 (add):\nR0: number [argument]\n    3: \treturn a + b\nADD R2 R0 R1\nRETURN R2 1\n\nFunction 1 (??):\n    6: for i = 1, 3 do\nLOADN R3 1\nL0: GETIMPORT R4 2 [print]\nREMARK allocation: table template 1\n    9: return { add = add }\nL1: DUPTABLE R1 4\nRETURN R1 1\n\n";
test('Luau: functions, the source line of each instruction, remarks', () => {
  const r = B.read('luau', LUAU); assert.deepStrictEqual(r.functions.map((f) => [f.name, f.ops]), [['add', 2], ['main', 4]]);
  assert.deepStrictEqual(r.lines.filter((l) => l.kind === 'op').map((l) => [l.op, l.line]), [['ADD', 3], ['RETURN', 3], ['LOADN', 6], ['GETIMPORT', 6], ['DUPTABLE', 9], ['RETURN', 9]]);
  assert.deepStrictEqual(r.lines.filter((l) => l.kind === 'note').map((l) => l.text), ['allocation: table template 1']); assert.strictEqual(r.lines.filter((l) => l.kind === 'info' && l.text).length, 1);
});
test('Python and Rust', () => {
  const p = B.read('python', 'Function 0 (<module>):\n    1: def f(a):\n  LOAD_CONST               0 (<code object f>)\n  MAKE_FUNCTION            0\n\nFunction 1 (f):\n    2: return a\n  LOAD_FAST                0 (a)\n  RETURN_VALUE\n'); assert.deepStrictEqual(p.functions.map((f) => [f.name, f.ops]), [['<module>', 2], ['f', 2]]); assert.strictEqual(p.lines.find((l) => l.op === 'LOAD_FAST').line, 2);
  const m = B.read('rust', 'fn add(_1: i32, _2: i32) -> i32 {\n    let mut _0: i32;\n    bb0: {\n        _0 = Add(copy _1, copy _2);\n        return;\n    }\n}'); assert.strictEqual(m.functions[0].name, 'add(_1: i32, _2: i32)'); assert.ok(B.read('rust', 'add:\n\tleaq\t(%rdi,%rsi), %rax\n\tretq\n').functions[0].ops === 2);
});
test('a mistake in the code is told with its line, and anything else is only text', () => {
  assert.deepStrictEqual(B.read('luau', "SyntaxError(1,11): Expected identifier when parsing expression, got '='\n"), { lines: [], functions: [], error: "Expected identifier when parsing expression, got '='", errorLine: 1 });
  for (const t of ['', null, undefined, '\u0000', '<img src=x>', 'x\n'.repeat(30000)]) { const r = B.read('luau', t); assert.ok(r.lines.length <= B.LINES_MAX); } assert.strictEqual(B.read('luau', 'x\n'.repeat(30000)).cut, 30000);
});
test('what an instruction does', () => { assert.match(B.meaning('luau', 'GETIMPORT'), /worked out once/); assert.match(B.meaning('python', 'LOAD_FAST'), /local/); assert.strictEqual(B.meaning('luau', 'constructor'), ''); assert.strictEqual(B.meaning('rust', 'ADD'), ''); });
