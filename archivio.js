'use strict';
/* I dati personali non stanno in questo archivio pubblico. Arrivano da un archivio GitHub privato,
   restano salvati sul dispositivo e le modifiche tornano là appena c'è rete.
   Cartelle dell'archivio privato: dati/ (elenco, catalogo Calibre, copertine), mie/dati.json (modifiche, commenti, voti, schede). */
{
const $ = s => document.getElementById(s), API = 'https://api.github.com/repos/', MIE = 'mie/dati.json', BASE = ['letture.json', 'calibre.json', 'catalogo.json'];
const apri = () => new Promise((s, n) => { const r = indexedDB.open('libri-letti', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('file'); }; r.onsuccess = () => s(r.result); r.onerror = () => n(r.error); });
let bd; const tx = async (st, m, f) => { bd ||= apri(); const d = await bd; return new Promise((s, n) => { const t = d.transaction(st, m), r = f(t.objectStore(st)); t.oncomplete = () => s(r?.result); t.onerror = t.onabort = () => n(t.error); }); };
const leggi = (st, k) => tx(st, 'readonly', o => o.get(k)), scrivi = (st, k, v) => tx(st, 'readwrite', o => o.put(v, k));
let chiave = '', repo = '', mie = {}, sporco = false, stato = '', ultimo = 0, ascolta = [];

class Err extends Error { constructor(c) { super('GitHub ' + c); this.codice = c; } }
async function api(p, o = {}) {
  const r = await fetch(API + repo + p, { cache: 'no-store', ...o, headers: { Authorization: 'Bearer ' + chiave, Accept: o.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } });
  if (!r.ok) throw new Err(r.status); return r;
}
const blob = async sha => (await api('/git/blobs/' + sha, { raw: true })).blob();
const albero = async () => { const t = await (await api('/git/trees/HEAD?recursive=1')).json(); return new Map(t.tree.filter(x => x.type === 'blob').map(x => [x.path, x.sha])); };
const b64 = s => { const u = new TextEncoder().encode(s); let b = ''; for (let i = 0; i < u.length; i += 32768) b += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(b); };

/* Ogni voce ha la sua data { v, t }. Fra due versioni vale la più recente, e v nullo vuol dire eliminata. */
const unisci = (a, b) => { const o = structuredClone(a); for (const [c, L] of Object.entries(b || {})) { o[c] ||= {}; for (const [k, x] of Object.entries(L)) if (!o[c][k] || x.t > o[c][k].t) o[c][k] = x; } return o; };
const foto = c => ({ docs: Object.entries(mie[c] || {}).filter(([, x]) => x.v).sort(([a], [b]) => a < b ? -1 : 1).map(([id, x]) => ({ id, exists: true, data: () => x.v, metadata: { fromCache: false } })), metadata: { fromCache: false } });
const avvisa = c => { for (const [k, f] of ascolta) if (!c || k === c) queueMicrotask(() => f(foto(k))); };

let ora = null, dopo = false, tim;
function sincronizza() { if (ora) { dopo = true; return ora; } return ora = giro().finally(() => { ora = null; if (dopo) { dopo = false; sincronizza(); } }); }
async function giro() {
  if (!navigator.onLine) return di(sporco ? 'Senza rete. Le modifiche partiranno appena torna.' : 'Senza rete');
  di('Aggiorno…');
  try {
    for (let prova = 0; ; prova++) {
      const T = await albero(), sha = T.get(MIE), noto = await leggi('kv', 'shaMie');
      if (sha && sha !== noto) { const r = JSON.parse(await (await blob(sha)).text()); mie = unisci(mie, r); await scrivi('kv', 'mie', mie); await scrivi('kv', 'shaMie', sha); avvisa(); }
      if (sporco) {
        const inviato = JSON.stringify(mie); sporco = false;
        try { const r = await (await api('/contents/' + MIE, { method: 'PUT', body: JSON.stringify({ message: 'Aggiornamento dall’app', content: b64(inviato), ...(sha ? { sha } : {}) }) })).json(); await scrivi('kv', 'shaMie', r.content.sha); await scrivi('kv', 'sporco', sporco); }
        catch (e) { sporco = true; if ((e.codice === 409 || e.codice === 422) && prova < 3) continue; throw e; }
      }
      if (await catalogo(T)) avviso(); break;
    }
    ultimo = Date.now(); di('Tutto salvato'); copertine();
  } catch (e) { console.warn(e); di(e.codice === 401 ? 'La chiave non è più valida.' : e.codice === 403 ? 'GitHub ha rifiutato la richiesta. La chiave potrebbe non avere il permesso di scrittura.' : e.codice === 404 ? 'Archivio non trovato con questa chiave.' : 'Aggiornamento rimandato.', e.codice === 401 || e.codice === 404); }
}
/* scarica i file nuovi e li sostituisce insieme, solo quando sono arrivati tutti */
async function catalogo(T, passo) {
  const L = [...T].filter(([p]) => /^dati\/.+\.json$/.test(p)), nuovi = []; let prima = true, fatti = 0;
  const manca = []; for (const [p, sha] of L) { const h = await leggi('file', p); if (h) prima = false; if (h?.sha !== sha) manca.push([p, sha]); }
  const c = [...manca]; await Promise.all(Array.from({ length: 5 }, async () => { while (c.length) { const [p, sha] = c.shift(), b = await blob(sha); JSON.parse(await b.text()); nuovi.push([p, { sha, blob: b }]); passo?.(++fatti, manca.length); } }));
  if (nuovi.length) await tx('file', 'readwrite', o => { for (const [p, x] of nuovi) o.put(x, p); });
  await scrivi('kv', 'fogli', [...T].filter(([p]) => /^dati\/c\d+\.webp$/.test(p)));
  return !prima && nuovi.length > 0;
}
/* Copertine, un foglio alla volta: prima quelli che servono, poi gli altri per l'uso senza rete */
const css = document.createElement('style'); document.head.append(css); const visti = new Set, inArrivo = new Map;
const regola = (n, b) => { if (visti.has(n)) return; visti.add(n); css.append(`.cv.s${n}{background-image:url(${URL.createObjectURL(new Blob([b], { type: 'image/webp' }))})}`); };
function prendi(p, sha) { if (!inArrivo.has(p)) inArrivo.set(p, (async () => { const h = await leggi('file', p); if (h?.sha === sha) return h.blob; try { const b = await blob(sha); await scrivi('file', p, { sha, blob: b }); return b; } catch (e) { if (h) return h.blob; throw e; } })().finally(() => inArrivo.delete(p))); return inArrivo.get(p); }
const chiesti = new Set;
async function foglio(n) { if (chiesti.has(n)) return; chiesti.add(n); try { const x = (await leggi('kv', 'fogli') || []).find(([p]) => p === `dati/c${n}.webp`); if (x) regola(n, await prendi(...x)); else chiesti.delete(n); } catch { chiesti.delete(n); } }
let scarico = false; async function copertine() { if (scarico) return; scarico = true; try { for (const [p, sha] of await leggi('kv', 'fogli') || []) await prendi(p, sha); } catch { /* si riprova al prossimo giro */ } scarico = false; }

const di = (t, err) => { stato = t; const e = $('stato'); if (e) { e.textContent = t; $('richiave').hidden = !err; } };
function avviso() { if ($('nuovo')) return; const d = document.createElement('div'); d.id = 'nuovo'; d.setAttribute('role', 'status'); d.innerHTML = '<span>Ci sono contenuti aggiornati.</span><button type="button" class="b">Mostrali</button>'; d.lastChild.onclick = () => location.reload(); document.body.append(d); }
window.Avviso = avviso;

async function salvaDoc(c, id, v) { (mie[c] ||= {})[id] = { v: v === null ? null : JSON.parse(JSON.stringify(v)), t: Date.now() }; sporco = true; await tx('kv', 'readwrite', o => { o.put(mie, 'mie'); o.put(true, 'sporco'); }); avvisa(c); di('Salvato qui'); clearTimeout(tim); tim = setTimeout(sincronizza, 1500); }
const nuovoId = () => crypto.randomUUID().slice(0, 13);
const db = { collection: c => ({ onSnapshot(f) { ascolta.push([c, f]); queueMicrotask(() => f(foto(c))); return () => { ascolta = ascolta.filter(x => x[1] !== f); }; }, doc: id => ({ set: v => salvaDoc(c, id, v), delete: () => salvaDoc(c, id, null) }), add: v => salvaDoc(c, nuovoId(), v) }) };
const downloads = { async save({ filename, data }) { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); } };
window.claude = { use: async n => ({ db, downloads })[n] || null };
window.Archivio = { foglio, tieni: (k, v) => scrivi('kv', 'app.' + k, v), tenuto: k => leggi('kv', 'app.' + k), async json(n) { const x = await leggi('file', 'dati/' + n); if (!x) throw Error(n); return JSON.parse(await x.blob.text()); } };

/* Avvio */
const avvia = () => { document.body.classList.remove('chiuso'); $('ingresso').hidden = true; const s = document.createElement('script'); s.src = 'app.js'; document.body.append(s); };
async function esci() { if (sporco && navigator.onLine) await sincronizza(); (await bd)?.close(); await new Promise(s => { const r = indexedDB.deleteDatabase('libri-letti'); r.onsuccess = r.onerror = r.onblocked = s; }); try { localStorage.removeItem('bozze'); sessionStorage.setItem('libri-letti-uscita', '1'); } catch { /* memoria non disponibile */ } location.reload(); }
/* Un altro dispositivo si collega con un codice QR. La chiave viaggia dopo il cancelletto, che il browser non invia a nessun server. */
const codice = () => btoa(JSON.stringify([chiave, repo])).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const daLink = () => { const m = /^#(apri|icona)=([\w-]+)$/.exec(location.hash); if (!m) return null; history.replaceState(null, '', location.pathname); try { const [k, r] = JSON.parse(atob(m[2].replace(/-/g, '+').replace(/_/g, '/'))); return { k: String(k), r: String(r), icona: m[1] === 'icona' }; } catch { return null; } };
/* L'icona dell'app installata porta con sé il collegamento con la chiave. Se il browser svuota la memoria, all'apertura successiva l'app si riprende tutto da sola.
   Finché la chiave manca non si dichiara nessuna scheda di installazione, così un'app già installata non perde la sua. */
async function icona() {
  try {
    const B = new URL('./', location).href.split(/[?#]/)[0], m = await (await fetch('manifest.webmanifest')).json(), l = document.querySelector('link[rel=manifest]') || document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'manifest' }));
    m.id = new URL(m.id, B).href; m.scope = B; m.start_url = B + '#icona=' + codice(); for (const i of m.icons) i.src = new URL(i.src, B).href; for (const c of m.shortcuts || []) c.url = new URL(c.url, B).href;
    const v = l.href; l.href = URL.createObjectURL(new Blob([JSON.stringify(m)], { type: 'application/manifest+json' })); if (v.startsWith('blob:')) URL.revokeObjectURL(v);
  } catch (e) { console.warn(e); }
}
async function altro() {
  if (!window.qrcode) await new Promise((s, n) => { const e = document.createElement('script'); e.src = 'lib/qr.js'; e.onload = s; e.onerror = n; document.head.append(e); });
  const q = qrcode(0, 'L'); q.addData(location.origin + location.pathname + '#apri=' + codice()); q.make();
  const n = q.getModuleCount(); let p = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) p += `M${x + 4} ${y + 4}h1v1h-1z`;
  const d = $('qr'); d.innerHTML = `<h2>Collega il telefono</h2><p>Inquadra il codice con la fotocamera del telefono e apri il link. L’app si apre già con i tuoi dati.</p><svg viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="Codice QR" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 8}v${n + 8}H0z"/><path fill="#000" d="${p}"/></svg><p class="m">Il codice contiene la tua chiave. Non fotografarlo e non condividerlo.</p><form method="dialog"><button class="b p">Chiudi</button></form>`; d.onclose = () => { d.innerHTML = ''; }; d.showModal();
}
function ingresso(err) {
  document.body.classList.add('chiuso'); $('ingresso').hidden = false; const m = $('imsg'); m.textContent = err || '';
  $('iform').onsubmit = async e => {
    e.preventDefault(); const b = $('ib'); b.disabled = true; chiave = $('ik').value.trim(); repo = $('ir').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$|\/$/g, '');
    try {
      m.textContent = 'Apro l’archivio…'; const T = await albero(); if (!BASE.every(f => T.has('dati/' + f))) throw Error('vuoto');
      await catalogo(T, (n, t) => { m.textContent = `Scarico i dati, ${n} di ${t}`; });
      await tx('kv', 'readwrite', o => { o.put(chiave, 'chiave'); o.put(repo, 'repo'); }); $('ik').value = ''; navigator.storage?.persist?.().catch(() => {}); icona(); avvia(); sincronizza();
    } catch (x) { m.textContent = x.codice === 401 ? 'GitHub non riconosce questa chiave.' : x.codice === 404 || x.codice === 403 ? 'La chiave non apre questo archivio. Controlla il nome e i permessi.' : x.message === 'vuoto' || x.codice === 409 ? 'L’archivio non contiene ancora i dati.' : 'Non riesco a collegarmi a GitHub. Controlla la rete.'; }
    b.disabled = false;
  };
}
(async () => {
  try { [chiave, repo, mie, sporco] = await Promise.all(['chiave', 'repo', 'mie', 'sporco'].map(k => leggi('kv', k))); } catch { return ingresso('Questo browser non permette di conservare i dati. Prova fuori dalla navigazione privata.'); }
  mie ||= {}; sporco = !!sporco; $('esci').onclick = () => { const b = $('esci'); if (b.dataset.si) return esci(); b.dataset.si = 1; b.textContent = 'Conferma, togli i dati da qui'; setTimeout(() => { delete b.dataset.si; b.textContent = 'Esci'; }, 5000); };
  $('ora').onclick = sincronizza; $('richiave').onclick = () => ingresso('Inserisci una chiave nuova. Le modifiche non ancora inviate restano salvate.');
  $('altro').onclick = altro; addEventListener('hashchange', () => { if (location.hash.startsWith('#apri=')) location.reload(); else if (location.hash.startsWith('#icona=')) history.replaceState(null, '', location.pathname); });
  const l = daLink();
  if (chiave && await leggi('file', 'dati/letture.json')) { if (l && !l.icona && l.k !== chiave) { chiave = l.k; repo = l.r; await scrivi('kv', 'chiave', chiave); await scrivi('kv', 'repo', repo); } icona(); avvia(); sincronizza(); }
  else { let u = ''; try { if (sessionStorage.getItem('libri-letti-uscita')) u = 'Sei uscito. Se l’app è installata su questo dispositivo, disinstallala, perché la sua icona conserva la chiave.'; sessionStorage.removeItem('libri-letti-uscita'); } catch { /* memoria non disponibile */ } ingresso(u); if (l) { $('ik').value = l.k; $('ir').value = l.r; $('iform').requestSubmit(); } }
  const torna = () => { if (chiave && document.visibilityState === 'visible' && (sporco || Date.now() - ultimo > 6e4)) sincronizza(); };
  addEventListener('visibilitychange', torna); addEventListener('online', torna);
})();
}
