/* Edge Function „kalender“: holt die freigegebenen iCloud-Kalender des angemeldeten Kontos und legt die Termine monatsweise in dessen Einträge.
   Die Links stehen nur im Eintrag „apple“ des Kontos. Alle Datenbankzugriffe laufen mit dem Login des Aufrufers, also nur auf eigene Zeilen. */
import ICAL from 'npm:ical.js@2.2.1';
import { termine } from './ics.js';

type Item = { title: string; date: string; start: string; end: string; l?: string; [k: string]: unknown };
type Row = { user_id: string; id: string; data: { links?: { id: string; url: string }[]; list?: Item[] } | null };
const DB = Deno.env.get('SUPABASE_URL')!, WEB = 'https://lassekrueger-spec.github.io', MAX = 8e6, MONTH = 48000;
const CORS = { 'Access-Control-Allow-Origin': WEB, 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-region, x-supabase-api-version', 'Access-Control-Allow-Methods': 'POST', Vary: 'Origin' };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/* Nur Apple, nur https, auch nach Weiterleitungen */
function safe(s: string, base?: string) {
  try { const u = new URL(s.trim().replace(/^webcals?:/i, 'https:'), base); return u.protocol === 'https:' && !u.port && !u.username && /(^|\.)icloud\.com$/.test(u.hostname) ? u : null; } catch { return null; }
}
async function load(url: string): Promise<string> { // wirft 'link', 'weg', 'netz' oder 'kein'
  let u = safe(url); const stop = AbortSignal.timeout(20000);
  for (let i = 0; i < 4; i++) {
    if (!u) throw 'link';
    let r: Response; try { r = await fetch(u, { redirect: 'manual', signal: stop, headers: { Accept: 'text/calendar' } }); } catch { throw 'netz'; }
    if (r.status >= 300 && r.status < 400) { await r.body?.cancel(); u = safe(r.headers.get('location') || '', u.href); continue; }
    if (!r.ok) { await r.body?.cancel(); throw [400, 401, 403, 404, 410].includes(r.status) ? 'weg' : 'netz'; }
    const parts: Uint8Array[] = []; let n = 0;
    try { for await (const p of r.body!) { n += p.length; if (n > MAX) throw 'kein'; parts.push(p); } } catch (e) { throw e === 'kein' ? e : 'netz'; }
    const text = new TextDecoder().decode(await new Blob(parts as BlobPart[]).arrayBuffer()).replace(/^\uFEFF/, ''); if (!/^\s*BEGIN:VCALENDAR/i.test(text)) throw 'kein'; return text;
  }
  throw 'link';
}
const sign = (l: Item[] = []) => JSON.stringify(l.map(x => [x.date, x.start, x.end, x.title, x.ort, x.von, x.bis, x.l]));

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const auth = req.headers.get('authorization') || '', key = req.headers.get('apikey') || '';
  if (req.method !== 'POST' || !/^Bearer ey/.test(auth)) return reply(401, { error: 'login' });
  const db = (path: string, init: RequestInit = {}) => fetch(`${DB}/rest/v1/entries${path}`, { ...init, headers: { apikey: key, Authorization: auth, 'Content-Type': 'application/json', ...init.headers } });
  const rows = async (q: string): Promise<Row[]> => { const r = await db(`?select=user_id,id,data&data=not.is.null&${q}`); if (!r.ok) throw r.status; return await r.json(); };
  try {
    const old = await rows('id=like.apple*'), me = old.find(r => r.id === 'apple'), links = (me?.data?.links || []).slice(0, 8);
    if (!me || !links.length) return reply(200, { links: [] });

    const now = new Date(), y = now.getUTCFullYear(), from = `${y}-01-01`, to = `${y + 1}-12-31`, today = now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    const all: Item[] = [], out = await Promise.all(links.map(async l => {
      try { const { name, list } = termine(ICAL, await load(l.url), from, to) as { name: string; list: Item[] }; for (const x of list) all.push({ ...x, l: l.id }); return { id: l.id, name, n: list.filter(x => x.date >= today).length }; }
      catch (e) { // letzter Stand bleibt stehen
        for (const r of old) if (r.id !== 'apple') for (const x of r.data?.list || []) if (x.l === l.id) all.push(x);
        if (typeof e !== 'string') console.error('Kalender nicht lesbar', String((e as Error)?.message).slice(0, 120)); return { id: l.id, err: typeof e === 'string' ? e : 'kein' };
      }
    }));

    const months = new Map<string, Item[]>(); for (const x of all.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start))) { const k = 'apple_' + x.date.slice(0, 7); months.has(k) ? months.get(k)!.push(x) : months.set(k, [x]); }
    const save: { user_id: string; id: string; data: unknown }[] = []; let cut = false;
    for (const [id, list] of months) {
      let n = 2; const fit = list.filter(x => (n += new TextEncoder().encode(JSON.stringify(x)).length + 24) < MONTH); if (fit.length < list.length) cut = true;
      if (sign(old.find(r => r.id === id)?.data?.list) !== sign(fit)) save.push({ user_id: me.user_id, id, data: { t: 'icallist', list: fit } });
    }
    for (const r of old) if (r.id !== 'apple' && !months.has(r.id)) save.push({ user_id: me.user_id, id: r.id, data: null });
    /* Inzwischen andere Links eingetragen? Dann zählt der nächste Lauf. */
    const again = (await rows('id=eq.apple'))[0]; if (JSON.stringify(again?.data?.links) !== JSON.stringify(me.data!.links)) return reply(409, { error: 'geändert' });
    if (save.length) { const r = await db('?on_conflict=user_id,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(save) }); if (!r.ok) { console.error('Speichern', r.status, (await r.text()).slice(0, 200)); return reply(502, { error: 'speichern' }); } }
    return reply(200, { links: out, neu: save.length, cut });
  } catch (e) { if (e === 401 || e === 403) return reply(401, { error: 'login' }); console.error('Fehler', String(e).slice(0, 200)); return reply(500, { error: 'fehler' }); }
});
