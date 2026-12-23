/* Ideen: ein Eintrag pro Idee oder Thema (t: idea). topic = Thema, up = Id von Thema oder Idee darüber, leer = unsortiert.
   Hier stehen Lesen, Baum und die Rechnung für die Mindmap, die Oberfläche ist in app.js. */
const Ideen = (() => {
  const cap = s => /^https?:/i.test(s) ? s : s[0].toUpperCase() + s.slice(1), clean = s => s.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, '').replace(/\s+/g, ' ').trim().slice(0, 300), stem = s => s.toLowerCase().replace(/(?:ideen?|e?s|en?)$/, '');
  const find = (name, topics) => topics.find(t => t.title.toLowerCase() === name.toLowerCase()) || topics.find(t => stem(name).length > 2 && stem(t.title) === stem(name));

  /* „Geschenke: Kochkurs für Mama“ oder nur „Ramen-Abend“. Gibt [{topic, title}] zurück. Kommas trennen nicht, Ideen sind oft ganze Sätze. */
  function lines(text, topics, topic = '') {
    const out = []; let cur = topic;
    for (const l of text.split(/\n|;/)) {
      let s = clean(l); if (!s) continue; const m = s.match(/^([^:.,?!]{2,30}):(?!\/\/)\s*(.*)$/); let to = cur;
      if (m && m[1].split(' ').length <= 3 && !/\d$/.test(m[1])) { to = cap(m[1].trim()); s = m[2]; if (!s) { cur = to; out.push({ topic: to, title: '' }); continue; } } // „Essen:“ allein ist die Überschrift für die Zeilen danach
      out.push({ topic: to, title: cap(s) });
    }
    return out;
  }
  /* Findet Ideen in „Clear your head“: „Idee: …“, „Geschenkidee: …“, „Ideen:“ mit Zeilen darunter. rest = alles andere */
  function pick(text, topics) {
    const L = text.split('\n'), got = [], rest = []; let open = false;
    L.forEach(l => { // „Geburtstagsidee“ meint Geburtstag, „Businessidee“ bleibt Business
      const m = l.match(/^\s*(?:neue\s+)?([a-zäöüß]*?)[- ]?ideen?\s*(:|\s)\s*(.*)$/i), ok = m && (m[2] === ':' || !m[1] && m[3] && !/\b(?:löschen|streichen|entfernen|sammeln|überlegen|suchen|finden|aufschreiben)[.!]?$/i.test(m[3]));
      if (ok) { const n = m[1].replace(/([^s])s$/i, '$1'), w = n ? find(n, topics)?.title || cap(n) : ''; open = !m[3] && w === '' ? '' : !m[3] ? w : false; if (m[3]) got.push(...lines(m[3], topics, w)); }
      else if (open !== false && l.trim()) got.push(...lines(l, topics, open)); else { open = false; if (l.trim()) rest.push(l); }
    });
    return { got, rest: rest.join('\n') };
  }

  /* Baum: Wurzeln sind die Themen, dazu lose Ideen. Verwaiste und im Kreis hängende Ideen landen bei den losen. */
  function tree(all) {
    const by = new Map(all.map(x => [x.id, { ...x, kids: [] }])), top = [], loose = [], sort = l => l.sort((a, b) => (a.at || 0) - (b.at || 0));
    for (const x of by.values()) {
      if (x.topic) { top.push(x); continue; } let p = by.get(x.up), seen = new Set([x.id]), ok = !!p; for (let q = p; q && !q.topic; q = by.get(q.up)) { if (seen.has(q.id)) { ok = false; break; } seen.add(q.id); }
      ok ? p.kids.push(x) : loose.push(x);
    }
    for (const x of by.values()) sort(x.kids); return { top: sort(top), loose: sort(loose), by };
  }
  const count = x => x.kids.reduce((n, k) => n + 1 + count(k), 0), under = x => [x.id, ...x.kids.flatMap(under)];

  /* Mindmap: Mitte, Themen links und rechts, Ideen nach außen. size(id) = [Breite, Höhe], folded(id) = zugeklappt. Mitte liegt bei 0,0 */
  function layout(root, size, folded, G = { x: 46, y: 12, top: 30, first: 84 }) {
    const kids = x => folded(x.id) ? [] : x.kids, H = new Map(), gap = d => d ? G.y : G.top;
    const tall = (x, d) => { const k = kids(x), s = k.reduce((q, y) => q + tall(y, d + 1), 0) + Math.max(0, k.length - 1) * gap(d); const h = Math.max(size(x.id)[1], s); H.set(x.id, h); return h; };
    const pos = new Map([[root.id, { x: -size(root.id)[0] / 2, y: -size(root.id)[1] / 2, side: 0 }]]), T = root.kids, sum = T.reduce((q, x) => q + tall(x, 1) + G.top, 0), R = [], L = []; let a = 0;
    for (const x of T) { if (a + (H.get(x.id) + G.top) / 2 <= sum / 2 || !R.length) R.push(x); else L.push(x); a += H.get(x.id) + G.top; }
    const place = (l, side, edge, mid, d) => {
      let y = mid - (l.reduce((q, x) => q + H.get(x.id), 0) + Math.max(0, l.length - 1) * gap(d)) / 2;
      for (const x of l) { const [w, h] = size(x.id), t = H.get(x.id), px = side > 0 ? edge : edge - w; pos.set(x.id, { x: px, y: y + t / 2 - h / 2, side }); place(kids(x), side, side > 0 ? px + w + G.x : px - G.x, y + t / 2, d + 1); y += t + gap(d); }
    };
    const w = size(root.id)[0] / 2 + G.first; place(R, 1, w, 0, 0); place(L, -1, -w, 0, 0);
    let x0 = 0, x1 = 0, y0 = 0, y1 = 0; for (const [id, p] of pos) { const [w, h] = size(id); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x + w); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y + h); }
    return { pos, x0, y0, w: x1 - x0, h: y1 - y0 };
  }
  return { lines, pick, find, tree, count, under, layout };
})();
if (typeof module !== 'undefined') module.exports = Ideen;
