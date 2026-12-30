// The server's part, done by the page itself, so the office can be tried without installing it.
// It answers the same calls as office/api.blood and tells the page the same news. When the page is
// a claude.ai artifact, replies come from Claude on the viewer's own account. Anywhere else the
// team follows a script.
(() => {
  const KEY = 'ai-desk-preview-1', OLD = 'deskmates-preview-1', LIMIT = 3, DAY = 864e5;
  const PARTS = { chats: ['chats'], team: ['team', 'bench', 'skills'], settings: ['settings'] };
  const WORDS = { chats: 'chats', team: 'team and skills', settings: 'settings and notice' };
  const fresh = () => ({ chats: {}, settings: { brain: 'auto', command: '', folder: '', boss: '', welcomed: false, notice: '', limit: 0 } });
  const IDLE = 0, THINKING = 1, TALKING = 3, READY = 4, STUCK = 5;
  const web = window.fetch.bind(window), feeds = new Set();
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let s = null, first = null, sample = null, search = false, looked = false, seq = 0, next = 0;
  const waiting = [], rounds = [], running = new Map();

  // What is kept in this browser between visits.
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ settings: s.settings, team: s.team, bench: s.bench, skills: s.skills, chats: s.chats, log: s.log, spent: s.spent, undo: s.undo, next })); } catch { /* private window */ } };
  const kept = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD)); } catch { return null; } };

  const opened = (async () => {
    const box = await (await web('office.json')).json();
    // Nobody here can reach files, so nobody claims to.
    for (const p of [...box.team, ...box.bench]) p.access = 'talk';
    first = structuredClone(box);
    s = { ...fresh(), status: {}, meeting: false, log: [], spent: [], undo: null, ...box, ...kept() };
    s.settings = { ...fresh().settings, ...s.settings };
    next = s.next ?? 0;
  })();

  if (window.claude?.use) {
    window.claude.use('sample').then(async (it) => {
      sample = it;
      search = !!(await it?.limits?.().catch(() => null))?.webSearch;
    }).catch(() => {}).finally(async () => { looked = true; await opened; tell({ kind: 'team' }); });
  } else looked = true;

  const tell = (news) => { seq += 1; const data = JSON.stringify({ seq, ...news }); for (const f of feeds) f.onmessage?.({ data }); };
  const person = (id) => s.team.find((p) => p.id === id);
  const using = () => (sample && s.settings.brain !== 'practice' ? 'claude' : 'practice');
  const brain = (p) => (p.brain === 'practice' ? 'practice' : using());
  const status = (id) => (s.status[id] ??= { doing: IDLE, draft: '', step: '' });

  const view = () => ({
    ...s, undo: s.undo && { at: s.undo.at, parts: s.undo.parts }, seq, preview: true, system: 'linux', folder: '', office: '', using: using(), signing_in: false,
    tools: { claude: sample ? 'here' : '', claude_ready: !!sample, claude_note: 'Uses your own Claude account. It asks you once.', codex: '', chatgpt: '', chatgpt_ready: false, looked },
    brains: Object.fromEntries(s.team.map((p) => [p.id, brain(p)])),
  });

  function doing(who, n) { const st = status(who); if (st.doing === n) return; st.doing = n; tell({ kind: 'doing', who, doing: n, step: '' }); }

  function say(chat, who, text, kind) {
    const line = { id: ++next, who, text, at: Date.now(), kind };
    const lines = (s.chats[chat] ??= []);
    lines.push(line);
    if (lines.length > 200) lines.shift();
    tell({ kind: 'line', chat, line });
    keep();
  }

  function record(kind, who, text, why = '') { s.log = [...s.log, { at: Date.now(), kind, who, text, why }].slice(-200); }

  // The daily limit, as in office/room.blood.
  const costs = (id) => (person(id) && brain(person(id)) !== 'practice' ? 1 : 0);
  const overLimit = () => `That would go over the limit you set: ${s.settings.limit} answer${s.settings.limit === 1 ? '' : 's'} in 24 hours. Wait a while, or change the limit in Settings.`;
  function fits(n) {
    if (!s.settings.limit || !n) return true;
    s.spent = s.spent.filter((t) => t > Date.now() - DAY);
    return s.spent.length + rounds.length + waiting.filter((j) => costs(j.who)).length + n <= s.settings.limit;
  }

  // One job at a time for each person, as in office/room.blood.
  function queue(who, text, kind, round) { waiting.push({ id: ++next, who, text, kind, round }); doing(who, THINKING); turn(); }

  function turn() {
    for (let i = 0; i < waiting.length;) {
      const job = waiting[i];
      if (running.has(job.who)) { i++; continue; }
      waiting.splice(i, 1);
      const p = person(job.who);
      if (p) work(job, p);
    }
  }

  async function work(job, p) {
    const stop = new AbortController(), st = status(job.who);
    running.set(job.who, stop);
    st.draft = '';
    if (costs(job.who)) { s.spent = [...s.spent, Date.now()].filter((t) => t > Date.now() - DAY); tell({ kind: 'spent', spent: s.spent }); keep(); }
    const show = (whole) => {
      if (stop.signal.aborted) return;
      if (!whole.startsWith(st.draft)) { st.draft = ''; tell({ kind: 'fresh', who: job.who }); }
      const more = whole.slice(st.draft.length);
      if (!more) return;
      st.draft = whole;
      doing(job.who, TALKING);
      tell({ kind: 'text', who: job.who, text: more });
    };
    let text = '', trouble = '';
    try {
      text = brain(p) === 'claude' ? await think(job, p, show, stop.signal) : await practise(job, p, show, stop.signal);
    } catch (e) {
      text = st.draft;
      trouble = { not_granted: 'You said no to using Claude here, so I can only follow my script. Open Settings and choose practice mode, or reload the page to be asked again.', rate_limited: 'Claude says this is too many messages for now. Wait a few minutes and try again.' }[e?.code] ?? `Something went wrong. ${e?.message ?? ''}`;
    }
    // The office was reset while this one was on its way.
    if (running.get(job.who) !== stop) return;
    running.delete(job.who);
    settle(job, p, text.trim(), stop.signal.aborted ? '' : trouble, stop.signal.aborted);
    turn();
  }

  async function think(job, p, show, signal) {
    const past = (s.chats[p.id] ?? []).filter((l) => l.kind !== 'trouble').slice(-13, -1).map((l) => `${l.who === 'you' ? 'Them' : l.who === p.id ? 'You' : person(l.who)?.name ?? l.who}: ${l.text}`).join('\n\n');
    const ask = `${briefing(p)}\n\n${past && job.kind !== 'standup' ? `# The chat so far\n\n${past}\n\n` : ''}# The message to answer now\n\n${job.text}\n\nReply with your answer only.`;
    const options = { onText: (t) => show(t.text ?? ''), signal, cache: false };
    if (p.web && search) options.webSearch = true;
    const got = await sample(ask, options);
    const links = (got.sources ?? []).filter((x) => /^https?:\/\//.test(x.url)).slice(0, 6);
    return links.length ? `${got.text}\n\n**Found at**\n${links.map((x) => `- [${(x.title || x.url).replace(/[[\]]/g, '')}](${x.url})`).join('\n')}` : got.text;
  }

  // Who they are and how the office works. The same words as office/prompt.blood, without the files.
  function briefing(p) {
    const boss = s.settings.boss || 'the person who runs the office', others = s.team.filter((q) => q.id !== p.id);
    const mine = s.skills.filter((k) => p.skills.includes(k.id));
    return [
      `You are ${p.name}, ${p.role} in a small office. ${p.persona}`,
      `# How this office works\n\nYou are talking with ${boss}, who sees you at your desk in a 3D office and reads your replies in a chat panel. Talk like a co-worker, not a manual: plain words, short paragraphs, and only as long as the question needs. Stay in character without acting it out. No stage directions. If you are unsure, say so. Never say you did, read or tested something unless you did.`,
      `You cannot open or make files. Ask for the text if you need to see something, and put what you make in your reply.${p.web && search ? ' You can search the web.' : ''}`,
      s.settings.notice && `# On the notice board\n\n${boss} wrote this for the whole team. Keep to it.\n\n${s.settings.notice}`,
      others.length ? `# Your teammates\n\n${others.map((q) => `- @${q.id}: ${q.name}, ${q.role}. ${q.about}`).join('\n')}\n\nTo hand a teammate a piece of work, end your reply with a line that starts with their @id, like this:\n\n@${others[0].id}: what you need, with everything they need to know\n\nThey cannot see this chat, so put the facts in the line itself. Hand over only work that suits them better than you, to at most ${LIMIT} people. Their answers come back to you before you finish. When you mention a teammate, use their name or "they".` : '',
      mine.length ? `# Your skills\n\nUse the one that fits. Do not mention that you have a skill file.\n\n${mine.map((k) => `## ${k.name}\n\n${k.body}`).join('\n\n')}` : '',
    ].filter(Boolean).join('\n\n');
  }

  async function practise(job, p, show, signal) {
    let text = { standup: `${p.name} here, ready to go.`, handoff: 'Got it, thanks for passing this over.', wrap: "The others have answered, so that's everything from us." }[job.kind]
      ?? `Hi, ${p.name} here. My role: ${p.role.toLowerCase()}. What I do: ${p.about.toLowerCase()}`;
    text += "\n\nThis is practice mode: I'm following a script, not thinking. In the version you download, I answer with Claude or ChatGPT.";
    const other = s.team.find((q) => q.id !== p.id);
    if (job.kind === 'ask' && p.id === 'marlo' && other) text += `\n\nHere's how passing work along looks.\n\n@${other.id}: say hello and tell us what you do.`;
    await wait(900);
    let so = '';
    for (const word of text.split(/(?<= )/)) { if (signal.aborted) break; so += word; show(so); await wait(45); }
    return so;
  }

  function handoffs(text, from) {
    const out = [];
    let fenced = false;
    for (const line of text.split('\n')) {
      if (/^\s*```/.test(line)) fenced = !fenced;
      const m = !fenced && line.match(/^\s*(?:[-*]\s+)?\**@([^:*]+?)\**\s*:\**\s*(.+)$/), tag = m && m[1].trim().toLowerCase();
      const to = m && s.team.find((p) => p.id !== from && (p.id === tag || p.name.toLowerCase() === tag));
      if (to && out.length < LIMIT && !out.some((h) => h.to === to.id)) out.push({ to: to.id, ask: m[2].trim() });
    }
    return out;
  }

  function settle(job, p, text, trouble, stopped) {
    const st = status(job.who), chat = job.kind === 'standup' ? 'all' : job.who;
    st.draft = '';
    if (!person(job.who)) { missed(job); return; }
    if (text) say(chat, job.who, text, 'say');
    if (trouble) say(chat, job.who, trouble, 'trouble');
    if (stopped && !text) say(chat, job.who, 'Stopped.', 'trouble');
    if (job.kind === 'ask' && !stopped && !trouble) {
      const given = handoffs(text, job.who), cost = given.reduce((n, h) => n + costs(h.to), 0);
      if (!fits(cost && cost + costs(job.who))) {
        trouble = `I did not pass this on. ${overLimit()}`;
        say(chat, job.who, trouble, 'trouble');
      } else if (given.length) {
        const round = { id: ++next, owner: job.who, left: given.length, answers: [] };
        rounds.push(round);
        for (const h of given) {
          say(h.to, job.who, `${p.name} asked: ${h.ask}`, 'ask');
          tell({ kind: 'visit', who: job.who, to: h.to });
          queue(h.to, `${p.name} (${p.role}) asks you: ${h.ask}\n\nReply to ${p.name}. Keep it to what they asked for. You cannot pass this on to anyone else.`, 'handoff', round);
        }
      }
    }
    if (job.kind === 'handoff') answered(job, p.name, text || trouble || 'No answer: they were stopped.');
    if (job.kind === 'standup') spoke();
    const more = waiting.some((j) => j.who === job.who);
    doing(job.who, more ? THINKING : trouble ? STUCK : stopped || job.kind === 'standup' || job.kind === 'handoff' ? IDLE : READY);
  }

  // The meeting is over once nobody still has to speak.
  function spoke() {
    if (!s.meeting || waiting.some((j) => j.kind === 'standup') || running.size) return;
    s.meeting = false;
    tell({ kind: 'meet', on: false });
  }

  // A job that nobody will do any more, because the person was fired.
  function missed(job) {
    const name = s.bench.find((q) => q.id === job.who)?.name ?? job.who;
    if (job.kind === 'handoff') answered(job, name, `No answer: ${name} no longer works here.`);
    if (job.kind === 'standup') spoke();
  }

  function answered(job, name, answer) {
    const r = job.round;
    if (!rounds.includes(r)) return;
    say(r.owner, job.who, answer, 'team');
    tell({ kind: 'visit', who: job.who, to: r.owner });
    r.answers.push(`${name} says:\n${answer}`);
    if (--r.left > 0) return;
    rounds.splice(rounds.indexOf(r), 1);
    if (person(r.owner)) queue(r.owner, `Your teammates have answered.\n\n${r.answers.join('\n\n')}\n\nNow finish your reply to the person who asked. Give them the result, say who did what, and point out anything your teammates disagreed on or could not check. Do not hand out more work.`, 'wrap');
  }

  // Stops everything. Answers still on their way are thrown away.
  function downTools() {
    waiting.length = rounds.length = 0;
    const busy = [...running.values()];
    running.clear();
    for (const stop of busy) stop.abort();
    if (s.meeting) { s.meeting = false; tell({ kind: 'meet', on: false }); }
    for (const id of Object.keys(s.status)) { s.status[id].draft = ''; doing(id, IDLE); }
  }

  // Swaps parts of the office for `other` and returns what was there.
  function swap(parts, other) {
    const was = {};
    for (const key of parts.flatMap((p) => PARTS[p])) { was[key] = s[key]; s[key] = other[key]; }
    return was;
  }

  const slug = (t) => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const changed = () => { keep(); tell({ kind: 'team' }); return ''; };

  // Each call returns what went wrong, or nothing.
  const calls = {
    say({ to, text }) {
      const words = text.trim();
      if (to !== 'all' && !words) return 'Write something first.';
      if (words.length > 20000) return 'That message is too long for the preview.';
      if (to !== 'all') {
        if (!person(to)) return 'Nobody here by that name.';
        if (!fits(costs(to))) return overLimit();
        say(to, 'you', words, 'say');
        queue(to, words, 'ask');
        return '';
      }
      if (s.meeting) return 'The team is still answering the last question.';
      if (!s.team.length) return 'Hire someone first.';
      if (!fits(s.team.reduce((n, p) => n + costs(p.id), 0))) return overLimit();
      say('all', 'you', words || 'What is everyone up to?', 'say');
      s.meeting = true;
      tell({ kind: 'meet', on: true });
      const topic = words || 'What are you ready to help with today, and what do you need to get going?';
      for (const p of [...s.team]) queue(p.id, `Everyone is standing round the meeting table. The question for the whole team is: ${topic}\n\nAnswer for yourself only, in three sentences or fewer. No greeting, no handing over work.`, 'standup');
      return '';
    },
    stop({ who }) {
      for (let i = waiting.length - 1; i >= 0; i--) if (waiting[i].who === who && waiting[i].kind === 'ask') waiting.splice(i, 1);
      running.get(who)?.abort();
      return '';
    },
    fresh({ who }) { delete s.chats[who]; tell({ kind: 'cleared', who }); keep(); return ''; },
    seen({ who }) { if (status(who).doing >= READY) doing(who, IDLE); return ''; },
    hire({ person: p, replacing }) {
      const id = replacing ? p.id : slug(p.name) || `mate-${Date.now() % 1e6}`;
      if (!p.name.trim()) return 'Give them a name.';
      if (id === 'all' || id === 'you') return 'That name is taken by the office itself. Pick another.';
      if (!replacing && person(id)) return `There is already someone called ${p.name}. Pick another name.`;
      const taken = new Set(s.team.filter((q) => q.id !== id).map((q) => q.desk));
      let desk = p.desk;
      if (!(desk >= 0 && desk < 12) || taken.has(desk)) desk = [...Array(12).keys()].find((d) => !taken.has(d));
      if (desk === undefined) return 'All twelve desks are taken. Someone has to leave first.';
      const one = { ...p, id, desk, access: 'talk' };
      s.team = [...s.team.filter((q) => q.id !== id), one];
      s.bench = s.bench.filter((q) => q.id !== id);
      const back = s.log.some((e) => e.kind === 'fired' && e.who === id);
      record(replacing ? 'changed' : 'hired', id, replacing ? `${one.name}'s details were changed.` : back ? `${one.name} was hired back. Job: ${one.role}.` : `${one.name} joined the office. Job: ${one.role}.`);
      return changed();
    },
    fire({ who, why }) {
      const p = person(who);
      if (!p) return 'Nobody here by that name.';
      s.team = s.team.filter((q) => q !== p);
      s.bench = [...s.bench, p];
      record('fired', who, `${p.name} was fired. Job: ${p.role}.`, (why ?? '').trim());
      running.get(who)?.abort();
      const theirs = waiting.filter((j) => j.who === who);
      waiting.splice(0, waiting.length, ...waiting.filter((j) => j.who !== who));
      theirs.forEach(missed);
      for (let i = rounds.length - 1; i >= 0; i--) if (rounds[i].owner === who) rounds.splice(i, 1);
      status(who).doing = IDLE;
      return changed();
    },
    reset({ parts, word }) {
      const want = Object.keys(PARTS).filter((p) => parts.includes(p));
      if (!want.length) return 'Choose what to reset first.';
      if (word.trim().toLowerCase() !== 'reset') return 'Type the word reset first.';
      downTools();
      const was = swap(want, { ...fresh(), ...structuredClone(first) });
      record('reset', '', `The office was reset: ${want.map((p) => WORDS[p]).join(', ')}.`);
      s.undo = { at: s.log.at(-1).at, parts: want, was };
      return changed();
    },
    undo() {
      if (!s.undo) return 'There is no reset to undo.';
      downTools();
      const { parts, was } = s.undo;
      swap(parts, was);
      s.undo = null;
      record('undo', '', `The reset was undone: ${parts.map((p) => WORDS[p]).join(', ')}.`);
      return changed();
    },
    teach(k) {
      const id = slug(k.name) || `skill-${Date.now() % 1000}`;
      if (!k.name.trim() || !k.body.trim()) return 'Give the skill a name and say how it is done.';
      if (s.skills.some((x) => x.id === id)) return 'There is already a skill with that name.';
      s.skills = [...s.skills, { ...k, id }];
      record('skill', '', `New skill: ${k.name}.`);
      return changed();
    },
    settings(m) {
      if (m.notice !== s.settings.notice) record('notice', '', m.notice ? 'A new notice went up.' : 'The notice was taken down.');
      s.settings = m;
      return changed();
    },
    check: () => { tell({ kind: 'team' }); return ''; },
  };

  window.fetch = async (url, options) => {
    if (typeof url !== 'string' || !url.startsWith('/api/')) return web(url, options);
    await opened;
    const name = url.slice(5);
    if (name === 'state') return new Response(JSON.stringify(view()), { headers: { 'Content-Type': 'application/json' } });
    const wrong = calls[name] ? calls[name](JSON.parse(options?.body || '{}')) : 'That is only in the version you download.';
    return new Response(wrong || null, { status: wrong ? 400 : 204 });
  };
  window.EventSource = class { constructor() { feeds.add(this); opened.then(() => this.onopen?.()); } close() { feeds.delete(this); } };
})();
