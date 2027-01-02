// Speaking and listening. The browser turns speech into text and reads text aloud; the office only
// ever gets text. It listens after a press of a button and stops when you are quiet.
import { namesDialog } from './names.js';
import { savedByVoice } from './saveas.js';
import { el, icon, plain, withoutHandoffs } from './kit.js';
import { best } from './orders.js';
import { screenDialog } from './screens.js';

const Hearing = window.SpeechRecognition ?? window.webkitSpeechRecognition;
export const canHear = !!Hearing;
const canStay = canHear && 'processLocally' in Hearing.prototype;   // can work on this computer alone
const QUIET = 1800, FIRST = 9000, LONG = 900;

// `where` is `here` for this computer alone, `maker` for the browser's own service, or nothing
// until you have chosen.
const KEY = 'voice', START = { where: '', lang: '', send: true, back: true, again: false };
const load = () => { try { return { ...START, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { ...START }; } };
export const voice = load();
const keep = (change) => { Object.assign(voice, change); try { localStorage.setItem(KEY, JSON.stringify(voice)); } catch { /* private window */ } };
const language = () => voice.lang || navigator.language || 'en-US';

// Whether this computer can turn `lang` into text by itself, and how well: `dictation` for whole
// messages, or else `command` for short ones. Some programs with a browser inside crash on this
// question, so a mark is left while it is open, and whoever crashed is not asked again.
async function atHome(lang) {
  const no = { state: 'unavailable' }, mark = 'voice-asking';
  if (!canStay || !Hearing.available) return no;
  try { if (localStorage.getItem(mark)) return no; localStorage.setItem(mark, 'yes'); } catch { /* private window */ }
  let found = no;
  for (const quality of ['dictation', 'command']) {
    const state = await Hearing.available({ langs: [lang], processLocally: true, quality }).catch(() => 'unavailable');
    if (state !== 'unavailable') { found = { state, quality }; break; }
  }
  try { localStorage.removeItem(mark); } catch { /* private window */ }
  return found;
}

// Listening

let ear = null;

const TROUBLE = {
  'not-allowed': window.top === window ? 'The microphone is blocked for this page. Click the icon next to the address, allow the microphone, and try again.' : 'This page may not use the microphone here. Allow it when you are asked, or type instead.',
  'audio-capture': 'No microphone was found. Plug one in, or check the sound settings of this computer.',
  network: 'The browser could not reach its speech service. Check the internet connection, or try Chrome, Edge or Safari.',
  'service-not-allowed': 'This browser does not turn speech into text here. Have a look at the voice settings.',
  'language-not-supported': 'This browser does not know that language yet. Choose another one in the voice settings.',
};

// Listens once. `words` gets what was heard so far, `done` gets the readings of the whole, best
// first, or an empty list, and what went wrong, if anything did.
export function listen({ words, done, names = [], patience = FIRST }, plainly = false) {
  hush();
  stopListening();
  const r = new Hearing(), me = { stop: () => r.stop(), drop: () => finish([]) };
  let heard = [], timer = 0, over = false;
  const finish = (all, why = '') => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    if (ear === me) { ear = null; hears(false); }
    try { r.abort(); } catch { /* it had ended by itself */ }
    done(all, why);
  };
  const whole = () => {
    const first = heard.map((x) => x[0]).join(' ').replace(/\s+/g, ' ').trim();
    return !first ? [] : heard.length === 1 ? [...new Set(heard[0].map((t) => t.trim()).filter(Boolean))] : [first];
  };
  r.lang = language();
  r.interimResults = true;
  r.maxAlternatives = 4;
  // On Android each part comes with all the parts before it, so there it hears one sentence at a time.
  r.continuous = !/Android/.test(navigator.userAgent);
  if (voice.where === 'here') r.processLocally = true;
  if (voice.where === 'here' && !plainly && 'phrases' in r && window.SpeechRecognitionPhrase) {
    try { r.phrases = names.map((n) => new SpeechRecognitionPhrase(n, 3)); } catch { /* it guesses the names, then */ }
  }
  r.onresult = (e) => {
    heard = [...e.results].map((x) => [...x].map((a) => a.transcript));
    clearTimeout(timer);
    timer = setTimeout(() => { r.stop(); timer = setTimeout(() => finish(whole()), 1500); }, QUIET);
    words(whole()[0] ?? '');
  };
  r.onerror = (e) => {
    if (e.error === 'phrases-not-supported' && !plainly) { over = true; clearTimeout(timer); if (ear === me) ear = null; listen({ words, done, names, patience }, true); return; }
    if (e.error === 'no-speech' || e.error === 'aborted') return;
    finish([], TROUBLE[e.error] ?? 'The browser stopped listening. Please try again.');
  };
  r.onend = () => finish(whole());
  ear = me;
  hears(true);
  timer = setTimeout(() => finish([]), patience);
  // Nothing may leave this computer when you asked for that, so an older browser gets no second try.
  if (voice.where === 'here' && !canStay) { finish([], TROUBLE['service-not-allowed']); return; }
  try { r.start(); } catch { finish([], 'The browser did not start listening. Please try again.'); }
}

const hears = (on) => document.dispatchEvent(new CustomEvent('listening', { detail: on }));
export const listening = () => !!ear;
export const stopListening = () => ear?.drop();
export const doneTalking = () => ear?.stop();
document.addEventListener('visibilitychange', () => { if (document.hidden) stopListening(); });

// Reading aloud

const mouth = window.speechSynthesis;
mouth?.getVoices();   // the list comes later, so ask early
let turn = 0;

// Reads `text` in the voice of `p`, a sentence at a time, because some browsers give up on a long
// one. Prefers voices that live on this computer, so that replies do not travel to be read.
export function speak(p, text, then) {
  if (!mouth) return;
  hush();
  const mine = turn, said = plain(withoutHandoffs(text)), lang = language().slice(0, 2);
  const all = mouth.getVoices().filter((v) => v.lang.slice(0, 2).toLowerCase() === lang.toLowerCase()), local = all.filter((v) => v.localService);
  const v = local.find((x) => x.lang === language()) ?? local[0] ?? (voice.where === 'maker' ? all[0] : mouth.getVoices().find((x) => x.localService));
  let parts = said.match(/[^.!?…。！？]+[.!?…。！？]*["')\]]*\s*/g) ?? [], size = 0;
  const fits = parts.filter((t) => (size += t.length) <= LONG || size === t.length);
  if (fits.length < parts.length) parts = lang === 'en' ? [...fits, 'The rest is on your screen.'] : fits;
  if (!parts.length) { then?.(); return; }
  for (const [n, part] of parts.entries()) {
    const u = new SpeechSynthesisUtterance(part.trim());
    if (v) { u.voice = v; u.lang = v.lang; }
    u.pitch = p.pitch; u.rate = p.rate;
    if (n === parts.length - 1) u.onend = () => { if (mine === turn) { turn++; tell(false); then?.(); } };
    mouth.speak(u);
  }
  tell(true);
}
export function hush() { turn++; mouth?.cancel(); tell(false); }
const tell = (on) => document.dispatchEvent(new CustomEvent('speaking', { detail: on }));

// Doing what was said. `chat` is where you were speaking, or nothing for the Talk button.

export function obey(app, readings, chat = null) {
  const o = best(readings, app.state.team, { strict: !!chat, pets: app.decor.now.pets });
  if (o.do === 'open') app.go(o.what);
  // A name is easily misheard, so it only fills in the form.
  else if (o.do === 'rename') namesDialog(app, { id: o.to.id, name: o.text });
  else if (o.do === 'watch') screenDialog(app, o.to.id);
  else if (o.do === 'close') app.chat.close();
  else if (o.do === 'look') app.decor.repaint(o.what);
  else if (o.do === 'music') app.decor.music(o.on);
  else if (o.do === 'pet') app.decor.heard(o.to.id, o.what);
  else if (o.do === 'intern') app.intern(o.to?.id);
  else if (o.do === 'talk') { app.chat.show(o.to.id); if (o.text) app.chat.spoken(o.text); else app.chat.hear(); }
  else if (o.do === 'meet') { app.chat.show('all'); if (!o.text) app.chat.hear(); else if (app.state.meeting) app.chat.spoken(o.text); else app.chat.offer('all', o.text); }
  else if (o.do === 'save') { const done = savedByVoice(o.what); Promise.resolve(done).then((ok) => { if (!ok) app.note(ok === null ? 'There is nothing open here to save. Open a file or a chat first.' : 'This cannot be saved that way. "Save as ..." shows what it can become.'); }); }
  else if (o.do === 'never') {
    if (o.what === 'pet') app.decor.meet(o.to.id); else if (o.to) app.chat.show(o.to.id);
    app.note(o.what === 'pet' ? `${o.to.name} only leaves with a click, because a computer can mishear you. Press Remove on the card.` : o.what === 'fire' ? `${o.to.mentor ? `Ending ${o.to.name}’s internship` : `Firing ${o.to.name}`} needs a click, because a computer can mishear you. Open the "..." menu next to their name.` : 'Clearing and resetting need a click, because a computer can mishear you. "Reset the office" is in Settings.');
  }
  return o;
}

// The Talk button: a card that shows what it hears, and asks if it is not sure who that is for.

const card = el('section', { id: 'ear', hidden: true, 'aria-label': 'Speaking' });
document.body.append(card);
const shutCard = () => { card.hidden = true; card.replaceChildren(); };
const shutter = (fn) => el('button', { type: 'button', class: 'round', 'aria-label': 'Close', on: { click: fn } }, icon('close'));

export function talk(app) {
  if (!canHear) { app.note('This browser cannot turn speech into text. Chrome, Edge and Safari can, and so can a new Firefox.', true); return; }
  if (!voice.where) { voiceDialog(app, () => talk(app)); return; }
  if (!card.hidden && listening()) { doneTalking(); return; }
  const first = app.state.team.find((p) => p.id === 'marlo') ?? app.state.team[0];
  const heard = el('p', { class: 'heard' });
  card.hidden = false;
  card.replaceChildren(
    el('div', { class: 'top' }, el('span', { class: 'pulse' }, icon('mic')), el('b', { role: 'status' }, 'Listening'), shutter(() => { stopListening(); shutCard(); })),
    heard,
    el('ul', {}, [first && `"${first.name}, what should we do first today?"`, '"Call a meeting about our prices"', '"Open the handbook"'].filter(Boolean).map((t) => el('li', {}, t))),
    el('div', { class: 'keys' }, el('button', { type: 'button', on: { click: doneTalking } }, 'Done'), el('button', { type: 'button', class: 'link', on: { click: () => { stopListening(); shutCard(); voiceDialog(app); } } }, 'Voice settings')));
  listen({
    names: app.state.team.map((p) => p.name),
    words: (t) => { heard.textContent = t; card.classList.add('some'); },
    done: (readings, why) => {
      card.classList.remove('some');
      if (card.hidden) return;
      shutCard();
      if (why) { app.note(why, true); return; }
      if (!readings.length) { app.note('I did not hear anything.'); return; }
      const o = obey(app, readings);
      if (o.do === 'unsure') whoFor(app, o.text);
    },
  });
}

function whoFor(app, text) {
  card.hidden = false;
  card.replaceChildren(
    el('div', { class: 'top' }, el('b', { role: 'status' }, 'Who is this for?'), shutter(shutCard)),
    el('p', { class: 'heard' }, text),
    el('div', { class: 'seats' }, app.state.team.map((p) => el('button', { type: 'button', on: { click: () => { shutCard(); app.chat.show(p.id); app.chat.spoken(text); } } }, app.face(p, 80), el('span', {}, p.name)))),
    el('div', { class: 'keys' }, el('button', { type: 'button', class: 'calm', on: { click: () => talk(app) } }, 'Say it again')));
  card.querySelector('.seats button').focus();
}
export const closeCard = () => { if (card.hidden) return false; stopListening(); shutCard(); return true; };

// The settings. They open by themselves before the first time, so that nobody sends their voice
// anywhere without having chosen that.

const LANGS = ['en-US', 'en-GB', 'en-AU', 'en-IN', 'en-SG', 'ms-MY', 'id-ID', 'zh-CN', 'zh-TW', 'zh-HK', 'ta-IN', 'hi-IN', 'th-TH', 'vi-VN', 'fil-PH', 'ja-JP', 'ko-KR', 'ar-EG', 'de-DE', 'es-ES', 'es-MX', 'fr-FR', 'it-IT', 'nl-NL', 'pl-PL', 'pt-BR', 'pt-PT', 'sv-SE', 'tr-TR', 'uk-UA'];
const langName = (() => { const names = new Intl.DisplayNames(['en'], { type: 'language' }); return (l) => names.of(l) ?? l; })();

export function voiceDialog(app, then) {
  if (!canHear) { app.note('This browser cannot turn speech into text. Chrome, Edge and Safari can, and so can a new Firefox.', true); return; }
  const want = { ...voice, lang: language() }, first = !voice.where;
  const choices = [...new Set([want.lang, ...navigator.languages, ...LANGS])].map((l) => [l, langName(l)]);
  const lang = el('select', { on: { change: () => { want.lang = lang.value; look(); } } }, choices.map(([l, name]) => el('option', { value: l, selected: l === want.lang }, name)));
  const where = el('div', { class: 'brains' }), wrong = el('p', { class: 'wrong', role: 'alert', hidden: true });
  const go = el('button', { type: 'submit', class: 'main' }, then ? 'Start talking' : 'Save');
  let here = 'looking', quality = '', asked = 0;
  const pick = (id, title, about, able = true) => el('div', { class: `brain${want.where === id ? ' on' : ''}` }, el('label', {},
    el('input', { type: 'radio', name: 'where', checked: want.where === id, disabled: !able, on: { change: () => { want.where = id; paint(); where.querySelector('input:checked').focus(); } } }),
    el('span', {}, el('b', {}, title), el('i', {}, about))));
  const paint = () => {
    const able = here === 'available' || here === 'downloadable' || here === 'downloading';
    where.replaceChildren(
      pick('here', 'Only this computer', here === 'looking' ? 'Checking whether this browser can do that.' : !able ? 'This browser cannot do that for this language.' : `What you say stays on this computer.${here === 'available' ? '' : ' The browser first fetches a language pack.'}${quality === 'command' ? ' Best for short sentences.' : ''}`, able),
      pick('maker', 'Your browser\'s speech service', 'Most browsers send the sound to the company that makes them. That is their service, not part of AI Desk.'));
    go.disabled = !want.where;
  };
  const look = async () => {
    const mine = ++asked;
    here = 'looking';
    paint();
    const found = await atHome(want.lang);
    if (mine !== asked) return;
    here = found.state; quality = found.quality;
    if (here === 'unavailable') { if (want.where === 'here') want.where = ''; } else if (first && !want.where) want.where = 'here';
    paint();
  };
  const tick = (key, title, about) => el('label', { class: 'tick' }, el('input', { type: 'checkbox', checked: want[key], on: { change: (e) => { want[key] = e.target.checked; } } }), el('span', {}, el('b', {}, title), about));
  app.dialog((shut) => el('form', { class: 'sheet', on: { submit: async (e) => {
    e.preventDefault();
    if (want.where === 'here' && here !== 'available') {
      go.disabled = true; go.textContent = 'Fetching the language pack';
      const got = await Hearing.install({ langs: [want.lang], processLocally: true, quality }).catch(() => false);
      if (!go.isConnected) return;
      go.disabled = false; go.textContent = then ? 'Start talking' : 'Save';
      if (!got) { wrong.textContent = 'The browser could not fetch the language pack. Try again later, or choose the speech service.'; wrong.hidden = false; return; }
    }
    keep(want);
    shut();
    if (then) then(); else app.note('Saved.');
  } } },
    el('h2', {}, 'Speak to your team'),
    el('p', { class: 'lead' }, 'Press the microphone and talk. It stops listening when you are quiet.'),
    el('fieldset', { class: 'plainly' }, el('legend', {}, 'Who turns your voice into text?'), where),
    el('label', { class: 'field' }, el('span', {}, 'Which language do you speak?'), lang, el('small', {}, 'Not every browser knows them all. "Open the handbook" and the like only work in English.')),
    el('div', { class: 'ticks' },
      tick('send', 'Send it when I stop talking', 'You see it first, and any key or click stops it.'),
      tick('back', 'Read the answer aloud', 'Only when you asked by voice.'),
      tick('again', 'Then listen again', 'The microphone opens by itself after each answer, until you say nothing.')),
    el('p', {}, 'Your voice cannot fire anyone, or reset or clear anything. That always needs a click.'),
    wrong,
    el('div', { class: 'row end stick' }, el('button', { type: 'button', on: { click: shut } }, 'Cancel'), go)));
  look();
}
