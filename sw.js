// Dekrypterer sidene i nettleseren etter at riktig passord er skrevet inn.
const TYPER = {html:'text/html; charset=utf-8', webp:'image/webp', png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg',
  svg:'image/svg+xml', gif:'image/gif', pdf:'application/pdf', mp4:'video/mp4', mp3:'audio/mpeg', css:'text/css',
  js:'text/javascript', json:'application/json',
  docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'};
const OPEN = new Set(['/', '/index.html', '/404.html', '/sw.js', '/krypto.json', '/sjekk.enc', '/CNAME']);
const CSS_FIKS = '<style>figure img{height:auto}</style>';
let nokkel = null;

function db() { return new Promise((ok, feil) => { const r = indexedDB.open('palt', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => ok(r.result); r.onerror = feil; }); }
async function hent() { if (nokkel) return nokkel; const d = await db();
  return new Promise(ok => { const q = d.transaction('k').objectStore('k').get('n'); q.onsuccess = () => { nokkel = q.result || null; ok(nokkel); }; q.onerror = () => ok(null); }); }
async function lagre(k) { nokkel = k; const d = await db();
  return new Promise(ok => { const t = d.transaction('k', 'readwrite'); t.objectStore('k').put(k, 'n'); t.oncomplete = ok; }); }

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => { if (e.data && e.data.nokkel) e.waitUntil(lagre(e.data.nokkel).then(() => e.source && e.source.postMessage({klar: true}))); });

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  let p = decodeURIComponent(u.pathname);
  if (p.endsWith('.enc') || ['/sw.js', '/krypto.json', '/CNAME'].includes(p)) return;
  e.respondWith((async () => {
    const k = await hent();
    if (!k) return fetch('/index.html', {cache: 'no-store'});
    if (p.endsWith('/')) p += 'index.html';
    let svar = await fetch(p + '.enc');
    if (!svar.ok && !/\.[a-z0-9]+$/i.test(p)) { p += '/index.html'; svar = await fetch(p + '.enc'); }
    if (!svar.ok) return new Response('Finnes ikke', {status: 404});
    const b = new Uint8Array(await svar.arrayBuffer());
    try {
      const klar = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b.slice(0, 12)}, k, b.slice(12));
      const ext = (p.split('.').pop() || '').toLowerCase();
      const ct = TYPER[ext] || 'application/octet-stream';
      if (ext === 'html') {
        const tekst = new TextDecoder().decode(klar);
        return new Response(tekst.replace('</head>', CSS_FIKS + '</head>'), {headers: {'Content-Type': ct}});
      }
      return new Response(klar, {headers: {'Content-Type': ct}});
    } catch (_) { return fetch('/index.html', {cache: 'no-store'}); }
  })());
});
