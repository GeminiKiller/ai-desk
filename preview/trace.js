// Where an answer in the preview comes from, and which of its figures stand in none of that. A shorter
// version of office/sources.blood, for the page that has to do without the real office.
window.makeTrace = () => {
  // What a number can mean: `1,250.00` is 1250, and `1.250` can be 1250 or 1.25.
  function means(raw) {
    const n = raw.replace(/[' \u00a0\u202f]/g, ''), last = Math.max(n.lastIndexOf('.'), n.lastIndexOf(',')), out = new Set();
    const whole = n.replace(/[.,]/g, ''), marks = n.replace(/\d/g, '');
    if (last < 0) return [String(Number(n))];
    const tail = n.length - last - 1, mixed = new Set(marks).size > 1;
    if (!mixed && /^\d{1,3}([.,]\d{3})+$/.test(n)) { out.add(String(Number(whole))); if (marks.length === 1 && !/000$/.test(n)) out.add(String(Number(n.replace(',', '.')))); }
    else out.add(String(Number(`${n.slice(0, last).replace(/[.,]/g, '')}.${n.slice(last + 1, last + 1 + tail)}`)));
    return [...out];
  }
  const NUMBER = /(?<![\p{L}\d.,:/-])(?<money>[$€£¥]\s?)?(?<n>\d{1,3}(?:[' \u00a0\u202f]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)*)(?<after>\s?%|\s?(?:percent|million|billion|thousand|euros?|dollars?|pounds?|EUR|USD|GBP)\b)?(?![\p{L}\d:/]|[.,-]\d)/gu;
  const LINK = /https?:\/\/[^\s<>()[\]"'`]+[^\s<>()[\]"'`.,;:!?]/g, page = (url) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/[#?].*$/, '').replace(/\/$/, '').toLowerCase();
  const all = (text) => [...text.matchAll(NUMBER)];
  // Steps, dates, slides and small numbers say nothing that could be wrong in this way.
  function claims(m, text) {
    const v = Number(means(m.groups.n)[0]), before = text.slice(Math.max(0, m.index - 14), m.index), after = text.slice(m.index + m[0].length, m.index + m[0].length + 12);
    if (/(^|\n)\s*$/.test(before) && /^[.)]\s/.test(after)) return false;
    if (/\b(slide|step|page|week|day|chapter|section|number|no\.?|part|point)\s$/i.test(before) || /^\s?(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\b/i.test(after) || /\b(january|february|march|april|may|june|july|august|september|october|november|december)\s$/i.test(before) || /^\s?(am|pm|o'clock)\b/i.test(after)) return false;
    if (m.groups.money || m.groups.after) return true;
    return !(v <= 12 && Number.isInteger(v)) && !(v >= 1950 && v <= 2100 && !/[.,]/.test(m.groups.n));
  }
  // `told` is a list of [kind, name, text] of everything that was said or shown to them.
  function trace(text, told, at = '') {
    const plain = text.replace(/```[\s\S]*?(```|$)/g, ' ').replace(at.endsWith('html') ? /<(style|script)[\s\S]*?<\/\1>|<[^>]*>/gi : /$^/, ' '), out = new Map();
    for (const m of all(plain.replace(LINK, ' '))) if (claims(m, plain)) out.set(m.groups.n, { text: m.groups.n, kind: '', name: '', before: false, at });
    const links = [...new Set(plain.match(LINK) ?? [])];
    for (const [kind, name, words] of told) {
      const known = new Set(all(words).flatMap((m) => means(m.groups.n)));
      for (const f of out.values()) if (!f.kind && means(f.text).some((v) => known.has(v))) Object.assign(f, { kind, name });
    }
    const pages = new Set(told.flatMap(([, , words]) => (words.match(LINK) ?? []).map(page)));
    return [...out.values(), ...links.filter((l) => !pages.has(page(l))).map((l) => ({ text: l, kind: '', name: '', before: false, at }))].slice(0, 80);
  }
  return { trace };
};
