// Names: of the co-workers, the office and the pets, and what the team calls you. One window holds
// them all. In a chat, the pencil beside the name changes that one.
import { complain, el, icon } from './kit.js';

export const officeName = (s) => s?.settings.office || 'AI Desk';

const field = (value, label, more) => el('input', { type: 'text', value, maxLength: 40, 'aria-label': label, autocomplete: 'off', spellcheck: false, ...more });

// `id` is whose name to start with, and `name` what to fill in there.
export function namesDialog(app, { id, name } = {}) {
  const s = app.state, rows = [], wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
  const row = (key, pic, label, was, more, pet) => {
    const box = field(was, `Name of: ${label}`, more);
    rows.push({ key, was, box, pet });
    return el('label', {}, el('span', { class: 'pic' }, pic), el('i', {}, label), box);
  };
  const list = (title, all) => all.length > 0 && [el('h3', {}, title), el('div', { class: 'names' }, all)];
  const changed = () => rows.filter((r) => r.box.value.trim() !== r.was);
  app.dialog((shut) => el('form', { class: 'sheet', on: { submit: async (e) => {
    e.preventDefault();
    complain(wrong, '');
    const empty = rows.find((r) => r.key !== 'you' && r.key !== 'office' && !r.box.value.trim());
    if (empty) { complain(wrong, `${empty.was} needs a name.`, empty.box); return; }
    const names = changed().filter((r) => !r.pet).map((r) => ({ id: r.key, name: r.box.value.trim() })), pets = changed().filter((r) => r.pet), n = names.length + pets.length;
    // The office says what is wrong. Nothing has changed then.
    try { if (names.length) await app.call('names', { names }); } catch (err) { complain(wrong, err.message, n === 1 ? changed()[0].box : null); return; }
    if (pets.length) app.decor.callThem(new Map(pets.map((r) => [r.pet, r.box.value.trim()])));
    shut();
    if (n) app.note(n === 1 ? 'The new name is up.' : `${n} new names are up.`);
  } } },
    el('h2', {}, 'Names'),
    el('p', { class: 'lead' }, 'Chats, jobs and notebooks stay with the person. The team still knows the old names, so older notes keep making sense.'),
    list('The office and you', [
      row('office', icon('board'), 'The office', s.settings.office ?? '', { placeholder: 'AI Desk' }),
      row('you', icon('people'), 'You', s.settings.boss, { placeholder: 'What the team calls you' }),
    ]),
    list('Co-workers', s.team.map((p) => row(p.id, app.face(p, 88), p.role, p.name))),
    list('Pets', app.decor.pets_here().map(({ pet, kind, pic }) => row(`pet:${pet.id}`, pic, kind, pet.name, { maxLength: 20 }, pet.id))),
    el('div', { class: 'row end stick' }, wrong, el('button', { type: 'button', on: { click: shut } }, 'Cancel'), el('button', { type: 'submit', class: 'main' }, 'Save the names'))));
  const first = rows.find((r) => r.key === id);
  if (!first) return;
  if (name) first.box.value = name;
  first.box.focus();
  first.box.select();
  first.box.scrollIntoView({ block: 'center' });
}

// The name at the top of a chat, with a pencil that turns it into a field.
export function nameTag(app, p) {
  const box = el('div', { class: 'who' });
  const still = (back) => {
    const pen = el('button', { type: 'button', class: 'pen', title: 'Change the name', 'aria-label': `Change the name of ${p.name}`, on: { click: open } }, icon('edit'));
    box.replaceChildren(el('h2', {}, p.name, ' ', pen), el('p', {}, p.role));
    if (back) pen.focus();
  };
  const open = () => {
    const f = field(p.name, 'Name'), wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
    box.replaceChildren(el('form', { class: 'rename', on: {
      submit: async (e) => {
        e.preventDefault();
        const name = f.value.trim();
        if (!name) { complain(wrong, 'Type a name first.', f); return; }
        if (name === p.name) { still(true); return; }
        try { await app.call('names', { names: [{ id: p.id, name }] }); } catch (err) { complain(wrong, err.message, f); return; }
        app.note(`${p.name} is called ${name} now.`);
      },
      keydown: (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); still(true); } },
    } }, f, el('button', { type: 'submit' }, 'Save'), wrong));
    f.focus();
    f.select();
  };
  still();
  return box;
}
