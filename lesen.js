/* Versteht deutsche Kurztexte ohne KI: „Mo 14 Uhr Friseur“, „Bericht bis Freitag 3h“, „jeden Montag 18 Uhr Kurs bis Ende Januar“,
   „Zahnarzt auf Di 15 Uhr verschieben“, „Vorlesung am 12.1. fällt aus“. Liefert Einträge für commit() in app.js. */
const Lesen = (() => {
  const C = typeof module !== 'undefined' ? require('./core.js') : Core;
  const WD = '(?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag|mo|di|mi|do|fr|sa|so)', WL = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'];
  const wdi = w => w.toLowerCase().startsWith('sonna') ? 5 : WL.indexOf(w.toLowerCase().slice(0, 2));
  const MON = ['januar|jan', 'februar|feb', 'märz|mrz', 'april|apr', 'mai', 'juni|jun', 'juli|jul', 'august|aug', 'september|sept|sep', 'oktober|okt', 'november|nov', 'dezember|dez'], MO = `(?:${MON.join('|')})`, moi = w => MON.findIndex(m => m.split('|').includes(w.toLowerCase().replace('.', '')));
  const NW = { ein: 1, eins: 1, eine: 1, einer: 1, einem: 1, einen: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12 }, NU = `(?:\\d{1,3}|${Object.keys(NW).join('|')})`, nu = w => NW[w.toLowerCase()] ?? +w;
  const PART = { früh: 480, morgens: 480, morgen: 480, vormittag: 600, mittag: 720, nachmittag: 900, abend: 1140, nacht: 1320 };
  const E = '(?=[\\s,.!?)]|$)', p2 = n => String(n).padStart(2, '0'), rx = (s, f = 'i') => new RegExp(s, f);
  const last = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), ymd = (y, m, d) => m >= 0 && m < 12 && d >= 1 && d <= last(y, m) ? C.num(`${y}-${p2(m + 1)}-${p2(d)}`) : null;
  const yr = n => +C.str(n).slice(0, 4), mo = n => +C.str(n).slice(5, 7) - 1;
  const year = s => s ? (s.length === 2 ? 2000 + +s : +s) : 0;
  const next = (y, m, d, t) => { let r = ymd(y || yr(t), m, d); if (r !== null && !y && r < t) r = ymd(yr(t) + 1, m, d); return r; };

  /* Dauer in Minuten */
  const DUR = `(?:(?:eine?r?\\s+|ne\\s+|\\d+\\s+)?(?:halbe(?:n|r)?\\s+stunde|viertelstunde|dreiviertelstunde)|(?:anderthalb|eineinhalb|zweieinhalb|dreieinhalb)\\s+stunden?|(?:\\d+(?:[.,]\\d+)?|${Object.keys(NW).join('|')}|ne)\\s*(?:h|std\\.?|stunden?|min\\.?|minuten?)(?:\\s*(?:und\\s+)?\\d{1,2}(?:\\s*(?:min\\.?|minuten?))?(?![\\d.:]))?)`;
  function mins(s) {
    s = s.toLowerCase().trim(); let m;
    if (/halbe/.test(s)) return 30; if (/dreiviertelstunde/.test(s)) return 45; if (/viertelstunde/.test(s)) return 15;
    if (/^(anderthalb|eineinhalb)/.test(s)) return 90; if (/^zweieinhalb/.test(s)) return 150; if (/^dreieinhalb/.test(s)) return 210;
    if ((m = s.match(/^([\d.,]+|[a-zäöü]+?)\s*(h|std|stunde|min)[a-z.]*\s*(?:und\s+)?(\d{1,2})?/))) { const n = m[1] === 'ne' ? 1 : NW[m[1]] ?? parseFloat(m[1].replace(',', '.')); return Math.round(m[2] === 'min' ? n : n * 60 + (+m[3] || 0)); }
    return 0;
  }

  /* Übliche Dauer, wenn keine dasteht. 0 = Kleinigkeit ohne Platz im Kalender */
  function guess(title, due) {
    const s = title.toLowerCase();
    if (/anruf|telefon|mail|nachricht|schreiben an|antwort|überweis|bezahl|bestell|buchen|reservier|kündig|absag|abhol|abgeben|zurückgeb|zurückbring|mitnehm|mitbring|nachfrag|fragen|vereinbar|ausmachen|unterschr|gratulier|hochladen|runterladen|anmelden|abmelden|ausdruck/.test(s)) return 0;
    if (/bachelorarbeit|masterarbeit|abschlussarbeit|hausarbeit|seminararbeit/.test(s)) return 600;
    if (/präsi|präsentation|vortrag|referat|klausur|prüfung/.test(s)) return 180;
    if (/bericht|zusammenfass|protokoll|aufsatz|essay|lernen|bewerbung|steuer/.test(s)) return 120;
    if (/übung|arbeitsblatt|aufgabenblatt|kapitel|skript|nacharbeiten|vorbereiten/.test(s)) return 90;
    if (/aufräum|putz|wäsche|staubsaug|kochen|einkauf|reparier|packen/.test(s)) return 60;
    return due && !/kaufen|holen/.test(s) ? 60 : 0;
  }
  const area = s => /vorlesung|seminar|klausur|prüfung|(^|\s)(uni|fh)(\s|$)|präsi|präsentation|referat|lernen|hausarbeit|hausaufgabe|bachelor|master|skript|tutorium|übungsblatt|professor|mensa|bibliothek/i.test(s) ? 'uni' : /(^|\s)arbeit(en)?(\s|$)|schicht|meeting|kunde|chef|büro|kolleg|homeoffice/i.test(s) ? 'arbeit' : /gym|training|trainieren|laufen|joggen|sport|fitness|schwimm|fußball|yoga/i.test(s) ? 'gym' : 'privat';
  const VERB = s => { const w = (s.toLowerCase().match(/([a-zäöüß]+)[^a-zäöüß]*$/) || [])[1] || ''; return /..(en|ern|eln)$/.test(w) && !/^(treffen|essen|abendessen|mittagessen|frühstücken|grillen|ferien|termin|.*gäste|münchen|bremen|essen|garten|laden|süden|norden|westen|osten|freunden|eltern|ostern|.*ungen|.*wochen|kindern|leuten)$/.test(w); };

  const FILL = '(?:(?:und|dann|danach|außerdem|ach ja|achso|bitte|noch|ok|also|ich|wir|muss|müssen|will|möchte|sollte|soll|hab(?:e)?|nicht vergessen:?|denk an|unbedingt|auch)\\s+)+(?=\\S)';
  /* Ein einzelner Gedanke. now = Minuten seit 1970 in Ortszeit */
  function parse(text, now, habits = []) {
    const t0 = C.dayOf(now), o = { type: 'task', title: '', area: 'privat', date: '', dates: [], start: '', end: '', due: '', min: 0, freq: 0, rep: '', until: '', days: [], day: false, wd: -1, on: '', guess: false, bare: false };
    let t = ' ' + text.replace(/\s+/g, ' ').trim() + ' ', m;
    const cut = re => { const r = t.match(re); if (r) t = t.slice(0, r.index) + ' ' + t.slice(r.index + r[0].length); return r; };
    t = t.replace(rx(`^\\s*${FILL}`), ' ');

    /* Uhrzeit in Worten zu Ziffern */
    t = t.replace(rx(`(\\s(?:um|gegen|ab|halb|viertel\\s+(?:vor|nach)|dreiviertel)\\s+)(${Object.keys(NW).join('|')})${E}(?!\\s+(?:tag|woche|monat|stunde|minute))`, 'gi'), (a, b, c) => b + nu(c)).replace(rx(`\\s(${Object.keys(NW).join('|')})(\\s+uhr)${E}`, 'gi'), (a, b, c) => ' ' + nu(b) + c);
    t = t.replace(/\shalb\s+(\d{1,2})(?:\s*uhr)?(?=[\s,.!?)]|$)/gi, (a, b) => ` um ${(+b + 11) % 12 || 12}:30`).replace(/\sviertel\s+nach\s+(\d{1,2})(?:\s*uhr)?(?=[\s,.!?)]|$)/gi, (a, b) => ` um ${b}:15`).replace(/\s(?:viertel\s+vor|dreiviertel)\s+(\d{1,2})(?:\s*uhr)?(?=[\s,.!?)]|$)/gi, (a, b) => ` um ${(+b + 11) % 12 || 12}:45`).replace(/\sum\s+um\s/gi, ' um ');

    /* Häufigkeit */
    if ((m = cut(rx(`\\s(${NU})\\s*(?:x|×|mal)\\s*(?:(?:die|pro|in\\s+der)\\s+|/\\s*)?woche${E}`)))) { o.type = 'habit'; o.freq = Math.min(7, Math.max(1, nu(m[1]))); }
    else if (habits.length && (m = t.match(rx(`\\s(${NU})\\s*(?:x|×|mal)\\s`))) && habits.includes(t.replace(m[0], ' ').trim().toLowerCase())) { cut(rx(`\\s(${NU})\\s*(?:x|×|mal)\\s`)); o.type = 'habit'; o.freq = Math.min(7, Math.max(1, nu(m[1]))); }
    let daily = false; if ((m = cut(rx(`\\s(?:täglich|jeden\\s+(tag|abend|morgen|mittag|nachmittag|vormittag))${E}`)))) { daily = true; const w = (m[1] || 'tag').toLowerCase(); if (w !== 'tag') t = ` ${w === 'morgen' ? 'morgens' : w}` + t; }

    /* Tageszeit: „Freitagabend“, „heute Abend“, „morgen früh“ */
    t = t.replace(rx(`\\s(heute|gestern|übermorgen|${WD})(morgen|vormittag|mittag|nachmittag|abend|nacht)(s?)${E}`, 'gi'), (a, b, c, s) => ` ${b} ${c === 'morgen' ? 'morgens' : c}${s && c !== 'morgen' ? ' jeden' : s && c === 'morgen' ? ' jeden' : ''}`);
    t = t.replace(rx(`(\\s(?:am|${WD}))\\s+morgen${E}`, 'gi'), '$1 morgens');
    let part = null; if ((m = t.match(rx(`(?:^|\\s)(?:am\\s+|in\\s+der\\s+)?(früh|morgens|vormittags?|mittags?|nachmittags?|abends?|nachts?)${E}`))) && !/\szu\s+$/i.test(t.slice(0, m.index + 1))) { part = m[1].toLowerCase().replace(/(vormittag|mittag|nachmittag|abend|nacht)s$/, '$1'); cut(rx(`(?:^|\\s)(?:am\\s+|in\\s+der\\s+)?${m[1]}${E}`)); t = ' ' + t.trim() + ' '; }

    /* Wiederholung */
    if (cut(rx(`\\s(?:alle\\s+(?:2|zwei|14)\\s+(?:wochen|tage)|jede\\s+zweite\\s+woche|zweiwöchentlich|14-?tägig)${E}`))) o.rep = 'week2'; else if (t.match(rx(`\\sjeden\\s+(?:zweiten|2\\.)\\s+${WD}${E}`))) { t = t.replace(/\sjeden\s+(zweiten|2\.)\s/i, ' '); o.rep = 'week2'; }
    if (cut(rx(`\\s(?:jede\\s+woche|wöchentlich|immer|ab\\s+jetzt|jedes\\s+mal)${E}`))) o.rep ||= 'week';
    if (cut(rx(`\\s(?:werktags|wochentags|unter\\s+der\\s+woche)${E}`))) { o.rep ||= 'week'; o.days = [0, 1, 2, 3, 4]; }

    /* Daten: jede Angabe wird durch eine Marke ersetzt, damit das Wort davor (bis, ab, am) zählt */
    const tok = [], mark = (d, x = {}) => { tok.push({ d, ...x }); return ` ⟦${tok.length - 1}⟧ `; }, sub = (re, f) => { t = t.replace(re, (...a) => { const r = f(...a); return r === null || r === undefined ? a[0] : r; }); };
    const NR = `(\\d{1,2})\\.\\s?(?:(\\d{1,2})\\.|(${MO})\\.?)\\s?(\\d{4}|\\d{2}(?![:.\\d]|\\s*(?:uhr|h\\s|std|min|-|–|bis)))?`, mm = (a, b) => a ? +a - 1 : moi(b);
    let span = null;
    /* „Fr 8.1.“: Der Wochentag gehört zum Datum dahinter */
    t = t.replace(rx(`\\s${WD}\\.?\\s*,?\\s*(?:(?:den|dem|der)\\s+)?(?=\\d{1,2}\\.\\s?(?:\\d{1,2}\\.|(?:${MO})${E}))`, 'gi'), ' ');
    sub(rx(`\\s(?:vom\\s+|von\\s+)?(\\d{1,2})\\.\\s?(?:(\\d{1,2})\\.|(${MO})\\.?)?\\s*(?:-|–|bis(?:\\s+zum)?)\\s*${NR}(?=[\\s,!?)]|$)`), (a, d1, m1, M1, d2, m2, M2, y2) => {
      const b = next(year(y2), mm(m2, M2), +d2, t0); if (b === null) return null; const mA = m1 || M1 ? mm(m1, M1) : mo(b); let s = ymd(yr(b), mA, +d1); if (s === null) return null; if (s > b) s = ymd(yr(b) - 1, mA, +d1); span = [s, b]; return ' ';
    });
    sub(rx(`\\s(\\d{1,2})\\.\\s*(?:,|und|&|\\+)\\s*${NR}(?=[\\s,!?)]|$)`, 'gi'), (a, d1, d2, m2, M2, y) => { const b = next(year(y), mm(m2, M2), +d2, t0), s = b === null ? null : ymd(yr(b), mo(b), +d1); return s === null ? null : mark(s) + mark(b); });
    sub(rx(`\\s${NR}(?=[\\s,!?)]|$)`, 'gi'), (a, d, m1, M1, y) => { const r = next(year(y), mm(m1, M1), +d, t0); return r === null ? null : mark(r); });
    /* „Freitag, den 8.“ */
    sub(rx(`\\s(${WD})\\.?,?\\s+(?:den|dem|der)\\s+(\\d{1,2})\\.(?=[\\s,!?)]|$)`, 'gi'), (a, w, d) => { for (let k = t0; k < t0 + 370; k++) if (C.dow(k) === wdi(w) && +C.str(k).slice(8) === +d) return mark(k); return null; });
    t = t.replace(rx(`⟧\\s*\\(${WD}\\.?\\)`, 'gi'), '⟧');
    sub(rx(`\\s(?:ende|zum\\s+ende)\\s+(${MO}|des\\s+monats|diesen\\s+monats|nächsten\\s+monats)(?:\\s+(\\d{4}))?${E}|\\smonatsende${E}`, 'gi'), (a, w, y) => { let Y = +y || yr(t0), M = !w || /des|diesen/i.test(w) ? mo(t0) : /nächsten/i.test(w) ? mo(t0) + 1 : moi(w); if (M > 11) { M -= 12; Y++; } let r = ymd(Y, M, last(Y, M)); if (r < t0 && !y) r = ymd(Y + 1, M, last(Y + 1, M)); return mark(r); });
    sub(rx(`\\s(anfang|mitte)\\s+(${MO})(?:\\s+(\\d{4}))?${E}`, 'gi'), (a, w, M, y) => mark(next(+y || 0, moi(M), /mitte/i.test(w) ? 15 : 1, t0)));
    sub(rx(`\\s(ab|seit)\\s+(${MO})(?:\\s+(\\d{4}))?${E}`, 'gi'), (a, w, M, y) => ` ${w}` + mark(next(+y || 0, moi(M), 1, t0)));
    sub(rx(`\\s(bis|im)\\s+(${MO})(?:\\s+(\\d{4}))?${E}`, 'gi'), (a, w, M, y) => { let Y = +y || yr(t0); const m = moi(M); let r = ymd(Y, m, last(Y, m)); if (r < t0 && !y) r = ymd(++Y, m, last(Y, m)); return ' bis' + mark(r); });
    const wk0 = t0 - C.dow(t0);
    sub(rx(`\\s(?:(?:in\\s+der\\s+)?(über)?nächsten?r?\\s+woche\\s+(?:am\\s+)?(${WD})|(?:am\\s+)?(${WD})\\s+(?:in\\s+der\\s+)?(über)?nächsten?r?\\s+woche)${E}`, 'gi'), (a, u1, w1, w2, u2) => mark(wk0 + (u1 || u2 ? 14 : 7) + wdi(w1 || w2), { wd: wdi(w1 || w2) }));
    sub(rx(`\\sende\\s+(?:der|dieser)\\s+woche${E}`, 'gi'), () => mark(C.dow(t0) > 4 ? wk0 + 6 : wk0 + 4)); sub(rx(`\\sende\\s+nächster\\s+woche${E}`, 'gi'), () => mark(wk0 + 11));
    sub(rx(`\\s(?:am\\s+|dieses\\s+|übers\\s+)?(nächstes\\s+)?wochenende${E}`, 'gi'), (a, n) => mark(wk0 + (n ? 12 : C.dow(t0) === 6 ? 6 : 5) < t0 ? t0 : wk0 + (n ? 12 : C.dow(t0) === 6 ? 6 : 5)));
    sub(rx(`\\s(?:heute\\s+)?in\\s+(${NU})\\s+(tag|woche|monat)(?:en|n|e)?${E}`, 'gi'), (a, n, w) => { const k = nu(n); if (/tag/i.test(w)) return mark(t0 + k); if (/woche/i.test(w)) return mark(t0 + 7 * k); const M = mo(t0) + k, Y = yr(t0) + Math.floor(M / 12); return mark(ymd(Y, M % 12, Math.min(+C.str(t0).slice(8), last(Y, M % 12)))); });
    sub(rx(`\\s(?:in\\s+der\\s+)?nächsten?r?\\s+woche${E}`, 'gi'), () => ' bis' + mark(wk0 + 13, { week: 1 })); sub(rx(`\\s(?:in\\s+)?dieser?\\s+woche${E}`, 'gi'), () => ' bis' + mark(wk0 + 6, { week: 0 }));
    sub(rx(`\\s(heute|übermorgen|morgen|gestern)${E}`, 'gi'), (a, w) => mark(t0 + { heute: 0, morgen: 1, übermorgen: 2, gestern: -1 }[w.toLowerCase()], { said: 1 }));
    /* Wochentage: Liste, Bereich, „montags“ */
    if ((m = t.match(rx(`\\s(${WD})s(?:\\s*(?:,|und|&|\\+)\\s*(${WD})s)*${E}`))) && !/^(mos|dis|mis|dos|frs|sas|sos)$/i.test(m[1] + 's')) { o.rep ||= 'week'; o.days = m[0].split(/,|\sund\s|&|\+/i).map(x => wdi(x.trim())); t = t.replace(m[0], ' '); }
    const each = rx(`\\s(jede[nrsm]?)\\s+(?=${WD}${E})`); if (each.test(t)) { t = t.replace(each, ' '); o.rep ||= 'week'; }
    if ((m = t.match(rx(`\\s(?:am\\s+|von\\s+)?(${WD})\\.?\\s*(?:-|–|bis)\\s*(${WD})${E}`)))) { const a = wdi(m[1]); let b = wdi(m[2]); if (b < a) b += 7; o.days = Array.from({ length: b - a + 1 }, (_, i) => (a + i) % 7); o.range = true; t = t.replace(m[0], ' '); }
    else if ((m = t.match(rx(`\\s(?:am\\s+)?(${WD})(?:\\s*(?:,|und|&|\\+)\\s*(?:am\\s+)?${WD})+${E}`)))) { o.days = m[0].replace(/\sam\s/gi, ' ').split(/,|\sund\s|&|\+/i).map(x => wdi(x.trim())); t = t.replace(m[0], ' '); }
    const day1 = w => { const k = (wdi(w) - C.dow(t0) + 7) % 7; return t0 + k; };
    if (!o.days.length) sub(rx(`\\s(?:(?:am|diesen|kommenden|nächsten)\\s+)?(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag|mo|di|mi|do|fr|sa)\\.?${E}`, 'gi'), (a, w) => mark(day1(w), { wd: wdi(w) }));
    if (!o.days.length) sub(/\s(am\s+so|bis\s+so|nächsten\s+so|So)\.?(?=\s+(?:\d|um|ab|von|früh|⟦)|\s*$)|\s(am|bis|nächsten)\s+so(?=[\s,.!?)]|$)/g, a => (/bis/.test(a) ? ' bis' : '') + mark(day1('so'), { wd: 6 }));
    sub(rx(`\\s(am|den|zum|bis(?:\\s+zum)?|ab(?:\\s+dem)?)\\s+(\\d{1,2})\\.(?=[\\s,!?)]|$)`, 'gi'), (a, w, d) => { let Y = yr(t0), M = mo(t0), r = ymd(Y, M, +d); if (r === null || r < t0) { if (++M > 11) { M = 0; Y++; } r = ymd(Y, M, +d); } return r === null ? null : ` ${w}` + mark(r); });

    /* Uhrzeiten */
    const has = tok.length || o.days.length || o.rep || daily, h24 = (h, lit) => { h = +h; if (h === 24) h = 0; if (part && /nachmittag|abend|mittag/.test(part) && h < 12 && !(part === 'mittag' && h > 9)) return h + 12; if (!lit && !part && h >= 1 && h <= 5) return h + 12; return h; };
    const T = '(\\d{1,2})(?:[:.](\\d\\d))?', ok = (h, q) => +h < 25 && +(q || 0) < 60; let s = null, e = null;
    if ((m = t.match(rx(`\\s(von\\s+|zwischen\\s+)?${T}\\s*(uhr)?\\s*(?:-|–|bis|und)\\s*${T}\\s*(uhr)?${E}`))) && (m[1] || m[4] || m[7] || m[3] && m[6] || /:\d\d/.test(m[0]) || has && !/(kapitel|seiten?|s\.|aufgaben?|blatt|übung|teil|punkte?|level|nr\.?)\s*$/i.test(t.slice(0, m.index))) && (!/und/i.test(m[0]) || m[1] || m[7]) && ok(m[2], m[3]) && ok(m[5], m[6])) {
      const a = h24(m[2], m[2][0] === '0') * 60 + +(m[3] || 0); let b = (+m[5] % 24) * 60 + +(m[6] || 0); if (b <= a && b + 720 > a && b < 720) b += 720; s = a; e = b % 1440; t = t.replace(m[0], ' ');
    } else if ((m = t.match(rx(`\\s(um|gegen|ab|bis|von)\\s+(?:ca\\.?\\s+|etwa\\s+|so\\s+)?${T}\\s*(?:uhr)?(?:\\s+(\\d\\d))?${E}(?!\\s*(?:x|mal|h|std|stunden?|min|minuten?|tag|woche|€|euro|seiten)[\\s.,])`))) && ok(m[2], m[3]) && (/um|gegen/i.test(m[1]) || /uhr|:/i.test(m[0]) || has)) { const v = h24(m[2], m[2][0] === '0') * 60 + +(m[3] || m[4] || 0); t = t.replace(m[0], /bis/i.test(m[1]) ? ' ⟦bis⟧ ' : ' '); if (/bis/i.test(m[1])) e = v; else s = v; }
    else if ((m = t.match(rx(`\\s${T}\\s*uhr(?:\\s+([0-5]\\d)(?!\\s*(?:h|std|stunden?|min|minuten?|x|seiten)(?:[\\s.,]|$)))?${E}`)) || t.match(rx(`\\s(\\d{1,2}):(\\d\\d)${E}`))) && ok(m[1], m[2])) { s = h24(m[1], m[1][0] === '0') * 60 + +(m[2] || m[3] || 0); t = t.replace(m[0], ' '); }

    /* Dauer */
    if ((m = cut(rx(`\\sin\\s+(${DUR})${E}`)))) { const a = Math.ceil((now + mins(m[1])) / 15) * 15; s = a % 1440; tok.push({ d: C.dayOf(a), pre: 'am' }); }
    if ((m = cut(rx(`\\s(?:für\\s+|dauert\\s+|dauer:?\\s+|jeweils\\s+|je\\s+|ca\\.?\\s*|etwa\\s+|ungefähr\\s+|circa\\s+|~)*(${DUR})(?:\\s+lang)?${E}`)))) o.min = mins(m[1]);

    /* Wort vor der Marke */
    t = t.replace(/\s((?:(?:bis|spätestens|vor|ab|seit|nach|am|den|dem|der|zum|zur|vom|von|im|in|für|fällig|deadline|einschließlich)\s+)*)⟦(\d+)⟧/gi, (a, w, i) => { tok[+i].pre = /bis|spätestens|vor|fällig|deadline/i.test(w) ? 'bis' : /ab\s|seit|vom|von/i.test(w + ' ') ? 'ab' : 'am'; return ' '; });
    const endOnly = /⟦bis⟧/.test(t); t = t.replace(/⟦[^⟧]*⟧/g, ' ');
    const by = tok.find(x => x.pre === 'bis'), at = tok.filter(x => x.pre !== 'bis');
    /* Wochentag, der heute schon vorbei ist, meint nächste Woche */
    for (const x of tok) if (x.wd >= 0 && x.d === t0 && (s === null || s <= now % 1440)) x.d += 7;
    const late = v => at.length && at[0].d === t0 && v <= now % 1440 ? Math.min(1410, Math.ceil((now % 1440 + 15) / 30) * 30) : v; // „heute Abend“, wenn der Abend schon läuft
    if (part && s === null && (at.length || o.days.length || (o.rep || daily) && !habits.length)) s = late(PART[part] ?? PART.abend); else if (part && s === null && !daily) { if (!by) { s = PART[part]; if (!at.length) tok.push({ d: s <= now % 1440 ? t0 + 1 : t0, pre: 'am' }), at.push(tok.at(-1)); } }

    /* Titel säubern */
    const L = '(?:am|um|bis|von|vom|ab|zum|zur|in|im|für|immer|jeden|dauert|ca\\.?|etwa|jeweils|je|spätestens|und|gegen|auf|dann|wieder|dabei|vor)';
    t = t.replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').trim(); for (let k = 0; k < 4; k++) t = t.replace(rx(`[\\s,;.:–-]+${L}$|^${L}$`), '').replace(/^[\s,;.:–-]+|[\s,;:–-]+$/g, '').replace(rx(`^${FILL}`), '').replace(/^(?:um|bis|ab|von|vom)\s+(?=(\S+))/i, (p, w) => text.toLowerCase().includes(p.toLowerCase().trim() + ' ' + w.toLowerCase()) ? p : '').replace(/^(?:immer|jeden|spätestens|(?:ist|steht|findet|kommt|gibt es|haben)(?:\s+(?:der|die|das|ein|eine|mein|meine))?|einen|eine|ein)\s+(?=\S)/i, '').trim();
    t = t.replace(/([^.])\.$/, '$1').replace(/\s*,\s*,\s*/g, ', '); o.bare = !t; o.title = t ? t[0].toUpperCase() + t.slice(1) : '';
    o.area = area(text); o.day = tok.length > 0 || o.days.length > 0 || !!span; o.wd = tok.find(x => x.wd >= 0)?.wd ?? -1; if (tok.some(x => x.said)) o.said = true; o.by = !!by; if (by?.week !== undefined) o.week = by.week;
    if (s !== null) { o.start = C.hm(s); o.end = C.hm(e ?? s + (o.min || 60)); o.long = e !== null || !!o.min; } else if (endOnly && e !== null) o.to = C.hm(e);

    /* Art bestimmen */
    if (o.type === 'habit') return o;
    if (daily) { if (o.start) { o.type = 'event'; o.rep = 'day'; o.date = C.str(at[0]?.d ?? (C.min(o.start) <= now % 1440 ? t0 + 1 : t0)); if (by) o.until = C.str(by.d); } else { o.type = 'habit'; o.freq = 7; } return o; }
    if (span) { o.type = 'event'; o.date = C.str(span[0]); if (!o.start || span[1] > span[0]) { o.rep = span[1] > span[0] ? 'day' : ''; o.until = o.rep ? C.str(span[1]) : ''; } return o; }
    if (o.rep || o.days.length) {
      const from = at.find(x => x.pre === 'ab')?.d ?? at.find(x => !(x.wd >= 0))?.d ?? t0; if (!o.days.length && at.some(x => x.wd >= 0)) o.days = [at.find(x => x.wd >= 0).wd];
      if (o.days.length) {
        o.type = 'event'; if (by && o.rep) o.until = C.str(by.d);
        o.dates = o.days.map(w => { let d = from + (w - C.dow(from) + 7) % 7; if (d === t0 && o.start && C.min(o.start) <= now % 1440) d += 7; return C.str(d); }); o.date = o.dates[0];
        if (o.range && !o.rep) { const a = C.num(o.date); o.dates = o.days.map((_, i) => C.str(a + i)); }
        if (o.range && !o.rep && !o.start) { o.dates = []; o.rep = 'day'; o.until = C.str(C.num(o.date) + o.days.length - 1); }
        return o;
      }
    }
    if (o.start && !by) { o.type = 'event'; o.dates = (at.length ? at.map(x => x.d) : [s <= now % 1440 ? t0 + 1 : t0]).map(C.str); o.date = o.dates[0]; if (o.rep && at.length) o.days = [C.dow(at[0].d)]; return o; }
    const verb = VERB(o.title);
    if (at.length && !by && !verb && !o.min && !o.to && !/abgeben|fertig/i.test(o.title) && o.title) { o.type = 'event'; o.dates = at.map(x => C.str(x.d)); o.date = o.dates[0]; return o; }
    const d = by || at[0]; if (d) o.due = C.str(d.d); if (by && at.length) o.on = C.str(at[0].d); else if (at.length) o.on = o.due; if (o.to && !d) o.due = C.str(C.min(o.to) <= now % 1440 ? t0 + 1 : t0);
    if (!o.min) { o.min = guess(o.title, o.due); o.guess = o.min > 0; } else o.min = Math.min(720, Math.ceil(o.min / 15) * 15);
    return o;
  }

  /* Text in einzelne Gedanken zerlegen. Stücke, die nur aus Zeitangaben bestehen, gehören zum Nachbarn. */
  function split(text, now, habits) {
    const out = [], DAY = `(?:heute|morgen|übermorgen|(?:am\\s+|jeden\\s+|nächsten\\s+)?${WD}|(?:am\\s+)?\\d{1,2}\\.\\s?\\d{1,2}\\.)`;
    for (let line of text.split(/\n|;|•|·/)) {
      line = line.replace(/^\s*(?:[-*–]|\d+[.)])\s+/, '').replace(rx(`(?<=^|\\s)(${WD})\\.?,\\s*(?=(?:(?:den|dem|der)\\s+)?\\d{1,2}\\.)`, 'gi'), '$1 ').trim(); if (!line) continue; let head = '', m;
      if ((m = line.match(rx(`^(${DAY}(?:\\s+(?:früh|abend|mittag|nachmittag|vormittag))?)\\s*:\\s*(.+)$`)))) { head = m[1]; line = m[2]; }
      const full = p => !p.bare && (p.day || p.start || p.type === 'habit' || VERB(p.title)), ends = rx(`(?:\\d{1,2}\\.|${WD}s?|heute|morgen)$`);
      const bits = line.split(/,(?!\d)\s*|(?<=[a-zäöüß)]{3})[.!?]\s+(?=[A-ZÄÖÜ])|\s+(?:außerdem|ansonsten|und dann|dann noch|ach ja)\s+/i).flatMap(b => {
        const r = []; for (const x of b.split(/\s+und\s+/i)) { // „Milch und Eier kaufen“ bleibt zusammen, zwei vollständige Gedanken nicht
          const l = r.at(-1), p = l !== undefined && parse(x, now, habits); l !== undefined && !(ends.test(l) && rx(`^${DAY}`).test(x)) && full(parse(l, now, habits)) && full(p) && (/\s/.test(x.trim())) ? r.push(x) : l === undefined ? r.push(x) : r[r.length - 1] = l + ' und ' + x;
        } return r;
      }).map(x => x.trim()).filter(Boolean);
      const join = []; for (const b of bits) { const p = parse(b, now, habits), prev = join.at(-1); if (prev !== undefined && (p.bare || /^(und|oder)\s/i.test(b) && !p.day && !p.start && !VERB(prev))) join[join.length - 1] = prev + ' , ' + b; else if (prev !== undefined && parse(prev, now, habits).bare) join[join.length - 1] = prev + ' ' + b; else join.push(b); }
      for (const b of join) out.push(head && !parse(b, now, habits).day ? `${b} ${head}` : b);
    }
    return out;
  }

  /* ---------- Bestehende Einträge ---------- */
  const STOP = /^(der|die|das|den|dem|des|eine?n?|meine?n?|bitte|termine?|aufgabe|to|do|todo|habit|am|um|vom|zum|zur|im|in|und|ist|mal|alle|komplett|ganz|ganze|serie|slot|block)$/;
  const words = s => s.toLowerCase().split(/[^a-zäöüß0-9]+/).filter(w => w && !STOP.test(w)), like = (a, b) => a === b || b.length > 3 && (a.startsWith(b) || b.startsWith(a) && a.length > 3 && b.length - a.length < 3) || b.length > 5 && a.includes(b);
  const occ = (e, d) => C.isD(d) && C.expand([e], C.num(d), C.num(d)).some(x => x.day === C.num(d));
  const nextOcc = (e, now, wd = -1) => { const t = C.dayOf(now), x = C.expand([e], t, t + 370).find(x => x.e > now && (wd < 0 || C.dow(x.day) === wd)); return x ? C.str(x.day) : ''; };
  function known(docs, now) {
    const t = C.dayOf(now), r = [];
    for (const e of docs) {
      if (e.t === 'event' && C.isD(e.date)) { const next = nextOcc(e, now); if (next) r.push({ id: e.id, kind: e.task ? 'slot' : 'event', name: e.title, e, next }); }
      else if (e.t === 'task' && (!e.done || e.done >= C.str(t - 14))) r.push({ id: e.id, kind: 'task', name: e.title, e, next: '', past: !!e.done });
      else if (e.t === 'habit') r.push({ id: e.id, kind: 'habit', name: e.name, e, next: '' });
    }
    return r.sort((a, b) => a.next.localeCompare(b.next));
  }
  const PARTI = { gelesen: 'lesen', gelernt: 'lernen', trainiert: 'training', meditiert: 'meditieren', gelaufen: 'laufen' };
  const TODO = /foto|bild|mail|datei|daten|(^|\s)apps?(\s|$)|konto|account|abo|video|nachricht|chat|cache|verlauf|müll|fleck|vertrag/i;

  function command(s, now, K) {
    s = s.trim().replace(/([a-zäöüß0-9])[!?]+$/i, '$1').replace(/([a-zäöüß]{3})\.$/i, '$1').replace(/^(?:bitte|und|dann)\s+/i, ''); const src = s; let m, op = '', name = '', to = '', weak = false, x = {};
    const q = re => (m = s.match(re));
    if (q(/^(.+?)\s+(?:umbenennen|umnennen)\s+(?:in|zu)\s+(.+)$/i) || q(/^(.+?)\s+heißt\s+(?:jetzt|nun|ab jetzt)\s+(.+)$/i)) { op = 'title'; name = m[1]; to = m[2]; }
    else if (q(/^(.+?)\s+(?:(?:ist|sind|findet|läuft|ab jetzt|jetzt|immer|nur noch|doch)\s+)+online(?:\s+statt)?$/i)) { op = 'online'; name = m[1]; weak = true; }
    else if (q(/^(.+?)\s+ab\s+(.+?)\s+(?:nicht mehr|vorbei|zu ende)$/i)) { op = 'until'; name = m[1]; to = 'ab ' + m[2]; }
    else if (q(/^(.+?)\s+(?:endet|(?:(?:geht|läuft|ist|soll|noch)\s+)*nur(?:\s+noch)?\s+bis|(?:geht|läuft)\s+(?:noch\s+)?bis)\s+(?:zum\s+|am\s+)?(.+?)(?:\s+(?:gehen|laufen|sein))?$/i)) { op = 'until'; name = m[1]; to = 'bis ' + m[2]; weak = true; }
    else if (q(/^(.+?)\s+(?:fällt|fallen)\s+(?:(.+?)\s+)?aus$/i) || q(/^(.+?)\s+(?:ist|wurde|sind)\s+(?:(.+?)\s+)?(?:abgesagt|ausgefallen)$/i) || q(/^(.+?)\s+entfällt(?:\s+(.+))?$/i) || q(/^(.+?)\s+(?:ausfallen lassen|abgesagt)()$/i)) { op = 'off'; name = m[1] + ' ' + (m[2] || ''); }
    else if (q(/^(?:(.+?)\s+)?keine?n?\s+(.+?)(?:\s+mehr)?$/i)) { op = 'off'; name = (m[1] || '') + ' ' + m[2]; weak = true; }
    else if (q(/^(?:lösche?|entferne?|streiche?)\s+(.+?)(?:\s+(?:raus|weg))?$/i) || q(/^(.+?)\s+(?:löschen|entfernen|streichen|rausnehmen|rausstreichen)$/i)) { op = 'delete'; name = m[1]; }
    else if (q(/^(.+?)\s+(?:kann weg|kommt weg|weg|raus)$/i)) { op = 'delete'; name = m[1]; weak = true; }
    else if (q(rx(`^(?:verschiebe?\\s+|verlege?\\s+)?(.+?)\\s+(?:um\\s+)?(${DUR})\\s+(später|früher|nach\\s+hinten|nach\\s+vorne?|länger|kürzer)(?:\\s+(?:verschieben|verlegen|machen))?$`))) { op = 'shift'; name = m[1]; x.by = mins(m[2]) * (/früher|vorn|kürzer/i.test(m[3]) ? -1 : 1); x.len = /länger|kürzer/i.test(m[3]); }
    else if (q(/^(?:verschiebe?|verlege?)\s+(.+?)\s+(?:auf|zu|nach)\s+(.+)$/i) || q(/^(.+?)\s+(?:auf|zu)\s+(.+?)\s+(?:verschieben|verlegen|verschoben|verlegt)$/i) || q(/^(.+?)\s+(?:verschieben|verlegen|verschoben|verlegt)\s+(?:auf|zu)\s+(.+)$/i)) { op = 'move'; name = m[1].replace(/\s+(?:ist|wurde)$/i, ''); to = m[2]; }
    else if (q(/^(.+?)\s+statt\s+(?:um\s+|am\s+)?\S+(?:\s+uhr)?\s+(?:erst\s+|schon\s+)?((?:um|am)\s+.+)$/i) || q(/^(.+?)\s+((?:am|um|auf)\s+.+?)\s+statt\s+.+$/i)) { op = 'move'; name = m[1]; to = m[2]; weak = true; }
    else if (q(/^(.+?)\s+(?:doch|jetzt|stattdessen|ab jetzt|nun)\s+(?:erst\s+|schon\s+)?((?:(?:immer|bis|am|um|von|ab|jeden|auf)\s+)?(?:.+))$/i)) { op = 'move'; name = m[1].replace(/\s+(?:ist|wird)$/i, ''); to = m[2]; weak = true; if (/jetzt|nun/i.test(s.slice(m[1].length)) && !/doch/i.test(s)) x.all = /ab jetzt/i.test(s); }
    else if (q(rx(`^(.+?)\\s+auf\\s+((?:den\\s+)?(?:\\d|${WD}${E}|heute|morgen|übermorgen|nächste).*)$`))) { op = 'move'; name = m[1]; to = m[2]; weak = true; }
    else if (q(rx(`^(.+?)\\s+(?:dauert|braucht)\\s+(?:(?:jetzt|nur|doch|ca\\.?|etwa|noch)\\s+)*(${DUR})$`))) { op = 'len'; name = m[1]; x.min = mins(m[2]); weak = true; }
    else if (q(/^(.+?)\s+(?:(?:ist|sind)\s+)?(?:doch|noch|wieder)\s+(?:nicht\s+fertig|offen)$/i)) { op = 'reopen'; name = m[1]; weak = true; }
    else if (q(/^(.+?)\s+(?:(?:ist|sind|habe ich|hab ich)\s+)?(?:fertig|erledigt|geschafft|gemacht|abhaken|abgehakt|abgegeben)$/i)) { op = 'done'; name = m[1]; weak = true; }
    else if (q(/^(?:(heute|gestern|ich habe?|hab)\s+)*(gelesen|gelernt|trainiert|meditiert|gelaufen)(?:\s+(heute|gestern))?$/i)) { op = 'done'; name = PARTI[m[2].toLowerCase()] + (/gestern/i.test(s) ? ' gestern' : ''); weak = true; }
    else if (q(/^(.+?)\s+(?:pausieren|pause machen|pausiert)$/i)) { op = 'pause'; name = m[1]; weak = true; }
    else if (q(/^(.+?)\s+(?:wieder\s+)?(?:einschalten|aktivieren|wieder\s+(?:starten|anfangen|aufnehmen))$/i)) { op = 'resume'; name = m[1]; weak = true; }
    if (!op) return null;
    const none = why => weak ? null : [{ op: 'missing', title: why, src }];
    name = name.replace(/\s(?:von|vom)\s*$/i, ' ').trim(); const p = parse(name, now), w = words(p.title); if (!w.length) return none(`Nicht erkannt: „${src}“`);
    let hit = K.filter(k => k.kind !== 'slot' && (op === 'reopen' ? k.kind === 'task' : !k.past) && w.every(b => words(k.name).some(a => like(a, b))));
    if (op === 'pause' || op === 'resume') hit = hit.filter(k => k.kind === 'habit'); if (op === 'online' || op === 'until' || op === 'off') hit = hit.filter(k => k.kind === 'event');
    if (op === 'until') hit = hit.filter(k => k.e.rep); if (op === 'done') hit = hit.filter(k => k.kind !== 'event');
    const same = hit.filter(k => words(k.name).join(' ') === w.join(' ')); if (same.length) hit = same;
    if (!hit.length) return op === 'delete' && TODO.test(name) ? null : none(`Nicht gefunden: „${p.title}“`);

    if (op === 'off') weak = false;

    /* Tag im Namen: „Arbeit am 7.1.“, „Arbeit donnerstags“ */
    const series = !!p.rep || /(^|\s)(alle|ganze|komplett|serie|immer)(\s|$)/i.test(name) || x.all, dates = p.dates.length ? p.dates : p.date ? [p.date] : p.due ? [p.due] : [], list = [];
    if (p.day && op !== 'done') {
      const wd = p.wd >= 0 ? p.wd : p.days[0] ?? -1, ev = hit.filter(k => k.kind === 'event');
      if (series) { const h = ev.filter(k => p.days.length ? p.days.includes(C.dow(C.num(k.e.date))) : true); if (!h.length) return none(`Nicht gefunden: „${name}“`); for (const k of h) list.push([k, '']); }
      else if (p.week !== undefined && p.by) { const a = C.dayOf(now) - C.dow(C.dayOf(now)) + 7 * p.week; for (const k of ev) for (const y of C.expand([k.e], a, a + 6)) if (y.day >= a) list.push([k, C.str(y.day)]); }
      else for (const d of dates) { let h = ev.filter(k => occ(k.e, d)).map(k => [k, d]); if (!h.length && wd >= 0) h = ev.map(k => [k, nextOcc(k.e, now, wd)]).filter(z => z[1]).sort((a, b) => a[1].localeCompare(b[1])).slice(0, 1); if (!h.length) { const ids = hit.filter(k => k.kind === 'task').map(k => k.id); h = K.filter(k => k.kind === 'slot' && ids.includes(k.e.task) && k.e.date === d).map(k => [k, d]); } list.push(...h); }
      if (!list.length) return none(`Nicht gefunden: „${name}“`);
    } else for (const k of hit) list.push([k, '']);
    let L = p.start && op !== 'move' || p.start && list.length > 1 ? list.filter(([k]) => k.e.start === p.start) : list; if (!L.length) L = list;
    const names = [...new Set(L.map(([k]) => k.name))]; if (names.length > 1) return [{ op: 'missing', title: `Mehrere Einträge passen: ${names.slice(0, 4).join(', ')}`, src }];
    if (new Set(L.map(([k]) => k.kind)).size > 1) L = L.filter(([k]) => k.kind === (op === 'done' ? 'task' : 'event'));
    const R = (k, op, date, set) => ({ op, id: k.id, title: k.name, date: k.e.rep || k.kind === 'habit' ? date : '', set });

    if (op === 'delete') return L.map(([k, d]) => R(k, 'delete', d));
    if (op === 'off') { if (L.some(z => z[1])) return L.map(([k, d]) => R(k, 'delete', d)); if (series) return L.map(([k]) => R(k, 'delete', '')); const k = L[0][0]; return [R(k, 'delete', k.e.rep ? k.next : '')]; }
    if (op === 'done') return [R(L[0][0], 'done', p.day && p.said ? (dates[0] || '') : '')];
    if (op === 'reopen') return [R(L[0][0], 'reopen', '')];
    if (op === 'pause' || op === 'resume') return [R(L[0][0], 'change', '', { paused: op === 'pause' })];
    if (op === 'title') return L.map(([k, d]) => R(k, 'change', d, { title: to[0].toUpperCase() + to.slice(1) }));
    if (op === 'online') return L.map(([k, d]) => R(k, 'change', d, { travel: 0 }));
    if (op === 'until') { const z = parse('x ' + to, now), d = z.due || z.date; if (!d) return none(`Nicht erkannt: „${src}“`); return L.map(([k]) => R(k, 'change', '', { until: /^ab/.test(to) ? C.str(C.num(d) - 1) : d })); }
    if (L.length > 1 && !series) L = L.sort((a, b) => (a[1] || a[0].next).localeCompare(b[1] || b[0].next)).slice(0, 1);
    if (op === 'len' || op === 'shift') return L.map(([k, d]) => {
      const e = k.e; if (k.kind === 'task') return op === 'len' || x.len ? R(k, 'change', '', { min: Math.max(15, op === 'len' ? x.min : (e.min || 0) + x.by) }) : null; if (k.kind === 'habit' || !C.isT(e.start)) return null;
      const s = C.min(e.start), l = ((C.min(e.end) - s) + 1440) % 1440 || 60, D = d || (e.rep && op === 'shift' && !x.len ? k.next : ''); return R(k, 'change', D, op === 'len' ? { end: C.hm(s + x.min) } : x.len ? { end: C.hm(s + Math.max(15, l + x.by)) } : { start: C.hm(s + x.by), end: C.hm(s + x.by + l) });
    }).filter(Boolean);

    /* Verschieben */
    const z = parse('x ' + to.replace(/^(?:den|dem)\s+/i, ''), now); if (z.title.toLowerCase() !== 'x' || !z.day && !z.start && !z.min && !z.to) return none(`Nicht erkannt: „${src}“`);
    const nd = z.day ? z.date || z.due : ''; return L.map(([k, d]) => {
      const e = k.e, set = {}; if (k.kind === 'habit') return null;
      if (k.kind === 'task') { if (nd) set.due = nd; if (z.min && !z.guess) set.min = z.min; return Object.keys(set).length ? R(k, 'change', '', set) : null; }
      if (z.start) { set.start = z.start; if (z.long) set.end = z.end; } if (z.to) set.end = z.to;
      const all = e.rep && !d && (series || z.rep || x.all); if (nd && !all) set.date = nd; if (all && z.days.length) { const o = C.num(e.date); set.date = C.str(o - C.dow(o) + z.days[0]); }
      if (set.date && !z.rep && z.wd >= 0 && e.rep && !all) { const o = C.num(d || k.next); set.date = C.str(o - C.dow(o) + z.wd); }
      return R(k, 'change', e.rep && !all ? d || k.next : '', set);
    }).filter(Boolean);
  }

  /* Alles zusammen. docs = alle Einträge mit id. Gibt eine Liste für commit() zurück. */
  function read(text, docs, now) {
    const K = known(docs, now), hb = docs.filter(d => d.t === 'habit').map(d => d.name.toLowerCase()), out = [];
    for (const s of split(text, now, hb)) {
      const c = command(s, now, K); if (c?.length) { out.push(...c); continue; }
      const p = parse(s, now, hb); if (p.bare) { out.push({ op: 'missing', title: `Nicht erkannt: „${s}“`, src: s }); continue; }
      if (p.type === 'event' && p.start) { // gleiche Serie mit neuer Uhrzeit ist eine Korrektur
        const n = words(p.title).join(' '), h = K.filter(k => k.kind === 'event' && words(k.name).join(' ') === n && (p.rep ? k.e.rep && p.days.includes(C.dow(C.num(k.e.date))) : !p.day));
        if (h.length === 1) { const e = h[0].e, set = { start: p.start }; if (p.long) set.end = p.end; if (p.until) set.until = p.until; out.push({ op: 'change', id: h[0].id, title: h[0].name, date: '', set }); continue; }
      }
      if (p.to && p.type === 'task') { // „Arbeit am 7.1. bis 15 Uhr“
        const n = words(p.title).join(' '), h = K.filter(k => k.kind === 'event' && C.isT(k.e.start) && words(k.name).join(' ') === n && (!p.day || occ(k.e, p.due))); if (h.length === 1) { out.push({ op: 'change', id: h[0].id, title: h[0].name, date: h[0].e.rep ? p.day ? p.due : h[0].next : '', set: { end: p.to } }); continue; }
      }
      const b = { type: p.type, title: p.title.slice(0, 160), area: p.area, start: p.start, end: p.end, rep: p.rep, until: p.until, due: p.due, min: p.type === 'task' ? p.min : 0, freq: p.freq, guess: p.guess, on: p.on };
      if (p.type === 'event' && p.dates.length > 1) for (const d of p.dates) out.push({ ...b, date: d }); else out.push({ ...b, date: p.date });
    }
    return out;
  }
  return { parse, split, read, mins, words, occ, nextOcc, known, area };
})();
if (typeof module !== 'undefined') module.exports = Lesen;
