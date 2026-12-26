// New Word documents, PowerPoint decks and Excel workbooks, written by Helium itself (3.7.3): blank ones, templates, and
// the turning of one kind of content into another. Content is a plain list of blocks:
//
//   { t: 'h', l: 0…6, runs }   a heading; 0 is the title of the whole thing
//   { t: 'p', runs, style }    a paragraph; style: 'subtitle', 'quote', 'caption', 'code', 'small', 'right'
//   { t: 'li', l, o, runs }    a list item, l levels in, o = numbered
//   { t: 'img', data, type, w, h, alt, mark }    { t: 'table', rows: [[runs]], head }    { t: 'break' }
//   runs: [{ text, b, i, u, s, sup, sub, code, link, colour, omml }]
//
// Pure: bytes in, bytes out, so all of it can be tested in Node. Nothing here reads a file.
(function (root) {
  'use strict';

  // eslint-disable-next-line no-control-regex -- XML allows none of these; a file with one in it does not open
  const esc = (t) => String(t == null ? '' : t).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const enc = new TextEncoder();
  const EMU_PX = 9525, TW_PX = 15;

  // ---- a zip file ----
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  async function deflate(b) {
    if (b.length < 200 || typeof CompressionStream !== 'function') return null;
    try { const out = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); return out.length < b.length ? out : null; } catch { return null; }
  }
  /** parts: [name, text or bytes]; the first is [Content_Types].xml, as Word expects. */
  async function zip(parts) {
    const files = [], central = []; let at = 0;
    const head = (sig, size) => { const b = new Uint8Array(size), v = new DataView(b.buffer); v.setUint32(0, sig, true); return [b, v]; };
    for (const [name, data] of parts) {
      const n = enc.encode(name), raw = typeof data === 'string' ? enc.encode(data) : data, small = /\.(png|jpe?g|gif)$/i.test(name) ? null : await deflate(raw), body = small || raw;
      const common = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0x0800, true); v.setUint16(o + 4, small ? 8 : 0, true); v.setUint16(o + 6, 0, true); v.setUint16(o + 8, 0x21, true); v.setUint32(o + 10, crc(raw), true); v.setUint32(o + 14, body.length, true); v.setUint32(o + 18, raw.length, true); v.setUint16(o + 22, n.length, true); };
      const [l, lv] = head(0x04034b50, 30); common(lv, 4);
      const [c, cv] = head(0x02014b50, 46); cv.setUint16(4, 20, true); common(cv, 6); cv.setUint32(42, at, true);
      files.push(l, n, body); central.push(c, n); at += 30 + n.length + body.length;
    }
    const size = central.reduce((s, x) => s + x.length, 0), [e, ev] = head(0x06054b50, 22);
    ev.setUint16(8, parts.length, true); ev.setUint16(10, parts.length, true); ev.setUint32(12, size, true); ev.setUint32(16, at, true);
    const out = new Uint8Array(at + size + 22); let p = 0;
    for (const x of [...files, ...central, e]) { out.set(x, p); p += x.length; }
    return out;
  }

  const PIC = { 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/gif': 'gif' };
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const rels = (list) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, target, ext]) => `<Relationship Id="${id}" Type="${type.startsWith('http') ? type : `${REL}/${type}`}" Target="${esc(target)}"${ext ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;
  const types = (list) => `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/>${list.map(([p, t]) => `<Override PartName="/${p}" ContentType="application/${t}+xml"/>`).join('')}</Types>`;
  const core = (o) => `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(o.title)}</dc:title><dc:creator>${esc(o.author)}</dc:creator>${o.when ? `<dcterms:created xsi:type="dcterms:W3CDTF">${esc(o.when)}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${esc(o.when)}</dcterms:modified>` : ''}</cp:coreProperties>`;
  const app = `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Helium Workspace</Application></Properties>`;
  const themeXml = (c, major, minor) => `${HEAD}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Helium"><a:themeElements><a:clrScheme name="Helium">${[['dk1', c.dk1], ['lt1', c.lt1], ['dk2', c.dk2], ['lt2', c.lt2], ...c.accents.map((x, i) => [`accent${i + 1}`, x]), ['hlink', c.link || c.accents[0]], ['folHlink', c.link || c.accents[0]]].map(([k, v]) => `<a:${k}><a:srgbClr val="${v}"/></a:${k}>`).join('')}</a:clrScheme><a:fontScheme name="Helium"><a:majorFont><a:latin typeface="${esc(major)}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="${esc(minor)}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${[6350, 12700, 19050].map((w) => `<a:ln w="${w}"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>`).join('')}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
  const ACCENTS = ['2F6FDE', 'D9822B', '2E9E6B', '8A5CD6', 'C8453B', '3AA0B8'];

  // ===================================================================================== documents
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"';
  /** How a document looks: the fonts, the size of the text in half points, the space between lines (240 = single). */
  const LOOKS = {
    clean: { head: 'Calibri', body: 'Calibri', size: 22, line: 276, after: 160, colour: '1F4E9E' },
    essay: { head: 'Times New Roman', body: 'Times New Roman', size: 24, line: 360, after: 160, colour: '000000' },
    science: { head: 'Arial', body: 'Cambria', size: 21, line: 264, after: 120, colour: '12395B' },
    warm: { head: 'Georgia', body: 'Georgia', size: 21, line: 288, after: 140, colour: '8A3B12' },
    resume: { head: 'Calibri', body: 'Calibri', size: 21, line: 252, after: 60, colour: '1F6F5C' },
  };

  function stylesXml(k) {
    const f = (n) => `<w:rFonts w:ascii="${n}" w:hAnsi="${n}" w:cs="${n}"/>`;
    const st = (id, name, ppr, rpr, more = '') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/>${more}<w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
    const next = '<w:next w:val="Normal"/>', col = `<w:color w:val="${k.colour}"/>`, sz = (n) => `<w:sz w:val="${n}"/><w:szCs w:val="${n}"/>`;
    const h = (n, size, before) => st(`Heading${n}`, `heading ${n}`, `<w:keepNext/><w:keepLines/><w:spacing w:before="${before}" w:after="80" w:line="264" w:lineRule="auto"/><w:outlineLvl w:val="${n - 1}"/>`, `${f(k.head)}<w:b/>${n > 3 ? '<w:i/>' : ''}${col}${sz(size)}`, next);
    return `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>${f(k.body)}${sz(k.size)}<w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="${k.after}" w:line="${k.line}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="1F5FBF"/><w:u w:val="single"/></w:rPr></w:style>
${st('Title', 'Title', '<w:contextualSpacing/><w:spacing w:after="120" w:line="240" w:lineRule="auto"/>', `${f(k.head)}<w:b/>${col}${sz(k.size + 22)}`, next)}
${st('Subtitle', 'Subtitle', '<w:spacing w:after="240"/>', `<w:color w:val="5F6B7A"/>${sz(k.size + 4)}`, next)}
${h(1, k.size + 10, 360)}${h(2, k.size + 5, 280)}${h(3, k.size + 2, 220)}${h(4, k.size, 200)}${h(5, k.size, 200)}${h(6, k.size, 200)}
${st('ListBullet', 'List Bullet', '<w:contextualSpacing/><w:numPr><w:numId w:val="1"/></w:numPr>', '')}
${st('ListNumber', 'List Number', '<w:contextualSpacing/><w:numPr><w:numId w:val="2"/></w:numPr>', '')}
${st('Quote', 'Quote', `<w:pBdr><w:left w:val="single" w:sz="18" w:space="12" w:color="${k.colour}"/></w:pBdr><w:ind w:left="480" w:right="480"/>`, '<w:i/><w:color w:val="404854"/>')}
${st('Caption', 'caption', '<w:spacing w:before="60" w:after="240" w:line="240" w:lineRule="auto"/>', `<w:color w:val="4A5563"/>${sz(k.size - 3)}`, next)}
${st('Code', 'Code', '<w:shd w:val="clear" w:color="auto" w:fill="F2F4F7"/><w:contextualSpacing/><w:spacing w:line="240" w:lineRule="auto"/>', `<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:noProof/>${sz(k.size - 3)}`)}
${st('Small', 'Small', '<w:spacing w:after="60"/>', `<w:color w:val="5F6B7A"/>${sz(k.size - 3)}`)}
${st('Bibliography', 'Bibliography', '<w:ind w:left="567" w:hanging="567"/>', '')}
${st('Header', 'header', '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>', `<w:color w:val="6B7684"/>${sz(k.size - 4)}`)}
${st('Footer', 'footer', '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>', `<w:color w:val="6B7684"/>${sz(k.size - 4)}`)}
<w:style w:type="table" w:styleId="HeliumTable"><w:name w:val="Helium Table"/><w:basedOn w:val="TableNormal"/><w:qFormat/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:tblPr><w:tblStyleRowBandSize w:val="1"/><w:tblBorders><w:top w:val="single" w:sz="8" w:space="0" w:color="${k.colour}"/><w:bottom w:val="single" w:sz="8" w:space="0" w:color="${k.colour}"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="D5DAE1"/></w:tblBorders><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblStylePr w:type="firstRow"><w:rPr><w:b/></w:rPr><w:tcPr><w:tcBorders><w:bottom w:val="single" w:sz="8" w:space="0" w:color="${k.colour}"/></w:tcBorders></w:tcPr></w:tblStylePr></w:style></w:styles>`;
  }
  const numberingXml = (extra) => {
    const lvls = (fn) => Array.from({ length: 9 }, (_, i) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/>${fn(i)}<w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${425 * (i + 1)}" w:hanging="425"/></w:pPr>${''}</w:lvl>`).join('');
    const dot = lvls((i) => `<w:numFmt w:val="bullet"/><w:lvlText w:val="${['•', '–', '▪'][i % 3]}"/>`), num = lvls((i) => `<w:numFmt w:val="${['decimal', 'lowerLetter', 'lowerRoman'][i % 3]}"/><w:lvlText w:val="%${i + 1}."/>`);
    return `${HEAD}<w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${dot}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${num}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num><w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>${Array.from({ length: extra }, (_, i) => `<w:num w:numId="${3 + i}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join('')}</w:numbering>`;
  };
  const wField = (code, shown) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>${shown}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;

  /**
   * A Word document from blocks. o: { look, title, author, when, header, pageNumbers, columns, letter }
   * (letter = US paper; otherwise A4). Returns the bytes of the file.
   */
  async function docx(blocks, o = {}) {
    const k = LOOKS[o.look] || LOOKS.clean, media = [], links = new Map(), relList = [['rId1', 'styles', 'styles.xml'], ['rId2', 'numbering', 'numbering.xml'], ['rId3', 'theme', 'theme/theme1.xml'], ['rId4', 'settings', 'settings.xml']];
    const paper = o.letter ? [12240, 15840] : [11906, 16838], margin = o.margin || 1304, cols = o.columns === 2 ? 2 : 1, wide = (paper[0] - margin * 2 - (cols - 1) * 360) / cols;
    let ids = 1, lists = 0, listOpen = false;
    const add = (type, target, ext) => { const id = `rId${relList.length + 1}`; relList.push([id, type, target, ext]); return id; };
    const run = (r) => {
      if (r.omml) return /^<m:oMath(Para)?[\s>]/.test(r.omml) ? r.omml : '';
      const p = `${r.code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' : ''}${r.b ? '<w:b/>' : ''}${r.i ? '<w:i/>' : ''}${r.s ? '<w:strike/>' : ''}${/^[0-9A-F]{6}$/i.test(r.colour || '') ? `<w:color w:val="${r.colour}"/>` : ''}${r.u && !r.link ? '<w:u w:val="single"/>' : ''}${r.sup || r.sub ? `<w:vertAlign w:val="${r.sup ? 'superscript' : 'subscript'}"/>` : ''}`;
      const props = r.link ? `<w:rPr><w:rStyle w:val="Hyperlink"/>${p}</w:rPr>` : p ? `<w:rPr>${p}</w:rPr>` : '';
      const body = String(r.text || '').split(/(\n|\t)/).map((t) => (t === '\n' ? '<w:br/>' : t === '\t' ? '<w:tab/>' : t ? `<w:t xml:space="preserve">${esc(t)}</w:t>` : '')).join('');
      const x = body ? `<w:r>${props}${body}</w:r>` : '';
      if (!r.link || !/^(https?:|mailto:)/i.test(r.link) || !x) return x;
      if (!links.has(r.link)) links.set(r.link, add('hyperlink', r.link, true));
      return `<w:hyperlink r:id="${links.get(r.link)}">${x}</w:hyperlink>`;
    };
    const runs = (list) => (list || []).map(run).join('');
    const para = (style, list, more = '') => `<w:p>${style || more ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${more}</w:pPr>` : ''}${runs(list)}</w:p>`;
    const picture = (b) => {
      const ext = PIC[b.type]; if (!ext || !b.data || !b.data.length) return '';
      const name = `image${media.length + 1}.${ext}`; media.push([`word/media/${name}`, b.data]);
      const id = add('image', `media/${name}`), max = wide / TW_PX, w0 = Math.max(1, b.w || 400), h0 = Math.max(1, b.h || 300), s = Math.min(1, max / w0, 800 / h0), cx = Math.round(w0 * s * EMU_PX), cy = Math.round(h0 * s * EMU_PX), n = ids++;
      return `<w:p><w:pPr><w:keepNext/><w:spacing w:before="120" w:after="60" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}"${b.alt ? ` descr="${esc(b.alt)}"` : ''}${b.mark ? ` title="${esc(b.mark)}"` : ''}/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="${name}"/><pic:cNvPicPr><a:picLocks noChangeAspect="1"/></pic:cNvPicPr></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
    };
    const table = (b) => {
      const n = Math.max(1, ...b.rows.map((r) => r.length)), w = Math.floor(wide / n);
      const cell = (c) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${para('', c || [])}</w:tc>`;
      return `<w:tbl><w:tblPr><w:tblStyle w:val="HeliumTable"/><w:tblW w:w="${w * n}" w:type="dxa"/><w:tblLook w:val="0420" w:firstRow="${b.head === false ? 0 : 1}" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(n)}</w:tblGrid>${b.rows.map((r, i) => `<w:tr><w:trPr><w:cantSplit/>${i === 0 && b.head !== false ? '<w:tblHeader/>' : ''}</w:trPr>${Array.from({ length: n }, (_, c) => cell(r[c])).join('')}</w:tr>`).join('')}</w:tbl>${para('', [])}`;
    };
    const STYLE = { subtitle: 'Subtitle', quote: 'Quote', caption: 'Caption', code: 'Code', small: 'Small', reference: 'Bibliography' };
    const body = blocks.map((b) => {
      const more = b.right ? '<w:jc w:val="right"/>' : b.centre ? '<w:jc w:val="center"/>' : '';
      if (b.t !== 'li') listOpen = false;
      if (b.t === 'h') return para(b.l ? `Heading${Math.min(6, b.l)}` : 'Title', b.runs, more);
      if (b.t === 'li') { const l = Math.min(8, Math.max(0, b.l || 0)); if (b.o && !listOpen) { lists++; } listOpen = !!b.o || (listOpen && l > 0); return para(b.o ? 'ListNumber' : 'ListBullet', b.runs, `<w:numPr><w:ilvl w:val="${l}"/><w:numId w:val="${b.o ? 2 + lists : 1}"/></w:numPr>`); }
      if (b.t === 'img') return picture(b);
      if (b.t === 'table') return b.rows.length ? table(b) : '';
      if (b.t === 'break') return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
      return para(STYLE[b.style] || '', b.runs, more);
    }).join('');
    const foot = o.pageNumbers !== false, sect = [];
    if (o.header) sect.push(`<w:headerReference w:type="default" r:id="${add('header', 'header1.xml')}"/>`);
    if (foot) sect.push(`<w:footerReference w:type="default" r:id="${add('footer', 'footer1.xml')}"/>`);
    const over = [['word/document.xml', 'vnd.openxmlformats-officedocument.wordprocessingml.document.main'], ['word/styles.xml', 'vnd.openxmlformats-officedocument.wordprocessingml.styles'], ['word/numbering.xml', 'vnd.openxmlformats-officedocument.wordprocessingml.numbering'], ['word/settings.xml', 'vnd.openxmlformats-officedocument.wordprocessingml.settings'], ['word/theme/theme1.xml', 'vnd.openxmlformats-officedocument.theme'],
      ...(o.header ? [['word/header1.xml', 'vnd.openxmlformats-officedocument.wordprocessingml.header']] : []), ...(foot ? [['word/footer1.xml', 'vnd.openxmlformats-officedocument.wordprocessingml.footer']] : []), ['docProps/core.xml', 'vnd.openxmlformats-package.core-properties'], ['docProps/app.xml', 'vnd.openxmlformats-officedocument.extended-properties']];
    return zip([
      ['[Content_Types].xml', types(over)],
      ['_rels/.rels', rels([['rId1', 'officeDocument', 'word/document.xml'], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml']])],
      ['word/document.xml', `${HEAD}<w:document ${W}><w:body>${body || '<w:p/>'}<w:sectPr>${sect.join('')}<w:pgSz w:w="${paper[0]}" w:h="${paper[1]}"/><w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}" w:header="624" w:footer="624" w:gutter="0"/><w:cols w:space="360"${cols > 1 ? ` w:num="${cols}"` : ''}/></w:sectPr></w:body></w:document>`],
      ['word/_rels/document.xml.rels', rels(relList)], ['word/styles.xml', stylesXml(k)], ['word/numbering.xml', numberingXml(lists)],
      ['word/settings.xml', `${HEAD}<w:settings ${W}><w:defaultTabStop w:val="567"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`],
      ['word/theme/theme1.xml', themeXml({ dk1: '000000', lt1: 'FFFFFF', dk2: '1F2A3A', lt2: 'EEF1F5', accents: [k.colour === '000000' ? ACCENTS[0] : k.colour, ...ACCENTS.slice(1)] }, k.head, k.body)],
      ...(o.header ? [['word/header1.xml', `${HEAD}<w:hdr ${W}><w:p><w:pPr><w:pStyle w:val="Header"/><w:jc w:val="right"/></w:pPr><w:r><w:t xml:space="preserve">${esc(o.header)}</w:t></w:r></w:p></w:hdr>`]] : []),
      ...(foot ? [['word/footer1.xml', `${HEAD}<w:ftr ${W}><w:p><w:pPr><w:pStyle w:val="Footer"/><w:jc w:val="center"/></w:pPr>${wField('PAGE', '1')}</w:p></w:ftr>`]] : []),
      ['docProps/core.xml', core(o)], ['docProps/app.xml', app], ...media,
    ]);
  }

  // ===================================================================================== slides
  const SW = 12192000, SH = 6858000;
  const P = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  /** The looks of a deck. bg, ink, soft = page, text, quieter text; dark ones swap light and dark. */
  const THEMES = {
    paper: { label: 'Paper', head: 'Calibri', body: 'Calibri', dk1: '1B2430', lt1: 'FFFFFF', dk2: '55606E', lt2: 'EFF2F6', accents: ACCENTS, art: 'line' },
    night: { label: 'Night', head: 'Calibri', body: 'Calibri', dk1: 'F2F5FA', lt1: '111A2B', dk2: 'A9B6CB', lt2: '1D2A42', accents: ['6FA8FF', 'F2B355', '63D2A1', 'B99BFF', 'FF8A7A', '6CD3E8'], art: 'moon' },
    meadow: { label: 'Meadow', head: 'Georgia', body: 'Calibri', dk1: '23352B', lt1: 'F8F6EC', dk2: '5B6E60', lt2: 'E6EBD8', accents: ['3E7C59', 'D08A2E', '6E9BC5', 'A4577A', 'B5532F', '7A8F3C'], art: 'hill' },
    clay: { label: 'Clay', head: 'Georgia', body: 'Calibri', dk1: '3A2A24', lt1: 'FBF5EF', dk2: '7A645A', lt2: 'F1E3D6', accents: ['B4552D', '2F6B74', 'D9A441', '7C5A8C', '5F7F4E', 'A33A4C'], art: 'band' },
    lab: { label: 'Lab', head: 'Arial', body: 'Arial', dk1: '16303A', lt1: 'FFFFFF', dk2: '50707A', lt2: 'E8F3F4', accents: ['0E7C86', 'E07A3F', '4B5FC1', '3E9B5B', 'C23B62', 'E0B23F'], art: 'corner' },
    ink: { label: 'Ink', head: 'Arial', body: 'Arial', dk1: 'FFFFFF', lt1: '000000', dk2: 'BDBDBD', lt2: '1E1E1E', accents: ['FFD34D', '5EC8FF', 'FF7D6B', '8BE28B', 'C7A2FF', 'FFB066'], art: 'none' },
  };
  const box = (x, y, w, h) => `<a:xfrm><a:off x="${Math.round(x)}" y="${Math.round(y)}"/><a:ext cx="${Math.round(w)}" cy="${Math.round(h)}"/></a:xfrm>`;
  const TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
  const flip = (b) => b.replace('<a:xfrm>', '<a:xfrm flipH="1">');
  const shape = (id, geom, b, fill, alpha) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Decoration ${id}"/><p:cNvSpPr/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr>${b}<a:prstGeom prst="${geom}"><a:avLst/></a:prstGeom><a:solidFill><a:schemeClr val="${fill}">${alpha ? `<a:alpha val="${alpha}"/>` : ''}</a:schemeClr></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-GB"/></a:p></p:txBody></p:sp>`;
  const ART = { // [on an ordinary slide, on the title and section slides]
    line: [shape(20, 'rect', box(0, 0, 110000, SH), 'accent1'), shape(21, 'rect', box(0, 0, 420000, SH), 'accent1')],
    moon: [shape(20, 'ellipse', box(SW - 900000, -500000, 1300000, 1300000), 'accent1', 22000), shape(21, 'ellipse', box(SW - 4300000, -1500000, 5600000, 5600000), 'accent1', 18000) + shape(22, 'ellipse', box(SW - 2500000, 3700000, 1500000, 1500000), 'accent2', 45000)],
    hill: [shape(20, 'ellipse', box(-1500000, SH - 260000, SW + 3000000, 1500000), 'lt2'), shape(21, 'ellipse', box(-3000000, SH - 1700000, SW * 0.95, 4200000), 'accent1', 30000) + shape(22, 'ellipse', box(4300000, SH - 1250000, SW, 3600000), 'accent1', 55000)],
    band: [shape(20, 'rect', box(0, SH - 130000, SW, 130000), 'accent1'), shape(21, 'rect', box(0, 0, SW, 900000), 'accent1') + shape(22, 'rect', box(0, 900000, SW, 90000), 'accent3')],
    corner: [shape(20, 'rtTriangle', flip(box(SW - 700000, SH - 700000, 700000, 700000)), 'accent1', 40000), shape(21, 'rtTriangle', flip(box(SW - 4600000, SH - 4600000, 4600000, 4600000)), 'accent1', 90000)],
    none: ['', shape(21, 'rect', box(838200, 3560000, 1500000, 60000), 'accent1')],
  };
  const M = 838200, INNER = SW - 2 * M;
  const ph = (id, name, type, idx, b, extra = '', lst = '') => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph${type ? ` type="${type}"` : ''}${idx ? ` idx="${idx}"` : ''}/></p:nvPr></p:nvSpPr><p:spPr>${b}</p:spPr><p:txBody><a:bodyPr${extra}><a:normAutofit/></a:bodyPr><a:lstStyle>${lst}</a:lstStyle><a:p><a:r><a:rPr lang="en-GB"/><a:t>${type === 'subTitle' ? 'Click to add a subtitle' : /title/i.test(type) ? 'Click to add a title' : 'Click to add text'}</a:t></a:r></a:p></p:txBody></p:sp>`;
  const lvl1 = (size, more = '', inner = '') => `<a:lvl1pPr marL="0" indent="0"${more}><a:buNone/><a:defRPr sz="${size}"${inner.startsWith('<') ? '' : ''}>${inner}</a:defRPr></a:lvl1pPr>`;
  const SOFT = '<a:solidFill><a:schemeClr val="tx2"/></a:solidFill>';
  const TOP = box(M, 420000, INNER, 1000000), BODY = [M, 1600000, INNER, 4500000];
  const LAYOUTS = [
    { name: 'Title Slide', type: 'title', big: true, ph: ph(2, 'Title', 'ctrTitle', 0, box(M, 1500000, INNER * 0.82, 1900000), ' anchor="b"', lvl1(5400, '', '')) + ph(3, 'Subtitle', 'subTitle', 1, box(M, 3700000, INNER * 0.82, 1200000), '', lvl1(2400, '', SOFT)) },
    { name: 'Title and Content', type: 'obj', ph: ph(2, 'Title', 'title', 0, TOP) + ph(3, 'Content', '', 1, box(...BODY)) },
    { name: 'Section Header', type: 'secHead', big: true, ph: ph(2, 'Title', 'title', 0, box(M, 2100000, INNER * 0.82, 1350000), ' anchor="b"', lvl1(4400, '', '')) + ph(3, 'Text', 'body', 1, box(M, 3750000, INNER * 0.82, 1000000), '', lvl1(2000, '', SOFT)) },
    { name: 'Two Content', type: 'twoObj', ph: ph(2, 'Title', 'title', 0, TOP) + ph(3, 'Content', '', 1, box(M, 1600000, INNER / 2 - 150000, 4500000)) + ph(4, 'Content', '', 2, box(M + INNER / 2 + 150000, 1600000, INNER / 2 - 150000, 4500000)) },
    { name: 'Title Only', type: 'titleOnly', ph: ph(2, 'Title', 'title', 0, TOP) },
    { name: 'Blank', type: 'blank', ph: '' },
    { name: 'Quote', type: 'obj', ph: ph(2, 'Title', 'title', 0, box(M, 4700000, INNER, 700000), '', lvl1(1800, '', SOFT)) + ph(3, 'Content', 'body', 1, box(M, 1300000, INNER, 3200000), ' anchor="b"', lvl1(3600, '', '')) },
  ];
  const L = { title: 1, content: 2, section: 3, two: 4, only: 5, blank: 6, quote: 7 };
  const foots = (n) => ph(n, 'Slide Number', 'sldNum', 12, box(SW - M - 900000, 6356000, 900000, 365000), ' anchor="ctr"', '<a:lvl1pPr algn="r"><a:defRPr sz="1200"><a:solidFill><a:schemeClr val="tx2"/></a:solidFill></a:defRPr></a:lvl1pPr>').replace(/<a:r><a:rPr lang="en-GB"\/><a:t>Click to add text<\/a:t><\/a:r>/, '<a:fld id="{8F1E2B51-0A6B-4E1C-9F5A-2D3C4B5A6978}" type="slidenum"><a:rPr lang="en-GB"/><a:t>‹#›</a:t></a:fld>');

  function masterXml(t) {
    const lv = (n) => `<a:lvl${n + 1}pPr marL="${285750 + n * 400000}" indent="-285750" algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="100000"/></a:lnSpc><a:spcBef><a:spcPts val="${n ? 400 : 900}"/></a:spcBef><a:buClr><a:schemeClr val="accent1"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="${n % 2 ? '–' : '•'}"/><a:defRPr sz="${[2200, 1900, 1700, 1600, 1600][n]}" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl${n + 1}pPr>`;
    return `${HEAD}<p:sldMaster ${P}><p:cSld><p:bg><p:bgPr><a:solidFill><a:schemeClr val="bg1"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${TREE}${ART[t.art][0]}${ph(2, 'Title', 'title', 0, TOP, ' anchor="b"')}${ph(3, 'Text', 'body', 1, box(...BODY))}${foots(6)}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst>${LAYOUTS.map((_, i) => `<p:sldLayoutId id="${2147483649 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldLayoutIdLst><p:txStyles><p:titleStyle><a:lvl1pPr algn="l" defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1"><a:lnSpc><a:spcPct val="95000"/></a:lnSpc><a:spcBef><a:spcPct val="0"/></a:spcBef><a:buNone/><a:defRPr sz="3400" b="1" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mj-lt"/><a:ea typeface="+mj-ea"/><a:cs typeface="+mj-cs"/></a:defRPr></a:lvl1pPr></p:titleStyle><p:bodyStyle>${[0, 1, 2, 3, 4].map(lv).join('')}</p:bodyStyle><p:otherStyle><a:defPPr><a:defRPr lang="en-GB"/></a:defPPr></p:otherStyle></p:txStyles></p:sldMaster>`;
  }
  const layoutXml = (l, t) => `${HEAD}<p:sldLayout ${P} type="${l.type}" preserve="1"${l.big ? ' showMasterSp="0"' : ''}><p:cSld name="${l.name}"><p:spTree>${TREE}${l.big ? ART[t.art][1] : ''}${l.ph}${l.big ? '' : foots(9)}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

  const aRun = (r, extra = '') => {
    const p = `lang="en-GB"${extra}${r.b ? ' b="1"' : ''}${r.i ? ' i="1"' : ''}${r.u ? ' u="sng"' : ''}${r.s ? ' strike="sngStrike"' : ''}${r.sup ? ' baseline="30000"' : r.sub ? ' baseline="-25000"' : ''}`;
    return String(r.text || '').split('\n').map((x) => (x ? `<a:r><a:rPr ${p}>${r.code ? '<a:latin typeface="Consolas"/>' : ''}</a:rPr><a:t>${esc(x.replace(/\t/g, ' '))}</a:t></a:r>` : '')).join('<a:br><a:rPr lang="en-GB"/></a:br>');
  };
  const aPara = (p, size) => `<a:p>${p.l || p.plain ? `<a:pPr${p.l ? ` lvl="${Math.min(4, p.l)}"` : ''}${p.plain ? ' marL="0" indent="0"' : ''}>${p.plain ? '<a:buNone/>' : ''}</a:pPr>` : p.o ? '<a:pPr marL="400050" indent="-400050"><a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod"/></a:pPr>' : ''}${(p.runs || []).map((r) => (r.omml ? '' : aRun(r, size ? ` sz="${size}"` : ''))).join('')}</a:p>`;
  const hold = (id, name, type, idx, paras, size, fit) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph${type ? ` type="${type}"` : ''}${idx ? ` idx="${idx}"` : ''}/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr>${fit ? `<a:normAutofit fontScale="${fit}"/>` : ''}</a:bodyPr><a:lstStyle/>${paras.map((p) => aPara(p, size)).join('') || '<a:p><a:endParaRPr lang="en-GB"/></a:p>'}</p:txBody></p:sp>`;

  /**
   * A PowerPoint deck. slides: [{ layout, title: runs, body: [{ l, o, plain, runs }], right: the same,
   *   img: picture block, table: table block, omml, notes }]. o: { theme, title, author, when }
   */
  async function pptx(slides, o = {}) {
    const t = THEMES[o.theme] || THEMES.paper, media = [], parts = [], over = [], slideRels = [], ids = [];
    const pic = (id, b, name, [x, y, w, h], back) => {
      const ext = PIC[b.type]; if (!ext || !b.data || !b.data.length) return '';
      media.push([`ppt/media/image${media.length + 1}.${ext}`, b.data]); const rid = `rId${back.length + 1}`; back.push([rid, 'image', `../media/image${media.length}.${ext}`]);
      const s = Math.min(w / Math.max(1, b.w || 400), h / Math.max(1, b.h || 300)), cx = (b.w || 400) * s, cy = (b.h || 300) * s;
      return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${name}"${b.alt ? ` descr="${esc(b.alt)}"` : ''}${b.mark ? ` title="${esc(b.mark)}"` : ''}/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${box(x + (w - cx) / 2, y + (h - cy) / 2, cx, cy)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
    };
    const tbl = (id, b, [x, y, w, h]) => {
      const n = Math.max(1, ...b.rows.map((r) => r.length)), cw = Math.floor(w / n), rh = Math.min(520000, Math.floor(h / b.rows.length)), size = b.rows.length > 9 || n > 6 ? 1200 : 1600;
      const line = (tag, c, wd) => `<a:${tag} w="${wd}"><a:solidFill><a:schemeClr val="${c}"/></a:solidFill></a:${tag}>`, no = (tag) => `<a:${tag} w="0"><a:noFill/></a:${tag}>`;
      return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Table"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cw * n}" cy="${rh * b.rows.length}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${`<a:gridCol w="${cw}"/>`.repeat(n)}</a:tblGrid>${b.rows.map((r, i) => `<a:tr h="${rh}">${Array.from({ length: n }, (_, c) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p>${(r[c] || []).map((q) => aRun(i || b.head === false ? q : { ...q, b: true }, ` sz="${size}"`).replace(/(<a:rPr [^>]*>)/g, '$1<a:solidFill><a:schemeClr val="tx1"/></a:solidFill>')).join('')}</a:p></a:txBody><a:tcPr anchor="ctr">${no('lnL')}${no('lnR')}${i ? no('lnT') : line('lnT', 'accent1', 19050)}${line('lnB', i === 0 || i === b.rows.length - 1 ? 'accent1' : 'bg2', i === 0 || i === b.rows.length - 1 ? 19050 : 9525)}${i === 0 ? '<a:solidFill><a:schemeClr val="bg2"/></a:solidFill>' : '<a:noFill/>'}</a:tcPr></a:tc>`).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
    };
    // A real equation. Programs that do not know this kind of text box show the words instead.
    const maths = (id, omml, words, [x, y, w, h]) => { const inner = /^<m:oMathPara/.test(omml) ? omml : `<m:oMathPara xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">${omml}</m:oMathPara>`; const sp = (body) => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Equation ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${box(x, y, w, h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" anchor="ctr"/><a:lstStyle/><a:p>${body}</a:p></p:txBody></p:sp>`; return `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main" Requires="a14">${sp(`<a14:m>${inner}</a14:m>`)}</mc:Choice><mc:Fallback>${sp(aRun({ text: words || '[equation]' }))}</mc:Fallback></mc:AlternateContent>`; };

    const anyNotes = slides.some((s) => s.notes);
    slides.forEach((s, i) => {
      const n = i + 1, lay = L[s.layout] || L.content, back = [['rId1', 'slideLayout', `../slideLayouts/slideLayout${lay}.xml`]];
      const titleType = lay === L.title ? 'ctrTitle' : 'title', out = [], size = s.small ? 1400 : 0;
      const chars = (s.body || []).reduce((c, p) => c + 40 + (p.runs || []).reduce((x, r) => x + (r.text || '').length, 0), 0), half = s.right || (s.img && (s.body || []).length) || (s.table && 0);
      const fit = !size && chars > (half ? 520 : 1000) ? 85000 : 0;
      if (lay !== L.blank) out.push(hold(2, 'Title', titleType, 0, [{ runs: s.title || [] }]));
      const area = lay === L.blank ? [0, 0, SW, SH] : BODY, sideArea = [M + INNER / 2 + 150000, 1600000, INNER / 2 - 150000, 4500000];
      if (lay === L.title) out.push(hold(3, 'Subtitle', 'subTitle', 1, s.body || []));
      else if (lay === L.section || lay === L.quote) out.push(hold(3, 'Text', 'body', 1, s.body || []));
      else if (lay === L.content || lay === L.two) { if ((s.body || []).length || !(s.img || s.table || s.omml)) out.push(hold(3, 'Content', '', 1, s.body || [], size, fit)); }
      if (s.right) out.push(hold(4, 'Content', '', 2, s.right, size, fit));
      if (s.img) out.push(pic(5, s.img, 'Picture', half && !s.right ? sideArea : area, back));
      if (s.table) out.push(tbl(6, s.table, area));
      if (s.omml) out.push(maths(7, s.omml, s.words, (s.body || []).length ? [M, 4300000, INNER, 1600000] : area));
      if (s.notes) { back.push([`rId${back.length + 1}`, 'notesSlide', `../notesSlides/notesSlide${n}.xml`]);
        parts.push([`ppt/notesSlides/notesSlide${n}.xml`, `${HEAD}<p:notes ${P}><p:cSld><p:spTree>${TREE}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${String(s.notes).split('\n').map((x) => `<a:p>${aRun({ text: x })}</a:p>`).join('')}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`],
          [`ppt/notesSlides/_rels/notesSlide${n}.xml.rels`, rels([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', `../slides/slide${n}.xml`]])]); over.push([`ppt/notesSlides/notesSlide${n}.xml`, 'vnd.openxmlformats-officedocument.presentationml.notesSlide']); }
      parts.push([`ppt/slides/slide${n}.xml`, `${HEAD}<p:sld ${P}><p:cSld><p:spTree>${TREE}${out.join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`], [`ppt/slides/_rels/slide${n}.xml.rels`, rels(back)]);
      over.push([`ppt/slides/slide${n}.xml`, 'vnd.openxmlformats-officedocument.presentationml.slide']); slideRels.push([`rId${n + 1}`, 'slide', `slides/slide${n}.xml`]); ids.push(`<p:sldId id="${255 + n}" r:id="rId${n + 1}"/>`);
    });
    const N = slides.length + 1, main = [['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ...slideRels, [`rId${N + 1}`, 'theme', 'theme/theme1.xml'], [`rId${N + 2}`, 'presProps', 'presProps.xml'], ...(anyNotes ? [[`rId${N + 3}`, 'notesMaster', 'notesMasters/notesMaster1.xml']] : [])];
    LAYOUTS.forEach((l, i) => { parts.push([`ppt/slideLayouts/slideLayout${i + 1}.xml`, layoutXml(l, t)], [`ppt/slideLayouts/_rels/slideLayout${i + 1}.xml.rels`, rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']])]); over.push([`ppt/slideLayouts/slideLayout${i + 1}.xml`, 'vnd.openxmlformats-officedocument.presentationml.slideLayout']); });
    if (anyNotes) {
      parts.push(['ppt/notesMasters/notesMaster1.xml', `${HEAD}<p:notesMaster ${P}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${TREE}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr>${box(685800, 1143000, 5486400, 3086100)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:sp>${ph(3, 'Notes', 'body', 3, box(685800, 4400550, 5486400, 3600450))}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:notesMaster>`],
        ['ppt/notesMasters/_rels/notesMaster1.xml.rels', rels([['rId1', 'theme', '../theme/theme2.xml']])], ['ppt/theme/theme2.xml', themeXml({ dk1: '000000', lt1: 'FFFFFF', dk2: '44546A', lt2: 'E7E6E6', accents: ACCENTS }, 'Calibri', 'Calibri')]);
      over.push(['ppt/notesMasters/notesMaster1.xml', 'vnd.openxmlformats-officedocument.presentationml.notesMaster'], ['ppt/theme/theme2.xml', 'vnd.openxmlformats-officedocument.theme']);
    }
    over.unshift(['ppt/presentation.xml', 'vnd.openxmlformats-officedocument.presentationml.presentation.main'], ['ppt/slideMasters/slideMaster1.xml', 'vnd.openxmlformats-officedocument.presentationml.slideMaster'], ['ppt/theme/theme1.xml', 'vnd.openxmlformats-officedocument.theme'], ['ppt/presProps.xml', 'vnd.openxmlformats-officedocument.presentationml.presProps'], ['docProps/core.xml', 'vnd.openxmlformats-package.core-properties'], ['docProps/app.xml', 'vnd.openxmlformats-officedocument.extended-properties']);
    return zip([['[Content_Types].xml', types(over)], ['_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml'], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml']])],
      ['ppt/presentation.xml', `${HEAD}<p:presentation ${P} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>${anyNotes ? `<p:notesMasterIdLst><p:notesMasterId r:id="rId${N + 3}"/></p:notesMasterIdLst>` : ''}<p:sldIdLst>${ids.join('')}</p:sldIdLst><p:sldSz cx="${SW}" cy="${SH}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`], ['ppt/_rels/presentation.xml.rels', rels(main)], ['ppt/presProps.xml', `${HEAD}<p:presentationPr ${P}/>`],
      ['ppt/slideMasters/slideMaster1.xml', masterXml(t)], ['ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([...LAYOUTS.map((_, i) => [`rId${i + 1}`, 'slideLayout', `../slideLayouts/slideLayout${i + 1}.xml`]), [`rId${LAYOUTS.length + 1}`, 'theme', '../theme/theme1.xml']])],
      ['ppt/theme/theme1.xml', themeXml(t, t.head, t.body)], ...parts, ['docProps/core.xml', core(o)], ['docProps/app.xml', app], ...media]);
  }

  // ===================================================================================== a document as slides
  const textOf = (runs) => (runs || []).map((x) => x.text || '').join('').replace(/\s+/g, ' ').trim();
  const POINTS = 6, REFS = 7, ROWS = 9;
  /** The first sentence of a paragraph, short enough to read from the back of a room. */
  function point(text, max = 130) {
    const m = /^.*?[.!?](?=\s+[“‘"'(]?\p{Lu}|$)/u.exec(text.replace(/\b(e\.g|i\.e|et al|cf|vs|Fig|Dr|Mr|Mrs|Prof|approx|no)\.\s/gi, (x) => x.replace('.', '\u2024').replace(/\.\s$/, '\u2024 ')));
    let s = (m ? m[0] : text).replace(/\u2024/g, '.').trim();
    if (s.length > max) { const cut = s.slice(0, max), at = Math.max(cut.lastIndexOf(', '), cut.lastIndexOf('; '), cut.lastIndexOf(' ')); s = `${cut.slice(0, at > 40 ? at : max).replace(/[,;:]$/, '')}…`; }
    return s.replace(/\.$/, '');
  }
  /**
   * Blocks of a document as slides: the title, a slide for every heading, a long paragraph as its
   * first sentence with the whole of it in the speaker notes, pictures and tables on slides of their own.
   */
  function toSlides(blocks, o = {}) {
    const out = [], tops = blocks.filter((b) => b.t === 'h').map((b) => b.l).filter(Boolean), top = tops.length ? Math.min(...tops) : 1;
    const h0 = blocks.find((b) => b.t === 'h' && !b.l), title = h0 ? textOf(h0.runs) : o.title || 'Untitled';
    let i, sub = '';
    const start = h0 ? blocks.indexOf(h0) + 1 : 0;
    if (h0 && blocks[start] && blocks[start].t === 'p' && textOf(blocks[start].runs).length < 120 && (blocks[start].style === 'subtitle' || (blocks[start + 1] && blocks[start + 1].t === 'h'))) { sub = textOf(blocks[start].runs); i = start + 1; } else i = start;
    out.push({ layout: 'title', title: [{ text: title }], body: sub || o.author ? [{ runs: [{ text: sub || o.author }] }] : [] });
    let head = title, points = [], notes = [], shown = true;
    const flush = () => {
      if (!points.length && !notes.length) return;
      const refs = /^(references?|reference list|bibliography|works cited)$/i.test(head), per = refs ? REFS : POINTS, parts = [];
      for (let n = 0; n < Math.max(1, points.length); n += per) parts.push(points.slice(n, n + per));
      parts.forEach((p, n) => out.push({ layout: 'content', title: [{ text: n ? `${head} (continued)` : head }], body: refs ? p.map((x) => ({ ...x, plain: true })) : p, small: refs, notes: n ? '' : notes.join('\n\n') }));
      points = []; notes = []; shown = true;
    };
    const bare = () => { if (!shown) { shown = true; } };
    for (; i < blocks.length; i++) {
      const b = blocks[i];
      if (b.t === 'h') {
        flush(); head = textOf(b.runs) || head;
        const next = blocks[i + 1];
        if (b.l === top && next && next.t === 'h' && next.l > b.l) out.push({ layout: 'section', title: [{ text: head }], body: [] });
        else shown = false;
      } else if (b.t === 'li') { bare(); points.push({ l: b.l || 0, o: !!b.o, runs: b.runs.filter((x) => !x.omml) }); } else if (b.t === 'p') {
        const eq = b.runs.find((x) => x.omml), t = textOf(b.runs);
        if (eq && t.length < 60) { flush(); out.push({ layout: 'content', title: [{ text: head }], body: t ? [{ plain: true, runs: b.runs.filter((x) => !x.omml) }] : [], omml: eq.omml }); shown = true; continue; }
        if (!t) continue;
        const refs = /^(references?|reference list|bibliography|works cited)$/i.test(head);
        if (refs) { points.push({ runs: b.runs }); continue; }
        if (b.style === 'quote' && t.length < 260) { flush(); out.push({ layout: 'quote', title: [{ text: head }], body: [{ runs: [{ text: t }] }] }); shown = true; continue; }
        const last = out[out.length - 1];
        if ((b.style === 'caption' || /^(figure|fig\.|table)\s*\d/i.test(t)) && last && (last.img || last.table)) { last.notes = [last.notes, t].filter(Boolean).join('\n\n'); if (t.length < 90 && last.auto) last.title = [{ text: t }]; continue; }
        bare(); const p = point(t); points.push({ runs: [{ text: p }] }); if (t.replace(/\.$/, '') !== p) notes.push(t);
      } else if (b.t === 'img') {
        if (points.length && points.length <= 4) { const body = points, n = notes.join('\n\n'); points = []; notes = []; out.push({ layout: 'two', title: [{ text: head }], body, img: b, notes: n }); } else { flush(); out.push({ layout: 'only', title: [{ text: head }], img: b, auto: true }); }
        shown = true;
      } else if (b.t === 'table' && b.rows.length) {
        flush(); const [first, ...rest] = b.rows, pages = Math.max(1, Math.ceil(rest.length / ROWS));
        for (let p = 0; p < pages; p++) out.push({ layout: 'only', title: [{ text: p ? `${head} (continued)` : head }], table: { ...b, rows: [first, ...rest.slice(p * ROWS, (p + 1) * ROWS)] }, auto: !p });
        shown = true;
      }
    }
    flush();
    return out;
  }
  /** Slides as a document to hand out. slides: [{ title, blocks, notes }] */
  function toHandout(slides, o = {}) {
    const out = []; const first = slides[0];
    out.push({ t: 'h', l: 0, runs: [{ text: o.title || (first && first.title) || 'Handout' }] });
    slides.forEach((s, i) => {
      const own = (s.blocks || []).filter((b) => b.t !== 'p' || textOf(b.runs));
      if (i === 0 && !s.notes && !own.some((b) => b.t !== 'p')) { for (const b of own) out.push({ ...b, style: 'subtitle' }); return; }
      if (s.title && !(i === 0 && s.title === textOf(out[0].runs))) out.push({ t: 'h', l: 1, runs: [{ text: s.title }] });
      // a point whose whole paragraph is in the notes is said once, there
      const said = String(s.notes || '').replace(/\s+/g, ' ');
      out.push(...own.filter((b) => !(said && (b.t === 'li' || b.t === 'p') && textOf(b.runs) && said.includes(textOf(b.runs).replace(/…$/, '')))));
      if (s.notes) for (const line of String(s.notes).split(/\n+/).filter((x) => x.trim())) out.push({ t: 'p', runs: [{ text: line }] });
    });
    return out;
  }

  // ===================================================================================== workbooks
  const colOf = (c) => { let s = ''; for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
  /** A name Excel takes for a sheet: up to 31 characters, none of []:*?/\\, and no two the same. */
  function sheetNames(list) {
    const seen = new Set();
    return list.map((x, i) => { const stem = String(x || '').replace(/[[\]:*?/\\]+/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 31) || `Sheet${i + 1}`; let name = stem; for (let n = 2; seen.has(name.toLowerCase()); n++) name = `${stem.slice(0, 27)} (${n})`; seen.add(name.toLowerCase()); return name; });
  }
  /**
   * An Excel workbook. sheets: [{ name, rows: [[text]], widths: [characters], foot, plain }]. A text that is a
   * number is one, one that begins with = is a formula. The first row is a heading that stays in sight (not with
   * `plain`); `foot`: the last row is a total. Excel works the formulas out when it opens the file.
   */
  async function xlsx(sheets, o = {}) {
    const S = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', names = sheetNames(sheets.map((s) => s.name));
    const cell = (v, c, r, st) => {
      const t = String(v == null ? '' : v), at = `r="${colOf(c)}${r + 1}"${st ? ` s="${st}"` : ''}`;
      if (t === '') return st ? `<c ${at}/>` : '';
      if (/^=./.test(t.trim())) return `<c ${at}><f>${esc(t.trim().slice(1))}</f></c>`;
      if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t.trim()) && Number.isFinite(Number(t))) return `<c ${at}><v>${Number(t)}</v></c>`;
      return `<c ${at} t="inlineStr"><is><t xml:space="preserve">${esc(t)}</t></is></c>`;
    };
    const sheet = (s, i) => {
      const last = s.rows.length - 1, wide = Math.max(1, ...s.rows.map((r) => r.length)), styled = !s.plain && s.rows.length > 0;
      const cols = Array.from({ length: wide }, (_, c) => `<col min="${c + 1}" max="${c + 1}" width="${(s.widths || [])[c] || (styled ? 13 : 11)}" customWidth="1"/>`).join('');
      return `${HEAD}<worksheet ${S}>${styled ? '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' : ''}<sheetViews><sheetView workbookViewId="0"${i ? '' : ' tabSelected="1"'}>${styled ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/>' : ''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>${s.rows.length ? `<cols>${cols}</cols>` : ''}<sheetData>${s.rows.map((r, y) => `<row r="${y + 1}">${r.map((v, c) => cell(v, c, y, !styled ? 0 : y === 0 ? 1 : s.foot && y === last ? 2 : 0)).join('')}</row>`).join('')}</sheetData>${styled ? '<pageSetup paperSize="9" fitToWidth="1" fitToHeight="0"/>' : ''}</worksheet>`;
    };
    const styles = `${HEAD}<styleSheet ${S}><fonts count="3"><font><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/><scheme val="minor"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/><scheme val="minor"/></font><font><b/><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/><scheme val="minor"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F6F4A"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FF1F6F4A"/></top><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    const M1 = 'vnd.openxmlformats-officedocument.spreadsheetml', n = sheets.length;
    return zip([['[Content_Types].xml', types([['xl/workbook.xml', `${M1}.sheet.main`], ['xl/styles.xml', `${M1}.styles`], ['xl/theme/theme1.xml', 'vnd.openxmlformats-officedocument.theme'], ...sheets.map((_, i) => [`xl/worksheets/sheet${i + 1}.xml`, `${M1}.worksheet`])])],
      ['_rels/.rels', rels([['rId1', 'officeDocument', 'xl/workbook.xml'], ['rId2', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'], ['rId3', 'extended-properties', 'docProps/app.xml']])],
      ['xl/workbook.xml', `${HEAD}<workbook ${S} xmlns:r="${REL}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${names.map((x, i) => `<sheet name="${esc(x)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
      ['xl/_rels/workbook.xml.rels', rels([...sheets.map((_, i) => [`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`]), [`rId${n + 1}`, 'styles', 'styles.xml'], [`rId${n + 2}`, 'theme', 'theme/theme1.xml']])],
      ['xl/styles.xml', styles], ['xl/theme/theme1.xml', themeXml({ dk1: '000000', lt1: 'FFFFFF', dk2: '1F3B57', lt2: 'EEF1F6', accents: ACCENTS }, 'Calibri', 'Calibri')], ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheet(s, i)]), ['docProps/core.xml', core(o)], ['docProps/app.xml', app]]);
  }

  const api = { zip, docx, pptx, xlsx, toSlides, toHandout, point, textOf, THEMES, LOOKS, LAYOUTS: Object.keys(L) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Ooxml = api;
})(typeof window !== 'undefined' ? window : globalThis);
