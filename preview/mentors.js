// Interns in the office that runs in the page: the same rules and words as office/interns.blood.
window.makeInterns = (office, { person }) => {
  const DESKS = 12, team = () => office.s.team, internOf = (id) => team().find((p) => p.mentor === id);

  // Why `c` cannot be an intern of the mentor they name, or nothing.
  function trouble(c) {
    if (!c.mentor) return '';
    const boss = person(c.mentor), other = internOf(c.mentor);
    if (!boss) return 'Whoever should look after them is not here any more.';
    if (boss.id === c.id) return 'Nobody can be their own intern.';
    if (boss.mentor) return `${boss.name} is an intern, and an intern cannot have one.`;
    if (internOf(c.id)) return `${c.name} has an intern, so they cannot be one.`;
    return other && other.id !== c.id ? `${boss.name} has an intern already: ${other.name}.` : '';
  }
  // Two devices can disagree. Whoever names a mentor that they cannot have is an ordinary co-worker.
  function settle() {
    const had = new Set();
    for (const p of team()) {
      if (!p.mentor) continue;
      const boss = person(p.mentor);
      if (!boss || boss === p || boss.mentor || had.has(p.mentor)) p.mentor = ''; else had.add(p.mentor);
    }
  }
  // An intern works for their mentor and for nobody else, and turns to nobody else.
  const canAsk = (c, t) => t.id !== c.id && (t.mentor ? t.mentor === c.id : !c.mentor || c.mentor === t.id);
  const mayAsk = (c) => !c.mentor && team().length < DESKS && !internOf(c.id) && !office.s.log.some((e) => e.kind === 'nointern' && e.who === c.id) && !(office.s.chats[c.id] ?? []).some((l) => l.wants);

  function text(c, boss, asks) {
    const m = c.mentor && person(c.mentor), n = internOf(c.id);
    if (m) return `# You are an intern\n\n${m.name} (@${m.id}) is your mentor. You do small, clear jobs for ${m.name} and for ${boss}. Do exactly what was asked, and keep it short. If something is not clear, take the simplest reading and say in one line what you took it to mean. Never guess a figure, a name or a date: write "I do not know" instead. If a job is too big for you, say so and do the first part. You are here to learn, so be curious, not shy.`;
    if (n) return `# Your intern\n\n${n.name} (@${n.id}) is your intern, quick and willing, but not as able as you are. Give them small jobs with one right answer: gather, sort, tidy up, count, a first draft, a check for typing mistakes. Say exactly what you want back. Keep for yourself whatever needs judgement. Check what they give you before you use it: you answer for it. Do small things yourself when that is quicker than explaining them.`;
    return asks && mayAsk(c) && `# An intern\n\nInterns do small routine jobs, such as sorting, tidying up, gathering and first drafts. If that kind of work keeps coming back to you and gets in the way of your real work, you may ask ${boss} for one: end your reply with one line that starts with @intern: and what they would do for you. It is rare. Never do it in your first answers, and never in place of doing what was asked.`;
  }

  // Takes the line that asks for an intern out of a reply.
  function wishIn(reply) {
    let wish = '', fenced = false, taken = false;
    const kept = reply.split('\n').filter((line) => {
      if (/^\s*```/.test(line)) fenced = !fenced;
      const m = !fenced && line.match(/^[\s*`-]*@intern\s*:\**\s*(.+?)[*`]*$/i);
      if (m) { taken = true; wish ||= m[1].replace(/\s+/g, ' ').trim().slice(0, 300); }
      return !m;
    });
    return { text: taken ? kept.join('\n').trim() : reply, wish };
  }

  // What the office log says when somebody starts, or starts again.
  const started = (one, back, was) => (one.mentor ? `${one.name} ${back ? 'is back' : 'started'} as ${person(one.mentor).name}'s intern.` : was ? `${one.name} was taken on for good. Job: ${one.role}.` : '');
  // What a script shows somebody who has an intern, or could do with one.
  const script = (p, asked) => { const n = internOf(p.id); return n ? `\n\nHere's how a small job for an intern looks.\n\n@${n.id}: say hello and tell us what you do.` : /\b(every|each) (day|week|month)\b/i.test(asked) ? '\n\n@intern: The routine part of jobs that keep coming back, like this one.' : ''; };

  return { internOf, trouble, settle, canAsk, mayAsk, text, wishIn, started, script };
};
