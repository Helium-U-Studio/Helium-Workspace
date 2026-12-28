import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/**', 'src-tauri/**', 'web/src/**', 'web/vendor/**', 'web-dist/**', 'release/**'] }, // web/src parts are linted joined, as web/app.js
  js.configs.recommended,
  {
    files: ['web/*.js', 'test/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'script',
      globals: { ...globals.browser, module: 'readonly', require: 'readonly', Cities: 'readonly', Cite: 'readonly', Ooxml: 'readonly', Brushes: 'readonly', importScripts: 'readonly', CalendarRecurrence: 'readonly', Cover: 'readonly', Splits: 'readonly', CardGrid: 'readonly', Wall: 'readonly', Sky: 'readonly', RTalk: 'readonly', Folio: 'readonly', Paper: 'readonly', Painted: 'readonly', Markdown: 'readonly', CalendarICS: 'readonly', CozyMusic: 'readonly', Remind: 'readonly', Phone: 'readonly', Narrator: 'readonly', Exporter: 'readonly', Calc: 'readonly', Srs: 'readonly', Refs: 'readonly', Fidget: 'readonly', Pet: 'readonly', G2048: 'readonly', Games: 'readonly', Games2: 'readonly', Games3: 'readonly', Games4: 'readonly', Arcade: 'readonly', Chess: 'readonly', LabCalc: 'readonly', Habits: 'readonly', Sheet: 'readonly', Stats: 'readonly', Plot: 'readonly', Analyse: 'readonly', Plate: 'readonly', Bytecode: 'readonly', SeqId: 'readonly', SeqFormats: 'readonly', SeqTraits: 'readonly', GeneTools: 'readonly', PlFind: 'readonly', NLEvent: 'readonly', Meeting: 'readonly', Review: 'readonly', Speak: 'readonly', Importers: 'readonly', Graph: 'readonly', Ambient: 'readonly', Lsp: 'readonly', AssistText: 'readonly', AssistKinds: 'readonly', Assist: 'readonly' },
    },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  { files: ['test/*.test.js'], languageOptions: { sourceType: 'commonjs', globals: globals.node } },
  { files: ['office/src/*.mjs', 'web/office-frame.js'], languageOptions: { sourceType: 'module', globals: globals.browser } },
  { files: ['scripts/*.mjs', 'office/build.mjs', 'eslint.config.mjs'], languageOptions: { sourceType: 'module', globals: globals.node } },
];
