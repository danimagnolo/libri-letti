'use strict';
/* Installazione e uso senza rete */
{
const b = document.getElementById('inst'), ua = navigator.userAgent, app = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; let invito = null;
if (app) b.hidden = true;
const passi = /iPhone|iPad/.test(ua) ? 'Tocca Condividi e poi «Aggiungi alla schermata Home».' : /Android/.test(ua) ? 'Apri il menu del browser con i tre puntini e scegli «Installa app» oppure «Aggiungi a schermata Home».' : 'Cerca l’icona di installazione a destra nella barra degli indirizzi di Chrome o di Edge.';
b.onclick = async () => { if (invito) { const i = invito; invito = null; i.prompt(); if ((await i.userChoice).outcome === 'accepted') b.hidden = true; return; } const p = document.getElementById('ipassi'); p.textContent = passi; p.hidden = false; };
addEventListener('beforeinstallprompt', e => { e.preventDefault(); invito = e; }); addEventListener('appinstalled', () => { b.hidden = true; });
if ('serviceWorker' in navigator) { navigator.serviceWorker.register('sw.js').catch(e => console.warn(e)); const c = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (c) window.Avviso?.(); }); }
}
