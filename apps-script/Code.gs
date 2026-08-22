/**
 * KAIROS — Pont de sauvegarde vers Google Drive
 *
 * Reçoit un instantané complet (tâches + coins) et l'écrit dans
 *   Mon Drive / Kairos / kairos-AAAA-MM-JJ.json   (un par jour, remplacé)
 *   Mon Drive / Kairos / kairos-dernier.json      (toujours le plus récent)
 *
 * Le fichier « dernier » est celui que l'app relit pour restaurer.
 * Les fichiers datés forment l'historique : si une manipulation
 * malheureuse efface des tâches, la version de la veille est intacte.
 *
 * DÉPLOIEMENT (à faire une seule fois) :
 *   1. script.google.com → Nouveau projet → coller ce code
 *   2. Déployer → Nouveau déploiement → type « Application Web »
 *   3. Exécuter en tant que : Moi
 *   4. Qui a accès : Tout le monde
 *   5. Copier l'URL qui finit par /exec, la coller dans Kairos
 *
 * « Tout le monde » ne veut pas dire que vos tâches sont publiques :
 * l'URL est secrète et imprévisible, et le script n'écrit que dans
 * VOTRE Drive. Personne ne peut lire vos données sans cette URL.
 *
 * Ce fichier ne fait pas partie de l'app : il vit chez Google.
 */

const DOSSIER_RACINE = 'Kairos';
const FICHIER_DERNIER = 'kairos-dernier.json';

/* ---------- écriture d'un instantané ---------- */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return reponse({ ok: false, erreur: 'Requête vide' });
    }
    const recu = JSON.parse(e.postData.contents);

    if (!recu.instantane || typeof recu.instantane !== 'object') {
      return reponse({ ok: false, erreur: 'Instantané manquant' });
    }
    if (!Array.isArray(recu.instantane.taches) || !Array.isArray(recu.instantane.coins)) {
      return reponse({ ok: false, erreur: 'Instantané mal formé' });
    }

    // on n'accepte qu'une date propre dans un nom de fichier
    const jour = String(recu.jour || '').replace(/[^0-9\-]/g, '') || dateDuJour();
    const contenu = JSON.stringify(recu.instantane);

    const dossier = dossierOuCreer(DriveApp.getRootFolder(), DOSSIER_RACINE);
    const idJour = ecrireFichier(dossier, 'kairos-' + jour + '.json', contenu);
    const idDernier = ecrireFichier(dossier, FICHIER_DERNIER, contenu);

    return reponse({
      ok: true,
      id: idDernier,
      idDuJour: idJour,
      taches: recu.instantane.taches.length,
      coins: recu.instantane.coins.length,
      octets: contenu.length
    });

  } catch (err) {
    return reponse({ ok: false, erreur: String(err) });
  }
}

/* ---------- test du pont, et relecture pour restaurer ---------- */
function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || '';

    if (action === 'lire') {
      const dossier = dossierOuCreer(DriveApp.getRootFolder(), DOSSIER_RACINE);
      const trouves = dossier.getFilesByName(FICHIER_DERNIER);
      if (!trouves.hasNext()) {
        return reponse({ ok: false, erreur: 'Aucune sauvegarde sur ce Drive' });
      }
      const fichier = trouves.next();
      return reponse({
        ok: true,
        instantane: JSON.parse(fichier.getBlob().getDataAsString()),
        modifie: fichier.getLastUpdated().getTime()
      });
    }

    // sans action : simple test de disponibilité, utilisable dans un navigateur
    return reponse({ ok: true, service: 'kairos-bridge', version: 1 });

  } catch (err) {
    return reponse({ ok: false, erreur: String(err) });
  }
}

/* ---------- utilitaires ---------- */

/* Remplace le contenu si le fichier existe déjà, plutôt que d'accumuler
   des doublons « kairos-dernier (1).json », « (2) »… */
function ecrireFichier(dossier, nom, contenu) {
  const propre = String(nom).replace(/[\\\/:*?"<>|]/g, '-');
  const existants = dossier.getFilesByName(propre);
  if (existants.hasNext()) {
    const f = existants.next();
    f.setContent(contenu);
    return f.getId();
  }
  return dossier.createFile(propre, contenu, MimeType.PLAIN_TEXT).getId();
}

function dossierOuCreer(parent, nom) {
  const it = parent.getFoldersByName(nom);
  return it.hasNext() ? it.next() : parent.createFolder(nom);
}

function dateDuJour() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function reponse(objet) {
  return ContentService.createTextOutput(JSON.stringify(objet))
    .setMimeType(ContentService.MimeType.JSON);
}
