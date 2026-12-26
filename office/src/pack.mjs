// Saving a workbook (3.7.4): the parts of the file are packed by the web view's own packer, piece by piece with
// room between the pieces, before the editor puts the file together. It used to pack all of them in one go,
// in JavaScript, and nothing on the screen moved until it was done.

const MEDIA = /\.(?:png|jpe?g|gif|webp|mp[34]|m4[av]|aac|ogg|opus|webm|woff2?)$/iu; // is packed already: left to the editor
const PIECE = 256 * 1024, SMALL = 2048;

let table;
/** The check number a zip keeps for each part, a piece at a time: pass the last answer on as `seed`. */
export function crc32(bytes, seed = 0) {
  if (!table) { table = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; table[n] = c; } }
  let c = ~seed; for (let i = 0; i < bytes.length; i++) c = (c >>> 8) ^ table[(c ^ bytes[i]) & 255];
  return ~c >>> 0;
}
/** Lets keys, clicks and the next picture through. */
const breathe = () => new Promise((done) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); done(); }; c.port2.postMessage(0); });

/**
 * The options for the editor's zip writer, with every larger part already packed under `ready`: { raw, crc, data }.
 * Without the web view's packer, or when it fails, the writer packs as it always did.
 */
export async function pack(updates, options) {
  if (typeof CompressionStream === 'undefined') return options;
  const ready = new Map(), utf8 = new TextEncoder(), { level = 3, compressedParts: kept } = options;
  try {
    for (const [name, part] of updates) {
      if (MEDIA.test(name) || part.length < SMALL) continue;
      const raw = typeof part === 'string' ? utf8.encode(part) : part;
      let crc = 0; for (let i = 0; i < raw.length; i += PIECE) { crc = crc32(raw.subarray(i, i + PIECE), crc); if (raw.length > PIECE) await breathe(); }
      let data = kept && typeof part === 'string' ? kept.lookup(name, raw, crc, level) : undefined;
      if (!data) {
        const s = new CompressionStream('deflate-raw'), w = s.writable.getWriter(), all = new Response(s.readable).arrayBuffer(), sent = (async () => { for (let i = 0; i < raw.length; i += PIECE) { await w.write(raw.subarray(i, i + PIECE)); await breathe(); } await w.close(); })();
        const [got] = await Promise.all([all, sent]); data = new Uint8Array(got); if (kept && typeof part === 'string') kept.remember(name, raw, crc, level, data);
      }
      ready.set(name, { raw, crc, data });
    }
  } catch (e) { console.warn('office: packed the slow way', e); }
  return { ...options, ready };
}
