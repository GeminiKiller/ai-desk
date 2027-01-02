// The files in the shared folder: what somebody made or you handed over, shown right here in the
// office, with every earlier version.
import { el, icon, prose, save } from './kit.js';
import { textOf, sheets, slides } from './word.js';
import { saveAs } from './saveas.js';
import { askCard, changeDialog, waiting } from './change.js';

const KINDS = {
  page: ['Web page', ['html', 'htm']],
  word: ['Word file', ['docx']],
  slides: ['PowerPoint file', ['pptx']],
  sheet: ['Excel file', ['xlsx']],
  pdf: ['PDF', ['pdf']],
  picture: ['Picture', ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp']],
  table: ['Table', ['csv', 'tsv']],
  text: ['Text', ['txt', 'md', 'markdown', 'json', 'xml', 'css', 'js', 'py', 'log', 'yml', 'yaml', 'ini', 'sql', 'sh']],
  sound: ['Sound', ['mp3', 'wav', 'm4a', 'ogg']],
  film: ['Film', ['mp4', 'webm', 'mov']],
};
export const nameOf = (path) => path.split('/').at(-1);
export const endingOf = (path) => (/\.([^./]+)$/.exec(path)?.[1] ?? '').toLowerCase();
export const kindOf = (path) => Object.keys(KINDS).find((k) => KINDS[k][1].includes(endingOf(path))) ?? 'other';
const kindName = (path) => KINDS[kindOf(path)]?.[0] ?? 'File';
// What still opens in a program of its own. Anything that could run by itself is left out, as in
// `safe_to_open` in office/papers.blood.
const opens = (path) => kindOf(path) !== 'other' && !['js', 'py', 'sh', 'css', 'log', 'yml', 'yaml', 'ini', 'sql', 'ogg', 'webm', 'markdown'].includes(endingOf(path));

export const size = (n) => (n < 1000 ? `${n}\u00a0bytes` : n < 999500 ? `${Math.round(n / 1000)}\u00a0KB` : `${(n / 1e6).toFixed(1)}\u00a0MB`);
export const when = (at) => {
  const d = new Date(at), day = (t) => new Date(t).toDateString(), time = d.toLocaleTimeString([], { timeStyle: 'short' });
  return day(at) === day(Date.now()) ? `today at ${time}` : day(at) === day(Date.now() - 864e5) ? `yesterday at ${time}` : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
};

// Who did it, in words: "Made by Faye".
function deed(app, v) {
  const who = v.who === 'you' ? 'you' : app.known(v.who)?.name ?? (v.who ? 'someone who left' : '');
  const did = { made: 'Made', changed: 'Changed', given: 'Handed over', back: 'Put back', gone: 'Taken away', found: 'Was here already' }[v.act] ?? 'Changed';
  return who && v.act !== 'found' ? `${did} by ${who}` : did;
}

export const address = (app, path, version = 'now') => `/show/${app.state.ticket}/${version}/${path.split('/').map(encodeURIComponent).join('/')}`;

// Where a picture is that a page or a text in the shared folder shows: next to it.
function beside(app, path, src, version) {
  if (/^(data|blob):/i.test(src)) return src;
  const at = new URL(src, `http://folder/${path.split('/').map(encodeURIComponent).join('/')}`);
  if (at.origin !== 'http://folder') throw new Error('Pictures from the internet are not fetched.');
  return address(app, decodeURIComponent(at.pathname.slice(1)), version);
}

// A small sheet of paper with the kind of file on it.
export const sheetIcon = (path) => el('span', { class: 'sheetlet', data: { kind: kindOf(path) }, 'aria-hidden': 'true' }, endingOf(path).slice(0, 4) || 'file');

// What they talk about comes first, and then what is most worth a look: a page before its pictures.
const worth = (path, said = '') => (said.includes(nameOf(path)) ? 0 : 20) + (Object.keys(KINDS).indexOf(kindOf(path)) + 1 || 15);

// The files that go with something in a chat, ready to open.
export function fileCards(app, docs, mine = false, said = '') {
  if (!docs?.length) return null;
  docs = mine ? docs : [...docs].sort((a, b) => worth(a.path, said) - worth(b.path, said));
  const shown = docs.slice(0, 6), rest = docs.length - shown.length;
  return el('div', { class: 'papers' }, shown.map((d) => (d.act === 'asks' ? askCard(app, d) : d.act === 'gone'
    ? el('p', { class: 'gone' }, `Took ${nameOf(d.path)} away. You can bring it back from the filing cabinet.`)
    : el('button', { type: 'button', class: 'sheetcard', title: d.path, on: { click: () => paperDialog(app, d.path, { set: docs.filter((x) => x.act !== 'gone' && x.act !== 'asks').map((x) => x.path) }) } },
      sheetIcon(d.path), el('span', {}, el('b', {}, nameOf(d.path)), el('i', {}, mine ? kindName(d.path) : `${kindName(d.path)}, ${d.act === 'changed' ? 'changed' : 'new'}`))))),
  rest > 0 && el('button', { type: 'button', class: 'link', on: { click: () => cabinetDialog(app) } }, `and ${rest} more`));
}

// File names that a co-worker wrote in a reply, made into something you can press.
export function linkFiles(app, node) {
  const known = new Map((app.state.papers ?? []).filter((p) => p.act !== 'gone').flatMap((p) => [[p.path.toLowerCase(), p.path], [nameOf(p.path).toLowerCase(), p.path]]));
  for (const c of node.querySelectorAll?.('code, strong, b') ?? []) {
    const path = !c.closest('pre') && known.get(c.textContent.trim().replace(/^\.?\//, '').toLowerCase());
    if (path) c.replaceWith(el('button', { type: 'button', class: 'filelink', on: { click: () => paperDialog(app, path) } }, c.textContent));
  }
  return node;
}

// One comma separated file as rows.
export function rowsOf(text, by = ',') {
  const rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++; } else quoted = false; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === by) { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  return rows.filter((r) => r.some((x) => x.trim()));
}

const MOST = 500;
function table(rows) {
  const number = (x) => /^[-+]?[$€£¥]?\s?[\d.,\s]+%?$/.test(x.trim()) && /\d/.test(x);
  const cells = (r, tag) => r.map((x) => el(tag, { class: number(x) ? 'num' : '' }, x));
  return [el('div', { class: 'grid' }, el('table', {}, el('thead', {}, el('tr', {}, cells(rows[0] ?? [], 'th'))), el('tbody', {}, rows.slice(1, MOST).map((r) => el('tr', {}, cells(r, 'td')))))),
    rows.length > MOST && el('p', { class: 'aside' }, `The first ${MOST} of ${rows.length} rows.`)];
}

// What a file looks like, as far as the page can show it. The bytes of a picture and a web page are
// never put in the page itself: a web page runs in a box of its own.
export async function face(app, path, version) {
  const kind = kindOf(path), url = address(app, path, version);
  const get = async () => { const r = await fetch(url); if (!r.ok) throw new Error(r.status === 413 ? 'This file is too big to show here.' : 'This file is not in the shared folder any more.'); return r; };
  const apart = (text) => el('p', { class: 'aside' }, text);
  if (kind === 'page') {
    const box = el('iframe', { title: nameOf(path), sandbox: 'allow-scripts allow-modals' });
    if (app.state.preview) box.srcdoc = await (await get()).text(); else { await get(); box.src = url; }
    return [box];
  }
  if (kind === 'picture') {
    const pic = el('img', { alt: nameOf(path) });
    await new Promise((yes, no) => { pic.onload = yes; pic.onerror = () => no(new Error('This picture cannot be shown.')); if (app.state.preview) get().then((r) => r.blob()).then((b) => { pic.src = URL.createObjectURL(b); }).catch(no); else pic.src = url; });
    return [pic];
  }
  if (kind === 'sound') return [el('audio', { controls: true, src: url })];
  if (kind === 'film') return [el('video', { controls: true, src: url })];
  if (kind === 'table') return table(rowsOf((await (await get()).text()).replace(/^\uFEFF/, ''), endingOf(path) === 'tsv' ? '\t' : ','));
  if (kind === 'sheet') return (await sheets(new Uint8Array(await (await get()).arrayBuffer()))).flatMap((s, i, all) => [all.length > 1 && el('h3', {}, s.name), ...table(s.rows)]);
  if (kind === 'slides') return (await slides(new Uint8Array(await (await get()).arrayBuffer()))).flatMap((s, i) => [el('h3', {}, `Slide ${i + 1}`), prose(s)]).concat(apart('Only the words. Open it in PowerPoint to see it as it is.'));
  if (kind === 'word') return [prose(await textOf(new File([await (await get()).blob()], path))), apart('Only the words. Open it in Word to see it as it is.')];
  if (kind === 'text') {
    const text = await (await get()).text(), part = text.slice(0, 200000);
    return [['md', 'markdown'].includes(endingOf(path)) ? prose(part) : el('pre', {}, part), text.length > part.length && apart('This is the beginning. The file goes on.')];
  }
  return [apart(app.state.preview ? 'This kind of file cannot be shown here.' : opens(path) ? `This opens in its own program. Press "Open on this computer".` : 'This kind of file cannot be shown here. You find it in the shared folder.')];
}

export const allPapers = () => fetch('/api/papers').then((r) => r.json()).catch(() => []);

// One file, with what you can do with it. `set` are the files you can go through from here.
export async function paperDialog(app, path, { set = [path], version = null } = {}) {
  const papers = await allPapers(), one = papers.find((p) => p.path === path);
  if (!one) { app.note(`${nameOf(path)} is not in the shared folder any more.`, true); return; }
  const last = one.all.at(-1), gone = last.act === 'gone';
  const now = version ? one.all.find((v) => v.id === version) ?? last : last, old = now !== last || gone;
  if (!old && one.fresh) app.quiet('looked', { paths: [path] });
  document.dispatchEvent(new CustomEvent('opened'));
  const url = address(app, path, old ? now.id : 'now'), kind = kindOf(path), i = set.indexOf(path);
  const maker = [...one.all].reverse().map((v) => app.person(v.who)).find((p) => p && (app.state.preview || (p.access !== 'talk' && p.access !== 'read')));
  const body = el('div', { class: 'paper', data: { kind } }, el('p', { class: 'aside' }, 'One moment.'));
  const go = (to) => paperDialog(app, to, { set });
  const back = async () => { try { await app.call('back', { path, version: now.id }); } catch { return; } app.note('Put back. What was there before is kept as well.'); paperDialog(app, path, { set }); };
  const print = () => {
    if (kind === 'page') { window.open(`${url}?print`, '_blank', 'noopener'); return; }
    const page = el('div', { id: 'print' }, kind === 'picture' ? '' : el('h1', {}, nameOf(path)), body.cloneNode(true));
    document.body.append(page);
    addEventListener('afterprint', () => page.remove(), { once: true });
    window.print();
  };
  // What can also become a file for Word, Excel or PowerPoint. The rest is saved as it is.
  const turns = kind === 'page' || kind === 'table' || ['md', 'markdown', 'txt'].includes(endingOf(path));
  const fetched = async (to) => { const r = await fetch(to); if (!r.ok) throw new Error(r.status === 413 ? 'This file is too big for that.' : 'This file is not in the shared folder any more.'); return r; };
  const [saver, kinds] = now.kept && turns ? saveAs(app, {
    name: nameOf(path).replace(/\.\w+$/, ''), whole: nameOf(path), kind,
    read: async () => { const text = (await (await fetched(url)).text()).replace(/^\uFEFF/, ''); return kind === 'page' ? { page: text } : kind === 'table' ? { rows: rowsOf(text, endingOf(path) === 'tsv' ? '\t' : ',') } : { text }; },
    get: async (src) => (await fetched(beside(app, path, src, old ? now.id : 'now'))).blob(),
    raw: async () => save(app, nameOf(path), await (await fetched(url)).blob()),
  }) : [null, null];
  const act = (sign, text, fn, kindOfButton = '') => el('button', { type: 'button', class: kindOfButton, on: { click: fn } }, icon(sign), text);
  const dated = (v) => `${deed(app, v)}, ${when(v.at)}`;
  const earlier = one.all.length > 1 && el('details', { class: 'versions', open: old },
    el('summary', {}, icon('clock'), `${one.all.length} versions`),
    el('ol', {}, [...one.all].reverse().map((v) => el('li', {}, el('button', { type: 'button', 'aria-current': String(v === now), disabled: !v.kept, on: { click: () => paperDialog(app, path, { set, version: v.id }) } },
      el('b', {}, v === last && !gone ? 'Now' : deed(app, v)), el('i', {}, v === last && !gone ? dated(v) : when(v.at)), !v.kept && v.act !== 'gone' && el('i', {}, 'Too big to keep a copy'))))));
  app.dialog((shut) => el('div', { class: 'sheet viewer' },
    el('div', { class: 'top' }, sheetIcon(path), el('div', {}, el('h2', {}, nameOf(path)), el('p', {}, gone && !version ? 'Not in the shared folder any more.' : dated(now))),
      set.length > 1 && i >= 0 && el('div', { class: 'turn' }, el('button', { type: 'button', 'aria-label': 'The one before', disabled: i === 0, on: { click: () => go(set[i - 1]) } }, icon('back')), el('span', {}, `${i + 1} of ${set.length}`), el('button', { type: 'button', 'aria-label': 'The next one', disabled: i === set.length - 1, on: { click: () => go(set[i + 1]) } }, icon('next')))),
    !old && waiting(app).filter((a) => a.path === path).map((a) => el('p', { class: 'careful' }, el('b', {}, `${app.known(a.who)?.name ?? 'Someone'} wants to ${a.act === 'gone' ? 'take this file away' : 'change this file'}. `), el('button', { type: 'button', class: 'link', on: { click: () => changeDialog(app, a.id) } }, a.act === 'gone' ? 'Decide' : 'See the change'))),
    old && el('p', { class: 'careful' }, el('b', {}, gone && !version ? 'This file was taken away. ' : 'This is an earlier version. '), now.kept ? 'Nothing changes until you put it back.' : 'Choose a version to look at it.'),
    body,
    earlier,
    el('div', { class: 'row end stick' }, kinds,
      !(app.state.preview && (kind === 'page' || window.saving)) && !['pdf', 'other', 'sound', 'film'].includes(kind) && now.kept && act('print', 'Print', print),
      saver ?? (now.kept && (!app.state.preview ? el('a', { class: 'button', href: url, download: nameOf(path) }, icon('save'), 'Save a copy')
        : !window.saving?.off && act('save', 'Save a copy', async () => save(app, nameOf(path), await (await fetch(url)).blob())))),
      !old && !app.state.preview && opens(path) && act('screen', 'Open on this computer', () => app.quiet('open', { paths: [path] })),
      old ? now.kept && act('back', 'Put this version back', back, 'main')
        : maker && act('edit', `Ask ${maker.name} to change it`, () => { shut(); app.chat.offer(maker.id, `Please change ${path}: `); }, 'main'))), { wide: true });
  if (!now.kept && old) { body.replaceChildren(el('p', { class: 'aside' }, 'There is no copy of this moment.')); return; }
  try { body.replaceChildren(...(await face(app, path, old ? now.id : 'now')).filter(Boolean)); } catch (e) { body.replaceChildren(el('p', { class: 'aside' }, e.message)); }
}

// What lies on someone's desk.
export function deskPapers(app, id) { return (app.state.papers ?? []).filter((p) => p.fresh && p.who === id).map((p) => p.path).sort((a, b) => worth(a) - worth(b)); }
export function deskDialog(app, id) {
  const set = deskPapers(app, id);
  if (set.length) paperDialog(app, set[0], { set }); else app.chat.show(id);
}

// Everything in the shared folder. `who` shows only what one person made.
export function cabinetDialog(app, { who = '' } = {}) {
  let papers = [], text = '', from = who;
  const list = el('ul', { class: 'cabinet' }), count = el('small', { role: 'status' }), people = el('div', { class: 'seats' });
  const paint = () => {
    const makers = app.state.team.filter((p) => papers.some((x) => x.all.some((v) => v.who === p.id)));
    people.hidden = makers.length < 2 && !from;
    people.replaceChildren(...makers.map((p) => el('button', { type: 'button', 'aria-pressed': String(!from || from === p.id), title: `Only what ${p.name} worked on`, on: { click: () => { from = from === p.id ? '' : p.id; paint(); } } }, app.face(p, 80), el('span', {}, p.name))));
    const found = papers.filter((p) => (!from || p.all.some((v) => v.who === from)) && p.path.toLowerCase().includes(text.toLowerCase())).sort((a, b) => b.all.at(-1).id - a.all.at(-1).id);
    const here = found.filter((p) => p.all.at(-1).act !== 'gone'), gone = found.filter((p) => p.all.at(-1).act === 'gone' && p.all.some((v) => v.kept));
    const row = (p) => {
      const v = p.all.at(-1), maker = app.person(v.who), deep = p.path.includes('/') && p.path.slice(0, p.path.lastIndexOf('/'));
      return el('li', {}, el('button', { type: 'button', on: { click: () => paperDialog(app, p.path, { version: v.act === 'gone' ? p.all.findLast((x) => x.kept)?.id : null }) } },
        sheetIcon(p.path), el('span', {}, el('b', {}, nameOf(p.path), waiting(app).some((a) => a.path === p.path) ? el('em', {}, 'change waits') : p.fresh && el('em', {}, 'new')), el('i', {}, [deep && `In ${deep}`, `${deed(app, v)}, ${when(v.at)}`, v.size > 0 && size(v.size), p.all.length > 1 && `${p.all.length} versions`].filter(Boolean).join(' · '))), maker ? app.face(maker, 64) : ''));
    };
    list.replaceChildren(...here.slice(0, 200).map(row), ...(gone.length ? [el('li', { class: 'gone' }, el('details', {}, el('summary', {}, `Taken away (${gone.length})`), el('ul', { class: 'cabinet' }, gone.slice(0, 100).map(row))))] : []));
    if (!found.length) list.replaceChildren(el('li', { class: 'none' }, papers.length ? 'Nothing by that name.' : 'The cabinet is empty. Ask someone for a page, a letter or a table, or put in a file of your own.'));
    count.textContent = here.length > 200 ? `The newest 200 of ${here.length}. Type part of a name to find the others.` : '';
  };
  const load = async () => { papers = await allPapers(); paint(); };
  const pick = el('input', { type: 'file', multiple: true, hidden: true, on: { change: async () => { for (const f of pick.files) await app.put(f); pick.value = ''; load(); } } });
  const heard = () => { if (list.isConnected) load(); else document.removeEventListener('papers', heard); };
  app.dialog((shut) => el('div', { class: 'sheet' }, el('h2', {}, 'Filing cabinet'),
    el('p', { class: 'lead' }, app.state.preview ? 'What the team makes is filed here, with every earlier version. What you put in stays until you reload this page.' : 'What the team makes and what you put in, with every earlier version. It is the shared folder on this computer.'),
    el('div', { class: 'find' }, el('input', { type: 'text', placeholder: 'Find a file by its name', 'aria-label': 'Find a file by its name', on: { input: (e) => { text = e.target.value.trim(); paint(); } } }), people),
    list, count, pick,
    el('div', { class: 'row end stick' }, !app.state.preview && el('button', { type: 'button', on: { click: () => app.go('folder') } }, icon('folder'), 'Open the folder'), el('button', { type: 'button', class: 'main', on: { click: () => pick.click() } }, icon('clip'), 'Put in a file'))), { wide: true, closed: () => app.drawer?.(false) });
  app.drawer?.(true);
  document.addEventListener('papers', heard);
  load();
  app.quiet('look');
}
