/* ============================================================
   KAIROS — sauvegarde vers Google Drive
   Envoie un instantané complet (tâches + coins) au pont Apps Script
   (apps-script/Code.gs), qui l'écrit dans TON Drive.

   LOCAL-FIRST : la sauvegarde n'est jamais bloquante. Les tâches
   vivent en IndexedDB ; l'envoi se fait en arrière-plan et un échec
   ne fait rien perdre — il sera réessayé au prochain passage.

   Aucune clé d'API ici, aucun serveur exposé : c'est le compte
   Google d'Amir qui écrit, via une URL que lui seul connaît.

   Ce fichier ne touche PAS au DOM : il ne fait que du réseau et du
   stockage. L'écran de réglages vit dans index.html.

   Réglages utilisés (magasin « reglages » d'IndexedDB) :
     pont-url        URL /exec du pont Apps Script
     sauvegarde-auto sauvegarde automatique activée ?
     derniere-drive  horodatage du dernier envoi réussi
   ============================================================ */
(function () {
  'use strict';

  /* L'URL doit venir de Google, et d'un déploiement d'application web.
     Refuser tout le reste évite d'envoyer ses tâches n'importe où sur
     une faute de frappe. */
  const FORME_URL = /^https:\/\/script\.google(?:usercontent)?\.com\/.+\/exec$/;

  let envoiEnCours = false;
  let minuteur = null;
  const auditeurs = [];

  const urlValide = url => FORME_URL.test(String(url || '').trim());

  function prevenir(etat, message, details) {
    auditeurs.forEach(fn => {
      try { fn({ etat, message, details: details || null }); }
      catch (e) { console.error('Kairos sync : auditeur en erreur', e); }
    });
  }

  const deuxCh = n => String(n).padStart(2, '0');
  function jourLocal(ts) {
    const d = new Date(ts || Date.now());
    return d.getFullYear() + '-' + deuxCh(d.getMonth() + 1) + '-' + deuxCh(d.getDate());
  }

  /* ---------- réglages ---------- */
  const lireUrl = () => KairosDB.lireReglage('pont-url', '');
  const lireAuto = () => KairosDB.lireReglage('sauvegarde-auto', false);
  const lireDerniere = () => KairosDB.lireReglage('derniere-drive', null);

  async function enregistrerUrl(url) {
    const propre = String(url || '').trim();
    if (!urlValide(propre)) {
      return { ok: false, erreur: "L'adresse doit venir de script.google.com et finir par /exec." };
    }
    const test = await testerPont(propre);
    if (!test.ok) return test;
    await KairosDB.ecrireReglage('pont-url', propre);
    return { ok: true };
  }

  async function definirAuto(actif) {
    await KairosDB.ecrireReglage('sauvegarde-auto', !!actif);
    return !!actif;
  }

  /* ---------- test du pont ---------- */
  async function testerPont(url) {
    if (!urlValide(url)) {
      return { ok: false, erreur: "L'adresse doit venir de script.google.com et finir par /exec." };
    }
    try {
      const res = await fetch(url, { method: 'GET', redirect: 'follow' });
      const out = await res.json();
      if (!out.ok || out.service !== 'kairos-bridge') {
        return { ok: false, erreur: "Cette adresse répond, mais ce n'est pas le pont Kairos." };
      }
      return { ok: true, version: out.version };
    } catch (e) {
      console.error('Kairos sync : test du pont', e);
      return { ok: false, erreur: "Pont injoignable. Vérifie l'adresse et le déploiement." };
    }
  }

  /* ---------- envoi ----------
     Pas d'en-tête Content-Type : la requête reste « simple » pour le
     navigateur, donc sans pré-vol CORS — qu'Apps Script ne sait pas
     traiter. Le script lit quand même le corps via e.postData.contents. */
  async function envoyer(url, instantane) {
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'follow',
      body: JSON.stringify({ jour: jourLocal(), instantane: instantane })
    });
    const out = await res.json();
    if (!out.ok) throw new Error(out.erreur || 'réponse invalide du pont');
    return out;
  }

  /* `fournirInstantane` est une fonction rendue par l'app : la sauvegarde
     lit l'état au moment de l'envoi, jamais une copie périmée. */
  let fournirInstantane = () => ({ taches: [], coins: [] });
  function brancher(fn) { fournirInstantane = fn; }

  async function sauvegarder(manuel) {
    if (envoiEnCours) return { ok: false, erreur: 'Envoi déjà en cours.' };

    const url = await lireUrl();
    if (!url) {
      if (manuel) prevenir('erreur', "Colle d'abord l'adresse du pont.");
      return { ok: false, erreur: "Aucun pont configuré." };
    }
    if (!manuel && !(await lireAuto())) return { ok: false, erreur: 'Sauvegarde automatique désactivée.' };
    if (!navigator.onLine) {
      prevenir('attente', 'Hors connexion — envoi au retour du réseau.');
      return { ok: false, erreur: 'Hors connexion.' };
    }

    envoiEnCours = true;
    prevenir('envoi', 'Envoi vers Drive…');
    try {
      const out = await envoyer(url, fournirInstantane());
      await KairosDB.ecrireReglage('derniere-drive', Date.now());
      prevenir('ok', 'Sauvegardé sur Drive ✓', out);
      return { ok: true, details: out };
    } catch (e) {
      console.error('Kairos sync : envoi', e);
      prevenir('erreur', "L'envoi a échoué. Tes tâches restent sur l'appareil.");
      return { ok: false, erreur: String(e.message || e) };
    } finally {
      envoiEnCours = false;
    }
  }

  /* ---------- restauration ----------
     Ne touche à rien : rend l'instantané et laisse l'app décider.
     C'est elle qui demandera confirmation avant d'écraser. */
  async function lireDepuisDrive() {
    const url = await lireUrl();
    if (!url) return { ok: false, erreur: 'Aucun pont configuré.' };
    if (!navigator.onLine) return { ok: false, erreur: 'Hors connexion.' };
    try {
      const res = await fetch(url + '?action=lire', { method: 'GET', redirect: 'follow' });
      const out = await res.json();
      if (!out.ok) return { ok: false, erreur: out.erreur || 'Lecture impossible.' };
      const i = out.instantane;
      if (!i || !Array.isArray(i.taches) || !Array.isArray(i.coins)) {
        return { ok: false, erreur: 'La sauvegarde trouvée est illisible.' };
      }
      return { ok: true, instantane: i, modifie: out.modifie || null };
    } catch (e) {
      console.error('Kairos sync : lecture', e);
      return { ok: false, erreur: 'Pont injoignable.' };
    }
  }

  /* Sauvegarde différée : dix gestes rapprochés ne déclenchent qu'un envoi. */
  function planifier(delai) {
    clearTimeout(minuteur);
    minuteur = setTimeout(() => sauvegarder(false), delai || 4000);
  }

  addEventListener('online', () => planifier(1500));

  window.KairosSync = {
    brancher, sauvegarder, planifier, lireDepuisDrive,
    testerPont, enregistrerUrl, definirAuto,
    lireUrl, lireAuto, lireDerniere, urlValide, jourLocal,
    surEtat: fn => { auditeurs.push(fn); },
  };
})();
