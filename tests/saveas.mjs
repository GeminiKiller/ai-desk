// "Save as ...": how numbers in a table are read, which sums go on counting, which part of an answer
// goes into the file, and whether the files hold together. Run: node tests/saveas.mjs
import { inflateRawSync, crc32 } from 'node:zlib';
import { numberIn, counts, fromRows, makeExcel, makeWord, words } from '../web/make.js';
import { slidesOf, slideCount, makeSlides } from '../web/deck.js';
import { between, worthSaving } from '../web/saveas.js';

let bad = 0, n = 0;
const same = (what, got, want) => { n++; const [a, b] = [got, want].map((x) => JSON.stringify(x)); if (a !== b) { bad++; console.log(`${what}\n  gives ${a}\n  not   ${b}`); } };

// A file made here is taken apart again. Every part has to have its right length and checksum.
async function open(blob) {
  const b = Buffer.from(await blob.arrayBuffer()), files = {};
  for (let at = b.indexOf('PK\x01\x02', 0, 'latin1'); at >= 0 && b.readUInt32LE(at) === 0x02014b50; at += 46 + b.readUInt16LE(at + 28) + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32)) {
    const name = b.toString('utf8', at + 46, at + 46 + b.readUInt16LE(at + 28)), from = b.readUInt32LE(at + 42), start = from + 30 + b.readUInt16LE(from + 26) + b.readUInt16LE(from + 28), part = b.subarray(start, start + b.readUInt32LE(at + 20));
    const data = b.readUInt16LE(at + 10) ? inflateRawSync(part) : part;
    same(`${name} is whole`, [data.length, crc32 ? crc32(data) : 0], [b.readUInt32LE(at + 24), crc32 ? b.readUInt32LE(at + 16) : 0]);
    files[name] = data.toString('utf8');
  }
  // Every part that something points to is there, and every part has its kind.
  for (const [name, text] of Object.entries(files)) if (name.endsWith('.rels')) for (const [, to] of text.matchAll(/Target="([^"]+)"(?! TargetMode)/g)) {
    const path = new URL(to, `http://x/${name.replace(/_rels\/([^/]*)\.rels$/, '$1')}`).pathname.slice(1);
    same(`${name} points to ${path}`, path in files, true);
  }
  for (const [name, text] of Object.entries(files)) if (/\.(xml|rels)$/.test(name)) same(`${name} is clean`, /undefined|NaN|\[object|&(?!amp;|lt;|gt;|quot;|apos;|#)/.test(text), false);
  return files;
}

for (const [text, comma, value, look] of [
  ['4.50', false, 4.5, '0.00'], ['1,203.80', false, 1203.8, '#,##0.00'], ['RM 1,240', false, 1240, '"RM "#,##0'], ['-12', false, -12, ''], ['(12)', false, -12, ''], ['52.5%', false, 0.525, '0.0%'],
  ['5,80 €', true, 5.8, '#,##0.00" €"'], ['1.024,50', true, 1024.5, '#,##0.00'], ['$ 3', false, 3, '"$ "#,##0'],
]) { const got = numberIn(text, comma); same(text, [got?.value, got?.look], [value, look]); }
for (const text of ['007', '012-345678', '+60 12-345 6789', '2026-12-01', '1,2,3', '5,80', 'A1', '12 to 15', '3.4.5', '1234567890123456789', '', '10:30', '1/2']) same(`"${text}" stays text`, numberIn(text, false), null);

for (const text of ['=C2*D2', '=SUM(E2:E4)', '=ROUND(A1/3,2)', '=IF(A1>3,"yes","no")', '=sum(A1:A3)']) same(`${text} counts`, counts(text), true);
for (const text of ['=HYPERLINK("http://x.y","click")', "=cmd|' /C calc'!A0", '=WEBSERVICE("http://x")', '=INDIRECT("A1")', '=Sheet2!A1', '=name', '=[book.xlsx]a!A1', '=']) same(`${text} stays text`, counts(text), false);

const excel = async (rows) => { const files = await open(await makeExcel(fromRows(rows), { title: 'T' })); return [...files['xl/worksheets/sheet1.xml'].matchAll(/<c r="(\w+)"[^>]*?(?:\/>|>(.*?)<\/c>)/g)].reduce((o, [, at, x = '']) => ({ ...o, [at]: x.replace(/<\/?(is|t|v)>/g, '') }), {}); };
let x = await excel([['Item', 'Price', 'Sum', 'Code'], ['Tart & "cake"', '4.50', '9.00', '007'], ['Bread', '6.20', '12.40', '=HYPERLINK("x")'], ['Total', '', '21.40', '']]);
same('words', x.A2, 'Tart &amp; &quot;cake&quot;'); same('a number', x.B2, '4.5'); same('a code', x.D2, '007'); same('nothing to start', x.D3, '=HYPERLINK(&quot;x&quot;)'); same('a total counts by itself', x.C4, '<f>SUM(C2:C3)</f>21.4');
x = await excel([['Item', 'Sum'], ['a', '3'], ['b', '4'], ['Total', '8']]); same('a total that is not right is left alone', x.B4, '8');
x = await excel([['Artikel', 'Preis', 'Menge'], ['a', '5,80 €', '1.200'], ['b', '1.024,50 €', '3.000']]); same('comma for the whole table', [x.B2, x.B3, x.C2], ['5.8', '1024.5', '1200']);
x = await excel([['Item', 'Price'], ['a', '€ 1.200'], ['b', '€ 950']]); same('euros', [x.B2, x.B3], ['1200', '950']);
x = await excel([['Item', 'Price'], ['a', '4,50'], ['b', '4.50']]); same('never a wrong number', [x.B2, x.B3], ['4,50', '4.5']);

const long = Date.now(); await makeExcel(fromRows([['Nr', 'Sum'], ...Array.from({ length: 20000 }, (_, i) => [`${i}`, `${i}.50`])]), { title: 'T' }); same('20,000 rows in less than ten seconds', Date.now() - long < 10000, true);

// Slides, from the same blocks that a text gives.
const h = (level, text) => ({ t: 'h', level, runs: [{ text }] }), p = (text) => ({ t: 'p', runs: [{ text }] }), li = (text) => ({ t: 'li', level: 0, runs: [{ text }] });
const talk = [h(1, 'Lift with your knees'), p('For the warehouse'), p('Notes: Welcome everyone.'), h(2, 'Slide 2: Your back is not a crane'), li('Bend your knees'), li('Hold it close'), p('Notes: Show it.'), h(2, 'Light boxes hurt most'), h(2, 'Know the weight'), fromRows([['Box', 'Weight'], ...Array.from({ length: 30 }, (_, i) => [`Box ${i}`, `${i} kg`])])[0]];
const s = slidesOf(talk, 'x');
same('titles', s.map((a) => a.title), ['Lift with your knees', 'Your back is not a crane', 'Light boxes hurt most', 'Know the weight']); same('notes', s.map((a) => a.notes.join()), ['Welcome everyone.', 'Show it.', '', '']); same('the cover', [s[0].cover, s[0].under], [true, 'For the warehouse']);
const most = slideCount(talk, { title: 'x', look: 'tropical' }); same('a long table goes on', most > 5 && most < 9, true);
for (const look of ['tropical', 'modern', 'loft', 'paper', 'neon', 'unknown']) {
  const files = await open(await makeSlides(talk, { title: 'x', by: 'A & B', look }));
  same(`${look}: slides`, Object.keys(files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f)).length, slideCount(talk, { title: 'x', look }));
  same(`${look}: every box`, Array.from({ length: 30 }, (_, i) => `>Box ${i}<`).every((w) => Object.entries(files).some(([f, t]) => f.startsWith('ppt/slides/') && t.includes(w))), true);
  const word = await open(await makeWord(talk, { title: 'x', look })); same(`${look}: Word has it all`, ['Lift with your knees', 'Bend your knees', 'Box 29'].every((w) => word['word/document.xml'].includes(w)), true);
}

const letter = `Dear Mr Tan,\n\n${'The door does not close. '.repeat(6)}\n\nKim`;
same('a letter', between(`Here it is.\n\n---\n\n${letter}\n\n---\n\nCheck the date.`), letter);
for (const [what, text] of [['a report with lines in it', `# Report\n\n---\n\n${letter}\n\n---\n\nEnd`], ['one line', `a\n\n---\n\n${letter}`], ['slides', `a\n---\n${letter}\n---\nb\n---\nc`], ['a line in code', `a\n\`\`\`\n---\n${letter}\n---\n\`\`\``]]) same(what, between(text), '');
same('worth a button', ['Yes.', 'a'.repeat(300), '# A\nb', '| a | b |\n|---|---|'].map(worthSaving), [false, true, true, true]);

console.log(bad ? `${bad} of ${n} are wrong.` : `Saving as Word, Excel and PowerPoint: ${n} checks, all right.`);
process.exit(bad ? 1 : 0);
