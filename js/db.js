/* ============================================================
   KAIROS — couche de mémoire locale (IndexedDB)
   3 magasins : taches / coins / reglages
   Aucune dépendance. Exposé en global sous window.KairosDB.

   LOCAL-FIRST : toute écriture attend la confirmation de la
   transaction (tx.oncomplete) — une tâche confirmée est
   réellement sur le disque, jamais seulement en mémoire.

   DÉGRADATION : si IndexedDB est indisponible (navigation privée,
   stockage refusé), toutes les fonctions échouent proprement et
   l'app continue de tourner comme une maquette, sans mémoire.
   ============================================================ */
(function () {
  'use strict';

  const DB_NOM = 'kairos-db';
  const DB_VERSION = 1;
  let promesseDB = null;
  let disponible = true;

  function ouvrir() {
    if (promesseDB) return promesseDB;
    promesseDB = new Promise((resoudre, rejeter) => {
      if (typeof indexedDB === 'undefined') {
        disponible = false;
        return rejeter(new Error('IndexedDB indisponible'));
      }
      const req = indexedDB.open(DB_NOM, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('taches')) {
          const s = db.createObjectStore('taches', { keyPath: 'id' });
          s.createIndex('par-statut', 'statut', { unique: false });
          s.createIndex('par-rang', 'rang', { unique: false });
        }
        if (!db.objectStoreNames.contains('coins')) {
          db.createObjectStore('coins', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('reglages')) {
          db.createObjectStore('reglages', { keyPath: 'cle' });
        }
      };
      req.onsuccess = () => resoudre(req.result);
      req.onerror = () => { disponible = false; rejeter(req.error); };
      req.onblocked = () => rejeter(new Error('base bloquée par un autre onglet'));
    });
    return promesseDB;
  }

  function promettre(requete) {
    return new Promise((resoudre, rejeter) => {
      requete.onsuccess = () => resoudre(requete.result);
      requete.onerror = () => rejeter(requete.error);
    });
  }

  /* Une transaction, un ou plusieurs magasins. En écriture, on attend le
     commit réel : sans ça, « enregistré » ne voudrait rien dire. */
  async function transaction(magasins, mode, fn) {
    const db = await ouvrir();
    const tx = db.transaction(magasins, mode);
    const acces = {};
    (Array.isArray(magasins) ? magasins : [magasins]).forEach(n => { acces[n] = tx.objectStore(n); });
    const resultat = await fn(acces);
    if (mode === 'readwrite') {
      await new Promise((resoudre, rejeter) => {
        tx.oncomplete = resoudre;
        tx.onerror = () => rejeter(tx.error);
        tx.onabort = () => rejeter(tx.error);
      });
    }
    return resultat;
  }

  /* ---------- réglages ---------- */
  async function lireReglage(cle, defaut = null) {
    const ligne = await transaction('reglages', 'readonly', s => promettre(s.reglages.get(cle)));
    return ligne === undefined ? defaut : ligne.valeur;
  }
  const ecrireReglage = (cle, valeur) =>
    transaction('reglages', 'readwrite', s => promettre(s.reglages.put({ cle, valeur })));

  /* ---------- lecture complète au démarrage ----------
     Renvoie null si la base n'a jamais été amorcée : c'est le signal
     qui autorise semer() à poser le jeu de départ, et lui seul. */
  async function charger() {
    const db = await ouvrir();
    const tx = db.transaction(['taches', 'coins', 'reglages'], 'readonly');
    const [taches, coins, reglages] = await Promise.all([
      promettre(tx.objectStore('taches').getAll()),
      promettre(tx.objectStore('coins').getAll()),
      promettre(tx.objectStore('reglages').getAll()),
    ]);
    const r = {};
    reglages.forEach(l => { r[l.cle] = l.valeur; });
    if (!r['amorce-faite']) return null;
    return {
      taches,
      /* l'ordre des coins est l'ordre des anneaux : il doit survivre */
      coins: coins.slice().sort((a, b) => (a.pos || 0) - (b.pos || 0)).map(c => ({
        id: c.id, nom: c.nom, encre: c.encre,
      })),
      theme: r.theme || null,
      seq: r.seq || null,
      derniereSauvegarde: r['derniere-sauvegarde'] || null,
    };
  }

  /* ---------- écriture complète ----------
     Remplacement intégral plutôt qu'un calcul de différences : à l'échelle
     d'une liste de tâches personnelle, c'est instantané et sans angle mort
     (une suppression ne peut pas être oubliée). */
  async function enregistrer(taches, coins, reglages) {
    await transaction(['taches', 'coins', 'reglages'], 'readwrite', async s => {
      s.taches.clear();
      taches.forEach(t => s.taches.put(t));
      s.coins.clear();
      coins.forEach((c, i) => s.coins.put({ id: c.id, nom: c.nom, encre: c.encre, pos: i }));
      Object.keys(reglages || {}).forEach(cle => s.reglages.put({ cle, valeur: reglages[cle] }));
      s.reglages.put({ cle: 'derniere-sauvegarde', valeur: Date.now() });
    });
  }

  /* ---------- entretien ---------- */
  const marquerAmorce = () => ecrireReglage('amorce-faite', true);

  async function compter() {
    const db = await ouvrir();
    const tx = db.transaction(['taches', 'coins'], 'readonly');
    const [taches, coins] = await Promise.all([
      promettre(tx.objectStore('taches').count()),
      promettre(tx.objectStore('coins').count()),
    ]);
    return { taches, coins };
  }

  /* Efface tout et rouvre la porte à semer(). Réservé à une remise à zéro
     explicite — jamais appelé automatiquement. */
  async function toutEffacer() {
    await transaction(['taches', 'coins', 'reglages'], 'readwrite', s => {
      s.taches.clear(); s.coins.clear(); s.reglages.clear();
    });
  }

  window.KairosDB = {
    charger, enregistrer, marquerAmorce, compter, toutEffacer,
    lireReglage, ecrireReglage,
    estDisponible: () => disponible,
  };
})();
