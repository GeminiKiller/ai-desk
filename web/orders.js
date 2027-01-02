// What someone means when they speak: a message for a co-worker, or something the office should
// open. It only reads text, so tests/orders.mjs can check it without a microphone.
//
// Speaking can never fire anyone, or reset or clear anything. Computers mishear, and those things
// need a click.

const plain = (t) => t.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/['’]/g, '');
const tokens = (t) => [...t.matchAll(/[\p{L}\p{N}\p{M}'’&-]+/gu)].map((m) => ({ word: plain(m[0]), end: m.index + m[0].length, at: m.index }));
const upper = (t) => t.slice(0, 1).toUpperCase() + t.slice(1);

// How a name sounds, roughly: "Marlo" and "Marlow", "Bex" and "Becks", "Iqbal" and "Ik ball" agree.
const sound = (t) => plain(t).replace(/[^a-z]/g, '')
  .replace(/x/g, 'ks').replace(/ck|q|c(?=[^eih]|$)/g, 'k').replace(/ph/g, 'f').replace(/z/g, 's').replace(/^wh/, 'w')
  .replace(/^[aeiouy]+/, 'a').replace(/(?<=.)[aeiouyhw]/g, '').replace(/(.)\1+/g, '$1');

// Words that sound like a name but usually start an ordinary sentence.
const COMMON = new Set('a all am an and any are as at auto be been but by can check could data date day did do does done draw find for from get give go got had has have he help her him his how i if in is it its lets like list look made make many may me men more most must my need new no not now of on one or our out over own pay pen plan please put read say see send set she should so some take tell ten than thank that the their them then there these they this those to too two up us use wait want was we well were what when where which who why will win with won would write yes yet you your'.split(' '));

// Who is meant by the words from `i` on. Gives the person and how many words the name took.
function named(words, i, team, sure) {
  let best = null;
  for (let n = 1; n <= 3 && i + n <= words.length; n++) {
    const said = words.slice(i, i + n).map((w) => w.word), whole = said.join(' '), joined = said.join('');
    for (const [p, called, past] of team.flatMap((p) => [[p, p.name, 0], ...(p.was ?? []).map((n) => [p, n, 0.1])])) {
      const name = plain(called).trim(), id = plain(p.id);
      let score = whole === name || joined === name.replace(/[^\p{L}\p{N}]/gu, '') || whole === id ? 4 : whole === plain(p.role) && sure ? 3 : 0;
      if (!score && (sure || !COMMON.has(said[0]))) {
        const key = sound(name);
        if (key.length > 1 && key === sound(joined) && Math.abs(joined.length - name.length) < 4) score = 1 + (joined[0] === name[0] ? 0.5 : 0) - Math.abs(joined.length - name.length) / 10;
      }
      if (score) score -= past;
      // Of two that fit equally well, neither is taken.
      if (score && (!best || score > best.score || (score === best.score && n > best.n))) best = { p, n, score, tie: false };
      else if (score && best.p !== p && score === best.score && n === best.n) best.tie = true;
    }
  }
  return best && !best.tie ? best : null;
}

const POLITE = /^(?:(?:um+|uh+|ok|okay|so|well|now|please|hey|hi|hello|can you|could you|would you|will you|i want to|i would like to|id like to|lets|let us)\b[\s,.]*)+/;
const TAIL = /[\s,]*(?:please|now|for me|thanks|thank you)?[\s.!?]*$/;
const STOP = /^(?:stop|cancel|never ?mind|forget it|be quiet|quiet|stop (?:listening|talking|reading)|thats (?:all|it)|(?:no )?thanks thats all|thank you thats all|goodbye|bye)$/;
const THINGS = [
  [/^(?:company )?(?:handbook|hand book)$/, 'book'], [/^(?:sops?|s o ps?|procedures?|standard operating procedures?)$/, 'book'],
  [/^(?:new|add) (?:sop|s o p|procedure)$/, 'sop'],
  [/^(?:(?:wall|office|team) )?(?:calendar|calender|schedule|planner)$/, 'calendar'],
  [/^(?:the )?(?:can ?ban|kan ?ban|kanbans?|con ?ban)(?: ?boards?)?$|^(?:task|job|work|card) ?boards?$/, 'kanban'],
  [/^(?:run|start|stop|work through) (?:the |our |my )?(?:(?:can|kan|con) ?ban )?(?:board|cards)$|^let (?:the team|them|everyone|everybody) (?:work|run)(?: through the board| by themselves| by itself)?$/, 'run'],
  [/^(?:walk|stroll|wander)(?: (?:around|about))?(?: (?:in |through |round )?(?:the |our |my )?office)?(?: myself)?$|^(?:go|going) for a (?:walk|stroll)$/, 'walk'], [/^(?:stop|finish|done) (?:walking|strolling)(?: (?:around|about))?$/, 'stay'],
  [/^(?:notice ?boards?|notices?|office log|log)$/, 'board'], [/^(?:voice settings?|voice)$/, 'voice'], [/^settings?$/, 'settings'], [/^(?:re)?decorat(?:e|ing|ions?)(?: (?:the|our|my) office)?$/, 'decorate'],
  [/^(?:(?:waiting|open|file) )?changes(?: (?:to|in) (?:the |our |my )?files?)?$|^what(?: i)?s? ?(?:waits|waiting)(?: for (?:me|my (?:yes|ok|approval)))?$|^approvals?$/, 'asks'],
  [/^(?:to[ -]?dos?(?:[ -]?list)?|action plan|job list|list of jobs|tasks?(?: list)?)$/, 'plan'],
  [/^(?:all )?(?:the )?(?:screens?|monitors?)(?: wall)?$|^wall of screens$|^every(?:one|body)s screens?$/, 'screens'], [/^(?:shared )?folder$/, 'folder'], [/^(?:all )?(?:shared )?(?:files|papers|documents)$|^(?:filing ?|file )?cabinet$/, 'files'],
  [/^(?:new )?job$/, 'job'], [/^(?:all )?names$|^(?:change|edit) (?:(?:all|the|our|my) )*names$/, 'names'], [/^(?:meeting ?room|meeting)$/, 'meet'],
];

// "Make the office modern", "switch to the neon look".
const LOOK = /^(?:make|turn|change|switch|set|paint|give)(?: (?:the|our|my|us|it|to))*(?: (?:office|room|look|style|design))?(?: (?:look|style))?(?: (?:to|into|in|a|an|the|more|look|like))* (tropical|modern|loft|industrial|brick|paper|japanese|neon)(?: (?:house|night|loft|look|style|office|one|design))*$/;
const LOOKS = { industrial: 'loft', brick: 'loft', japanese: 'paper' };
// "Save this as Word".
const SAVE = /^(?:save|download|export) (?:(?:this|that|it|the (?:last |newest )?(?:answer|file|page|text|table|notes))(?: answer| file| page| text| table)? )?(?:as|to|in|into) (?:a |an )?(?:microsoft )?(word|docx?|document|excel|spread ?sheet|power ?point|slides?|slide show)(?: (?:file|document|sheet|slides|deck|presentation|doc))?$/;
const MUSIC = /^(play|start|put on|turn on|stop|turn off|pause|switch off|switch on)(?: (?:the|some|our|a|bit|of))* (?:music|jukebox|song|tunes?)$/;

// "Play with Kopi", "feed the cat", "have someone play with the dog". A pet goes by its name or its kind.
const WITH_PET = [
  [/^(?:ask|get|have|let|send) (?:someone|somebody|anyone|anybody) (?:to )?(?:play with|look after|go to) (.+)$/, 'company'],
  [/^(?:play|be|go|sit) with (.+)$/, 'play'], [/^(?:stroke|pet|pat|cuddle) (.+)$/, 'stroke'], [/^(?:feed|give a treat to|treat) (.+)$/, 'treat'],
  [/^(?:throw (?:a|the) ball (?:for|to)|play (?:ball|fetch) with) (.+)$/, 'ball'],
  [/^(?:remove|give away|send away|get rid of|let go of) (.+)$|^let (.+) (?:go|leave)$/, 'remove'],
];
const INTERN = /^(?:get|hire|find|add|take on|give)(?: (?:me|us|a|an|another|the|new))* interns?(?: for (.+))?$/;

// `pets` are the animals in the office. `strict` is for speaking to someone in particular: there only plain requests to open something
// or to go to someone else count, and all the rest is for the person you are talking to.
export function order(said, team, { strict = false, pets = [] } = {}) {
  const text = said.replace(/\s+/g, ' ').trim();
  if (!text) return { do: 'nothing' };
  const low = plain(text).replace(TAIL, '').replace(/[,.!?]/g, '');
  if (STOP.test(low)) return { do: 'stop' };
  const core = low.replace(POLITE, '').trim();
  const asks = core.match(/^(open(?: up)?|show(?: me)?|go to|take me to|bring up|switch to|look at)\s+(.+)$/);
  const thing = (asks ? asks[2] : strict ? '' : core).replace(/^(?:the|our|my|a|an)\s+/, '');
  for (const [about, what] of THINGS) if (about.test(thing)) return { do: 'open', what };
  // "Show me Lola's screen".
  const whose = asks && thing.match(/^(.+?) ?(?:screen|laptop|monitor)$/), seen = whose && named(tokens(whose[1].replace(/s$/, '')), 0, team, true) || whose && named(tokens(whose[1]), 0, team, true);
  if (seen) return { do: 'watch', to: seen.p };
  if (/^(?:close|leave|go back|back)(?: (?:the|this))?(?: (?:chat|window|panel|to the office))?$/.test(core)) return { do: 'close' };
  const kept = core.match(SAVE);
  if (kept) return { do: 'save', what: /^(?:word|doc)/.test(kept[1]) ? 'docx' : /^(?:excel|spread)/.test(kept[1]) ? 'xlsx' : 'pptx' };
  const look = !strict && core.match(LOOK), tune = !strict && core.match(MUSIC);
  if (look) return { do: 'look', what: LOOKS[look[1]] ?? look[1] };
  if (tune) return { do: 'music', on: /^(?:play|start|put on|turn on|switch on)$/.test(tune[1]) };
  if (!strict && /^(?:add|hire|get|find) (?:(?:a|an|another|someone|somebody)\s?)?(?:new\s?)?(?:co ?-?workers?|colleagues?|person|people|staff|team member|employee)?$/.test(core) && !/^(?:get|find|add)$/.test(core)) return { do: 'open', what: 'hire' };
  if (!strict && /^(?:write|make|add|create) (?:a|an|another) (?:new )?(?:sop|s o p)$/.test(core)) return { do: 'open', what: 'sop' };

  for (const [about, what] of strict || !pets.length ? [] : WITH_PET) {
    const m = core.match(about), name = (m?.[1] ?? m?.[2] ?? '').replace(/^(?:the|our|my)\s+/, ''), said = tokens(name);
    const pet = said.length && named(said, 0, pets.map((p) => ({ id: `pet ${p.id}`, name: p.name, role: p.kind, pet: p })), true);
    if (pet && pet.n === said.length) return what === 'remove' ? { do: 'never', what: 'pet', to: pet.p.pet } : { do: 'pet', what, to: pet.p.pet };
  }
  const intern = !strict && core.match(INTERN);
  if (intern) {
    const of = intern[1] && named(tokens(intern[1].replace(/^(?:the|our|my)\s+/, '')), 0, team, true);
    if (!intern[1] || of) return { do: 'intern', to: of?.p };
  }

  const words = tokens(text);
  // "Rename Bex to Nina", "change Bex's name to Nina", "change the name of Bex".
  const other = !strict && text.replace(/[\s.!?]+$/, '').match(/\b(?:rename|change the name of) (.+?)(?: (?:to|into|as) (.+))?$|\bchange (.+?)(?:['\u2019]?s)? name(?: (?:to|into) (.+))?$/i);
  const whom = other && named(tokens((other[1] ?? other[3]).replace(/^(?:the|our|my) /i, '')), 0, team, true);
  if (whom) return { do: 'rename', to: whom.p, text: upper(other[2] ?? other[4] ?? '') };
  const rest = (n) => text.slice(words[n - 1]?.end ?? 0).replace(/^[\s,.:;!?-]+/, '');
  let i = 0;
  while (i < words.length && /^(um+|uh+|ok|okay|so|please)$/.test(words[i].word)) i++;
  const w = (n) => words[i + n]?.word ?? '';

  // Neither can it send an intern away.
  const leaves = !strict && core.match(/^(?:let (.+) go|end (.+?)s internship)$/), gone = leaves && named(tokens((leaves[1] ?? leaves[2]).replace(/^(?:the|our|my)\s+/, '')), 0, team, true);
  if (gone) return { do: 'never', what: 'fire', to: gone.p };
  if (/^(?:fire|dismiss|sack|reset|clear|delete|erase|wipe)$/.test(w(0)) && !strict) {
    const who = named(words, i + 1, team, true);
    if (/^(?:fire|dismiss|sack)$/.test(w(0)) && who && i + 1 + who.n === words.length) return { do: 'never', what: 'fire', to: who.p };
    if (/\b(?:office|everything|everyone|everybody|chats?|meeting ?room|handbook|team|sops?|log|notices?)$/.test(core)) return { do: 'never', what: 'reset' };
  }

  if (!strict) {
    const meeting = core.match(/^(?:call|start|hold|have|set up|begin|open|get|make)\s+(?:(?:a|an|the|another|our)\s+)?(?:team |quick |new )*meeting(?: room)?\b/);
    if (meeting) {
      const at = words.findIndex((x) => /^meeting(room)?$/.test(x.word)) + (words.some((x) => x.word === 'room') && /meeting room/.test(core) ? 2 : 1);
      return { do: 'meet', text: upper(rest(at).replace(/^(?:about|on|to discuss|to talk about|to decide|for|regarding)\s+/i, '')) };
    }
    if (/^(?:everyone|everybody|team)$/.test(w(0)) && words.length > i + 2) return { do: 'meet', text: upper(rest(i + 1)) };
  }

  // "Marlo, ...", "hey Marlo ...", "ask Marlo to ...", "talk to Marlo".
  const greet = /^(?:hey|hi|hello)$/.test(w(0)) ? 1 : 0;
  let from = i + greet, verb = '';
  const lead = words.slice(from, from + 3).map((x) => x.word).join(' ').match(/^(?:can i |i want to )?(ask|tell|(?:talk|speak|chat) (?:to|with)|go to|write to|message|call|open|get|switch to)(?= |$)/);
  if (lead) { verb = lead[1]; from += verb.split(' ').length; }
  if (/^(?:the|our|my)$/.test(words[from]?.word) && verb) from++;
  if (strict && (!verb || /^(?:ask|tell|call|get|message|write to|open)$/.test(verb))) return { do: 'say', text };
  const who = from < words.length ? named(words, from, team, !!verb || !!greet) : null;
  if (who) {
    const after = from + who.n;
    if (after >= words.length) return { do: 'talk', to: who.p, text: '' };
    if (strict) return { do: 'say', text };
    // "Marlo is late" talks about Marlo, not to them.
    if (!verb && !greet && /^(?:is|was|has|had|said|says|did|does|will|and|or|s)$/.test(words[after].word)) return { do: 'unsure', text };
    const job = rest(after).replace(verb === 'ask' || verb === 'get' ? /^(?:to|please)\s+/i : verb === 'tell' ? /^(?:to|that)\s+/i : /^(?:and (?:ask|tell) (?:them|him|her) (?:to|that)?)\s*/i, '');
    return { do: 'talk', to: who.p, text: upper(job) };
  }
  return { do: strict ? 'say' : 'unsure', text };
}

// Speech programs offer a few readings of what they heard. Takes the first one that makes sense.
// A question stays a question: "when do we open" is not for a co-worker called Wen.
export function best(readings, team, options) {
  const all = readings.map((r) => order(r, team, options)), first = all[0] ?? { do: 'nothing' };
  if (first.do !== 'unsure' || /^(?:when|what|who|why|how|where|which)\b/i.test(first.text)) return first;
  return all.find((o) => o.do === 'talk' || o.do === 'open') ?? first;
}
