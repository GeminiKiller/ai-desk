// When jobs from the calendar are due, in places with and without summer time. The server has the
// same tests in office/calendar.blood. Run with: node tests/dates.mjs
import { execFileSync } from 'child_process';
import * as d from '../web/dates.js';

const zone = process.argv[2];
if (!zone) {
  for (const tz of ['Asia/Kuala_Lumpur', 'Europe/Berlin', 'America/New_York', 'Australia/Lord_Howe', 'UTC']) execFileSync(process.execPath, [import.meta.filename, tz], { env: { ...process.env, TZ: tz }, stdio: 'inherit' });
  process.exit();
}
let n = 0;
const same = (a, b, what) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { console.error(`${zone}, ${what}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`); process.exitCode = 1; } };
const MON = 20822, now = d.momentOf(MON, 720), r = (x) => ({ who: 'dot', text: 'x', every: 'week', days: [1], at: 540, settled: 0, ...x });

same(d.longDay(MON), 'Monday, 4 January'.replace(',', d.longDay(MON).includes(',') ? ',' : ''), 'a day in words');
same([d.dayOf(now), d.weekday(MON), d.weekday(MON + 6)], [MON, 1, 7], 'days');
same(new Date(d.momentOf(MON, 540)).getHours(), 9, 'nine is nine');
same(d.nextDue(r(), now), d.momentOf(MON + 7, 540), 'next week');
same(d.nextDue(r({ at: 780 }), now), d.momentOf(MON, 780), 'later today');
same(d.nextDue(r({ every: 'month', days: [31] }), d.momentOf(MON + 30, 0)), d.momentOf(MON + 55, 540), 'the last day of February');
same(d.nextDue(r({ every: 'once', days: [MON] }), now), 0, 'over');
same(d.lastDue(r(), now), d.momentOf(MON, 540), 'this morning');
same(d.lastDue(r({ settled: d.momentOf(MON, 540) }), now), 0, 'dealt with');
same([d.perWeek(r({ days: [1, 2, 3, 4, 5] }), now), d.perWeek(r({ every: 'month', days: [5] }), now), d.perWeek(r({ every: 'month', days: [25] }), now)], [5, 1, 0], 'how often in a week');

// What the page tells the office gives the same moments as the clock here, all year round.
const list = d.shifts(now), ahead = (t) => list.filter((s, i) => !i || s.from <= t).at(-1).minutes * 6e4;
const server = (day, minute) => { const shown = day * 864e5 + minute * 6e4; return shown - ahead(shown - ahead(shown)); };
for (let day = MON - 60; day < MON + 370; day++) for (const minute of [30, 540, 1410]) same(server(day, minute), d.momentOf(day, minute), `day ${day}, minute ${minute}`);
same(list.length, { 'Asia/Kuala_Lumpur': 1, UTC: 1 }[zone] ?? list.length, 'no summer time');
same(list.length > 1, !['Asia/Kuala_Lumpur', 'UTC'].includes(zone), 'summer time');

same([d.often(r({ days: [4, 1] })), d.often(r({ days: [1, 2, 3, 4, 5] })), d.often(r({ every: 'month', days: [1, 15] })), d.often(r({ every: 'month', days: [31] }))], ['Every Monday and Thursday', 'Every weekday', 'On the 1st and 15th of every month', 'On the last day of every month'], 'in words');

const heard = (t) => { const p = d.proposed(t, now); return p && [p.every, p.days, p.at, p.text]; };
same(heard('every monday, thursday 09:00: The numbers of the week'), ['week', [1, 4], 540, 'The numbers of the week'], 'two days');
same(heard('every Monday at 9:30 am: The numbers'), ['week', [1], 570, 'The numbers'], 'with am');
same(heard('every weekday 5:15 pm: Close the till'), ['week', [1, 2, 3, 4, 5], 1035, 'Close the till'], 'weekdays');
same(heard('every day 08:30: News: three headlines'), ['week', [1, 2, 3, 4, 5, 6, 7], 510, 'News: three headlines'], 'every day');
same(heard('every month on day 1 10:00: The books'), ['month', [1], 600, 'The books'], 'every month');
same(heard('on the last day of the month 17:00: The books**'), ['month', [31], 1020, 'The books'], 'the last day');
same(heard('on 2027-02-15 14:00: Call the bank'), ['once', [20864], 840, 'Call the bank'], 'one day');
same([heard('on 2020-02-15 14:00: Too late'), heard('on 2027-02-31 14:00: No such day'), heard('soon: something'), heard('every monday 09:00:'), heard('every blue moon 09:00: x')], [null, null, null, null, null], 'nonsense');
console.log(`${zone}: ${n} checks`);
