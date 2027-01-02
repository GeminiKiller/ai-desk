// Tries out preview/account.js: several devices of one person, with changes at the same time, lost
// connections and refused writes. The database here keeps to the rules that the real one states.
//   node tests/account.mjs [SEED]
import assert from 'node:assert/strict';
import { makeAccount, renumber, apart, placeIn } from '../preview/account.js';

let seed = Number(process.argv[2]) || 7, clock = 1_800_000_000_000, tests = 0;
const chance = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = (list) => list[Math.floor(chance() * list.length)], rest = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const now = () => (clock += 1 + Math.floor(chance() * 40));
const starter = () => ({ settings: { brain: 'auto', boss: '', welcomed: false }, team: [{ id: 'dot', name: 'Dot' }], bench: [], skills: [], about: '', sops: [], company: '', decor: { set: false }, notes: '', spent: [], calendar: { zone: [], jobs: [] }, chats: {}, notebooks: {}, plan: [], shelf: [], log: [] });

// The database: one place per person, whole documents with `set`, merged ones with `update`.
function database() {
  const docs = new Map(), ears = new Set(), writing = new Set();
  const merge = (a, b) => { for (const [k, v] of Object.entries(b)) if (v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) merge(a[k], v); else a[k] = v; return a; };
  const base = { docs, writes: 0, biggest: 0 };
  const tellAll = () => { for (const e of ears) e(); };
  base.link = (who) => {
    const line = { on: true, error: '' };
    const check = () => { if (line.error) throw { code: line.error }; if (!line.on) throw { code: 'unavailable' }; };
    const shot = (cache = false) => ({ metadata: { fromCache: cache }, docs: [...docs].map(([id, d]) => ({ id, exists: true, data: () => Object.freeze(structuredClone(d)) })) });
    line.db = { collection(path) {
      assert.equal(path, `data/users/${who}`, 'nothing outside the place of this person');
      const write = async (id, change) => {
        assert.match(id, /^[\w.~:@+-]{1,200}$/);
        assert(!writing.has(who + id + line.n), 'one write at a time');
        writing.add(who + id + line.n);
        await rest(chance() * 4);
        writing.delete(who + id + line.n);
        check();
        change();
        const body = docs.get(id);
        if (body) { const size = Buffer.byteLength(JSON.stringify(body)); base.biggest = Math.max(base.biggest, size); assert(size <= 262144, 'a document is too big'); for (const f of Object.keys(body.items ?? {})) assert.match(f, /^[\w~-]+$/); }
        base.writes += 1;
        tellAll();
      };
      const all = {
        doc: (id) => ({
          set: (d) => write(id, () => docs.set(id, structuredClone(d))),
          update: (d) => write(id, () => { if (!docs.has(id)) throw { code: 'invalid_argument' }; merge(docs.get(id), structuredClone(d)); }),
          delete: () => write(id, () => docs.delete(id)),
          acquire: async ({ holder, ttlMs }) => { check(); const d = docs.get(id); if (d?.until > clock && d.holder !== holder) return { acquired: false }; docs.set(id, { holder, until: clock + ttlMs }); tellAll(); return { acquired: true }; },
        }),
        limit: () => all,
        get: async () => { check(); return shot(); },
        onSnapshot(next, error) { let old = ''; const ear = async () => { await rest(chance() * 6); if (line.cut) return; if (line.gone) { ears.delete(ear); error({ code: 'revoked' }); return; } if (!line.on) return; const s = shot(), text = JSON.stringify([...docs]); if (text !== old) { old = text; next(s); } }; line.hear = ear; ears.add(ear); ear(); return () => ears.delete(ear); },
      };
      return all;
    } };
    line.n = Math.random();
    line.again = () => { line.on = true; line.hear?.(); };
    return line;
  };
  return base;
}

let n = 0;
function device(base, { saved = null, who = 'u_1', plain = false } = {}) {
  const s = { ...starter(), ...structuredClone(saved?.s ?? {}) }, line = base.link(who), d = { s, line, came: 0 };
  d.account = makeAccount({ office: () => s, arrived: () => { d.came += 1; }, told: () => {}, now, rest: 3, wait: 200 });
  d.account.start(saved?.marks, starter());
  if (!plain) d.account.open(line.db, { id: async () => who });
  d.close = () => { line.cut = true; d.account.flush(); return { s: structuredClone(s), marks: d.account.marks() }; };
  d.say = (chat, text) => { const l = { id: clock * 1000 + n++, who: 'you', text, at: now() }; (s.chats[chat] ??= []).push(l); d.account.changed(); return l; };
  return d;
}
const look = (d) => JSON.stringify([...apart(d.s)].filter(([, v]) => v !== '' && JSON.stringify(v) !== '[]').map(([k, v]) => [k, JSON.stringify(v)]).sort());
// The same, but who is busy is known on one device only, and so is since when. The order of the board counts.
const alike = (d) => JSON.stringify([d.s.plan.map((t) => t.text), JSON.parse(look(d)).map(([k, v]) => { const t = JSON.parse(v); if (!k.startsWith('plan/') || !['todo', 'doing'].includes(t.state)) return [k, v]; delete t.moved; return [k, JSON.stringify({ ...t, state: 'todo' })]; })]);
async function calm(base, ...list) { let still = 0, was = -1; for (let i = 0; i < 400 && still < 8; i++) { await rest(5); still = base.writes === was ? still + 1 : 0; was = base.writes; } for (const d of list) assert.equal(d.account.where, 'account'); }
async function test(name, run) { await run(); tests += 1; console.log('ok', name); }

await test('a new device gets the office, and brings nothing of its own', async () => {
  const base = database(), a = device(base);
  await a.account.answered;
  a.say('dot', 'Hello'); a.s.settings.boss = 'Sam'; a.s.settings.welcomed = true; a.s.team = [{ id: 'dot', name: 'Nina' }]; a.s.papers = [{ path: 'price.list v1.md', fresh: true, all: [{ id: 5, at: 5, text: 'four', who: 'dot' }] }]; a.account.changed();
  await calm(base, a);
  const before = base.writes, b = device(base);
  await b.account.answered; await calm(base, a, b);
  assert.equal(b.s.chats.dot[0].text, 'Hello'); assert.equal(b.s.settings.boss, 'Sam'); assert.equal(b.s.settings.welcomed, true); assert.equal(b.s.team[0].name, 'Nina'); assert.equal(b.s.papers[0].all[0].text, 'four');
  assert.equal(base.writes, before, 'looking does not write'); assert.equal(look(a), look(b));
});

await test('what is changed on one device shows on the other, and what is taken out goes', async () => {
  const base = database(), a = device(base), b = device(base);
  await Promise.all([a.account.answered, b.account.answered]);
  a.s.notebooks.dot = [{ id: 1, text: 'No jargon.', at: 1 }, { id: 2, text: 'We close at six.', at: 2 }]; a.account.changed(); await calm(base, a, b);
  assert.equal(b.s.notebooks.dot.length, 2);
  b.s.notebooks.dot = b.s.notebooks.dot.filter((x) => x.id !== 1); b.account.changed(); await calm(base, a, b);
  assert.deepEqual(a.s.notebooks.dot.map((x) => x.text), ['We close at six.']);
  assert(!JSON.stringify([...base.docs]).includes('jargon'), 'words that were taken out are not kept in the account');
});

await test('the order of the board goes along, and there is always room between two cards', async () => {
  const base = database(), a = device(base), b = device(base), number = () => now() * 1000, names = (d) => d.s.plan.map((t) => t.text).join('');
  for (const text of 'ABCDE') a.s.plan.push({ id: number(), text, state: 'todo', who: '' });
  const place = (d, one, before) => { const id = (text) => d.s.plan.find((t) => t.text === text)?.id ?? 0; d.s.plan = placeIn(d.s.plan, id(one), id(before), number); d.account.changed(); };
  place(a, 'D', 'A'); assert.equal(names(a), 'DABCE'); place(a, 'A', ''); assert.equal(names(a), 'DBCEA'); place(a, 'E', 'E'); assert.equal(names(a), 'DBCEA'); place(a, 'E', 'C');
  await calm(base, a, b);
  assert.equal(names(b), 'DBECA');
  a.s.plan.push({ id: number(), text: 'F', state: 'todo', who: '' });
  place(b, 'A', 'D');
  await calm(base, a, b);
  assert.equal(names(a), 'ADBECF'); assert.equal(names(b), 'ADBECF');
  // Again and again between the same two.
  for (let i = 0; i < 400; i++) { place(a, i % 2 ? 'B' : 'C', i % 2 ? 'C' : 'B'); assert.equal(names(a), i % 2 ? 'ADBCEF' : 'ADCBEF'); assert.deepEqual([...a.s.plan].sort((x, y) => (x.spot ?? x.id) - (y.spot ?? y.id)), a.s.plan); }
  await calm(base, a, b);
  assert.equal(names(b), names(a));
  a.close(); b.close();
});

await test('two offices from before come together, with both chats', async () => {
  const base = database(), old = (text, boss) => ({ s: renumber({ ...starter(), settings: { ...starter().settings, boss }, chats: { dot: [{ id: 1, who: 'you', text, at: clock, kind: 'say' }, { id: 2, who: 'dot', text: 'Yes', at: clock + 1, lesson: 3 }] }, notebooks: { dot: [{ id: 3, text: `Note of ${boss}`, at: 9 }] } }) });
  const a = device(base, { saved: old('From the desk', 'Sam') }); await a.account.answered; await calm(base, a);
  const b = device(base, { saved: old('From the phone', 'Samuel') }); await b.account.answered; await calm(base, a, b);
  assert.equal(look(a), look(b)); assert.equal(a.s.chats.dot.length, 4); assert.equal(a.s.settings.boss, 'Sam', 'the office in the account counts'); assert.equal(a.s.notebooks.dot.length, 2);
  const l = a.s.chats.dot.find((x) => x.lesson); assert(a.s.notebooks.dot.some((x) => x.id === l.lesson), 'what points at a note still does');
});

await test('an older change that comes in late does not win', async () => {
  const base = database(), a = device(base), b = device(base); await Promise.all([a.account.answered, b.account.answered]);
  b.line.on = false; b.s.about = 'Bakery, written on the train'; b.account.changed(); await rest(20);
  a.s.about = 'Bakery and cafe'; a.account.changed(); await rest(40);
  const kept = b.close(); const again = device(base, { saved: kept }); await again.account.answered; await calm(base, a, again);
  assert.equal(a.s.about, 'Bakery and cafe'); assert.equal(again.s.about, 'Bakery and cafe');
});

await test('only one device starts a job of the calendar', async () => {
  const base = database(), a = device(base), b = device(base); await Promise.all([a.account.answered, b.account.answered]);
  assert.deepEqual((await Promise.all([a.account.mine(4), b.account.mine(4)])).sort(), [false, true]);
  const alone = device(base, { plain: true }); await alone.account.open(null, null); assert.equal(await alone.account.mine(4), true); assert.equal(alone.account.where, 'browser');
});

await test('taken out of the account means out, on every device, until you bring it back', async () => {
  const base = database(), a = device(base), b = device(base); await Promise.all([a.account.answered, b.account.answered]);
  a.say('dot', 'A secret plan'); await a.account.mine(9); await calm(base, a, b);
  assert.equal(await a.account.turn(false), ''); await rest(60); b.say('dot', 'Still typing here'); await rest(80);
  assert.deepEqual([...base.docs.keys()], ['switch']); assert.equal(b.account.where, 'off'); assert.equal(b.s.chats.dot.length, 2); assert.equal(a.s.chats.dot.length, 1, 'the browsers keep what they have');
  const c = device(base); await c.account.answered; assert.equal(c.account.where, 'off'); assert.equal(Object.keys(c.s.chats).length, 0);
  assert.equal(await b.account.turn(true), ''); await calm(base, a, b, c); assert.equal(look(a), look(b)); assert.equal(look(c), look(b)); assert.equal(c.s.chats.dot.length, 2);
});

await test('somebody who may only look, and an account that goes away', async () => {
  const base = database(), a = device(base); await a.account.answered; a.line.error = 'invalid_argument'; a.say('dot', 'Hi'); await rest(250);
  assert.equal(a.account.where, 'browser'); assert.equal(a.s.chats.dot.length, 1);
  const e = database(), only = device(e, { plain: true }); only.line.error = 'invalid_argument'; const got = { ...only.line.db, collection: (p) => { const c = only.line.db.collection(p); return { ...c, limit: () => ({ ...c, get: async () => ({ metadata: {}, docs: [] }), onSnapshot: (next) => next({ metadata: {}, docs: [] }) }) }; } };
  only.account.open(got, { id: async () => 'u_1' }); await only.account.answered; assert.equal(only.account.where, 'browser', 'nothing is promised to somebody who may only look'); assert.equal(e.docs.size, 0);
  const f = database(), slow = device(f, { plain: true }); slow.account.open(slow.line.db, { id: async () => 'u_1' }); slow.line.error = 'unavailable'; await slow.account.answered; assert.equal(slow.account.where, 'trouble'); slow.say('dot', 'Typed while it did not answer'); slow.line.error = ''; for (let i = 0; i < 50 && slow.account.where !== 'account'; i++) await rest(10); await calm(f, slow); assert(JSON.stringify([...f.docs]).includes('Typed while'));
  const b = device(base); await b.account.answered; b.line.gone = true; b.line.hear(); await rest(20); assert.equal(b.account.where, 'browser'); assert.equal(await b.account.mine(1), true);
  const c = device(base, { plain: true }), silent = { collection: () => ({ limit: () => ({ onSnapshot() {} }) }) }; c.account.open(silent, { id: async () => 'u_1' }); await c.account.answered; assert.equal(c.account.where, 'trouble');
});

await test('big offices are spread over documents, and a full account is said', async () => {
  const base = database(), a = device(base); await a.account.answered;
  a.s.papers = Array.from({ length: 30 }, (_, i) => ({ path: `report ${i}.md`, fresh: false, all: [{ id: i + 1, at: i + 1, who: 'dot', text: '\u6587"\n'.repeat(12000 + i) }] })); a.account.changed(); await calm(base, a);
  const b = device(base); await b.account.answered; await calm(base, a, b); assert.equal(look(a), look(b)); assert(base.docs.size > 10);
  a.s.papers = a.s.papers.concat(Array.from({ length: 30 }, (_, i) => ({ path: `more ${i}.md`, fresh: false, all: [1, 2, 3].map((v) => ({ id: 100 + i * 3 + v, at: 100 + i, who: 'dot', text: 'x'.repeat(150000) })) }))); a.account.changed();
  for (let i = 0; i < 300 && a.account.where !== 'full'; i++) await rest(20);
  assert.equal(a.account.where, 'full'); assert(Buffer.byteLength(JSON.stringify([...base.docs])) < 9_500_000); assert.equal(a.s.papers.length, 60);
});

const rounds = 12;
await test(`${rounds} times three devices with everything at random`, async () => {
  for (let round = 0; round < rounds; round++) {
    const base = database(), devices = [device(base), device(base), device(base)], said = new Set(), gone = new Set(); await Promise.all(devices.map((d) => d.account.answered));
    for (let step = 0; step < 60; step++) {
      const i = Math.floor(chance() * 3), d = devices[i], s = d.s, what = chance();
      if (what < 0.4) { const l = d.say(pick(['dot', 'bex', 'all']), `line ${step} of ${i}`); said.add(l.text); }
      else if (what < 0.5) { const who = pick(Object.keys(s.chats).concat('dot')), l = pick(s.chats[who] ?? []); if (l) { s.chats[who] = s.chats[who].filter((x) => x !== l); gone.add(l.text); d.account.changed(); } }
      else if (what < 0.6) { s.about = `About ${step}`; d.account.changed(); }
      else if (what < 0.7) { s.plan = [...s.plan, { id: clock * 1000 + n++, text: `job ${step}`, state: pick(['todo', 'doing']), at: now(), ...(chance() < 0.7 && { moved: clock }) }]; d.account.changed(); }
      else if (what < 0.75) { const t = pick(s.plan); if (t) { t.state = pick(['ready', 'done', 'doing']); t.moved = now(); d.account.changed(); } }
      else if (what < 0.8) { const t = pick(s.plan); if (t) { s.plan = placeIn(s.plan, t.id, chance() < 0.3 ? 0 : pick(s.plan).id, () => clock * 1000 + n++); d.account.changed(); } }
      else if (what < 0.86) d.line.on = false; else if (what < 0.94) d.line.again();
      else { const kept = d.close(); await rest(2); devices[i] = device(base, { saved: kept }); }
      if (chance() < 0.5) await rest(chance() * 8);
    }
    for (const d of devices) d.line.again();
    await calm(base);
    for (let i = 0; i < 60 && (new Set(devices.map(alike)).size > 1 || devices.some((d) => d.account.where !== 'account')); i++) { await rest(50); }
    const [x, y, z] = devices.map(alike); assert.equal(x, y); assert.equal(y, z);
    const there = new Set(Object.values(devices[0].s.chats).flat().map((l) => l.text));
    for (const t of said) assert.equal(there.has(t), !gone.has(t), `${t} ${gone.has(t) ? 'came back' : 'is lost'}`);
  }
});
console.log(`${tests} tests of the account, all fine`);
process.exit(0);
