// "Ask me first": a change to a file that is already there waits until you have seen it. This shows
// what would change, with a yes and a no, in the chat and in a window of its own.
import { el, icon } from './kit.js';
import { textOf, sheets, slides } from './word.js';
import { address, face, kindOf, endingOf, nameOf, sheetIcon, paperDialog, when } from './files.js';

export const waiting = (app, who = '') => (app.state.asks ?? []).filter((a) => a.state === 'open' && (!who || a.who === who));
const askOf = (app, id) => (app.state.asks ?? []).find((a) => a.id === id);
const nameIn = (app, a) => app.known(a.who)?.name ?? 'Someone who left';

// How to get from `a` to `b`, as a list of [sign, item]: `=` stays, `-` goes, `+` comes. This is the
// way with the fewest steps (Myers, "An O(ND) Difference Algorithm", 1986). Two lists that hardly have
// anything in common are not compared for long.
export function steps(a, b, most = 1200) {
  let from = 0, end = 0;
  while (from < a.length && from < b.length && a[from] === b[from]) from++;
  while (end < a.length - from && end < b.length - from && a.at(-1 - end) === b.at(-1 - end)) end++;
  const x = a.slice(from, a.length - end), y = b.slice(from, b.length - end), n = x.length, m = y.length;
  const same = (list) => list.map((v) => ['=', v]), out = [];
  const far = [], best = new Map([[1, 0]]);
  let done = !n || !m;
  for (let d = 0; !done && d <= Math.min(n + m, most); d++) {
    far.push(new Map(best));
    for (let k = -d; k <= d; k += 2) {
      let i = k === -d || (k !== d && (best.get(k - 1) ?? -1) < (best.get(k + 1) ?? -1)) ? best.get(k + 1) ?? 0 : (best.get(k - 1) ?? 0) + 1;
      while (i < n && i - k < m && x[i] === y[i - k]) i++;
      best.set(k, i);
      if (i < n || i - k < m) continue;
      let p = n, q = m;
      for (let e = d; e > 0; e--) {
        const was = far[e], j = p - q, up = j === -e || (j !== e && (was.get(j - 1) ?? -1) < (was.get(j + 1) ?? -1)), l = up ? j + 1 : j - 1, s = was.get(l) ?? 0;
        while (p > s && q > s - l && p > 0 && q > 0 && x[p - 1] === y[q - 1]) { out.push(['=', x[--p]]); q--; }
        if (up) out.push(['+', y[--q]]); else out.push(['-', x[--p]]);
      }
      while (p > 0 && q > 0) { out.push(['=', x[--p]]); q--; }
      done = true;
      break;
    }
  }
  const middle = out.length ? out.reverse() : [...x.map((v) => ['-', v]), ...y.map((v) => ['+', v])];
  return [...same(a.slice(0, from)), ...middle, ...same(a.slice(a.length - end))];
}

// The same, as blocks: lines that stay, or lines that go with the ones that come in their place.
export function blocks(before, after) {
  const out = [];
  for (const [sign, line] of steps(before.split('\n'), after.split('\n'))) {
    let b = out.at(-1);
    if (!b || !!b.same !== (sign === '=')) out.push(b = sign === '=' ? { same: [] } : { was: [], now: [] });
    (sign === '=' ? b.same : sign === '-' ? b.was : b.now).push(line);
  }
  // Empty lines that come or go are not worth a look.
  return out.filter((b) => b.same || [...b.was, ...b.now].some((l) => l.trim()));
}

const words = (line) => line.match(/\s+|[\p{L}\p{N}]+(?:[.,'][\p{L}\p{N}]+)*|[^\s]/gu) ?? [];
// Two versions of one line, with what is different marked in each.
function marked(was, now) {
  const a = words(was), b = words(now), all = steps(a, b, 400), stay = all.filter(([s, w]) => s === '=' && w.trim()).length;
  if (stay * 3 < Math.max(a.length, b.length) / 2) return [[was], [now]];
  // Words next to each other get one mark together, with the space between them.
  const side = (sign) => {
    const own = all.filter(([s]) => s === '=' || s === sign), on = own.map(([s, w]) => s !== '=' && !!w.trim()), out = [];
    own.forEach(([, w], i) => { const now = on[i] || (!w.trim() && on[i - 1] && on[i + 1]); if (out.at(-1)?.[0] === now) out.at(-1)[1] += w; else out.push([now, w]); });
    return out.map(([now, w]) => (now ? el('mark', {}, w) : w));
  };
  return [side('-'), side('+')];
}

const LONG = 1500;
const cut = (line) => (line.length > LONG ? `${line.slice(0, LONG)} ...` : line);
// A row: what was there, or what comes.
const row = (kind, title, lines) => el('div', { class: `turned ${kind}` }, el('b', {}, title), el('div', {}, lines.map((l) => el('p', {}, l))));

function block(b) {
  const was = b.was.filter((l) => l.trim()).map(cut), now = b.now.filter((l) => l.trim()).map(cut);
  if (!was.length) return [row('now', 'New', now.map((l) => [l]))];
  if (!now.length) return [row('was', 'Goes away', was.map((l) => [l]))];
  if (was.length !== now.length) return [row('was', 'Was', was.map((l) => [l])), row('now', 'Becomes', now.map((l) => [l]))];
  return was.flatMap((l, i) => { const [x, y] = marked(l, now[i]); return [row('was', 'Was', [x]), row('now', 'Becomes', [y])]; });
}

// The words of a web page, a line for each part of it.
function pageWords(text) {
  const page = new DOMParser().parseFromString(text, 'text/html'), out = [''];
  for (const x of page.querySelectorAll('script, style, template, noscript')) x.remove();
  const walk = (node) => {
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { const t = c.textContent.replace(/\s+/g, ' '); if (t.trim() || out.at(-1)) out[out.length - 1] += t; continue; }
      if (c.nodeType !== 1) continue;
      const own = !/^(a|abbr|b|cite|code|em|i|mark|q|s|small|span|strong|sub|sup|time|u)$/i.test(c.tagName);
      if (own && out.at(-1).trim()) out.push('');
      walk(c);
      if (own && out.at(-1).trim()) out.push('');
    }
  };
  if (page.title) { out[0] = page.title; out.push(''); }
  walk(page.body);
  return out.map((l) => l.trim()).filter(Boolean).join('\n');
}

// The words in one version of a file, or null for a file that has none to compare.
async function wordsOf(app, path, version) {
  const kind = kindOf(path);
  if (!['page', 'table', 'text', 'word', 'sheet', 'slides'].includes(kind)) return null;
  const r = await fetch(address(app, path, version));
  if (!r.ok) throw new Error(r.status === 413 ? 'This file is too big to compare here.' : 'One of the two versions is not there any more, so they cannot be compared.');
  if (kind === 'page') return pageWords(await r.text());
  if (kind === 'table' || kind === 'text') return (await r.text()).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const blob = await r.blob();
  if (kind === 'word') return textOf(new File([blob], path));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (kind === 'slides') return (await slides(bytes)).map((s, i) => `Slide ${i + 1}\n${s}`).join('\n');
  return (await sheets(bytes)).map((s, i, all) => `${all.length > 1 ? `${s.name}\n` : ''}${s.rows.map((r) => r.join('   ')).join('\n')}`).join('\n');
}

const known = new Map();
// What changes, as blocks. It is the difference with the file that they started from, or with the file
// of now if that has changed since.
function difference(app, a) {
  const from = a.late ? 'now' : a.base, key = `${a.id} ${from}`;
  if (a.late || !known.has(key)) {
    known.set(key, Promise.all([wordsOf(app, a.path, from), wordsOf(app, a.path, `ask-${a.id}`)]).then(([was, now]) => (was === null ? null : blocks(was, now))));
    known.get(key).catch(() => known.delete(key));
  }
  return known.get(key);
}

const same = { page: 'The words stay the same. What changes is the look or how the page works.', word: 'The words stay the same. What changes is the look.', sheet: 'What is in the cells stays the same. What changes is the look, or how something is worked out.', slides: 'The words stay the same. What changes is the look.' };
const nothing = (path) => same[kindOf(path)] ?? 'Only empty lines change.';

// What you say to it. The office says itself what is wrong, and shows that on the card.
async function decide(app, a, yes) {
  try { await app.call('decide', { id: a.id, yes, sure: !!a.late || a.state === 'no' }); } catch { return false; }
  app.note(!yes ? `${nameOf(a.path)} stays as it is. ${nameIn(app, a)} hears that with your next message.` : a.act === 'gone' ? `${nameOf(a.path)} is taken away. It stays in the filing cabinet.` : `${nameOf(a.path)} is changed. The version before is in the filing cabinet.`);
  return true;
}

// The buttons: yes and no, or the way back after a no.
function choices(app, a, more = [], after = () => {}) {
  const press = (text, yes, kind) => el('button', { type: 'button', class: kind, on: { click: async (e) => { const all = [...e.target.parentNode.children]; for (const b of all) b.disabled = true; if (await decide(app, a, yes)) after(); else for (const b of all) b.disabled = false; } } }, text);
  if (a.state === 'no') return [press(a.act === 'gone' ? 'Take it away after all' : 'Keep it after all', true, 'link'), ...more];
  if (a.state !== 'open') return more;
  return [press(a.act === 'gone' ? 'Yes, take it away' : a.late ? 'Keep it anyway' : 'Keep', true, a.act === 'gone' || a.late ? 'go risky' : 'go'), press('No', false, ''), ...more];
}

const late = (app, a) => a.late && el('p', { class: 'late' }, `Word of caution: the file has changed since ${nameIn(app, a)} worked on it. A yes puts ${nameIn(app, a)}'s version in its place. The newer one stays in the filing cabinet.`);
const wish = (app, a) => `${nameIn(app, a)} wants to ${a.act === 'gone' ? 'take this file away' : 'change this file'}`;
const ended = (a) => ({ kept: `${a.act === 'gone' ? 'Taken away' : 'Changed'} with your yes, ${when(a.done)}`, no: `You said no, ${when(a.done)}. The file stayed as it was`, old: 'They thought again, so this one does not count any more' }[a.state]);

// The card in a chat. It follows what becomes of the change.
export function askCard(app, d) {
  const box = el('div', { class: 'asked' });
  let last = '';
  const paint = () => {
    const a = askOf(app, d.ask), key = JSON.stringify(a ?? null);
    if (key === last) return;
    last = key;
    box.dataset.state = a?.state ?? 'past';
    const open = a?.state === 'open', look = el('button', { type: 'button', class: 'link', on: { click: () => (a && a.state !== 'old' ? changeDialog(app, a.id) : paperDialog(app, d.path)) } }, open && a.act !== 'gone' ? 'See the whole change' : 'See the file');
    const part = el('div', { class: 'turns' });
    box.replaceChildren(
      el('div', { class: 'head' }, sheetIcon(d.path), el('div', {}, el('b', { title: d.path }, nameOf(d.path)), el('i', {}, !a ? 'A change that you decided on' : open ? wish(app, a) : ended(a)))),
      ...(open ? [part, late(app, a)].filter(Boolean) : []), el('div', { class: 'acts' }, a ? choices(app, a, [look]) : look));
    if (!open || a.act === 'gone') { part.remove(); return; }
    difference(app, a).then((all) => {
      const turns = (all ?? []).filter((b) => !b.same), some = turns.slice(0, 2).flatMap(block).slice(0, 4);
      part.replaceChildren(...(all === null ? [el('p', {}, kindOf(a.path) === 'picture' ? el('span', { class: 'pic' }) : 'This kind of file cannot be compared here.')] : some.length ? some : [el('p', {}, nothing(a.path))]),
        ...(turns.length > 2 ? [el('small', {}, `and ${turns.length - 2} more ${turns.length === 3 ? 'place' : 'places'}`)] : []));
      const pic = part.querySelector('.pic');
      if (pic) face(app, a.path, `ask-${a.id}`).then(([img]) => pic.replaceWith(img)).catch(() => pic.parentNode.remove());
    }).catch((e) => part.replaceChildren(el('p', {}, e.message)));
  };
  // The card is made before it stands in the page, so it only counts as gone once it has been there.
  let there = false;
  const heard = () => { there ||= box.isConnected; if (!there || box.isConnected) paint(); else document.removeEventListener('asks', heard); };
  requestAnimationFrame(() => { there = box.isConnected; if (!there) document.removeEventListener('asks', heard); });
  document.addEventListener('asks', heard);
  paint();
  return box;
}

const AROUND = 2;
function wholeChange(all) {
  const out = [], line = (l) => el('p', {}, cut(l) || '\u00a0');
  all.forEach((b, i) => {
    if (!b.same) { out.push(...block(b)); return; }
    const head = i ? b.same.slice(0, AROUND) : [], rest = b.same.slice(head.length), tail = i < all.length - 1 ? rest.slice(-AROUND) : [], between = rest.slice(0, rest.length - tail.length);
    const gap = between.length > 2 ? el('details', { class: 'gap' }, el('summary', {}, `${between.length} lines stay the same`), between.map(line)) : between.map(line);
    out.push(el('div', { class: 'stay' }, head.map(line), gap, tail.map(line)));
  });
  return out;
}

// One change, whole: what is different, the new version, and the file as it is now.
export function changeDialog(app, id) {
  const first = askOf(app, id);
  if (!first) { app.note('That change is not here any more.', true); return; }
  const body = el('div', { class: 'paper' }), foot = el('div', { class: 'row end stick' }), head = el('p'), warn = el('div'), tabs = el('div', { class: 'views', role: 'group', 'aria-label': 'Show' });
  const gone = first.act === 'gone';
  let view = gone ? 'now' : 'what', turn = 0, shut = null;
  const VIEWS = gone ? [] : [['what', 'What changes'], ['new', 'The new version'], ['now', 'The file before']];
  const show = async () => {
    const a = askOf(app, id), mine = ++turn;
    if (!a) return;
    tabs.replaceChildren(...VIEWS.map(([v, text]) => el('button', { type: 'button', 'aria-pressed': String(v === view), on: { click: () => { view = v; show(); } } }, text)));
    body.dataset.kind = view === 'what' ? 'change' : kindOf(a.path);
    body.replaceChildren(el('p', { class: 'aside' }, 'One moment.'));
    let kids;
    try {
      if (view === 'what') {
        const all = await difference(app, a);
        kids = all === null ? (kindOf(a.path) === 'picture' ? [el('div', { class: 'two' }, el('figure', {}, el('figcaption', {}, 'Was'), ...await face(app, a.path, a.base)), el('figure', {}, el('figcaption', {}, 'Becomes'), ...await face(app, a.path, `ask-${id}`)))] : [el('p', { class: 'aside' }, `A file that ends in .${endingOf(a.path)} cannot be compared here.`)])
          : all.some((b) => !b.same) ? wholeChange(all) : [el('p', { class: 'aside' }, nothing(a.path))];
      } else kids = await face(app, a.path, view === 'new' ? `ask-${id}` : a.base);
    } catch (e) { kids = [el('p', { class: 'aside' }, e.message)]; }
    if (mine === turn) body.replaceChildren(...kids.filter(Boolean));
  };
  let last = '';
  const paint = () => {
    const a = askOf(app, id);
    if (!a || JSON.stringify(a) === last) return;
    const was = last && JSON.parse(last);
    last = JSON.stringify(a);
    head.textContent = a.state === 'open' ? `${wish(app, a)}. Asked ${when(a.at)}.` : `${ended(a)}.`;
    warn.replaceChildren(...[late(app, a)].filter(Boolean));
    const p = app.person(a.who), next = waiting(app).find((x) => x.id !== id);
    foot.replaceChildren(...[p && a.state === 'open' && el('button', { type: 'button', class: 'left', on: { click: () => { shut(); app.chat.offer(p.id, `About your change to ${a.path}: `); } } }, icon('edit'), `Ask ${p.name} for something else`),
      a.state !== 'open' && next && el('button', { type: 'button', on: { click: () => changeDialog(app, next.id) } }, 'Next change', icon('next')),
      ...choices(app, a).reverse().map((b) => { b.className = b.className.replace('go', 'main'); return b; })].filter(Boolean));
    if (!was || was.late !== a.late) show();
  };
  const heard = () => { if (foot.isConnected) paint(); else document.removeEventListener('asks', heard); };
  app.dialog((close) => { shut = close; return el('div', { class: 'sheet viewer' },
    el('div', { class: 'top' }, sheetIcon(first.path), el('div', {}, el('h2', {}, nameOf(first.path)), head), tabs), warn, body, foot); }, { wide: true });
  tabs.hidden = gone;
  paint();
  document.addEventListener('asks', heard);
}

// Everything that waits for your yes.
export function asksDialog(app) {
  const open = waiting(app);
  if (open.length === 1) { changeDialog(app, open[0].id); return; }
  const list = el('div', { class: 'askedall' }), foot = el('div', { class: 'row end stick' });
  const shown = new Map();
  const paint = () => {
    const now = waiting(app);
    for (const a of now) if (!shown.has(a.id)) { const p = app.known(a.who), card = el('div', { class: 'msg from' }, p && app.face(p, 72), askCard(app, { path: a.path, ask: a.id })); shown.set(a.id, card); list.append(card); }
    const easy = now.filter((a) => !a.late && a.act !== 'gone');
    if (!shown.size) list.replaceChildren(el('p', { class: 'lead' }, 'Nothing waits for your yes.'));
    foot.replaceChildren(...(easy.length > 1 ? [el('button', { type: 'button', on: { click: async (e) => { e.target.disabled = true; for (const a of easy) if (!await decide(app, a, true)) break; paint(); } } }, `Keep all ${easy.length}`)] : []));
    foot.hidden = easy.length < 2;
  };
  const heard = () => { if (list.isConnected) paint(); else document.removeEventListener('asks', heard); };
  app.dialog(() => el('div', { class: 'sheet' }, el('h2', {}, 'Changes that wait for your yes'), el('p', { class: 'lead' }, 'Until you say yes, the files in the shared folder stay as they are.'), list, foot), { wide: true });
  paint();
  document.addEventListener('asks', heard);
}

const say = (n) => (n === 1 ? 'A change to a file waits for your yes' : `${n} changes to files wait for your yes`);
// A bar above the jobs, for as long as something waits.
export function asksBar(app) {
  const bar = el('div', { class: 'askbar' });
  const paint = () => { const n = waiting(app).length; bar.hidden = !n; bar.replaceChildren(icon('files'), el('b', {}, say(n)), el('button', { type: 'button', on: { click: () => asksDialog(app) } }, n === 1 ? 'See it' : 'See them')); };
  const heard = () => { if (bar.isConnected) paint(); else document.removeEventListener('asks', heard); };
  paint();
  requestAnimationFrame(() => document.addEventListener('asks', heard));
  return bar;
}

// The line on the card of a job whose changes wait.
export const ofJob = (app, t) => waiting(app).filter((a) => a.todo === t.id);
export function asksLine(app, t) {
  const mine = ofJob(app, t);
  return mine.length > 0 && el('p', { class: 'askline' }, el('button', { type: 'button', on: { click: () => (mine.length === 1 ? changeDialog(app, mine[0].id) : asksDialog(app)) } }, icon('files'), say(mine.length)));
}

// The switch in Settings.
export const askTick = (app, box) => el('label', { class: 'tick' }, box, el('span', {}, el('b', {}, 'Ask me before a file changes'),
  app.state.preview ? 'What they make new is there at once. A change to a file that is already there waits until you have seen it and said yes.'
    : 'What they make new is there at once. A change to a file that is already there, or taking it away, waits until you have seen it and said yes. This does not hold back anyone who may run programs on this computer.'));
