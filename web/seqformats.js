// Sequence files in every common format (3.0.1 test 4), for Sequence ID, the Lab's sequence
// toolbox and the Library's sequence view. Pure: no page, no network, no clock.
//
// Text: FASTA (any extension; PIR/NBRF too), FASTQ, GenBank, EMBL, Clustal, Stockholm, NEXUS,
// PHYLIP (interleaved, sequential, relaxed), GFF3 with a ##FASTA section, SAM, tab-separated
// (name<TAB>sequence), and bare sequence (with or without GenBank-style numbers).
// Binary: ABI/AB1 traces, SCF traces, SnapGene .dna. Gzip is recognised (isGzip) and unpacked by
// the caller first: a browser does that with DecompressionStream, which is asynchronous.
//
// Every parser returns records { name, seq, qual } where seq is the letters as written (gaps and
// case removed later by the caller's own clean step) and qual, when the format has one, is an
// array of Phred scores. Nothing is ever "fixed" silently: a note says what was done.
(function (root) {
  'use strict';
  const RECORDS_KEPT = 5000; // records read from one file; the count goes on past this
  const NAME_MAX = 120;
  const EXTENSIONS = [
    'fasta', 'fa', 'fna', 'ffn', 'faa', 'frn', 'fas', 'fsa', 'mpfa', 'seq', 'txt', 'nt', 'aa', 'pir', 'nbrf',
    'fastq', 'fq', 'gb', 'gbk', 'genbank', 'gbff', 'gp', 'embl', 'emb', 'aln', 'clustal', 'sto', 'stk', 'stockholm',
    'nex', 'nexus', 'nxs', 'phy', 'phylip', 'gff', 'gff3', 'sam', 'tab', 'tsv', 'ab1', 'abi', 'ab', 'scf', 'dna', 'gz',
  ];
  const FORMAT_NAMES = {
    fasta: 'FASTA', pir: 'PIR/NBRF', fastq: 'FASTQ', genbank: 'GenBank', embl: 'EMBL', clustal: 'Clustal', stockholm: 'Stockholm',
    nexus: 'NEXUS', phylip: 'PHYLIP', gff: 'GFF3', sam: 'SAM', tab: 'tab-separated', plain: 'plain sequence',
    abi: 'ABI trace', scf: 'SCF trace', snapgene: 'SnapGene',
  };
  const cut = (s) => String(s || '').trim().slice(0, NAME_MAX);
  const lines = (text) => String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const phred33 = (q) => { const out = new Array(q.length); for (let i = 0; i < q.length; i++) out[i] = q.charCodeAt(i) - 33; return out; };
  const finish = (format, records, total, note = '') => ({ format, formatName: FORMAT_NAMES[format] || format, records: records.slice(0, RECORDS_KEPT), total: Math.max(total, records.length), truncated: Math.max(total, records.length) > RECORDS_KEPT, note });

  // ---------- text formats ----------
  function fasta(text) {
    const out = [];
    let cur = null, total = 0, pir = false;
    const ls = lines(text);
    for (let i = 0; i < ls.length; i++) {
      const line = ls[i];
      if (line.startsWith('>')) {
        total++;
        // PIR/NBRF: ">P1;name" then a description line, and the sequence ends with *
        const m = /^>[A-Z][A-Z0-9];(.*)$/.exec(line);
        if (m) { pir = true; i++; cur = { name: cut(m[1]) || `Sequence ${total}`, seq: '' }; } else cur = { name: cut(line.slice(1)) || `Sequence ${total}`, seq: '' };
        if (out.length < RECORDS_KEPT) out.push(cur); else cur = null;
      } else if (line.startsWith(';')) continue; // a comment line, in old FASTA
      else if (line.trim()) {
        if (!cur && !out.length) { total++; cur = { name: 'Sequence 1', seq: '' }; out.push(cur); }
        if (cur) cur.seq += line.trim().replace(/\*$/, '');
      }
    }
    return finish(pir ? 'pir' : 'fasta', out, total);
  }
  // four lines a read as written by most machines, but the sequence and qualities may wrap: the
  // sequence runs to the "+" line and the qualities until there are as many as bases
  function fastq(text) {
    const ls = lines(text), out = [];
    let total = 0, bad = 0;
    for (let i = 0; i < ls.length;) {
      if (!ls[i].startsWith('@')) { if (ls[i].trim()) bad++; i++; continue; }
      const name = cut(ls[i].slice(1));
      let seq = '';
      i++;
      while (i < ls.length && !ls[i].startsWith('+')) seq += ls[i++].trim();
      i++; // the "+" line
      let q = '';
      // a quality line may itself start with @; a line that starts the next read is "@name"
      // with a "+" line two below it
      while (i < ls.length && q.length < seq.length) {
        if (q.length && ls[i].startsWith('@') && i + 2 < ls.length && ls[i + 2].startsWith('+')) break;
        q += ls[i++].trim();
      }
      total++;
      if (q.length !== seq.length) { bad++; continue; }
      if (out.length < RECORDS_KEPT) out.push({ name: name || `Read ${total}`, seq, qual: phred33(q) });
    }
    return finish('fastq', out, total, bad ? `${bad} damaged read${bad === 1 ? '' : 's'} (qualities not matching the bases) left out.` : '');
  }
  function genbank(text) {
    const out = [];
    let cur = null, inSeq = false, total = 0;
    for (const line of lines(text)) {
      if (line.startsWith('LOCUS')) { total++; cur = { name: cut(line.split(/\s+/)[1]) || `Record ${total}`, seq: '', def: '' }; inSeq = false; if (out.length < RECORDS_KEPT) out.push(cur); continue; }
      if (!cur) continue;
      if (line.startsWith('DEFINITION')) cur.def = line.slice(10).trim();
      else if (line.startsWith('ORIGIN')) inSeq = true;
      else if (line.startsWith('//')) { inSeq = false; cur = null; } else if (inSeq) cur.seq += line.replace(/[\s\d]+/g, '');
    }
    out.forEach((r) => { if (r.def) r.name = cut(`${r.name} ${r.def.replace(/\.$/, '')}`); delete r.def; });
    const empty = out.filter((r) => !r.seq).length;
    return finish('genbank', out, total, empty ? `${empty} record${empty === 1 ? ' has' : 's have'} no sequence (no ORIGIN section).` : '');
  }
  function embl(text) {
    const out = [];
    let cur = null, inSeq = false, total = 0;
    for (const line of lines(text)) {
      if (line.startsWith('ID   ')) { total++; cur = { name: cut(line.slice(5).split(';')[0]) || `Record ${total}`, seq: '', def: '' }; inSeq = false; if (out.length < RECORDS_KEPT) out.push(cur); continue; }
      if (!cur) continue;
      if (line.startsWith('DE   ') && !cur.def) cur.def = line.slice(5).trim();
      else if (line.startsWith('SQ   ')) inSeq = true;
      else if (line.startsWith('//')) { inSeq = false; cur = null; } else if (inSeq) cur.seq += line.replace(/[\s\d]+/g, '');
    }
    out.forEach((r) => { if (r.def) r.name = cut(`${r.name} ${r.def.replace(/\.$/, '')}`); delete r.def; });
    return finish('embl', out, total);
  }
  // alignments where each line is "name  letters" and the blocks repeat the names
  function blocks(text, skip, format) {
    const order = [], by = new Map();
    for (const line of lines(text)) {
      if (!line.trim() || skip(line)) continue;
      const m = /^(\S+)\s+(\S+)/.exec(line);
      if (!m) continue;
      if (!by.has(m[1])) { by.set(m[1], ''); order.push(m[1]); }
      by.set(m[1], by.get(m[1]) + m[2]);
    }
    return finish(format, order.map((n) => ({ name: cut(n), seq: by.get(n) })), order.length);
  }
  const clustal = (text) => blocks(text, (l) => /^(CLUSTAL|MUSCLE|PROBCONS|MSAPROBS|T-COFFEE)/i.test(l) || /^\s/.test(l), 'clustal');
  const stockholm = (text) => blocks(text, (l) => l.startsWith('#') || l.startsWith('//'), 'stockholm');
  function nexus(text) {
    const t = String(text || '');
    const m = /\bmatrix\b([\s\S]*?);/i.exec(t);
    if (!m) return finish('nexus', [], 0, 'No MATRIX block found.');
    const order = [], by = new Map();
    for (const raw of m[1].split('\n')) {
      const line = raw.replace(/\[[^\]]*\]/g, '').trim(); // [comments]
      if (!line) continue;
      const q = /^'([^']*)'\s+(.*)$/.exec(line) || /^(\S+)\s+(.*)$/.exec(line);
      if (!q) continue;
      const name = q[1], seq = q[2].replace(/\s+/g, '');
      if (!by.has(name)) { by.set(name, ''); order.push(name); }
      by.set(name, by.get(name) + seq);
    }
    return finish('nexus', order.map((n) => ({ name: cut(n), seq: by.get(n) })), order.length);
  }
  // first line "taxa letters"; names then letters, interleaved or sequential, strict (10-character
  // names) or relaxed (a space after the name)
  const SEQ_CHARS = /^[A-Za-z*?.~-]*$/;
  function phylip(text) {
    const ls = lines(text).filter((l) => l.trim());
    const head = /^\s*(\d+)\s+(\d+)/.exec(ls[0] || '');
    if (!head) return finish('phylip', [], 0, 'The first line should say how many sequences and how long.');
    const n = Number(head[1]), len = Number(head[2]);
    const letters = (str) => str.replace(/\s+/g, '');
    const split = (line) => {
      const m = /^(\S+)\s+(.*)$/.exec(line);
      // strict PHYLIP: the name fills the first 10 columns, and the letters may follow at once
      if (!m || m[1].length > 10) return [line.slice(0, 10).trim(), line.slice(10)];
      return [m[1], m[2]];
    };
    const good = (recs) => recs.length === n && recs.every((r) => r.seq.length === len && SEQ_CHARS.test(r.seq));
    // sequential: each name, then its letters over as many lines as it takes
    const seqRecs = [];
    for (let i = 1; i < ls.length && seqRecs.length < n;) {
      const [name, rest] = split(ls[i++]);
      const r = { name: cut(name), seq: letters(rest) };
      while (r.seq.length < len && i < ls.length) r.seq += letters(ls[i++]);
      seqRecs.push(r);
    }
    if (good(seqRecs)) return finish('phylip', seqRecs, n);
    // interleaved: n named lines, then blocks of n lines without names, in the same order
    const recs = ls.slice(1, 1 + n).map((l) => { const [name, rest] = split(l); return { name: cut(name), seq: letters(rest) }; });
    ls.slice(1 + n).forEach((l, k) => { if (recs[k % n]) recs[k % n].seq += letters(l); });
    const bad = recs.filter((r) => r.seq.length !== len).length;
    return finish('phylip', recs, n, bad ? `${bad} sequence${bad === 1 ? ' is' : 's are'} not the length the first line gives.` : '');
  }
  function gff(text) {
    const t = String(text || '');
    const at = t.search(/^##FASTA\s*$/m);
    if (at < 0) return finish('gff', [], 0, 'This GFF file has features but no sequence (no ##FASTA section).');
    const r = fasta(t.slice(at).replace(/^##FASTA\s*\n/, ''));
    return { ...r, format: 'gff', formatName: FORMAT_NAMES.gff };
  }
  // SAM: reads aligned to a reference. Secondary and supplementary lines repeat a read and are left
  // out; a read on the reverse strand is written reverse-complemented in SAM, and is kept as written.
  function sam(text) {
    const out = [];
    let total = 0, reverse = 0;
    for (const line of lines(text)) {
      if (!line || line.startsWith('@')) continue;
      const f = line.split('\t');
      if (f.length < 11) continue;
      const flag = Number(f[1]) || 0;
      if (flag & 0x900) continue;
      if (f[9] === '*') continue;
      total++;
      if (flag & 0x10) reverse++;
      if (out.length < RECORDS_KEPT) out.push({ name: cut(f[0]) || `Read ${total}`, seq: f[9], qual: f[10] && f[10] !== '*' && f[10].length === f[9].length ? phred33(f[10]) : undefined });
    }
    return finish('sam', out, total, reverse ? `${reverse} read${reverse === 1 ? ' is' : 's are'} on the reverse strand, so written reverse-complemented (as SAM stores them).` : '');
  }
  function tab(text) {
    const out = [];
    for (const line of lines(text)) { const m = /^([^\t]+)\t([A-Za-z*.-]+)\s*$/.exec(line); if (m && out.length < RECORDS_KEPT) out.push({ name: cut(m[1]), seq: m[2] }); }
    return finish('tab', out, out.length);
  }
  // bare letters: spaces, line breaks and GenBank-style position numbers are ignored
  const plain = (text) => {
    const seq = lines(text).map((l) => l.replace(/[\s\d]+/g, '')).join('');
    return finish('plain', seq ? [{ name: 'Sequence 1', seq }] : [], seq ? 1 : 0);
  };

  /** Which text format this is, by its first lines (the file name only settles a tie). */
  function detect(text, name = '') {
    const ls = lines(String(text).slice(0, 20000));
    const first = ls.findIndex((l) => l.trim());
    const l0 = first >= 0 ? ls[first] : '';
    const ext = String(name).toLowerCase().split('.').pop();
    if (l0.startsWith('>')) return 'fasta';
    if (l0.startsWith('LOCUS')) return 'genbank';
    if (l0.startsWith('ID   ') && /\nSQ {3}/.test(String(text))) return 'embl';
    if (/^(CLUSTAL|MUSCLE|PROBCONS|MSAPROBS|T-COFFEE)/i.test(l0)) return 'clustal';
    if (/^# STOCKHOLM/.test(l0)) return 'stockholm';
    if (/^#NEXUS/i.test(l0)) return 'nexus';
    if (/^##gff-version/.test(l0)) return 'gff';
    if (/^@(HD|SQ|RG|PG|CO)\t/.test(l0)) return 'sam';
    if (l0.startsWith('@')) {
      // FASTQ: "@name", letters, "+", qualities; a headerless SAM line has tabs instead
      const rest = ls.slice(first + 1).filter((l) => l.trim());
      if (rest.slice(0, 6).some((l) => l.startsWith('+'))) return 'fastq';
    }
    if (/^\s*\d+\s+\d+\s*$/.test(l0) || (/^\s*\d+\s+\d+/.test(l0) && ['phy', 'phylip'].includes(ext))) return 'phylip';
    const f = l0.split('\t');
    if (f.length >= 11 && /^\d+$/.test(f[1]) && /^[A-Za-z=.*]+$/.test(f[9])) return 'sam';
    if (/^[^\t]+\t[A-Za-z*.-]+\s*$/.test(l0) && ls.slice(first, first + 5).filter((l) => l.trim()).every((l) => /^[^\t]+\t[A-Za-z*.-]+\s*$/.test(l))) return 'tab';
    return 'plain';
  }
  const TEXT = { fasta, fastq, genbank, embl, clustal, stockholm, nexus, phylip, gff, sam, tab, plain };
  /** Reads sequence text in any of the text formats: { format, formatName, records, total, truncated, note }. */
  function parseText(text, name = '') {
    return TEXT[detect(text, name)](text);
  }

  // ---------- binary formats ----------
  const u8 = (b) => (b instanceof Uint8Array ? b : new Uint8Array(b));
  const isGzip = (b) => { const x = u8(b); return x.length > 2 && x[0] === 0x1f && x[1] === 0x8b; };
  const ascii = (x, at, n) => { let s = ''; for (let i = 0; i < n && at + i < x.length; i++) s += String.fromCharCode(x[at + i]); return s; };
  function kindOfBytes(b) {
    const x = u8(b);
    if (ascii(x, 0, 4) === 'ABIF') return 'abi';
    if (ascii(x, 0, 4) === '.scf') return 'scf';
    if (x[0] === 0x09 && ascii(x, 5, 8) === 'SnapGene') return 'snapgene';
    if (isGzip(x)) return 'gzip';
    // a text file: no NUL bytes in the first few kilobytes
    for (let i = 0; i < Math.min(x.length, 8192); i++) if (x[i] === 0) return 'binary';
    return 'text';
  }
  // ABIF (Applied Biosystems): a directory of tagged entries. PBAS is the base calls (2 = edited by
  // the software, 1 = as called), PCON the quality of each, SMPL the sample name.
  function abi(b) {
    const x = u8(b), v = new DataView(x.buffer, x.byteOffset, x.byteLength);
    if (x.length < 34) return finish('abi', [], 0, 'This trace file is cut short.');
    const count = v.getInt32(18), dir = v.getInt32(26);
    if (dir < 0 || count < 0) return finish('abi', [], 0, 'This trace file is damaged.');
    const tags = {};
    for (let i = 0; i < count && dir + i * 28 + 28 <= x.length; i++) {
      const at = dir + i * 28;
      const name = ascii(x, at, 4), num = v.getInt32(at + 4), size = v.getInt32(at + 16);
      const off = size <= 4 ? at + 20 : v.getInt32(at + 20); // four bytes or less sit in the entry itself
      tags[`${name}${num}`] = { off, size, n: v.getInt32(at + 12) };
    }
    const bytesOf = (t) => (t && t.off >= 0 && t.off + t.size <= x.length ? x.subarray(t.off, t.off + t.size) : null);
    const base = bytesOf(tags.PBAS2) || bytesOf(tags.PBAS1);
    if (!base) return finish('abi', [], 0, 'This trace file has no base calls.');
    const seq = ascii(base, 0, base.length);
    const qb = bytesOf(tags.PCON2) || bytesOf(tags.PCON1);
    const qual = qb && qb.length === seq.length ? Array.from(qb) : undefined;
    const sm = bytesOf(tags.SMPL1);
    const name = sm && sm.length > 1 ? ascii(sm, 1, Math.min(sm[0], sm.length - 1)) : '';
    return finish('abi', seq ? [{ name: cut(name) || 'Trace', seq, qual }] : [], seq ? 1 : 0, seq ? '' : 'This trace has no bases called.');
  }
  // SCF (Staden): a 128-byte header, then the base calls; version 3 stores them field by field,
  // older versions as 12-byte records
  function scf(b) {
    const x = u8(b), v = new DataView(x.buffer, x.byteOffset, x.byteLength);
    if (x.length < 128) return finish('scf', [], 0, 'This trace file is cut short.');
    const n = v.getUint32(12), off = v.getUint32(24), version = parseFloat(ascii(x, 36, 4)) || 0;
    if (!n || off + n * (version >= 3 ? 12 : 12) > x.length) return finish('scf', [], 0, 'This trace file has no base calls.');
    let seq = '';
    const qual = [];
    for (let i = 0; i < n; i++) {
      let ch, pa, pc, pg, pt;
      if (version >= 3) { const at = off + 4 * n; pa = x[at + i]; pc = x[at + n + i]; pg = x[at + 2 * n + i]; pt = x[at + 3 * n + i]; ch = x[at + 4 * n + i]; } else { const at = off + 12 * i; pa = x[at + 4]; pc = x[at + 5]; pg = x[at + 6]; pt = x[at + 7]; ch = x[at + 8]; }
      const c = String.fromCharCode(ch).toUpperCase();
      seq += c;
      qual.push({ A: pa, C: pc, G: pg, T: pt }[c] ?? Math.max(pa, pc, pg, pt));
    }
    return finish('scf', [{ name: 'Trace', seq, qual }], 1);
  }
  // SnapGene: packets of type (1 byte), length (4 bytes, big-endian), data. Packet 0 is the DNA:
  // a byte of flags (circular, strands) then the letters.
  function snapgene(b) {
    const x = u8(b), v = new DataView(x.buffer, x.byteOffset, x.byteLength);
    let at = 0, seq = '', circular = false;
    while (at + 5 <= x.length) {
      const type = x[at], len = v.getUint32(at + 1);
      if (at + 5 + len > x.length) break;
      if (type === 0 && len >= 1) { circular = (x[at + 5] & 1) === 1; seq = ascii(x, at + 6, len - 1); break; }
      at += 5 + len;
    }
    return finish('snapgene', seq ? [{ name: 'SnapGene sequence', seq }] : [], seq ? 1 : 0, seq ? (circular ? 'A circular sequence (a plasmid): it is read from SnapGene\'s origin.' : '') : 'No DNA found in this SnapGene file.');
  }
  /**
   * Reads a file's bytes: the binary formats directly, anything else as UTF-8 text. A gzip file
   * returns { needsGunzip: true }: unpack it and call this again.
   */
  function parseBytes(b, name = '') {
    const kind = kindOfBytes(b);
    // a damaged binary file is said to be damaged, never thrown out of here
    const safely = (fn, format) => { try { return fn(b); } catch { return finish(format, [], 0, 'This file is damaged: its parts point outside it.'); } };
    if (kind === 'abi') return safely(abi, 'abi');
    if (kind === 'scf') return safely(scf, 'scf');
    if (kind === 'snapgene') return safely(snapgene, 'snapgene');
    if (kind === 'gzip') return { needsGunzip: true, format: 'gzip', formatName: 'gzip', records: [], total: 0, truncated: false, note: '' };
    if (kind === 'binary') return finish('binary', [], 0, 'This is not a sequence file Helium can read.');
    return parseText(new TextDecoder('utf-8').decode(u8(b)), name);
  }

  // ---------- quality ----------
  /** Mean and lowest Phred score of a read, or null when the format has none. */
  function qualStats(qual) {
    if (!Array.isArray(qual) || !qual.length) return null;
    let sum = 0, min = Infinity;
    for (const q of qual) { sum += q; if (q < min) min = q; }
    return { mean: sum / qual.length, min };
  }
  /**
   * Cuts low-quality ends: from each end, while the mean of a window of `window` bases is under
   * `minQ`. Returns { seq, qual, cut5, cut3 }. With no qualities nothing is cut.
   */
  function qualityTrim(seq, qual, minQ = 20, window = 4) {
    if (!Array.isArray(qual) || qual.length !== seq.length) return { seq, qual, cut5: 0, cut3: 0 };
    const n = seq.length, w = Math.max(1, Math.min(window, n));
    const meanAt = (i) => { let s = 0; for (let k = i; k < i + w; k++) s += qual[k]; return s / w; };
    let a = 0;
    while (a + w <= n && meanAt(a) < minQ) a++;
    while (a < n && qual[a] < minQ) a++; // and the poor bases at the front of the first good window
    let z = n;
    while (z - w >= a && meanAt(z - w) < minQ) z--;
    while (z > a && qual[z - 1] < minQ) z--;
    if (a >= z || a + w > n) return { seq: '', qual: [], cut5: n, cut3: 0 };
    return { seq: seq.slice(a, z), qual: qual.slice(a, z), cut5: a, cut3: n - z };
  }

  const api = { EXTENSIONS, FORMAT_NAMES, RECORDS_KEPT, detect, parseText, parseBytes, isGzip, kindOfBytes, qualStats, qualityTrim, TEXT, abi, scf, snapgene };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SeqFormats = api;
})(typeof window !== 'undefined' ? window : globalThis);
