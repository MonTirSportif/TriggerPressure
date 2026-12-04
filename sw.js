/* TriggerPressure : fonctionnement hors connexion (application installable).
   À chaque modification importante du site, augmenter VERSION pour que les téléphones récupèrent la nouvelle version. */
var VERSION = 'tp-2026-12-04g';
var PRECACHE = [
  "./",
  "index.html",
  "mentions-legales.html",
  "charte.html",
  "img/datatir-logo.svg",
  "img/datatir-logo-sombre.svg",
  "img/datatir-symbole.svg",
  "img/datatir-icone.svg",
  "css/site.css?v=1",
  "css/tp.css?v=13",
  "js/tp.js?v=1",
  "js/lecteur.js?v=27",
  "js/xlsx.mini.min.js",
  "manifest.webmanifest",
  "img/favicon.png?v=2",
  "img/icone-192.png",
  "img/icone-512.png",
  "docs/seance-simulation.xlsx",
  "fonts/inter-latin-500-normal.woff2",
  "fonts/inter-latin-600-normal.woff2",
  "fonts/barlow-condensed-latin-700-normal.woff2",
  "fonts/barlow-condensed-latin-600-normal.woff2",
  "fonts/inter-latin-400-normal.woff2"
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return Promise.all(PRECACHE.map(function (u) {
      return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('tp-') === 0 && k !== VERSION; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function fromCache(req) {
  return caches.match(req).then(function (r) { return r || caches.match(req, { ignoreSearch: true }); });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return; /* Google, YouTube… : jamais interceptés */

  /* Pages : réseau d'abord (pour avoir la dernière version), sinon la copie enregistrée */
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (res) {
      if (res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () {
      return fromCache(req).then(function (r) { return r || caches.match('index.html'); });
    }));
    return;
  }

  /* Fichiers (CSS, JS, images, polices) : la copie enregistrée tout de suite, mise à jour en arrière-plan */
  if (/\.(pdf|mp4)$/i.test(url.pathname)) return; /* gros documents : pas enregistrés */
  /* Une adresse exacte déjà enregistrée sert tout de suite. Une nouvelle adresse (ex. site.css?v=nouvelle)
     passe par le réseau : changer le ?v= d'un fichier le met donc à jour immédiatement. */
  e.respondWith(caches.match(req).then(function (cached) {
    var net = fetch(req).then(function (res) {
      if (res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
      return res;
    });
    if (cached) { net.catch(function () {}); return cached; }
    return net.catch(function () { return caches.match(req, { ignoreSearch: true }); });
  }));
});
