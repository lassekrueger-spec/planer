/* Jahresziele: liest „12 Bücher lesen, 3x pro Woche Training, Führerschein bis Juni“ und rechnet Stand und Tempo aus.
   by = woran gemessen wird: num (selbst zählen), schritt (Schritte abhaken), habit, gym (Trainingstage), lern (Lernstunden), kg (Körpergewicht).
   Zahlen, die der Planer schon kennt, zählt er selbst mit. Dafür bekommt er in ctx Funktionen aus app.js. */
const Ziele = (() => {
  const C = typeof Core === 'undefined' ? require('./core.js') : Core;
  const MON = ['jan', 'feb', 'mär|maer', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dez'], AUTO = ['habit', 'gym', 'lern'];
  const y0 = y => C.num(y + '-01-01'), y1 = y => C.num(y + '-12-31'), zahl = s => parseFloat(s.replace(/\.(?=\d{3})/g, '').replace(',', '.'));

  /* „bis Ende Juni“, „bis 30.6.“ */
  function due(s, year) {
    const m = s.match(/(?:^|\s)bis\s+(?:spätestens\s+)?(?:zum\s+)?(?:(anfang|mitte|ende)\s+)?(?:(\d{1,2})\.\s?(?:(\d{1,2})\.?|(?=\s?[a-zä]{3}))\s?)?([a-zä]+)?(?:\s*(?:20\d\d))?/i); if (!m) return null;
    const mo = m[3] ? +m[3] - 1 : MON.findIndex(x => new RegExp('^(?:' + x + ')', 'i').test(m[4] || '')); if (mo < 0 || mo > 11) return /^bis (zum )?(jahresende|ende)/i.test(m[0].trim()) ? { cut: m[0], d: '' } : null;
    const last = new Date(Date.UTC(year, mo + 1, 0)).getUTCDate(), d = m[2] ? Math.min(+m[2], last) : /anfang/i.test(m[1]) ? 7 : /mitte/i.test(m[1]) ? 15 : last;
    return { cut: m[3] && m[4] ? m[0].replace(/\s*[a-zä]+$/i, '') : m[0], d: d ? C.str(Date.UTC(year, mo, d) / 864e5) : '' };
  }
  function one(s, habits, year, ctx) {
    s = s.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, '').replace(/\s+/g, ' ').trim().replace(/[.!]+$/, m => /\d\.$/.test(s) ? m : ''); if (!s) return null;
    const g = { t: 'goal', year, title: '', area: 'privat', by: 'schritt', unit: '', from: 0, to: 0, due: '' }, u = due(s, year); if (u) { g.due = u.d; s = s.replace(u.cut, ' ').replace(/\s+/g, ' ').trim(); }
    if (!s) return null; g.title = (s[0].toUpperCase() + s.slice(1)).slice(0, 120); const low = s.toLowerCase();
    if (/klausur|studium|semester|bachelor|master|uni\b|lern|note|credit|ects/.test(low)) g.area = 'uni'; else if (/arbeit|job|praktik|gehalt|chef/.test(low)) g.area = 'arbeit'; else if (/gym|train|marathon|lauf|joggen|kg\b|liegestütz|klimmz|bank|kniebeug|sport|kilometer|km\b/.test(low)) g.area = 'gym';
    const sport = /train|gym|workout|krafttrain/.test(low), hb = habits.find(h => low.split(/[^a-zäöüß]+/).includes(h.name.toLowerCase()));
    const wk = low.match(/(\d)\s*(?:x|×|mal)\s*(?:pro|die|in der|jede|je)\s*woche/), day = /täglich|jeden tag/.test(low), n = wk ? +wk[1] : day ? 7 : 0;
    if (n) {
      g.to = Math.round(n * ((g.due ? C.num(g.due) : y1(year)) - Math.max(y0(year), ctx.today) + 1) / 7); g.unit = sport ? 'Trainings' : hb ? 'Tage' : 'Mal'; g.by = sport ? 'gym' : hb ? 'habit' : 'num'; if (g.by === 'habit') g.habit = hb.id; return g;
    }
    const m = s.match(/(?:^|\s)(\d{1,3}(?:\.\d{3})+|\d+(?:,\d+)?)\s*(€|%|[a-zäöüß×]+)?/i); if (!m || /\b(?:unter|mit|in|schnitt|note)\s+\d/i.test(s)) return g;
    const v = zahl(m[1]), w = (m[2] || '').toLowerCase(); if (!(v > 0) || /^20\d\d$/.test(m[1]) || !m[2]) return g;
    g.to = v; g.by = 'num'; g.unit = /^(x|×|mal)$/.test(w) ? 'Mal' : /^euro$/.test(w) ? '€' : /^(h|std|stunden?)$/.test(w) ? 'Std' : /^(km|kilometer)$/.test(w) ? 'km' : m[2];
    if (w === 'kg' && (/wieg|gewicht|\bauf \d/.test(low) || v >= 40 && /^\d+(?:[.,]\d+)?\s*kg$/.test(low))) { g.by = 'kg'; g.from = ctx.kg || null; }
    else if (sport && /^(x|×|mal|trainings?|trainingstage|einheiten|workouts?|tage)$/.test(w)) { g.by = 'gym'; g.unit = 'Trainings'; }
    else if (/lern/.test(low) && g.unit === 'Std') g.by = 'lern';
    else if (hb && /^(x|×|mal|tage?)$/.test(w)) { g.by = 'habit'; g.habit = hb.id; g.unit = 'Tage'; }
    return g;
  }
  const read = (text, habits, year, ctx) => text.split(/\n|;|,(?!\d)/).map(s => one(s, habits, year, ctx)).filter(Boolean);

  /* Stand am Ende von Tag d. null = noch keiner bekannt */
  function value(g, d, ctx) {
    const a = y0(g.year), b = Math.min(d, y1(g.year)), l = (g.log || []).filter(x => C.num(x.d) <= d).at(-1);
    if (g.by === 'habit') return ctx.habit(g.habit, a, b); if (g.by === 'gym') return ctx.gym(a, b); if (g.by === 'lern') return ctx.lern(a, b);
    if (g.by === 'schritt') return (g.steps || []).filter(s => s.done && C.num(s.done) <= d).length;
    if (g.by === 'kg') { const w = ctx.weight(d); return w && (!l || w.d >= l.d) ? w.v : l ? l.v : g.from ?? null; }
    return l ? l.v : g.from ?? null;
  }
  /* Stand, Anteil und Tempo. want = Anteil, der bei gleichmäßigem Tempo heute erreicht wäre */
  function state(g, ctx) {
    const t = ctx.today, v = value(g, t, ctx), S = g.steps || [], step = g.by === 'schritt', to = step ? S.length : g.to, from = step ? 0 : g.from ?? v, end = g.due ? C.num(g.due) : y1(g.year);
    const made = g.at && !AUTO.includes(g.by) ? Math.floor(g.at / 864e5) : 0, start = Math.min(Math.max(y0(g.year), made), end), raw = v == null || to === from ? (v != null && !step && v === to ? 1 : 0) : (v - from) / (to - from);
    const share = g.done ? 1 : Math.max(0, Math.min(1, raw)), full = !!g.done || share >= 1 && (!step || S.length > 0), want = Math.max(0, Math.min(1, (t - start + 1) / (end - start + 1)));
    const off = v == null || step ? 0 : (v - (from + (to - from) * want)) * (to < from ? -1 : 1); // in Einheiten vor (+) oder hinter (−) dem Plan
    return { v, to, from, share, full, want, off, end, start, left: end - t, begun: t >= start, step };
  }
  return { read, value, state, y0, y1, AUTO };
})();
if (typeof module !== 'undefined') module.exports = Ziele;
