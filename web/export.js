// Open-format export helpers (CSV), kept free of the page so they can be unit-tested.
(function (root) {
  'use strict';

  // One CSV cell (RFC 4180): quoted when it holds a comma, quote or line break. Text that a
  // spreadsheet would run as a formula (= + - @ or a tab/return first) gets a leading
  // apostrophe, so opening an export can never execute something a note happened to say.
  function cell(value) {
    let s = value == null ? '' : String(value);
    // a plain number such as -3 or +1.5e2 is left alone: it cannot run as anything
    if (/^[=+\-@\t\r]/.test(s) && !/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  // rows: arrays of values. Lines end with CRLF, as the format asks.
  const csv = (rows) => rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';

  // A UTF-8 byte-order mark, so Excel reads accents and emoji correctly.
  const BOM = '﻿';

  const api = { cell, csv, BOM };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Exporter = api;
})(typeof window !== 'undefined' ? window : globalThis);
