{
const C = Core, $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fmt = (n, o) => new Date(n * 864e5).toLocaleDateString('de-DE', { ...o, timeZone: 'UTC' });
const wd = n => fmt(n, { weekday: 'short' }).slice(0, 2), long = n => fmt(n, { weekday: 'long' }), short = n => `${wd(n)}, ${fmt(n, { day: 'numeric', month: 'short' })}`;
const dur = m => m < 60 ? `${m} Min` : `${(m / 60).toLocaleString('de-DE', { maximumFractionDigits: 2 })} Std`;
const AREA = { uni: 'Uni', arbeit: 'Arbeit', gym: 'Gym', privat: 'Privat' }, ar = a => AREA[a] ? a : 'privat';
const z = t => String(t).replace(/^0(?=\d:)/, ''), h = a => z(C.hm(a)); // Anzeige ohne führende Null
const today = () => C.dayOf(C.nowAbs());
const X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>', STAR = '<svg viewBox="0 0 24 24"><path d="M12 4l2.400 5 5.600.7-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.700 9.600 9z"/></svg>';

/* ---------- Speicher: siehe store.js ---------- */
const D = Store.D, put = Store.put; let ready = false;
const all = t => { const r = []; for (const [id, d] of D) if (d.t === t) r.push({ ...d, id }); return r; };
const events = () => all('event'), tasks = () => all('task').sort((a, b) => (a.at || 0) - (b.at || 0));
const S = () => ({ ...C.DEF, ...(D.get('settings') || {}) });
const stat = s => s.off && s.open ? `Kein Netz. ${s.open === 1 ? 'Eine Änderung ist' : s.open + ' Änderungen sind'} auf diesem Gerät gespeichert und werden später hochgeladen.` : s.off && !s.ready ? 'Deine Daten sind gerade nicht erreichbar. Ich versuche es weiter.' : '';

/* Änderungen als Gruppe, mit Rückgängig. „back“ merkt sich die letzten Schritte, damit auch der getippte Befehl „rückgängig“ geht. */
const back = [];
function change(list, msg, quiet) {
  if (!ready) { toast('Noch nicht verbunden, bitte kurz warten.'); return false; }
  const f = follow(list); if (f.length) { list = [...list, ...f]; if (msg) msg += f.some(x => x[1]) ? '\nDer Lernplan ist angepasst' : '\nDer Lernplan ist mit weg'; }
  list = [...list, ...slipped(list)];
  const old = list.map(([id]) => [id, D.has(id) ? { ...D.get(id) } : null]), was = clashes();
  for (const [id, d] of list) put(id, d && { ...d });
  render();
  const undo = () => {
    const i = back.indexOf(undo); if (i >= 0) back.splice(i, 1);
    for (const [id, d] of old) { const c = id.startsWith('d_') && D.get(id); put(id, c ? { ...c, done: d?.done || {} } : d); } // Wasser vom selben Tag bleibt
    render();
  };
  if (msg) { back.push(undo); if (back.length > 20) back.shift(); }
  const hit = quiet ? null : trouble().find(t => t.why === 'clash' && !was.has(t.x.id));
  if (hit) toast(`Überschneidet sich mit „${hit.x.ev.title}“`, 'Verschieben', () => replan([hit]));
  else if (msg) toast(msg, 'Rückgängig', undo);
  return true;
}
const trouble = () => C.trouble(events(), C.nowAbs()).filter(x => !past(D.get(x.x.ev.task)?.exam)), clashes = () => new Set(trouble().filter(t => t.why === 'clash').map(t => t.x.id));

/* ---------- Ansicht ---------- */
let tab = 'heute', sel = today(), seen = today();
const small = matchMedia('(max-width:640px)'), wide = matchMedia('(min-width:1400px)'), low = matchMedia('(min-width:1400px) and (max-height:1180px)'), mon = n => n - C.dow(n);
function html(el, s) { // schreibt nur bei Änderung und behält den Fokus
  if (el._s === s) return; el._s = s;
  const a = document.activeElement, k = el.contains(a) && a.dataset.k, val = k && a.tagName === 'INPUT' ? a.value : ''; el.innerHTML = s;
  if (k) for (const b of el.querySelectorAll('[data-k]')) if (b.dataset.k === k) { if (val) b.value = val; b.focus({ preventScroll: true }); break; }
}
const range = x => x.all ? 'Ganztägig' : `${h(x.s)}–${h(x.e)}`;
const ck = (on, a, id, l, dis) => `<button class="ck" role="checkbox" aria-checked="${!!on}" data-a="${a}" data-id="${esc(id)}" data-k="${a}${esc(id)}" aria-label="${esc(l)}" ${dis ? 'disabled' : ''}><i></i></button>`;
const blocksOf = (id, ev = events()) => ev.filter(e => e.task === id).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
const len = e => { let l = C.min(e.end) - C.min(e.start); return l <= 0 ? l + C.DAY : l; };
const rest = (t, ev) => Math.max(0, (t.min || 0) - blocksOf(t.id, ev).reduce((a, b) => a + len(b), 0));

function render() {
  const t = today(); if (t !== seen) { if (sel === seen) sel = t; seen = t; }
  const st = Store.state; ready = st.ready; const g = !st.in || gm === 'pw'; $('gate').hidden = !g; $('app').hidden = g; if (g) return gate();
  $('stat').textContent = stat(st);
  $('heute').hidden = tab !== 'heute'; $('woche').hidden = tab !== 'woche'; $('uni').hidden = tab !== 'uni'; $('ziele').hidden = tab !== 'ziele'; $('rueck').hidden = tab !== 'rueck'; $('ideen').hidden = tab !== 'ideen';
  for (const a of document.querySelectorAll('#tabs a')) a.dataset.tab === (tab === 'rueck' ? 'woche' : tab) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  rAlerts(); tab === 'heute' ? rToday() : tab === 'woche' ? rWeek() : tab === 'uni' ? rUni() : tab === 'ziele' ? rZiele() : tab === 'ideen' ? rIdeen() : rRueck();
}
function rAlerts() {
  const note = weekNote(), tr = tab === 'rueck' || note ? trouble().filter(x => x.why === 'clash') : trouble(), t = today(); let s = note; // Verpasstes klärt dann der Rückblick
  if (tr.length) {
    const a = tr[0], n = tr.length;
    s += `<div class="al"><p>${n === 1 ? `„${esc(a.x.ev.title)}“ braucht einen neuen Slot` : `${n} Blöcke brauchen einen neuen Slot`}<small>${n > 1 ? esc([...new Set(tr.map(x => x.x.ev.title))].slice(0, 3).join(', ')) : a.why === 'missed' ? `${short(a.x.day)} ${range(a.x)} ist vorbei` : `Kollidiert mit ${esc(a.with.ev.title)}, ${short(a.x.day)}`}</small></p>${n === 1 && a.why === 'missed' ? `<button data-a="blk" data-id="${esc(a.x.id)}">War fertig</button>` : n > 1 && tr.every(x => x.why === 'missed') ? '<button data-a="blks">Waren fertig</button>' : ''}<button class="glow" data-a="${tab === 'rueck' || note ? 'reclash' : 'replan'}">Neu einplanen</button></div>`;
  }
  for (const n of C.shortNights(events(), t + (new Date().getHours() < 5 ? 0 : 1), t + 7, S()).slice(0, 2))
    s += `<div class="al"><p>Kurze Nacht auf ${long(n.day)}<small>Zwischen ${h(n.last)} und ${h(n.first)} bleiben nur ${dur(Math.max(0, n.gap))}.</small></p></div>`;
  html($('alerts'), s);
}

/* ---------- Heute ---------- */
const planRow = (x, now, is) => `<div class="pl ${ar(x.ev.area)} ${!x.all && x.e <= now || x.ev.done ? 'dim' : ''} ${is ? 'is' : ''} ${x.ev.done ? 'off' : ''}"><b>${x.all ? '·' : h(x.s)}</b><i></i><button class="t" data-a="ev" data-id="${esc(x.id)}" data-day="${x.day}" data-k="p${esc(x.id)}${x.day}">${esc(x.ev.title)}<small>${x.all ? 'Ganztägig' : 'bis ' + h(x.e)}${x.tb ? `, los um ${h(x.s - x.tb)}` : ''}${x.ev.task ? esc(topic(x.ev, x.id) || ', Aufgabe') : ''}</small></button>${x.ev.task ? ck(x.ev.done, 'blk', x.id, x.ev.title + ' erledigt') : ''}</div>`;
/* ---------- Kalorien: ein Eintrag pro Lebensmittel (t: food), Tagesziel im Eintrag „kcal“. Das Lesen übernimmt essen.js ---------- */
const foods = () => all('food').sort((a, b) => (a.at || 0) - (b.at || 0)), N0 = n => Math.round(n).toLocaleString('de-DE'); let kAll = false;
function rFood() {
  const t = C.str(today()), L = foods().filter(x => x.date === t).reverse(), sum = L.reduce((q, x) => q + x.kcal, 0), goal = D.get('kcal')?.goal || 0, left = goal - sum;
  html($('ksum'), `<p class="big1"><b>${N0(sum)}</b><span>${goal ? `/${N0(goal)} kcal` : 'kcal heute'}</span>${goal ? `<em>${left > 0 ? `noch ${N0(left)} kcal` : left ? `${N0(-left)} kcal drüber` : 'genau am Ziel'}</em>` : ''}</p>${goal ? meter(sum, goal, 'Kalorien heute') : ''}`);
  $('kgoal').textContent = goal ? 'Ziel' : 'Ziel ausrechnen';
  html($('klist'), (kAll || L.length <= (low.matches ? 2 : 3) ? L : L.slice(0, low.matches ? 1 : wide.matches ? 2 : 3)).map(x => `<div class="it"><button class="t" data-a="food" data-id="${esc(x.id)}" data-k="k${esc(x.id)}">${esc(Essen.label(x))}</button><b>${N0(x.kcal)}</b><button class="ico quiet" data-a="nofood" data-id="${esc(x.id)}" aria-label="${esc(x.name)} löschen">${X}</button></div>`).join('') + (L.length > (low.matches ? 2 : 3) ? `<button class="fold" data-a="kall" data-k="kall" aria-expanded="${kAll}">${kAll ? 'Weniger zeigen' : `Alle ${L.length} zeigen`}<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>` : ''));
}
/* Gibt zurück, was noch Kalorien braucht: Das bleibt im Feld stehen, dahinter nur noch die Zahl tippen */
function eat(text) {
  const { items, open } = Essen.read(text, foods()), at = Date.now(), date = C.str(today()), ask = open.length ? `Wie viele kcal hat „${open.at(-1)}“? Schreib die Zahl dahinter.` : '';
  if (!items.length) { toast(ask || 'Darin habe ich kein Essen gefunden.'); return ask ? open.join(', ') + ' ' : false; }
  const lines = items.slice(0, 4).map(x => `${Essen.label(x)}: ${N0(x.kcal)} kcal`); if (items.length > 4) lines.push(`und ${items.length - 4} weitere`); if (ask) lines.unshift(ask);
  if (!change(items.map((x, i) => ['k_' + uid() + i, { t: 'food', date, at: at + i, ...x }]), lines.join('\n'), true)) return false;
  return open.length ? open.join(', ') + ' ' : '';
}
function editFood(id) {
  const o = D.get(id); if (!o) return;
  open(`<h2>${esc(o.name)}</h2><label>Name<input id="f_t" required maxlength="80" autocomplete="off" value="${esc(o.name)}"></label><label>Kalorien<input id="f_k" type="number" inputmode="numeric" min="0" max="9999" required value="${o.kcal}"></label><p class="m">Beim nächsten Mal rechnet der Planer mit deinem Wert.</p>
<div class="end"><button class="del l" value="del" formnovalidate>Löschen</button><button class="quiet" value="x" formnovalidate>Abbrechen</button><button class="glow" value="ok">Speichern</button></div>`, a => {
    if (a === 'x') return dlg.close(); if (a === 'del') { dlg.close(); return change([[id, null]], 'Gelöscht', true); }
    const k = Math.round(+v('f_k')); if (!v('f_t')) return say('Der Eintrag braucht einen Namen.'); if (!v('f_k') || !(k >= 0 && k < 10000)) return say('Bitte Kalorien zwischen 0 und 9999 eintragen.');
    dlg.close(); change([[id, { ...o, name: v('f_t'), kcal: k, own: k !== o.kcal || !!o.own }]], 'Gespeichert', true);
  }); F.onchange = null;
}
function editGoal() {
  const o = D.get('kcal') || {}, g = Gym.data, kg = g?.kg || o.kg || '', y = new Date().getFullYear();
  open(`<h2>Tagesziel</h2><div class="two"><label>Größe in cm<input id="f_h" type="number" inputmode="numeric" min="120" max="230" value="${esc(o.h)}"></label><label>Gewicht in kg<input id="f_kg" type="number" inputmode="decimal" step="any" min="30" max="250" value="${esc(kg)}"></label>
<label>Geburtsjahr<input id="f_y" type="number" inputmode="numeric" min="${y - 100}" max="${y - 14}" value="${esc(o.y)}"></label><label>Formel für<select id="f_x">${opt([['', 'Bitte wählen'], ['m', 'Männer'], ['w', 'Frauen']], o.sex)}</select></label>
<label>Alltag und Sport<select id="f_ac">${opt(Essen.ACT.map(([k, l]) => [k, l]), o.act || 1.4)}</select></label><label>Ich will<select id="f_ai">${opt(Essen.AIM.map(([k, l]) => [k, l]), o.aim ?? (g?.aim === 'gain' ? 300 : 0))}</select></label></div>
<label>Ziel pro Tag in kcal<input id="f_g" type="number" inputmode="numeric" min="800" max="9000" required value="${esc(o.goal)}"></label><p class="m" id="f_n" style="margin-top:8px">Füll die Felder oben aus, dann rechnet der Planer das Ziel aus. Du kannst auch direkt eine Zahl eintragen.</p>
<div class="end">${o.goal ? '<button class="del l" value="del" formnovalidate>Ohne Ziel</button>' : ''}<button class="quiet" value="x" formnovalidate>Abbrechen</button><button class="glow" value="ok">Speichern</button></div>`, a => {
    if (a === 'x') return dlg.close(); if (a === 'del') { dlg.close(); return change([['kcal', { ...o, t: 'kcal', goal: 0 }]], 'Ziel entfernt', true); }
    const goal = Math.round(+v('f_g')); if (!(goal >= 800 && goal <= 9000)) return say('Bitte ein Ziel zwischen 800 und 9000 kcal eintragen.');
    dlg.close(); change([['kcal', { t: 'kcal', goal, h: +v('f_h') || '', kg: +v('f_kg') || '', y: +v('f_y') || '', sex: v('f_x'), act: +v('f_ac'), aim: +v('f_ai') }]], 'Gespeichert', true);
  });
  F.onchange = null; F.oninput = e => { if (!$('f_g') || e.target.id === 'f_g') return; const r = Essen.goal({ h: +v('f_h'), kg: +v('f_kg'), age: y - +v('f_y'), sex: v('f_x'), act: +v('f_ac'), aim: +v('f_ai') }); if (r) { $('f_g').value = r.goal; $('f_n').textContent = `Dein Verbrauch liegt bei etwa ${N0(r.use)} kcal am Tag. Das ist eine Schätzung nach der Mifflin-St.-Jeor-Formel.`; } };
}

/* ---------- Gym: Trainings aus dem Gym-Tracker, nur lesen, siehe gym.js ---------- */
const vol = k => k >= 1000 ? (k / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' t' : N0(k) + ' kg', kgs = n => n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
const facts = w => [w.min && w.min + ' Min', w.sets && (w.sets === 1 ? '1 Satz' : w.sets + ' Sätze'), w.vol && vol(w.vol), w.cardio && w.cardio + ' Min Cardio'].filter(Boolean).join(', ');
function rGym() {
  const g = Gym.data, on = Gym.on; $('glog').hidden = on; $('gbody').hidden = !on; if (!on) { $('gbw').textContent = ''; if (!$('gl_m').value) $('gl_m').value = Store.state.mail; return; }
  if (!g) return html($('gbody'), `<p class="m">${Gym.off ? 'Deine Trainings sind gerade nicht erreichbar. Ich versuche es weiter.' : 'Lädt …'}</p>`);
  const t = today(), m0 = mon(t), goal = g.goal || 3, L = g.list, per = m => new Set(L.filter(w => C.num(w.date) >= m && C.num(w.date) < m + 7).map(w => w.date)).size, n = per(m0);
  $('gbw').textContent = g.kg ? kgs(g.kg) + ' kg' + (g.to ? `, Ziel ${kgs(g.to)}` : '') : '';
  const ago = d => d === t ? 'heute' : d === t - 1 ? 'gestern' : `vor ${t - d} Tagen`;
  html($('gbody'), `<div id="gtop"><p class="big1"><b>${n}</b><span>/${goal} diese Woche</span></p><div id="gw" role="img" aria-label="Trainingstage der letzten acht Wochen: ${[7, 6, 5, 4, 3, 2, 1, 0].map(i => per(m0 - 7 * i)).join(', ')}">${[7, 6, 5, 4, 3, 2, 1, 0].map(i => { const k = per(m0 - 7 * i); return `<span title="Woche ab ${short(m0 - 7 * i)}: ${k} von ${goal}">${Array.from({ length: Math.max(goal, k) }, (_, j) => `<i class="${j < k ? 'y' : ''}"></i>`).join('')}</span>`; }).join('')}</div></div>`
    + (L.slice(0, low.matches ? 1 : 2).map(w => `<div class="it"><button class="t" data-a="gymw" data-id="${esc(w.id)}" data-k="g${esc(w.id)}">${esc(w.name)}<small>${ago(C.num(w.date))}${facts(w) ? ', ' + facts(w) : ''}</small></button></div>`).join('') || '<p class="m">Noch kein Training im Gym-Tracker.</p>')
    + (L.length > (low.matches ? 1 : 2) ? `<button class="fold" data-a="gyms" data-k="gyms">Alle Trainings<svg viewBox="0 0 24 24"><path d="M10 6l6 6-6 6"/></svg></button>` : ''));
}
const gymRow = w => `<div class="it"><button type="button" class="t" data-a="gymw" data-id="${esc(w.id)}">${esc(w.name)}<small>${short(C.num(w.date))}${facts(w) ? ', ' + facts(w) : ''}</small></button></div>`;
function showGym(id) {
  const w = Gym.data?.list.find(x => x.id === id), end = '<div class="end">' + (w ? '<button class="quiet l" value="all">Alle Trainings</button>' : '<button class="del l" value="off">Gym-Tracker trennen</button>') + '<button class="glow" value="x">Schließen</button></div>';
  open(w ? `<h2>${esc(w.name)}</h2><p class="m">${fmt(C.num(w.date), { weekday: 'long', day: 'numeric', month: 'long' })}${facts(w) ? ', ' + facts(w) : ''}</p>${w.ex.map(e => `<div class="gx"><b>${esc(e.n)}</b><p>${e.s.map(s => `<span>${esc(s)}</span>`).join('')}</p></div>`).join('')}${end}` : `<h2>Trainings</h2>${(Gym.data?.list || []).map(gymRow).join('')}${end}`,
    a => a === 'all' ? showGym() : a === 'off' ? Gym.out().then(() => { dlg.close(); toast('Gym-Tracker getrennt'); }) : dlg.close()); F.onchange = null;
}

function rToday() {
  rFood(); rGym();
  const t = today(), now = C.nowAbs(), ev = events(), list = C.expand(ev, t, t + 45), day = list.filter(x => x.day === t || (!x.all && x.s < t * C.DAY && x.e > t * C.DAY)), y = new Date().getFullYear();
  $('dd').textContent = fmt(t, { day: 'numeric' }); $('dm').textContent = fmt(t, { month: 'long' }); $('dw').textContent = long(t) + (C.holiday(t) ? ', ' + C.holiday(t) : '');
  const y0 = C.num(y + '-01-01'), y1 = C.num(y + 1 + '-01-01'), left = y1 - t, pc = Math.floor((t - y0 + 1) / (y1 - y0) * 100);
  $('ring').setAttribute('stroke-dasharray', `${pc} 100`); $('yp').textContent = pc + '%'; $('yl').textContent = left === 1 ? `morgen ist ${y + 1}` : `noch ${left} Tage bis ${y + 1}`;
  const cur = list.find(x => !x.all && x.s <= now && x.e > now), nx = list.find(x => !x.all && x.s > now && !x.ev.done);
  const inn = m => m < 60 ? `in ${m} Min` : m < 1440 ? `in ${Math.floor(m / 60)} Std ${m % 60 ? m % 60 + ' Min' : ''}` : '';
  html($('next'), cur ? `<b>${esc(cur.ev.title)}</b>läuft bis ${h(cur.e)}` : nx ? `<b>${esc(nx.ev.title)}</b>Als Nächstes, ${nx.day === t ? '' : nx.day === t + 1 ? 'morgen ' : short(nx.day) + ' '}${h(nx.s)}${inn(nx.s - now) && ', ' + inn(nx.s - now)}` : '<b>Alles frei</b>Kein Termin in Sicht');
  sky(day, now);

  const row = x => planRow(x, now, cur === x);
  let p = day.map(row).join('');
  if (!ready && !D.size) p = '<p class="m">Lädt …</p>';
  else {
    const room = wide.matches ? Math.max(5, Math.floor((innerHeight - 400) / 85)) - day.length : day.filter(x => x.all || x.e > now).length > 1 ? 0 : day.length ? 3 : 5; // im großen Fenster so viele kommende Termine, wie hinpassen
    const up = list.filter(x => x.day > t).slice(0, Math.max(0, room)); let d = 0;
    p = (p || '<p class="m">Heute steht nichts Festes an.</p>') + up.map(x => (x.day !== d ? `<p class="up">${(d = x.day) === t + 1 ? 'Morgen' : fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}</p>` : '') + row(x)).join('');
  }
  html($('plan'), p);

  html($('load'), [0, 1, 2, 3, 4, 5, 6].map(i => {
    const d = t + i, h = {}; for (const x of list) if (x.day === d && !x.all) h[ar(x.ev.area)] = (h[ar(x.ev.area)] || 0) + x.e - x.s;
    const sum = Object.values(h).reduce((a, b) => a + b, 0);
    return `<button data-a="go" data-day="${d}" class="${i ? '' : 'on'}" aria-label="${short(d)}, ${dur(sum)} verplant">${wd(d)}<b>${fmt(d, { day: 'numeric' }).replace('.', '')}</b><span>${Object.entries(h).map(([a, m]) => `<i class="${a}" style="height:${Math.min(100, m / 7.2)}%"></i>`).join('')}</span>${sum ? (sum / 60).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' h' : 'frei'}</button>`;
  }).join(''));

  const T = tasks(), ts = C.str(t), top = T.filter(x => x.top === ts).slice(0, 3);
  for (let i = 0; i < 3; i++) { const x = top[i]; html($('top' + i), x ? item(x, ev) : ''); document.querySelector(`form[data-top="${i}"]`).hidden = !!x; }
  const open = T.filter(x => !x.exam && !top.includes(x) && (!x.done || x.done === ts)).sort((a, b) => !!a.done - !!b.done || (a.due || '9').localeCompare(b.due || '9') || (a.at || 0) - (b.at || 0)), n = open.filter(x => !x.done).length;
  $('todn').textContent = n ? n + ' offen' : ''; html($('todos'), open.map(x => item(x, ev)).join('') || (ready ? '<p class="m">Nichts offen.</p>' : ''));

  const H = all('habit').sort((a, b) => (a.at || 0) - (b.at || 0)), m0 = mon(t), did = (h, d) => !!D.get('d_' + C.str(d))?.done?.[h.id];
  const cg = chals().map(chalRow).join('');
  html($('habits'), cg + H.filter(h => !h.paused).map(h => {
    const wk = m => [0, 1, 2, 3, 4, 5, 6].filter(i => did(h, m + i)).length, n = wk(m0), f = h.freq || 7; let s = n >= f ? 1 : 0; for (let m = m0 - 7; wk(m) >= f; m -= 7) s++;
    return habitRow(h, m0, `${n >= f ? 'Wochenziel geschafft' : `noch ${f - n}× diese Woche`}${s > 1 ? `, ${s} Wochen in Folge` : ''}`);
  }).join('') + H.filter(h => h.paused).map(h => `<div class="it"><button class="t m" data-a="habit" data-id="${esc(h.id)}">${esc(h.name)}<small>pausiert</small></button><button class="chip" data-a="resume" data-id="${esc(h.id)}">Einschalten</button></div>`).join('') || (ready && !cg ? '<p class="m">Noch keine Habits.</p>' : ''));
  rChal();

  const g = D.get('d_' + ts)?.water || 0, goal = S().water;
  html($('wn'), `${g}<span>/${goal}</span>`); $('wl').textContent = `${(g * .25).toLocaleString('de-DE')} Liter${g >= goal ? ', Ziel erreicht' : ''}`; $('wf').style.transform = `translateY(${98 - Math.min(1, g / goal) * 84}px)`;
  fitPlan();
}
function habitRow(h, m0, note) {
  const t = today(), on = i => !!D.get('d_' + C.str(m0 + i))?.done?.[h.id], W = [0, 1, 2, 3, 4, 5, 6];
  return `<div class="hb"><div class="row"><button class="t" data-a="habit" data-id="${esc(h.id)}" data-k="h${esc(h.id)}">${esc(h.name)}<small>${note}</small></button><b>${W.filter(on).length}<span>/${h.freq || 7}</span></b></div><div class="dots">${W.map(i => `<button data-a="dot" data-id="${esc(h.id)}" data-day="${m0 + i}" data-k="d${esc(h.id)}${i}" class="${on(i) ? 'y' : ''} ${m0 + i === t ? 'n' : ''}" aria-pressed="${on(i)}" aria-label="${esc(h.name)}, ${long(m0 + i)}" ${m0 + i > t ? 'disabled' : ''}><i></i>${wd(m0 + i)}</button>`).join('')}</div></div>`;
}
/* ---------- Challenge (t: chal): from = erster Tag, days = Anzahl pro Tag. Abgehakt wird wie bei Habits im Tageseintrag (done). Nach dem Ende bleibt sie noch eine Woche stehen. ---------- */
function chal(c) {
  const t = today(), a = C.num(c.from), L = c.days.map((n, i) => ({ n, d: a + i, on: !!D.get('d_' + C.str(a + i))?.done?.[c.id], easy: i > 0 && n < c.days[i - 1] }));
  return { L, now: L[t - a], sum: L.reduce((q, x) => q + x.n, 0), got: L.reduce((q, x) => q + (x.on ? x.n : 0), 0), miss: L.filter(x => x.d < t && !x.on).length, a, end: a + L.length - 1 };
}
const chals = () => all('chal').filter(c => c.days?.length && today() <= C.num(c.from) + c.days.length + 6);
function chalRow(c) {
  const s = chal(c), w = s.now, t = today(), big = Math.max(...c.days), open = s.miss ? `, ${s.miss === 1 ? 'ein Tag' : s.miss + ' Tage'} offen` : '';
  return `<div class="cg"><div class="row">${w ? ck(w.on, 'chk', c.id, `${w.n} ${c.title} heute geschafft`) : ''}<button class="t" data-a="chal" data-id="${esc(c.id)}" data-k="c${esc(c.id)}">${w ? `${w.n} ${esc(c.title)}` : esc(c.title)}<small>${s.got >= s.sum ? 'Challenge geschafft' : w ? `Tag ${t - s.a + 1} von ${s.L.length}${open}` : t < s.a ? `Startet am ${fmt(s.a, { day: 'numeric', month: 'long' })}` : `Vorbei${open}`}</small></button><b>${N0(s.got)}<span>/${N0(s.sum)}</span></b></div><button class="cs" data-a="chal" data-id="${esc(c.id)}" tabindex="-1" aria-hidden="true">${s.L.map(x => `<i class="${x.on ? 'y' : ''} ${x.d === t ? 'n' : ''}" style="height:${Math.round(x.n / big * 100)}%"></i>`).join('')}</button></div>`;
}
function rChal() {
  const el = $('chd'); if (!el || !dlg.open) return; const c = D.get(el.dataset.id); if (!c) return dlg.close(); const s = chal({ ...c, id: el.dataset.id }), t = today();
  html(el, `<p class="big1"><b>${N0(s.got)}</b><span>/${N0(s.sum)}</span><em>${s.got >= s.sum ? 'geschafft' : `noch ${N0(s.sum - s.got)}`}</em></p>${meter(s.got, s.sum, c.title)}<div class="cd7">${[0, 1, 2, 3, 4, 5, 6].map(i => `<span>${wd(mon(t) + i)}</span>`).join('')}${s.L.map((x, i) => `<button type="button" data-a="dot" data-id="${esc(el.dataset.id)}" data-day="${x.d}" data-k="x${x.d}" ${i ? '' : `style="grid-column:${C.dow(x.d) + 1}"`} class="${x.on ? 'y' : ''} ${x.d === t ? 'n' : ''} ${x.easy ? 'e' : ''}" aria-pressed="${x.on}" aria-label="${fmt(x.d, { day: 'numeric', month: 'long' })}, ${x.n} ${esc(c.title)}" ${x.d > t ? 'disabled' : ''}><small>${fmt(x.d, { day: 'numeric' })}</small><b>${x.n}</b></button>`).join('')}</div>${s.L.some(x => x.easy) ? '<p class="m ce"><i></i>leichter Tag</p>' : ''}`);
}
function showChal(id) {
  const c = D.get(id); if (!c) return;
  open(`<h2>${esc(c.title)}</h2><div id="chd" data-id="${esc(id)}"></div><div class="end"><button class="del l" value="del">Löschen</button><button class="glow" value="x">Fertig</button></div>`, a => { dlg.close(); if (a === 'del') change([[id, null]], 'Challenge gelöscht', true); }); F.onchange = null; rChal();
}
function item(x, ev) {
  const b = blocksOf(x.id, ev), nb = b.find(e => !e.done && C.num(e.date) * C.DAY + C.min(e.start) + len(e) > C.nowAbs()), t = today(), r = rest(x, ev), bits = [];
  if (x.due) { const n = C.num(x.due) - t; bits.push(n < 0 && !x.done ? 'überfällig' : n === 0 ? 'bis heute' : n === 1 ? 'bis morgen' : `bis ${short(C.num(x.due))}`); }
  if (nb) bits.push(`Slot ${C.num(nb.date) === t ? 'heute' : short(C.num(nb.date))} ${z(nb.start)}`); if (b.length > 1 && b.some(e => e.done)) bits.push(`${b.filter(e => e.done).length} von ${b.length} Blöcken`);
  else if (!b.length && x.min) bits.push(dur(x.min));
  return `<div class="it ${x.done ? 'off' : ''}">${ck(x.done, 'task', x.id, x.title + ' erledigt')}<button class="t" data-a="edit" data-id="${esc(x.id)}" data-k="t${esc(x.id)}">${esc(x.title)}${bits.length ? `<small class="${bits[0] === 'überfällig' ? 'w' : ''}">${esc(bits.join(', '))}</small>` : ''}</button>${!x.done && r > 0 ? `<button class="chip" data-a="slot" data-id="${esc(x.id)}">Slot finden</button>` : ''}${x.done ? '' : `<button class="st" data-a="star" data-id="${esc(x.id)}" data-k="s${esc(x.id)}" aria-pressed="${x.top === C.str(t)}" aria-label="In Top 3">${STAR}</button>`}</div>`;
}
/* Horizont mit Atmosphäre und Sonne bei sx. th = Dicke der Atmosphäre im Verhältnis zum Radius, id hält die Verläufe mehrerer Bilder auseinander. */
function horizon(W, H, sx, id, lift, r = W < 500 ? .95 : 1.05, th = .16) {
  const R = W * r, cx = W / 2, cy = H * lift + R, f = Math.max(0, Math.min(1, sx / W)), o = 1 + th, k = 1 / o, q = th / .16, at = (x, r = R) => [x, cy - Math.sqrt(r * r - (x - cx) ** 2)], [gx, gy] = at(sx);
  const base = `<defs><radialGradient id="${id}atm" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${R * o}"><stop offset="${k}" stop-color="#8ea0ff" stop-opacity=".85"/><stop offset="${k + .025 * q}" stop-color="#6377f5" stop-opacity=".42"/><stop offset="${k + .07 * q}" stop-color="#4555d8" stop-opacity=".16"/><stop offset="1" stop-color="#3a48c8" stop-opacity="0"/></radialGradient>
<radialGradient id="${id}pl" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${R}"><stop offset="${1 - .28 * q}" stop-color="#05060d"/><stop offset="${1 - .07 * q}" stop-color="#0c0f2a"/><stop offset="1" stop-color="#2b3790"/></radialGradient>
<linearGradient id="${id}rim"><stop offset="0" stop-color="#8c9cff" stop-opacity=".25"/><stop offset="${f}" stop-color="#fff"/><stop offset="1" stop-color="#8c9cff" stop-opacity=".25"/></linearGradient>
<radialGradient id="${id}sun"><stop offset="0" stop-color="#fff"/><stop offset=".12" stop-color="#e4e8ff" stop-opacity=".95"/><stop offset=".35" stop-color="#93a3ff" stop-opacity=".4"/><stop offset="1" stop-color="#6b7dff" stop-opacity="0"/></radialGradient></defs>
<circle cx="${cx}" cy="${cy}" r="${R * o}" fill="url(#${id}atm)" stroke="none"/><circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#${id}pl)" stroke="url(#${id}rim)" stroke-width="2"/>`;
  return { base, at, R, glow: `<circle cx="${gx}" cy="${gy}" r="${W < 500 ? 60 : 90}" fill="url(#${id}sun)" stroke="none"/>` };
}
/* Planetenhorizont: der Tag von 6 bis 24 Uhr als Bogen, Termine leuchten darauf */
let skyArg = null;
function sky(day, now) {
  skyArg = [day, now]; const el = $('sky'), W = el.clientWidth, H = el.clientHeight; if (!W) return;
  const t0 = today() * C.DAY, pad = W * .05, px = a => pad + (Math.min(1440, Math.max(360, a - t0)) - 360) / 1080 * (W - 2 * pad), { base, at, R, glow } = horizon(W, H, px(now), 's', W < 500 ? .57 : .56); let s = base;
  const arc = (a, b, r) => { const [x1, y1] = at(px(a), r), [x2, y2] = at(px(b), r); return `M${x1} ${y1}A${r} ${r} 0 0 1 ${x2} ${y2}`; };
  for (const h of [6, 9, 12, 15, 18, 21, 24]) { const [x, y] = at(px(t0 + h * 60), R); s += `<path d="M${x} ${y + 5}v6" stroke="#aab4f0" stroke-width="1.500"/><text x="${x}" y="${y + 27}">${h}</text>`; }
  for (const x of day) if (!x.all && x.e > t0 + 360) s += `<path d="${arc(Math.max(x.s, t0 + 360), Math.min(x.e, t0 + 1440) - 6, R)}" stroke="var(--${ar(x.ev.area)})" stroke-width="7" opacity="${x.e <= now ? .45 : 1}"/>`;
  if (now - t0 >= 300) s += glow;
  html(el, s);
}
/* Großes Fenster: kommende Termine, die nicht mehr ganz in die Kachel passen, ausblenden. Heutige bleiben, notfalls scrollt nur die Liste. */
function fitPlan() {
  const p = $('plan'), k = [...p.children]; for (const x of k) x.hidden = false; if (!wide.matches) return;
  const end = p.getBoundingClientRect().bottom + 1, a = k.findIndex(x => x.classList.contains('up')); if (a < 0) return;
  let i = k.findIndex((x, j) => j >= a && x.getBoundingClientRect().bottom > end); if (i < 0) return; if (k[i - 1]?.classList.contains('up')) i--;
  for (const x of k.slice(i)) x.hidden = true;
}
const ro = new ResizeObserver(() => skyArg && sky(...skyArg)); ro.observe($('sky')); addEventListener('resize', () => { if (Store.state.in) render(); });

/* ---------- Woche ---------- */
let G = null, frame = 330; // sichtbares Raster: erste Minute, Pixel pro Minute, Tage. frame = Höhe von allem außer dem Raster
function rWeek(again) {
  if (drag?.on) return;
  const m = small.matches, a = m ? sel : mon(sel), n = m ? 1 : 7, t = today(), now = C.nowAbs(), ev = events(), m0 = mon(sel), wk = C.expand(ev, m0 - 1, m0 + 7), list = wk.filter(x => x.e > a * C.DAY && x.s < (a + n) * C.DAY), bad = new Set(trouble().map(x => x.x.id));
  const e = m0 + 6, sm = fmt(m0, { month: 'long' }) === fmt(e, { month: 'long' });
  html($('wt'), m ? `${fmt(sel, { weekday: 'long', day: 'numeric', month: 'long' })}` : `${sm ? fmt(m0, { day: 'numeric' }).replace('.', '') + '.' : fmt(m0, { day: 'numeric', month: 'short' }) + ' '}–${sm ? '' : ' '}${fmt(e, { day: 'numeric', month: sm ? 'long' : 'short' })} ${fmt(e, { year: 'numeric' })}<small>KW ${C.week(m0)}</small>`);
  html($('strip'), `<button data-a="wk" data-n="-1" aria-label="Woche zurück"><svg viewBox="0 0 24 24"><path d="M14 6l-6 6 6 6"/></svg></button>` + [0, 1, 2, 3, 4, 5, 6].map(i => { const d = m0 + i, as = [...new Set(wk.filter(x => x.day === d).map(x => ar(x.ev.area)))]; return `<button data-a="day" data-day="${d}" data-k="${i}" class="${d === t ? 'now' : ''}" ${d === sel ? 'aria-current="date"' : ''} aria-label="${short(d)}">${wd(d)}<b>${fmt(d, { day: 'numeric' }).replace('.', '')}</b><u>${as.map(x => `<i class="${x}"></i>`).join('')}</u></button>`; }).join('') + `<button data-a="wk" data-n="1" aria-label="Woche vor"><svg viewBox="0 0 24 24"><path d="M10 6l6 6-6 6"/></svg></button>`);
  let h0 = 7, h1 = 22; const seg = [];
  for (let i = 0; i < n; i++) {
    const d = a + i, o = d * C.DAY, l = [];
    for (const x of list) if (!x.all) { const s = Math.max(x.s - o, 0), e2 = Math.min(x.e - o, C.DAY); if (e2 > 0 && s < C.DAY && !(x.day < d && e2 <= 420)) { l.push({ x, s, e: e2 }); h0 = Math.min(h0, Math.floor(Math.max(0, s - x.tb) / 60)); h1 = Math.max(h1, Math.ceil(e2 / 60)); } }
    seg.push(C.lanes(l));
  }
  const H = m ? 58 : Math.max(24, Math.min(90, Math.floor((innerHeight - frame) / (h1 - h0)))), y = v => (v - h0 * 60) * H / 60;
  let head = '<div></div>', body = `<div class="hrs">${Array.from({ length: h1 - h0 - 1 }, (_, i) => `<span style="top:${(i + 1) * H}px">${h0 + i + 1}</span>`).join('')}</div>`, has = false;
  for (let i = 0; i < n; i++) {
    const d = a + i, ad = list.filter(x => x.all ? x.day === d : x.day < d && x.e - d * C.DAY <= 420 && x.e > d * C.DAY), hd = C.holiday(d); has ||= ad.length || hd;
    head += `<div class="${d === t ? 'on' : ''}"><span class="wd">${wd(d)}</span><b>${fmt(d, { day: 'numeric' }).replace('.', '')}</b>${hd ? `<em>${hd}</em>` : ''}${ad.map(x => `<button class="ad ${ar(x.ev.area)}" data-a="ev" data-id="${esc(x.id)}" data-day="${x.day}">${esc(x.ev.title)}${x.all ? '' : ' bis ' + h(x.e)}</button>`).join('')}</div>`;
    body += `<div class="dc ${d === t ? 'on' : ''} ${hd ? 'hol' : ''}" data-day="${d}">` + seg[i].map(({ x, s, e: e2, lane, of }) => {
      const hh = Math.max(20, y(e2) - y(s) - 2), o = d * C.DAY;
      return (x.tb && x.s - o === s ? `<i class="tr" style="top:${y(s - x.tb)}px;height:${y(s) - y(s - x.tb)}px" title="Weg"></i>` : '') + (x.ta && x.e - o === e2 ? `<i class="tr" style="top:${y(e2)}px;height:${y(e2 + x.ta) - y(e2)}px" title="Weg"></i>` : '')
        + `<button class="ev ${ar(x.ev.area)} ${hh < 40 ? 'lo' : hh < 58 ? 'mid' : ''} ${x.ev.task ? 'blk' : ''} ${kind(x.ev) === 'kl' ? 'kl' : ''} ${x.ev.done ? 'done' : ''} ${bad.has(x.id) ? 'bad' : ''}" data-a="ev" data-id="${esc(x.id)}" data-day="${x.day}" data-k="${esc(x.id)}${x.day}" lang="de" style="top:${y(s) + 1}px;height:${hh}px;left:calc(${lane / of * 100}% + 2px);width:calc(${100 / of}% - 4px)"><b>${esc(x.ev.title)}</b><small>${range(x)}</small><i class="rs"></i></button>`;
    }).join('') + (d === t && now % 1440 >= h0 * 60 && now % 1440 < h1 * 60 ? `<i class="nl" style="top:${y(now % 1440)}px"></i>` : '') + '</div>';
  }
  html($('cal'), `<div class="ch ${has ? 'has' : ''}" style="--n:${n}">${head}</div><div class="cb" style="--n:${n};--r:${h1 - h0}">${body}</div>`);
  $('cal').style.setProperty('--h', H + 'px'); G = { h0, h1, k: H / 60 };
  const sum = f => wk.filter(x => !x.all && x.day >= m0 && x.day < m0 + 7 && f(x)).reduce((s, x) => s + x.e - x.s, 0), free = [0, 1, 2, 3, 4, 5, 6].reduce((s, i) => s + C.freeOn(C.expand(ev, m0 + i - 1, m0 + i + 1), m0 + i, S(), now).reduce((q, r) => q + r[1] - r[0], 0), 0), hh = v => (v / 60).toLocaleString('de-DE', { maximumFractionDigits: 1 });
  html($('nums'), [['uni', 'Std Uni', sum(x => x.ev.area === 'uni' && !x.ev.task)], ['arbeit', 'Std Arbeit', sum(x => x.ev.area === 'arbeit' && !x.ev.task)], ['', 'Std für Aufgaben', sum(x => x.ev.task)], ['privat', 'Std Privat und Gym', sum(x => !x.ev.task && ['privat', 'gym'].includes(ar(x.ev.area)))], ['', 'Std noch frei für Slots', free]].map(([c, l, v]) => `<div class="${c}"><b>${hh(v)}</b>${l}</div>`).join(''));
  // Alles samt Zahlen passt ins Fenster: einmal nachmessen und mit der echten Höhe neu zeichnen
  const f = Math.ceil($('woche').getBoundingClientRect().bottom + scrollY - (h1 - h0) * H); if (!m && !again && f !== frame) { frame = f; rWeek(true); }
}
small.addEventListener('change', render);

/* ---------- Uni ---------- */
/* Klausur, Präsi oder Abgabe = Termin im Bereich Uni, erkannt am Titel. Fach oder Vorbereitung = Aufgabe mit exam: Termin-id, gelernt wird in deren Blöcken. */
const KL = /klausur|prüfung|testat|examen/i, PR = /präsi|präsentation|referat|vortrag|abgabe|kolloquium/i, NOX = /vorbereit|lern|besprech|einsicht|anmeld|übung|probe/i;
const kind = e => e.task || e.rep || ar(e.area) !== 'uni' || NOX.test(e.title) ? '' : KL.test(e.title) ? 'kl' : PR.test(e.title) ? 'pr' : '';
const past = id => { if (!id) return false; const e = D.get(id); return !e || C.num(e.date) < today(); };
const nice = s => s.replace(/\s*(?:abschluss)?klausur\s*:?\s*/i, ' ').trim().replace(/^(?:in|zu|für)\s+/i, '') || s, fach = t => t.title.replace(/\s+(?:lernen|vorbereiten)$/i, '');
const plans = id => tasks().filter(t => t.exam === id), std = m => (m / 60).toLocaleString('de-DE', { maximumFractionDigits: 1 }), unfold = new Set();
/* Themen eines Lernblocks: die Liste wird gleichmäßig auf die Blöcke verteilt */
function topic(b, id) {
  const t = D.get(b.task), T = t?.topics || []; if (!t?.exam) return ''; if (!T.length) return / lernen$/i.test(t.title) ? ', Lernblock' : ', Vorbereitung';
  const B = blocksOf(b.task), i = B.findIndex(x => x.id === id), a = Math.floor(i * T.length / B.length), l = T.slice(a, Math.max(a + 1, Math.floor((i + 1) * T.length / B.length))).map(x => x.n);
  return ', ' + l.slice(0, 2).join(', ') + (l.length > 2 ? ` und ${l.length - 2} weitere` : '');
}
function score(t, ev) { const b = blocksOf(t.id, ev), done = t.done ? t.min : Math.min(t.min || 0, b.filter(x => x.done).reduce((q, x) => q + len(x), 0)); return { done, min: t.min || 0, nx: b.find(x => !x.done && C.num(x.date) * C.DAY + C.min(x.start) + len(x) > C.nowAbs()), open: rest(t, ev) }; }
const meter = (v, n, l) => `<div class="meter" role="meter" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${v}" aria-label="${esc(l)}"><i style="width:${n ? Math.min(100, v / n * 100) : 0}%"></i></div>`;
const cd = (d, t = today()) => d === t ? '<b>heute</b>' : d === t + 1 ? '<b>morgen</b>' : `<b>${d - t}</b><span>Tage</span>`, whenAt = e => short(C.num(e.date)) + (C.isT(e.start) ? `, ${z(e.start)}–${z(e.end)}` : '');
function rUni() {
  const t = today(), now = C.nowAbs(), ev = events(), X = ev.filter(e => kind(e) && C.num(e.date) >= t).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)), E = X.filter(e => kind(e) === 'kl');
  const nx = E[0]; html($('ut'), nx ? `${C.num(nx.date) === t ? 'Heute' : C.num(nx.date) === t + 1 ? 'Morgen' : `Noch ${C.num(nx.date) - t} Tage bis`} ${esc(nice(nx.title))}` : 'Uni');
  html($('exams'), E.map((e, i) => {
    const F = plans(e.id).map(f => ({ f, s: score(f, ev) })), done = F.reduce((q, x) => q + x.s.done, 0), min = F.reduce((q, x) => q + x.s.min, 0);
    return `<section class="tile ex ${i ? '' : 'nx'}"><button class="xh" data-a="ev" data-id="${esc(e.id)}" data-day="${C.num(e.date)}" data-k="x${esc(e.id)}"><span>${esc(nice(e.title))}<small>${whenAt(e)}</small></span></button><p class="cd">${cd(C.num(e.date))}</p>
${F.length ? `${meter(done, min, nice(e.title))}<p class="m">${std(done)} von ${std(min)} Stunden gelernt</p>` : ''}<div class="fs">${F.map(({ f, s }) => {
      const T = f.topics || [], on = unfold.has(f.id), bits = [s.nx ? `Nächster Slot ${C.num(s.nx.date) === t ? 'heute' : short(C.num(s.nx.date))} ${z(s.nx.start)}` : s.done >= s.min && s.min ? 'Geschafft' : 'Kein Slot geplant'];
      return `<div class="fa"><div class="row"><button class="t" data-a="edit" data-id="${esc(f.id)}" data-k="f${esc(f.id)}">${esc(fach(f))}<small>${bits.join(', ')}</small></button><b>${std(s.done)}<span>/${std(s.min)} Std</span></b></div>${meter(s.done, s.min, fach(f))}
${s.open > 0 && !f.done ? `<button class="chip" data-a="slot" data-id="${esc(f.id)}">${std(s.open)} Std noch einplanen</button>` : ''}${T.length ? `<button class="fold" data-a="fold" data-id="${esc(f.id)}" data-k="o${esc(f.id)}" aria-expanded="${on}">${T.filter(x => x.done).length} von ${T.length} Themen<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>${on ? T.map((x, j) => `<div class="it ${x.done ? 'off' : ''}">${ck(x.done, 'topic', f.id, x.n).replace('data-k="', `data-n="${j}" data-k="${j}`)}<span class="t">${esc(x.n)}</span></div>`).join('') : ''}` : ''}</div>`;
    }).join('')}</div>${F.length ? '' : `<button class="glow" data-a="study" data-id="${esc(e.id)}">Lernplan mit 8 Stunden anlegen</button>`}
<form class="addf" data-exam="${esc(e.id)}"><input maxlength="120" autocomplete="off" aria-label="Fach für ${esc(nice(e.title))}" placeholder="Fach dazu, zum Beispiel Statistik 8h" data-k="n${esc(e.id)}"></form></section>`;
  }).join('') || (ready ? '<section class="tile"><p class="m">Noch keine Klausur eingetragen. Schreib oben zum Beispiel „Klausur Statistik 15.2. 10–12 Uhr“.</p></section>' : ''));

  const P = X.filter(e => kind(e) === 'pr').map(e => [e.date + e.start, () => { const f = plans(e.id)[0], s = f && score(f, ev); return `<div class="it"><button class="t" data-a="ev" data-id="${esc(e.id)}" data-day="${C.num(e.date)}">${esc(e.title)}<small>${whenAt(e)}${s ? s.nx ? `, Vorbereitung ${C.num(s.nx.date) === t ? 'heute' : short(C.num(s.nx.date))} ${z(s.nx.start)}` : s.done >= s.min ? ', vorbereitet' : '' : ''}</small></button>${f ? `<button class="chip" data-a="edit" data-id="${esc(f.id)}">${std(s.done)}/${std(s.min)} Std</button>` : `<button class="chip" data-a="study" data-id="${esc(e.id)}">Vorbereiten</button>`}<p class="cd s">${cd(C.num(e.date))}</p></div>`; }]);
  const A = tasks().filter(x => !x.exam && ar(x.area) === 'uni' && x.due && (!x.done || x.done === C.str(t))).map(x => [x.due, () => item(x, ev)]);
  html($('dues'), [...P, ...A].sort((a, b) => a[0].localeCompare(b[0])).map(x => x[1]()).join('') || '<p class="m">Nichts offen. „Abgabe Hausarbeit 15.3.“ landet zum Beispiel hier.</p>');

  const ids = new Set(tasks().filter(x => x.exam).map(x => x.id)), L = C.expand(ev.filter(e => ids.has(e.task)), t, t + 200); let d = 0;
  html($('learn'), L.filter(x => x.day === t || !x.ev.done && x.s > now).slice(0, small.matches ? 4 : Math.max(3, Math.min(6, Math.floor((innerHeight - 600) / 130)))).map(x => (x.day !== d ? `<p class="up">${(d = x.day) === t ? 'Heute' : d === t + 1 ? 'Morgen' : fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}</p>` : '') + planRow(x, now)).join('') || '<p class="m">Gerade ist nichts geplant.</p>');

  /* Wochen von heute bis zur letzten Klausur oder zum letzten Lernblock */
  const m0 = mon(t), end = Math.max(m0 + 34, ...X.map(e => C.num(e.date)), ...L.map(x => x.day)), W = []; const all2 = C.expand(ev.filter(e => ids.has(e.task)), m0, end);
  for (let m = m0; m <= end && W.length < 16; m += 7) { const l = all2.filter(x => x.day >= m && x.day < m + 7), y = l.filter(x => x.ev.done).reduce((q, x) => q + x.e - x.s, 0); W.push({ m, y, p: l.reduce((q, x) => q + x.e - x.s, 0) - y, x: E.filter(e => C.num(e.date) >= m && C.num(e.date) < m + 7) }); }
  const top = Math.max(240, ...W.map(w => w.y + w.p));
  html($('weeks'), W.map(w => { const l = `Woche ab ${short(w.m)}: ${std(w.y)} Std gelernt, ${std(w.p)} Std geplant${w.x.length ? ', Klausur ' + w.x.map(e => nice(e.title)).join(' und ') : ''}`; return `<button data-a="go" data-day="${w.m === m0 ? t : w.m}" class="${w.m === m0 ? 'on' : ''}" title="${esc(l)}" aria-label="${esc(l)}"><em>${w.y + w.p ? std(w.y + w.p) : ''}</em><span style="height:${(w.y + w.p) / top * 100}%">${w.p ? `<i style="flex:${w.p}"></i>` : ''}${w.y ? `<i class="y" style="flex:${w.y}"></i>` : ''}</span><b>${fmt(w.m, { day: 'numeric' })}<small>${fmt(w.m, { month: 'short' }).replace('.', '')}</small></b><u class="${w.x.length ? 'x' : ''}"></u></button>`; }).join(''));
}
/* Lernzeit anlegen. phase verteilt mehrere Fächer versetzt */
const LEAD = 28, startOf = d => C.str(Math.max(today(), C.num(d) - LEAD));
function study(id, name, min) {
  const e = D.get(id); if (!e) return; const kl = kind(e) === 'kl', F = plans(id), title = `${name || (kl ? nice(e.title) : e.title.split(':')[0])} ${kl ? 'lernen' : 'vorbereiten'}`; if (F.some(f => f.title.toLowerCase() === title.toLowerCase())) return toast('Das Fach steht schon drin.');
  const k = 't_' + uid(), n = { t: 'task', title: title.slice(0, 160), area: 'uni', due: e.date, min: min || (kl ? 480 : 240), exam: id, from: startOf(e.date), at: Date.now() }, r = assign([{ id: k, t: n, need: n.min, phase: F.length ? (F.length % 3 + .5) / 3 : .5 }]);
  change([[k, n], ...r.list], r.lines.join('\n'), true); return true;
}
/* Alle offenen Lernblöcke neu verteilen, Erledigtes zählt mit */
function relearn(s = S(), also = []) {
  const P = tasks().filter(t => t.exam && !past(t.exam)).map(t => { const b = blocksOf(t.id), F = plans(t.exam); return { id: t.id, need: Math.max(0, t.min - b.filter(x => x.done).reduce((q, x) => q + len(x), 0)), drop: b.filter(x => !x.done).map(x => x.id), phase: (F.findIndex(f => f.id === t.id) + .5) / F.length }; }).filter(p => p.need);
  if (!P.length) return also.length ? change(also, 'Gespeichert') : toast('Es ist noch kein Lernplan da.');
  const r = assign(P, events(), '', s), n = r.list.filter(x => x[1]).length; change([...also, ...r.list], `Lernplan neu verteilt: ${n} ${n === 1 ? 'Block' : 'Blöcke'}${n ? `, los geht es ${r.first === today() ? 'heute' : 'am ' + short(r.first)}` : ''}${r.short ? '\nEin Teil passt vor den Klausuren nicht mehr rein' : ''}`, true);
}
/* Klausur verschoben oder gelöscht: Fächer und offene Lernblöcke ziehen mit */
function follow(list) {
  const own = new Set(list.map(x => x[0])), out = [];
  for (const [id, d] of list) {
    const o = D.get(id); if (o?.t !== 'event' || o.task) continue; const F = tasks().filter(t => t.exam === id && !own.has(t.id)); if (!F.length) continue;
    if (!d) { for (const f of F) out.push([f.id, null], ...blocksOf(f.id).filter(b => !own.has(b.id)).map(b => [b.id, null])); continue; }
    if (d.date === o.date) continue;
    const p = F.map((f, i) => { const n = { ...f, due: d.date, from: startOf(d.date) }, b = blocksOf(f.id).filter(b => !b.done && !own.has(b.id)); out.push([f.id, n]); return { id: f.id, t: n, need: b.reduce((q, x) => q + len(x), 0), drop: b.map(x => x.id), phase: (i + .5) / F.length }; }).filter(x => x.need);
    const evs = events().filter(e => !own.has(e.id)); for (const [k, x] of list) if (x?.t === 'event') evs.push({ ...x, id: k }); out.push(...assign(p, evs).list);
  }
  return out;
}
function editFach(id) {
  const o = D.get(id), bl = blocksOf(id), kl = / lernen$/i.test(o.title), T = o.topics || [], HR = [60, 120, 180, 240, 300, 360, 480, 600, 720, 900, 1200, 1500, 1800, 2400], mins = HR.includes(o.min) ? HR : [...HR, o.min].sort((a, b) => a - b);
  open(`<h2>${esc(fach(o))}</h2><label>Name<input id="f_t" required maxlength="140" autocomplete="off" value="${esc(fach(o))}"></label><div class="two"><label>${kl ? 'Lernzeit' : 'Vorbereitung'} insgesamt<select id="f_m">${opt(mins.map(k => [k, std(k) + ' Std']), o.min)}</select></label><label>Slots ab<input type="date" id="f_d" value="${esc(o.from)}"></label></div>
<label>Themen, eins pro Zeile<textarea id="f_b" class="big" maxlength="6000">${esc(T.map(x => x.n).join('\n'))}</textarea></label>
${bl.length ? `<p class="up">Im Kalender</p>${bl.map(b => `<div class="it ${b.done ? 'off' : ''}"><button type="button" class="t" data-a="ev" data-id="${esc(b.id)}" data-day="${C.num(b.date)}">${short(C.num(b.date))}<small>${esc(z(b.start))}–${esc(z(b.end))}${T.length ? esc(topic(b, b.id)) : ''}</small></button></div>`).join('')}` : ''}
<div class="end"><button class="del l" value="del" formnovalidate>Löschen</button><button class="quiet" value="x" formnovalidate>Abbrechen</button><button class="glow" value="ok">Speichern</button></div>`, a => {
    if (a === 'x') return dlg.close(); if (a === 'del') { dlg.close(); return change([[id, null], ...bl.map(b => [b.id, null])], 'Gelöscht'); }
    const name = v('f_t'); if (!name) return say('Das Fach braucht einen Namen.'); const seen = new Set(), topics = $('f_b').value.split('\n').map(s => s.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, '').trim().slice(0, 160)).filter(s => s && !seen.has(s) && seen.add(s)).slice(0, 80).map(n => ({ n, done: !!T.find(x => x.n === n)?.done }));
    const n = { ...o, title: `${name} ${kl ? 'lernen' : 'vorbereiten'}`, min: +v('f_m'), from: C.isD(v('f_d')) ? v('f_d') : o.from, topics }, open = bl.filter(b => !b.done), re = n.min !== o.min || n.from !== o.from, drop = re ? open.map(b => b.id) : [], need = Math.max(0, n.min - bl.filter(b => b.done).reduce((q, b) => q + len(b), 0)), l = [[id, n], ...renamed(n, bl, drop)];
    const r = re && need ? assign([{ id, t: n, need, drop }]) : { list: drop.map(d => [d, null]), lines: [] }; dlg.close(); change([...l, ...r.list], r.lines.join('\n') || 'Gespeichert', true);
  }); F.onchange = null;
}

/* ---------- Jahresziele: ein Eintrag pro Ziel (t: goal). Lesen und Rechnen übernimmt ziele.js ---------- */
let zy = 0; const zyear = () => { const n = new Date(); return zy || n.getFullYear() + (n.getMonth() >= 10 ? 1 : 0); }; // ab November geht es ums neue Jahr
const goals = y => all('goal').filter(g => g.year === y).sort((a, b) => (a.at || 0) - (b.at || 0)), Z2 = n => n.toLocaleString('de-DE', { maximumFractionDigits: Math.abs(n) < 20 ? 1 : 0 }), ZN = n => n.toLocaleString('de-DE', { maximumFractionDigits: 2 });
const abs = (d, t) => C.num(d) * C.DAY + C.min(t), endOf = b => abs(b.date, b.start) + len(b);
function zctx() {
  const ev = events(), L = Gym.data?.list || [];
  return {
    today: today(), kg: Gym.data?.kg || D.get('kcal')?.kg || 0, // sonst das Gewicht aus dem Kalorienrechner
    habit: (id, a, b) => { let n = 0; for (let d = a; d <= b; d++) if (D.get('d_' + C.str(d))?.done?.[id]) n++; return n; },
    gym: (a, b) => new Set(L.map(w => w.date).filter(d => C.num(d) >= a && C.num(d) <= b)).size,
    lern: (a, b) => ev.filter(e => e.task && e.done && ar(e.area) === 'uni' && C.num(e.date) >= a && C.num(e.date) <= b).reduce((q, e) => q + len(e), 0) / 60,
    weight: d => { const w = L.find(x => x.kg && C.num(x.date) <= d); return w ? { d: w.date, v: w.kg } : null; }, // Liste ist nach Datum absteigend
  };
}
const unit = g => g.by === 'kg' ? 'kg' : g.by === 'lern' ? 'Std' : g.unit || '';
const MASS = /^(kg|g|km|m|Std|€|%|Min|l|h)$/i, U = (n, g) => { const u = unit(g); return u && (n !== 1 || MASS.test(u)) ? ' ' + u : ''; }; // „1 Bücher“ vermeiden
/* Eine Zeile zum Tempo. Der zweite Wert sagt, ob das Ziel hinterherhinkt. */
function pace(g, s) {
  const m1 = MASS.test(unit(g)) ? ' ' + unit(g) : '', tl = s.left > 60 ? `noch ${Math.round(s.left / 30.4)} Monate` : s.left > 1 ? `noch ${s.left} Tage` : s.left === 1 ? 'noch bis morgen' : 'nur noch heute';
  if (s.full) return [g.done ? `Geschafft am ${fmt(C.num(g.done), { day: 'numeric', month: 'long' })}` : 'Geschafft'];
  if (s.left < 0) return ['Frist vorbei', 1];
  if (s.v == null) return ['Trag deinen Startwert ein, dann läuft die Rechnung.'];
  if (s.step) return [s.begun ? tl[0].toUpperCase() + tl.slice(1) : `Bis ${fmt(s.end, { day: 'numeric', month: 'long' })}`];
  const need = Math.abs(s.to - s.v), days = s.end - Math.max(today(), s.start - 1), w = need / days * 7, r = w >= 1 ? `etwa ${Z2(w)}${m1} pro Woche` : `etwa ${Z2(need / days * 30.4)}${m1} pro Monat`;
  if (!s.begun) return [`Startet am ${fmt(s.start, { day: 'numeric', month: 'long' })}, ${r}`];
  const fine = Math.abs(s.to - s.from) < 20 && !Number.isInteger(s.v) || g.by === 'kg', n = fine ? Math.round(Math.abs(s.off) * 10) / 10 : Math.floor(Math.abs(s.off) + 1e-9);
  return n < (fine ? .3 : 1) ? [`Im Plan, ${r}`] : s.off > 0 ? [`${ZN(n)}${U(n, g)} voraus, ${r}`] : [`${ZN(n)}${U(n, g)} hinter dem Plan, ab jetzt ${r}`, 1];
}
const zcount = (g, s) => ({ num: 0, habit: `zählt aus deinem Habit ${D.get(g.habit)?.name || '(gelöscht)'}`, gym: Gym.on ? 'zählt aus dem Gym-Tracker' : 'zählt, sobald der Gym-Tracker unter „Heute“ verbunden ist', lern: 'zählt aus erledigten Lernblöcken', kg: Gym.on ? 'Gewicht kommt aus dem Gym-Tracker' : 0 })[g.by] || '';
/* Etappen mit Datum nach Datum, die anderen in der Reihenfolge des Eintragens danach. i = Platz in g.steps */
const etappen = g => (g.steps || []).map((y, i) => ({ ...y, i })).sort((a, b) => (a.d || '9').localeCompare(b.d || '9') || a.i - b.i);
/* Klausuren aus dem Uni-Tab, die bei einem Uni-Ziel noch nicht als Etappe drinstehen */
const klausuren = g => ar(g.area) !== 'uni' || g.by !== 'schritt' || g.done || (g.steps || []).some(q => /klausuren/i.test(q.n)) ? [] : events().filter(e => kind(e) === 'kl' && C.num(e.date) >= today() && e.date.startsWith(g.year + '-')).sort((a, b) => a.date.localeCompare(b.date)).map(e => ({ n: `Klausur ${nice(e.title)}`.slice(0, 120), done: '', d: e.date })).filter(k => !(g.steps || []).some(q => q.n === k.n));
const inn = n => n === 0 ? 'heute' : n === 1 ? 'morgen' : `in ${n} Tagen`;
function zcard(g, x) {
  const s = Ziele.state(g, x), id = esc(g.id), z0 = zcount(g, s), top = `<div class="row"><button class="t" data-a="ziel" data-id="${id}" data-k="z${id}">${esc(g.title)}</button>${s.step ? ck(g.done, 'zdone', g.id, g.title + ' geschafft') : ''}</div>`, cls = `tile zi ${ar(g.area)} ${s.full ? 'full' : ''}`;
  if (s.step) {
    const E = etappen(g), t = today(), nx = E.find(y => !y.done && y.d && C.num(y.d) >= t), K = klausuren(g), n = E.filter(y => y.done).length;
    return `<section class="${cls} zs">${top}<div class="zn">${g.done ? `<p><b>Geschafft</b><span>am ${fmt(C.num(g.done), { day: 'numeric', month: 'long' })}</span></p>` : `<p><b class="${s.left < 0 && !g.wish ? 'w' : ''}">${Math.abs(s.left)}</b><span>${Math.abs(s.left) === 1 ? 'Tag' : 'Tage'} ${s.left < 0 ? g.wish ? 'nach dem Wunschtermin' : 'über der Frist' : g.due ? (g.wish ? 'bis zum Wunschtermin am ' : 'bis ') + fmt(s.end, { day: 'numeric', month: 'long' }) : 'bis Ende ' + g.year}</span></p>`}${E.length ? `<p class="r"><b>${n}<i>/${E.length}</i></b><span>Etappen</span></p>` : g.done ? '' : `<label class="r zdue">${g.due ? g.wish ? 'Wunschtermin' : 'Frist' : 'Weißt du schon, bis wann?'}<input type="date" data-due="${id}" min="${g.year}-01-01" value="${esc(g.due)}"></label>`}</div>
<ol class="zp">${E.map((y, j) => `<li class="${y.done ? 'y' : y === nx || !nx && !y.done && E.findIndex(q => !q.done) === j ? 'nx' : ''}">${ck(y.done, 'zstep', g.id, y.n).replace('data-k="', `data-n="${y.i}" data-k="${y.i}`)}<span>${esc(y.n)}</span><button class="wd" data-a="zwann" data-id="${id}" data-n="${y.i}" data-k="w${y.i}${id}" aria-label="${esc(y.n)}: Datum ${y.d ? 'ändern' : 'festlegen'}">${y.d ? `${!y.done && C.num(y.d) >= t ? `<b>${inn(C.num(y.d) - t)}</b>` : ''}${short(C.num(y.d))}` : y.done ? '' : 'Datum?'}</button></li>`).join('')}${g.done ? '' : `<li class="add"><i></i><form class="addf" data-goal="${id}"><input maxlength="120" autocomplete="off" aria-label="Etappe für ${esc(g.title)}" placeholder="${E.length ? 'Nächste Etappe' : 'Erste Etappe dahin'}, gern mit Datum" data-k="y${id}"></form></li>`}<li class="goal ${g.done ? 'y' : ''}"><i><svg viewBox="0 0 24 24"><path d="M6 21V4M6 5c4-2.500 7 2 12 0v9c-5 2-8-2.500-12 0"/></svg></i><span>${esc(g.title)}${E.length && !g.done ? `<button class="due" data-a="ziel" data-id="${id}">${g.due ? `${g.wish ? 'Wunschtermin' : 'bis'} ${short(C.num(g.due))}, ändern` : 'Datum festlegen'}</button>` : ''}</span></li></ol>
${K.length ? `<button class="chip zk" data-a="zklaus" data-id="${id}">${K.length === 1 ? 'Deine Klausur' : `Deine ${K.length} Klausuren`} als Etappen übernehmen</button>` : ''}</section>`;
  }
  const [line, late] = pace(g, s), bad = late && !g.wish, hand = g.by === 'num' || g.by === 'kg', one = g.by === 'num' && s.to > s.from && s.to - s.from <= 400 && Number.isInteger(s.v ?? .5), u = esc(unit(g)), mass = MASS.test(unit(g));
  if (s.v == null) return `<section class="${cls}">${top}<div class="zn"><p><b>${ZN(s.to)}</b><span>${u} sind das Ziel</span></p></div><form class="zstart" data-start="${id}"><label>Wo stehst du gerade? In ${u || 'Zahlen'}<input type="number" inputmode="decimal" step="any" min="0" required data-k="q${id}"></label><button class="glow">Los</button></form></section>`;
  const rest = Math.round(Math.abs(s.to - s.v) * 100) / 100, me = marke(g, s);
  return `<section class="${cls}">${top}<div class="zn"><p><b>${ZN(Math.round(s.v * 100) / 100)}</b><span>${u ? u + ' ' : ''}${mass ? 'jetzt' : ''}</span></p><p class="r"><b>${ZN(s.to)}</b><span>${mass ? u + ' ' : ''}Ziel${s.full ? ', geschafft' : `, noch ${ZN(rest)}`}</span></p></div>
<div class="zg" data-g="${id}" role="img" aria-label="${esc(`${g.title}: Stand ${ZN(s.v)}, Ziel ${ZN(s.to)} ${unit(g)} bis ${fmt(s.end, { day: 'numeric', month: 'long' })}. ${line}`)}"><svg></svg></div>
<div class="zf"><p class="${bad ? 'w' : ''}">${esc(line)}${me ? `<small>${esc(me)}</small>` : ''}${z0 ? `<small>${esc(z0[0].toUpperCase() + z0.slice(1))}</small>` : ''}</p>${hand && !g.done ? `<div class="row">${one ? `<button class="ico" data-a="zplus" data-id="${id}" data-n="-1" data-k="m${id}" aria-label="Eins weniger" ${s.v <= s.from ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button><button class="ico glow" data-a="zplus" data-id="${id}" data-n="1" data-k="p${id}" aria-label="Eins mehr"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button>` : ''}<button data-a="zstand" data-id="${id}" data-k="e${id}">Stand eintragen</button></div>` : ''}</div></section>`;
}
/* Zwischenstand, der am nächsten Monatsende bei gleichmäßigem Tempo erreicht wäre */
function marke(g, s) {
  if (s.full || s.left < 20) return ''; const b = new Date(Math.max(today(), s.start) * 864e5), e = Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 0) / 864e5; if (e >= s.end) return '';
  const w = s.from + (s.to - s.from) * (e - s.start + 1) / (s.end - s.start + 1), n = g.by === 'kg' || Math.abs(s.to - s.from) < 10 ? Math.round(w * 10) / 10 : Math.round(w); return n === s.from ? '' : `Marke für Ende ${fmt(e, { month: 'long' })}: ${ZN(n)}${U(n, g)}`;
}
/* Verlauf: gestrichelt der gleichmäßige Weg vom Start zum Ziel, durchgezogen der echte Stand */
function zgraph(box, x) {
  const g = { ...D.get(box.dataset.g), id: box.dataset.g }, s = Ziele.state(g, x), W = box.clientWidth, H = box.clientHeight, el = box.firstElementChild, t = x.today; if (!W || s.v == null) return;
  const x0 = Math.min(s.start, t), xe = s.end, P = []; let last = null;
  if (g.by === 'kg' || g.by === 'num') { const m = new Map([[x0, s.from]]); for (const l of g.log || []) if (C.num(l.d) >= x0) m.set(C.num(l.d), l.v); if (g.by === 'kg') for (const w of Gym.data?.list || []) if (w.kg && C.num(w.date) >= x0) m.set(C.num(w.date), w.kg); P.push(...[...m].sort((a, b) => a[0] - b[0])); if (Math.min(t, xe) > P.at(-1)[0]) P.push([Math.min(t, xe), s.v]); }
  else for (let d = s.start - 1, e = Math.min(t, xe); d <= e; d = d === e ? e + 1 : Math.min(e, d + 7)) P.push([d, Ziele.value(g, d, x) || 0]);
  if (!P.length) P.push([x0, s.from]);
  const vs = [s.from, s.to, ...P.map(q => q[1])], lo = Math.min(...vs), hi = Math.max(...vs), L = 14, R = 26, T = 26, B = 26, px = d => L + Math.max(0, d - x0) / Math.max(1, xe - x0) * (W - L - R), py = v => T + (hi - v) / Math.max(1e-9, hi - lo) * (H - T - B), pt = q => `${px(q[0]).toFixed(1)} ${py(q[1]).toFixed(1)}`, up = s.to >= s.from, id = 'zg' + g.id.replace(/\W/g, '');
  let o = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--c)" stop-opacity=".3"/><stop offset="1" stop-color="var(--c)" stop-opacity="0"/></linearGradient></defs>`;
  const a = new Date(x0 * 864e5), step = W < 420 ? 3 : W < 620 ? 2 : 1; for (let m = 0; m < 14; m++) { const d = Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + 1 + m, 1) / 864e5; if (d > xe) break; const X = px(d); o += `<path d="M${X} ${T}V${H - B}" class="gr"/>`; if (new Date(d * 864e5).getUTCMonth() % step === 0 && X < W - 34) o += `<text x="${X + 5}" y="${H - 7}">${fmt(d, { month: 'short' }).replace('.', '').slice(0, 3)}</text>`; }
  const i0 = [s.start - (s.start > x0 ? 0 : 0), s.from]; o += `<path d="M${pt(i0)}L${pt([xe, s.to])}V${H - B}H${px(i0[0])}Z" fill="url(#${id})" stroke="none"/><path d="M${pt([x0, s.from])}L${pt(i0)}L${pt([xe, s.to])}" class="id"/>`;
  o += `<path d="M${P.map(pt).join('L')}" class="re"/>`; for (const q of P.slice(g.by === 'kg' || g.by === 'num' ? 0 : -1)) o += `<circle cx="${px(q[0])}" cy="${py(q[1])}" r="9" fill="transparent" stroke="none"><title>${short(q[0])}: ${ZN(Math.round(q[1] * 100) / 100)} ${esc(unit(g))}</title></circle>`;
  last = P.at(-1); const gx = px(xe), gy = py(s.to), lx = px(last[0]), ly = py(last[1]);
  o += `<circle cx="${gx}" cy="${gy}" r="15" class="ha"/><circle cx="${gx}" cy="${gy}" r="7" class="zi2"/><circle cx="${lx}" cy="${ly}" r="20" class="ha"/><circle cx="${lx}" cy="${ly}" r="6.500" class="no"/><text x="${gx - 22}" y="${gy + (up ? 5 : 5)}" class="b" text-anchor="end">${ZN(s.to)}${MASS.test(unit(g)) ? ' ' + esc(unit(g)) : ''}</text>`;
  el.setAttribute('viewBox', `0 0 ${W} ${H}`); html(el, o);
}
/* Das Jahr als Horizont: Sonne = heute, Punkte = Fristen und Etappen */
function zyearSky(y, G0) {
  const el = $('zsky'), W = el.clientWidth, H = el.clientHeight; if (!W) return; const a = Ziele.y0(y), n = Ziele.y1(y) - a + 1, t = today(), pad = W * .06, px = d => pad + Math.max(0, Math.min(n, d - a)) / n * (W - 2 * pad), sx = t < a ? pad * .4 : px(t), { base, at, R, glow } = horizon(W, H, sx, 'z', W < 700 ? .5 : .42, W < 700 ? .95 : 1.6, W < 700 ? .1 : .055); let s = base;
  for (let m = 0; m < 12; m++) { const d = Date.UTC(y, m, 1) / 864e5, [X, Y] = at(px(d)), [mx, my] = at(px(d + 15)); s += `<path d="M${X} ${Y + 5}v6" stroke="#aab4f0" stroke-width="1.500"/>`; if (W >= 700 || m % 2 === 0) s += `<text x="${mx}" y="${my + 25}">${fmt(d, { month: 'short' }).replace('.', '').slice(0, 3)}</text>`; }
  if (t <= Ziele.y1(y)) s += glow;
  for (const g of G0) { const c = `var(--${ar(g.area)})`; for (const q of g.by === 'schritt' ? g.steps || [] : []) if (q.d) { const [X, Y] = at(px(C.num(q.d))); s += `<circle cx="${X}" cy="${Y}" r="5" fill="${q.done ? c : '#0c0f2a'}" stroke="${c}" stroke-width="2.500"/>`; } if (g.due && !g.done) { const [X, Y] = at(px(C.num(g.due))); s += `<path d="M${X} ${Y}v-26l14 5-14 5" fill="${c}" stroke="${c}" stroke-width="2"/>`; } }
  html(el, s);
}
function rZiele() {
  const y = zyear(), G0 = goals(y), x = zctx(), t = x.today, st = G0.map(g => { const s = Ziele.state(g, x); return { s, bad: !g.wish && (s.step ? s.left < 0 && !s.full : pace(g, s)[1]) }; }), full = st.filter(q => q.s.full).length, late = st.filter(q => !q.s.full && q.bad).length, a = Ziele.y0(y), n = Ziele.y1(y) - a + 1, d = t - a + 1;
  html($('zt'), `Ziele ${y}`); $('zhero').hidden = !G0.length; $('goals').className = G0.length && G0.length < 4 ? `few n${G0.length}` : '';
  if (G0.length) {
    html($('zday'), d < 1 ? `<b>${1 - d}</b><p><span>${d === 0 ? 'Tag' : 'Tage'}</span>bis ${y}</p>` : d > n ? `<b>${y}</b><p><span>vorbei</span>${full} von ${G0.length} geschafft</p>` : `<b>${d}</b><p><span>von ${n} Tagen</span>${Math.floor(d / n * 100)}% vom Jahr</p>`);
    const nx = G0.flatMap(g => g.by === 'schritt' && !g.done ? [...(g.steps || []).filter(q => q.d && !q.done).map(q => [q.d, q.n]), ...(g.due ? [[g.due, g.title]] : [])] : g.due && !g.done ? [[g.due, g.title]] : []).filter(q => C.num(q[0]) >= t).sort((p, q) => p[0].localeCompare(q[0]))[0];
    html($('znext'), nx ? `<b>${esc(nx[1])}</b>${inn(C.num(nx[0]) - t)}, ${short(C.num(nx[0]))}` : `<b>${G0.length === 1 ? 'Ein Ziel' : G0.length + ' Ziele'}</b>${[full && `${full} geschafft`, late && `${late} hinterher`].filter(Boolean).join(', ') || (d < 1 ? 'Am 1. Januar geht es los' : 'Alles im Plan')}`);
  }
  html($('goals'), G0.map(g => zcard(g, x)).join('') || (ready ? `<section class="tile zleer"><p class="zl">Was soll ${y} passieren?</p><p class="m">Schreib deine Ziele oben ins Feld, mehrere mit Komma getrennt. Der Planer erkennt, woran er den Fortschritt messen kann:</p><ul><li><b>12 Bücher lesen</b>Du tippst auf Plus, wenn eins fertig ist.</li><li><b>3x pro Woche Training</b>Zählt von allein aus dem Gym-Tracker, genauso Habits und Lernstunden.</li><li><b>Führerschein bis Juni</b>Bekommt Etappen zum Abhaken und eine Frist.</li></ul></section>` : ''));
  if (G0.length) { zyearSky(y, G0); for (const b of $('goals').querySelectorAll('.zg')) zgraph(b, x); }
}
/* „Bachelorarbeit anmelden 1.3.“: Datum am Ende gehört zur Etappe */
function zetappe(s, y) { const m = s.match(/^(.+?)\s+(?:bis\s+|am\s+)?(?:zum\s+)?(\d{1,2})\.\s?(\d{1,2})\.?(?:20\d\d)?$/i), d = m && `${y}-${m[3].padStart(2, '0')}-${m[2].padStart(2, '0')}`; return d && C.isD(d) && C.str(C.num(d)) === d ? { n: m[1], done: '', d } : { n: s, done: '' }; }
const zlog = (g, val) => { const d = C.str(today()); return { ...g, from: g.from ?? val, log: [...(g.log || []).filter(l => l.d !== d), { d, v: val }] }; };
function addGoals(text) {
  const y = zyear(), L = Ziele.read(text, all('habit'), y, zctx()); if (!L.length) { toast('Darin habe ich kein Ziel gefunden.'); return false; }
  const how = g => g.by === 'schritt' ? 'mit Etappen zum Abhaken' : g.by === 'kg' ? `Ziel ${ZN(g.to)} kg` : `0 von ${ZN(g.to)} ${unit(g)}`;
  return change(L.map((g, i) => ['z_' + uid() + i, { ...g, at: Date.now() + i }]), L.slice(0, 4).map(g => `${g.title}: ${how(g)}${g.due ? ', bis ' + fmt(C.num(g.due), { day: 'numeric', month: 'long' }) : ''}`).join('\n') + (L.length > 4 ? `\nund ${L.length - 4} weitere` : ''), true);
}
function editZiel(id) {
  const o = D.get(id); if (!o) return; const H = all('habit'), by = o.by === 'habit' ? 'h:' + o.habit : o.by;
  open(`<h2>Ziel ${o.year}</h2><label>Ziel<input id="f_t" required maxlength="120" autocomplete="off" value="${esc(o.title)}"></label>${areaSeg(o.area)}
<label>Gemessen an<select id="f_by">${opt([['schritt', 'Etappen zum Abhaken'], ['num', 'einer Zahl, die ich selbst zähle'], ['gym', 'Trainings aus dem Gym-Tracker'], ['lern', 'gelernten Stunden'], ['kg', 'meinem Körpergewicht'], ...H.map(h => ['h:' + esc(h.id), 'Habit ' + esc(h.name)])], by)}</select></label>
<div class="two" id="f_z"><label>Zielwert<input id="f_to" type="number" inputmode="decimal" step="any" min="0" value="${o.to || ''}"></label><label id="f_ul">Einheit<input id="f_u" maxlength="20" autocomplete="off" value="${esc(o.unit)}"></label><label id="f_fl">Startwert<input id="f_fr" type="number" inputmode="decimal" step="any" min="0" value="${o.from ?? ''}"></label></div>
<label>Bis (leer heißt Jahresende)<input type="date" id="f_d" min="${o.year}-01-01" value="${esc(o.due)}"></label><label class="sw"><input type="checkbox" id="f_w" ${o.wish ? 'checked' : ''}>Nur ein Wunschtermin, ohne Warnung</label>${(o.steps || []).length ? `<label id="f_sl">Etappen, eine pro Zeile<textarea id="f_b" class="big">${esc(o.steps.map(s => s.n).join('\n'))}</textarea></label>` : ''}
<div class="end"><button class="del l" value="del" formnovalidate>Löschen</button>${o.by === 'schritt' ? '' : `<button value="done" formnovalidate>${o.done ? 'Wieder offen' : 'Geschafft'}</button>`}<button class="quiet" value="x" formnovalidate>Abbrechen</button><button class="glow" value="ok">Speichern</button></div>`, a => {
    if (a === 'x') return dlg.close(); if (a === 'del') { dlg.close(); return change([[id, null]], 'Ziel gelöscht', true); } if (a === 'done') { dlg.close(); return ACT.zdone({ dataset: { id } }); }
    const b = v('f_by'), k = b.startsWith('h:') ? 'habit' : b, to = +v('f_to'), n = { ...o, title: v('f_t'), area: pick('area'), by: k, habit: k === 'habit' ? b.slice(2) : '', due: v('f_d'), wish: $('f_w').checked && !!v('f_d') };
    if (!n.title) return say('Das Ziel braucht einen Namen.'); if (k !== 'schritt' && !(to > 0)) return say('Bitte einen Zielwert größer als 0 eintragen.');
    if (n.due && C.num(n.due) < Ziele.y0(o.year)) return say(`Die Frist liegt vor ${o.year}.`);
    n.to = k === 'schritt' ? 0 : to; n.from = k === 'num' ? +v('f_fr') || 0 : k === 'kg' ? +v('f_fr') || null : 0; n.unit = k === 'num' ? v('f_u') : k === 'gym' ? 'Trainings' : k === 'habit' ? 'Tage' : ''; if (k !== 'schritt' && n.from === n.to) return say('Start und Ziel sind gleich.');
    if ($('f_b')) n.steps = [...new Set($('f_b').value.split('\n').map(s => s.trim().slice(0, 120)).filter(Boolean))].map(s => o.steps.find(q => q.n === s) || { n: s, done: '' });
    dlg.close(); change([[id, n]], 'Gespeichert', true);
  });
  const sync = () => { const b = v('f_by'); $('f_z').hidden = b === 'schritt'; $('f_ul').hidden = b !== 'num'; $('f_fl').hidden = b !== 'num' && b !== 'kg'; if ($('f_sl')) $('f_sl').hidden = b !== 'schritt'; }; F.onchange = sync; sync();
}
function editEtappe(id, i) {
  const o = D.get(id), s = o?.steps?.[i]; if (!s) return;
  open(`<h2>Etappe</h2><label>Etappe<input id="f_t" required maxlength="120" autocomplete="off" value="${esc(s.n)}"></label><label>Bis wann? Darf leer bleiben<input type="date" id="f_d" value="${esc(s.d || '')}"></label><div class="end"><button class="del l" value="del" formnovalidate>Löschen</button><button class="quiet" value="x" formnovalidate>Abbrechen</button><button class="glow" value="ok">Speichern</button></div>`, a => {
    if (a === 'x') return dlg.close(); const steps = [...o.steps]; if (a === 'del') steps.splice(i, 1);
    else { const n = v('f_t').trim(); if (!n) return say('Die Etappe braucht einen Namen.'); if (steps.some((q, j) => j !== i && q.n === n)) return say('Diese Etappe gibt es schon.'); const { d, ...r } = s; steps[i] = { ...r, n, ...(v('f_d') ? { d: v('f_d') } : {}) }; }
    dlg.close(); change([[id, { ...o, steps }]], a === 'del' ? 'Etappe gelöscht' : 'Gespeichert', true);
  }); F.onchange = null;
}
function editStand(id) {
  const o = D.get(id), s = Ziele.state(o, zctx()), u = unit(o);
  open(`<h2>${esc(o.title)}</h2><label>${s.v == null ? 'Startwert' : 'Aktueller Stand'}${u ? ' in ' + esc(u) : ''}<input id="f_v" type="number" inputmode="decimal" step="any" min="0" required value="${s.v ?? ''}"></label><p class="m" style="margin-top:8px">Trag die Gesamtzahl ein. Ziel: ${ZN(o.to)} ${esc(u)}.</p><div class="end"><button class="quiet" value="x" formnovalidate>Abbrechen</button><button class="glow" value="ok">Speichern</button></div>`, a => {
    if (a === 'x') return dlg.close(); const n = +v('f_v'); if (!v('f_v') || !(n >= 0)) return say('Bitte eine Zahl eintragen.'); dlg.close(); change([[id, zlog(o, n)]], `${o.title}: ${ZN(n)}${u ? ' ' + u : ''}`, true);
  }); F.onchange = null; $('f_v').select();
}

/* ---------- Ideen: Liste und Mindmap zeigen denselben Baum (t: idea), siehe ideen.js ---------- */
const LOOSE = '_lose', ROOT = '_mitte', SHUT = 'planer_ideen_zu', IVIEW = 'planer_ideen_ansicht', TINT = ['#8092ff', '#7fd3e6', '#ff917b', '#d0ad78', '#8fd6a0', '#e59ad8'], phone = matchMedia('(max-width:760px)');
let isel = '', shut = new Set();
const ideas = () => all('idea'), topics = () => ideas().filter(x => x.topic).sort((a, b) => (a.at || 0) - (b.at || 0)), mapOn = () => !phone.matches && LS(IVIEW) === 'map';
const tint = x => x.id === LOOSE ? '#9da1bd' : TINT[(x.col || 0) % TINT.length];
/* Was aus der Idee geworden ist: [Text, Datensatz-Id], solange es das noch gibt */
const made = x => { const d = x.made && D.get(x.made); return d ? [d.t === 'goal' ? `Ziel ${d.year}${d.done ? ', geschafft' : ''}` : `To-do${d.done ? ', erledigt' : ''}`, x.made] : null; };
const imoves = (x, T) => { const no = new Set(Ideen.under(x)), o = [['', 'Unsortiert']], walk = (k, n) => { if (no.has(k.id)) return; o.push([esc(k.id), '\u2003'.repeat(n) + esc(k.title.slice(0, 60))]); k.kids.forEach(y => walk(y, n + 1)); }; T.top.forEach(t => walk(t, 0)); if (T.loose.some(l => !no.has(l.id))) T.loose.forEach(l => walk(l, 0)); return o; };
function iact(x, T) {
  const id = esc(x.id), m = made(x);
  return `<div class="ia">${m ? `<button class="chip" data-a="iopen" data-id="${id}">${m[0].startsWith('Ziel') ? 'Ziel' : 'To-do'} öffnen</button>` : `<button class="chip" data-a="itodo" data-id="${id}" data-k="it${id}">Als To-do</button><button class="chip" data-a="iziel" data-id="${id}">Als Ziel ${zyear()}</button>`}<button class="chip" data-a="iedit" data-id="${id}">Bearbeiten</button>
<select data-move="${id}" aria-label="Verschieben nach">${opt([['-', 'Verschieben nach …'], ...imoves(x, T)], '-')}</select><form class="addf" data-idea="${id}"><input maxlength="300" autocomplete="off" aria-label="Idee darunter" placeholder="Idee darunter" data-k="iu${id}"></form></div>`;
}
function irow(x, T, n) {
  const id = esc(x.id), on = isel === x.id, zu = shut.has(x.id), m = made(x), sub = [m && m[0], x.note && x.note.split('\n')[0].slice(0, 90)].filter(Boolean).join(', ');
  return `<div class="ir ${on ? 'on' : ''}" style="--d:${Math.min(n, 5)}"><div class="it">${x.kids.length ? `<button class="tw" data-a="ishut" data-id="${id}" data-k="iz${id}" aria-expanded="${!zu}" aria-label="${esc(x.title)} ${zu ? 'aufklappen' : 'zuklappen'}"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>` : '<i class="dot"></i>'}<button class="t" data-a="isel" data-id="${id}" data-k="ii${id}" aria-expanded="${on}">${esc(x.title)}${zu && x.kids.length ? `<span class="n">${Ideen.count(x)}</span>` : ''}${sub ? `<small>${esc(sub)}</small>` : ''}</button></div>${on ? iact(x, T) : ''}</div>${zu ? '' : x.kids.map(k => irow(k, T, n + 1)).join('')}`;
}
function rIdeen() {
  const T = Ideen.tree(ideas()), n = ideas().filter(x => !x.topic).length, map = mapOn(); if (isel && !D.has(isel)) isel = '';
  html($('it'), `Ideen<small>${n ? n === 1 ? 'eine Idee' : n + ' Ideen' : ''}</small>`); for (const b of $('iview').children) b.setAttribute('aria-pressed', (b.dataset.v === 'map') === map);
  $('ilist').hidden = map; $('imap').hidden = !map; if (map) return rMap(T);
  const card = (x, l) => { const id = esc(x.id), zu = shut.has(x.id), c = l.reduce((q, k) => q + 1 + Ideen.count(k), 0); return `<section class="tile ic" style="--c:${tint(x)}"><div class="row"><button class="t" data-a="ishut" data-id="${id}" data-k="ic${id}" aria-expanded="${!zu}">${esc(x.title)}<span class="n">${c}</span></button>${x.topic ? `<button class="ico quiet" data-a="iedit" data-id="${id}" aria-label="Thema ${esc(x.title)} bearbeiten"><svg viewBox="0 0 24 24"><path d="M5 19l1-4L16 5l3 3L9 18z"/></svg></button>` : ''}</div>${zu ? '' : `${l.map(k => irow(k, T, 0)).join('')}${x.topic ? `<form class="addf" data-idea="${id}"><input maxlength="300" autocomplete="off" aria-label="Idee zu ${esc(x.title)}" placeholder="Idee dazu" data-k="ia${id}"></form>` : ''}`}</section>`; };
  html($('ilist'), (T.loose.length ? card({ id: LOOSE, title: 'Unsortiert' }, T.loose) : '') + T.top.map(x => card(x, x.kids)).join('') + (ready ? `<section class="tile ic inew">${!n && !T.top.length ? '<p class="zl">Was geht dir durch den Kopf?</p><p class="m">Schreib eine Idee oben ins Feld oder überall im Planer mit „Idee: …“. Mit „Geschenke: Kochkurs“ landet sie gleich beim passenden Thema.</p>' : ''}<form id="itopic"><input maxlength="60" autocomplete="off" aria-label="Neues Thema" placeholder="Neues Thema, zum Beispiel Essen" data-k="itopic"><button class="ico" aria-label="Thema anlegen"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button></form></section>` : ''));
}
/* Mindmap: Knoten zeichnen, messen, dann ausrechnen und hinstellen. Zu groß für die Kachel: erst verkleinern, dann scrollen. */
let mapKey = '';
function rMap(T, again) {
  if (md?.on) return; const root = { id: ROOT, title: 'Ideen', kids: [...T.top, ...(T.loose.length ? [{ id: LOOSE, title: 'Unsortiert', kids: T.loose }] : [])] }, box = $('iscroll'), st = $('istage'), nodes = [];
  const walk = (x, c, d) => { nodes.push([x, c, d]); if (!shut.has(x.id)) for (const k of x.kids) walk(k, d ? c : tint(k), d + 1); }; walk(root, '#c3ccff', 0);
  $('imap').style.height = Math.max(420, innerHeight - $('imap').getBoundingClientRect().top - scrollY - 28) + 'px';
  html($('iact'), isel && T.by.get(isel) && !T.by.get(isel).topic ? `<div class="ih"><b>${esc(T.by.get(isel).title)}</b><button class="ico quiet" data-a="isel" data-id="${esc(isel)}" aria-label="Schließen">${X}</button></div>` + iact(T.by.get(isel), T) : T.top.length || T.loose.length ? '<p class="m">Idee antippen für mehr. Mit der Maus auf eine andere Idee oder ein Thema ziehen, um sie dort anzuhängen.</p>' : '<p class="m">Noch leer. Schreib oben zum Beispiel „Essen: Ramen-Abend“, dann wächst hier die Karte.</p>');
  const s = nodes.map(([x, c, d]) => { const id = esc(x.id), m = made(x), zu = shut.has(x.id) && x.kids.length; return `<button class="mn d${Math.min(d, 2)} ${isel === x.id ? 'on' : ''}" style="--c:${c}" data-n="${id}" ${d ? `data-a="${d === 1 && x.id !== LOOSE ? 'iedit' : x.id === LOOSE ? 'ishut' : 'isel'}" data-id="${id}" data-k="mn${id}"` : 'tabindex="-1"'}>${esc(x.title)}${zu ? `<span class="n">${Ideen.count(x)}</span>` : ''}${m ? `<small>${m[0]}</small>` : ''}</button>${d && x.kids.length ? `<button class="mf" data-a="ishut" data-id="${id}" data-f="${id}" style="--c:${c}" aria-label="${esc(x.title)} ${zu ? 'aufklappen' : 'zuklappen'}">${zu ? '+' : '−'}</button>` : ''}`; }).join('');
  const key = s + box.clientWidth + 'x' + box.clientHeight + document.fonts?.status; if (key === mapKey && !again && st.firstChild) return; mapKey = key; st.style.transform = ''; html(st, '<svg id="ilines" aria-hidden="true"></svg>' + s);
  const el = new Map([...st.querySelectorAll('.mn')].map(e => [e.dataset.n, e])), size = id => [el.get(id).offsetWidth, el.get(id).offsetHeight], L = Ideen.layout(root, size, id => shut.has(id)), P = 28, W = L.w + 2 * P, Hh = L.h + 2 * P, k = Math.max(.6, Math.min(1.4, box.clientWidth / W, box.clientHeight / Hh)), X0 = P - L.x0, Y0 = P - L.y0; let path = '';
  for (const [x, c] of nodes) { const p = L.pos.get(x.id), [w, hh] = size(x.id); el.get(x.id).style.translate = `${p.x + X0}px ${p.y + Y0}px`; const f = st.querySelector(`[data-f="${CSS.escape(x.id)}"]`), ox = p.x + X0 + (p.side < 0 ? 0 : w), oy = p.y + Y0 + hh / 2; if (f) f.style.translate = `${ox + (p.side < 0 ? -17 : -5)}px ${oy - 11}px`;
    if (!shut.has(x.id)) for (const y of x.kids) { const q = L.pos.get(y.id), [qw, qh] = size(y.id), a = x.id === ROOT ? X0 + (q.side < 0 ? -1 : 1) * w * .3 : ox, b = q.x + X0 + (q.side < 0 ? qw : 0), e = q.y + Y0 + qh / 2, m = (a + b) / 2, col = x.id === ROOT ? tint(y) : c; path += `<path d="M${a} ${oy}C${m} ${oy} ${m} ${e} ${b} ${e}" stroke="${col}" stroke-width="${x.id === ROOT ? 4 : 2}"/>`; } }
  const g = $('ilines'); g.setAttribute('width', W); g.setAttribute('height', Hh); g.innerHTML = path; Object.assign(st.style, { width: W + 'px', height: Hh + 'px', transform: `translate(${Math.max(0, (box.clientWidth - W * k) / 2)}px,${Math.max(0, (box.clientHeight - Hh * k) / 2)}px) scale(${k})`, marginRight: -(W - W * k) + 'px', marginBottom: -(Hh - Hh * k) + 'px' }); st._k = k;
}
/* Umhängen per Maus in der Mindmap */
let md = null;
$('istage').addEventListener('pointerdown', e => { const n = e.target.closest('.mn'), x = n && D.get(n.dataset.n); if (!x || x.topic || e.button || e.pointerType !== 'mouse' || !ready) return; md = { n, id: n.dataset.n, x: e.clientX, y: e.clientY, no: new Set(Ideen.under(Ideen.tree(ideas()).by.get(n.dataset.n))), pid: e.pointerId }; });
addEventListener('pointermove', e => {
  if (!md || e.pointerId !== md.pid) return; const dx = e.clientX - md.x, dy = e.clientY - md.y; if (!md.on) { if (Math.hypot(dx, dy) < 6) return; md.on = true; md.n.classList.add('drag'); }
  const k = $('istage')._k || 1; md.n.style.transform = `translate(${dx / k}px,${dy / k}px)`; const o = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.mn'), ok = o && !md.no.has(o.dataset.n) ? o : null; if (md.o !== ok) { md.o?.classList.remove('drop'); ok?.classList.add('drop'); md.o = ok; }
});
const mdrop = ok => { const m = md; if (!m) return; md = null; if (!m.on) return; noClick = Date.now(); m.n.classList.remove('drag'); m.n.style.transform = ''; m.o?.classList.remove('drop'); if (ok && m.o) imove(m.id, [ROOT, LOOSE].includes(m.o.dataset.n) ? '' : m.o.dataset.n); else render(); };
addEventListener('pointerup', e => md && e.pointerId === md.pid && mdrop(true)); addEventListener('pointercancel', () => mdrop(false)); addEventListener('keydown', e => { if (e.key === 'Escape') mdrop(false); });
function imove(id, up) { const x = D.get(id); if (!x || (x.up || '') === up) return render(); if (up) { shut.delete(up); saveShut(); } change([[id, { ...x, up }]], up ? `Hängt jetzt an „${D.get(up).title}“` : 'Jetzt unsortiert', true); }
const saveShut = () => LS(SHUT, [...shut].filter(i => i === LOOSE || D.has(i)).join(' '));
/* Neue Ideen und Themen aus [{topic, title}] */
function addIdeas(L, up = '') {
  const T = topics(), out = [], msg = []; let i = 0;
  for (const { topic, title } of L) {
    let t = topic && Ideen.find(topic, T); if (topic && !t) { t = { t: 'idea', topic: true, title: topic.slice(0, 60), up: '', col: T.length % TINT.length, at: Date.now() + i, id: 'i_' + uid() + i++ }; T.push(t); out.push([t.id, t]); if (!title) msg.push(`Neues Thema: ${t.title}`); }
    if (!title) continue; out.push(['i_' + uid() + i, { t: 'idea', title, up: t ? t.id : up, at: Date.now() + i++ }]); msg.push(t ? `${t.title}: ${title}` : up ? title : `Idee: ${title}`);
  }
  if (!out.length) { toast(L.length ? 'Das Thema gibt es schon.' : 'Schreib erst eine Idee auf.'); return false; }
  for (const x of out) shut.delete(x[1].up || LOOSE); saveShut(); return change(out, msg.slice(0, 4).join('\n') + (msg.length > 4 ? `\nund ${msg.length - 4} weitere` : ''), true);
}
function editIdee(id) {
  const o = D.get(id), T = Ideen.tree(ideas()), x = T.by.get(id); if (!x) return;
  open(`<h2>${o.topic ? 'Thema' : 'Idee'}</h2><label>${o.topic ? 'Name' : 'Idee'}<input id="f_t" required maxlength="${o.topic ? 60 : 300}" autocomplete="off" value="${esc(o.title)}"></label>${o.topic ? `<div class="seg sw6" role="radiogroup" aria-label="Farbe">${TINT.map((c, i) => `<label style="--c:${c}"><input type="radio" name="col" value="${i}" aria-label="Farbe ${i + 1}" ${i === (o.col || 0) % TINT.length ? 'checked' : ''}><span><i></i></span></label>`).join('')}</div>` : `<label>Notiz<textarea id="f_b" class="big" maxlength="4000">${esc(o.note)}</textarea></label><label>Gehört zu<select id="f_up">${opt(imoves(x, T), esc(o.up && T.by.has(o.up) ? o.up : ''))}</select></label>`}
<div class="end"><button class="del l" value="del" formnovalidate>Löschen</button><button class="quiet" value="x" formnovalidate>Abbrechen</button><button class="glow" value="ok">Speichern</button></div>`, a => {
    if (a === 'x') return dlg.close();
    if (a === 'del') { dlg.close(); return change([[id, null], ...x.kids.map(k => [k.id, { ...D.get(k.id), up: o.topic ? '' : o.up || '' }])], `Gelöscht: ${o.title}${x.kids.length ? o.topic ? '\nDie Ideen darin sind jetzt unsortiert' : '\nDie Ideen darunter bleiben' : ''}`, true); }
    if (!v('f_t')) return say('Hier fehlt noch der Text.'); if (o.topic && topics().some(t => t.id !== id && t.title.toLowerCase() === v('f_t').toLowerCase())) return say('Das Thema gibt es schon.');
    dlg.close(); change([[id, { ...o, title: v('f_t'), ...(o.topic ? { col: +pick('col') } : { note: $('f_b').value.trim(), up: v('f_up') }) }]], 'Gespeichert', true);
  }); F.onchange = null;
}
/* Aus einer Idee wird ein To-do oder Jahresziel. Die Idee bleibt und zeigt, was daraus wurde. */
function ideaTo(id, goal) {
  const x = D.get(id), kids = Ideen.tree(ideas()).by.get(id).kids, at = Date.now(); if (!goal) { const k = 't_' + uid(); return change([[k, { t: 'task', title: x.title.slice(0, 160), area: 'privat', due: '', min: 0, at }], [id, { ...x, made: k }]], `Neues To-do: ${x.title}`, true); }
  const y = zyear(), r = Ziele.read(x.title, all('habit'), y, zctx()), g = r.length === 1 ? r[0] : { t: 'goal', year: y, title: x.title.slice(0, 120), area: 'privat', by: 'schritt', unit: '', from: 0, to: 0, due: '' }, k = 'z_' + uid(); if (g.by === 'schritt' && kids.length) g.steps = [...new Set(kids.map(q => q.title.slice(0, 120)))].map(n => ({ n, done: '' }));
  return change([[k, { ...g, at }], [id, { ...x, made: k }]], `Neues Ziel ${y}: ${g.title}${g.steps ? `, mit ${g.steps.length} ${g.steps.length === 1 ? 'Schritt' : 'Schritten'}` : ''}`, true);
}

/* ---------- Wochenrückblick ---------- */
let rw = null; const LAST = 'planer_rueck', rmon = () => rw ?? mon(today() - 1 + (C.dow(today()) ? 1 : 0)); // montags steht noch die letzte Woche da
/* Verpasste Blöcke, die einen neuen Slot bekommen, merkt sich die Woche (t: week), sonst sähe der Rückblick besser aus, als die Woche war */
function slipped(list) {
  const now = C.nowAbs(), m = new Map(list), live = b => b && C.isT(b.start) && endOf(b) > now, W = new Map();
  for (const [id, d] of list) {
    const o = D.get(id); if (o?.t !== 'event' || !o.task || o.done || endOf(o) > now || !(m.has(o.task) ? m.get(o.task) : D.get(o.task))) continue;
    if (d ? d.done || !live(d) : !list.some(([k, x]) => x?.task === o.task && !D.has(k) && live(x))) continue;
    const w = C.str(mon(C.num(o.date))), k = 'w_' + w, e = W.get(k) || { ...(D.get(k) || { t: 'week', date: w }) }; e.moved = [...(e.moved || []), { id, task: o.task, title: o.title, area: o.area, date: o.date, start: o.start, end: o.end }]; W.set(k, e);
  }
  return [...W];
}
function week(m0, ev = events()) {
  const now = C.nowAbs(), inn = d => d && C.num(d) >= m0 && C.num(d) < m0 + 7, B = [...ev.filter(e => e.task && !e.rep && inn(e.date) && C.isT(e.start)).map(e => ({ ...e, st: e.done ? 'done' : endOf(e) <= now ? 'miss' : 'next' })), ...(D.get('w_' + C.str(m0))?.moved || []).map(e => ({ ...e, st: 'moved' }))].sort((a, b) => abs(a.date, a.start) - abs(b.date, b.start));
  const L = B.filter(b => ar(b.area) === 'uni'), sum = l => l.reduce((q, b) => q + len(b), 0), H = all('habit').sort((a, b) => (a.at || 0) - (b.at || 0)).map(h => ({ h, n: [0, 1, 2, 3, 4, 5, 6].filter(i => D.get('d_' + C.str(m0 + i))?.done?.[h.id]).length })).filter(x => !x.h.paused || x.n);
  const G1 = (Gym.data?.list || []).filter(w => inn(w.date)), pause = all('habit').some(h => h.paused && /train|gym/i.test(h.name));
  return { B, L, done: sum(L.filter(b => b.st === 'done')), plan: sum(L), H, hn: H.reduce((q, x) => q + Math.min(x.n, x.h.freq || 7), 0), hf: H.reduce((q, x) => q + (x.h.freq || 7), 0), G: G1, gn: new Set(G1.map(w => w.date)).size, goal: pause ? 0 : Gym.data?.goal || 0, pause, T: tasks().filter(t => !t.exam && inn(t.done)) };
}
const missed = () => trouble().filter(t => t.why === 'missed');
function rRueck() {
  const t = today(), m0 = rmon(), w = week(m0), p = week(m0 - 7), cur = m0 === mon(t), n = w.L.filter(b => b.st === 'done').length, nx = w.L.filter(b => b.st === 'next').length, x = zctx(), e = m0 + 6, sm = fmt(m0, { month: 'long' }) === fmt(e, { month: 'long' });
  if (LS(LAST) < C.str(m0)) LS(LAST, C.str(m0));
  html($('rt'), `${fmt(m0, { day: 'numeric' }).replace('.', '')}.${sm ? '' : ' ' + fmt(m0, { month: 'long' })}${sm ? '–' : ' – '}${fmt(e, { day: 'numeric', month: 'long' })}<small>${cur ? 'Diese Woche' : m0 === mon(t) - 7 ? 'Letzte Woche' : 'KW ' + C.week(m0)}</small>`); $('rnext').disabled = cur;
  const vs = (a, b, f = String) => a === b || !b ? '' : `, Vorwoche ${f(b)}`, num = (c, a, b, l, s) => `<div class="${c}"><b>${a}${b ? `<span>/${b}</span>` : ''}</b>${l}<small>${s}</small></div>`;
  html($('rnums'), num('uni', std(w.done), w.plan ? std(w.plan) : '', 'Std gelernt', (w.L.length ? `${n} von ${w.L.length} Blöcken${nx ? `, ${nx} ${nx === 1 ? 'kommt' : 'kommen'} noch` : ''}` : 'Nichts geplant') + vs(w.done, p.done, std))
    + num('gym', Gym.on ? w.gn : '–', Gym.on && w.goal || '', w.gn === 1 ? 'Training' : 'Trainings', (!Gym.on ? 'Gym-Tracker nicht verbunden' : w.pause && !w.gn ? 'Pausiert' : !w.goal ? 'Ohne Wochenziel' : w.gn >= w.goal ? 'Wochenziel geschafft' : `${w.goal - w.gn} unter dem Wochenziel`) + vs(w.gn, p.gn))
    + num('', w.hn, w.hf || '', 'Habits', (w.H.length ? `${w.H.filter(q => q.n >= (q.h.freq || 7)).length} von ${w.H.length} im Ziel` : 'Keine Habits') + vs(w.hn, p.hn)) + num('privat', w.T.length, '', w.T.length === 1 ? 'To-do erledigt' : 'To-dos erledigt', (w.T.length ? 'Abgehakt in dieser Woche' : 'Keins abgehakt') + vs(w.T.length, p.T.length)));
  const mi = missed().length, ST = { miss: 'offen', next: 'kommt noch', moved: 'verpasst, neu eingeplant' };
  html($('rblk'), (w.B.map(b => `<div class="it ${b.st === 'done' ? 'gd' : ''}">${b.st === 'moved' ? '<span class="ck"><i class="mv"></i></span>' : ck(b.done, 'blk', b.id, b.title + ' erledigt')}<button class="t" ${b.st === 'moved' ? `data-a="edit" data-id="${esc(b.task)}"` : `data-a="ev" data-id="${esc(b.id)}" data-day="${C.num(b.date)}"`} data-k="r${esc(b.id)}${b.st}">${esc(b.title)}<small class="${b.st === 'miss' ? 'w' : ''}">${short(C.num(b.date))} ${z(b.start)}–${z(b.end)}${ST[b.st] ? ', ' + ST[b.st] : ''}</small></button></div>`).join('') || '<p class="m">In dieser Woche waren keine Blöcke geplant.</p>')
    + (mi ? `<button class="glow rgo" data-a="catch" data-k="catch">${mi === 1 ? 'Verpassten Block neu einplanen' : `${mi} verpasste Blöcke neu verteilen`}</button><p class="m">Was du doch geschafft hast, hak vorher ab. Kommende Blöcke bleiben, wo sie sind.</p>` : ''));
  html($('rhab'), w.H.map(q => habitRow(q.h, m0, q.n >= (q.h.freq || 7) ? 'Wochenziel geschafft' : cur && t <= e ? `noch ${(q.h.freq || 7) - q.n}×` : `${(q.h.freq || 7) - q.n}× gefehlt`)).join('') || '<p class="m">Keine aktiven Habits.</p>');
  html($('rgym'), !Gym.on ? '<p class="m">Verbinde den Gym-Tracker unter „Heute“, dann stehen deine Trainings hier.</p>' : w.G.slice().reverse().map(gymRow).join('') || `<p class="m">${w.pause ? 'Training ist gerade pausiert.' : 'Kein Training in dieser Woche.'}</p>`);
  html($('rtodo'), w.T.map(q => `<div class="it gd"><button class="t" data-a="edit" data-id="${esc(q.id)}">${esc(q.title)}<small>${short(C.num(q.done))}</small></button></div>`).join('') || '<p class="m">Hier landet, was du in dieser Woche abhakst.</p>');
  const gy = new Date(Math.min(e, t) * 864e5).getUTCFullYear(), last = Math.min(e, t);
  html($('rziel'), goals(gy).map(g => { const a = Ziele.value(g, m0 - 1, x), b = Ziele.value(g, last, x), s = Ziele.state(g, { ...x, today: last }), d = a == null || b == null ? 0 : b - a, n = Math.abs(Math.round(d * 100) / 100), u = g.by === 'schritt' ? n === 1 ? ' Etappe' : ' Etappen' : U(n, g); return `<div class="it"><button class="t" data-a="go2" data-to="ziele">${esc(g.title)}<small>${g.done && C.num(g.done) >= m0 && C.num(g.done) <= e ? 'In dieser Woche geschafft' : d ? `${d > 0 ? '+' : '−'}${ZN(n)}${esc(u)}` : 'Keine Bewegung'}</small></button><b>${Math.floor(s.share * 100)}%</b></div>`; }).join('')
    || `<p class="m">${goals(zyear()).length ? `Deine Ziele laufen ab ${zyear()}. Dann steht hier, was sich pro Woche bewegt hat.` : 'Noch keine Ziele. Du legst sie im Tab „Ziele“ an.'}</p>`);
  $('rnw').hidden = m0 + 14 <= t; const a = m0 + 7, N = C.expand(events(), a, a + 6).filter(q => q.day >= a && q.day < a + 7), LB = N.filter(q => q.ev.task && !q.ev.done && !q.all), X = N.filter(q => kind(q.ev)), due = tasks().filter(q => !q.exam && !q.done && q.due && C.num(q.due) >= a && C.num(q.due) < a + 7), hrs = f => N.filter(q => !q.all && f(q)).reduce((s, q) => s + q.e - q.s, 0);
  const line = (l, s, d) => `<div class="it"><button class="t" data-a="go" data-day="${d ?? a}">${l}<small>${s}</small></button></div>`;
  html($('rnx'), X.map(q => line(esc(q.ev.title), whenAt(q.ev), q.day)).join('') + due.map(q => line(esc(q.title), 'fällig ' + short(C.num(q.due)), C.num(q.due))).join('') + (LB.length ? line(`${LB.length} ${LB.length === 1 ? 'Block' : 'Blöcke'} zum Lernen und für Aufgaben`, `${dur(LB.reduce((s, q) => s + q.e - q.s, 0))}, los geht es ${short(LB[0].day)} ${h(LB[0].s)}`, LB[0].day) : '') + line(N.length ? `${dur(hrs(() => 1))} insgesamt verplant` : 'Noch nichts eingetragen', N.length ? `davon ${dur(hrs(q => ar(q.ev.area) === 'arbeit'))} Arbeit` : 'Woche öffnen'));
}
/* Sonntags und montags ein Hinweis, bis der Rückblick auf diesem Gerät einmal offen war */
function weekNote() {
  const t = today(), d = C.dow(t); if (tab === 'rueck' || d && d !== 6) return ''; const m0 = mon(t - (d ? 0 : 1)); if (LS(LAST) >= C.str(m0)) return ''; const w = week(m0), n = w.L.filter(b => b.st === 'done').length;
  const l = [w.L.length && `${n} von ${w.L.length} Lernblöcken`, w.gn && `${w.gn} ${w.gn === 1 ? 'Training' : 'Trainings'}`, w.hn && `${w.hn} von ${w.hf} Habits`, w.T.length && `${w.T.length} ${w.T.length === 1 ? 'To-do' : 'To-dos'}`].filter(Boolean); if (!l.length) return '';
  return `<div class="al ok"><p>Dein Wochenrückblick ist da<small>${l.join(', ')}</small></p><button class="glow" data-a="go2" data-to="rueck">Ansehen</button></div>`;
}

/* Verschieben und Verlängern: Maus sofort, Finger nach langem Druck */
let drag = null, noClick = 0;
$('cal').addEventListener('pointerdown', e => {
  const el = e.target.closest('.ev'); if (!el || e.button || !ready) return;
  const id = el.dataset.id, day = +el.dataset.day, x = C.expand([{ ...D.get(id), id }], day, day).find(i => i.day === day); if (!x) return;
  const r = el.getBoundingClientRect();
  drag = { el, x, id, size: !!e.target.closest('.rs') && e.pointerType === 'mouse', px: e.clientX, py: e.clientY, off: e.clientY - r.top, pid: e.pointerId, s: x.s, e: x.e, touch: e.pointerType !== 'mouse' };
  if (drag.touch) drag.tm = setTimeout(() => { if (drag) { start(); navigator.vibrate?.(12); } }, 380);
});
const start = () => { drag.on = true; drag.el.classList.add('drag'); try { drag.el.setPointerCapture(drag.pid); } catch (e) {} };
function moveTo(cx, cy) {
  const d = drag, cols = [...$('cal').querySelectorAll('.dc')], c = cols.find(k => { const r = k.getBoundingClientRect(); return cx >= r.left && cx < r.right; }) || d.el.parentNode, top = c.getBoundingClientRect().top, L = d.x.e - d.x.s;
  if (d.size) { const v = Math.round(((cy - d.el.parentNode.getBoundingClientRect().top) / G.k + G.h0 * 60) / 15) * 15 + d.x.day * C.DAY; d.e = Math.max(d.x.s + 15, v); d.el.style.height = (d.e - d.s) * G.k - 2 + 'px'; }
  else {
    const v = Math.max(G.h0 * 60, Math.min(G.h1 * 60 - 15, Math.round(((cy - d.off - top) / G.k + G.h0 * 60) / 15) * 15)); d.s = +c.dataset.day * C.DAY + v; d.e = d.s + L;
    if (d.el.parentNode !== c) c.append(d.el); Object.assign(d.el.style, { top: (v - G.h0 * 60) * G.k + 1 + 'px', left: '2px', width: 'calc(100% - 4px)' });
  }
  const sm = d.el.querySelector('small'); sm.textContent = `${h(d.s)}–${h(d.e)}`;
}
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pid) return;
  const far = Math.hypot(e.clientX - drag.px, e.clientY - drag.py);
  if (!drag.on) { if (drag.touch) { if (far > 9) { clearTimeout(drag.tm); drag = null; } return; } if (far < 5) return; start(); }
  drag.cx = e.clientX; drag.cy = e.clientY; moveTo(e.clientX, e.clientY);
  if (!drag.raf) { const edge = () => { if (!drag?.on) return; const z = drag.touch ? 100 : 36, v = drag.cy < z ? -9 : drag.cy > innerHeight - z ? 9 : 0; if (v) { scrollBy(0, v); moveTo(drag.cx, drag.cy); } drag.raf = requestAnimationFrame(edge); }; drag.raf = requestAnimationFrame(edge); }
});
document.addEventListener('touchmove', e => { if (drag?.on) e.preventDefault(); }, { passive: false });
$('cal').addEventListener('contextmenu', e => { if (e.target.closest('.ev') && e.pointerType !== 'mouse') e.preventDefault(); });
function drop(ok) {
  const d = drag; if (!d) return; clearTimeout(d.tm); cancelAnimationFrame(d.raf); drag = null; if (!d.on) return;
  noClick = Date.now(); $('cal')._s = null;
  if (ok && (d.s !== d.x.s || d.e !== d.x.e)) change(moved(d.x, d.s, d.e), d.x.ev.rep ? 'Nur dieser Termin wurde verschoben' : 'Verschoben'); else render();
}
addEventListener('pointerup', e => drag && e.pointerId === drag.pid && drop(true)); addEventListener('pointercancel', () => drop(false));
addEventListener('keydown', e => { if (e.key === 'Escape' && drag?.on) drop(false); });
const single = ev => { const n = { ...ev }; for (const k of ['rep', 'until', 'ex', 'id']) delete n[k]; return n; };
function moved(x, s, e) {
  const ev = { ...D.get(x.id) }, t = { date: C.str(C.dayOf(s)), start: C.hm(s), end: C.hm(e) };
  if (!ev.rep) return [[x.id, { ...ev, ...t }]];
  return [[x.id, { ...ev, ex: [...(ev.ex || []), C.str(x.day)] }], ['e_' + uid(), { ...single(ev), ...t, from: x.id }]];
}

/* ---------- Dialoge ---------- */
const dlg = $('dlg'), F = $('dform'); let onOk = null;
function open(h, ok) { onOk = ok; F.innerHTML = h + '<p id="msg" role="status"></p>'; F.append(F.querySelector('.end')); for (const b of F.querySelectorAll('.end button')) if (b.value !== 'ok') { b.type = 'button'; b.onclick = () => ok(b.value); } if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
const say = m => { const p = $('msg'); if (p) p.textContent = m; };
F.addEventListener('submit', e => { e.preventDefault(); onOk?.('ok'); }); // Enter heißt immer Speichern
dlg.addEventListener('close', () => { document.body.append($('toast')); });
dlg.addEventListener('click', e => { if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) dlg.close(); } });
const v = i => $(i)?.value.trim() || '', on = i => !!$(i)?.checked;
const opt = (o, c) => o.map(([k, l]) => `<option value="${k}" ${String(k) === String(c ?? '') ? 'selected' : ''}>${l}</option>`).join('');
const seg = (name, o, c, col) => `<div class="seg" role="radiogroup">${o.map(([k, l]) => `<label class="${col ? k : ''}"><input type="radio" name="${name}" value="${k}" ${k === c ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
const areaSeg = a => seg('area', Object.entries(AREA), ar(a), 1), pick = n => F.querySelector(`[name=${n}]:checked`)?.value;
const REP = [['', 'Einmalig'], ['day', 'Täglich'], ['week', 'Jede Woche'], ['week2', 'Alle 2 Wochen']], TRAV = [[0, 'Kein Weg'], [15, '15 Min'], [30, '30 Min'], [45, '45 Min'], [60, '1 Std'], [90, '1,5 Std']];
const DURS = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480, 600, 720], durOpt = (m, none) => { const l = DURS.includes(m) || !m ? DURS : [...DURS, m].sort((a, b) => a - b); return (none ? `<option value="0">Ohne Slot</option>` : '') + opt(l.map(k => [k, dur(k)]), m); };

function editEvent(id, day, pre) {
  const o = id ? D.get(id) : { t: 'event', title: '', area: 'privat', date: C.str(sel), start: '10:00', end: '11:00', ...pre }; if (!o) return;
  if (o.task) return editBlock(id);
  const ser = !!(id && o.rep), at = ser ? C.str(day) : o.date, allD = !C.isT(o.start);
  open(`<h2>${id ? 'Termin' : 'Neuer Termin'}</h2>${ser ? seg('scope', [['one', 'Nur dieser Tag'], ['all', 'Ganze Serie']], 'one') : ''}
<label>Titel<input id="f_t" required maxlength="160" autocomplete="off" value="${esc(o.title)}"></label>${areaSeg(o.area)}
<label class="sw"><input type="checkbox" id="f_all" ${allD ? 'checked' : ''}>Ganztägig</label><label class="sw" id="f_bl"><input type="checkbox" id="f_block" ${o.block ? 'checked' : ''}>Keine Slots an diesem Tag</label>
<label><span id="f_dl">Datum</span><input type="date" id="f_d" required value="${esc(at)}"></label><div class="two" id="f_tm"><label>Von<input type="time" id="f_s" value="${esc(o.start || '10:00')}"></label><label>Bis<input type="time" id="f_e" value="${esc(o.end || '11:00')}"></label></div>
<div class="two"><label id="f_rl">Wiederholen<select id="f_r">${opt(REP, o.rep)}</select></label><label id="f_ul">Endet am (freiwillig)<input type="date" id="f_u" value="${esc(o.until)}"></label></div>
<label id="f_wl">Weg davor und danach<select id="f_w">${opt(TRAV, o.travel || 0)}</select></label>
<div class="end">${id ? '<button class="del l" value="del" formnovalidate>Löschen</button>' : ''}<button class="quiet" value="x" formnovalidate>Abbrechen</button><button class="glow" value="ok">Speichern</button></div>`, a => {
    if (a === 'x') return dlg.close();
    const one = ser && pick('scope') === 'one';
    if (a === 'del') { dlg.close(); return change(one ? [[id, { ...o, ex: [...(o.ex || []), at] }]] : [[id, null]], one ? 'Dieser Termin fällt aus' : 'Gelöscht'); }
    const n = { ...o, title: v('f_t'), area: pick('area'), date: v('f_d'), travel: +v('f_w'), rep: v('f_r'), until: v('f_r') ? v('f_u') : '' };
    if (!n.title) return say('Der Termin braucht einen Titel.'); if (!C.isD(n.date)) return say('Der Termin braucht ein Datum.');
    if (on('f_all')) { n.start = n.end = ''; n.block = on('f_block'); n.travel = 0; } else { n.start = v('f_s').slice(0, 5); n.end = v('f_e').slice(0, 5); n.block = false; if (!C.isT(n.start) || !C.isT(n.end)) return say('Bitte Anfang und Ende eintragen.'); if (n.start === n.end) return say('Anfang und Ende sind gleich.'); }
    if (n.until && n.until < n.date) return say('Das Ende der Serie liegt vor dem ersten Termin.');
    dlg.close(); sel = C.num(n.date);
    change(one ? [[id, { ...o, ex: [...(o.ex || []), at] }], ['e_' + uid(), { ...single(n), from: id }]] : [[id || 'e_' + uid(), { ...n, at: n.at || Date.now() }]], id ? 'Gespeichert' : 'Eingetragen');
  });
  const sync = c => { const al = on('f_all'), one = ser && pick('scope') === 'one'; $('f_tm').hidden = al; $('f_bl').hidden = !al; $('f_wl').hidden = al; $('f_rl').hidden = $('f_ul').parentNode.hidden = one; $('f_ul').hidden = !v('f_r'); $('f_dl').textContent = ser && !one ? 'Erster Termin' : 'Datum'; if (c === 'scope') $('f_d').value = one ? at : o.date; };
  let L = C.isT(o.start) && C.isT(o.end) ? len(o) : 60; F.onchange = e => { if (e.target.id === 'f_s' && C.isT(v('f_s'))) $('f_e').value = C.hm(C.min(v('f_s')) + L); if (e.target.id === 'f_e' && C.isT(v('f_e'))) L = len({ start: v('f_s'), end: v('f_e') }); sync(e.target.name); }; sync(); if (!id) $('f_t').focus();
}
function editBlock(id) {
  const o = D.get(id);
  open(`<h2>${esc(o.title)}</h2><p class="m">Block für eine Aufgabe</p><label>Datum<input type="date" id="f_d" required value="${esc(o.date)}"></label><div class="two"><label>Von<input type="time" id="f_s" required value="${esc(o.start)}"></label><label>Bis<input type="time" id="f_e" required value="${esc(o.end)}"></label></div>
<div class="end" style="justify-content:flex-start"><button value="done" class="${o.done ? '' : 'glow'}" formnovalidate>${o.done ? 'Wieder offen' : 'Erledigt'}</button><button value="new" formnovalidate>Anderer Slot</button><button value="task" formnovalidate>Aufgabe öffnen</button><button class="del" value="del" formnovalidate>Löschen</button><button value="ok" class="l" style="margin-inline-start:auto;margin-inline-end:0">Speichern</button></div>`, a => {
    if (a === 'task') return D.has(o.task) ? editTask(o.task) : say('Die Aufgabe gibt es nicht mehr.');
    dlg.close();
    if (a === 'done') return doneBlock(id); if (a === 'del') return change([[id, null]], 'Block gelöscht');
    if (a === 'new') {
      const day = C.num(o.date), x = C.expand([{ ...o, id }], day, day)[0], no = [...(o.no || []), [x.s, x.e]], p = { id: o.task, need: x.e - x.s, drop: [id], reject: no.map(([s, e]) => ({ s, e })), no };
      let r = assign([p]); if (!r.lines.length || r.short) { r = assign([{ ...p, reject: [{ s: x.s, e: x.e }], no: [[x.s, x.e]] }]); } // wieder vorne anfangen
      return r.short ? toast('Kein anderer freier Slot vor der Frist.') : change(r.list, r.lines.join('\n'), true);
    }
    const n = { ...o, date: v('f_d'), start: v('f_s').slice(0, 5), end: v('f_e').slice(0, 5) }; if (C.isD(n.date) && C.isT(n.start) && C.isT(n.end) && n.start !== n.end) change([[id, n]], 'Gespeichert');
  }); F.onchange = null;
}
/* Neue Slots nur, wenn Dauer oder Frist das verlangen. o = vorher, n = nachher, bl = Blöcke der Aufgabe */
function refit(o, n, bl) {
  const less = o && n.min < (o.min || 0), late = o && n.due && n.due !== o.due ? bl.filter(b => !b.done && b.date >= n.due) : [], drop = (less ? bl.filter(b => !b.done) : late).map(b => b.id);
  const need = Math.max(0, n.min - bl.filter(b => !drop.includes(b.id)).reduce((q, b) => q + len(b), 0));
  return { drop, need, go: need > 0 && !n.done && (!o || n.min !== (o.min || 0) || drop.length > 0) };
}
const renamed = (n, bl, drop) => bl.filter(b => !drop.includes(b.id) && (b.title !== n.title || b.area !== n.area)).map(b => [b.id, { ...b, title: n.title, area: n.area }]);
function editTask(id, pre) {
  if (id && D.get(id)?.exam) return editFach(id);
  const o = id ? D.get(id) : { t: 'task', title: '', area: 'privat', due: '', min: 60, ...pre }, bl = id ? blocksOf(id) : [];
  open(`<h2>${id ? 'Aufgabe' : 'Neue Aufgabe'}</h2><label>Titel<input id="f_t" required maxlength="160" autocomplete="off" value="${esc(o.title)}"></label>${areaSeg(o.area)}
<div class="two"><label>Fertig bis<input type="date" id="f_d" value="${esc(o.due)}"></label><label>Dauer insgesamt<select id="f_m">${durOpt(o.min || 0, 1)}</select></label></div>
${bl.length ? `<p class="up">Im Kalender</p>${bl.map(b => `<div class="it ${b.done ? 'off' : ''}"><button type="button" class="t" data-a="ev" data-id="${esc(b.id)}" data-day="${C.num(b.date)}">${short(C.num(b.date))}<small>${esc(z(b.start))}–${esc(z(b.end))}</small></button></div>`).join('')}` : ''}
<div class="end">${id ? '<button class="del l" value="del" formnovalidate>Löschen</button>' : ''}<button class="quiet" value="x">Abbrechen</button><button class="glow" value="ok">Speichern</button></div>`, a => {
    if (a === 'x') return dlg.close();
    if (a === 'del') { dlg.close(); return change([[id, null], ...bl.map(b => [b.id, null])], 'Aufgabe gelöscht'); }
    const n = { ...o, title: v('f_t'), area: pick('area'), due: v('f_d'), min: +v('f_m'), at: o.at || Date.now() }, k = id || 't_' + uid();
    if (!n.title) return say('Die Aufgabe braucht einen Titel.');
    const { drop, need, go } = refit(id ? o : null, n, bl), l = [[k, n], ...renamed(n, bl, drop)];
    const r = go ? assign([{ id: k, t: n, need, drop }]) : { list: drop.map(d => [d, null]), lines: [] };
    if (change([...l, ...r.list.filter(x => x[0] !== k)], r.lines.join('\n') || 'Gespeichert', true)) dlg.close();
  }); F.onchange = null;
}
function editHabit(id) {
  const o = id ? D.get(id) : { t: 'habit', name: '', freq: 3 };
  open(`<h2>${id ? 'Habit' : 'Neuer Habit'}</h2><label>Name<input id="f_t" required maxlength="60" autocomplete="off" value="${esc(o.name)}"></label><label>Wie oft pro Woche<select id="f_m">${opt([1, 2, 3, 4, 5, 6, 7].map(n => [n, n === 7 ? 'Täglich' : n + '×']), o.freq)}</select></label><label class="sw" style="margin-top:12px"><input type="checkbox" id="f_p" ${o.paused ? 'checked' : ''}>Pausiert</label>
<div class="end">${id ? '<button class="del l" value="del" formnovalidate>Löschen</button>' : ''}<button class="quiet" value="x" formnovalidate>Abbrechen</button><button class="glow" value="ok">Speichern</button></div>`, a => {
    if (a === 'x') return dlg.close(); if (a === 'del') { dlg.close(); return change([[id, null]], 'Habit gelöscht'); }
    if (!v('f_t')) return say('Der Habit braucht einen Namen.'); dlg.close(); change([[id || 'h_' + uid(), { ...o, name: v('f_t'), freq: +v('f_m'), paused: on('f_p'), at: o.at || Date.now() }]], 'Gespeichert');
  }); F.onchange = null;
}
function settings() {
  const s = S(), hrs = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => [a + i, a + i + ' Uhr']);
  open(`<h2>Regeln für Slots</h2><div class="two"><label>Frühestens<select id="f_a">${opt(hrs(5, 14), s.from)}</select></label><label>Spätestens<select id="f_b">${opt(hrs(15, 24), s.to)}</select></label>
<label>Schlaf bleibt frei<select id="f_sl">${opt([6, 7, 8, 9, 10].map(n => [n, n + ' Stunden']), s.sleep)}</select></label><label>Abstand zu Terminen<select id="f_bu">${opt([0, 15, 30, 45].map(n => [n, n + ' Min']), s.buf)}</select></label>
<label>Aufgaben am Stück<select id="f_mx">${opt([60, 90, 120, 180].map(n => [n, dur(n)]), s.max)}</select></label><label>Lernen am liebsten<select id="f_lz">${opt([['', 'egal wann'], ['vor', 'vormittags'], ['nach', 'nachmittags'], ['abend', 'abends']], s.lzeit)}</select></label><label>Lernen am Stück<select id="f_lm">${opt([60, 90, 120, 180, 240, 300].map(n => [n, 'bis ' + dur(n)]), s.lmax)}</select></label>
<label>Gläser Wasser am Tag<select id="f_wa">${opt([4, 5, 6, 7, 8, 9, 10, 12].map(n => [n, n]), s.water)}</select></label></div>
<label class="sw" style="margin-top:14px"><input type="checkbox" id="f_f" ${s.free ? 'checked' : ''}>Feiertage, Heiligabend und Silvester freihalten</label>
<p class="up">Konto</p><p class="m">${esc(Store.state.mail)}</p>
<div class="end"><button class="del l" value="out">Abmelden</button><button class="quiet" value="x">Abbrechen</button><button class="glow" value="ok">Speichern</button></div>`, a => { if (a === 'out') return Store.logout().then(ok => ok ? (Gym.out(), dlg.close()) : say('Es ist noch nicht alles hochgeladen. Versuch es mit Netz noch mal.')); dlg.close(); if (a !== 'ok') return;
    const n = { t: 'settings', from: +v('f_a'), to: +v('f_b'), sleep: +v('f_sl'), buf: +v('f_bu'), max: +v('f_mx'), lmax: +v('f_lm'), lzeit: v('f_lz'), water: +v('f_wa'), free: on('f_f') };
    n.lmax !== s.lmax || n.lzeit !== s.lzeit ? relearn({ ...C.DEF, ...n }, [['settings', n]]) : change([['settings', n]], 'Gespeichert'); }); F.onchange = null;
}

/* ---------- Slots direkt setzen ---------- */
/* list: [{id, t: Aufgabe, need: Minuten, drop: [alte Blöcke], reject: [{s,e}]}]. Gibt die Änderungen und je Aufgabe eine Zeile zurück. */
function assign(list, evs = events(), word = '', s = S()) {
  const gone = new Set(list.flatMap(p => p.drop || [])), ev = evs.filter(e => !gone.has(e.id)), out = [], lines = []; let miss = 0, first = Infinity;
  for (const p of [...list].sort((a, b) => ((a.t || D.get(a.id)).due || '9').localeCompare((b.t || D.get(b.id)).due || '9'))) {
    const t = p.t || D.get(p.id), over = t.due && C.num(t.due) < today(), sib = t.exam ? plans(t.exam).map(x => x.id) : [], r = C.findSlots({ need: p.need, due: over ? '' : t.due, from: p.from || t.from, spread: t.exam ? p.phase ?? (Math.max(0, sib.indexOf(p.id)) + .5) / Math.max(1, sib.length) : null, avoid: t.exam ? evs.filter(e => e.id !== t.exam && kind(e)).flatMap(e => (kind(e) === 'kl' ? [0, 1, 2] : [0, 1]).map(i => C.num(e.date) - i)) : [], events: ev, S: s, now: C.nowAbs(), reject: p.reject || [] });
    for (const b of r.blocks) { const id = 'b_' + uid(), d = { t: 'event', task: p.id, title: t.title, area: ar(t.area), date: C.str(C.dayOf(b.s)), start: C.hm(b.s), end: C.hm(b.e), at: Date.now() }; if (p.no) d.no = p.no; out.push([id, d]); ev.push({ ...d, id }); first = Math.min(first, C.dayOf(b.s)); }
    if (r.blocks.length) for (const d of p.drop || []) out.push([d, null]);
    const n = r.blocks.length, at = r.blocks.slice(0, 3).map(b => `${C.dayOf(b.s) === today() ? 'heute' : short(C.dayOf(b.s))} ${h(b.s)}`);
    lines.push(`${t.title}${p.word ?? word}: ${n ? at.join(n === 2 ? ' und ' : ', ') + (n > 3 ? ` und ${n - 3} weitere` : '') : 'kein freier Slot vor der Frist'}${n && r.missing ? `, ${dur(r.missing)} passen nicht mehr rein` : ''}${n && p.guess ? ` (${dur(p.need)} geschätzt)` : ''}`); miss += r.missing;
  }
  return { list: out, lines, short: miss > 0, first };
}
function replan(tr = trouble()) {
  const m = new Map(), l = [];
  for (const { x } of tr) { if (!D.has(x.ev.task)) { l.push([x.id, null]); continue; } const p = m.get(x.ev.task) || { id: x.ev.task, need: 0, drop: [] }; p.need += x.e - x.s; p.drop.push(x.id); m.set(x.ev.task, p); }
  const r = assign([...m.values()], events(), ' verschoben'); change([...l, ...r.list], r.lines.slice(0, 4).join('\n') || 'Aufgeräumt', true);
}
/* Abhaken und wieder öffnen: geben die Liste der Änderungen zurück */
function tickBlock(id, done, ev = events(), get = i => D.get(i)) {
  const b = ev.find(e => e.id === id), l = [[id, { ...b, done }]], t = get(b.task); if (!t) return l;
  if (done && !t.done && blocksOf(b.task, ev).every(x => x.id === id || x.done) && !(rest({ ...t, id: b.task }, ev) > 0)) l.push([b.task, { ...t, done: C.str(today()) }]);
  if (!done && t.done) l.push([b.task, { ...t, done: '' }]);
  return l;
}
function tickTask(id, done, ev = events(), get = i => D.get(i)) {
  const l = [[id, { ...get(id), done: done ? C.str(today()) : '' }]];
  if (done) for (const e of blocksOf(id, ev)) if (!e.done) l.push([e.id, C.num(e.date) * C.DAY + C.min(e.start) > C.nowAbs() ? null : { ...e, done: true }]);
  return l;
}
function doneBlock(id) { const done = !D.get(id).done, l = tickBlock(id, done); change(l, l.length > 1 && done ? 'Letzter Block geschafft, Aufgabe erledigt' : done ? 'Block erledigt' : 'Wieder offen', true); }

/* ---------- Clear your head: Enter trägt ein, ändert, löscht und hakt ab. Den Text liest lesen.js ---------- */
let rawT = ''; const DK = 'planer_entwurf', LS = (k, val) => { try { if (val === undefined) return localStorage.getItem(k) || ''; val ? localStorage.setItem(k, val) : localStorage.removeItem(k); } catch (e) {} return ''; };
const setRaw = t => { rawT = t; LS(DK, t); for (const i of ['brain1', 'f_b']) if ($(i) && $(i).value !== t) $(i).value = t; };
shut = new Set(LS(SHUT).split(' ').filter(Boolean)); // zugeklappte Themen und Ideen
setRaw(LS(DK)); $('brain1').oninput = e => setRaw(e.target.value);
const enterKey = f => e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); f(); } };
const send = () => { const left = enter(rawT); if (left === false) return; setRaw(left); if (dlg.open && !left) dlg.close(); };
function brain() {
  open(`<h2>Clear your head</h2><textarea id="f_b" class="big" maxlength="6000" enterkeyhint="done" aria-label="Alles, was dir im Kopf herumgeht" placeholder="${esc($('brain1').placeholder)}">${esc(rawT)}</textarea><div class="end"><button class="quiet" value="x">Schließen</button><button class="glow" value="ok">Los</button></div>`, a => a === 'x' ? dlg.close() : send());
  F.onchange = null; const b = $('f_b'); b.oninput = e => setRaw(e.target.value); b.onkeydown = enterKey(send); b.focus(); b.setSelectionRange(b.value.length, b.value.length);
}
/* Gibt zurück, was nicht erkannt wurde (steht dann wieder im Feld), oder false, wenn gar nichts passiert ist */
function enter(text, src) {
  text = text.trim(); if (!text) { toast('Schreib erst etwas auf.'); return false; }
  if (!ready) { toast('Noch nicht verbunden, bitte kurz warten.'); return false; }
  if (/^(bitte\s+)?(alles\s+|letztes\s+)?(rückgängig|undo)(\s+machen)?[.!]?$/i.test(text)) { const u = back.at(-1); u ? (u(), toast('Rückgängig gemacht')) : toast('Es gibt gerade nichts zum Rückgängigmachen.'); return ''; }
  { const p = Ideen.pick(text, topics()); if (p.got.length) { if (!addIdeas(p.got)) return false; if (!p.rest) return ''; const r = enter(p.rest, src); return r === false ? p.rest : r; } } // „Idee: …“, der Rest geht den normalen Weg
  { const m = text.match(/^(?:jahres)?ziele?(?:\s+20\d\d)?\s*:\s*([\s\S]+)/i); if (m) return addGoals(m[1]) ? '' : false; } // „Ziel: 12 Bücher lesen“
  if (Essen.only(text)) return eat(text); // „Döner 700 kcal“
  /* „Mathe fällt aus“ meint die Vorlesung. Lernblöcke zählen nur mit, wenn es im Text ums Lernen geht. */
  const lern = /lern|vorbereit/i.test(text), X = new Set(tasks().filter(t => t.exam).map(t => t.id)), docs = [...D].filter(([id, d]) => lern || !X.has(id) && !X.has(d.task)).map(([id, d]) => ({ ...d, id }));
  const items = Lesen.read(text, docs, C.nowAbs());
  if (src === 'todo') for (const x of items) if (x.type === 'task' && x.guess && !x.due) x.min = 0; // aus der To-do-Liste nur mit Frist oder Dauer in den Kalender
  return commit(items, src) && items.filter(x => x.op === 'missing' && x.src).map(x => x.src).join('\n');
}
const occ = Lesen.occ;
/* Bestehende Einträge löschen, ändern, abhaken. w = Arbeitskopie. Gibt eine Zeile zurück, bei „!“ am Anfang hat sich nichts geändert. */
const when = (d, day = C.num(d.date)) => `${short(day)}${C.isT(d.start) ? ` ${z(d.start)}–${z(d.end)}` : ''}`;
const EDIT = {
  delete(x, o, w) {
    if (o.rep && x.date) { if (!occ(o, x.date)) return `!${o.title}: am ${short(C.num(x.date))} steht nichts drin`; w.set(x.id, { ...o, ex: [...(o.ex || []), x.date] }); return `Fällt aus: ${o.title}, ${when(o, C.num(x.date))}`; }
    const n = o.t === 'task' ? blocksOf(x.id, w.evs()) : []; for (const b of n) w.set(b.id, null); w.set(x.id, null);
    return `Gelöscht: ${o.title || o.name}${o.task ? ', Slot' : ''}${o.t === 'event' ? ', ' + (o.rep ? 'ganze Serie' : when(o)) : ''}${n.length ? ` mit ${n.length === 1 ? 'einem Slot' : n.length + ' Slots'}` : ''}`;
  },
  done(x, o, w) { return EDIT.tick(x, o, w, true); }, reopen(x, o, w) { return EDIT.tick(x, o, w, false); },
  tick(x, o, w, on) {
    const t = o.title || o.name, line = `${on ? 'Erledigt' : 'Wieder offen'}: ${t}`;
    if (o.t === 'habit') { const d = x.date && x.date <= C.str(today()) ? x.date : C.str(today()), k = w.get('d_' + d) || { t: 'day', date: d }, done = { ...k.done }; on ? done[x.id] = true : delete done[x.id]; w.set('d_' + d, { ...k, done }); return `${line}, ${d === C.str(today()) ? 'heute' : short(C.num(d))}`; }
    if (o.t === 'event' && !o.task) return `!${t} ist ein Termin und lässt sich nicht abhaken`;
    for (const [id, d] of o.task ? tickBlock(x.id, on, w.evs(), w.get) : tickTask(x.id, on, w.evs(), w.get)) w.set(id, d); return line;
  },
  change(x, o, w) {
    const s = x.set || {}, no = `!${o.title || o.name}: nichts geändert`;
    if (o.t === 'habit') { const n = { ...o, name: s.title || o.name, freq: s.freq || o.freq, paused: s.paused ?? !!o.paused }; if (n.name === o.name && n.freq === o.freq && n.paused === !!o.paused) return no; w.set(x.id, n); return `Geändert: ${n.name}, ${n.paused ? 'pausiert' : n.freq === 7 ? 'täglich' : n.freq + '× pro Woche'}`; }
    if (o.t === 'task') {
      const n = { ...o, title: s.title || o.title, area: s.area || o.area, due: s.due ?? o.due ?? '', min: s.min ?? o.min ?? 0 }; if (['title', 'area', 'due', 'min'].every(k => n[k] === (o[k] ?? (k === 'min' ? 0 : '')))) return no;
      const bl = blocksOf(x.id, w.evs()), { drop, need, go } = refit(o, n, bl); w.set(x.id, n); for (const [id, d] of renamed(n, bl, drop)) w.set(id, d);
      if (go) w.todo.push({ id: x.id, t: n, need, drop, word: drop.length ? ' neu geplant' : ' zusätzlich' }); else for (const d of drop) w.set(d, null);
      return `Geändert: ${n.title}${n.due !== (o.due || '') ? n.due ? ', bis ' + short(C.num(n.due)) : ', ohne Frist' : ''}${n.min !== (o.min || 0) ? ', ' + (n.min ? dur(n.min) : 'ohne Slot') : ''}`;
    }
    const one = !!(o.rep && x.date); if (one && !occ(o, x.date)) return `!${o.title}: am ${short(C.num(x.date))} steht nichts drin`;
    const n = one ? { ...single(o), date: x.date, from: x.id } : { ...o };
    if (s.date) n.date = s.date; if (s.travel != null) n.travel = s.travel;
    if (!o.task) { if (s.title) n.title = s.title; if (s.area) n.area = s.area; }
    if (s.start || s.end && C.isT(o.start)) { n.start = s.start || o.start; n.end = s.end || C.hm(C.min(n.start) + (C.isT(o.start) && C.isT(o.end) ? len(o) : 60)); n.block = false; if (n.start === n.end) return no; }
    if (!one && !o.task) { if (s.rep != null) n.rep = s.rep; if (s.until != null) n.until = s.until; if (!n.rep) n.until = ''; if (n.until && n.until < n.date) return no; if (n.ex && C.dow(C.num(n.date)) !== C.dow(C.num(o.date))) delete n.ex; }
    const b = one ? { ...o, date: x.date, rep: '', until: '' } : o; if (['title', 'area', 'date', 'start', 'end', 'rep', 'until', 'travel'].every(k => (n[k] || '') === (b[k] || ''))) return no;
    const id = one ? 'e_' + uid() : x.id; if (one) w.set(x.id, { ...o, ex: [...(o.ex || []), x.date] }); w.set(id, n); if (o.task) w.fix.add(id); if (!n.rep) w.first = Math.min(w.first, C.num(n.date));
    const moved = ['title', 'date', 'start', 'end', 'rep'].some(k => (n[k] || '') !== (b[k] || ''));
    return `Geändert: ${b.title !== n.title ? b.title + ' heißt jetzt ' : ''}${n.title}${moved ? `, ${RP[n.rep] ? RP[n.rep] + ' ab ' : ''}${when(n)}` : ''}${n.until !== (b.until || '') && n.until ? `, bis ${short(C.num(n.until))}` : ''}${(n.travel || 0) !== (b.travel || 0) ? `, ${n.travel ? n.travel + ' Min Weg' : 'ohne Weg'}` : ''}${w.also(n, id)}`;
  },
};
/* Alles aus einem Text als eine Änderung mit Rückgängig: erst Bestehendes ändern, dann Neues eintragen, dann Slots setzen */
function commit(items, src = '') {
  const W = new Map(D), ch = new Map(), lines = [], bad = [], todo = [], was = clashes(); let n = 0;
  const w = {
    first: Infinity, todo, fix: new Set(), get: id => W.get(id), set: (id, d) => { d ? W.set(id, d) : W.delete(id); ch.set(id, d); },
    evs: () => { const r = []; for (const [id, d] of W) if (d.t === 'event') r.push({ ...d, id }); return r; },
    also: (d, id) => { const day = C.num(d.date), me = C.expand([{ ...d, id }], day, day)[0], hit = me && !me.all && C.expand(w.evs().filter(e => !e.task && e.id !== id), day - 1, day + 1).find(y => !y.all && y.s < me.e && y.e > me.s); return hit ? `, gleichzeitig mit ${hit.ev.title}` : ''; },
  };
  for (const x of items) if (x.op) {
    if (x.op === 'missing') { bad.push(x.title); continue; }
    const o = W.get(x.id); if (!o) { if (!D.has(x.id)) bad.push(`Nicht gefunden: ${x.title}`); continue; }
    const r = EDIT[x.op](x, o, w); r[0] === '!' ? bad.push(r.slice(1)) : lines.push(r);
  }
  for (const x of items) if (!x.op) {
    const at = Date.now() + n++, title = String(x.title || '').trim(); if (!title) continue;
    if (x.type === 'habit') { const e = [...W].find(([, b]) => b.t === 'habit' && b.name.toLowerCase() === title.toLowerCase()); e ? w.set(e[0], { ...e[1], freq: x.freq, paused: false }) : w.set('h_' + uid(), { t: 'habit', name: title, freq: x.freq, at }); lines.push(`${title}: ${x.freq === 7 ? 'täglich' : x.freq + '× pro Woche'}`); }
    else if (x.type === 'event') {
      const id = 'e_' + uid(), d = { t: 'event', title, area: ar(x.area), date: x.date, start: x.start || '', end: x.start ? x.end || C.hm(C.min(x.start) + 60) : '', rep: x.rep || '', until: x.until || '', travel: 0, at };
      w.set(id, d); w.first = Math.min(w.first, C.num(d.date)); lines.push(`${title}: ${RP[d.rep] ? RP[d.rep] + ' ab ' : ''}${when(d)}${w.also(d, id)}`);
    } else {
      const id = 't_' + uid(), d = { t: 'task', title, area: ar(x.area), due: x.due || '', min: x.min || 0, at }; if (x.top) d.top = x.top; w.set(id, d);
      if (d.min) todo.push({ id, t: d, need: d.min, from: x.on, guess: x.guess }); else lines.push(`${title}: ${d.due ? 'To-do bis ' + short(C.num(d.due)) : 'als To-do'}`);
    }
  }
  if (!ch.size) { toast([...new Set(bad)].slice(0, 5).join('\n') || 'Darin habe ich keinen Eintrag gefunden.'); return false; }
  /* Blöcke, die einem Termin neu im Weg stehen, ziehen gleich mit um. Selbst verschobene bleiben, wo sie sind. */
  const own = new Set(todo.flatMap(p => p.drop || [])), live = todo.filter(p => W.has(p.id) && !W.get(p.id).done), ev = w.evs(), m = new Map();
  for (const { x, why } of C.trouble(ev, C.nowAbs())) if (why === 'clash' && !was.has(x.id) && !w.fix.has(x.id) && !own.has(x.id) && W.has(x.ev.task) && !(ch.has(W.get(x.ev.task).exam) && W.get(W.get(x.ev.task).exam)?.date !== D.get(W.get(x.ev.task).exam)?.date)) { // Klausur mit neuem Datum: das regelt follow()
    const p = m.get(x.ev.task) || { id: x.ev.task, t: W.get(x.ev.task), need: 0, drop: [] }; p.need += x.e - x.s; p.drop.push(x.id); m.set(x.ev.task, p); }
  const r1 = assign([...m.values()], ev, ' verschoben'), gone = new Set(r1.list.filter(x => !x[1]).map(x => x[0])), r2 = assign(live, [...ev.filter(e => !gone.has(e.id)), ...r1.list.filter(x => x[1]).map(([id, d]) => ({ ...d, id }))]);
  for (const [id, d] of [...r2.list, ...r1.list]) ch.set(id, d);
  const out = [...new Set(bad), ...lines, ...r2.lines, ...r1.lines], first = Math.min(w.first, r2.first); if (src === 'week' && first < Infinity) sel = first;
  return change([...ch], [...out.slice(0, 5), out.length > 5 ? `und ${out.length - 5} weitere` : ''].filter(Boolean).join('\n'), true);
}
const RP = { week: 'jede Woche', week2: 'alle 2 Wochen', day: 'täglich' };

/* ---------- Bedienung ---------- */
let toT; function toast(m, l, f) {
  const b = $('toast'), u = b.lastElementChild; b.firstElementChild.textContent = m; u.hidden = !l; u.textContent = l || ''; u.onclick = () => { b.hidden = true; f(); };
  (dlg.open ? dlg : document.body).append(b); b.hidden = false; clearTimeout(toT); toT = setTimeout(() => b.hidden = true, l ? 6000 + m.length * 30 : 3500);
}
const dayDoc = d => D.get('d_' + d) || { t: 'day', date: d };
function go(t, d) { if (t !== tab) { rw = null; zy = 0; } tab = t; if (d != null) sel = d; if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t); render(); scrollTo(0, 0); }
const ACT = {
  ev: b => editEvent(b.dataset.id, +b.dataset.day), new: () => editEvent(null, 0, tab === 'heute' ? { date: C.str(today()) } : {}), newhabit: () => editHabit(), habit: b => editHabit(b.dataset.id), edit: b => editTask(b.dataset.id),
  resume: b => change([[b.dataset.id, { ...D.get(b.dataset.id), paused: false }]], 'Eingeschaltet'),
  blks: () => { const l = trouble().map(x => x.x.id), W = new Map(D), g = i => W.get(i), out = new Map(); for (const id of l) for (const [k, d] of tickBlock(id, true, [...W].filter(x => x[1].t === 'event').map(([i, d]) => ({ ...d, id: i })), g)) { W.set(k, d); out.set(k, d); } change([...out], `${l.length} Blöcke erledigt`, true); },
  relearn: () => relearn(), study: b => study(b.dataset.id), fold: b => { unfold.has(b.dataset.id) ? unfold.delete(b.dataset.id) : unfold.add(b.dataset.id); render(); },
  topic: b => { const t = D.get(b.dataset.id); change([[b.dataset.id, { ...t, topics: t.topics.map((x, i) => i === +b.dataset.n ? { ...x, done: !x.done } : x) }]], '', true); },
  blk: b => doneBlock(b.dataset.id), replan: () => replan(), slot: b => { const t = { ...D.get(b.dataset.id), id: b.dataset.id }; const r = assign([{ id: t.id, need: rest(t) }]); r.list.length ? change(r.list, r.lines[0], true) : toast(r.lines[0]); },
  task: b => { const done = !D.get(b.dataset.id).done, l = tickTask(b.dataset.id, done); change(l, done ? (l.some(x => !x[1]) ? 'Erledigt, offene Slots sind wieder frei' : 'Erledigt') : 'Wieder offen', true); },
  zwann: b => editEtappe(b.dataset.id, +b.dataset.n),
  star: b => { const t = D.get(b.dataset.id), s = C.str(today()); if (t.top !== s && tasks().filter(x => x.top === s).length >= 3) return toast('Es sind schon drei. Nimm erst einen Stern weg.'); change([[b.dataset.id, { ...t, top: t.top === s ? '' : s }]], '', true); },
  dot: b => { const d = C.str(+b.dataset.day), o = dayDoc(d), done = { ...o.done }; done[b.dataset.id] ? delete done[b.dataset.id] : done[b.dataset.id] = true; change([['d_' + d, { ...o, done }]], '', true); },
  chal: b => showChal(b.dataset.id), chk: b => ACT.dot({ dataset: { id: b.dataset.id, day: today() } }),
  iview: b => { LS(IVIEW, b.dataset.v); render(); }, isel: b => { isel = isel === b.dataset.id ? '' : b.dataset.id; render(); }, ishut: b => { const i = b.dataset.id; shut.has(i) ? shut.delete(i) : shut.add(i); saveShut(); render(); }, iedit: b => editIdee(b.dataset.id), itodo: b => ideaTo(b.dataset.id), iziel: b => ideaTo(b.dataset.id, true),
  iopen: b => { const m = made(D.get(b.dataset.id)); if (m) D.get(m[1]).t === 'goal' ? editZiel(m[1]) : editTask(m[1]); },
  ziel: b => editZiel(b.dataset.id), zstand: b => editStand(b.dataset.id), zy: b => { zy = zyear() + +b.dataset.n; render(); }, rw: b => { rw = Math.min(mon(today()), rmon() + 7 * +b.dataset.n); render(); }, go2: b => go(b.dataset.to), review: () => { const m = mon(sel) < mon(today()) ? mon(sel) : null; go('rueck'); if (m) { rw = m; render(); } }, rcal: () => go('woche', rmon() === mon(today()) ? today() : rmon()), catch: () => replan(missed()), reclash: () => replan(trouble().filter(x => x.why === 'clash')),
  zplus: b => { const g = D.get(b.dataset.id), s = Ziele.state(g, zctx()), n = Math.max(s.from ?? 0, (s.v ?? 0) + +b.dataset.n); change([[b.dataset.id, zlog(g, n)]], n >= g.to && s.v < g.to ? `Ziel geschafft: ${g.title}` : '', true); },
  zklaus: b => { const g = D.get(b.dataset.id), K = klausuren(g); change([[b.dataset.id, { ...g, steps: [...(g.steps || []), ...K] }]], K.length === 1 ? 'Klausur ist jetzt eine Etappe' : `${K.length} Klausuren sind jetzt Etappen`, true); },
  zdone: b => { const g = D.get(b.dataset.id); change([[b.dataset.id, { ...g, done: g.done ? '' : C.str(today()) }]], g.done ? 'Wieder offen' : `Ziel geschafft: ${g.title}`, true); },
  zstep: b => { const g = D.get(b.dataset.id); change([[b.dataset.id, { ...g, steps: g.steps.map((x, i) => i === +b.dataset.n ? { ...x, done: x.done ? '' : C.str(today()) } : x) }]], '', true); },
  food: b => editFood(b.dataset.id), nofood: b => change([[b.dataset.id, null]], 'Gelöscht', true), kall: () => { kAll = !kAll; render(); }, kgoal: () => editGoal(), gymw: b => showGym(b.dataset.id), gyms: () => showGym(),
  water: b => { const d = C.str(today()), o = dayDoc(d); change([['d_' + d, { ...o, water: Math.max(0, Math.min(30, (o.water || 0) + +b.dataset.n)) }]], '', true); },
  wk: b => { sel += 7 * +b.dataset.n; render(); }, day: b => { sel = +b.dataset.day; render(); }, now: () => { sel = today(); render(); }, go: b => go('woche', +b.dataset.day),
};
const TABS = ['heute', 'woche', 'uni', 'ziele', 'rueck', 'ideen'];
document.addEventListener('click', e => {
  if (Date.now() - noClick < 120) return;
  const b = e.target.closest('[data-a]'); if (b) { if (!b.disabled) ACT[b.dataset.a]?.(b); return; }
  const c = e.target.closest('.dc'); if (c && ready) { const m = Math.floor(((e.clientY - c.getBoundingClientRect().top) / G.k + G.h0 * 60) / 30) * 30; editEvent(null, 0, { date: C.str(+c.dataset.day), start: C.hm(m), end: C.hm(m + 60) }); }
});
for (const a of document.querySelectorAll('#tabs a')) a.addEventListener('click', e => { e.preventDefault(); go(a.dataset.tab, a.dataset.tab === 'heute' ? today() : null); });
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (TABS.includes(h) && h !== tab) go(h); });
$('plus').onclick = brain; $('sort1').onclick = send; $('gear').onclick = settings; $('brain1').onkeydown = enterKey(send);
$('jumpd').onchange = e => { if (C.isD(e.target.value)) { sel = C.num(e.target.value); render(); } }; $('jumpd').onclick = e => { try { e.target.showPicker(); } catch (x) {} };
const field = (f, i, src, go) => { f.onsubmit = e => { e.preventDefault(); if (!i.value.trim()) return; const left = go ? (go(i.value.trim()) ? '' : false) : enter(i.value, src); if (left !== false) i.value = left; }; };
field($('say'), $('sayi'), 'week'); field($('addt'), $('addi'), 'todo'); field($('usay'), $('usayi'), 'uni'); field($('zsay'), $('zsayi'), '', addGoals); field($('isay'), $('isayi'), '', s => { const p = Ideen.pick(s, topics()); return addIdeas(p.got.length && !p.rest ? p.got : Ideen.lines(s, topics())); });
$('ideen').addEventListener('submit', e => { if (e.target.id === 'isay') return; e.preventDefault(); const i = e.target.querySelector('input'), s = i.value.trim(); if (!s) return; i.value = ''; if (!(e.target.id === 'itopic' ? addIdeas([{ topic: s, title: '' }]) : addIdeas([{ topic: '', title: s[0].toUpperCase() + s.slice(1) }], e.target.dataset.idea))) i.value = s; });
$('ideen').addEventListener('change', e => { const id = e.target.dataset?.move; if (id && e.target.value !== '-') imove(id, e.target.value); }); phone.addEventListener('change', () => render());
$('goals').addEventListener('submit', e => { e.preventDefault(); const i = e.target.querySelector('input'), n = i.value.trim(), id = e.target.dataset.goal, g = id && D.get(id); if (!n || !g) return; i.value = ''; change([[id, { ...g, steps: [...(g.steps || []), zetappe(n, g.year)] }]], '', true); });
$('goals').addEventListener('submit', e => { const id = e.target.dataset.start, n = +e.target.querySelector('input')?.value; if (id && n >= 0) change([[id, zlog(D.get(id), n)]], 'Start gespeichert', true); });
$('goals').addEventListener('change', e => { const id = e.target.dataset.due, d = e.target.value; if (id && (!d || C.isD(d) && C.num(d) >= Ziele.y0(D.get(id).year))) change([[id, { ...D.get(id), due: d }]], d ? `Frist: ${short(C.num(d))}` : 'Ohne Frist', true); });
$('keat').onsubmit = e => { e.preventDefault(); const i = $('keati'); if (!i.value.trim()) return; const left = eat(i.value); if (left !== false) i.value = left; i.focus(); };
$('glog').onsubmit = async e => { e.preventDefault(); const b = $('glog').querySelector('button'); if (b.disabled) return; b.disabled = true; $('gl_e').textContent = ''; const err = await Gym.login(v('gl_m'), $('gl_p').value); b.disabled = false; $('gl_e').textContent = err; if (!err) $('gl_p').value = ''; };
$('exams').addEventListener('submit', e => { e.preventDefault(); const f = e.target, i = f.querySelector('input'), s = i.value.trim(), m = s.match(/(\d+(?:[.,]\d+)?)\s*(?:h|std\.?|stunden?)(?=\s|$)/i), name = s.replace(m?.[0] ?? '', ' ').replace(/\s+lernen\s*$/i, '').replace(/\s+/g, ' ').trim(); if (!name) return; i.value = ''; if (!study(f.dataset.exam, name, m ? Math.min(6000, Math.round(parseFloat(m[1].replace(',', '.')) * 4) * 15) : 0)) i.value = s; });
for (const f of document.querySelectorAll('.top form')) field(f, f.querySelector('input'), '', s => { const p = Lesen.parse(s, C.nowAbs()), t = p.type === 'task' && p.title; return commit([{ type: 'task', title: t || s, area: p.area, due: t ? p.due : '', min: t && !p.guess ? Math.ceil((p.min || 0) / 15) * 15 : 0, top: C.str(today()) }]); });
addEventListener('keydown', e => { if (dlg.open || !Store.state.in || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === 'n') { e.preventDefault(); brain(); } else if (tab === 'woche' && e.key === 'ArrowLeft') ACT.wk({ dataset: { n: -1 } }); else if (tab === 'woche' && e.key === 'ArrowRight') ACT.wk({ dataset: { n: 1 } }); else if (tab === 'rueck' && /^Arrow(Left|Right)$/.test(e.key)) ACT.rw({ dataset: { n: e.key === 'ArrowLeft' ? -1 : 1 } }); else if (e.key === 't') ACT.now(); });
setInterval(() => { if (!document.hidden) render(); }, 30000); document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

/* ---------- Anmelden ---------- */
/* gm: '' = anmelden, neu = Konto anlegen, mail = Passwort vergessen, link = Mail ist raus, pw = über den Link aus der Mail gekommen */
let gm = '', code = '', hint = ''; const RESET = 'planer_reset'; let link = '';
{ const H = location.hash, m = H.match(/^#start=([\w-]+)$/); if (m) { code = m[1]; gm = 'neu'; } else if (/[#&]type=recovery/.test(H) && /access_token=/.test(H)) { link = H; gm = 'pw'; } else if (/^#error=/.test(H)) { gm = 'mail'; hint = 'Der Link ist abgelaufen oder wurde schon benutzt. Fordere hier eine neue Mail an.'; } else if (Date.now() - LS(RESET) < 36e5) gm = 'link'; if (link || hint) history.replaceState(null, '', location.pathname); }
const GATE = {
  '': ['Anmelden', 'Anmelden', '', 'mp', [['mail', 'Passwort vergessen?'], ['neu', 'Noch kein Konto']]], neu: ['Konto anlegen', 'Konto anlegen', '', 'mnc', [['', 'Ich habe schon ein Konto']]],
  mail: ['Passwort vergessen', 'Mail schicken', 'Du bekommst eine Mail mit einem Link, über den du ein neues Passwort setzt.', 'm', [['', 'Zurück zum Anmelden']]],
  link: ['Mail ist unterwegs', 'Passwort speichern', 'Tipp in der Mail auf den Link, schau auch im Spam nach. Kommt dann eine Fehlerseite statt des Planers, kopiere die Adresse dieser Seite und füge sie hier ein.', 'ln', [['mail', 'Neue Mail anfordern'], ['', 'Zurück zum Anmelden']]],
  pw: ['Neues Passwort', 'Passwort speichern', '', 'n', [['mail', 'Neue Mail anfordern']]],
};
const gset = m => { gm = m; hint = ''; if (m !== 'link') LS(RESET, ''); render(); };
function gate() {
  const g = $('gform'); if (g._m === gm) return; g._m = gm; if (dlg.open) dlg.close(); const [t, b, p, f, alt] = GATE[gm], has = k => f.includes(k), mail = v('g_m') || Store.state.mail;
  g.innerHTML = `<h2>${t}</h2>${p ? `<p class="m">${p}</p>` : ''}${has('m') ? `<label>E-Mail<input id="g_m" type="email" name="email" autocomplete="username" required value="${esc(mail)}"></label>` : ''}${has('l') ? '<label>Adresse der Fehlerseite<input id="g_l" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" required placeholder="https://"></label>' : ''}${has('p') ? '<label>Passwort<input id="g_p" type="password" name="password" autocomplete="current-password" required></label>' : ''}${has('n') ? `<label>${gm === 'neu' ? 'Passwort' : 'Neues Passwort'}, mindestens 8 Zeichen<input id="g_p" type="password" name="password" autocomplete="new-password" required minlength="8" maxlength="72"></label>` : ''}${has('c') && !code ? '<label>Startcode<input id="g_c" autocomplete="off" required></label>' : ''}
<p id="g_e" role="alert">${hint}</p><button class="glow">${b}</button>${alt.map(([k, l]) => `<button type="button" class="quiet" data-g="${k}">${l}</button>`).join('')}`;
  for (const x of g.querySelectorAll('[data-g]')) x.onclick = () => gset(x.dataset.g);
}
$('gform').onsubmit = async e => {
  e.preventDefault(); const b = $('gform').querySelector('.glow'), mode = gm, m = v('g_m'), p = $('g_p')?.value, l = b.textContent; if (b.disabled) return; b.disabled = true; b.textContent = 'Moment …'; $('g_e').textContent = '';
  const err = mode === 'neu' ? await Store.register(m, p, code || v('g_c')) : mode === 'mail' ? await Store.forgot(m) : mode === 'link' || mode === 'pw' ? await Store.recover(link || v('g_l'), p) : await Store.login(m, p); b.disabled = false; b.textContent = l;
  if (err) { if (gm === mode) $('g_e').textContent = err; return; } if (mode === 'mail') { LS(RESET, String(Date.now())); link = ''; gm = 'link'; hint = ''; return render(); }
  gm = ''; code = ''; link = ''; LS(RESET, ''); $('gform')._m = null; if (/^#start=/.test(location.hash)) history.replaceState(null, '', '#heute'); render(); if (mode === 'link' || mode === 'pw') toast('Dein neues Passwort ist gespeichert.');
};

/* Hinweis auf dem iPhone, solange die Seite im Browser statt als App läuft */
const ios = /iphone|ipad/i.test(navigator.userAgent) && !navigator.standalone && !matchMedia('(display-mode:standalone)').matches; if (ios && !LS('planer_tipp')) $('tip').hidden = false; $('tipx').onclick = () => { LS('planer_tipp', '1'); $('tip').hidden = true; };

/* Offline-Start. Eine neue Version wird übernommen, sobald gerade nichts offen ist. */
if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') {
  const had = !!navigator.serviceWorker?.controller, t0 = Date.now(); let neu = false; navigator.serviceWorker?.register('sw.js').then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
  const fresh = () => { if (neu && !dlg.open && !rawT && !drag?.on && (document.hidden || Date.now() - t0 < 6000)) { neu = false; location.reload(); } };
  navigator.serviceWorker?.addEventListener('controllerchange', () => { if (had) { neu = true; fresh(); } }); document.addEventListener('visibilitychange', fresh);
}
{ const h = location.hash.slice(1); if (TABS.includes(h)) tab = h; }
Store.start(render); Gym.start(render); document.fonts?.ready.then(() => Store.state.in && render());
}
