// Makes a PowerPoint file out of what co-workers write: each heading is a slide, and what comes after
// "Notes:" is for the speaker. The slides belong to the look of the office. The first one is its wall
// with the wide strip of colour under it, and the others stand on that strip. Titles and lists are
// real ones, so everything can be changed in PowerPoint.
import { PAINT, HEAD, esc, contents, links, about, CORE, toCore, zip, words, leftward, numeric, isSum, shares } from './make.js';

const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const W = 13.333, H = 7.5, E = (inch) => Math.round(inch * 914400);
// Slides in the neon office are dark, and a page to print is not.
const NIGHT = { deep: '0F0C1F', main: '19B9CC', bright: 'F0489C', ink: 'F2EEFF', soft: 'B9AEE0', page: '1D1738', wash: '2C2450', line: '4A4088', head: 'Tahoma', body: 'Tahoma', wide: 0.6, night: true };
const paint = (look) => (look === 'neon' ? NIGHT : PAINT[look] ?? PAINT.tropical);

// The slides in a text: [{ title, blocks, notes }]. The first is the cover.
export function slidesOf(blocks, name) {
  const heads = blocks.filter((b) => b.t === 'h').map((b) => b.level), top = Math.min(...heads), cover = blocks.find((b) => b.t !== 'img' && b.t !== 'hr'), one = cover?.t === 'h' && cover.level === top && heads.filter((l) => l === top).length === 1;
  const under = [...new Set(heads)].sort()[1] ?? top;
  // A heading with another one right under it only opens a part, so both begin a slide.
  const parts = blocks.filter((b, i) => b.t === 'h' && b.level === top && blocks[i + 1]?.t === 'h' && blocks[i + 1].level > top).length;
  const deep = one || parts * 2 > heads.filter((l) => l === top).length ? under : top, out = [];
  let now = null, noting = false;
  const open = (title, level = top) => { now = { title, level, blocks: [], notes: [] }; noting = false; out.push(now); };
  blocks.forEach((b, i) => {
    if (b.t === 'h' && b.level <= deep) { open(words(b.runs).replace(/\s*\n\s*/g, ' ').replace(/^(slide|folie|slaid)\s*\d+\s*[:.\u2013\u2014-]\s*/i, ''), b.level); return; }
    if (b.t === 'hr') { if (now && blocks[i + 1] && blocks[i + 1].t !== 'h' && now.blocks.length && !noting) open(''); return; }
    if (!now) open('');
    const said = b.runs && /^\s*(speaker(?:'s)? |trainer(?:'s)? )?notes?( for the (speaker|trainer))?\s*:\s*/i.exec(words(b.runs));
    if (b.t === 'notes') { now.notes.push(words(b.runs)); return; }
    if (said) { noting = true; const rest = words(b.runs).slice(said[0].length).trim(); if (rest) now.notes.push(rest); return; }
    if (noting && b.runs) now.notes.push(`${b.t === 'li' ? '- ' : ''}${words(b.runs)}`); else now.blocks.push(b.t === 'h' ? { t: 'p', runs: b.runs.map((r) => ({ ...r, b: true })), head: true } : b);
  });
  if (!out.length) return [];
  // The cover says what it is about. A longer beginning gets a slide of its own after it.
  const first = out[0], short = first.blocks.every((b) => b.t === 'p') && first.blocks.reduce((n, b) => n + words(b.runs).length, 0) <= 180;
  if (one && short) out[0] = { ...first, cover: true, under: first.blocks.map((b) => words(b.runs)).join('\n'), blocks: [] };
  else out.unshift({ title: one ? first.title : name, cover: true, under: '', blocks: [], notes: [] });
  return out.filter((s) => s.cover || s.title || s.blocks.length);
}

// The wall of each office, flat, as [colour, corners of many shapes] in inches. Nothing sticks out.
function wall(look, w, h) {
  const layers = new Map(), put = (rgb, ...points) => { if (!layers.has(rgb)) layers.set(rgb, []); layers.get(rgb).push(points); };
  const box = (rgb, x, y, wide, high) => { const a = Math.max(0, x), b = Math.max(0, y), c = Math.min(w, x + wide), d = Math.min(h, y + high); if (c - a > 0.01 && d - b > 0.01) put(rgb, [a, b], [c, b], [c, d], [a, d]); };
  const line = (rgb, x1, y1, x2, y2, thick) => { const l = Math.hypot(x2 - x1, y2 - y1), nx = -(y2 - y1) / l * thick / 2, ny = (x2 - x1) / l * thick / 2; put(rgb, ...[[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]].map(([x, y]) => [Math.min(w, Math.max(0, x)), Math.min(h, Math.max(0, y))])); };
  const dice = (a, b) => ((a * 7919 + b * 104729 + a * b * 31) % 97) / 97;
  if (look === 'modern') {
    // Tall windows in black steel, with the light falling through.
    box('CBDDEA', 0, 0, w, h);
    const n = Math.max(1, Math.round(w / 1.9)), step = w / n;
    for (let i = 0; i < n; i++) for (const [at, wide] of [[0.18, 0.3], [0.56, 0.12]]) put('E1ECF3', [step * (i + at + 0.16), 0], [step * (i + at + 0.16 + wide), 0], [step * (i + at + wide), h], [step * (i + at), h]);
    for (let i = 0; i <= n; i++) box('1D2125', i * step - 0.05, 0, 0.1, h);
    for (const y of [0, h * 0.3, h - 0.08]) box('1D2125', 0, y, w, 0.08);
  } else if (look === 'loft') {
    box('7E3E2E', 0, 0, w, h);
    const high = h / Math.round(h / 0.325), wide = 0.92;
    for (let r = 0; r * high < h - 0.01; r++) for (let i = -1; i * wide < w; i++) { const d = dice(r + 3, i + 5); box(d < 0.16 ? 'BC6A52' : d < 0.34 ? '93452F' : 'A4533C', (i + (r % 2) / 2) * wide + 0.02, r * high + 0.02, wide - 0.04, high - 0.04); }
  } else if (look === 'paper') {
    // Sliding screens of paper in frames of cedar.
    box('F3EBD8', 0, 0, w, h);
    const n = Math.max(1, Math.round(w / 2.2)), step = w / n, down = Math.max(2, Math.round(h / 0.78)), cell = h / down;
    for (let i = 0; i < n; i++) { if (i % 4 === 2) box('C3CDB4', i * step, 0, step, h); else for (let k = 1; k < 4; k++) box('8A6348', (i + k / 4) * step - 0.014, 0, 0.028, h); }
    for (let k = 1; k < down; k++) for (let i = 0; i < n; i++) if (i % 4 !== 2) box('8A6348', i * step, k * cell - 0.014, step, 0.028);
    for (let i = 0; i <= n; i++) box('4A3226', i * step - 0.065, 0, 0.13, h);
    for (const y of [0, h - 0.12]) box('4A3226', 0, y, w, 0.12);
  } else if (look === 'neon') {
    // The floor at night, running away to a line far back.
    box('15112A', 0, 0, w, h);
    const far = h * 0.34, n = Math.max(3, Math.round(w / 0.9)), mid = w / 2;
    for (let i = -n; i <= n * 2; i++) { const x = mid + (i - n / 2) * w / n * 0.42, to = mid + (i - n / 2) * w / n * 1.5; if (x < 0 || x > w) continue; const out = to < 0 ? (x / (x - to)) : to > w ? (w - x) / (to - x) : 1; line('B83A86', x, far, x + (to - x) * out, far + (h - far) * out, 0.022); }
    for (let k = 1; k < 8; k++) box('2FA6C4', 0, far + (h - far) * (k / 8) ** 1.7, w, 0.02);
    box('F0489C', 0, far - 0.02, w, 0.05);
    for (const [x, y, r] of [[0.2, 0.17, 0.3], [0.52, 0.12, 0.24], [0.83, 0.2, 0.34]]) for (let a = 0; a < 40; a++) { const at = (q) => [x * w + Math.cos(q * Math.PI / 20) * r * Math.min(1, w / 5), y * h + Math.sin(q * Math.PI / 20) * r * 0.36 * Math.min(1, w / 5)]; line('7FE3EE', ...at(a), ...at(a + 1.1), 0.03); }
  } else {
    // Breeze blocks: a slanted bar in each, and the sky in the two corners it leaves open.
    box('EFF3EC', 0, 0, w, h);
    const cols = Math.max(1, Math.round(w / 0.56)), rows = Math.max(1, Math.round(h / 0.56)), a = w / cols, b = h / rows, m = 0.055, k = 0.66;
    for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
      const at = (x, y) => [(i + ((r + i) % 2 ? 1 - x : x)) * a, (r + y) * b], l = m / a, t = m / b;
      put('9ED0C4', at(l, t), at(k, t), at(l, k)); put('6FAE9F', at(l, t), at(l + 0.17, t), at(l, t + 0.17));
      put('9ED0C4', at(1 - l, 1 - t), at(1 - k, 1 - t), at(1 - l, 1 - k)); put('6FAE9F', at(1 - l, 1 - t), at(1 - l - 0.17, 1 - t), at(1 - l, 1 - t - 0.17));
    }
  }
  return [...layers];
}

let ids = 0;
const place = (x, y, w, h) => `<a:xfrm><a:off x="${E(x)}" y="${E(y)}"/><a:ext cx="${E(w)}" cy="${E(h)}"/></a:xfrm>`;
const fill = (c) => `<a:solidFill>${/^[0-9A-F]{6}$/.test(c) ? `<a:srgbClr val="${c}"/>` : `<a:schemeClr val="${c}"/>`}</a:solidFill>`;
const named = (name, more = '', about = '') => `<p:nvSpPr><p:cNvPr id="${++ids}" name="${name}"${about}/><p:cNvSpPr${more ? '><a:spLocks noGrp="1"/></p:cNvSpPr>' : '/>'}<p:nvPr${more ? ` >${more}</p:nvPr>`.replace(' >', '>') : ' userDrawn="1"/>'}</p:nvSpPr>`;
const block = (name, c, x, y, w, h) => `<p:sp>${named(name)}<p:spPr>${place(x, y, w, h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill(c)}<a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
const mural = (look, x, y, w, h) => wall(look, w, h).map(([rgb, shapes], n) => `<p:sp>${named(`Wall ${n + 1}`)}<p:spPr>${place(x, y, w, h)}<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${E(w)}" h="${E(h)}">${shapes.map((s, j) => `${j && ['modern', 'paper', 'neon'].includes(look) ? `</a:path><a:path w="${E(w)}" h="${E(h)}">` : ''}${s.map(([px, py], i) => `<a:${i ? 'lnTo' : 'moveTo'}><a:pt x="${E(px)}" y="${E(py)}"/></a:${i ? 'lnTo' : 'moveTo'}>`).join('')}<a:close/>`).join('')}</a:path></a:pathLst></a:custGeom>${fill(rgb)}<a:ln><a:noFill/></a:ln></p:spPr></p:sp>`).join('');
const TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const ground = (c) => `<p:bg><p:bgPr>${fill(c)}<a:effectLst/></p:bgPr></p:bg>`;
const sheet = (tag, back, shapes, more = '', attrs = '') => { const s = `${HEAD}<p:${tag} ${NS}${attrs}><p:cSld${tag === 'sldLayout' ? ` name="${back.name}"` : ''}>${back.c ? ground(back.c) : ''}<p:spTree>${TREE}${shapes}</p:spTree></p:cSld>${more}</p:${tag}>`; ids = 1; return s; };

// Where things stand on a slide, in inches.
const TITLE = [0.75, 0.46, 11.83, 1.16], BODY = [0.75, 1.86, 11.83, 4.62], FOOT = 6.96, SIDE = 10.9;
const holder = (type, idx, name, [x, y, w, h], body, style = '', text = '') => `<p:sp>${named(name, `<p:ph type="${type}"${idx ? ` idx="${idx}"` : ''}${['ftr', 'sldNum'].includes(type) ? ' sz="quarter"' : ''}/>`)}<p:spPr>${place(x, y, w, h)}</p:spPr><p:txBody><a:bodyPr ${body}><a:normAutofit/></a:bodyPr><a:lstStyle>${style}</a:lstStyle>${text || `<a:p><a:r><a:rPr/><a:t>${name}</a:t></a:r></a:p>`}</p:txBody></p:sp>`;
const level = (n, { left = 0, hang = 0, size, c, b = 0, font = '+mn-lt', bullet = '', before = 0, algn = 'l' }) => `<a:lvl${n}pPr marL="${E(left)}" indent="${E(-hang)}" algn="${algn}"><a:lnSpc><a:spcPct val="${size > 30 ? 92000 : 100000}"/></a:lnSpc><a:spcBef><a:spcPts val="${before * 100}"/></a:spcBef>${bullet ? `<a:buClr>${/^[0-9A-F]{6}$/.test(c) ? '' : ''}<a:schemeClr val="accent1"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="${bullet}"/>` : '<a:buNone/>'}<a:defRPr sz="${size * 100}" b="${b}">${fill(c)}<a:latin typeface="${font}"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl${n}pPr>`;
const number = (c, x = W - 1.75) => holder('sldNum', 12, 'Slide number', [x, FOOT + 0.06, 1, 0.42], 'lIns="0" rIns="0" anchor="ctr"', level(1, { size: 12, c, b: 1, algn: 'r' }), '<a:p><a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr/><a:t>1</a:t></a:fld></a:p>');

function theme(c, name) {
  const rgb = (tag, v) => `<a:${tag}><a:srgbClr val="${v}"/></a:${tag}>`, dark = c.night ? c.page : c.ink, light = c.night ? c.ink : c.page;
  const font = (f) => `<a:latin typeface="${f}"/><a:ea typeface=""/><a:cs typeface=""/>`, three = (x) => x.repeat(3);
  return `${HEAD}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="${name}"><a:themeElements><a:clrScheme name="${name}">${rgb('dk1', dark)}${rgb('lt1', light)}${rgb('dk2', c.deep)}${rgb('lt2', c.wash)}${[c.main, c.bright, c.soft, 'C9472F', '4B86B4', '8A6FB0'].map((v, i) => rgb(`accent${i + 1}`, v)).join('')}${rgb('hlink', c.main)}${rgb('folHlink', c.soft)}</a:clrScheme><a:fontScheme name="${name}"><a:majorFont>${font(c.head)}</a:majorFont><a:minorFont>${font(c.body)}</a:minorFont></a:fontScheme><a:fmtScheme name="${name}"><a:fillStyleLst>${three('<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>')}</a:fillStyleLst><a:lnStyleLst>${three('<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>')}</a:lnStyleLst><a:effectStyleLst>${three('<a:effectStyle><a:effectLst/></a:effectStyle>')}</a:effectStyleLst><a:bgFillStyleLst>${three('<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>')}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
}

// How many lines a text takes, and how high it gets. A little is added, because the letters of this
// computer may be other ones.
const lines = (text, size, wide, k) => text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length * size * k / 72 / wide)), 0);
const STEP = [0, 22, 20, 18];
const sizeOf = (b) => (b.t === 'code' ? 16 : b.t === 'li' ? STEP[Math.min(3, b.level + 1)] : STEP[1]);
const tall = (b, wide, k, scale = 1) => { const s = sizeOf(b) * scale, text = b.t === 'code' ? b.text : words(b.runs); return lines(text, s, wide - (b.t === 'li' ? 0.4 * (b.level + 1) * Math.max(1, scale) : 0), b.t === 'code' ? 0.6 : k) * s * 1.2 / 72 + 9 * scale / 72; };
const high = (list, wide, k, scale) => list.reduce((n, b) => n + tall(b, wide, k, scale), 0);
const pieces = (b, most) => {
  // A text that is longer than a slide is cut between its sentences.
  if (!b.runs || b.runs.length > 1 || words(b.runs).length <= most) return [b];
  const out = [''];
  for (const s of words(b.runs).match(/[^.!?\n]+[.!?]*\s*/g) ?? []) if (out.at(-1) && out.at(-1).length + s.length > most) out.push(s); else out[out.length - 1] += s;
  return out.map((text, i) => ({ ...b, t: i && b.t === 'li' ? 'p' : b.t, runs: [{ ...b.runs[0], text: text.trim() }] }));
};

const rowTall = (r, parts, wide, k, size) => Math.max(...r.cells.map((c, n) => lines(words(c.runs), size, parts[n] * wide - 0.22, k))) * size * 1.2 / 72 + 0.15;

// Puts the blocks of each slide where they fit, and goes on with another slide where they do not.
function layOut(slides, k) {
  const out = [];
  for (const s of slides) {
    if (s.cover) { out.push(s); continue; }
    const pics = s.blocks.filter((b) => b.t === 'img'), tables = s.blocks.filter((b) => b.t === 'table'), all = s.blocks.filter((b) => !['img', 'table', 'hr'].includes(b.t)).flatMap((b) => pieces(b, 700)), full = BODY[2];
    const more = [], open = (extra) => { const t = { title: s.title, notes: more.length ? [] : s.notes, text: [], ...extra }; more.push(t); return t; };
    if (!all.length && !pics.length && !tables.length) { open({ alone: true }); out.push(...more); continue; }
    const write = (text) => {
      const from = more.length;
      let now = open({ pic: pics.shift() });
      for (const [i, b] of text.entries()) {
        // A line that only heads a list goes with what it heads.
        const wide = now.pic ? 6.5 : SIDE, next = text[i + 1], with_next = (b.head || /:\s*$/.test(b.runs ? words(b.runs) : '')) && next ? tall(next, wide, k, 0.8) : 0;
        if (now.text.length && high([...now.text, b], wide, k, 0.8) + with_next > BODY[3]) now = open({ pic: pics.shift() });
        now.text.push(b);
      }
      // Few words stand in large letters, and every slide of a longer text in the same ones.
      const sizes = more.slice(from).map((t) => { t.wide = t.pic ? 6.5 : SIDE; let at = 1.25; while (at > 1 && high(t.text, t.wide, k, at) > BODY[3] * 0.66) at -= 0.05; while (at > 0.6 && high(t.text, t.wide, k, at) > BODY[3]) at -= 0.05; return at; });
      for (const t of more.slice(from)) t.scale = Math.round(Math.min(...sizes) * 20) / 20;
    };
    const show = (t, now = null, room = BODY[3], most = 20) => {
      const parts = shares(t.rows, 0.07), heads = t.rows.filter((r) => r.head), rows = t.rows.filter((r) => !r.head), sum = (list, at) => list.reduce((n, r) => n + rowTall(r, parts, full, k, at), 0);
      const size = [20, 18, 16, 14].find((at) => at <= most && sum(t.rows, at) <= room) ?? (now ? 0 : parts.length > 6 ? 12 : 14), top = sum(heads, size);
      if (!size) return false;
      let part = { rows: [...heads], parts, size }, left = room - top;
      if (now) Object.assign(now, { table: part, from: BODY[1] + BODY[3] - room }); else open({ table: part, from: BODY[1] });
      for (const r of rows) { const h = rowTall(r, parts, full, k, size); if (h > left + 0.01 && part.rows.length > heads.length) { part = { rows: [...heads], parts, size }; left = BODY[3] - top; open({ table: part, from: BODY[1] }); } part.rows.push(r); left -= h; }
      return true;
    };
    // A few lines and a small table share a slide. Otherwise each gets its own, in the order they
    // were written in.
    const need = high(all, SIDE, k, 1);
    if (tables.length === 1 && all.length && !pics.length && need < BODY[3] * 0.6) {
      const t = { text: all, wide: SIDE, scale: 1 };
      if (show(tables[0], t, BODY[3] - need - 0.2, 18)) { open(t); out.push(...more); continue; }
    }
    let text = [];
    for (const b of s.blocks) if (b.t === 'table') { if (text.length) write(text); text = []; show(b); } else if (!['img', 'hr'].includes(b.t)) text.push(...pieces(b, 700));
    if (text.length) write(text);
    for (const pic of pics) open({ pic });
    more.forEach((t, i) => { if (i) t.title = s.title && `${s.title} (${i + 1})`; });
    out.push(...more);
  }
  return out;
}

// How many slides it becomes, long tables and texts over several slides counted in.
export const slideCount = (blocks, { title, look }) => layOut(slidesOf(blocks, title), paint(look).wide).length;

export async function makeSlides(blocks, { title, by = '', look = 'tropical' }) {
  const c = paint(look), on = c.night ? 'F2EEFF' : 'FFFFFF', slides = layOut(slidesOf(blocks, title), c.wide), files = {}, parts = [];
  const text = (b, scale, link, rgb = '', face = '') => {
    const runs = b.t === 'code' ? [{ text: b.text, code: true }] : b.runs, rtl = leftward(words(runs)), size = Math.round(sizeOf(b) * scale * 2) * 50;
    const pPr = b.t === 'li' ? `<a:pPr${scale > 1 ? ` marL="${E(0.4 * (Math.min(b.level, 2) + 1) * scale)}"` : ''}${b.level ? ` lvl="${Math.min(b.level, 2)}"` : ''}${scale > 1 ? ` indent="${E(-0.36 * scale)}"` : ''}${rtl ? ' algn="r" rtl="1"' : ''}>${b.ordered ? `<a:buSzPct val="100000"/><a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod"${b.from > 1 ? ` startAt="${b.from}"` : ''}/>` : ''}</a:pPr>` : `<a:pPr marL="${E(b.level ? 0.4 : 0)}" indent="0"${rtl ? ' algn="r" rtl="1"' : ''}><a:buNone/></a:pPr>`;
    return `<a:p>${pPr}${runs.flatMap((r) => r.text.split('\n').flatMap((t, i) => [i ? '<a:br/>' : '', t && `<a:r><a:rPr${scale !== 1 || b.t === 'code' ? ` sz="${size}"` : ''}${r.b ? ' b="1"' : ''}${r.i || b.quote ? ' i="1"' : ''}>${rgb ? fill(rgb) : b.quote ? fill('accent3') : b.head ? fill('accent1') : ''}${r.code ? '<a:latin typeface="Consolas"/>' : face}${r.href ? `<a:hlinkClick r:id="${link('hyperlink', r.href)}"/>` : ''}</a:rPr><a:t>${esc(t)}</a:t></a:r>`])).join('')}</a:p>`;
  };
  const ph = (type, idx, name, body, more = '', spot = '') => `<p:sp>${named(name, `<p:ph type="${type}"${idx ? ` idx="${idx}"` : ''}${type === 'sldNum' || type === 'ftr' ? ' sz="quarter"' : ''}/>`)}<p:spPr>${spot}</p:spPr><p:txBody><a:bodyPr>${more}</a:bodyPr><a:lstStyle/>${body}</p:txBody></p:sp>`;
  const plain = (t, size = 0) => t.split('\n').map((l) => `<a:p>${leftward(l) ? '<a:pPr algn="r" rtl="1"/>' : ''}<a:r><a:rPr${size ? ` sz="${size * 100}"` : ''}/><a:t>${esc(l)}</a:t></a:r></a:p>`).join('');
  const strip = [block('Strip', 'tx2', 0, FOOT, W, H - FOOT), block('Edge', 'accent2', 0, FOOT - 0.05, W, 0.05)].join('').replaceAll('"tx2"', `"${c.night ? 'bg2' : 'tx2'}"`);
  const deep = c.night ? 'bg2' : 'tx2', show = '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
  ids = 1;
  const big = (size, more = {}) => level(1, { size, c: on, b: 1, font: '+mj-lt', ...more });
  const layouts = [
    sheet('sldLayout', { name: 'Cover', c: deep }, `${mural(look, 0, 0, W, 3.64)}${block('Edge', 'accent2', 0, 3.64, W, 0.09)}${holder('ctrTitle', 0, 'Title', [0.75, 3.95, 11.83, 1.85], 'lIns="0" rIns="0" anchor="b"', big(46))}${holder('subTitle', 1, 'What it is about', [0.75, 5.9, 11.83, 1.05], 'lIns="0" rIns="0" anchor="t"', level(1, { size: 20, c: look === 'modern' ? 'C4D2F6' : 'accent2' }))}`, show, ' type="title" showMasterSp="0" preserve="1"'),
    sheet('sldLayout', { name: 'Title and text' }, `${ph('title', 0, 'Title', plain('Title'))}${ph('body', 1, 'Text', plain('Text'))}${ph('ftr', 11, 'What it is about', plain(title))}${ph('sldNum', 12, 'Slide number', '<a:p><a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr/><a:t>1</a:t></a:fld></a:p>')}`, show, ' type="obj" preserve="1"').replace('type="body" idx="1"', 'idx="1"'),
    sheet('sldLayout', { name: 'One thought', c: deep }, `${mural(look, W - 2.9, 0, 2.9, H)}${block('Edge', 'accent2', W - 2.99, 0, 0.09, H)}${holder('title', 0, 'Title', [0.75, 1.2, 9, 5.1], 'lIns="0" rIns="0" anchor="ctr"', big(42))}`, show, ' type="titleOnly" showMasterSp="0" preserve="1"'),
    sheet('sldLayout', { name: 'Title only' }, `${ph('title', 0, 'Title', plain('Title'))}${ph('ftr', 11, 'What it is about', plain(title))}${ph('sldNum', 12, 'Slide number', '<a:p><a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr/><a:t>1</a:t></a:fld></a:p>')}`, show, ' type="titleOnly" preserve="1"'),
  ];
  const bullets = [1, 2, 3].map((n) => level(n, { left: 0.4 * n, hang: 0.36, size: STEP[n], c: 'tx1', bullet: ['\u25A0', '\u2022', '\u2022'][n - 1], before: 9 })).join('').replaceAll('<a:buFont typeface="Arial"/><a:buChar char="\u25A0"/>', '<a:buSzPct val="62000"/><a:buFont typeface="Arial"/><a:buChar char="\u25A0"/>');
  const master = sheet('sldMaster', { c: 'bg1' }, `${strip}${holder('title', 0, 'Title', TITLE, 'lIns="0" tIns="0" rIns="0" bIns="0" anchor="b"')}${holder('body', 1, 'Text', [BODY[0], BODY[1], SIDE, BODY[3]], 'lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"')}${holder('ftr', 11, 'What it is about', [0.75, FOOT + 0.06, 9, 0.42], 'lIns="0" rIns="0" anchor="ctr"', level(1, { size: 12, c: on }), plain(title))}${number(on)}`,
    `<p:clrMap ${c.night ? 'bg1="dk1" tx1="lt1" bg2="dk2" tx2="lt2"' : 'bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2"'} accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst>${layouts.map((_, i) => `<p:sldLayoutId id="${2147483649 + i}" r:id="rId${i + 1}"/>`).join('')}</p:sldLayoutIdLst><p:txStyles><p:titleStyle>${level(1, { size: 36, c: c.night ? 'tx1' : deep, b: 1, font: '+mj-lt' })}</p:titleStyle><p:bodyStyle>${bullets}</p:bodyStyle><p:otherStyle/></p:txStyles>`);

  const made = slides.map((s, i) => {
    const rels = [], link = (type, to) => { rels.push([`rId${rels.length + 1}`, type, to]); return `rId${rels.length}`; };
    const kind = s.cover ? 1 : s.alone ? 3 : s.text?.length ? 2 : 4;
    link('slideLayout', `../slideLayouts/slideLayout${kind}.xml`);
    ids = 1;
    const fits = (t, size, wide, most) => { let x = size; while (x > size * 0.5 && lines(t, x, wide, c.wide) > most) x -= 2; return x === size ? 0 : x; };
    let body;
    if (s.cover) body = ph('ctrTitle', 0, 'Title', plain(s.title, fits(s.title, 46, 11.6, 2))) + (s.under ? ph('subTitle', 1, 'What it is about', plain(s.under)) : '');
    else if (s.alone) body = ph('title', 0, 'Title', plain(s.title, fits(s.title, 42, 8.8, 6)));
    else {
      body = ph('title', 0, 'Title', plain(s.title, fits(s.title, 36, 11.6, 2)));
      if (s.text.length) body += ph('', 1, 'Text', s.text.map((b) => text(b.ordered ? { ...b, from: s.text.find((x) => x.id === b.id).n } : b, s.scale, link)).join(''), '<a:normAutofit/>', s.pic || s.table ? place(BODY[0], BODY[1], s.wide, s.table ? Math.max(0.5, s.from - BODY[1] - 0.05) : BODY[3]) : '').replace('type="" ', '');
      if (s.table) {
        const { rows, parts: share, size } = s.table, right = share.map((_, n) => numeric(rows, n)), edge = (tag, w, rgb) => (rgb ? `<a:${tag} w="${w}">${fill(rgb)}</a:${tag}>` : `<a:${tag} w="0"><a:noFill/></a:${tag}>`);
        const cell = (x, n, r) => { const sum = !r.head && isSum(r), runs = r.head || sum ? x.runs.map((t) => ({ ...t, b: true })) : x.runs; return `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${runs.length ? text({ t: 'p', runs }, size / STEP[1], link, r.head ? on : 'tx1', '<a:latin typeface="+mn-lt"/>').replace('<a:pPr marL="0" indent="0"', `<a:pPr marL="0" indent="0"${right[n] ? ' algn="r"' : ''}`).replace(' algn="r" algn="r"', ' algn="r"') : `<a:p><a:endParaRPr sz="${size * 100}"/></a:p>`}</a:txBody><a:tcPr marL="100000" marR="100000" marT="60000" marB="60000" anchor="${r.head ? 'ctr' : 't'}">${edge('lnL')}${edge('lnR')}${edge('lnT', 19050, sum && 'accent1')}${edge('lnB', 9525, r.head ? '' : c.line)}${r.head ? fill(c.night ? '3A3270' : deep) : '<a:noFill/>'}</a:tcPr></a:tc>`; };
        const tallest = rows.map((r) => rowTall(r, share, BODY[2], c.wide, size));
        body += `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${++ids}" name="Table"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${E(BODY[0])}" y="${E(s.from)}"/><a:ext cx="${E(BODY[2])}" cy="${E(tallest.reduce((a, b) => a + b, 0))}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/><a:tblGrid>${share.map((p) => `<a:gridCol w="${E(p * BODY[2])}"/>`).join('')}</a:tblGrid>${rows.map((r, y) => `<a:tr h="${E(tallest[y])}">${r.cells.map((x, n) => cell(x, n, r)).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
      }
      if (s.pic) {
        const { pic } = s.pic, file = `picture${i + 1}.${pic.kind}`, [x, y, w, h] = s.text.length ? [7.65, BODY[1], 4.93, BODY[3]] : BODY, k = Math.min(w / pic.w, h / pic.h), pw = pic.w * k, phigh = pic.h * k;
        files[`ppt/media/${file}`] = pic.data;
        body += `<p:pic><p:nvPicPr><p:cNvPr id="${++ids}" name="Picture" descr="${esc(s.pic.alt)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${link('image', `../media/${file}`)}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${place(x + (s.text.length ? w - pw : 0), y, pw, phigh)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
      }
      body += `${ph('ftr', 11, 'What it is about', plain(title))}${ph('sldNum', 12, 'Slide number', `<a:p><a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr/><a:t>${i + 1}</a:t></a:fld></a:p>`)}`;
    }
    const at = `ppt/slides/slide${i + 1}.xml`, xml = sheet('sld', {}, body, show);
    if (s.notes.length) {
      const note = `ppt/notesSlides/notesSlide${i + 1}.xml`;
      link('notesSlide', `../notesSlides/notesSlide${i + 1}.xml`);
      files[note] = sheet('notes', {}, `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${s.notes.map((n) => plain(n)).join('')}</p:txBody></p:sp>`, show);
      files[`ppt/notesSlides/_rels/notesSlide${i + 1}.xml.rels`] = links([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', `../slides/slide${i + 1}.xml`]]);
      parts.push([note, 'officedocument.presentationml.notesSlide']);
    }
    files[at] = xml;
    files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = links(rels);
    parts.push([at, 'officedocument.presentationml.slide']);
    return at;
  });
  const layoutName = (i) => `ppt/slideLayouts/slideLayout${i + 1}.xml`, n = made.length, kind = 'officedocument.presentationml.';
  ids = 1;
  const notes = `${HEAD}<p:notesMaster ${NS}><p:cSld>${ground('FFFFFF')}<p:spTree>${TREE}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr>${place(0.75, 0.9, 6, 3.375)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:ln w="9525">${fill('999999')}</a:ln></p:spPr></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr>${place(0.75, 4.6, 6, 4.5)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>${plain('Notes')}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:notesStyle><a:lvl1pPr><a:spcBef><a:spcPts val="600"/></a:spcBef><a:defRPr sz="1300"><a:solidFill><a:srgbClr val="222222"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr></p:notesStyle></p:notesMaster>`;
  return zip({
    '[Content_Types].xml': contents([['ppt/presentation.xml', `${kind}presentation.main`], ['ppt/slideMasters/slideMaster1.xml', `${kind}slideMaster`], ...layouts.map((_, i) => [layoutName(i), `${kind}slideLayout`]), ['ppt/theme/theme1.xml', 'officedocument.theme'], ['ppt/theme/theme2.xml', 'officedocument.theme'], ['ppt/notesMasters/notesMaster1.xml', `${kind}notesMaster`], ...parts, CORE]),
    '_rels/.rels': links([['rId1', 'officeDocument', 'ppt/presentation.xml'], toCore]), ...about(title, by),
    'ppt/presentation.xml': `${HEAD}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst><p:sldIdLst>${made.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 4}"/>`).join('')}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`,
    'ppt/_rels/presentation.xml.rels': links([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'notesMaster', 'notesMasters/notesMaster1.xml'], ['rId3', 'theme', 'theme/theme1.xml'], ...Array.from({ length: n }, (_, i) => [`rId${i + 4}`, 'slide', `slides/slide${i + 1}.xml`])]),
    'ppt/theme/theme1.xml': theme(c, 'AI Desk'), 'ppt/theme/theme2.xml': theme(PAINT.modern, 'Notes'),
    'ppt/slideMasters/slideMaster1.xml': master, 'ppt/slideMasters/_rels/slideMaster1.xml.rels': links([...layouts.map((_, i) => [`rId${i + 1}`, 'slideLayout', `../slideLayouts/slideLayout${i + 1}.xml`]), ['rId5', 'theme', '../theme/theme1.xml']]),
    ...Object.fromEntries(layouts.flatMap((l, i) => [[layoutName(i), l], [`ppt/slideLayouts/_rels/slideLayout${i + 1}.xml.rels`, links([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']])]])),
    'ppt/notesMasters/notesMaster1.xml': notes, 'ppt/notesMasters/_rels/notesMaster1.xml.rels': links([['rId1', 'theme', '../theme/theme2.xml']]), ...files,
  }, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
}
