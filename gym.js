/* Trainings aus dem Gym-Tracker. Eigene Datenbank mit eigenem Login. Der Planer liest dort nur, und nur die eigenen Einträge.
   Eine Kopie liegt auf dem Gerät, damit die Karte sofort und ohne Netz etwas zeigt. */
const Gym = (() => {
  const URL0 = 'https://imrulxbbrpiizsqxzngu.supabase.co', KEY = 'sb_publishable_PX5PnvXfZRTG0IM3PpjT4g_IRiUOhZI', LOGIN = 'planer_gym_login', COPY = 'planer_gym'; // öffentlicher Schlüssel, die Daten schützt der Login
  let sb = null, on = false, off = false, data = null, busy = false, last = 0, run = 0, cb = () => {};
  const store = v => { try { v ? localStorage.setItem(COPY, JSON.stringify(v)) : localStorage.removeItem(COPY); } catch (e) {} };
  const num = n => Number(n) || 0, kg = n => num(n).toLocaleString('de-DE', { maximumFractionDigits: 2 });
  const set = s => s.min != null || s.km != null ? [s.min && `${kg(s.min)} Min`, s.km && `${kg(s.km)} km`].filter(Boolean).join(', ') : [[s.w, s.r], [s.w2, s.r2]].filter(x => x[1] != null).map(([w, r]) => num(w) ? `${kg(w)} kg × ${num(r)}` : `${num(r)}×`).join(' / ');
  const shape = w => ({
    id: w.id, date: w.date, name: String(w.data?.planName || 'Training'), min: num(w.duration_min), sets: num(w.set_count), vol: num(w.volume_kg), cardio: num(w.cardio_min), kg: num(w.bodyweight),
    ex: (Array.isArray(w.data?.entries) ? w.data.entries : []).map(e => ({ n: String(e.name || ''), s: (Array.isArray(e.sets) ? e.sets : []).map(set).filter(Boolean) })),
  });
  async function pull() {
    if (!on || busy) return; busy = true; const r = run;
    try {
      const { data: s, error: e0 } = await sb.auth.getSession(); if (e0) throw e0; if (r !== run) return;
      if (!s.session) { on = false; data = null; store(null); return; } // Login abgelaufen
      const me = s.session.user.id;
      const [w, u] = await Promise.all([
        sb.from('workouts').select('id,date,data,duration_min,volume_kg,cardio_min,set_count,bodyweight').eq('user_id', me).eq('deleted', false).order('date', { ascending: false }).order('client_updated_at', { ascending: false }).limit(100),
        sb.from('user_state').select('settings:data->settings').eq('user_id', me).maybeSingle(),
      ]);
      if (w.error || u.error) throw w.error || u.error; if (r !== run) return;
      const list = w.data.map(shape), o = u.data?.settings || {};
      data = { list, goal: num(o.weeklyGoal), to: num(o.bwTarget), aim: String(o.bwGoal || ''), kg: list.find(x => x.kg)?.kg || 0 }; store(data); off = false; last = Date.now();
    } catch (e) { if (r === run) off = true; } finally { busy = false; cb(); }
  }
  const client = () => sb ||= supabase.createClient(URL0, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: LOGIN } });
  function start(f) {
    cb = f; try { on = !!localStorage.getItem(LOGIN); data = on ? JSON.parse(localStorage.getItem(COPY)) : null; } catch (e) {}
    if (on) { client(); cb(); pull(); }
    addEventListener('online', pull); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 60000) pull(); });
    setInterval(() => { if (!document.hidden && (off || Date.now() - last > 600000)) pull(); }, 60000);
  }
  async function login(email, password) {
    const { error } = await client().auth.signInWithPassword({ email, password }).catch(error => ({ error }));
    if (error) return /invalid login/i.test(error.message || '') ? 'E-Mail oder Passwort stimmt nicht. Es zählt das Konto vom Gym-Tracker.' : error.status === 429 ? 'Zu viele Versuche. Warte kurz und probier es noch mal.' : 'Keine Verbindung. Prüf dein Netz und probier es noch mal.';
    on = true; data = null; run++; busy = false; cb(); await pull(); return '';
  }
  async function out() { run++; busy = false; on = false; data = null; store(null); if (sb) await sb.auth.signOut({ scope: 'local' }).catch(() => {}); try { localStorage.removeItem(LOGIN); } catch (e) {} cb(); }
  return { start, login, out, get on() { return on; }, get off() { return off; }, get data() { return data; } };
})();
