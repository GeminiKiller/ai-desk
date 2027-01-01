// The filing cabinet and the notebooks of the preview, done by the page itself. They answer the same
// calls as office/papers.blood and office/notebook.blood. Nothing here touches the computer: what the
// team makes stays in this browser, and what you hand over stays until you reload the page.
window.makePapers = (office, { tell, keep, person, status }) => {
  const LINES = 40, NOTE = 300, TEAM = 'all', WAITING = 5, TEXT = 60000, BIG = 25_000_000;
  const copies = new Map(), name = (path) => path.split('/').at(-1);
  const all = () => (office.s.papers ??= []), books = () => (office.s.notebooks ??= {});
  const find = (path) => all().find((p) => p.path === path);
  const text = (path) => { const v = find(path)?.all.at(-1); return v?.text ?? ''; };

  function add(path, who, act, body) {
    const size = typeof body === 'string' ? new Blob([body]).size : body.size, id = office.id(), v = { id, at: Date.now(), who, act, size, kept: true, stamp: 0 };
    if (typeof body === 'string' && body.length <= TEXT) v.text = body;
    copies.set(id, body);
    let p = find(path);
    if (!p) all().push(p = { path, all: [], fresh: false });
    p.all = [...p.all, v].slice(-12);
    p.fresh = who !== 'you';
    if (all().length > 60) all().shift();
    tell({ kind: 'papers', papers: cards() });
    keep();
  }
  const cards = () => all().map(({ path, all: v, fresh }) => { const { id, at, who, act, size, kept } = v.at(-1); return { path, id, at, who, act, size, kept, fresh, n: v.length }; });
  // What was only in the memory of the page is gone after a reload.
  const settle = () => { office.s.papers = all().map((p) => ({ ...p, all: p.all.filter((v) => v.text !== undefined) })).filter((p) => p.all.length); };

  // The files in a reply: a line with `@file: name`, and then the content between two lines of ```.
  const FILE = /^[\s*`]*@file:\s*[`*]*([\w .()&-]{1,80}?\.[a-z0-9]{1,8})[`*]*\s*\n+(`{3,})[^\n]*\n([\s\S]*?)\n?^\2[ \t]*$\n?/gim;
  function take(who, reply) {
    const files = [], noted = [];
    let lesson = '';
    let rest = reply.replace(FILE, (_, raw, __, body) => {
      const path = raw.trim(), old = find(path);
      if (files.length < 6) { add(path, who, old ? 'changed' : 'made', body); files.push({ path, act: old ? 'changed' : 'made' }); }
      return '';
    });
    rest = rest.split('\n').filter((line) => {
      const m = line.match(/^[\s*`-]*@notebook\s*(\d*)\s*:\**\s*(.+?)[*`]*$/i);
      if (m && noted.length < 3 && write(who, Number(m[1]), m[2])) noted.push(m[2].slice(0, NOTE));
      const l = line.match(/^[\s*`-]*@lesson\s*:\**\s*(.+?)[*`]*$/i);
      if (l) lesson ||= l[1].replace(/\s+/g, ' ').trim().slice(0, NOTE);
      return !/^[\s*`-]*@(notebook|lesson)\b/i.test(line);
    }).join('\n').trim();
    return { text: rest, files, noted, lesson };
  }
  // What to show while a reply is still coming in.
  const draft = (reply) => reply.replace(FILE, '').replace(/^[\s*`]*@file:[ \t]*([^\n]*)[\s\S]*$/im, (_, n) => `\n\n_Writing ${n.replace(/[`*]/g, '') || 'a file'}_`);

  const counted = (who) => (books()[who] ?? []).filter((n) => !n.waits);
  const knows = (who, words) => [who, TEAM].some((b) => (books()[b] ?? []).some((n) => n.text.toLowerCase() === words.toLowerCase()));
  // Keeps a lesson ready for your answer, and returns its number.
  function suggest(who, words) {
    if (!words || knows(who, words)) return 0;
    const notes = (books()[who] ??= []), old = notes.filter((n) => n.waits), id = office.id();
    if (old.length >= WAITING) notes.splice(notes.indexOf(old[0]), 1);
    notes.push({ id, text: words, at: Date.now(), by: '', lesson: true, waits: true });
    tellBook(who);
    return id;
  }

  const tellBook = (who) => { tell({ kind: 'book', who, notes: books()[who] }); keep(); };
  function write(who, at, raw, by = '') {
    const words = raw.replace(/\s+/g, ' ').trim().slice(0, NOTE), notes = (books()[who] ??= []);
    if (!words || knows(who, words)) return false;
    const seen = counted(who), old = seen[at - 1];
    if (old) Object.assign(old, { text: words, at: Date.now(), by }); else if (seen.length < LINES) notes.push({ id: office.id(), text: words, at: Date.now(), by }); else return false;
    tellBook(who);
    return true;
  }

  // The parts of the briefing about files and the notebook, as in office/prompt.blood.
  function briefing(p, boss, job) {
    const notes = counted(p.id), low = job.toLowerCase();
    const near = all().filter((f) => text(f.path) && (low.includes(name(f.path).toLowerCase()) || f.all.at(-1).who === p.id)).slice(-3);
    return [
      `# Files\n\nYou can make files that ${boss} can look at, print and save: a web page (.html, with its styles and scripts inside it), a table (.csv) or a text (.md or .txt). Write a line with @file: and the name, and right after it the whole content between two lines of \`\`\`, like this:\n\n@file: price-list.html\n\`\`\`\nthe whole content\n\`\`\`\n\nDo that when ${boss} asks for something to keep or to show to others. Say in a sentence or two what you made, and do not repeat what is in it. To change a file, write it again in full under the same name.${all().length ? `\n\nIn the filing cabinet now: ${all().map((f) => f.path).join(', ')}.` : ''}`,
      ...near.map((f) => `## ${f.path}, as it is now\n\n${text(f.path).slice(0, 20000)}`),
      `# Your notebook\n\n${notes.length ? `What ${boss} told you before. Use it without being asked, and do not mention the notebook.\n\n${notes.map((n, i) => `${i + 1}. ${n.text}`).join('\n')}` : 'It is still empty.'}\n\nWhen ${boss} tells you something that will still count in a later chat, write it down: end your reply with one line that starts with @notebook: and the fact in one short sentence. That is for how they like things done, facts about them and their business, and rules to keep to. To correct line 2, start it with @notebook 2: instead. Write down only what ${boss} said themselves in this chat. Leave out what is only about this one job, what is written down already, and anything private such as passwords, card numbers and health. Most replies need no such line. The office takes it out of your reply, so do not talk about it.\n\nWhen ${boss} corrects your work, or is not happy with it, put it right first. Then, if the same could go wrong another time, end your reply with one line that starts with @lesson: and one short rule that would have prevented it, such as: @lesson: Prices always include tax. Write it so that someone who never saw this chat can follow it, and no wider than what ${boss} said. ${boss} sees it under your reply and decides whether it is kept, so do not promise to remember it, and do not write the same thing in the notebook. One lesson at most, and none for what only matters this once.`,
    ];
  }

  // What everyone goes by, in the meeting room too.
  const ours = (boss) => (counted(TEAM).length ? `# What the whole team goes by\n\n${boss} said yes to each of these. Keep to them without being asked, and do not mention the list.\n\n${counted(TEAM).map((n) => `- ${n.text}`).join('\n')}` : '');

  const calls = {
    look: () => '',
    looked({ paths }) { let any = false; for (const p of all()) if (p.fresh && paths.includes(p.path)) { p.fresh = false; any = true; } if (any) { tell({ kind: 'papers', papers: cards() }); keep(); } return ''; },
    back({ path, version }) { const v = find(path)?.all.find((x) => x.id === version), body = v && (copies.get(v.id) ?? v.text); if (body === undefined) return 'There is no copy of that version.'; add(path, 'you', 'back', body); return ''; },
    note({ who, act, id, text: raw = '' }) {
      const p = who === TEAM ? { name: 'the team' } : person(who), notes = (books()[who] ??= []), n = notes.find((x) => x.id === id), words = raw.replace(/\s+/g, ' ').trim().slice(0, NOTE);
      const full = `${who === TEAM ? 'The notebook of the team' : `${p?.name}'s notebook`} is full. Cross something out first, or put it in the handbook${who === TEAM ? '' : ', which everyone reads'}.`;
      if (!p) return 'Nobody here by that name.';
      if (act !== 'add' && !n) return 'That line is not in the notebook any more.';
      if (['add', 'change'].includes(act) && !raw.trim()) return `Write down what ${p.name} should remember.`;
      if (act === 'add') { if (counted(who).length >= LINES) return full; write(who, 0, raw, 'you'); return ''; }
      if (act === 'keep') {
        if (!n.waits) return '';
        if (counted(who).length >= LINES) return full;
        Object.assign(n, { text: words || n.text, at: Date.now(), waits: false });
        office.record('lesson', who, `${p.name} learned: ${n.text}`);
        tellBook(who);
        return '';
      }
      if (act === 'share') {
        if (who === TEAM) return '';
        if (counted(TEAM).length >= LINES) return 'The notebook of the team is full. Cross something out first, or put it in the handbook.';
        const moved = { ...n, text: words || n.text, at: Date.now(), waits: false };
        books()[who] = notes.filter((x) => x !== n);
        if (!counted(TEAM).some((x) => x.text.toLowerCase() === moved.text.toLowerCase())) (books()[TEAM] ??= []).push(moved);
        if (n.waits) office.record('lesson', who, `${p.name} taught everyone: ${moved.text}`);
        tellBook(who);
        tellBook(TEAM);
        return '';
      }
      if (act === 'drop') books()[who] = notes.filter((x) => x !== n); else Object.assign(n, { text: words, at: Date.now(), by: 'you' });
      tellBook(who);
      return '';
    },
  };

  async function give(raw, file) {
    if (file.size > BIG) return ['That file is larger than 25 MB.', ''];
    const clean = raw.split(/[\\/]/).at(-1).replace(/[\x00-\x1f<>:"|?*]/g, ' ').trim() || 'file', dot = clean.lastIndexOf('.'), [stem, end] = dot > 0 ? [clean.slice(0, dot), clean.slice(dot)] : [clean, ''];
    let path = clean;
    for (let n = 2; find(path); n++) path = `${stem} ${n}${end}`;
    add(path, 'you', 'given', /\.(txt|md|csv|tsv|html?|json)$/i.test(path) && file.size < TEXT ? await file.text() : file);
    return ['', path];
  }

  // `/show/ticket/version/path`
  function show(url) {
    const [, , , version, ...rest] = url.split('?')[0].split('/'), p = find(rest.map(decodeURIComponent).join('/')), v = version === 'now' ? p?.all.at(-1) : p?.all.find((x) => x.id === Number(version));
    const body = v && (copies.get(v.id) ?? v.text);
    return body === undefined ? new Response('That file is not here.', { status: 404 }) : new Response(body);
  }

  return { cards, settle, take, draft, briefing, ours, suggest, calls, give, show, list: () => all().map((p) => ({ ...p, all: p.all.map(({ text: _, ...v }) => v) })), books };
};
