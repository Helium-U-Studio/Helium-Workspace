// What a message at the bottom of the window may still say while Private is on (Stream privacy).
// Pure: no page, no state. Loaded by the page and by test/cover.test.js.
//
// A message is the app's own words with, now and then, something of yours in them. The app puts
// your things in “curly quotes”; those are covered, and so is anything that gives a person or a
// folder away by its shape: addresses, folders, file names. What is left tells you what happened.
// Before 3.3.1 every message said only "Notification", so a failed download looked like nothing.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Cover = factory();
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';
  const HIDDEN = '“•••”';
  const BARE = '•••';
  const RULES = [
    [/“[^”]*(?:”|$)/g, HIDDEN], // an unclosed quote is covered to the end
    [/"[^"]*(?:"|$)/g, HIDDEN],
    [/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, BARE], // web and file addresses
    [/[^\s@(<]+@[^\s@]+\.[^\s@)>]+/g, BARE], // email
    // a folder: from its start to the end of the sentence, because folder names have spaces
    [/(?:\b[a-z]:[\\/]|\\\\|~[\\/]|(?<![\w.])\/(?=[^\s/]+\/))[^\n]*?(?=[.!?](?:\s|$)|$)/gi, BARE],
    // a file name: letters, digits and the like with an extension on the end
    [/(?<![\w•])[\p{L}\p{N}_()[\]-][\p{L}\p{N}_()[\]-]*(?:\.[\p{L}\p{N}_()[\]-]+)*\.[a-z][a-z0-9]{1,5}\b/giu, BARE],
  ];
  const MAX = 300; // a longer message is a detail nobody reads on a stream

  /** The message with everything that could be yours covered. */
  function message(text) {
    let s = String(text == null ? '' : text).slice(0, MAX * 4);
    for (const [re, to] of RULES) s = s.replace(re, to);
    return s.length > MAX ? s.slice(0, MAX - 1) + '…' : s;
  }
  return { message, HIDDEN, BARE, MAX };
});
