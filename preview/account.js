// Keeps the office of the preview in the Claude account of whoever looks at it, next to the copy in
// the browser, so that it is there on their other devices too. tests/account.mjs tries this out.
//
// The office is taken apart into small items: one line of a chat, one line of a notebook, one version
// of a file. Each item carries the time of its last change. Two devices that were both busy are put
// together item by item, and for the same item the later change counts. What was taken out stays as an
// item without words, so that another device takes it out as well.
//
// `db` gives every viewer a place under data/users/<their id>/ that nobody else can read. This file
// writes nowhere else.

export const WHOLE = ['team', 'bench', 'skills', 'about', 'sops', 'company', 'decor', 'notes', 'spent'];
const ROOM = 120_000, MOST = 200_000, ALL = 8_000_000, OLD = 90 * 864e5;
const CAPS = { chat: 200, past: 40, log: 200, versions: 12, files: 60, asks: 100 };
// A change to a very long file stays in this browser.
const fits = (a) => (a.text?.length ?? 0) <= 60_000;

// The office as items. The time zone is missing, because it belongs to the device. The values are the objects of the office itself, not copies.
export function apart(s) {
  const all = new Map();
  for (const k of WHOLE) if (s[k] !== undefined) all.set(k, s[k]);
  for (const [k, v] of Object.entries(s.settings)) if (v !== undefined) all.set(`settings/${k}`, v);
  for (const r of s.calendar.jobs) all.set(`job/${r.id}`, r);
  for (const [who, lines] of Object.entries(s.chats)) for (const l of lines) all.set(`chat/${who}/${l.id}`, l);
  for (const [who, notes] of Object.entries(s.notebooks)) for (const n of notes) all.set(`book/${who}/${n.id}`, n);
  for (const a of s.asks ?? []) if (fits(a)) all.set(`ask/${a.id}`, a);
  for (const t of s.plan) all.set(`plan/${t.id}`, t);
  for (const p of s.shelf) all.set(`past/${p.who}/${p.at}`, p);
  for (const p of s.papers ?? []) for (const v of p.all) if (v.text !== undefined) all.set(`file/${v.id}`, { path: p.path, v });
  const same = new Map();
  for (const l of s.log) { const n = same.get(l.at) ?? 0; same.set(l.at, n + 1); all.set(`log/${l.at}/${n}`, l); }
  return all;
}

// The way back: puts the items into the office.
export function together(s, all) {
  const groups = {};
  for (const [key, v] of all) { const [group, ...rest] = key.split('/'); (groups[group] ??= []).push([rest, v]); }
  const of = (group) => groups[group] ?? [], values = (group) => of(group).map(([, v]) => v);
  const lists = (group) => { const into = {}; for (const [[who], v] of of(group)) (into[who] ??= []).push(v); return into; };
  const early = (a, b) => a.at - b.at || (a.id ?? 0) - (b.id ?? 0), first = (a, b) => a.id - b.id;
  for (const k of WHOLE) if (all.has(k)) s[k] = all.get(k);
  s.settings = Object.fromEntries(of('settings').map(([[k], v]) => [k, v]));
  s.calendar = { zone: s.calendar.zone, jobs: values('job').sort(first) };
  const empties = (was) => Object.fromEntries(Object.keys(was).map((who) => [who, []]));
  s.chats = { ...empties(s.chats), ...lists('chat') };
  for (const [who, lines] of Object.entries(s.chats)) s.chats[who] = lines.sort(early).slice(-CAPS.chat);
  s.notebooks = { ...empties(s.notebooks), ...lists('book') };
  for (const notes of Object.values(s.notebooks)) notes.sort(first);
  s.asks = [...(s.asks ?? []).filter((a) => !fits(a)), ...values('ask')].sort(first).slice(-CAPS.asks);
  s.plan = values('plan').sort((a, b) => spot(a) - spot(b) || a.id - b.id);
  s.shelf = values('past').sort(early).slice(-CAPS.past);
  s.log = values('log').sort(early).slice(-CAPS.log);
  // Files that are only in the memory of this page have no words here, and stay.
  const files = new Map((s.papers ?? []).map((p) => [p.path, { ...p, all: p.all.filter((v) => v.text === undefined) }]));
  for (const { path, v } of values('file')) { if (!files.has(path)) files.set(path, { path, all: [], fresh: false }); files.get(path).all.push(v); }
  s.papers = [...files.values()].filter((p) => p.all.length);
  for (const p of s.papers) p.all = p.all.sort(first).slice(-CAPS.versions);
  s.papers = s.papers.sort((a, b) => a.all[0].id - b.all[0].id).slice(-CAPS.files);
}

// Where a job stands on the board. New ones come last, as their numbers come from the clock. One that
// was moved carries a place of its own, so that the other devices show the same order.
const spot = (t) => t.spot ?? t.id;
export function placeIn(plan, id, before, number) {
  const one = plan.find((t) => t.id === id), rest = plan.filter((t) => t !== one), to = before === id ? -1 : rest.findIndex((t) => t.id === before);
  if (before === id) return plan;
  rest.splice(to < 0 ? rest.length : to, 0, one);
  const at = rest.indexOf(one), low = at ? spot(rest[at - 1]) : spot(rest[1] ?? one) - 2e6, high = rest[at + 1] ? spot(rest[at + 1]) : 0;
  one.spot = high ? (low + high) / 2 : number();
  // No room between the two: everyone gets a new place, with room in between.
  if (high && !(low < one.spot && one.spot < high)) { const top = spot(rest.at(-1)); rest.forEach((t, i) => { t.spot = top - (rest.length - 1 - i) * 1e6; }); }
  return rest;
}

// Somebody who is busy here is not busy on the other device.
const wordsOf = (key, v) => JSON.stringify(key.startsWith('plan/') && v.state === 'doing' ? { ...v, state: 'todo', ...(v.moved && { moved: v.at }) } : v);
// A short sum of a text, to see whether it changed.
export function sumOf(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
const sizeOf = (text) => new TextEncoder().encode(text).length;
// A field name without signs that could mean something to the database.
const fieldOf = (key) => encodeURIComponent(key).replace(/[.!'()*~]/g, (c) => `%${c.charCodeAt(0).toString(16)}`).replace(/%/g, '~');
const keyOf = (field) => decodeURIComponent(field.replace(/~/g, '%'));

// Before this file there were small numbers, and two devices could both have a line number 7. This
// moves all numbers of one device to a place of its own, and what points at them too.
const POINTS = new Set(['id', 'from', 'todo', 'cal', 'lesson']);
export function renumber(x, by = 1e12 + Math.floor(Math.random() * 1e8) * 1e6) {
  if (Array.isArray(x)) for (const y of x) renumber(y, by);
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (k === 'decor') continue; if (POINTS.has(k) && typeof v === 'number' && v > 0 && v < 1e12) x[k] = v + by; else renumber(v, by); }
  return x;
}

// office():   the state of the office
// arrived():  the office was changed by another device
// told():     `where` has changed
// store():    time to save the copy in the browser, with the marks
export function makeAccount({ office, arrived, told, store, now = Date.now, rest = 1200, wait = 10_000 }) {
  let marks = new Map(), starter = new Map(), docs = new Map(), far = new Map(), place = null, ready = false, off = false, over = false, tried = false, busy = null, again = false, timer = 0, slow = 0, refused = 0;
  const me = `d${Math.random().toString(36).slice(2, 12)}`, account = { where: 'looking', answered: null };
  const say = (where) => { if (account.where !== where) { account.where = where; told?.(); } };

  // `marks` says for each item when it was changed and what it came to. A 0 is the office as it comes:
  // that never goes into the account, and never wins over what is there.
  function start(saved, asItComes) {
    starter = new Map([...apart(asItComes)].map(([k, v]) => [k, sumOf(wordsOf(k, v))]));
    if (saved) marks = new Map(Object.entries(saved));
    else for (const [k, v] of apart(office())) { const sum = sumOf(wordsOf(k, v)); marks.set(k, [starter.get(k) === sum ? 0 : 1, sum]); }
  }

  // What was changed here since the last look?
  function look() {
    const all = apart(office());
    for (const [k, v] of all) {
      const sum = sumOf(wordsOf(k, v)), m = marks.get(k);
      if (m?.[1] !== sum) marks.set(k, [!m && starter.get(k) === sum ? 0 : Math.max(now(), (m?.[0] ?? 0) + 1), sum]);
    }
    for (const [k, [t, sum]] of marks) if (!all.has(k) && sum) { if (t || far.has(k)) marks.set(k, [Math.max(now(), t + 1), '']); else marks.delete(k); }
    return all;
  }

  // What does the account say?
  function read() {
    far = new Map();
    for (const [doc, items] of docs) for (const [field, [t, text]] of Object.entries(items)) {
      const k = keyOf(field), f = far.get(k);
      if (!f || t > f.t || (t === f.t && (text ?? '') > (f.text ?? ''))) far.set(k, { t, text, doc });
    }
  }

  function take() {
    const all = look();
    let some = false;
    for (const [k, { t, text }] of far) {
      const m = marks.get(k), sum = text === null ? '' : sumOf(text);
      if (!t || (m && (t < m[0] || (t === m[0] && sum === m[1])))) continue;
      if (m?.[1] !== sum && (m?.[1] || sum)) {
        if (text === null) all.delete(k);
        else try { all.set(k, JSON.parse(text)); } catch { continue; }
        some = true;
      }
      marks.set(k, [t, sum]);
    }
    if (some) { together(office(), all); arrived?.(); }
  }

  function heard(snap) {
    docs = new Map();
    off = false;
    const found = [];
    for (const d of snap.docs) { const body = d.data() ?? {}; found.push(d.id); if (d.id === 'switch') off = !!body.off; else if (body.items) docs.set(d.id, { ...body.items }); }
    read();
    if (off) { say('off'); if (!snap.metadata?.fromCache && found.length > 1) empty(found); } else take();
    if (snap.metadata?.fromCache || (!found.length && !tried)) { if (!snap.metadata?.fromCache) tryIt(); return; }
    ready = tried = true;
    slow = 0;
    if (!off) { if (account.where !== 'full' && !refused) say('account'); changed(); }
    answer();
  }

  // Somebody who may only look at the page has a place as well, but nothing can be written there. So
  // while it is empty, try that with a note that says nothing, before the page promises anything.
  async function tryIt() {
    tried = true;
    try { await place.doc('switch').set({ off: false, at: now() }); heard(await place.limit(1000).get()); }
    catch (e) { if (e?.code === 'invalid_argument') lose('browser'); else { trouble(e); answer(); setTimeout(() => { if (place && !ready) tryIt(); }, slow); } }
  }

  // Which items have to go to the account, and in which document?
  function parcel(all) {
    const out = new Map(), sizes = new Map([...docs].map(([id, items]) => [id, sizeOf(JSON.stringify(items))]));
    const put = (doc, k, item) => { if (!out.has(doc)) out.set(doc, {}); out.get(doc)[fieldOf(k)] = item; };
    let total = [...sizes.values()].reduce((a, b) => a + b, 0);
    over = false;
    for (const [k, [t, sum]] of marks) {
      const f = far.get(k);
      if (!t || (f && f.t >= t) || (!f && !sum)) continue;
      const text = sum ? wordsOf(k, all.get(k)) : null, size = text ? sizeOf(JSON.stringify(text)) + k.length * 2 + 40 : 60;
      if (size > MOST || (text && total + size > ALL)) { over = true; continue; }
      const fits = (id) => (sizes.get(id) ?? 0) + size <= (sizes.get(id) ? ROOM : MOST), doc = !text && f ? f.doc : f && fits(f.doc) ? f.doc : [...sizes.keys()].find(fits) ?? `${me}-${Math.random().toString(36).slice(2, 8)}`;
      put(doc, k, [t, text]);
      sizes.set(doc, (sizes.get(doc) ?? 0) + size);
      total += size;
      // An older copy in another document must not stay behind.
      if (f && f.doc !== doc) put(f.doc, k, [0, null]);
    }
    for (const [id, items] of docs) for (const [field, [, text]] of Object.entries(items)) { const k = keyOf(field); if (text !== null && far.get(k).doc !== id && !out.get(id)?.[field]) put(id, k, [0, null]); }
    return out;
  }

  async function push() {
    const all = look();
    store?.();
    if (!place || !ready || off) return;
    for (const [id, items] of parcel(all)) {
      // Something newer may have come in while the parcels before this one were on their way.
      for (const [field, [t]] of Object.entries(items)) if (t && far.get(keyOf(field))?.t >= t) delete items[field];
      const ref = place.doc(id);
      if (docs.has(id)) await ref.update({ items }); else await ref.set({ items });
      if (off) return;
      docs.set(id, { ...docs.get(id), ...items });
      read();
    }
    for (const [id, items] of docs) if (Object.values(items).every(([t, text]) => text === null && t < now() - OLD)) { await place.doc(id).delete(); docs.delete(id); }
    refused = 0;
    say(over ? 'full' : 'account');
  }

  // One write at a time. Whatever comes up meanwhile goes along with the next one.
  function flush() {
    clearTimeout(timer);
    timer = 0;
    if (busy) { again = true; return busy; }
    busy = push().then(() => { slow = 0; }, trouble).finally(() => { busy = null; if (again) { again = false; changed(); } });
    return busy;
  }
  function changed() { if (!timer) timer = setTimeout(flush, Math.max(rest, slow)); }

  function trouble(e) {
    const code = e?.code;
    if (['revoked', 'not_granted', 'capability_disabled', 'capability_removed'].includes(code)) { lose('browser'); return; }
    // Somebody who may only look cannot write, and nobody can write into a document that is gone. So
    // look at what is there, try again, and give up after the third time.
    if (code === 'invalid_argument') { if (++refused >= 3) { lose('browser'); return; } place?.limit(1000).get().then(heard, () => {}); }
    slow = code === 'quota_exceeded' ? 300_000 : Math.min(300_000, slow ? slow * 2 : rest * 4);
    say(code === 'quota_exceeded' ? 'full' : 'trouble');
    again = true;
  }
  function lose(where) { place = null; ready = false; say(where); answer(); }

  let answer;
  account.answered = new Promise((r) => { answer = r; });

  // `db` and `user` are what claude.use gives, or null.
  async function open(db, user) {
    const id = db && await user?.id?.();
    if (!id) { lose('browser'); return; }
    place = db.collection(`data/users/${id}`);
    const late = setTimeout(() => { if (!ready) { say('trouble'); answer(); } }, wait);
    place.limit(1000).onSnapshot((snap) => { clearTimeout(late); heard(snap); }, () => lose('browser'));
  }

  async function empty(ids) { for (const id of ids) if (id !== 'switch') await place?.doc(id).delete().catch(() => {}); }

  // Taking the office out of the account, or bringing it in again. What is in this browser stays.
  async function turn(on) {
    if (!place || !ready) return 'Your Claude account does not answer at the moment. Try again in a minute.';
    try {
      await busy;
      if (!on) off = true;
      await place.doc('switch').set({ off: !on, at: now() });
      if (on) { off = false; read(); changed(); } else { await empty([...docs.keys()]); docs = new Map(); far = new Map(); }
      say(on ? 'account' : 'off');
      return '';
    } catch { off = !on ? false : off; return 'That did not work. Try again in a minute.'; }
  }

  // Two devices that are open at the same time must not both start the same job of the calendar.
  async function mine(what) {
    if (!place || !ready || off) return true;
    try { return (await place.doc(`turn-${what}`).acquire({ holder: me, ttlMs: 600_000 })).acquired; } catch { return true; }
  }

  return Object.assign(account, { start, open, changed, flush, turn, mine, marks: () => Object.fromEntries(marks) });
}
