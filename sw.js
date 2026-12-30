/* FinanTrack Service Worker v2
   - Cachea todo para funcionar sin internet
   - RED DE SEGURIDAD: si la app abre y la pagina no se encuentra en red,
     la sirve desde la cache (evita el error 404 al abrir la app instalada) */
const CACHE = "finantrack-v2";
const ARCHIVOS = [
  "./index.html",
  "./finanzas.css",
  "./finanzas.js",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", e => {
  // 1) Navegaciones (abrir la app): red primero, cache como respaldo anti-404
  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request)
        .then(resp => {
          const copia = resp.clone();
          caches.open(CACHE).then(c => c.put("./index.html", copia));
          return resp;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }
  // 2) Resto de archivos: cache primero, luego red
  e.respondWith(
    caches.match(e.request).then(resp => resp || fetch(e.request))
  );
});
