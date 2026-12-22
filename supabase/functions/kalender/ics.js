/* Liest eine ICS-Datei und gibt alle Termine zwischen zwei Tagen als einzelne Einträge in deutscher Zeit zurück.
   Serien werden ausgerollt. Mehrtägige Termine werden ein Eintrag pro Tag. ICAL = Bibliothek ical.js */
const ZONE = 'Europe/Berlin', DAY = 864e5;
const fmts = new Map();
const fmt = z => { if (!fmts.has(z)) { let f = null; try { f = new Intl.DateTimeFormat('en-GB', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }); } catch { /* unbekannte Zone */ } fmts.set(z, f); } return fmts.get(z); };
/* Uhrzeit in einer Zone als Zahl: Millisekunden, so gerechnet, als wäre die Ortszeit UTC */
const wall = (ms, z) => { const p = Object.fromEntries(fmt(z).formatToParts(ms).map(x => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second); };
const local = t => Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
function berlin(t) {
  if (t.isDate) return local(t);
  const id = t.zone?.tzid || 'floating'; if (id === ZONE || id === 'floating' && !t.zoneName) return local(t);
  const z = t.zoneName || id; if (z === ZONE) return local(t);
  if (id === 'UTC' || z === 'UTC') return wall(local(t), ZONE);
  if (fmt(z)) { let u = local(t); for (let i = 0; i < 2; i++) u += local(t) - wall(u, z); return wall(u, ZONE); }
  return id === 'floating' ? local(t) : wall(t.toUnixTime() * 1000, ZONE);
}
const day = w => new Date(w).toISOString().slice(0, 10), hm = w => new Date(w).toISOString().slice(11, 16);

/* Alte Einzeltermine gleich weglassen, das spart bei großen Kalendern fast die ganze Rechenzeit */
function slim(text, from) {
  const min = +day(Date.parse(from) - 3 * DAY).replace(/-/g, '');
  return text.replace(/BEGIN:VEVENT\r?\n[\s\S]*?\r?\nEND:VEVENT\r?\n/g, b => {
    if (/^(RRULE|RDATE|DURATION|RECURRENCE-ID)/m.test(b)) return b;
    const m = b.match(/^DTEND[^:\r\n]*:(\d{8})/m) || b.match(/^DTSTART[^:\r\n]*:(\d{8})/m); return m && +m[1] < min ? '' : b;
  });
}

export function termine(ICAL, text, from, to) {
  const root = new ICAL.Component(ICAL.parse(slim(text, from))), a = Date.parse(from), b = Date.parse(to) + DAY, out = [];
  for (const z of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(z);
  const time = (c, k) => { const p = c.getFirstProperty(k), v = p?.getFirstValue(); if (v && !v.isDate) v.zoneName = p.getParameter('tzid') || ''; return v; };
  const str = (c, k) => String(c.getFirstPropertyValue(k) ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  const add = (c, start, long) => { // start = Ortszeit in Berlin, long = Dauer in ms
    const all = !!c.getFirstPropertyValue('dtstart').isDate; let end = start + (all ? Math.max(DAY, Math.round(long / DAY) * DAY) : Math.max(long, 15 * 6e4));
    if (end <= a || start >= b) return;
    const e = { title: str(c, 'summary') || 'Ohne Titel' }, ort = str(c, 'location'); if (ort) e.ort = ort;
    if (!all && end - start < DAY) return void out.push({ ...e, date: day(start), start: hm(start), end: hm(end) });
    const d0 = Math.floor(start / DAY) * DAY;
    for (let d = Math.max(d0, a); d < Math.min(end, b); d += DAY) {
      if (all) { out.push({ ...e, date: day(d), start: '', end: '' }); continue; }
      const s = Math.max(0, start - d) / 6e4, x = Math.min(DAY, end - d) / 6e4;
      out.push({ ...e, title: e.title + (s ? ` ab ${hm(start)}` : x < 1440 ? ` bis ${hm(end)}` : ''), date: day(d), start: '', end: '', von: s, bis: x });
    }
  };
  const long = (c, s) => { const e = time(c, 'dtend'), d = c.getFirstPropertyValue('duration'); return e ? berlin(e) - berlin(s) : d ? d.toSeconds() * 1000 : 0; };
  const moved = new Map(), evs = root.getAllSubcomponents('vevent').filter(c => c.getFirstPropertyValue('dtstart'));
  for (const c of evs) { const r = time(c, 'recurrence-id'); if (r) { const u = str(c, 'uid'); moved.has(u) || moved.set(u, new Set()); moved.get(u).add(r.isDate ? day(local(r)) : berlin(r)); } }
  for (const c of evs) {
    try {
      const s = time(c, 'dtstart'), l = long(c, s), off = String(c.getFirstPropertyValue('status')).toUpperCase() === 'CANCELLED'; if (off) continue;
      if (c.hasProperty('recurrence-id') || !c.hasProperty('rrule') && !c.hasProperty('rdate')) { add(c, berlin(s), l); continue; }
      const it = new ICAL.RecurExpansion({ component: c, dtstart: s }), skip = moved.get(str(c, 'uid')); let n;
      for (let i = 0; i < 20000 && (n = it.next()); i++) { n.zoneName = s.zoneName; const w = berlin(n); if (w >= b) break; if (skip && (skip.has(w) || skip.has(day(w)))) continue; add(c, w, l); }
    } catch (e) { console.warn('Termin nicht lesbar', String(e?.message).slice(0, 80)); }
  }
  out.sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start) || x.title.localeCompare(y.title));
  return { name: str(root, 'x-wr-calname'), list: out };
}
