'use strict';
/* Conserva la sola app. I dati personali stanno in IndexedDB e non passano da qui. */
const C = 'libri-letti-9505e4a3a5', FILE = ["./", "app.js", "archivio.js", "installa.js", "manifest.webmanifest", "lib/sql-asm.js", "lib/xlsx.js", "lib/qr.js", "font/figtree.woff2", "font/literata.woff2", "icone/icona-192.png", "icone/icona-180.png"], BASE = new URL('./', location).href;
addEventListener('install', e => e.waitUntil((async () => { await (await caches.open(C)).addAll(FILE.map(f => new Request(new URL(f, BASE), { cache: 'no-cache' }))); await skipWaiting(); })()));
addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('libri-letti-') && k !== C) await caches.delete(k); await clients.claim(); })()));
addEventListener('fetch', e => {
  const r = e.request, u = r.url.split(/[?#]/)[0]; if (r.method !== 'GET' || !u.startsWith(BASE)) return;
  e.respondWith((async () => { const c = await caches.open(C); return await c.match(r.mode === 'navigate' ? BASE : u) || fetch(r); })());
});
