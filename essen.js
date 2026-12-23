/* Liest „250 g Skyr, 2 Eier, Döner 700“ und rechnet Kalorien aus. Die Tabelle enthält gerundete Richtwerte.
   Was schon einmal mit eigener Zahl eingetragen wurde, gilt vor der Tabelle. */
const Essen = (() => {
  // Namen | kcal pro 100 g oder ml | Gramm pro Stück oder übliche Portion
  const TABLE = `Ei,Eier,Spiegelei,Rührei|155|60
Skyr|63|250
Magerquark,Quark|67|250
Naturjoghurt,Joghurt|65|200
Griechischer Joghurt|120|200
Milch|64|200
Hafermilch,Haferdrink|45|200
Käse,Gouda|356|30
Mozzarella|254|125
Feta|264|50
Frischkäse|250|30
Hüttenkäse,Körniger Frischkäse|98|200
Butter|740|10
Haferflocken,Porridge|370|60
Müsli|370|60
Cornflakes|375|40
Brot,Vollkornbrot,Schwarzbrot|220|50
Toast,Toastbrot|265|25
Brötchen,Semmel|270|60
Laugenbrezel,Brezel,Breze|280|85
Croissant|405|60
Wrap,Tortilla|310|60
Reis|130|200
Reis roh,Reis ungekocht|350|75
Nudeln,Pasta,Spaghetti|155|250
Nudeln roh,Nudeln ungekocht,Spaghetti roh|355|125
Kartoffel,Kartoffeln|75|100
Pommes|300|150
Süßkartoffel|86|200
Couscous|112|200
Linsen|116|150
Kidneybohnen,Bohnen|110|125
Kichererbsen|139|125
Hähnchen,Hähnchenbrust,Hühnchen,Huhn,Chicken|150|150
Pute,Putenbrust|135|150
Rinderhackfleisch,Rinderhack|230|125
Hackfleisch,Hack|260|125
Steak,Rindersteak|190|200
Schnitzel|230|180
Bratwurst|290|120
Currywurst|260|200
Schinken|115|20
Salami|380|15
Lachs|200|150
Thunfisch|115|130
Tofu|125|150
Fischstäbchen|200|30
Banane|90|120
Apfel,Äpfel|52|150
Birne|55|160
Orange|47|150
Mandarine|50|70
Kiwi|61|75
Trauben,Weintrauben|70|150
Beeren,Himbeeren,Blaubeeren,Heidelbeeren|50|125
Erdbeeren|32|150
Avocado|160|150
Tomate,Tomaten|18|80
Gurke|12|200
Paprika|30|150
Möhre,Möhren,Karotte|40|80
Brokkoli|34|200
Salat|15|100
Nüsse,Mandeln,Walnüsse,Cashews|610|30
Erdnüsse|600|30
Erdnussbutter,Erdnussmus|610|20
Nutella,Nougatcreme|540|20
Honig|304|20
Marmelade|250|20
Olivenöl,Öl|884|10
Mayo,Mayonnaise|700|15
Ketchup|105|20
Hummus|240|50
Whey,Proteinpulver,Eiweißpulver|380|30
Proteinshake,Eiweißshake,Shake|60|300
Proteinriegel,Eiweißriegel|360|55
Müsliriegel|420|30
Reiswaffel|385|8
Schokolade|535|25
Chips|535|50
Gummibärchen|340|50
Keks,Kekse,Plätzchen|480|12
Kuchen|350|100
Muffin|390|100
Donut|420|60
Eis|200|100
Pizza|250|350
Döner|215|350
Dürüm|215|400
Burger|250|220
Cheeseburger|255|120
Lasagne|140|350
Sushi|145|200
Falafel|330|100
Suppe|45|300
Cola|42|330
Cola Zero,Cola Light|0|330
Wasser|0|250
Kaffee,Tee,Espresso|1|200
Cappuccino|40|180
Latte Macchiato,Milchkaffee|50|250
Apfelschorle|25|500
Orangensaft,Saft,Apfelsaft|45|200
Energydrink,Red Bull|45|250
Bier|43|500
Wein|80|200
Glühwein|110|200
Eistee,Limo,Limonade|35|330`;
  const low = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), T = new Map();
  for (const l of TABLE.split('\n')) { const [n, k, g] = l.split('|'); for (const a of n.split(',')) T.set(low(a), { name: a, k: k / 100, g: +g }); }
  const PLAIN = new Set('mit gebraten gebratene gebratener gekocht gekochte gekochtes gekochter natur bio frisch frische frischer frisches roh warm warme kalt kalte vom von der die das den etwas noch heute gegessen getrunken'.split(' '));
  const NUM = { ein: 1, eine: 1, einen: 1, einem: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, halbe: .5, halber: .5, halbes: .5, halben: .5, '½': .5 };
  const DEC = '\\d+(?:[.,]\\d+)?', UNIT = 'kg|gramm|gr|g|ml|cl|liter|l|el|esslöffel|tl|teelöffel|handvoll|gläser|glas|tassen|tasse|scheiben|scheibe|stücke|stück|portionen|portion|teller|becher|dosen|dose|riegel|x|×';
  const AMOUNT = new RegExp(`^(?:(${DEC})|(?:(?:ein|eine|einen)\\s+)?(${Object.keys(NUM).join('|')}))(?:\\s*(${UNIT})(?![\\p{L}\\p{N}]))?(?=\\s|$)\\s*`, 'iu');
  const GRAM = { kg: 1000, gramm: 1, gr: 1, g: 1, ml: 1, cl: 10, liter: 1000, l: 1000, el: 15, esslöffel: 15, tl: 5, teelöffel: 5, handvoll: 30, gläser: 200, glas: 200, tassen: 200, tasse: 200 };
  const dec = s => parseFloat(String(s).replace(',', '.')), KCAL = /(\d{1,2}\.\d{3}|\d+(?:,\d+)?)\s*(?:kcal|kalorien|cal)(?![\p{L}])/iu;
  const forms = s => [s, ...['n', 'en', 'e', 's', 'er'].filter(x => s.length > x.length + 3 && s.endsWith(x)).map(x => s.slice(0, -x.length))];

  function find(name, own) {
    for (const M of [own, T]) for (const f of forms(low(name))) if (M.has(f)) return M.get(f);
    const w = low(name).split(' ').filter(x => !PLAIN.has(x)).join(' '); if (!w || w === low(name)) return null; return find(w, own);
  }
  /* Eigene Werte aus früheren Einträgen, der neueste gilt */
  function learned(old) { const M = new Map(); for (const x of old) if (x.own && x.qty > 0) { const k = low(x.name), p = M.get(k) || { name: x.name }; x.g ? p.k = x.kcal / x.qty : p.each = x.kcal / x.qty; M.set(k, p); } return M; }

  function one(src, own) {
    let s = src.trim().replace(/[.!]+$/, ''), kcal = null, qty = 0, u = '';
    const m = s.match(KCAL); if (m) { kcal = dec(m[1].replace(/\.(?=\d{3})/, '')); s = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).trim(); }
    else { const e = s.match(/^(.*\p{L}.*?)\s+(\d+)$/u); if (e && +e[2] >= 20) { kcal = +e[2]; s = e[1]; } else if (/^\d{2,4}$/.test(s)) { kcal = +s; s = ''; } }
    s = s.replace(/[()]/g, ' ').replace(/\s+/g, ' ').replace(/[\s:=-]+$/, '').trim().replace(/^(?:ca\.?|etwa|ungefähr)\s+/i, '');
    let a = s.match(AMOUNT); if (a) s = s.slice(a[0].length); else if ((a = s.match(new RegExp(`\\s(${DEC})()\\s*(${UNIT})?$`, 'iu')))) s = s.slice(0, a.index); // „Skyr 250 g“
    if (a) { qty = a[1] ? dec(a[1]) : NUM[a[2].toLowerCase()]; u = (a[3] || '').toLowerCase(); }
    s = s.trim(); if (!s && kcal == null) return null;
    const f = s ? find(s, own) : null, g = GRAM[u] || 0, big = /^(?:kg|gramm|gr|g)$/.test(u), name = (f && low(f.name) === low(s) ? s : s || 'Eintrag').slice(0, 80);
    const it = { name: name[0].toUpperCase() + name.slice(1), qty: g ? Math.round(qty * g * 10) / 10 : qty || 1, g: !!g }; if (g && !big) it.as = `${qty.toLocaleString('de-DE')} ${a[3]}`; else if (!g && u && !/^[x×]$/.test(u)) it.as = `${qty.toLocaleString('de-DE')} ${a[3]}`;
    if (kcal != null) return kcal < 10000 && { ...it, kcal: Math.round(kcal), own: true };
    if (!f || qty === 0 && a) return false;
    const t = T.get(low(f.name)) || forms(low(f.name)).map(x => T.get(x)).find(Boolean), k = f.k ?? t?.k, each = f.each ?? (k != null && (f.g || t?.g) ? k * (f.g || t.g) : null), r = g ? k != null ? it.qty * k : null : each != null ? it.qty * each : null;
    return r == null || r >= 10000 ? false : { ...it, kcal: Math.round(r), own: false };
  }
  const cut = s => s.split(/\n|;|,(?!\d)|\s\+\s|\s+und\s+/i).map(x => x.trim()).filter(Boolean);
  /* old = frühere Einträge. items = erkannt, open = ohne bekannte Kalorien */
  function read(text, old = []) {
    const own = learned(old), items = [], open = [];
    for (const p of cut(text)) {
      const r = one(p, own); if (r) { items.push(r); continue; } if (r === null) { if (/\p{L}|\d/u.test(p)) open.push(p); continue; }
      const parts = p.split(/\s+mit\s+/i), l = parts.length > 1 ? parts.map(x => one(x, own)) : []; if (l.length && l.every(Boolean)) items.push(...l); else open.push(p); // „Haferflocken mit Milch“
    }
    return { items, open };
  }
  /* Nur Essen? Dann gehört ein Text aus „Clear your head“ hierher */
  const only = text => { const l = cut(text); return l.length > 0 && l.every(x => KCAL.test(x)); };
  const label = x => x.as ? `${x.as} ${x.name}` : x.g ? `${x.qty.toLocaleString('de-DE')} g ${x.name}` : x.qty !== 1 ? `${x.qty.toLocaleString('de-DE')} ${x.name}` : x.name;

  const ACT = [[1.2, 'Fast nur sitzen'], [1.4, 'Sitzen, etwas Bewegung'], [1.55, 'Sport 3× pro Woche'], [1.7, 'Sport fast täglich'], [1.9, 'Körperlich harte Arbeit']], AIM = [[-400, 'abnehmen'], [0, 'Gewicht halten'], [300, 'zunehmen']];
  function goal({ h, kg, age, sex, act, aim }) { // Mifflin-St. Jeor
    if (!(h >= 120 && h <= 230 && kg >= 30 && kg <= 250 && age >= 14 && age <= 100 && (sex === 'm' || sex === 'w'))) return null;
    const use = (10 * kg + 6.25 * h - 5 * age + (sex === 'm' ? 5 : -161)) * act, r = x => Math.round(x / 50) * 50; return { use: r(use), goal: Math.max(1200, r(use + aim)) };
  }
  return { read, only, label, goal, ACT, AIM };
})();
if (typeof module !== 'undefined') module.exports = Essen;
