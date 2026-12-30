// Reads the text of a Word file, so that an SOP somebody already has can go into the handbook. A
// .docx is a zip with XML inside. It is opened here in the page, and only its text is kept.

const TOO_BIG = 8e6;

export async function readText(file) {
  const name = file.name.toLowerCase();
  if (file.size > TOO_BIG) throw new Error('That file is very big. Copy the part the team needs, and paste it here.');
  if (/\.(txt|md|markdown)$/.test(name)) return tidy(await file.text());
  if (!name.endsWith('.docx')) throw new Error('Only Word files (.docx) and plain text files can be read here. For anything else, such as a PDF, copy the text and paste it.');
  let text = '';
  try { text = await word(new Uint8Array(await file.arrayBuffer())); } catch { throw new Error('That Word file could not be read. Open it, copy the text and paste it here.'); }
  if (!text) throw new Error('There is no text in that file. If it holds pictures of text, type the steps here.');
  return text;
}

const tidy = (text) => text.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();

// The files in the zip that are asked for, as text.
async function unzip(bytes, names) {
  const v = new DataView(bytes.buffer), out = {};
  let end = bytes.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  let at = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error('not a zip');
    const how = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), long = v.getUint16(at + 28, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + long)), local = v.getUint32(at + 42, true);
    if (names.includes(name)) {
      const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const body = new Blob([bytes.subarray(from, from + size)]);
      out[name] = await (how ? new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))) : body).text();
    }
    at += 46 + long + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return out;
}

async function word(bytes) {
  const files = await unzip(bytes, ['word/document.xml', 'word/numbering.xml', 'word/styles.xml']);
  const xml = (name) => new DOMParser().parseFromString(files[name] ?? '<none/>', 'application/xml');
  const kids = (node, name) => (node ? [...node.children].filter((k) => k.localName === name) : []);
  const kid = (node, ...path) => path.reduce((at, name) => kids(at, name)[0], node);
  const val = (node) => node?.getAttributeNS(node.namespaceURI, 'val') ?? node?.getAttribute('w:val');
  const id = (node, name) => node.getAttributeNS(node.namespaceURI, name);

  // Which lists have numbers and which have bullets.
  const lists = new Map(), plans = new Map(), numbering = xml('word/numbering.xml').documentElement;
  for (const a of kids(numbering, 'abstractNum')) plans.set(id(a, 'abstractNumId'), new Map(kids(a, 'lvl').map((l) => [id(l, 'ilvl'), { bullet: val(kid(l, 'numFmt')) === 'bullet', start: Number(val(kid(l, 'start')) ?? 1) }])));
  for (const n of kids(numbering, 'num')) lists.set(id(n, 'numId'), plans.get(val(kid(n, 'abstractNumId'))));
  const styles = new Map(kids(xml('word/styles.xml').documentElement, 'style').map((s) => [id(s, 'styleId'), kid(s, 'pPr', 'numPr')]));

  const counts = new Map();
  const mark = (p) => {
    const look = kid(p, 'pPr'), num = kid(look, 'numPr') ?? styles.get(val(kid(look, 'pStyle')));
    const list = val(kid(num, 'numId')), level = Number(val(kid(num, 'ilvl')) ?? 0), plan = lists.get(list)?.get(String(level));
    if (!plan) return '';
    const pad = '   '.repeat(level);
    if (plan.bullet) return `${pad}- `;
    const count = counts.get(list) ?? [];
    count.length = level + 1;
    count[level] = (count[level] ?? plan.start - 1) + 1;
    counts.set(list, count);
    return `${pad}${count[level]}. `;
  };
  const words = (node) => [...node.children].map((k) => (k.localName === 't' ? k.textContent : k.localName === 'tab' ? ' ' : k.localName === 'br' ? '\n' : ['del', 'pPr', 'rPr', 'Fallback'].includes(k.localName) ? '' : words(k))).join('');
  const line = (p) => { const text = words(p).trim(); return text && mark(p) + text; };
  const blocks = (node) => [...(node?.children ?? [])].flatMap((k) => {
    if (k.localName === 'p') return [line(k)];
    if (k.localName === 'tbl') return kids(k, 'tr').map((r) => kids(r, 'tc').map((c) => blocks(c).filter(Boolean).join(' ')).join(' | '));
    return k.localName === 'sdt' ? blocks(kid(k, 'sdtContent')) : [];
  });
  return tidy(blocks(kid(xml('word/document.xml').documentElement, 'body')).join('\n'));
}
