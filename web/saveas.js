// "Save as ...": an answer, the notes of a meeting, a page or a table as a file for Word, Excel or
// PowerPoint. The files are made right here in the page (see make.js and deck.js). Nothing is sent
// anywhere, and neither the AI nor the three programs are needed for it.
import { el, icon, save } from './kit.js';
import { fromText, fromPage, fromRows, withPictures, tablesOf, words, makeWord, makeExcel } from './make.js';
import { slideCount, makeSlides } from './deck.js';
import { LOOKS, lookOf } from './world.js';

const many = (n, one, more) => (n === 1 ? `1 ${one}` : `${n} ${more}`);
const clean = (name) => name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '').slice(0, 80).trim() || 'AI Desk';

// Worth a button of its own: a longer answer, or one with a table or headings in it.
export const worthSaving = (text) => text.length > 280 || /^#{1,6}\s+\S/m.test(text) || /^\s*\|.+\|\s*$/m.test(text);

// A letter or report that stands between two lines, with something said before and after it, is
// what the file is about. Gives that part, or nothing.
export function between(text) {
  const parts = [[]];
  let fenced = false;
  for (const l of text.split('\n')) {
    if (/^\s*```/.test(l)) fenced = !fenced;
    if (!fenced && /^\s*([-*_])(?:\s*\1){2,}\s*$/.test(l)) parts.push([]); else parts.at(-1).push(l);
  }
  const [before, middle, after] = parts.map((p) => p.join('\n').trim());
  return parts.length === 3 && middle.length > 80 && before.length < 2500 && !/^#{1,6}\s|^\s*\|/m.test(before) && !/^#{1,2}\s/m.test(after) && (before || after) ? middle : '';
}

// The button, and what it opens. `read` gives { text } or { page } or { rows }, and `get` the
// pictures in it. `raw` saves the file as it is, under its `whole` name. The list stands by itself,
// for the place where it should open.
export function saveAs(app, { name, whole = name, kind = 'text', read, get = null, raw = null, calm = false }) {
  if (app.state.preview && window.saving?.off) return [null, null];
  const list = el('div', { class: 'saveas', hidden: true }), button = el('button', { type: 'button', class: calm ? 'take strong' : '', 'aria-expanded': 'false' }, icon('save'), 'Save as ...');
  let what = null, whole_answer = false;
  const shut = () => { list.hidden = true; list.replaceChildren(); button.setAttribute('aria-expanded', 'false'); };
  const open = async () => {
    button.setAttribute('aria-expanded', 'true');
    list.hidden = false;
    list.replaceChildren(el('p', { class: 'aside' }, 'One moment ...'));
    try {
      const from = await read();
      const inner = from.text && !raw ? between(from.text) : '';
      if (inner && !whole_answer) from.text = inner;
      const blocks = from.rows ? fromRows(from.rows) : from.page != null ? fromPage(from.page) : fromText(from.text);
      const head = blocks.find((b) => b.t === 'h'), title = head ? words(head.runs).replace(/\s+/g, ' ').trim() : name;
      what = { blocks, title, inner, file: clean(kind === 'text' && head && !raw ? title : name) };
    } catch (e) { list.replaceChildren(el('p', { class: 'wrong', role: 'alert' }, e.message)); return false; }
    const { blocks, title, inner } = what, look = LOOKS[lookOf(app.state.decor?.look)].id, tables = tablesOf(blocks).length, heads = blocks.filter((b) => b.t === 'h').length, deck = heads > 1 ? slideCount(blocks, { title, look }) : 0, empty = !blocks.some((b) => b.runs || b.rows || b.t === 'img');
    const told = el('p', { class: 'aside', role: 'status' });
    const choice = (end, sign, title, about, fn) => el('button', { type: 'button', data: { as: end }, on: { click: async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      try { if (await fn()) told.replaceChildren(icon('check'), `Saved as "${end === 'raw' ? whole : `${what.file}.${end}`}". Look in your Downloads folder.`); } catch { told.replaceChildren('That did not work. Try it again, or choose another kind of file.'); }
      b.disabled = false;
      told.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } } }, el('span', { class: 'sheetlet', data: { kind: sign }, 'aria-hidden': 'true' }, end === 'raw' ? whole.split('.').at(-1).slice(0, 4) : end), el('span', {}, el('b', {}, title), el('i', {}, about)));
    const made = (end, make) => async () => {
      const full = await withPictures(blocks, async (src) => { if (!get) throw new Error('no picture'); return get(src); });
      return save(app, `${what.file}.${end}`, await make(full, { title, by: app.state.settings.office ?? '', look }));
    };
    const word = !empty && choice('docx', 'word', 'Word', kind === 'page' ? 'The words, tables and pictures, not the exact look' : 'To go on writing, print or send', made('docx', makeWord));
    const excel = tables > 0 && choice('xlsx', 'sheet', 'Excel', tables > 1 ? `${tables} tables, each on a sheet of its own` : 'The table, with numbers you can add up', made('xlsx', makeExcel));
    const slides = deck > 1 && choice('pptx', 'slides', 'PowerPoint', `${many(deck, 'slide', 'slides')} in the colours of your office`, made('pptx', makeSlides));
    list.replaceChildren(el('div', { class: 'choices' }, ...(kind === 'table' ? [excel, word] : [word, excel, slides]).filter(Boolean), ...(raw ? [choice('raw', kind, 'As it is', whole, raw)] : [])),
      ...(empty ? [el('p', { class: 'aside' }, 'There are no words in it that could go into another kind of file.')] : []),
      ...(inner ? [el('label', { class: 'whole' }, el('input', { type: 'checkbox', checked: whole_answer, on: { change: (e) => { whole_answer = e.target.checked; open(); } } }), 'Take the text above and below the two lines too')] : []), told);
    list.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return true;
  };
  button.addEventListener('click', () => (list.hidden ? open() : shut()));
  // For your voice: "save this as Word". Says false when it does not fit.
  list.as = async (end) => {
    if (list.hidden && !await open()) return true;
    const b = list.querySelector(`[data-as="${end}"]`);
    b?.click();
    return Boolean(b);
  };
  return [button, list];
}

// The one that stands in front of you: of the open file, or of the newest answer.
export function savedByVoice(end) {
  const all = [...(document.querySelector('dialog[open]') ?? document).querySelectorAll('.saveas')];
  return all.at(-1)?.as(end) ?? null;
}
