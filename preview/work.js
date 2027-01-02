// The team at work by itself, the checks by a colleague, and the breaks: the same rules as in
// office/run.blood, for the office that runs in the page.
window.makeRun = (office, { tell, tellPlan, tellRunSaved, person, brain, costs, fits, overLimit, say, queue, mark, busy, askedAbout, startTodos, stopTodos, record, saw, rest }) => {
  const TRIES = 2, FAILS = 3, GUESS = 10 * 6e4;
  const run = () => office.s.run, one = (id) => office.s.plan.find((t) => t.id === id), boss = () => office.s.settings.boss || 'the person who runs the office';
  const tellRun = () => { tell({ kind: 'run', run: run() }); tellRunSaved(); };
  const tellBreaks = () => tell({ kind: 'breaks', breaks: office.s.breaks, gauges: [] });
  const rests = (p) => office.s.breaks.some((b) => b.brain === brain(p));
  let due = false;

  const change = {
    start({ most, checker, lead }) {
      if (run().on) return 'The team is at it already.';
      if (!(most > 0 && most <= 200)) return 'Choose between 1 and 200 answers.';
      if (checker && !person(checker)) return 'Whoever should check is not here any more. Choose someone else.';
      if (lead && !person(lead)) return 'Whoever should hand out the cards is not here any more.';
      const open = office.s.plan.filter((t) => t.state === 'todo');
      if (!open.length) return 'There is no card to start. Write one first.';
      if (!lead && !open.some((t) => person(t.who))) return 'There is no name on any card. Say who does it, or let someone hand them out.';
      for (const t of open) Object.assign(t, { tries: 0, skip: false });
      office.s.run = { on: true, began: Date.now(), ended: 0, most, used: 0, checker, lead, last: false, did: 0, back: 0, fails: 0, why: '', said: '' };
      tellPlan(); tellRun(); drive();
      return '';
    },
    last() { if (run().on) { run().last = true; tellRun(); drive(); } return ''; },
    halt() { if (run().on) { end('you'); stopTodos(office.s.plan.filter((t) => t.state === 'doing')); } return ''; },
    clear() { if (!run().on) { run().why = ''; tellRun(); } return ''; },
    wake() { office.s.breaks = []; tellBreaks(); rest(); drive(); return ''; },
  };

  function inTurn() {
    const d = new Date(), today = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5), rank = (t) => (t.urgent ? 0 : t.due && t.due <= today ? 1 : 2);
    return office.s.plan.filter((t) => t.state === 'todo' && !t.skip && !(t.tries >= TRIES)).map((t, n) => [rank(t), n, t]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
  }

  // Gives everyone who is free their next card, and ends the run when nothing is left.
  function drive() {
    const r = run();
    if (!r.on || office.s.meeting) return;
    if (r.fails >= FAILS) windDown('failed', r.said);
    let waits = false, full = false;
    if (!r.last) {
      for (const t of inTurn()) {
        const p = person(t.who || r.lead);
        if (!p) continue;
        if (askedAbout(p.id) || rests(p) || busy(p.id)) { waits = true; continue; }
        if (r.used + office.cardsWaiting() >= r.most) { full = true; break; }
        const open = !t.who, tries = t.tries;
        t.who = p.id;
        const wrong = startTodos([t.id], open);
        if (wrong) { windDown('limit', wrong); break; }
        Object.assign(t, { checker: r.checker, tries });
        tellPlan();
      }
    }
    if (office.s.plan.some((t) => t.state === 'doing')) return;
    if (r.last) end(r.why || 'you', r.why ? r.said : ''); else if (full) end('full'); else if (!waits) end('done');
  }
  // Starts nothing new any more. The run ends when everyone has finished what they have.
  function windDown(why, said) { if (!run().last) { Object.assign(run(), { last: true, why, said }); tellRun(); } }
  // Once the answer that is just coming in has been dealt with.
  const soon = () => { if (due) return; due = true; setTimeout(() => { due = false; drive(); }, 60); };

  function end(why, said = '') {
    const r = run();
    if (!r.on) return;
    Object.assign(r, { on: false, ended: Date.now(), why, said });
    tellRun();
    record('run', '', `The team worked through the board by itself: ${r.did} ${r.did === 1 ? 'card' : 'cards'} finished, ${r.used} ${r.used === 1 ? 'answer' : 'answers'}`);
  }

  const counted = (todo) => { if (run().on && todo) { run().used += 1; tellRun(); } };

  function failed(id, why) {
    const t = one(id);
    if (t) Object.assign(t, { trouble: why, tries: (t.tries || 0) + 1 });
    mark(id, 'todo');
    if (run().on) { run().said = why; run().fails += 1; tellRun(); }
  }

  function handOver(t, verdict, fine, checker = t.checker) {
    Object.assign(t, { verdict, fine, checker });
    if (run().on) { run().did += 1; tellRun(); }
    mark(t.id, 'ready');
  }

  // Finished work goes to the one who checks, or to you. Says whether it is being checked.
  function handIn(id, p) {
    const t = one(id);
    if (!t) return false;
    if (run().on) run().fails = 0;
    // An intern's work goes to their mentor, whoever checks the rest.
    if (p.mentor && person(p.mentor)) t.checker = p.mentor;
    if (!t.checker || t.checker === p.id) { handOver(t, t.verdict || '', !!t.fine); return false; }
    const c = person(t.checker);
    if (!c) { handOver(t, 'Whoever should check this is not here any more.', false, ''); return false; }
    if (!fits(costs(c.id))) { handOver(t, overLimit(), false, ''); return false; }
    const words = (office.s.chats[t.who] ?? []).filter((l) => l.who === t.who && l.kind === 'say' && l.at >= (t.began || 0)), files = [...new Set(words.flatMap((l) => (l.files ?? []).filter((f) => f.act !== 'given').map((f) => f.path)))];
    say(c.id, p.id, `${p.name} asked: Please check this before ${boss()} sees it.\n\n${t.text}`, 'ask');
    tell({ kind: 'visit', who: p.id, to: c.id });
    queue(c.id, checkText(p, t.text, words.at(-1)?.text.slice(0, 14000) ?? '', files, t.again ? t.verdict : ''), 'check', id);
    return true;
  }

  const checkText = (p, ask, answer, files, before) => `${p.name} (${p.role}) has done a job for ${boss()}. You check it before ${boss()} sees it.\n\n# The job\n\n${ask}\n\n# What ${p.name} gave\n\n${answer || 'Nothing in words.'}\n\n${files.length ? `Files that came with it: ${files.join(', ')}. You cannot open files here, so say that you have not seen them.\n\n` : ''}${before ? `# What you said last time\n\n${before}\n\nSee whether that is right now. Raise something new only if it is a real mistake.\n\n` : ''}# Your check\n\nLook for what would cost or embarrass ${boss()}: something asked for that is missing, a number that does not add up, a fact without a source, a claim that the files do not bear out. Work it out again yourself where you can, and trust nothing because it sounds good. Taste is no reason to send work back. Do not repair it.\n\nBegin your answer with one of these two lines, and nothing before it:\n@fine\n@again: what has to change, in one to three sentences\n\nAfter that line, say in 80 words at most what you checked and how, and what you could not check. If you could not check something that matters, it is not fine.`;

  // A check that does not say plainly that the work is fine never counts as fine.
  function verdictIn(text) {
    let how = '';
    const rest = [];
    for (const raw of text.split('\n')) {
      const m = !how && raw.replace(/[*`]/g, '').trim().match(/^@(fine|again)[\s:.,]*(.*)$/i);
      if (m) { how = m[1].toLowerCase(); if (m[2]) rest.push(m[2]); } else rest.push(raw);
    }
    return { how, words: rest.join('\n').trim() };
  }
  const plainVerdict = (text) => { const { how, words } = verdictIn(text); return `${{ fine: 'Checked, and it is fine.', again: 'Checked, and it is not right yet.' }[how] ?? 'Checked, but I cannot say that it is fine.'}\n\n${words}`.trim(); };

  // Somebody has checked a card. Work is sent back once, and after that it is for you to decide.
  function checked(job, text, bad) {
    const t = one(job.round);
    if (!t || t.state !== 'doing') return;
    const name = person(job.who)?.name ?? 'The one who should check', { how, words } = verdictIn(text), p = person(t.who);
    if (bad || (!words && how !== 'fine')) handOver(t, bad ? `${name} could not do it. ${bad}` : `${name} gave no answer.`, false, '');
    else {
      say(t.who, job.who, plainVerdict(text), 'team');
      tell({ kind: 'visit', who: job.who, to: t.who });
      if (how === 'again' && !t.again && p && fits(costs(p.id))) {
        Object.assign(t, { again: 1, verdict: words, fine: false });
        if (run().on) { run().back += 1; tellRun(); }
        queue(p.id, `${name} has checked your work before ${boss()} sees it, and it is not right yet:\n\n${words}\n\nPut it right and give the whole result again, not only what changed. If ${name} is mistaken, keep it as it was, and say in one sentence why. Do not mention the check apart from that.`, 'ask', t.id);
        tellPlan();
        return;
      }
      handOver(t, words, how === 'fine');
    }
    saw(t.who);
  }

  // The same as check_script in office/run.blood.
  function script(job) {
    const t = one(job.round), last = 'This is practice mode, so I have not really looked. In the version you download, Claude or ChatGPT does.';
    return t && !t.again && ++times % 3 === 2 ? `@again: The day is missing, and that is the first thing people look for.\n\n${last}` : `@fine\n\nI read what ${person(t?.who)?.name ?? 'they'} gave, next to what you asked for. ${last}`;
  }
  let times = 0;

  // You asked for a check yourself.
  function check(ids, who) {
    const t = office.s.plan.find((x) => ids.includes(x.id)), c = person(who), p = person(t?.who);
    if (!c) return 'Nobody here by that name.';
    if (!t) return 'That job is not on the list any more.';
    if (!p) return 'Whoever made this is not here any more.';
    if (t.state !== 'ready') return 'There is nothing finished on this card to check.';
    if (c === p) return 'Nobody checks their own work. Choose someone else.';
    if (!fits(costs(who))) return overLimit();
    Object.assign(t, { checker: who, verdict: '', fine: false, again: 0 });
    mark(t.id, 'doing');
    handIn(t.id, p);
    return '';
  }

  // Claude does not say here how long the wait is, so the office tries again after ten minutes.
  function pause(who, said) {
    office.s.breaks = [...office.s.breaks.filter((b) => b.brain !== who), { brain: who, until: Date.now() + GUESS, sure: false, said, over: false }];
    tellBreaks();
  }
  setInterval(() => {
    const over = office.s?.breaks?.filter((b) => !b.over && Date.now() >= b.until) ?? [];
    if (!over.length) return;
    if (office.s.settings.resume) { change.wake(); return; }
    for (const b of over) b.over = true;
    tellBreaks();
  }, 5000);

  return { change: (m) => change[m.act]?.(m) ?? 'The office does not know how to do that.', drive: soon, counted, failed, handIn, checked, script, check, rests, pause, plainVerdict, end };
};
