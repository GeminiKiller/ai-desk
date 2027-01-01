// What a co-worker remembers about you. They write it down themselves when you tell them, and here
// you can read it, correct it and cross it out.
import { el, icon } from './kit.js';

const MOST = 300;
const day = (at) => new Date(at).toLocaleDateString([], { dateStyle: 'medium' });

export const notesOf = (app, id) => app.state.notebooks?.[id] ?? [];

export function notebookDialog(app, id) {
  const p = app.person(id), list = el('ol', { class: 'lines' });
  let changing = 0;
  const act = (what, more) => app.call('note', { who: id, act: what, ...more });
  const row = (n) => {
    if (n.id === changing) {
      const box = el('textarea', { rows: 2, maxLength: MOST, value: n.text, 'aria-label': 'The line', on: { keydown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); keep(); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); changing = 0; paint(); } } } });
      const keep = async () => {
        const text = box.value.trim();
        changing = 0;
        if (text && text !== n.text) await act('change', { id: n.id, text }).catch(() => {});
        paint();
      };
      queueMicrotask(() => box.focus());
      return el('li', { class: 'open' }, box, el('div', { class: 'acts' }, el('button', { type: 'button', class: 'go', on: { click: keep } }, 'Save'), el('button', { type: 'button', on: { click: () => { changing = 0; paint(); } } }, 'Cancel')));
    }
    return el('li', {}, el('p', {}, n.text), el('small', {}, n.by === 'you' ? `You wrote this, ${day(n.at)}` : `From your chat, ${day(n.at)}`),
      el('div', { class: 'acts' },
        el('button', { type: 'button', on: { click: () => { changing = n.id; paint(); } } }, 'Change'),
        el('button', { type: 'button', on: { click: () => act('drop', { id: n.id }).catch(() => {}) } }, 'Cross out'),
        app.state.team.length > 1 && el('button', { type: 'button', on: { click: () => act('share', { id: n.id }).then(() => app.note('It is in everyone’s notebook now.')).catch(() => {}) } }, 'Tell everyone')));
  };
  const paint = () => {
    const notes = notesOf(app, id);
    list.replaceChildren(...notes.map(row));
    if (!notes.length) list.replaceChildren(el('li', { class: 'none' }, `Empty so far. Tell ${p.name} how you like things done, and it gets written down here. Or write a line yourself.`));
  };
  const more = el('input', { type: 'text', maxLength: MOST, placeholder: 'I like short answers, without jargon.', 'aria-label': `Something ${p.name} should remember` });
  const heard = (e) => { if (!list.isConnected) document.removeEventListener('notebook', heard); else if (e.detail === id && !changing) paint(); };
  document.addEventListener('notebook', heard);
  app.dialog((shut) => el('div', { class: 'sheet notebook' },
    el('div', { class: 'top' }, app.face(p, 128), el('div', {}, el('h2', {}, `${p.name}’s notebook`), el('p', {}, `What ${p.name} remembers about you. It stays when you start a new chat.`))),
    list,
    el('form', { class: 'addline', on: { submit: async (e) => {
      e.preventDefault();
      if (!more.value.trim()) { more.focus(); return; }
      try { await act('add', { text: more.value.trim() }); } catch { return; }
      more.value = '';
    } } }, more, el('button', { type: 'submit' }, icon('plus'), 'Write it down')),
    el('small', {}, 'Every line goes along with every answer. What the whole team must know fits better in the handbook. Do not write passwords or card numbers here.')));
  paint();
}
