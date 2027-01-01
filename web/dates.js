// When jobs from the calendar are due, by this computer's clock. Nothing here touches the page, so
// the preview uses it as well. The same rules are in office/calendar.blood.

const DAY = 864e5;
export const MINUTE = 6e4, LATE = 10 * MINUTE, LOOK_BACK = 62;

// A day as the office counts it: how many since 1970, by the clock on the wall.
export const dayOf = (at) => { const d = new Date(at); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };
const civil = (day) => { const d = new Date(day * DAY); return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()]; };
// Noon on that day, for showing it in words.
export const noon = (day) => new Date(...civil(day), 12);
export const momentOf = (day, minute) => new Date(...civil(day), 0, minute).getTime();
export const weekday = (day) => (day + 3) % 7 + 1;

// How far the clock is ahead of the world's, in minutes, from a while ago until next year. With
// that the office knows the time here, also while no page is open.
export function shifts(now = Date.now()) {
  const ahead = (t) => -new Date(t).getTimezoneOffset(), from = now - 100 * DAY, out = [{ from: 0, minutes: ahead(from) }];
  for (let t = from; t < now + 400 * DAY; t += DAY) {
    if (ahead(t) === ahead(t + DAY)) continue;
    let low = t, high = t + DAY;
    while (high - low > MINUTE / 2) { const mid = (low + high) / 2; if (ahead(mid) === ahead(t)) low = mid; else high = mid; }
    out.push({ from: Math.round(high / MINUTE) * MINUTE, minutes: ahead(t + DAY) });
  }
  return out;
}

export function fallsOn(r, day) {
  if (r.every === 'once') return r.days.includes(day);
  if (r.every === 'week') return r.days.includes(weekday(day));
  const [y, m, d] = civil(day), end = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return r.days.some((x) => x === d || (x > end && d === end));
}

// The next moment after `now`, or 0 if there is none.
export function nextDue(r, now = Date.now()) {
  if (r.every === 'once') { const t = r.days.length ? momentOf(r.days[0], r.at) : 0; return t > now ? t : 0; }
  for (let day = dayOf(now), i = 0; i < LOOK_BACK; i++) {
    if (!fallsOn(r, day + i)) continue;
    const t = momentOf(day + i, r.at);
    if (t > now) return t;
  }
  return 0;
}
// The last moment up to `now` that nobody has dealt with, or 0.
export function lastDue(r, now = Date.now()) {
  for (let day = dayOf(now), i = 0; i < LOOK_BACK; i++) {
    if (!fallsOn(r, day - i)) continue;
    const t = momentOf(day - i, r.at);
    if (t <= now) return t > r.settled ? t : 0;
  }
  return 0;
}
// How often it is done in the next seven days.
export function perWeek(r, now = Date.now()) {
  let n = 0;
  for (let day = dayOf(now), i = 0; i < 8; i++) { const t = momentOf(day + i, r.at); if (fallsOn(r, day + i) && t > now && t <= now + 7 * DAY) n++; }
  return n;
}

// In words

export const clock = (minute) => new Date(2027, 0, 4, 0, minute).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
// Monday 4 January 2027 was day 20822.
export const dayName = (n, style = 'long') => noon(20821 + n).toLocaleDateString('en', { weekday: style });
const listed = (names) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
const nth = (n) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
export const longDay = (day) => noon(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

export function often(r) {
  const days = [...r.days].sort((a, b) => a - b), key = days.join();
  if (!days.length) return '';
  if (r.every === 'once') return longDay(days[0]);
  if (r.every === 'month') return key === '31' ? 'On the last day of every month' : `On the ${listed(days.map((d) => (d === 31 ? 'the last day' : nth(d))))} of every month`;
  return key === '1,2,3,4,5,6,7' ? 'Every day' : key === '1,2,3,4,5' ? 'Every weekday' : key === '6,7' ? 'Every weekend, both days' : `Every ${listed(days.map((d) => dayName(d)))}`;
}
export const words = (r) => `${often(r)} at ${clock(r.at)}`;

// What someone proposes in a reply: `@calendar: every monday, thursday 09:00: the numbers`. Gives
// nothing when it makes no sense.
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export function proposed(text, now = Date.now()) {
  const m = text.toLowerCase().match(/^(.*?)\b(?:at\s+)?(\d{1,2})[:.](\d{2})\s*(am|pm)?\s*[:,-]?\s*/);
  if (!m) return null;
  const job = text.slice(m[0].length).replace(/\**$/, '').trim(), when = m[1];
  let hour = +m[2];
  if (m[4] === 'pm' && hour < 12) hour += 12;
  if (m[4] === 'am' && hour === 12) hour = 0;
  const at = hour * 60 + +m[3];
  if (!job || hour > 23 || +m[3] > 59) return null;
  const date = when.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (date) {
    const day = Math.round(Date.UTC(+date[1], +date[2] - 1, +date[3]) / DAY);
    return civil(day)[2] === +date[3] && momentOf(day, at) > now ? { every: 'once', days: [day], at, text: job } : null;
  }
  if (/month/.test(when)) {
    const days = /last/.test(when) ? [31] : [...when.matchAll(/\d{1,2}/g)].map((d) => +d[0]).filter((d) => d > 0 && d < 32);
    return { every: 'month', days: days.length ? [...new Set(days)] : [1], at, text: job };
  }
  if (/tomorrow/.test(when)) return { every: 'once', days: [dayOf(now) + 1], at, text: job };
  const named = DAYS.flatMap((d, i) => (new RegExp(`\\b${d}`).test(when) ? [i + 1] : []));
  const days = /week ?days?\b|working day/.test(when) ? [1, 2, 3, 4, 5] : /week ?end/.test(when) ? [6, 7] : named.length ? named : /\bday|daily|morning|evening|afternoon|night/.test(when) ? [1, 2, 3, 4, 5, 6, 7] : /week/.test(when) ? [1] : [];
  return days.length ? { every: 'week', days, at, text: job } : null;
}
