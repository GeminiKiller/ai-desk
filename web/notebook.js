// What a co-worker remembers about you, and what the whole team goes by. They write down what you
// tell them. What they learn from a correction waits here until you say yes.
import { el, icon } from './kit.js';

const MOST = 300, TEAM = 'all';
const day = (at) => new Date(at).toLocaleDateString([], { dateStyle: 'medium' });

export const notesOf = (app, id) => app.state.notebooks?.[id] ?? [];
const counted = (app, id) => notesOf(app, id).filter((n) => !n.waits);

// A box to change a line in. Enter keeps it, Escape leaves it as it was.
function lineBox(text, keep, leave) {
  const box = el('textarea', { rows: 2, maxLength: MOST, value: text, 'aria-label': 'The line', on: { keydown: (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); keep(box.value.trim()); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); leave(); }
  } } });
  queueMicrotask(() => { box.focus(); box.setSelectionRange(text.length, text.length); });
  return box;
}

// Your answer to a lesson: for them, for everyone, in other words, or no. `box` gives your own
// words, if you are changing them.
function answers(app, who, n, { box, change }) {
  const name = app.known(who)?.name ?? 'them';
  const say = (act) => (e) => {
    const text = box ? box.value.trim() : '';
    if (box && act !== 'drop' && !text) { box.focus(); return; }
    e.target.disabled = true;
    app.call('note', { who, act, id: n.id, text }).catch(() => { e.target.disabled = false; });
  };
  return el('div', { class: 'acts' },
    el('button', { type: 'button', class: 'go', on: { click: say('keep') } }, `Keep for ${name}`),
    app.state.team.length > 1 && el('button', { type: 'button', on: { click: say('share') } }, 'Keep for everyone'),
    !box && el('button', { type: 'button', on: { click: change } }, 'Change'),
    el('button', { type: 'button', on: { click: say('drop') } }, 'No'));
}

// The lesson under an answer, and what became of it.
export function lessonCard(app, l) {
  const root = el('div', { class: 'lesson' });
  let changing = false;
  const paint = () => {
    const mine = notesOf(app, l.who).find((n) => n.id === l.lesson), ours = notesOf(app, TEAM).find((n) => n.id === l.lesson);
    const open = mine?.waits, name = app.known(l.who)?.name ?? 'They';
    root.classList.toggle('open', !!open);
    if (!open) changing = false;
    const box = changing && lineBox(mine.text, (text) => { if (text) app.call('note', { who: l.who, act: 'keep', id: mine.id, text }).catch(() => {}); }, () => { changing = false; paint(); });
    root.replaceChildren(icon(open ? 'note' : mine || ours ? 'check' : 'close'), el('div', {},
      el('b', {}, open ? 'Keep this for next time?' : ours ? 'Everyone goes by this now' : mine ? `${name} goes by this now` : 'Not kept'),
      box || el('p', {}, (mine ?? ours)?.text ?? l.learned),
      open ? answers(app, l.who, mine, { box, change: () => { changing = true; paint(); } })
        : (mine || ours) && el('button', { type: 'button', class: 'link', on: { click: () => notebookDialog(app, ours ? TEAM : l.who) } }, ours ? 'Open the team’s notebook' : 'Open the notebook')));
  };
  const heard = () => {
    if (!root.isConnected) document.removeEventListener('notebook', heard);
    // What you are typing stays, as long as the question does.
    else if (!changing || !notesOf(app, l.who).some((n) => n.id === l.lesson && n.waits)) paint();
  };
  document.addEventListener('notebook', heard);
  paint();
  return root;
}

export function notebookDialog(app, id) {
  const team = id === TEAM, p = team ? null : app.person(id), list = el('ol', { class: 'lines' }), asks = el('div', { class: 'asks-you' }), others = el('div', { class: 'ours' });
  let changing = 0;
  const act = (what, more) => app.call('note', { who: id, act: what, ...more });
  const row = (n) => {
    if (n.id === changing) {
      const keep = async (text) => {
        changing = 0;
        if (text && text !== n.text) await act('change', { id: n.id, text }).catch(() => {});
        paint();
      };
      const box = lineBox(n.text, keep, () => { changing = 0; paint(); });
      return el('li', { class: 'open' }, box, el('div', { class: 'acts' }, el('button', { type: 'button', class: 'go', on: { click: () => keep(box.value.trim()) } }, 'Save'), el('button', { type: 'button', on: { click: () => { changing = 0; paint(); } } }, 'Cancel')));
    }
    return el('li', { class: n.lesson ? 'learnt' : '' }, el('p', {}, n.text), el('small', {}, n.by === 'you' ? `You wrote this, ${day(n.at)}` : n.lesson ? `Learned from a correction, ${day(n.at)}` : `From your chat, ${day(n.at)}`),
      el('div', { class: 'acts' },
        el('button', { type: 'button', on: { click: () => { changing = n.id; paint(); } } }, 'Change'),
        el('button', { type: 'button', on: { click: () => act('drop', { id: n.id }).catch(() => {}) } }, 'Cross out'),
        !team && app.state.team.length > 1 && el('button', { type: 'button', on: { click: () => act('share', { id: n.id }).then(() => app.note('It is in the team’s notebook now, which everyone reads.')).catch(() => {}) } }, 'For everyone')));
  };
  const ask = (n) => {
    let box = null;
    const card = el('div', { class: 'lesson open' });
    const draw = () => card.replaceChildren(icon('note'), el('div', {}, el('b', {}, 'Keep this for next time?'), box || el('p', {}, n.text),
      answers(app, id, n, { box, change: () => { box = lineBox(n.text, (text) => { if (text) act('keep', { id: n.id, text }).catch(() => {}); }, () => { box = null; draw(); }); draw(); } })));
    draw();
    return card;
  };
  const paint = () => {
    const notes = counted(app, id), waits = notesOf(app, id).filter((n) => n.waits), ours = team ? [] : counted(app, TEAM);
    asks.replaceChildren(...waits.map(ask));
    asks.hidden = !waits.length;
    list.replaceChildren(...(notes.length ? notes.map(row) : [el('li', { class: 'none' }, team
      ? 'Empty so far. When you correct someone and they learn from it, you can keep that for everyone. Or write a line yourself.'
      : `Empty so far. Tell ${p.name} how you like things done, and it gets written down here. Or write a line yourself.`)]));
    others.hidden = team;
    if (!team) others.replaceChildren(el('div', { class: 'title' }, el('h3', {}, 'What the whole team goes by'), el('button', { type: 'button', class: 'plain', on: { click: () => notebookDialog(app, TEAM) } }, ours.length ? 'Change' : 'Write something')),
      ours.length ? el('ul', {}, ours.map((n) => el('li', {}, n.text))) : el('small', {}, 'Nothing yet.'));
  };
  const more = el('input', { type: 'text', maxLength: MOST, placeholder: team ? 'Prices always include tax.' : 'I like short answers, without jargon.', 'aria-label': `Something ${team ? 'the team' : p.name} should remember` });
  const heard = (e) => { if (!list.isConnected) document.removeEventListener('notebook', heard); else if ((e.detail === id || e.detail === TEAM) && !changing) paint(); };
  document.addEventListener('notebook', heard);
  app.dialog(() => el('div', { class: 'sheet notebook' },
    el('div', { class: 'top' }, team ? el('span', { class: 'seal' }, icon('people')) : app.face(p, 128), el('div', {}, el('h2', {}, team ? 'The team’s notebook' : `${p.name}’s notebook`),
      el('p', {}, team ? 'Everyone goes by this, and so does whoever joins later.' : `What ${p.name} remembers about you. It stays when you start a new chat.`))),
    asks, list,
    el('form', { class: 'addline', on: { submit: async (e) => {
      e.preventDefault();
      if (!more.value.trim()) { more.focus(); return; }
      try { await act('add', { text: more.value.trim() }); } catch { return; }
      more.value = '';
    } } }, more, el('button', { type: 'submit' }, icon('plus'), 'Write it down')),
    others,
    el('small', {}, `Every line goes along with every answer. ${team ? 'How a job is done, step by step, belongs in the handbook.' : 'How the company works belongs in the handbook.'} Do not write passwords or card numbers here.`)));
  paint();
}
