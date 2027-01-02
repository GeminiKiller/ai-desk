// Small helpers for building the page. Text from co-workers is only ever put in as text, never as
// HTML, so nothing they write can run here.

export function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'on') for (const [name, fn] of Object.entries(v)) node.addEventListener(name, fn);
    else if (k === 'class') node.className = v;
    else if (k === 'data') Object.assign(node.dataset, v);
    else if (k in node && !k.startsWith('aria') && k !== 'list') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...kids.flat(3).filter((k) => k != null && k !== false && k !== ''));
  return node;
}

export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'), use = document.createElementNS(ns, 'use');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

// Saves something the page itself holds. `window.saving` is there when the page stands inside
// another one that does the saving (see preview/office.js): it gives '' when the
// file is saved, what went wrong, or null when you said no. Says whether it was saved.
export async function save(app, name, blob) {
  if (window.saving) { const wrong = await window.saving.save(name, blob); if (wrong) app.note(wrong, true); return wrong === ''; }
  const link = el('a', { href: URL.createObjectURL(blob), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  return true;
}

// Says in the window itself what is still wrong, and points at the field it is about. No text takes
// it away again.
export function complain(box, text, field) {
  box.textContent = text;
  box.hidden = !text;
  for (const f of box.closest('form')?.querySelectorAll('[aria-invalid]') ?? []) f.removeAttribute('aria-invalid');
  if (!text || !field) return;
  field.setAttribute('aria-invalid', 'true');
  field.focus();
}

export async function call(name, body = {}) {
  const reply = await fetch(`/api/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Office': '1' },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!reply) throw new Error('The office did not answer. Is AI Desk still running?');
  if (!reply.ok) throw new Error((await reply.text()) || 'That did not work.');
}

// A line that hands work to people: `@dot: do this` or `@dot and @marlo: do this`. Gives the names
// in small letters and the work, as `handoffs` in office/prompt.blood reads them.
export function handoff(line) {
  const m = line.match(/^\s*(?:[-*]\s+)?\**@([^:]+?)\s*:\**\s*(.+)$/);
  const names = m ? m[1].replaceAll('*', '').split('@').map((t) => t.trim().toLowerCase().replace(/( and|[,&+/])$/, '').trim()) : [];
  // "@marlo, what do you think? One thing: ..." only talks to someone.
  return names.length && names.every((n) => /^[^.,;!?]+$/.test(n) && n.split(' ').length < 4) ? { names, job: m[2] } : null;
}
// Whether `word`, in small letters, means `p`. Names from before count too.
export const goesBy = (p, word) => p.id === word || [p.name, ...(p.was ?? [])].some((n) => n.toLowerCase() === word);
// Lines that start with `@you:` are questions for the person who runs the office.
export const forYou = (names, boss) => names.some((n) => ['you', 'boss', 'the boss'].includes(n) || n === boss?.toLowerCase());
export const questionIn = (text, boss) => text.split('\n').map(handoff).filter((h) => h && forYou(h.names, boss)).at(-1)?.job ?? '';
export const handsOver = (text, boss) => text.split('\n').map(handoff).some((h) => h && !forYou(h.names, boss) && !forLater(h.names));
// What someone wants to put on the calendar. Only you can do that.
export const forLater = (names) => names.length === 1 && names[0] === 'calendar';
// A line for a notebook, a lesson they suggest, or the wish for an intern. The office takes them out of
// a finished reply.
export const withoutNotes = (text) => text.split('\n').filter((l) => !/^[\s*`-]*@(notebook|lesson|intern)\b/i.test(l)).join('\n');
// What is left to read when the lines for teammates are gone. A question for you stays.
export const withoutHandoffs = (text, boss) => text.split('\n').flatMap((l) => { const h = handoff(l); return !h ? [l] : forYou(h.names, boss) ? [h.job] : []; }).join('\n');

// The bits of Markdown that chat replies use, turned into page elements.
export function prose(text) {
  const out = document.createDocumentFragment();
  const lines = text.replace(/\r/g, '').split('\n');
  let i = 0;
  const table = (l) => /^\s*\|.*\|\s*$/.test(l);
  const cells = (l) => l.trim().slice(1, -1).split('|').map((c) => c.trim());
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const fence = line.match(/^\s*```/);
    if (fence) {
      const code = [];
      for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) code.push(lines[i]);
      i++;
      const body = code.join('\n');
      const copy = el('button', { type: 'button', class: 'copy', on: { click: () => copyText(body, copy) } }, 'Copy');
      out.append(el('div', { class: 'code' }, copy, el('pre', {}, el('code', {}, body))));
      continue;
    }
    const head = line.match(/^(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/);
    if (head) { out.append(el('h4', { data: { level: head[1].length } }, spans(head[2]))); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { out.append(el('hr')); i++; continue; }
    if (table(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      const top = cells(line), rows = [];
      for (i += 2; i < lines.length && table(lines[i]); i++) rows.push(cells(lines[i]));
      out.append(el('div', { class: 'wide' }, el('table', {},
        el('thead', {}, el('tr', {}, top.map((c) => el('th', {}, spans(c))))),
        el('tbody', {}, rows.map((r) => el('tr', {}, r.map((c) => el('td', {}, spans(c)))))))));
      continue;
    }
    const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)/;
    if (item.test(line)) { const [list, next] = listFrom(lines, i, item); out.append(list); i = next; continue; }
    if (/^\s*>/.test(line)) {
      const said = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) said.push(lines[i].replace(/^\s*>\s?/, ''));
      out.append(el('blockquote', {}, prose(said.join('\n'))));
      continue;
    }
    const para = [];
    for (; i < lines.length && lines[i].trim() && !/^\s*(```|#{1,6}\s|>)/.test(lines[i]) && !item.test(lines[i]) && !table(lines[i]); i++) para.push(lines[i]);
    if (!para.length) para.push(lines[i++]);
    const p = el('p');
    para.forEach((l, n) => { if (n) p.append(el('br')); p.append(...spans(l)); });
    out.append(p);
  }
  return out;
}

function listFrom(lines, i, item) {
  const first = lines[i].match(item), depth = first[1].length, ordered = /\d/.test(first[2]);
  const list = el(ordered ? 'ol' : 'ul', ordered ? { start: parseInt(first[2], 10) } : {});
  while (i < lines.length) {
    const m = lines[i].match(item);
    if (m && m[1].length > depth + 1 && list.lastChild) {
      const [inner, next] = listFrom(lines, i, item);
      list.lastChild.append(inner);
      i = next;
    } else if (m && m[1].length >= depth - 1 && /\d/.test(m[2]) === ordered) {
      list.append(el('li', {}, spans(m[3])));
      i++;
    } else if (!m && /^\s+\S/.test(lines[i]) && list.lastChild) {
      list.lastChild.append(' ', ...spans(lines[i].trim()));
      i++;
    } else if (!lines[i].trim() && item.test(lines[i + 1] ?? '')) i++;
    else break;
  }
  return [list, i];
}

const INLINE = /(`+)(.+?)\1|\*\*(.+?)\*\*|(?<![\w*])\*(?!\s)([^*]+?)\*(?!\w)|(?<!\w)_(?!\s)([^_]+?)_(?!\w)|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()\]]*[^\s<>()\].,;:!?'"])|!\[([^\]\n]*)\]\(([^()\s]+)\)/g;

function spans(text) {
  const out = [];
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    if (m[2] != null) out.push(el('code', {}, m[2]));
    else if (m[3] != null) out.push(el('strong', {}, spans(m[3])));
    else if (m[10] != null) out.push(el('span', { class: 'figure', data: { src: m[10] } }, m[9] || m[10]));
    else if (m[4] != null || m[5] != null) out.push(el('em', {}, spans(m[4] ?? m[5])));
    else out.push(el('a', { href: m[7] ?? m[8], target: '_blank', rel: 'noopener noreferrer' }, m[6] ?? m[8].replace(/^https?:\/\//, '')));
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}

export async function copyText(text, button) {
  const was = button.textContent;
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; }
  catch { button.textContent = 'Select it and copy'; }
  setTimeout(() => { button.textContent = was; }, 1600);
}

// Copies a reply so that it looks right both in a plain text box and in a letter or an email.
export async function copyReply(text, node, button) {
  const body = node.cloneNode(true);
  for (const b of body.querySelectorAll('button, canvas')) b.remove();
  const words = text.replace(/^#{1,6}\s+/gm, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^```.*$\n?/gm, '').replace(/`([^`\n]+)`/g, '$1').trim();
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([words], { type: 'text/plain' }), 'text/html': new Blob([body.innerHTML], { type: 'text/html' }) })]);
    button.textContent = 'Copied';
    setTimeout(() => { button.textContent = 'Copy'; }, 1600);
  } catch { copyText(words, button); }
}

export const plain = (text) => text.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/[*_`#>|]/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();
