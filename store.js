/* Speicher: Jede Änderung liegt sofort auf dem Gerät und geht danach in die eigene Datenbank (Supabase).
   Ohne Netz bleibt sie in der Warteschlange. Andere Geräte bekommen Änderungen sofort über Realtime. */
const Store = (() => {
  const URL0 = 'https://owhkgzrfixhohusowjmu.supabase.co', KEY = 'sb_publishable_l8loLjsiTC1-udj3o2N2pg_z8dhz_xT'; // öffentlicher Schlüssel, die Daten schützt der Login
  const get = k => { try { return JSON.parse(localStorage.getItem('planer_' + k)); } catch (e) { return null; } };
  const set = (k, v) => { try { v == null ? localStorage.removeItem('planer_' + k) : localStorage.setItem('planer_' + k, JSON.stringify(v)); } catch (e) {} };
  const D = new Map(), q = new Map(), touched = new Map(); // Einträge, noch nicht hochgeladen, zuletzt geändert
  let sb = null, uid = '', cur = '', tick = 0, ready = false, off = false, chan = null, onChange = () => {}, dirty = false;

  const flush = () => { dirty = false; if (!uid) return; set('daten', [...D]); set('offen', q.size ? [...q] : null); set('stand', cur || null); };
  const save = () => { if (!dirty) { dirty = true; queueMicrotask(() => dirty && flush()); } };
  function put(id, data) { // data = null löscht
    if (data) { delete data.id; D.set(id, data); } else D.delete(id);
    q.set(id, data || null); touched.set(id, ++tick); save(); clearTimeout(pushT); pushT = setTimeout(push, 150);
  }

  let pushing = false, tries = 0, pushT = 0;
  async function push() {
    if (pushing || !uid || !q.size) return; pushing = true;
    try {
      while (q.size) {
        const part = [...q].slice(0, 200), up = l => sb.from('entries').upsert(l.map(([id, data]) => ({ user_id: uid, id, data })), { onConflict: 'user_id,id' });
        let { error } = await up(part);
        if (error && /^(22|23)/.test(error.code || '')) { error = null; for (const x of part) { const r = await up([x]); if (r.error && !/^(22|23)/.test(r.error.code || '')) { error = r.error; break; } if (r.error) console.warn('Nicht speicherbar', x[0], r.error.message); if (q.get(x[0]) === x[1]) q.delete(x[0]); } }
        else if (!error) for (const [id, data] of part) if (q.get(id) === data) q.delete(id);
        if (error) throw error;
      }
      off = false; tries = 0;
    } catch (e) { off = true; clearTimeout(pushT); pushT = setTimeout(push, Math.min(60000, 2000 * 2 ** tries++)); }
    pushing = false; save(); onChange();
  }

  let pulling = false, again = false, pullT = 0;
  async function pull() {
    if (!uid) return; if (pulling) { again = true; return; } pulling = true; let rounds = 0;
    try {
      do {
        again = false; const from = cur ? new Date(Date.parse(cur) - 60000).toISOString() : '', t0 = tick;
        for (let page = 0; ; page++) {
          let r = sb.from('entries').select('id,data,updated_at').order('updated_at').order('id').range(page * 1000, page * 1000 + 999); if (from) r = r.gt('updated_at', from);
          const { data, error } = await r; if (error) throw error;
          for (const x of data) { if (q.has(x.id) || (touched.get(x.id) || 0) > t0) { again = true; continue; } if (x.data) { if (JSON.stringify(D.get(x.id)) !== JSON.stringify(x.data)) D.set(x.id, x.data); } else D.delete(x.id); if (x.updated_at > cur) cur = x.updated_at; }
          if (data.length < 1000) break;
        }
        if (q.size) again = false; // nach dem Hochladen kommt ohnehin die nächste Runde
      } while (again && ++rounds < 3);
      ready = true; off = false;
    } catch (e) { off = true; }
    pulling = false; save(); onChange();
  }
  const soon = () => { clearTimeout(pullT); pullT = setTimeout(pull, 250); };
  const sync = async () => { if (!uid) return; await push(); await pull(); };

  function wipe() { D.clear(); q.clear(); touched.clear(); cur = ''; ready = false; for (const k of ['daten', 'offen', 'stand', 'konto']) set(k, null); }
  function load() { for (const [id, d] of get('daten') || []) D.set(id, d); for (const [id, d] of get('offen') || []) q.set(id, d); cur = get('stand') || ''; if (D.size) ready = true; }
  function signed(u) {
    const known = get('konto'); if (known && known.id !== u.id) wipe();
    if (uid !== u.id) { uid = u.id; set('konto', { id: u.id, mail: u.email }); if (!D.size) load(); }
    onChange(); sync();
    if (!chan) chan = sb.channel('planer').on('postgres_changes', { event: '*', schema: 'public', table: 'entries', filter: `user_id=eq.${uid}` }, soon).subscribe();
  }
  function out() { uid = ''; if (chan) { sb.removeChannel(chan); chan = null; } onChange(); }

  function start(cb) {
    set('apple', null); // Rest vom früheren Apple-Sync
    onChange = cb; const known = get('konto'); if (known) { uid = known.id; load(); } // sofort zeigen, was auf dem Gerät liegt
    sb = supabase.createClient(URL0, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'planer_login' } }); onChange();
    sb.auth.onAuthStateChange((ev, s) => setTimeout(() => { if (s?.user) { if (ev !== 'TOKEN_REFRESHED' || !uid || off || !chan) signed(s.user); } else if (ev === 'SIGNED_OUT' || !localStorage.getItem('planer_login')) out(); else { off = true; onChange(); } }, 0));
    addEventListener('online', sync); addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => document.hidden ? flush() : sync()); setInterval(() => { if (!document.hidden) sync(); }, 60000);
  }
  const ERR = e => /invalid login/i.test(e?.message || '') ? 'E-Mail oder Passwort stimmt nicht.' : e?.status === 429 ? 'Zu viele Versuche. Warte kurz und probier es noch mal.' : 'Keine Verbindung. Prüf dein Netz und probier es noch mal.';
  async function login(email, password) { const { error } = await sb.auth.signInWithPassword({ email, password }); return error ? ERR(error) : ''; }
  async function register(email, password, code) {
    let r; try { r = await fetch(URL0 + '/functions/v1/konto', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY }, body: JSON.stringify({ email, password, code }) }); } catch (e) { return ERR(); }
    if (r.ok) return login(email, password); const w = (await r.json().catch(() => ({}))).error;
    return { email: 'Die E-Mail-Adresse stimmt so nicht.', password: 'Das Passwort braucht mindestens 8 Zeichen und darf nicht zu einfach sein.', code: 'Der Startcode stimmt nicht. Öffne den Link aus dem Chat noch mal.', exists: 'Es gibt schon ein Konto. Melde dich damit an.' }[w] || 'Das hat nicht geklappt. Probier es gleich noch mal.';
  }
  /* Passwort vergessen: Mail anfordern, dann mit dem Link daraus ein neues setzen. Der Link öffnet die App im Browser (Hash mit Token),
     oder man fügt ihn ein, zum Beispiel in der App auf dem Home-Bildschirm. Läuft über einen eigenen Client, damit der normale Login unberührt bleibt. */
  let rc = null;
  async function forgot(email) {
    const { error: e } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }).catch(error => ({ error })); if (!e) return '';
    return e.status === 429 ? 'Es gehen nur wenige Mails pro Stunde raus. Schau, ob schon eine da ist, oder probier es später noch mal.' : /not.authorized/i.test((e.code || '') + (e.message || '')) ? 'An diese Adresse kann der Planer keine Mail schicken. Schreib Claude im Projekt, dann setzt du dein Passwort dort zurück.' : /invalid/i.test(e.code || '') ? 'Die E-Mail-Adresse stimmt so nicht.' : ERR(e);
  }
  async function recover(link, password) {
    const DEAD = 'Der Link ist abgelaufen oder wurde schon benutzt. Fordere eine neue Mail an.';
    try {
      if (!rc) {
        const c = supabase.createClient(URL0, KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'planer_neu' } }), g = k => (link.match(new RegExp('[?&#]' + k + '=([^&#\\s]+)')) || [])[1];
        if (!g('access_token') && !g('token')) return 'Das ist nicht die richtige Adresse. Kopiere sie ganz, nachdem du auf den Link in der Mail getippt hast.';
        const { data, error } = g('access_token') ? await c.auth.setSession({ access_token: decodeURIComponent(g('access_token')), refresh_token: decodeURIComponent(g('refresh_token') || '') }) : await c.auth.verifyOtp({ token_hash: decodeURIComponent(g('token')), type: 'recovery' });
        if (error || !data.session) return error?.status && error.status < 500 && error.status !== 429 || !error ? DEAD : ERR(error); rc = c;
      }
      const { data, error } = await rc.auth.updateUser({ password });
      if (error && !/same_password/.test(error.code || '')) { if (/weak_password/.test(error.code || '')) return 'Das Passwort ist zu einfach. Nimm ein anderes.'; if (error.status === 401 || error.status === 403) { rc = null; return DEAD; } return ERR(error); }
      const mail = data?.user?.email || (await rc.auth.getUser()).data.user?.email; rc.auth.signOut({ scope: 'local' }).catch(() => {}); rc = null; return await login(mail, password);
    } catch (e) { return ERR(e); }
  }
  async function logout() { await push(); if (q.size) return false; await sb.auth.signOut({ scope: 'local' }); wipe(); out(); return true; }
  return { D, put, start, login, register, forgot, recover, logout, sync, get state() { return { in: !!uid, ready: ready && !!uid, off, open: q.size, mail: get('konto')?.mail || '' }; } };
})();
