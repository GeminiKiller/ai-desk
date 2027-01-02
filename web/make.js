// Makes Word and Excel files out of what co-workers write. They write plain text with a few marks,
// web pages or tables. This happens here in the page, so nothing has to be installed. Such a file is
// a zip with XML inside (ECMA-376). `web/deck.js` makes PowerPoint files in the same way.
import { prose } from './kit.js';

// The colours and letters of each look of the office. Every computer with Word has these letters.
export const PAINT = {
  tropical: { deep: '1D4A40', main: '2F7D6B', bright: 'E7C25A', ink: '16302B', soft: '48655E', page: 'F7FAF7', wash: 'E2ECE6', line: 'C3D4CB', head: 'Trebuchet MS', body: 'Trebuchet MS', wide: 0.56 },
  modern: { deep: '1D2125', main: '2F55C4', bright: '3560D8', ink: '1D2125', soft: '5B636C', page: 'FFFFFF', wash: 'EEF0F3', line: 'D3D7DC', head: 'Arial', body: 'Arial', wide: 0.56 },
  loft: { deep: '211F1E', main: '9A352C', bright: 'D69B2D', ink: '2A2826', soft: '6A6159', page: 'FAF7F2', wash: 'EFE8DD', line: 'D9CEBF', head: 'Verdana', body: 'Arial', wide: 0.64 },
  paper: { deep: '4A3226', main: '5C6A45', bright: 'D9B36A', ink: '3A2A20', soft: '75604F', page: 'FBF7EC', wash: 'F0E7D3', line: 'DCCDB0', head: 'Georgia', body: 'Georgia', wide: 0.57 },
  neon: { deep: '1D1738', main: '5B3FD0', bright: 'F0489C', ink: '1D1738', soft: '5F568A', page: 'FFFFFF', wash: 'ECE8FA', line: 'CFC7EE', head: 'Tahoma', body: 'Tahoma', wide: 0.6 },
};

export const esc = (s) => String(s).replace(/[\0-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const TYPES = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif' };
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006';

// The list of what is in the file, and who points to what.
export const contents = (parts) => `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${Object.entries(TYPES).map(([k, v]) => `<Default Extension="${k}" ContentType="${v}"/>`).join('')}${parts.map(([name, type]) => `<Override PartName="/${name}" ContentType="application/vnd.openxmlformats-${type}+xml"/>`).join('')}</Types>`;
export const links = (list) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([id, type, to]) => `<Relationship Id="${id}" Type="${type.startsWith('http') ? type : `${OFFICE}/relationships/${type}`}" Target="${esc(to)}"${/^(https?|mailto):/.test(to) ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;
export const about = (title, by) => ({
  'docProps/core.xml': `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>${esc(by)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`,
});
export const CORE = ['docProps/core.xml', 'package.core-properties'];
export const toCore = ['rId9', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml'];

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = (data) => { let c = -1; for (const b of data) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };

// Smaller, where the browser can do that. Otherwise it goes in as it is, which the programs read too.
const press = async (data) => { try { return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); } catch { return null; } };

// One file out of many. Text is pressed together, and pictures already are.
export async function zip(files, type) {
  const parts = [], list = [], now = new Date();
  const day = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate(), time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  let at = 0;
  for (const [name, body] of Object.entries(files)) {
    const text = typeof body === 'string', data = text ? new TextEncoder().encode(body) : body, label = new TextEncoder().encode(name);
    const pressed = text && await press(data), small = pressed || data;
    const both = (v, o) => { [20, 0x0800, pressed ? 8 : 0, time, day].forEach((n, i) => v.setUint16(o + i * 2, n, true)); [crc(data), small.length, data.length].forEach((n, i) => v.setUint32(o + 10 + i * 4, n, true)); v.setUint16(o + 22, label.length, true); };
    const near = new DataView(new ArrayBuffer(30)), far = new DataView(new ArrayBuffer(46));
    near.setUint32(0, 0x04034b50, true); both(near, 4);
    far.setUint32(0, 0x02014b50, true); far.setUint16(4, 20, true); both(far, 6); far.setUint32(42, at, true);
    parts.push(near, label, small);
    list.push(far, label);
    at += 30 + label.length + small.length;
  }
  const end = new DataView(new ArrayBuffer(22)), long = list.reduce((n, p) => n + p.byteLength, 0), count = list.length / 2;
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, count, true); end.setUint16(10, count, true); end.setUint32(12, long, true); end.setUint32(16, at, true);
  return new Blob([...parts, ...list, end], { type });
}

// What was written, as a list of headings, lines, list items, tables, pictures and so on. It is read
// from page elements, so that plain text with marks and a web page go the same way.
const LEFT_OUT = new Set(['script', 'style', 'template', 'noscript', 'button', 'nav', 'iframe', 'object', 'input', 'select', 'textarea', 'title', 'canvas', 'audio', 'video', 'colgroup']);
const IN_LINE = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'data', 'del', 'dfn', 'em', 'font', 'i', 'ins', 'kbd', 'label', 'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var']);
export const words = (runs) => runs.map((r) => r.text).join('');
const tidy = (runs) => {
  const out = runs.filter((r) => r.text).map((r) => ({ ...r }));
  // One space where a page has a whole row of them, and none at the ends.
  let gap = true;
  for (const r of out) { r.text = [...r.text].filter((c) => { const space = c === ' ', keep = !(space && gap); gap = space || c === '\n'; return keep; }).join(''); }
  while (out.length && !out.at(-1).text.trimEnd()) out.pop();
  if (out.length) out.at(-1).text = out.at(-1).text.trimEnd();
  return out.filter((r) => r.text);
};

export function blocksOf(root) {
  const out = [];
  let runs = [], lists = 0;
  const put = (block) => out.push(block);
  const flush = (kind) => { const r = tidy(runs); runs = []; if (r.length) put({ t: 'p', runs: r, ...kind }); };
  const only = (node, look = {}) => { const was = runs, n = out.length; runs = []; walk(node, look, {}); const r = [...out.splice(n).flatMap((b) => (b.runs ? [...b.runs, { text: '\n' }] : [])), ...runs]; runs = was; return tidy(r); };
  const list = (node, level, kind) => {
    const ordered = node.localName === 'ol', id = ++lists;
    let n = Number(node.getAttribute('start') ?? 1);
    for (const li of node.children) {
      if (['ul', 'ol'].includes(li.localName)) { list(li, level + 1, kind); continue; }
      const from = out.length;
      walk(li, {}, { ...kind, level: level + 1 });
      flush({ ...kind, t: 'p', level: level + 1 });
      const first = out[from];
      if (first?.t === 'p') { Object.assign(first, { t: 'li', level, ordered, id, n }); n += 1; }
    }
  };
  const table = (node) => {
    const rows = [...node.querySelectorAll('tr')].filter((r) => r.closest('table') === node);
    const made = rows.map((r) => ({ head: r.parentNode.localName === 'thead' || [...r.children].every((c) => c.localName === 'th'), cells: [...r.children].flatMap((c) => [{ runs: only(c) }, ...Array.from({ length: Math.min(Math.max(1, c.colSpan || 1), 50) - 1 }, () => ({ runs: [] }))]) })).filter((r) => r.cells.some((c) => c.runs.length));
    const across = Math.max(0, ...made.map((r) => r.cells.length));
    for (const r of made) while (r.cells.length < across) r.cells.push({ runs: [] });
    if (node.caption) put({ t: 'h', level: 4, runs: only(node.caption) });
    if (across === 1) for (const r of made) put({ t: 'p', runs: r.cells[0].runs }); else if (made.length) put({ t: 'table', rows: made });
  };
  const walk = (node, look, kind) => {
    for (const k of node.childNodes) {
      if (k.nodeType === 3) { runs.push({ ...look, text: k.data.replace(/\s+/g, ' ') }); continue; }
      if (k.nodeType !== 1 || LEFT_OUT.has(k.localName) || k.hidden) continue;
      const tag = k.localName, h = /^h([1-6])$/.exec(tag);
      if (tag === 'br') runs.push({ text: '\n' });
      else if (tag === 'img' || tag === 'svg' || k.dataset?.src) { flush(kind); put({ t: 'img', node: tag === 'svg' ? k : null, src: k.dataset?.src ?? k.getAttribute('src') ?? '', alt: k.getAttribute('alt') ?? k.getAttribute('aria-label') ?? (tag === 'span' ? k.textContent : '') }); }
      else if (IN_LINE.has(tag)) {
        const href = tag === 'a' && /^(https?|mailto):/.test(k.getAttribute('href') ?? '') ? k.getAttribute('href') : look.href;
        walk(k, { ...look, b: look.b || tag === 'b' || tag === 'strong', i: look.i || ['i', 'em', 'cite'].includes(tag), code: look.code || ['code', 'kbd', 'samp'].includes(tag), href }, kind);
      } else {
        flush(kind);
        if (h) { const r = only(k); if (r.length) put({ t: 'h', level: Number(k.dataset.level ?? h[1]), runs: r.map((x) => ({ ...x, b: false })) }); }
        else if (tag === 'ul' || tag === 'ol') list(k, kind.level ?? 0, kind);
        else if (tag === 'table') table(k);
        else if (tag === 'pre') put({ t: 'code', text: k.textContent.replace(/\s+$/, '') });
        else if (tag === 'hr') put({ t: 'hr' });
        else if (tag === 'aside' && /\bnotes?\b/i.test(k.className)) put({ t: 'notes', runs: only(k) });
        else { walk(k, { ...look, b: look.b || tag === 'dt' }, tag === 'blockquote' ? { ...kind, quote: true } : kind); flush(tag === 'blockquote' ? { ...kind, quote: true } : kind); }
      }
    }
  };
  walk(root, {}, {});
  flush({});
  return out;
}

export const fromText = (text) => blocksOf(prose(text));
export function fromPage(html) {
  const page = new DOMParser().parseFromString(html, 'text/html'), css = [...page.querySelectorAll('style')].map((s) => s.textContent).join('\n');
  return blocksOf(page.body).map((b) => (b.node ? { ...b, css } : b));
}
export const fromRows = (rows) => [{ t: 'table', rows: rows.map((r, i) => ({ head: i === 0, cells: Array.from({ length: Math.max(...rows.map((x) => x.length)) }, (_, n) => ({ runs: r[n]?.trim() ? [{ text: r[n].trim() }] : [] })) })) }];

// Fetches the pictures. One that is not there, or is somewhere on the internet, is left out, and the
// file gets what it is called instead. A drawing becomes a picture, because older programs cannot
// show drawings.
export async function withPictures(blocks, get) {
  const draw = async (blob, w = 0, h = 0) => {
    const pic = new Image();
    pic.src = URL.createObjectURL(blob);
    await pic.decode();
    const wide = w || pic.naturalWidth || 800, high = h || pic.naturalHeight || 600, k = Math.min(4, 2000 / Math.max(wide, high), w ? 1600 / wide : 1);
    const paper = document.createElement('canvas');
    paper.width = Math.round(wide * k); paper.height = Math.round(high * k);
    paper.getContext('2d').drawImage(pic, 0, 0, paper.width, paper.height);
    URL.revokeObjectURL(pic.src);
    return { kind: 'png', data: new Uint8Array(await (await new Promise((yes) => { paper.toBlob(yes, 'image/png'); })).arrayBuffer()), w: wide, h: high };
  };
  const one = async (b) => {
    if (b.node) {
      const svg = b.node.cloneNode(true), box = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number), w = box[2] || parseFloat(svg.getAttribute('width')) || 300, h = box[3] || parseFloat(svg.getAttribute('height')) || 150;
      const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
      style.textContent = b.css ?? '';
      svg.prepend(style);
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); svg.setAttribute('width', w); svg.setAttribute('height', h);
      return draw(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }), w, h);
    }
    const blob = await get(b.src), kind = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif' }[blob.type];
    if (!kind || blob.size > 4e6) return draw(blob);
    const pic = await createImageBitmap(blob);
    return { kind, data: new Uint8Array(await blob.arrayBuffer()), w: pic.width, h: pic.height };
  };
  return Promise.all(blocks.map(async (b) => {
    if (b.t !== 'img') return b;
    try { return { ...b, pic: await one(b) }; } catch { return b.alt ? { t: 'p', runs: [{ text: `[Picture: ${b.alt}]`, i: true }] } : { t: 'p', runs: [] }; }
  })).then((all) => all.filter((b) => !b.runs || b.runs.length));
}

// Arabic and Hebrew run from right to left.
export const leftward = (text) => { const n = (text.match(/[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/g) ?? []).length; return n > text.replace(/[\s\d\p{P}]/gu, '').length / 2; };
const asNumber = (runs) => /^=|^[-+(]?\s*(?:[$€£¥₹]|[A-Z]{1,3}\$?)?\s*[\d.,'\s]*\d\s*(?:%|[$€£¥₹]|[A-Z]{3})?\)?$/.test(words(runs).trim());
// Whether the cells of a column are numbers, and so stand on the right.
export const numeric = (rows, n) => { const body = rows.filter((r) => !r.head && r.cells[n].runs.length); return body.length > 0 && body.every((r) => asNumber(r.cells[n].runs)); };
export const isSum = (row) => /^(grand |sub ?)?(total|sum|summe|gesamt|jumlah|totaal|totale)\b/i.test(words(row.cells[0].runs).trim());
// How wide each column should be, as parts of one: by its longest word and by how much is in it.
export function shares(rows, least = 0.06) {
  const n = rows[0].cells.length, need = Array.from({ length: n }, (_, i) => { const cells = rows.map((r) => words(r.cells[i].runs)); return Math.max(4, ...cells.map((c) => Math.max(...c.split(/\s+/).map((w) => Math.min(w.length, 24))))) + Math.min(60, Math.max(...cells.map((c) => c.length))) * 0.8; });
  const sum = need.reduce((a, b) => a + b, 0), part = need.map((x) => Math.max(least, x / sum)), all = part.reduce((a, b) => a + b, 0);
  return part.map((x) => x / all);
}

// Word ----------------------------------------------------------------------------------------------
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const INCH = 914400;
// Paper as it is used where you are: Letter in North America, and A4 elsewhere.
const letter = () => /-(US|CA|MX|PH|CL|CO|VE|CR|GT|PA|PR|SV|DO|NI)\b/i.test(navigator.language ?? '');

export async function makeWord(blocks, { title, by = '', look = 'tropical' }) {
  const c = PAINT[look] ?? PAINT.tropical, rels = [['rId1', 'styles', 'styles.xml'], ['rId2', 'numbering', 'numbering.xml'], ['rId3', 'footer', 'footer1.xml']], files = {}, nums = [];
  const [wide, high] = letter() ? [12240, 15840] : [11906, 16838], side = 1247, room = wide - side * 2;
  const link = (type, to) => { rels.push([`rId${rels.length + 1}`, type, to]); return `rId${rels.length}`; };
  const run = (r, more = '') => {
    const rtl = leftward(r.text), look = `${r.code ? '<w:rStyle w:val="Code"/>' : r.href ? '<w:rStyle w:val="Hyperlink"/>' : ''}${r.b ? '<w:b/><w:bCs/>' : ''}${r.i ? '<w:i/><w:iCs/>' : ''}${more}${rtl ? '<w:rtl/>' : ''}`;
    return `<w:r>${look && `<w:rPr>${look}</w:rPr>`}${r.text.split('\n').map((t) => t && `<w:t xml:space="preserve">${esc(t)}</w:t>`).join('<w:br/>')}</w:r>`;
  };
  const inside = (runs, more) => runs.map((r) => (r.href ? `<w:hyperlink r:id="${link('hyperlink', r.href)}" w:history="1">${run(r, more)}</w:hyperlink>` : run(r, more))).join('');
  // `before` and `after` are what Word wants to hear before and after the direction of the text.
  const para = (runs, before = '', after = '', more = '') => { const both = `${before}${leftward(words(runs)) ? '<w:bidi/>' : ''}${after}`; return `<w:p>${both && `<w:pPr>${both}</w:pPr>`}${inside(runs, more)}</w:p>`; };
  const style = (name) => `<w:pStyle w:val="${name}"/>`;
  const heads = blocks.filter((b) => b.t === 'h').map((b) => b.level), top = Math.min(...heads), named = blocks[0]?.t === 'h' && blocks[0].level === top && heads.filter((l) => l === top).length === 1;
  const depth = [...new Set(named ? heads.slice(1) : heads)].sort();
  let pics = 0;
  const body = blocks.map((b, i) => {
    if (b.t === 'h') return para(b.runs, style(named && i === 0 ? 'Title' : `Heading${Math.min(4, depth.indexOf(b.level) + 1)}`));
    if (b.t === 'li') {
      let num = nums.find((n) => n.id === b.id);
      if (!num) nums.push(num = { id: b.id, ordered: b.ordered, level: b.level, start: b.n ?? 1 });
      return para(b.runs, `${style('ListParagraph')}<w:numPr><w:ilvl w:val="${Math.min(b.level, 5)}"/><w:numId w:val="${nums.indexOf(num) + 1}"/></w:numPr>`);
    }
    if (b.t === 'hr') return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="' + c.line + '"/></w:pBdr></w:pPr></w:p>';
    if (b.t === 'code') return b.text.split('\n').map((t) => para([{ text: t || ' ' }], style('CodeBlock'))).join('');
    if (b.t === 'notes') return para(b.runs, style('Quote'));
    if (b.t === 'img') {
      const k = Math.min(1, room / 1440 / (b.pic.w / 96), 7.5 / (b.pic.h / 96)), cx = Math.round(b.pic.w / 96 * k * INCH), cy = Math.round(b.pic.h / 96 * k * INCH), n = ++pics;
      files[`word/media/picture${n}.${b.pic.kind}`] = b.pic.data;
      return `<w:p><w:pPr><w:spacing w:before="120" w:after="200"/></w:pPr><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}" descr="${esc(b.alt)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="Picture ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${link('image', `media/picture${n}.${b.pic.kind}`)}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
    }
    if (b.t === 'table') {
      const parts = shares(b.rows).map((p) => Math.floor(p * room)), right = parts.map((_, n) => numeric(b.rows, n));
      const edge = (name, size, rgb) => `<w:${name} w:val="single" w:sz="${size}" w:space="0" w:color="${rgb}"/>`;
      const row = (r) => { const sum = !r.head && isSum(r); return `<w:tr><w:trPr><w:cantSplit/>${r.head ? '<w:tblHeader/>' : ''}</w:trPr>${r.cells.map((x, n) => `<w:tc><w:tcPr><w:tcW w:w="${parts[n]}" w:type="dxa"/>${sum ? `<w:tcBorders>${edge('top', 12, c.main)}</w:tcBorders>` : ''}${r.head ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.deep}"/>` : ''}</w:tcPr>${para(r.head || sum ? x.runs.map((t) => ({ ...t, b: true })) : x.runs, style('TableText'), right[n] ? '<w:jc w:val="right"/>' : '', r.head ? '<w:color w:val="FFFFFF"/>' : '')}</w:tc>`).join('')}</w:tr>`; };
      return `<w:tbl><w:tblPr><w:tblW w:w="${parts.reduce((a, x) => a + x, 0)}" w:type="dxa"/><w:tblBorders>${edge('bottom', 8, c.line)}${edge('insideH', 4, c.line)}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${parts.map((p) => `<w:gridCol w:w="${p}"/>`).join('')}</w:tblGrid>${b.rows.map(row).join('')}</w:tbl><w:p><w:pPr><w:spacing w:after="60"/></w:pPr></w:p>`;
    }
    return para(b.runs, b.quote ? style('Quote') : '', b.level ? `<w:ind w:left="${b.level * 400}"/>` : '');
  }).join('');
  const font = (f) => `<w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}"/>`, size = (n) => `<w:sz w:val="${n}"/><w:szCs w:val="${n}"/>`, space = (b, a, l = 0) => `<w:spacing w:before="${b}" w:after="${a}"${l ? ` w:line="${l}" w:lineRule="auto"` : ''}/>`;
  const own = (id, name, pPr, rPr, base = 'Normal', next = '') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="${base}"/>${next && `<w:next w:val="${next}"/>`}<w:qFormat/><w:pPr>${pPr}</w:pPr>${rPr && `<w:rPr>${rPr}</w:rPr>`}</w:style>`;
  const head = (n, pt, rgb, before) => own(`Heading${n}`, `heading ${n}`, `<w:keepNext/><w:keepLines/>${space(before, 80)}<w:outlineLvl w:val="${n - 1}"/>`, `${font(c.head)}<w:b/><w:bCs/><w:color w:val="${rgb}"/>${size(pt)}`, 'Normal', 'Normal');
  const styles = `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>${font(c.body)}<w:color w:val="${c.ink}"/>${size(21)}</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>${space(0, 130, 276)}</w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
${own('Title', 'Title', `<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="24" w:space="8" w:color="${c.bright}"/></w:pBdr>${space(0, 320, 240)}`, `${font(c.head)}<w:b/><w:bCs/><w:color w:val="${c.deep}"/>${size(50)}`, 'Normal', 'Normal')}
${head(1, 32, c.main, 340)}${head(2, 25, c.deep, 260)}${head(3, 22, c.main, 200)}${head(4, 21, c.soft, 160)}
${own('ListParagraph', 'List Paragraph', space(0, 70), '')}${own('TableText', 'Table Text', space(0, 0, 259), size(19))}
${own('Quote', 'Quote', `<w:pBdr><w:left w:val="single" w:sz="24" w:space="10" w:color="${c.bright}"/></w:pBdr>${space(140, 180)}<w:ind w:left="280"/>`, `<w:color w:val="${c.soft}"/>`)}${own('CodeBlock', 'Code Block', `<w:pBdr>${['top', 'left', 'bottom', 'right'].map((s) => `<w:${s} w:val="single" w:sz="24" w:space="2" w:color="${c.wash}"/>`).join('')}</w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="${c.wash}"/>${space(0, 0, 252)}<w:ind w:left="120" w:right="120"/>`, `${font('Consolas')}${size(18)}`)}
<w:style w:type="character" w:styleId="Code"><w:name w:val="Code"/><w:rPr>${font('Consolas')}${size(19)}</w:rPr></w:style><w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="${c.main}"/><w:u w:val="single"/></w:rPr></w:style></w:styles>`;
  const levels = (ordered) => Array.from({ length: 6 }, (_, n) => `<w:lvl w:ilvl="${n}"><w:start w:val="1"/><w:numFmt w:val="${ordered ? ['decimal', 'lowerLetter', 'lowerRoman'][n % 3] : 'bullet'}"/><w:lvlText w:val="${ordered ? `%${n + 1}.` : ['\u2022', '\u25E6', '\u25AA'][n % 3]}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${400 * (n + 1)}" w:hanging="340"/></w:pPr><w:rPr>${ordered ? '' : font('Arial')}<w:color w:val="${c.main}"/></w:rPr></w:lvl>`).join('');
  Object.assign(files, {
    'word/document.xml': `${HEAD}<w:document ${W}><w:body>${body || '<w:p/>'}<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="${wide}" w:h="${high}"/><w:pgMar w:top="1247" w:right="${side}" w:bottom="1134" w:left="${side}" w:header="624" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    'word/styles.xml': styles,
    'word/numbering.xml': `${HEAD}<w:numbering ${W}>${[false, true].map((o, n) => `<w:abstractNum w:abstractNumId="${n}"><w:multiLevelType w:val="hybridMultilevel"/>${levels(o)}</w:abstractNum>`).join('')}${nums.map((n, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${(n.ordered ? 1 : 0)}"/>${n.ordered ? `<w:lvlOverride w:ilvl="${Math.min(n.level, 5)}"><w:startOverride w:val="${n.start}"/></w:lvlOverride>` : ''}</w:num>`).join('')}</w:numbering>`,
    'word/footer1.xml': `${HEAD}<w:ftr ${W}><w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:rPr><w:color w:val="${c.soft}"/>${size(17)}</w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:color w:val="${c.soft}"/>${size(17)}</w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:color w:val="${c.soft}"/>${size(17)}</w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`,
  });
  const kind = 'officedocument.wordprocessingml.';
  return zip({ '[Content_Types].xml': contents([['word/document.xml', `${kind}document.main`], ['word/styles.xml', `${kind}styles`], ['word/numbering.xml', `${kind}numbering`], ['word/footer1.xml', `${kind}footer`], CORE]), '_rels/.rels': links([['rId1', 'officeDocument', 'word/document.xml'], toCore]), ...about(title, by), 'word/_rels/document.xml.rels': links(rels), ...files }, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}

// Excel ---------------------------------------------------------------------------------------------
const COIN = '(?:(?:US|S|A|C|NZ|HK|NT|R)?\\$|[€£¥₹₩₽₺฿₫₪]|RM|Rp|kr|zł|Kč|[A-Z]{3})';
const NUMBER = new RegExp(`^(-)?\\s*(${COIN}\\s?)?(-)?(\\d[\\d.,' \u00a0\u202f]*|[.,]\\d+)(\\s?(?:%|${COIN}))?$`);

// A number as Excel keeps it, and how it was written: `RM 1,250.00` is 1250 and looks like before.
// `comma` says that this column writes 1.250,00. Nothing that only looks like a number is changed:
// 007, a long card number and a phone number stay as they are.
export function numberIn(text, comma) {
  // (12) is how bookkeepers write -12.
  const less = /^\(([^()-]+)\)$/.exec(text.trim());
  if (less) { const num = numberIn(less[1], comma); return num && { value: -num.value, look: num.look }; }
  const m = NUMBER.exec(text.trim());
  if (!m || (m[1] && m[3])) return null;
  const raw = m[4].trim(), [big, small] = comma ? ['.', ','] : [',', '.'], grouped = new RegExp(`^\\d{1,3}(?:[${big}' \u00a0\u202f]\\d{3})+(?:[${small}]\\d+)?$`).test(raw);
  if (!grouped && !new RegExp(`^\\d*(?:[${small}]\\d+)?$`).test(raw)) return null;
  const digits = raw.replace(new RegExp(`[^\\d${small}]`, 'g'), '').replace(small, '.'), before = m[2] ?? '', after = (m[5] && /\s$/.test(m[4]) ? ' ' : '') + (m[5] ?? '');
  if (/^0\d/.test(digits) || digits.replace(/\D/g, '').length > 15) return null;
  const decimals = (digits.split('.')[1] ?? '').length, part = after.trim() === '%', quoted = (s) => (s ? `"${s}"` : '');
  const look = `${quoted(before)}${grouped || before || (after && !part) ? '#,##0' : '0'}${decimals ? `.${'0'.repeat(decimals)}` : ''}${part ? '%' : quoted(after)}`;
  return { value: Number((part ? Number(digits) / 100 : Number(digits)).toPrecision(15)) * (m[1] || m[3] ? -1 : 1), look: look === '0' ? '' : look };
}
// Sums that somebody wrote into a table go on counting, as long as they only count. Anything that
// could fetch or start something stays what it is: text.
const CAN = new Set(['SUM', 'AVERAGE', 'MIN', 'MAX', 'COUNT', 'COUNTA', 'COUNTIF', 'SUMIF', 'SUMPRODUCT', 'ROUND', 'ROUNDUP', 'ROUNDDOWN', 'ABS', 'IF', 'AND', 'OR', 'NOT', 'MEDIAN', 'PRODUCT', 'INT', 'MOD']);
export const counts = (text) => /^=[\w\s$:.,;+\-*/^()<>=%"]+$/.test(text) && [...text.replace(/"[^"]*"/g, '').matchAll(/([A-Za-z_][\w.]*)\s*(\()?/g)].every((m) => (m[2] ? CAN.has(m[1].toUpperCase()) : /^[A-Z]{1,3}\d{0,7}$|^(TRUE|FALSE)$/i.test(m[1])));

const letters = (n) => (n >= 26 ? letters(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + (n % 26));
// Every table with what it is about, which is the heading or the line before it.
export function tablesOf(blocks) {
  const used = new Set();
  return blocks.flatMap((b, i) => {
    if (b.t !== 'table') return [];
    const head = blocks.slice(0, i).findLast((x) => x.t === 'h'), plain = (head ? words(head.runs) : '').replace(/[[\]:*?/\\\n]/g, ' ').replace(/\s+/g, ' ').replace(/^['\s]+|['\s]+$/g, '').slice(0, 31).trim() || 'Table';
    let name = plain;
    for (let n = 2; used.has(name.toLowerCase()) || name.toLowerCase() === 'history'; n++) name = `${plain.slice(0, 27).trim()} ${n}`;
    used.add(name.toLowerCase());
    return [{ name, rows: b.rows }];
  });
}

// Whether a column writes 4,50 or 4.50: what its own numbers show, else what the table shows, else
// the money. Where a column has both, the odd ones out stay text instead of becoming a wrong number.
const COMMA = /\d,\d{1,2}(?!\d)|\.\d{3},\d|\d\.\d{3}\.\d{3}/, POINT = /\d\.\d{1,2}(?!\d)|,\d{3}\.\d|\d,\d{3},\d{3}/, MONEY = /(€|EUR|R\$|BRL|Rp|IDR|₫|VND|zł|kr)\.?\s*\d{1,3}\.\d{3}$|^\d{1,3}\.\d{3}\s*(€|EUR|₫|VND|zł|kr)/i;
export function commas(rows, across) {
  const cols = Array.from({ length: across }, (_, n) => rows.filter((r) => !r.head).map((r) => words(r.cells[n].runs).trim()).filter((t) => numberIn(t, true) || numberIn(t, false)));
  const shows = (list) => [list.some((t) => COMMA.test(t)), list.some((t) => POINT.test(t))], all = shows(cols.flat());
  return cols.map((list) => { const [comma, point] = shows(list); return comma || point ? !point : all[0] !== all[1] ? all[0] : list.some((t) => MONEY.test(t)); });
}

export async function makeExcel(blocks, { title, by = '', look = 'tropical' }) {
  const c = PAINT[look] ?? PAINT.tropical, sheets = tablesOf(blocks), styles = [''], looks = [];
  // One style for each way a cell can look: [how the number is written, letters, fill, edge, place].
  const style = (code, font, fill, edge, place, as = '') => {
    if (code && !looks.includes(code)) looks.push(code);
    const xf = `<xf numFmtId="${code ? 164 + looks.indexOf(code) : 0}" fontId="${font}" fillId="${fill}" borderId="${edge}" xfId="0"${as} applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="${fill ? 'center' : 'top'}" indent="1"${place}/></xf>`;
    if (!styles.includes(xf)) styles.push(xf);
    return styles.indexOf(xf);
  };
  const made = sheets.map(({ rows }) => {
    const across = rows[0].cells.length, right = Array.from({ length: across }, (_, n) => numeric(rows, n)), top = rows.findIndex((r) => !r.head);
    const style_of = commas(rows, across);
    const wide = Array.from({ length: across }, (_, n) => Math.min(60, Math.max(9, ...rows.map((r) => Math.max(...words(r.cells[n].runs).split('\n').map((t) => t.length)) * 1.15 + 5))));
    const cell = (x, n, r, y) => {
      const text = words(x.runs).trim(), ref = `${letters(n)}${y + 1}`, sum = !r.head && isSum(r), font = r.head ? 1 : sum || (x.runs.length && x.runs.every((t) => t.b)) ? 2 : 0;
      const long = text.length * 1.15 > 58 || text.includes('\n'), paint = (code, side = r.head && right[n] ? 'right' : 'left', as = '') => style(code, font, r.head ? 2 : 0, sum ? 2 : 1, ` horizontal="${side}"${long ? ' wrapText="1"' : ''}`, as);
      if (!text) return `<c r="${ref}" s="${paint('')}"/>`;
      if (!r.head) {
        const num = numberIn(text, style_of[n]);
        // A total that is the sum of what stands above it stays right when a number is changed.
        let from = y;
        while (num && sum && from > 0 && !rows[from - 1].head && !isSum(rows[from - 1])) from--;
        const above = num && sum ? rows.slice(from, y).map((b) => words(b.cells[n].runs).trim()).map((t) => (t ? numberIn(t, style_of[n])?.value ?? NaN : null)).filter((v) => v !== null) : [];
        if (above.length > 1 && Math.abs(above.reduce((a, b) => a + b, 0) - num.value) < 1e-6) return `<c r="${ref}" s="${paint(num.look, 'right')}"><f>SUM(${letters(n)}${from + 1}:${letters(n)}${y})</f><v>${num.value}</v></c>`;
        if (num) return `<c r="${ref}" s="${paint(num.look, 'right')}"><v>${num.value}</v></c>`;
        const day = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text), at = day && Date.UTC(day[1], day[2] - 1, day[3]);
        if (day && at > Date.UTC(1900, 2, 1) && new Date(at).toISOString().startsWith(text)) return `<c r="${ref}" s="${paint('yyyy\\-mm\\-dd')}"><v>${at / 864e5 + 25569}</v></c>`;
        if (counts(text)) return `<c r="${ref}" s="${paint('', 'right')}"><f>${esc(text.slice(1))}</f></c>`;
      }
      return `<c r="${ref}" s="${text[0] === '=' ? paint('', 'left', ' quotePrefix="1"') : paint('')}" t="inlineStr"><is><t>${esc(text)}</t></is></c>`;
    };
    const area = `A1:${letters(across - 1)}${rows.length}`;
    return `${HEAD}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="${area}"/><sheetViews><sheetView showGridLines="0" workbookViewId="0">${top > 0 ? `<pane ySplit="${top}" topLeftCell="A${top + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="17"/><cols>${wide.map((w, n) => `<col min="${n + 1}" max="${n + 1}" width="${w.toFixed(1)}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, y) => `<row r="${y + 1}"${r.head ? ' ht="22" customHeight="1"' : ''}>${r.cells.map((x, n) => cell(x, n, r, y)).join('')}</row>`).join('')}</sheetData>${top === 1 && rows.length > 2 ? `<autoFilter ref="A1:${letters(across - 1)}${isSum(rows.at(-1)) ? rows.length - 1 : rows.length}"/>` : ''}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="${letter() ? 1 : 9}" orientation="${wide.reduce((a, w) => a + w, 0) > 95 ? 'landscape' : 'portrait'}" fitToHeight="0"/></worksheet>`;
  });
  const font = (more, rgb) => `<font>${more}<sz val="11"/><color rgb="FF${rgb}"/><name val="${c.body}"/></font>`, line = (name, kind, rgb) => `<${name} style="${kind}"><color rgb="FF${rgb}"/></${name}>`;
  const book = `${HEAD}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${looks.length ? `<numFmts count="${looks.length}">${looks.map((l, n) => `<numFmt numFmtId="${164 + n}" formatCode="${esc(l)}"/>`).join('')}</numFmts>` : ''}<fonts count="3">${font('', c.ink)}${font('<b/>', 'FFFFFF')}${font('<b/>', c.ink)}</fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${c.deep}"/></patternFill></fill></fills><borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/>${line('bottom', 'thin', c.line)}<diagonal/></border><border><left/><right/>${line('top', 'medium', c.main)}<bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${styles.length}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${styles.slice(1).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const kind = 'officedocument.spreadsheetml.';
  return zip({
    '[Content_Types].xml': contents([['xl/workbook.xml', `${kind}sheet.main`], ['xl/styles.xml', `${kind}styles`], ...made.map((_, n) => [`xl/worksheets/sheet${n + 1}.xml`, `${kind}worksheet`]), CORE]),
    '_rels/.rels': links([['rId1', 'officeDocument', 'xl/workbook.xml'], toCore]), ...about(title, by),
    'xl/workbook.xml': `${HEAD}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, n) => `<sheet name="${esc(s.name)}" sheetId="${n + 1}" r:id="rId${n + 2}"/>`).join('')}</sheets><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`,
    'xl/_rels/workbook.xml.rels': links([['rId1', 'styles', 'styles.xml'], ...made.map((_, n) => [`rId${n + 2}`, 'worksheet', `worksheets/sheet${n + 1}.xml`])]),
    'xl/styles.xml': book, ...Object.fromEntries(made.map((x, n) => [`xl/worksheets/sheet${n + 1}.xml`, x])),
  }, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
