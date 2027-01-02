// Where an answer comes from: what somebody opened and looked up for it, and which of its figures
// stand in none of that. The office finds this out from what the AI program did, not from what the
// answer says about itself. See office/sources.blood.
import { el, icon, plain } from './kit.js';
import { nameOf, paperDialog } from './files.js';

const LONG = 500;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (all) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
const site = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } };
const isLink = (f) => /^https?:/i.test(f.text);
const has = (app, path) => (app.state.papers ?? []).some((p) => p.path === path && p.act !== 'gone');

// Where a figure stands, in words.
function place(app, f) {
  const early = f.before ? ', which they read earlier' : '';
  return { file: `Stands in ${f.name}${early}`, look: `Found in the shared folder${early}`, web: `Came up in a web search${early}`, page: `Stands on ${site(f.name)}${early}`, ran: 'Came out of a program they ran',
    you: 'You said it', team: 'A co-worker said it', room: 'Said in the meeting', office: 'Stands in the handbook, the notebook or what else they know about you' }[f.kind] ?? '';
}

// What they used, short enough for one line.
function short(l) {
  const of = (kind) => l.sources.filter((s) => s.kind === kind), parts = [];
  const files = of('file').map((s) => nameOf(s.name));
  if (files.length) parts.push(files.length > 2 ? plural(files.length, 'file') : list(files));
  else if (of('look').length) parts.push('the shared folder');
  if (of('web').length) parts.push(plural(of('web').length, 'web search', 'web searches'));
  if (of('page').length) parts.push(of('page').length === 1 ? site(of('page')[0].name) : plural(of('page').length, 'web page'));
  if (of('ran').length) parts.push(plural(of('ran').length, 'program'));
  if (parts.length) return `From ${list(parts)}`;
  const early = [...new Set(l.figures.filter((f) => f.before && f.kind === 'file').map((f) => nameOf(f.name)))];
  return early.length ? `From ${early.length > 2 ? plural(early.length, 'file') : list(early)}, read earlier` : 'Nothing was opened or looked up';
}

function source(app, s) {
  const row = (sign, title, ...rest) => el('li', {}, icon(sign), el('div', {}, title, rest));
  const out = (url, text = url) => el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', title: url }, text);
  const blind = (text) => s.blind && el('i', {}, text);
  if (s.kind === 'file') return row('files', has(app, s.name) ? el('button', { type: 'button', class: 'filelink', on: { click: () => paperDialog(app, s.name) } }, s.name) : el('b', {}, s.name), blind('They looked at it as a picture, so the office could not check figures against it.'));
  if (s.kind === 'look') return row('files', el('span', {}, /\p{L}{2}/u.test(s.name) ? `Searched the files for "${s.name}"` : 'Searched the files'));
  if (s.kind === 'ran') return row('screen', el('span', {}, 'Ran ', el('code', {}, s.name)));
  if (s.kind === 'page') return row('chat', out(s.name, site(s.name)), blind('What it says did not reach the office, so figures could not be checked against it.'));
  return row('chat', el('span', {}, s.name ? `Searched the web for "${s.name}"` : 'Searched the web'), s.links.length > 0 && el('ul', {}, s.links.map((k) => el('li', {}, out(k.url, k.title || site(k.url)), ` ${k.title ? site(k.url) : ''}`))),
    blind('What came up did not reach the office, so figures could not be checked against it.'));
}

// The same figure once, the ones that stand nowhere first.
function figures(l) {
  const seen = new Set(), all = l.figures.filter((f) => { const key = `${f.text} ${f.kind ? '' : f.at}`; if (seen.has(key)) return false; seen.add(key); return true; });
  return [all.filter((f) => !f.kind), all.filter((f) => f.kind)];
}

// The line under an answer. It opens to show what they used and where each figure stands. `body` is
// the answer on the page, in which figures that stand nowhere get a mark.
export function sourceLine(app, l, body, talk = true) {
  if (!l.traced) return null;
  const [loose, sure] = figures(l), here = loose.filter((f) => !f.at), blind = l.sources.some((s) => s.blind);
  mark(body, here);
  if (!l.sources.length && !loose.length && !sure.some((f) => f.before) && plain(l.text).length < LONG) return null;
  const numbers = loose.filter((f) => !isLink(f)).length, links = loose.length - numbers;
  const warn = list([numbers && plural(numbers, 'figure'), links && plural(links, 'link')].filter(Boolean));
  const inside = el('div'), p = app.person(l.who);
  const fill = () => {
    if (inside.childElementCount) return;
    const row = (f) => el('li', {}, el('b', {}, f.text), el('span', {}, f.kind ? place(app, f) : `${f.at ? `In ${nameOf(f.at)}. ` : ''}${isLink(f) ? 'No search came up with this link, so it may not exist' : 'Worked out, or from memory'}`));
    const ask = () => app.chat.offer(l.who, `Where ${loose.length === 1 ? 'does' : 'do'} ${list(loose.slice(0, 6).map((f) => f.text))} come from? Show me how you got there.`);
    inside.append(...[
      l.sources.length ? el('ul', { class: 'used' }, l.sources.map((s) => source(app, s))) : el('p', {}, 'They opened no file and searched nothing for this answer. It comes from what you told them, what the office tells everyone, and what the AI knows.'),
      loose.length > 0 && el('div', { class: 'loose' }, el('b', {}, blind ? 'Not found in what the office could read' : 'Found in nothing they opened or were told'), el('ul', {}, loose.map(row)),
        talk && p && el('button', { type: 'button', on: { click: ask } }, `Ask ${p.name} where ${loose.length === 1 ? 'this comes' : 'these come'} from`)),
      sure.length > 0 && el('details', {}, el('summary', {}, `Where the other ${sure.length === 1 ? 'figure stands' : `${sure.length} figures stand`}`), el('ul', {}, sure.map(row))),
      el('small', {}, 'This shows where they looked, not that they are right.')].filter(Boolean));
  };
  return el('details', { class: 'source', on: { toggle: fill } },
    el('summary', {}, icon('book'), el('span', {}, short(l)), warn && el('em', {}, `${warn} to check`)), inside);
}

// Puts a dotted line under figures and links in `body` that stand nowhere.
function mark(body, loose) {
  if (!loose.length) return;
  const title = 'This stands in nothing they opened or were told. It is worked out, or from memory.';
  const urls = new Set(loose.filter(isLink).map((f) => f.text.replace(/\/$/, '')));
  for (const a of body.querySelectorAll('a[href]')) if (urls.has(a.getAttribute('href').replace(/\/$/, ''))) { a.classList.add('unsure'); a.title = 'No search came up with this link, so it may not exist.'; }
  const texts = [...new Set(loose.filter((f) => !isLink(f)).map((f) => f.text))].sort((a, b) => b.length - a.length);
  if (!texts.length) return;
  const find = new RegExp(`(?<![\\p{L}\\d]|\\d[.,])(?:${texts.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?!\\d|[.,]\\d)`, 'gu');
  const walk = document.createTreeWalker(body, NodeFilter.SHOW_TEXT), nodes = [];
  while (walk.nextNode()) if (!walk.currentNode.parentElement?.closest('a, button, pre, code')) nodes.push(walk.currentNode);
  for (const n of nodes) {
    const parts = [];
    let at = 0;
    for (const m of n.data.matchAll(find)) { parts.push(n.data.slice(at, m.index), el('span', { class: 'unsure', title }, m[0])); at = m.index + m[0].length; }
    if (parts.length) n.replaceWith(...parts, n.data.slice(at));
  }
}
