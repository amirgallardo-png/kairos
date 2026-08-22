/* ============================================================
   KAIROS — service worker
   Met l'app en cache pour qu'elle s'ouvre instantanément et
   fonctionne HORS LIGNE. Les tâches, elles, vivent en IndexedDB
   et n'ont jamais besoin du réseau. La sauvegarde Drive (étape 4)
   passera toujours par le réseau : ses requêtes ne sont jamais
   interceptées ici.

   POUR LIVRER UNE MISE À JOUR : incrémenter VERSION (kairos-v2,
   v3…). Les anciens caches sont purgés à l'activation, et le
   nouveau service worker prend la main immédiatement — l'app se
   rafraîchit sans que l'utilisateur ait à vider quoi que ce soit.
   ============================================================ */
const VERSION = 'kairos-v2';

const RESSOURCES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './js/db.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './fonts/kairos-fonts.css',
  './fonts/bricolagegrotesque-1.woff2',
  './fonts/bricolagegrotesque-2.woff2',
  './fonts/bricolagegrotesque-3.woff2',
  './fonts/instrumentsans-1.woff2',
  './fonts/instrumentsans-2.woff2',
  './fonts/spacemono-1.woff2',
  './fonts/spacemono-2.woff2',
  './fonts/spacemono-3.woff2',
  './fonts/spacemono-4.woff2',
  './fonts/spacemono-5.woff2',
  './fonts/spacemono-6.woff2',
];

self.addEventListener('install', e => {
  /* Chaque ressource est mise en cache séparément : un seul fichier
     manquant ne doit pas faire échouer toute l'installation. */
  e.waitUntil(
    caches.open(VERSION).then(cache =>
      Promise.all(RESSOURCES.map(url =>
        cache.add(url).catch(err => console.warn('Kairos SW : ' + url + ' non mis en cache', err))
      ))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(cles => Promise.all(cles.filter(c => c !== VERSION).map(c => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;                 // sauvegarde Drive → réseau direct
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;             // tout service tiers → réseau direct

  /* La page elle-même : réseau d'abord, cache en secours. Ainsi une mise
     à jour est visible dès la première ouverture en ligne, et l'app
     s'ouvre quand même dans le métro. */
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request)
        .then(res => {
          const copie = res.clone();
          caches.open(VERSION).then(c => c.put(e.request, copie));
          return res;
        })
        .catch(() => caches.match(e.request).then(hit => hit || caches.match('./index.html')))
    );
    return;
  }

  /* Le reste (polices, icônes, scripts) : cache d'abord — c'est
     immuable dans une version donnée, et c'est ce qui rend
     l'ouverture instantanée. */
  e.respondWith(
    caches.match(e.request).then(hit =>
      hit || fetch(e.request).then(res => {
        if (res && res.status === 200) {
          const copie = res.clone();
          caches.open(VERSION).then(c => c.put(e.request, copie));
        }
        return res;
      })
    )
  );
});
