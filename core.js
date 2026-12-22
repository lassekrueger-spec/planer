/* Rechenkern des Planers: Datum, Termine auffalten, Wege, Schlaf, Slot-Suche, Texteingabe ohne KI.
   Zeiten sind Minuten seit 1970 in Ortszeit (Tag * 1440 + Minute), damit Mitternacht und Sommerzeit nicht stören. */
const Core = (() => {
  const DAY = 1440, NIGHT = 300; // vor 5 Uhr gehört eine Uhrzeit noch zum Vortag
  const p2 = n => String(n).padStart(2, '0');
  const isD = s => /^\d{4}-\d\d-\d\d$/.test(s || ''), isT = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '');
  const num = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const str = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const min = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const hm = a => { const m = ((a % DAY) + DAY) % DAY; return p2(Math.floor(m / 60)) + ':' + p2(m % 60); };
  const dow = n => (n + 3) % 7; // 0 = Montag
  const dayOf = a => Math.floor(a / DAY);
  const nowAbs = (d = new Date()) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5 * DAY + d.getHours() * 60 + d.getMinutes();
  const week = n => { const th = n - dow(n) + 3, y = new Date(th * 864e5).getUTCFullYear(); return 1 + Math.floor((th - Date.UTC(y, 0, 1) / 864e5) / 7); };

  const DEF = { from: 9, to: 20, sleep: 8, buf: 15, max: 120, lmax: 120, lzeit: '', free: true, water: 8 };

  /* Feiertage in NRW, dazu Heiligabend und Silvester */
  const hol = {};
  function holidays(y) {
    if (hol[y]) return hol[y];
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mo = Math.floor((h + l - 7 * m + 114) / 31), da = (h + l - 7 * m + 114) % 31 + 1, o = Date.UTC(y, mo - 1, da) / 864e5, r = {};
    const fix = (s, n) => r[num(y + '-' + s)] = n;
    fix('01-01', 'Neujahr'); fix('05-01', 'Tag der Arbeit'); fix('10-03', 'Tag der Deutschen Einheit'); fix('11-01', 'Allerheiligen');
    fix('12-24', 'Heiligabend'); fix('12-25', '1. Weihnachtstag'); fix('12-26', '2. Weihnachtstag'); fix('12-31', 'Silvester');
    r[o - 2] = 'Karfreitag'; r[o + 1] = 'Ostermontag'; r[o + 39] = 'Christi Himmelfahrt'; r[o + 50] = 'Pfingstmontag'; r[o + 60] = 'Fronleichnam';
    return hol[y] = r;
  }
  const holiday = n => holidays(new Date(n * 864e5).getUTCFullYear())[n] || '';

  /* Serien auffalten: ein Eintrag pro Vorkommen zwischen Tag a und Tag b (beide eingeschlossen) */
  function expand(events, a, b) {
    const out = [];
    for (const ev of events) {
      if (!isD(ev.date)) continue;
      const d0 = num(ev.date), step = ev.rep === 'week' ? 7 : ev.rep === 'week2' ? 14 : ev.rep === 'day' ? 1 : 0;
      const end = step ? (isD(ev.until) ? num(ev.until) : Infinity) : d0, ex = ev.ex || [];
      let d = d0;
      if (step && a - 1 > d0) d = d0 + Math.ceil((a - 1 - d0) / step) * step;
      for (; d <= Math.min(end, b); d += step || 1e9) {
        if (ex.includes(str(d))) continue;
        const all = !isT(ev.start), s = d * DAY + (all ? 0 : min(ev.start));
        let e = all ? s + DAY : isT(ev.end) ? d * DAY + min(ev.end) : s + 60;
        if (e <= s) e += DAY;
        if (e > a * DAY) out.push({ id: ev.id, ev, day: d, s, e, all, tb: 0, ta: 0 });
      }
    }
    out.sort((x, y) => x.s - y.s || y.e - x.e);
    /* Wege: zwischen zwei Terminen am selben Ort nur, wenn sich der Heimweg lohnt */
    const trip = out.filter(x => !x.all && x.ev.travel > 0);
    trip.forEach((x, i) => {
      const p = trip[i - 1], n = trip[i + 1], t = +x.ev.travel;
      if (!(p && x.s - p.e <= 2 * t + 30)) x.tb = t;
      if (!(n && n.s - x.e <= 2 * t + 30)) x.ta = t;
    });
    return out;
  }

  /* Letztes Ende am Abend und erster Beginn am Morgen von Tag d */
  function night(list, d) {
    const cut = d * DAY + NIGHT; let last = -Infinity, first = Infinity;
    for (const x of list) if (!x.all) {
      if (x.s < cut && x.e + x.ta > (d - 1) * DAY + 720) last = Math.max(last, x.e + x.ta);
      if (x.s >= cut && x.s < d * DAY + 840) first = Math.min(first, x.s - x.tb);
    }
    return { last, first, gap: first - last };
  }

  /* Freie Zeiten eines Tages nach allen Regeln */
  function freeOn(list, d, S, now, extra = []) {
    if (S.free && holiday(d)) return [];
    if (list.some(x => x.all && x.ev.block && x.day === d)) return [];
    const n = night(list, d), m = night(list, d + 1);
    let a = Math.max(d * DAY + S.from * 60, n.last + S.sleep * 60, Math.ceil((now + 15) / 15) * 15);
    const b = Math.min(d * DAY + S.to * 60, m.first - S.sleep * 60);
    a = Math.ceil(a / 15) * 15;
    const busy = list.filter(x => !x.all).map(x => [x.s - Math.max(S.buf, x.tb), x.e + Math.max(S.buf, x.ta)]).concat(extra)
      .filter(x => x[1] > a && x[0] < b).sort((x, y) => x[0] - y[0]);
    const r = [];
    for (const [s, e] of busy) { if (s > a) r.push([a, s]); a = Math.max(a, Math.ceil(e / 15) * 15); }
    if (b > a) r.push([a, b]);
    return r.filter(x => x[1] - x[0] >= 15);
  }

  /* Slots für eine Aufgabe. need = Minuten, due = Frist (Tag), from = frühestens ab diesem Tag. Zuerst ein Block pro Tag, dann dichter, zuletzt der Fristtag. */
  const ZEIT = { vor: [0, 14], nach: [12, 19], abend: [17, 24] };
  function findSlots({ need, due, from, events, S, now, taken = [], reject = [], spread = null, avoid = [] }) {
    const today = Math.max(dayOf(now), isD(from) ? num(from) : 0), dd = isD(due) ? num(due) : null, last = dd === null ? today + 21 : dd - 1;
    const list = expand(events, today - 1, Math.max(last, dd || 0, today) + 1), got = [];
    let left = Math.ceil(need / 15) * 15, late = false;
    const pad = x => [x.s - S.buf, x.e + S.buf];
    const free = d => freeOn(list, d, S, now, [...taken.map(pad), ...got.map(pad), ...reject.map(x => [x.s, x.e])]);
    const learn = spread !== null && dd !== null, L = learn ? S.lmax : S.max, W = learn && ZEIT[S.lzeit];
    const size = () => Math.min(left, Math.ceil(left / Math.ceil(left / L) / 15) * 15);
    const inWin = d => W ? free(d).map(([a, b]) => [Math.max(a, d * DAY + W[0] * 60), Math.min(b, d * DAY + W[1] * 60)]) : free(d);
    const place = (d, len, fr = free) => { const f = fr(d).find(x => x[1] - x[0] >= len); if (!f) return false; got.push({ s: f[0], e: f[0] + len }); left -= len; return true; };
    /* Lernen: gleichmäßig bis zur Klausur verteilt statt so früh wie möglich. spread = Versatz von 0 bis 1, damit sich mehrere Fächer abwechseln.
       Gegen Ende wird es dichter. Volle Tage, Lerntage, Sonntage, ein vierter Lerntag in der Woche und die Tage kurz vor einer anderen Klausur oder Präsi (avoid) kommen später dran,
       höchstens 4 Stunden Lernen am Tag. Mit Lieblingszeit (lzeit) nur in diesem Fenster, erst in voller Länge, dann kürzer. Was dann noch übrig ist, darf überall hin. */
    if (learn && last >= today) {
      const n = Math.ceil(left / L), cap = Math.max(240, L), wk = d => d - dow(d), D = last - today + 1, sum = (d, f) => list.filter(x => x.day === d && !x.all && f(x)).reduce((q, x) => q + x.e - x.s, 0);
      const days = Array.from({ length: D }, (_, i) => ({ d: today + i, learn: sum(today + i, x => x.ev.task), busy: sum(today + i, x => !x.ev.task) }));
      const inWeek = x => new Set([...list.filter(y => !y.all && y.ev.task && wk(y.day) === wk(x.d)).map(y => y.day), ...days.filter(y => y.learn && wk(y.d) === wk(x.d)).map(y => y.d)]).size;
      for (let k = 0; k < n && left > 0; k++) {
        const len = size(), want = today + Math.floor(((k + spread) / n) ** .75 * D), cost = x => Math.abs(x.d - want) + x.learn / 48 + x.busy / 240 + (dow(x.d) === 6 ? 1.5 : 0) + (!x.learn && inWeek(x) > 2 ? 4 : 0) + (avoid.includes(x.d) ? 9 : 0);
        const hit = days.map(x => [cost(x), x]).sort((x, y) => x[0] - y[0] || y[1].d - x[1].d).map(x => x[1]).find(x => x.learn + len <= cap && place(x.d, len, inWin)); if (hit) hit.learn += len;
      }
      if (W) for (const len of [180, 150, 120, 90]) for (const x of days) if (len < L && left >= len && x.learn + len <= cap && place(x.d, len, inWin)) x.learn += len;
    }
    for (let d = today; d <= last && left > 0; d++) place(d, size());
    for (let d = today; d <= last && left > 0; d++) while (left > 0 && place(d, size()));
    const small = Math.min(30, need);
    const fill = d => { for (let f; left > 0 && (f = free(d).filter(x => x[1] - x[0] >= Math.min(small, left)).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]))[0]);) { const l = Math.min(left, S.max, Math.floor((f[1] - f[0]) / 15) * 15); if (!l) break; got.push({ s: f[0], e: f[0] + l }); left -= l; } };
    for (let d = today; d <= last && left > 0; d++) fill(d);
    if (left > 0 && dd !== null && dd >= today) { const n = got.length; while (left > 0 && place(dd, size())); fill(dd); late = got.length > n; }
    got.sort((a, b) => a.s - b.s);
    return { blocks: got, missing: Math.max(0, left), late };
  }

  /* Aufgaben-Blöcke, die einen neuen Slot brauchen */
  function trouble(events, now) {
    const today = dayOf(now), list = expand(events, today - 60, today + 120), out = [];
    for (const x of list) if (x.ev.task && !x.ev.done && !x.all) {
      if (x.e <= now) { out.push({ x, why: 'missed' }); continue; }
      const c = list.find(y => !y.ev.task && !y.all && y.s - y.tb < x.e && y.e + y.ta > x.s);
      if (c) out.push({ x, why: 'clash', with: c });
    }
    return out;
  }

  /* Nächte mit zu wenig Schlaf */
  function shortNights(events, from, to, S) {
    const list = expand(events, from - 1, to + 1), r = [];
    for (let d = from; d <= to; d++) { const n = night(list, d); if (n.gap < S.sleep * 60) r.push({ day: d, ...n }); }
    return r;
  }

  /* Überlappende Termine nebeneinander legen */
  function lanes(segs) {
    segs.sort((a, b) => a.s - b.s || b.e - a.e);
    let grp = [], end = -1; const close = () => { const n = Math.max(0, ...grp.map(x => x.lane + 1)); grp.forEach(x => x.of = n); grp = []; };
    for (const x of segs) {
      if (x.s >= end) { close(); end = -1; }
      let l = 0; while (grp.some(y => y.lane === l && y.e > x.s)) l++;
      x.lane = l; grp.push(x); end = Math.max(end, x.e);
    }
    close(); return segs;
  }

  /* Einfache Erkennung ohne KI */
  const WD = ['mo(?:ntag)?', 'di(?:enstag)?', 'mi(?:ttwoch)?', 'do(?:nnerstag)?', 'fr(?:eitag)?', 'sa(?:mstag)?', 'so(?:nntag)?'];
  function parse(line, today) {
    let t = ' ' + line.trim() + ' ', date = null, m; const o = { type: 'task', title: '', date: '', start: '', end: '', due: '', min: 0, freq: 0, rep: '', area: 'privat' };
    const cut = re => { const r = t.match(re); if (r) t = t.replace(r[0], ' '); return r; };
    const by = /\s(bis|vor|spätestens)\s+(zum\s+|am\s+)?(?=\d{1,2}\.|mo|di|mi|do|fr|sa|so|heute|morgen|übermorgen)/i.test(t);
    if ((m = cut(/\s(\d)\s*(?:x|×|mal)\s*(?:die|pro|in der)?\s*woche\s/i))) { o.type = 'habit'; o.freq = Math.min(7, Math.max(1, +m[1])); }
    else if (cut(/\s(täglich|jeden tag)\s/i)) { o.type = 'habit'; o.freq = 7; }
    if (cut(/\sjede[nr]?(?=\s+(?:mo|di|mi|do|fr|sa|so))/i)) o.rep = 'week';
    if ((m = cut(/\s(\d+(?:[.,]\d+)?)\s*(?:h|std\.?|stunden?)(?=\s|,)/i))) o.min = Math.round(parseFloat(m[1].replace(',', '.')) * 60);
    else if ((m = cut(/\s(\d+)\s*(?:min\.?|minuten)(?=\s|,)/i))) o.min = +m[1];
    if ((m = cut(/\s(\d{1,2})\.\s?(\d{1,2})\.(\d{4}|\d{2})?/))) {
      const y0 = +str(today).slice(0, 4), y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : y0, mk = y => `${y}-${p2(m[2])}-${p2(m[1])}`;
      if (+m[2] >= 1 && +m[2] <= 12 && +m[1] >= 1 && +m[1] <= 31) { date = num(mk(y)); if (!m[3] && date < today) date = num(mk(y + 1)); }
    }
    else if (cut(/\sübermorgen(?=\s)/i)) date = today + 2; else if (cut(/\smorgen(?=\s)/i)) date = today + 1; else if (cut(/\sheute(?=\s)/i)) date = today;
    else for (let i = 0; i < 7; i++) if (cut(new RegExp('\\s' + WD[i] + '\\.?(?=\\s)', 'i'))) { date = today + ((i - dow(today) + 7) % 7); break; }
    const tm = (h, q) => p2(h) + ':' + (q || '00');
    if ((m = cut(/\s(?:von\s+|um\s+)?(\d{1,2})(?:[:.](\d\d))?\s*(?:-|–|bis)\s*(\d{1,2})(?:[:.](\d\d))?(?:\s*uhr)?(?=\s)/i)) && +m[1] < 24 && +m[3] < 24) { o.start = tm(m[1], m[2]); o.end = tm(m[3], m[4]); }
    else if ((m = cut(/\s(?:um\s+|ab\s+)?(\d{1,2})(?:[:.](\d\d))?\s*uhr(?=\s)/i) || cut(/\s(?:um\s+|ab\s+)?(\d{1,2}):(\d\d)(?=\s)/i)) && +m[1] < 24) o.start = tm(m[1], m[2]);
    if (o.start && !isT(o.start)) o.start = ''; if (!isT(o.end)) o.end = '';
    if (o.type !== 'habit') {
      if (o.start && !by) { o.type = 'event'; o.date = str(date ?? today); if (!o.end) o.end = hm(min(o.start) + (o.min || 60)); }
      else if (date !== null) o.due = str(date);
    }
    if (/vorlesung|seminar|klausur|uni|fh|präsi|lernen|hausarbeit/i.test(line)) o.area = 'uni'; else if (/arbeit|schicht|meeting/i.test(line)) o.area = 'arbeit'; else if (/gym|training|laufen/i.test(line)) o.area = 'gym';
    t = t.replace(/\s(bis|vor|spätestens|am|um|zum|von)(\s+(zum|am))?\s*(?=\s|$)/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s,;.-]+|[\s,;-]+$/g, '');
    o.title = t ? t[0].toUpperCase() + t.slice(1) : line.trim();
    return o;
  }

  return { DAY, DEF, isD, isT, num, str, min, hm, dow, dayOf, nowAbs, week, holiday, expand, night, freeOn, findSlots, trouble, shortNights, lanes, parse };
})();
if (typeof module !== 'undefined') module.exports = Core;
