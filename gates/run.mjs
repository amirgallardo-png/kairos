#!/usr/bin/env node
/**
 * KAIROS — batterie de gates.
 * Usage : npm run gates   (ou : node gates/run.mjs)
 * Sortie : 0 si tout passe, 1 sinon.
 *
 * Le fichier extrait le bloc de fonctions pures d'index.html
 * (entre <<PURE_START>> et <<PURE_END>>) et le teste isolément,
 * sans DOM, sans navigateur.
 *
 * Le dernier gate — CONTRAT DOM — fige la liste des id, des
 * attributs data-* et des classes dont le JS dépend. Il échoue
 * si un seul disparaît : c'est le garde-fou de l'étape visuelle.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let passes = 0, echecs = 0;
const details = [];

function gate(nom, fn) {
  try {
    const info = fn();
    passes++;
    details.push(`  \x1b[32m✓\x1b[0m ${nom}${info ? ` \x1b[2m— ${info}\x1b[0m` : ''}`);
  } catch (e) {
    echecs++;
    details.push(`  \x1b[31m✗\x1b[0m ${nom}\n      \x1b[31m${e.message}\x1b[0m`);
  }
}
function section(titre) {
  details.push(`\n\x1b[1m\x1b[36m── ${titre} ${'─'.repeat(Math.max(0, 58 - titre.length))}\x1b[0m`);
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const eq = (a, b, msg) => assert(a === b, `${msg} — attendu ${JSON.stringify(b)}, obtenu ${JSON.stringify(a)}`);
const proche = (a, b, tol, msg) =>
  assert(Math.abs(a - b) <= tol, `${msg} — attendu ~${b} (±${tol}), obtenu ${a}`);

/* ═══════════════════════════════════════════════════════════════
   0. Extraction et évaluation du bloc pur
   ═══════════════════════════════════════════════════════════════ */
const HTML = readFileSync(join(RACINE, 'index.html'), 'utf8');

section('Extraction du bloc pur');

let BLOC = '';
gate('les marqueurs <<PURE_START>> / <<PURE_END>> sont présents et uniques', () => {
  const debuts = HTML.split('<<PURE_START>>').length - 1;
  const fins = HTML.split('<<PURE_END>>').length - 1;
  eq(debuts, 1, 'nombre de <<PURE_START>>');
  eq(fins, 1, 'nombre de <<PURE_END>>');
  const i = HTML.indexOf('<<PURE_START>>');
  const j = HTML.indexOf('<<PURE_END>>');
  assert(j > i, '<<PURE_END>> doit venir après <<PURE_START>>');
  BLOC = HTML.slice(HTML.indexOf('\n', i) + 1, HTML.lastIndexOf('\n', j));
  assert(BLOC.length > 5000, `bloc trop court (${BLOC.length} caractères)`);
  return `${BLOC.split('\n').length} lignes, ${BLOC.length} caractères`;
});

gate('le bloc pur ne touche ni au DOM ni au stockage', () => {
  const interdits = [
    'document.', 'window.', 'localStorage', 'sessionStorage',
    'indexedDB', 'fetch(', 'getElementById', 'querySelector',
  ];
  const trouves = interdits.filter(m => BLOC.includes(m));
  assert(trouves.length === 0, `références interdites : ${trouves.join(', ')}`);
  return `${interdits.length} motifs vérifiés`;
});

let API = null;
gate('le bloc pur s\'évalue sans erreur et expose ses fonctions', () => {
  /* déclarations de premier niveau uniquement (colonne 0) :
     les variables locales sont indentées, donc exclues */
  const noms = [...new Set(
    [...BLOC.matchAll(/^(?:function\s+([A-Za-z_$][\w$]*)|const\s+([A-Za-z_$][\w$]*)\s*=)/gm)]
      .map(m => m[1] || m[2])
  )];
  assert(noms.length > 30, `trop peu de déclarations trouvées (${noms.length})`);
  API = new Function(`${BLOC}\n;return {${noms.join(',')}};`)();
  const manquants = noms.filter(n => API[n] === undefined);
  assert(manquants.length === 0, `non exposés : ${manquants.join(', ')}`);
  return `${noms.length} déclarations`;
});

if (!API) {
  console.log(details.join('\n'));
  console.log('\n\x1b[31mGATES INTERROMPUES — le bloc pur n\'a pas pu être chargé.\x1b[0m');
  process.exit(1);
}

const {
  slug, deuxCh, debutDeJour, JOUR_MS,
  coinsDe, coinPrincipal, dansCoin, basculerCoin, promouvoirCoin,
  calculerPoussiere, niveauPoussiere, etatFraicheur, peutRepousser, formaterDuree,
  versChampDate, versChampHeure, depuisChamps, horizonDepuisDate, grouperParDate,
  ordonner, deplacer, calculerRangs, instantane, empiler, depiler,
  ENCRES_NOMS, encresLibres, encreProposee, idUnique, creerCoin, renommerCoin,
  teindreCoin, supprimerCoin, deplacerCoin, retirerCoinDesTaches,
  compterDansCoin, orphelinsSiSuppression,
  poidsTache, pointCercle, n3, versRVB, melanger, arcAnnulaire, configCadran, construireAnneaux,
  analyserCapture, placeParCoin, topOubliees, fluxJournalier, seqDepuis,
} = API;

/* Horloge figée : 15 juin 2026, midi, heure locale.
   Tout le reste des tests en dérive — aucune dépendance à la date réelle. */
const MAINTENANT = new Date(2026, 5, 15, 12, 0, 0, 0).getTime();
const BASE = debutDeJour(MAINTENANT);

const T = (o = {}) => Object.assign({
  id: 't1', rang: 10, coins: [], titre: 'une tâche', statut: 'actif',
  cree: MAINTENANT, prevue: null, horizon: 'unjour', priorite: 'moyenne',
  dureeEstimee: null, reports: [], derniereTouche: MAINTENANT,
  engage: false, termine: null, parent: null,
}, o);

const COINS = () => [
  { id: 'maison', nom: 'Maison', encre: 'violet' },
  { id: 'sante', nom: 'Santé', encre: 'aqua' },
  { id: 'amis', nom: 'Amis & sorties', encre: 'soleil' },
];

/* ═══════════════════════════════════════════════════════════════
   1. Utilitaires de base
   ═══════════════════════════════════════════════════════════════ */
section('Utilitaires de base');

gate('slug retire les accents et la ponctuation', () => {
  eq(slug('Santé'), 'sante', 'Santé');
  eq(slug('Amis & sorties'), 'amis-sorties', 'Amis & sorties');
  eq(slug('Été 2026'), 'ete-2026', 'Été 2026');
  eq(slug('Papiers & argent'), 'papiers-argent', 'Papiers & argent');
});
gate('slug ne laisse jamais de tiret en bordure', () => {
  eq(slug('  Maison  '), 'maison', 'espaces autour');
  eq(slug('---test---'), 'test', 'tirets autour');
  eq(slug('!!!'), '', 'ponctuation seule');
  eq(slug(''), '', 'chaîne vide');
});
gate('deuxCh complète toujours sur deux chiffres', () => {
  eq(deuxCh(0), '00', '0');
  eq(deuxCh(5), '05', '5');
  eq(deuxCh(12), '12', '12');
});
gate('debutDeJour ramène à minuit et est idempotent', () => {
  const d = new Date(BASE);
  eq(d.getHours(), 0, 'heures');
  eq(d.getMinutes(), 0, 'minutes');
  eq(d.getSeconds(), 0, 'secondes');
  eq(d.getMilliseconds(), 0, 'millisecondes');
  assert(BASE <= MAINTENANT, 'minuit doit précéder midi');
  eq(debutDeJour(BASE), BASE, 'idempotence');
});
gate('formaterDuree lit en minutes et en heures', () => {
  eq(formaterDuree(null), null, 'null');
  eq(formaterDuree(0), '0min', '0');
  eq(formaterDuree(5), '5min', '5');
  eq(formaterDuree(59), '59min', '59');
  eq(formaterDuree(60), '1h', '60');
  eq(formaterDuree(61), '1h01', '61');
  eq(formaterDuree(90), '1h30', '90');
  eq(formaterDuree(120), '2h', '120');
  eq(formaterDuree(185), '3h05', '185');
});

/* ═══════════════════════════════════════════════════════════════
   2. Poussière — ce qu'on laisse traîner remonte
   ═══════════════════════════════════════════════════════════════ */
section('Poussière');

gate('une tâche non active ne prend jamais la poussière', () => {
  ['fini', 'envrac', 'abandon', 'decoupee'].forEach(s => {
    eq(calculerPoussiere(T({ statut: s, derniereTouche: MAINTENANT - 40 * JOUR_MS }), MAINTENANT), 0, s);
  });
});
gate('la poussière croît avec le temps', () => {
  const p0 = calculerPoussiere(T(), MAINTENANT);
  const p5 = calculerPoussiere(T({ derniereTouche: MAINTENANT - 5 * JOUR_MS }), MAINTENANT);
  const p20 = calculerPoussiere(T({ derniereTouche: MAINTENANT - 20 * JOUR_MS }), MAINTENANT);
  eq(p0, 0, 'touchée à l\'instant');
  assert(p5 > p0 && p20 > p5, `croissance rompue : ${p0} / ${p5} / ${p20}`);
  return `0j=${p0} · 5j=${p5} · 20j=${p20}`;
});
gate('la priorité pèse 3 / 2 / 1', () => {
  const dt = MAINTENANT - 10 * JOUR_MS;
  eq(calculerPoussiere(T({ derniereTouche: dt, priorite: 'basse' }), MAINTENANT), 10, 'basse');
  eq(calculerPoussiere(T({ derniereTouche: dt, priorite: 'moyenne' }), MAINTENANT), 20, 'moyenne');
  eq(calculerPoussiere(T({ derniereTouche: dt, priorite: 'haute' }), MAINTENANT), 30, 'haute');
});
gate('une priorité inconnue retombe sur le poids 1', () => {
  eq(calculerPoussiere(T({ derniereTouche: MAINTENANT - 10 * JOUR_MS, priorite: 'farfelue' }), MAINTENANT), 10, 'poids par défaut');
});
gate('le retard multiplie la poussière par 1,6', () => {
  const dt = MAINTENANT - 10 * JOUR_MS;
  const sans = calculerPoussiere(T({ derniereTouche: dt }), MAINTENANT);
  const avec = calculerPoussiere(T({ derniereTouche: dt, prevue: BASE - JOUR_MS }), MAINTENANT);
  eq(sans, 20, 'sans retard');
  eq(avec, 32, 'en retard');
});
gate('une échéance aujourd\'hui n\'est pas un retard', () => {
  const dt = MAINTENANT - 10 * JOUR_MS;
  eq(calculerPoussiere(T({ derniereTouche: dt, prevue: BASE }), MAINTENANT), 20, 'échéance à minuit aujourd\'hui');
  eq(calculerPoussiere(T({ derniereTouche: dt, prevue: BASE + 5 * JOUR_MS }), MAINTENANT), 20, 'échéance future');
});
gate('chaque report ajoute la moitié d\'une charge', () => {
  const dt = MAINTENANT - 10 * JOUR_MS;
  eq(calculerPoussiere(T({ derniereTouche: dt, reports: [] }), MAINTENANT), 20, '0 report');
  eq(calculerPoussiere(T({ derniereTouche: dt, reports: [1] }), MAINTENANT), 30, '1 report');
  eq(calculerPoussiere(T({ derniereTouche: dt, reports: [1, 2] }), MAINTENANT), 40, '2 reports');
});
gate('une tâche touchée dans le futur ne descend pas sous zéro', () => {
  eq(calculerPoussiere(T({ derniereTouche: MAINTENANT + 10 * JOUR_MS }), MAINTENANT), 0, 'plancher à 0');
});
gate('niveauPoussiere reste borné entre 0 et 1', () => {
  eq(niveauPoussiere(0), 0, 'p=0');
  eq(niveauPoussiere(13), 0.5, 'p=13 (moitié de 26)');
  eq(niveauPoussiere(26), 1, 'p=26');
  eq(niveauPoussiere(999), 1, 'plafond');
  eq(niveauPoussiere(-50), 0, 'plancher');
});
gate('etatFraicheur bascule à 8 puis à 18', () => {
  eq(etatFraicheur(0).cle, 'frais', 'p=0');
  eq(etatFraicheur(7.9).cle, 'frais', 'p=7,9');
  eq(etatFraicheur(8).cle, 'tiede', 'p=8');
  eq(etatFraicheur(17.9).cle, 'tiede', 'p=17,9');
  eq(etatFraicheur(18).cle, 'poussiere', 'p=18');
  eq(etatFraicheur(400).cle, 'poussiere', 'p=400');
});
gate('les crans de la jauge suivent les trois états', () => {
  eq(etatFraicheur(1).crans, 1, 'frais');
  eq(etatFraicheur(10).crans, 2, 'tiède');
  eq(etatFraicheur(30).crans, 3, 'poussiéreux');
  ['frais', 'tiede', 'poussiere'].forEach((c, i) => {
    assert(typeof etatFraicheur([1, 10, 30][i]).lib === 'string', `libellé manquant pour ${c}`);
  });
});
gate('peutRepousser bloque au troisième report', () => {
  eq(peutRepousser(T({ reports: [] })), true, '0 report');
  eq(peutRepousser(T({ reports: [1] })), true, '1 report');
  eq(peutRepousser(T({ reports: [1, 2] })), false, '2 reports');
  eq(peutRepousser(T({ reports: [1, 2, 3] })), false, '3 reports');
});
gate('peutRepousser tolère une tâche sans champ reports', () => {
  eq(peutRepousser({ reports: undefined }), true, 'reports absent');
});

/* ═══════════════════════════════════════════════════════════════
   3. Coins d'une tâche
   ═══════════════════════════════════════════════════════════════ */
section('Coins d\'une tâche');

gate('coinsDe renvoie toujours un tableau', () => {
  assert(Array.isArray(coinsDe({})), 'objet sans coins');
  eq(coinsDe({}).length, 0, 'longueur');
  assert(Array.isArray(coinsDe({ coins: null })), 'coins null');
  eq(coinsDe({ coins: ['a', 'b'] }).length, 2, 'coins présents');
});
gate('le premier coin est le principal', () => {
  eq(coinPrincipal({ coins: ['sante', 'maison'] }), 'sante', 'deux coins');
  eq(coinPrincipal({ coins: [] }), null, 'aucun coin');
  eq(coinPrincipal({}), null, 'champ absent');
});
gate('dansCoin détecte l\'appartenance', () => {
  eq(dansCoin({ coins: ['a', 'b'] }, 'b'), true, 'présent');
  eq(dansCoin({ coins: ['a'] }, 'z'), false, 'absent');
  eq(dansCoin({}, 'a'), false, 'sans coins');
});
gate('basculerCoin ajoute puis retire', () => {
  eq(JSON.stringify(basculerCoin(['a'], 'b')), '["a","b"]', 'ajout');
  eq(JSON.stringify(basculerCoin(['a', 'b'], 'a')), '["b"]', 'retrait');
  eq(JSON.stringify(basculerCoin([], 'a')), '["a"]', 'liste vide');
  eq(JSON.stringify(basculerCoin(null, 'a')), '["a"]', 'liste absente');
});
gate('basculerCoin ne modifie jamais la liste d\'origine', () => {
  const src = ['a', 'b'];
  basculerCoin(src, 'c');
  basculerCoin(src, 'a');
  eq(JSON.stringify(src), '["a","b"]', 'source intacte');
});
gate('promouvoirCoin remonte un coin en tête', () => {
  eq(JSON.stringify(promouvoirCoin(['a', 'b', 'c'], 'c')), '["c","a","b"]', 'dernier promu');
  eq(JSON.stringify(promouvoirCoin(['a', 'b', 'c'], 'b')), '["b","a","c"]', 'milieu promu');
});
gate('promouvoirCoin ne fait rien si le coin est déjà premier ou absent', () => {
  eq(JSON.stringify(promouvoirCoin(['a', 'b'], 'a')), '["a","b"]', 'déjà premier');
  eq(JSON.stringify(promouvoirCoin(['a', 'b'], 'z')), '["a","b"]', 'absent');
  const src = ['a', 'b', 'c'];
  promouvoirCoin(src, 'c');
  eq(JSON.stringify(src), '["a","b","c"]', 'source intacte');
});

/* ═══════════════════════════════════════════════════════════════
   4. Tri et ordre manuel
   ═══════════════════════════════════════════════════════════════ */
section('Tri et ordre manuel');

gate('ordonner en mode perso suit le rang', () => {
  const l = [T({ id: 'c', rang: 30 }), T({ id: 'a', rang: 10 }), T({ id: 'b', rang: 20 })];
  eq(ordonner(l, 'perso', MAINTENANT).map(t => t.id).join(''), 'abc', 'ordre');
});
gate('à rang égal, la plus ancienne passe devant', () => {
  const l = [
    T({ id: 'recente', rang: 10, cree: MAINTENANT }),
    T({ id: 'ancienne', rang: 10, cree: MAINTENANT - 5 * JOUR_MS }),
  ];
  eq(ordonner(l, 'perso', MAINTENANT)[0].id, 'ancienne', 'départage par date de création');
});
gate('ordonner en mode poussière place la plus poussiéreuse devant', () => {
  const l = [
    T({ id: 'fraiche', rang: 10, derniereTouche: MAINTENANT }),
    T({ id: 'vieille', rang: 20, derniereTouche: MAINTENANT - 30 * JOUR_MS }),
    T({ id: 'moyenne', rang: 30, derniereTouche: MAINTENANT - 10 * JOUR_MS }),
  ];
  eq(ordonner(l, 'poussiere', MAINTENANT).map(t => t.id).join(','), 'vieille,moyenne,fraiche', 'ordre');
});
gate('ordonner ne modifie jamais la liste d\'origine', () => {
  const l = [T({ id: 'b', rang: 20 }), T({ id: 'a', rang: 10 })];
  ordonner(l, 'perso', MAINTENANT);
  eq(l.map(t => t.id).join(''), 'ba', 'source intacte');
});
gate('deplacer avance et recule un élément', () => {
  const ids = ['a', 'b', 'c', 'd'];
  eq(JSON.stringify(deplacer(ids, 'a', 1)), '["b","a","c","d"]', 'a vers la fin');
  eq(JSON.stringify(deplacer(ids, 'd', -1)), '["a","b","d","c"]', 'd vers le début');
  eq(JSON.stringify(deplacer(ids, 'b', 2)), '["a","c","d","b"]', 'b de deux crans');
});
gate('deplacer bute sur les bords sans casser la liste', () => {
  const ids = ['a', 'b', 'c'];
  eq(JSON.stringify(deplacer(ids, 'a', -1)), '["a","b","c"]', 'premier vers le haut');
  eq(JSON.stringify(deplacer(ids, 'c', 1)), '["a","b","c"]', 'dernier vers le bas');
  eq(JSON.stringify(deplacer(ids, 'a', 99)), '["b","c","a"]', 'saut au-delà de la fin');
  eq(JSON.stringify(deplacer(ids, 'inconnu', 1)), '["a","b","c"]', 'identifiant absent');
  eq(JSON.stringify(ids), '["a","b","c"]', 'source intacte');
});
gate('calculerRangs réalise l\'ordre demandé', () => {
  const taches = [T({ id: 'a', rang: 30 }), T({ id: 'b', rang: 10 }), T({ id: 'c', rang: 20 })];
  const r = calculerRangs(taches, ['c', 'a', 'b']);
  eq(r.length, 3, 'nombre de résultats');
  const parId = Object.fromEntries(r.map(x => [x.id, x.rang]));
  assert(parId.c < parId.a && parId.a < parId.b, `ordre non réalisé : ${JSON.stringify(parId)}`);
});
gate('calculerRangs ne crée jamais deux rangs identiques', () => {
  const taches = [T({ id: 'a', rang: 10 }), T({ id: 'b', rang: 20 }), T({ id: 'c', rang: 30 })];
  const rangs = calculerRangs(taches, ['b', 'c', 'a']).map(x => x.rang);
  eq(new Set(rangs).size, rangs.length, `doublons dans ${JSON.stringify(rangs)}`);
});
gate('calculerRangs réutilise exactement les rangs disponibles', () => {
  const taches = [T({ id: 'a', rang: 10 }), T({ id: 'b', rang: 20 }), T({ id: 'c', rang: 30 })];
  const rangs = calculerRangs(taches, ['c', 'b', 'a']).map(x => x.rang).sort((x, y) => x - y);
  eq(JSON.stringify(rangs), '[10,20,30]', 'ensemble de rangs conservé');
});
gate('calculerRangs ignore les identifiants inconnus', () => {
  const taches = [T({ id: 'a', rang: 10 }), T({ id: 'b', rang: 20 })];
  eq(calculerRangs(taches, ['a', 'fantome', 'b']).length, 2, 'seuls les membres réels');
});

/* ═══════════════════════════════════════════════════════════════
   5. Annuler — pile d'instantanés
   ═══════════════════════════════════════════════════════════════ */
section('Annuler');

gate('instantane fait une copie profonde des coins et des reports', () => {
  const src = [T({ id: 'a', coins: ['x'], reports: [1] })];
  const snap = instantane(src);
  src[0].coins.push('y');
  src[0].reports.push(2);
  src[0].titre = 'modifié';
  eq(snap[0].coins.length, 1, 'coins figés');
  eq(snap[0].reports.length, 1, 'reports figés');
  eq(snap[0].titre, 'une tâche', 'titre figé');
});
gate('empiler ajoute un instantané', () => {
  const p = empiler([], [T()], 25);
  eq(p.length, 1, 'un élément');
  eq(p[0][0].id, 't1', 'contenu');
});
gate('empiler plafonne la pile et jette les plus anciens', () => {
  let p = [];
  for (let i = 0; i < 40; i++) p = empiler(p, [T({ id: 't' + i })], 25);
  eq(p.length, 25, 'plafond');
  eq(p[0][0].id, 't15', 'le plus ancien conservé');
  eq(p[24][0].id, 't39', 'le plus récent');
});
gate('empiler ne modifie pas la pile d\'origine', () => {
  const p = [];
  empiler(p, [T()], 25);
  eq(p.length, 0, 'source intacte');
});
gate('depiler rend le dernier instantané et raccourcit la pile', () => {
  const p = empiler(empiler([], [T({ id: 'a' })], 25), [T({ id: 'b' })], 25);
  const r = depiler(p);
  eq(r.dernier[0].id, 'b', 'dernier rendu');
  eq(r.pile.length, 1, 'pile raccourcie');
  eq(p.length, 2, 'source intacte');
});
gate('depiler sur une pile vide rend null', () => {
  const r = depiler([]);
  eq(r.dernier, null, 'rien à annuler');
  eq(r.pile.length, 0, 'pile toujours vide');
});

/* ═══════════════════════════════════════════════════════════════
   6. Dates
   ═══════════════════════════════════════════════════════════════ */
section('Dates');

gate('versChampDate formate en AAAA-MM-JJ', () => {
  eq(versChampDate(null), '', 'null');
  eq(versChampDate(new Date(2026, 2, 5, 14, 30).getTime()), '2026-03-05', '5 mars 2026');
  eq(versChampDate(new Date(2026, 11, 31).getTime()), '2026-12-31', '31 décembre');
});
gate('versChampHeure masque minuit', () => {
  eq(versChampHeure(null), '', 'null');
  eq(versChampHeure(new Date(2026, 2, 5, 0, 0).getTime()), '', 'minuit pile');
  eq(versChampHeure(new Date(2026, 2, 5, 9, 5).getTime()), '09:05', '9h05');
  eq(versChampHeure(new Date(2026, 2, 5, 0, 30).getTime()), '00:30', '0h30 reste visible');
});
gate('depuisChamps reconstruit un horodatage', () => {
  const ts = depuisChamps('2026-03-05', '14:30');
  const d = new Date(ts);
  eq(d.getFullYear(), 2026, 'année');
  eq(d.getMonth(), 2, 'mois');
  eq(d.getDate(), 5, 'jour');
  eq(d.getHours(), 14, 'heures');
  eq(d.getMinutes(), 30, 'minutes');
});
gate('depuisChamps rend null sans date exploitable', () => {
  eq(depuisChamps('', '10:00'), null, 'date vide');
  eq(depuisChamps(null, null), null, 'tout vide');
  eq(depuisChamps('bidon', ''), null, 'date illisible');
});
gate('l\'aller-retour date ↔ champs est fidèle', () => {
  ['2026-01-01', '2026-06-15', '2026-12-31'].forEach(j => {
    ['00:00', '09:30', '23:59'].forEach(h => {
      const ts = depuisChamps(j, h);
      eq(versChampDate(ts), j, `date ${j} ${h}`);
      if (h !== '00:00') eq(versChampHeure(ts), h, `heure ${j} ${h}`);
    });
  });
  return '9 combinaisons';
});
gate('horizonDepuisDate classe en jour / semaine / unjour', () => {
  eq(horizonDepuisDate(null, MAINTENANT), 'unjour', 'sans date');
  eq(horizonDepuisDate(BASE, MAINTENANT), 'jour', 'aujourd\'hui');
  eq(horizonDepuisDate(BASE - 3 * JOUR_MS, MAINTENANT), 'jour', 'en retard');
  eq(horizonDepuisDate(BASE + JOUR_MS, MAINTENANT), 'semaine', 'demain');
  eq(horizonDepuisDate(BASE + 7 * JOUR_MS, MAINTENANT), 'semaine', 'dans 7 jours');
  eq(horizonDepuisDate(BASE + 8 * JOUR_MS, MAINTENANT), 'unjour', 'dans 8 jours');
});
gate('grouperParDate met les retards en premier et le sans-date en dernier', () => {
  const taches = [
    T({ id: 'sansdate', prevue: null }),
    T({ id: 'apres', prevue: BASE + 20 * JOUR_MS }),
    T({ id: 'retard', prevue: BASE - 2 * JOUR_MS }),
    T({ id: 'semaine', prevue: BASE + 4 * JOUR_MS }),
    T({ id: 'jour', prevue: BASE }),
    T({ id: 'demain', prevue: BASE + JOUR_MS }),
  ];
  const g = grouperParDate(taches, MAINTENANT);
  eq(g.map(x => x.cle).join(','), 'retard,jour,demain,semaine,apres,sansdate', 'ordre des groupes');
  g.forEach(x => eq(x.taches.length, 1, `groupe ${x.cle}`));
});
gate('grouperParDate ignore tout ce qui n\'est pas actif', () => {
  const taches = [
    T({ id: 'a', statut: 'fini', prevue: BASE }),
    T({ id: 'b', statut: 'envrac' }),
    T({ id: 'c', statut: 'abandon', prevue: BASE }),
    T({ id: 'd', statut: 'actif', prevue: BASE }),
  ];
  const g = grouperParDate(taches, MAINTENANT);
  eq(g.length, 1, 'un seul groupe');
  eq(g[0].taches[0].id, 'd', 'seule la tâche active');
});
gate('grouperParDate écarte les groupes vides', () => {
  const g = grouperParDate([T({ prevue: BASE })], MAINTENANT);
  eq(g.length, 1, 'un seul groupe non vide');
  eq(g[0].cle, 'jour', 'le bon');
});
gate('grouperParDate trie chaque groupe par échéance', () => {
  const taches = [
    T({ id: 'tard', prevue: BASE + 6 * JOUR_MS, rang: 10 }),
    T({ id: 'tot', prevue: BASE + 2 * JOUR_MS, rang: 20 }),
  ];
  const g = grouperParDate(taches, MAINTENANT);
  eq(g[0].taches.map(t => t.id).join(','), 'tot,tard', 'la plus proche en premier');
});

/* ═══════════════════════════════════════════════════════════════
   7. Géométrie du cadran
   ═══════════════════════════════════════════════════════════════ */
section('Géométrie du cadran');

gate('poidsTache reste borné entre 10 et 180 minutes', () => {
  eq(poidsTache({ dureeEstimee: null }), 20, 'valeur par défaut');
  eq(poidsTache({}), 20, 'champ absent');
  eq(poidsTache({ dureeEstimee: 5 }), 10, 'plancher');
  eq(poidsTache({ dureeEstimee: 45 }), 45, 'valeur normale');
  eq(poidsTache({ dureeEstimee: 600 }), 180, 'plafond');
});
gate('le zéro degré du cadran est en haut, midi', () => {
  const haut = pointCercle(0, 0, 10, 0);
  proche(haut.x, 0, 0.001, 'x à 0°');
  proche(haut.y, -10, 0.001, 'y à 0°');
  const droite = pointCercle(0, 0, 10, 90);
  proche(droite.x, 10, 0.001, 'x à 90°');
  proche(droite.y, 0, 0.001, 'y à 90°');
  const bas = pointCercle(0, 0, 10, 180);
  proche(bas.y, 10, 0.001, 'y à 180°');
});
gate('pointCercle respecte le centre fourni', () => {
  const p = pointCercle(200, 200, 50, 0);
  proche(p.x, 200, 0.001, 'x');
  proche(p.y, 150, 0.001, 'y');
});
gate('versRVB lit les deux notations hexadécimales', () => {
  eq(JSON.stringify(versRVB('#F5216B')), '[245,33,107]', 'six chiffres');
  eq(JSON.stringify(versRVB('F5216B')), '[245,33,107]', 'sans dièse');
  eq(JSON.stringify(versRVB('#fff')), '[255,255,255]', 'trois chiffres');
  eq(versRVB('var(--texte-3)'), null, 'valeur non hexadécimale');
  eq(versRVB(''), null, 'chaîne vide');
});
gate('melanger interpole entre deux couleurs', () => {
  eq(melanger('#000000', '#FFFFFF', 0), '#000000', 'part nulle');
  eq(melanger('#000000', '#FFFFFF', 1), '#ffffff', 'part totale');
  eq(melanger('#000000', '#FFFFFF', 0.5), '#808080', 'moitié');
  eq(melanger('#F5216B', '#FFFFFF', 0.24), '#f7568f', 'éclairci de 24 %');
  eq(melanger('#F5216B', '#000000', 0.16), '#ce1c5a', 'assombri de 16 %');
});
gate('melanger borne la part et tolère une couleur illisible', () => {
  eq(melanger('#000000', '#FFFFFF', -3), '#000000', 'part négative');
  eq(melanger('#000000', '#FFFFFF', 9), '#ffffff', 'part au-delà de 1');
  eq(melanger('var(--texte)', '#FFFFFF', 0.5), 'var(--texte)', 'couleur non hexadécimale rendue telle quelle');
});
gate('melanger produit toujours six chiffres hexadécimaux', () => {
  const encres = ['#F5216B', '#1D4ED8', '#D98A00', '#009B74', '#EF5A17', '#6B37F0', '#0090C7'];
  encres.forEach(c => {
    [0.24, 0.16].forEach(k => {
      ['#FFFFFF', '#000000'].forEach(vers => {
        const r = melanger(c, vers, k);
        assert(/^#[0-9a-f]{6}$/.test(r), `sortie invalide pour ${c} → ${vers} : ${r}`);
      });
    });
  });
  return '28 combinaisons';
});
gate('n3 arrondit au millième', () => {
  eq(n3(1.23456), 1.235, 'arrondi');
  eq(n3(10), 10, 'entier');
  eq(n3(-39.7512), -39.751, 'négatif');
});
gate('arcAnnulaire produit un chemin SVG fermé et valide', () => {
  const d = arcAnnulaire(200, 200, 50, 60, 0, 90);
  assert(d.startsWith('M'), 'doit commencer par M');
  assert(d.endsWith('Z'), 'doit finir par Z');
  eq((d.match(/A/g) || []).length, 2, 'deux arcs de cercle');
  assert(!/NaN|Infinity|undefined/.test(d), `valeur invalide dans « ${d} »`);
  assert(d.startsWith('M200 140'), `point de départ inattendu : ${d.slice(0, 12)}`);
});
gate('arcAnnulaire lève le drapeau grand-arc au-delà de 180°', () => {
  assert(/ 0 1 /.test(arcAnnulaire(200, 200, 50, 60, 0, 90)), 'petit arc : drapeau 0 attendu');
  assert(/ 1 1 /.test(arcAnnulaire(200, 200, 50, 60, -160, 160)), 'grand arc : drapeau 1 attendu');
});
gate('arcAnnulaire ne produit jamais de NaN, quels que soient les angles', () => {
  let n = 0;
  for (const a0 of [-180, -90, -0.5, 0, 45, 179]) {
    for (const a1 of [-179, 0, 0.5, 90, 180, 318]) {
      const d = arcAnnulaire(200, 200, 26, 48, a0, a1);
      assert(!/NaN|Infinity/.test(d), `NaN pour a0=${a0} a1=${a1}`);
      n++;
    }
  }
  return `${n} combinaisons d'angles`;
});
gate('configCadran garde le dernier anneau dans le cadran, de 1 à 25 coins', () => {
  const RAYON_MAX = 190;
  const ratés = [];
  for (let n = 1; n <= 25; n++) {
    const c = configCadran(n);
    const bord = c.rayonMin + n * c.epaisseur + (n - 1) * c.ecart;
    if (bord > RAYON_MAX) ratés.push(`${n} coins → bord ${bord}`);
  }
  assert(ratés.length === 0, ratés.join(' · '));
  return '25 configurations vérifiées';
});
gate('configCadran ne produit jamais un anneau d\'épaisseur nulle', () => {
  for (let n = 1; n <= 25; n++) {
    const c = configCadran(n);
    assert(c.epaisseur >= 1, `${n} coins → épaisseur ${c.epaisseur}`);
    assert(c.rayonMin > 0, `${n} coins → rayon minimum ${c.rayonMin}`);
    assert(c.ecart >= 0, `${n} coins → écart ${c.ecart}`);
  }
});
gate('configCadran plafonne l\'épaisseur à 22 même avec un seul coin', () => {
  eq(configCadran(1).epaisseur, 22, 'un coin');
  assert(configCadran(2).epaisseur <= 22, 'deux coins');
});
gate('configCadran grignote le noyau plutôt que d\'affiner à l\'excès', () => {
  const peu = configCadran(3), beaucoup = configCadran(20);
  assert(beaucoup.rayonMin < peu.rayonMin, `noyau non réduit : ${peu.rayonMin} → ${beaucoup.rayonMin}`);
  assert(beaucoup.epaisseur < peu.epaisseur, 'les anneaux doivent s\'affiner');
  return `3 coins : noyau ${peu.rayonMin}/ép. ${peu.epaisseur} · 20 coins : noyau ${beaucoup.rayonMin}/ép. ${beaucoup.epaisseur}`;
});
gate('configCadran resserre les écarts au-delà de 10 coins', () => {
  eq(configCadran(10).ecart, 4, '10 coins');
  eq(configCadran(11).ecart, 2, '11 coins');
});
gate('construireAnneaux rend un anneau par coin, dans l\'ordre', () => {
  const coins = COINS();
  const an = construireAnneaux(coins, [], 'perso', MAINTENANT);
  eq(an.length, 3, 'nombre d\'anneaux');
  eq(an.map(a => a.coin.id).join(','), 'maison,sante,amis', 'ordre conservé');
});
gate('les anneaux vont du centre vers l\'extérieur sans se chevaucher', () => {
  const an = construireAnneaux(COINS(), [], 'perso', MAINTENANT);
  for (let i = 0; i < an.length; i++) {
    assert(an[i].rExt > an[i].rInt, `anneau ${i} : rayon externe ≤ interne`);
    if (i) assert(an[i].rInt >= an[i - 1].rExt, `anneau ${i} chevauche le précédent`);
  }
  return an.map(a => `${a.rInt}→${a.rExt}`).join(' · ');
});
gate('un coin sans tâche garde son anneau, mais d\'étendue nulle', () => {
  const an = construireAnneaux(COINS(), [], 'perso', MAINTENANT);
  an.forEach(a => {
    eq(a.etendue, 0, `étendue du coin ${a.coin.id}`);
    eq(a.segments.length, 0, `segments du coin ${a.coin.id}`);
    eq(a.total, 0, `charge du coin ${a.coin.id}`);
  });
});
gate('le coin le plus chargé occupe toute l\'étendue maximale', () => {
  const taches = [
    T({ id: 'a1', coins: ['maison'], dureeEstimee: 60 }),
    T({ id: 'a2', coins: ['maison'], dureeEstimee: 60 }),
    T({ id: 'b1', coins: ['sante'], dureeEstimee: 30 }),
  ];
  const an = construireAnneaux(COINS(), taches, 'perso', MAINTENANT);
  eq(an[0].etendue, 318, 'le plus chargé atteint l\'angle maximal');
  proche(an[1].etendue, 79.5, 0.01, 'le second est proportionnel (30/120)');
  eq(an[2].etendue, 0, 'le coin vide');
});
gate('un anneau chargé est plus long qu\'un anneau léger', () => {
  const taches = [
    T({ id: 'a', coins: ['maison'], dureeEstimee: 180 }),
    T({ id: 'b', coins: ['sante'], dureeEstimee: 15 }),
  ];
  const an = construireAnneaux(COINS(), taches, 'perso', MAINTENANT);
  assert(an[0].etendue > an[1].etendue, `${an[0].etendue} devrait dépasser ${an[1].etendue}`);
});
gate('les arcs sont centrés sur midi', () => {
  const taches = [
    T({ id: 'a1', coins: ['maison'], dureeEstimee: 60 }),
    T({ id: 'a2', coins: ['maison'], dureeEstimee: 20 }),
    T({ id: 'a3', coins: ['maison'], dureeEstimee: 40 }),
  ];
  const an = construireAnneaux(COINS(), taches, 'perso', MAINTENANT)[0];
  const debut = an.segments[0].a0;
  const fin = an.segments[an.segments.length - 1].a1;
  proche(debut, -an.etendue / 2, 0.01, 'bord gauche');
  proche(fin, an.etendue / 2, 0.01, 'bord droit');
  proche(debut + fin, 0, 0.02, 'symétrie autour de midi');
});
gate('chaque segment progresse et ne recule jamais', () => {
  const taches = [1, 2, 3, 4, 5].map(i =>
    T({ id: 't' + i, coins: ['maison'], dureeEstimee: i * 20, rang: i * 10 }));
  const an = construireAnneaux(COINS(), taches, 'perso', MAINTENANT)[0];
  eq(an.segments.length, 5, 'un segment par tâche');
  for (let i = 0; i < an.segments.length; i++) {
    assert(an.segments[i].a1 > an.segments[i].a0, `segment ${i} de longueur nulle ou négative`);
    if (i) assert(an.segments[i].a0 >= an.segments[i - 1].a1, `segment ${i} chevauche le précédent`);
  }
});
gate('la longueur d\'un arc suit la durée estimée', () => {
  const taches = [
    T({ id: 'courte', coins: ['maison'], dureeEstimee: 15, rang: 10 }),
    T({ id: 'longue', coins: ['maison'], dureeEstimee: 150, rang: 20 }),
  ];
  const an = construireAnneaux(COINS(), taches, 'perso', MAINTENANT)[0];
  const [c, l] = an.segments.map(s => s.a1 - s.a0);
  assert(l > c * 5, `l'arc long (${n3(l)}°) devrait écraser le court (${n3(c)}°)`);
});
gate('construireAnneaux ne retient que les tâches actives du bon coin', () => {
  const taches = [
    T({ id: 'ok', coins: ['maison'], statut: 'actif' }),
    T({ id: 'finie', coins: ['maison'], statut: 'fini' }),
    T({ id: 'vrac', coins: [], statut: 'envrac' }),
    T({ id: 'ailleurs', coins: ['sante'], statut: 'actif' }),
  ];
  const an = construireAnneaux(COINS(), taches, 'perso', MAINTENANT);
  eq(an[0].segments.map(s => s.id).join(','), 'ok', 'anneau Maison');
  eq(an[1].segments.map(s => s.id).join(','), 'ailleurs', 'anneau Santé');
});
gate('une tâche à plusieurs coins apparaît sur chaque anneau', () => {
  const taches = [T({ id: 'partagee', coins: ['maison', 'sante'] })];
  const an = construireAnneaux(COINS(), taches, 'perso', MAINTENANT);
  eq(an[0].segments.length, 1, 'sur Maison');
  eq(an[1].segments.length, 1, 'sur Santé');
  eq(an[2].segments.length, 0, 'pas sur Amis');
});
gate('sans aucun coin, construireAnneaux rend une liste vide', () => {
  eq(construireAnneaux([], [T()], 'perso', MAINTENANT).length, 0, 'aucun anneau');
});
gate('le mode poussière réordonne les arcs dans l\'anneau', () => {
  const taches = [
    T({ id: 'fraiche', coins: ['maison'], rang: 10, derniereTouche: MAINTENANT }),
    T({ id: 'vieille', coins: ['maison'], rang: 20, derniereTouche: MAINTENANT - 40 * JOUR_MS }),
  ];
  const perso = construireAnneaux(COINS(), taches, 'perso', MAINTENANT)[0];
  const pouss = construireAnneaux(COINS(), taches, 'poussiere', MAINTENANT)[0];
  eq(perso.segments[0].id, 'fraiche', 'ordre manuel');
  eq(pouss.segments[0].id, 'vieille', 'ordre par poussière');
});

/* ═══════════════════════════════════════════════════════════════
   8. Capture en langage naturel
   ═══════════════════════════════════════════════════════════════ */
section('Capture en langage naturel');

const CTX = () => ({ categories: COINS(), maintenant: MAINTENANT });

gate('l\'exemple du champ de saisie est intégralement compris', () => {
  const r = analyserCapture('Dentiste demain 9h !haut ~10min #sante', CTX());
  eq(r.titre, 'Dentiste', 'titre');
  eq(r.priorite, 'haute', 'priorité');
  eq(r.dureeEstimee, 10, 'durée');
  eq(JSON.stringify(r.coins), '["sante"]', 'coin');
  eq(r.prevue, BASE + JOUR_MS + 9 * 3600000, 'demain 9h');
  eq(r.horizon, 'semaine', 'horizon');
});
gate('les trois niveaux de priorité sont reconnus', () => {
  eq(analyserCapture('x !haut', CTX()).priorite, 'haute', '!haut');
  eq(analyserCapture('x !haute', CTX()).priorite, 'haute', '!haute');
  eq(analyserCapture('x !urgent', CTX()).priorite, 'haute', '!urgent');
  eq(analyserCapture('x !moyenne', CTX()).priorite, 'moyenne', '!moyenne');
  eq(analyserCapture('x !bas', CTX()).priorite, 'basse', '!bas');
  eq(analyserCapture('x !basse', CTX()).priorite, 'basse', '!basse');
  eq(analyserCapture('x', CTX()).priorite, 'moyenne', 'par défaut');
});
gate('les durées se lisent en minutes comme en heures', () => {
  eq(analyserCapture('x ~10min', CTX()).dureeEstimee, 10, '~10min');
  eq(analyserCapture('x ~45m', CTX()).dureeEstimee, 45, '~45m');
  eq(analyserCapture('x ~2h', CTX()).dureeEstimee, 120, '~2h');
  eq(analyserCapture('x ~3heures', CTX()).dureeEstimee, 180, '~3heures');
  eq(analyserCapture('x', CTX()).dureeEstimee, null, 'absente');
});
gate('les coins se reconnaissent par nom, préfixe ou identifiant', () => {
  eq(JSON.stringify(analyserCapture('x #sante', CTX()).coins), '["sante"]', 'par identifiant');
  eq(JSON.stringify(analyserCapture('x #Santé', CTX()).coins), '["sante"]', 'avec accent');
  eq(JSON.stringify(analyserCapture('x #san', CTX()).coins), '["sante"]', 'par préfixe');
  eq(JSON.stringify(analyserCapture('x #maison', CTX()).coins), '["maison"]', 'autre coin');
});
gate('plusieurs coins sont acceptés, le premier reste principal', () => {
  const r = analyserCapture('x #maison #sante', CTX());
  eq(JSON.stringify(r.coins), '["maison","sante"]', 'ordre de saisie');
  eq(r.titre, 'x', 'titre nettoyé');
});
gate('un coin inconnu ou répété ne crée pas de doublon', () => {
  eq(JSON.stringify(analyserCapture('x #inconnu', CTX()).coins), '[]', 'coin inexistant');
  eq(JSON.stringify(analyserCapture('x #sante #sante', CTX()).coins), '["sante"]', 'répétition');
});
gate('aujourd\'hui, demain et après-demain sont compris', () => {
  eq(analyserCapture('x aujourd\'hui', CTX()).prevue, BASE, 'aujourd\'hui');
  eq(analyserCapture('x demain', CTX()).prevue, BASE + JOUR_MS, 'demain');
  eq(analyserCapture('x après-demain', CTX()).prevue, BASE + 2 * JOUR_MS, 'après-demain');
  eq(analyserCapture('x apres-demain', CTX()).prevue, BASE + 2 * JOUR_MS, 'sans accent');
});
gate('un jour de la semaine vise toujours la prochaine occurrence', () => {
  ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'].forEach((nom, i) => {
    const r = analyserCapture('x ' + nom, CTX());
    assert(r.prevue !== null, `${nom} non reconnu`);
    const d = new Date(r.prevue);
    eq(d.getDay(), (i + 1) % 7, `${nom} : mauvais jour de la semaine`);
    const delta = (r.prevue - BASE) / JOUR_MS;
    assert(delta >= 1 && delta <= 7, `${nom} : écart de ${delta} jours (attendu 1 à 7)`);
  });
  return '7 jours vérifiés';
});
gate('le format JJ/MM est compris et projeté dans le futur', () => {
  const r = analyserCapture('x 12/03', CTX());
  const d = new Date(r.prevue);
  eq(d.getDate(), 12, 'jour');
  eq(d.getMonth(), 2, 'mois');
  assert(r.prevue >= BASE, 'une date passée doit basculer sur l\'an prochain');
  eq(d.getFullYear(), 2027, 'année reportée (12 mars déjà passé le 15 juin)');
});
gate('une heure seule se pose sur aujourd\'hui', () => {
  eq(analyserCapture('x 14h', CTX()).prevue, BASE + 14 * 3600000, '14h');
  eq(analyserCapture('x 9h30', CTX()).prevue, BASE + 9 * 3600000 + 30 * 60000, '9h30');
});
gate('une heure se combine à un jour', () => {
  eq(analyserCapture('x demain 18h', CTX()).prevue, BASE + JOUR_MS + 18 * 3600000, 'demain 18h');
  eq(analyserCapture('x demain 18h45', CTX()).prevue, BASE + JOUR_MS + 18 * 3600000 + 45 * 60000, 'demain 18h45');
});
gate('sans indication, la tâche part sans date', () => {
  const r = analyserCapture('Appeler le garage', CTX());
  eq(r.prevue, null, 'aucune date');
  eq(r.horizon, 'unjour', 'horizon');
  eq(r.titre, 'Appeler le garage', 'titre');
  eq(JSON.stringify(r.coins), '[]', 'aucun coin');
});
gate('le titre est débarrassé de toute la syntaxe', () => {
  eq(analyserCapture('  Réserver   le   resto   demain  !haut  ~15min  #amis ', CTX()).titre,
    'Réserver le resto', 'espaces multiples et marqueurs retirés');
  eq(analyserCapture('#sante', CTX()).titre, '', 'titre vide possible');
});
gate('analyserCapture tolère un contexte sans catégories', () => {
  const r = analyserCapture('x #sante demain', { maintenant: MAINTENANT });
  eq(JSON.stringify(r.coins), '[]', 'aucun coin trouvé');
  eq(r.prevue, BASE + JOUR_MS, 'la date reste comprise');
});
gate('l\'horizon découle de la date trouvée', () => {
  eq(analyserCapture('x aujourd\'hui', CTX()).horizon, 'jour', 'aujourd\'hui');
  eq(analyserCapture('x demain', CTX()).horizon, 'semaine', 'demain');
  eq(analyserCapture('x', CTX()).horizon, 'unjour', 'sans date');
});

/* ═══════════════════════════════════════════════════════════════
   9. Gestion des coins
   ═══════════════════════════════════════════════════════════════ */
section('Gestion des coins');

gate('encresLibres ne rend que les encres non prises', () => {
  const libres = encresLibres(COINS(), ENCRES_NOMS);
  eq(libres.length, ENCRES_NOMS.length - 3, 'nombre');
  ['violet', 'aqua', 'soleil'].forEach(e => assert(!libres.includes(e), `${e} devrait être prise`));
});
gate('encreProposee prend la première encre libre', () => {
  eq(encreProposee([], ENCRES_NOMS), ENCRES_NOMS[0], 'aucune prise');
  eq(encreProposee(COINS(), ENCRES_NOMS), 'rose', 'trois prises');
});
gate('encreProposee tourne en boucle quand tout est pris', () => {
  const tous = ENCRES_NOMS.map((e, i) => ({ id: 'c' + i, nom: 'C' + i, encre: e }));
  const p = encreProposee(tous, ENCRES_NOMS);
  assert(ENCRES_NOMS.includes(p), `encre invalide : ${p}`);
});
gate('idUnique évite les collisions', () => {
  eq(idUnique(COINS(), 'Sport'), 'sport', 'nom libre');
  eq(idUnique(COINS(), 'Maison'), 'maison-2', 'nom déjà pris');
  eq(idUnique([{ id: 'maison' }, { id: 'maison-2' }], 'Maison'), 'maison-3', 'deux collisions');
  eq(idUnique(COINS(), '!!!'), 'coin', 'nom sans lettre');
});
gate('creerCoin ajoute un coin en fin de liste', () => {
  const r = creerCoin(COINS(), 'Sport', 'rose');
  eq(r.erreur, null, 'aucune erreur');
  eq(r.categories.length, 4, 'longueur');
  eq(r.categories[3].id, 'sport', 'identifiant');
  eq(r.categories[3].nom, 'Sport', 'nom');
  eq(r.categories[3].encre, 'rose', 'encre');
});
gate('creerCoin refuse un nom vide', () => {
  ['', '   ', '\t'].forEach(n => {
    const r = creerCoin(COINS(), n);
    eq(r.erreur, 'Il faut un nom.', `nom « ${n} »`);
    eq(r.categories.length, 3, 'liste inchangée');
  });
});
gate('creerCoin refuse un doublon, accents et casse ignorés', () => {
  ['Maison', 'maison', '  MAISON  ', 'Santé', 'Sante'].forEach(n => {
    eq(creerCoin(COINS(), n).erreur, 'Ce coin existe déjà.', `nom « ${n} »`);
  });
});
gate('creerCoin normalise les espaces du nom', () => {
  eq(creerCoin(COINS(), '  Salle   de   sport  ').categories[3].nom, 'Salle de sport', 'nom nettoyé');
});
gate('creerCoin choisit une encre libre si aucune n\'est fournie', () => {
  const c = creerCoin(COINS(), 'Sport').categories[3];
  assert(ENCRES_NOMS.includes(c.encre), `encre invalide : ${c.encre}`);
  assert(!['violet', 'aqua', 'soleil'].includes(c.encre), `encre déjà prise : ${c.encre}`);
});
gate('creerCoin ne modifie pas la liste d\'origine', () => {
  const src = COINS();
  creerCoin(src, 'Sport');
  eq(src.length, 3, 'source intacte');
});
gate('renommerCoin change le nom sans toucher au reste', () => {
  const r = renommerCoin(COINS(), 'sante', '  Ma   santé  ');
  eq(r[1].nom, 'Ma santé', 'nom nettoyé');
  eq(r[1].id, 'sante', 'identifiant conservé');
  eq(r[1].encre, 'aqua', 'encre conservée');
  eq(r[0].nom, 'Maison', 'les autres intacts');
});
gate('renommerCoin ignore un nom vide', () => {
  eq(renommerCoin(COINS(), 'sante', '   ')[1].nom, 'Santé', 'nom conservé');
});
gate('teindreCoin ne change que l\'encre visée', () => {
  const r = teindreCoin(COINS(), 'maison', 'menthe');
  eq(r[0].encre, 'menthe', 'encre changée');
  eq(r[0].nom, 'Maison', 'nom conservé');
  eq(r[1].encre, 'aqua', 'les autres intacts');
});
gate('supprimerCoin retire le bon coin', () => {
  const r = supprimerCoin(COINS(), 'sante');
  eq(r.length, 2, 'longueur');
  eq(r.map(c => c.id).join(','), 'maison,amis', 'restants');
});
gate('deplacerCoin change l\'ordre des anneaux', () => {
  eq(deplacerCoin(COINS(), 'maison', 1).map(c => c.id).join(','), 'sante,maison,amis', 'vers l\'extérieur');
  eq(deplacerCoin(COINS(), 'amis', -1).map(c => c.id).join(','), 'maison,amis,sante', 'vers le centre');
  eq(deplacerCoin(COINS(), 'maison', -1).map(c => c.id).join(','), 'maison,sante,amis', 'déjà au centre');
});
gate('deplacerCoin conserve tous les coins intacts', () => {
  const r = deplacerCoin(COINS(), 'sante', 1);
  eq(r.length, 3, 'aucun perdu');
  r.forEach(c => assert(c && c.id && c.nom && c.encre, `coin incomplet : ${JSON.stringify(c)}`));
});
gate('supprimer un coin ne supprime JAMAIS une tâche', () => {
  const taches = [
    T({ id: 'seul', coins: ['sante'], statut: 'actif' }),
    T({ id: 'double', coins: ['sante', 'maison'], statut: 'actif' }),
    T({ id: 'ailleurs', coins: ['maison'], statut: 'actif' }),
  ];
  const r = retirerCoinDesTaches(taches, 'sante');
  eq(r.length, 3, 'aucune tâche perdue');
  eq(r.map(t => t.id).join(','), 'seul,double,ailleurs', 'toutes présentes');
});
gate('une tâche qui perd son dernier coin repart en vrac', () => {
  const r = retirerCoinDesTaches([T({ id: 'seul', coins: ['sante'], engage: true })], 'sante');
  eq(r[0].statut, 'envrac', 'statut');
  eq(r[0].coins.length, 0, 'plus de coin');
  eq(r[0].engage, false, 'sortie du trio');
});
gate('une tâche à plusieurs coins reste active', () => {
  const r = retirerCoinDesTaches([T({ id: 'double', coins: ['sante', 'maison'] })], 'sante');
  eq(r[0].statut, 'actif', 'statut');
  eq(JSON.stringify(r[0].coins), '["maison"]', 'coin restant');
});
gate('les tâches d\'un autre coin ne sont pas touchées', () => {
  const src = T({ id: 'ailleurs', coins: ['maison'] });
  const r = retirerCoinDesTaches([src], 'sante');
  assert(r[0] === src, 'la tâche devrait être renvoyée telle quelle');
});
gate('une tâche déjà en vrac ou finie ne change pas de statut', () => {
  const r = retirerCoinDesTaches([
    T({ id: 'finie', coins: ['sante'], statut: 'fini' }),
    T({ id: 'abandon', coins: ['sante'], statut: 'abandon' }),
  ], 'sante');
  eq(r[0].statut, 'fini', 'tâche finie');
  eq(r[1].statut, 'abandon', 'tâche abandonnée');
});
gate('compterDansCoin compte tout sauf les abandons', () => {
  const taches = [
    T({ id: 'a', coins: ['sante'], statut: 'actif' }),
    T({ id: 'b', coins: ['sante'], statut: 'fini' }),
    T({ id: 'c', coins: ['sante'], statut: 'abandon' }),
    T({ id: 'd', coins: ['maison'], statut: 'actif' }),
  ];
  eq(compterDansCoin(taches, 'sante'), 2, 'coin Santé');
  eq(compterDansCoin(taches, 'maison'), 1, 'coin Maison');
  eq(compterDansCoin(taches, 'inconnu'), 0, 'coin inexistant');
});
gate('orphelinsSiSuppression annonce le bon nombre de retours en vrac', () => {
  const taches = [
    T({ id: 'a', coins: ['sante'], statut: 'actif' }),
    T({ id: 'b', coins: ['sante', 'maison'], statut: 'actif' }),
    T({ id: 'c', coins: ['sante'], statut: 'fini' }),
    T({ id: 'd', coins: ['sante'], statut: 'actif' }),
  ];
  eq(orphelinsSiSuppression(taches, 'sante'), 2, 'deux orphelines');
  eq(orphelinsSiSuppression(taches, 'maison'), 0, 'aucune');
});

/* ═══════════════════════════════════════════════════════════════
   10. Statistiques du pouls
   ═══════════════════════════════════════════════════════════════ */
section('Statistiques du pouls');

gate('placeParCoin agrège nombre, minutes et poussière', () => {
  const taches = [
    T({ id: 'a', coins: ['maison'], dureeEstimee: 30, derniereTouche: MAINTENANT - 10 * JOUR_MS }),
    T({ id: 'b', coins: ['maison'], dureeEstimee: 20 }),
    T({ id: 'c', coins: ['sante'], dureeEstimee: 15 }),
  ];
  const p = placeParCoin(taches, MAINTENANT);
  const maison = p.find(x => x.id === 'maison');
  eq(maison.nb, 2, 'nombre');
  eq(maison.minutes, 50, 'minutes');
  assert(maison.poussiere > 0, 'poussière cumulée');
  eq(p.find(x => x.id === 'sante').nb, 1, 'coin Santé');
});
gate('placeParCoin range les tâches sans coin sous « sans »', () => {
  const p = placeParCoin([T({ id: 'a', coins: [] })], MAINTENANT);
  eq(p.length, 1, 'un seul groupe');
  eq(p[0].id, 'sans', 'clé');
});
gate('placeParCoin compte les tâches partagées', () => {
  const p = placeParCoin([T({ id: 'a', coins: ['maison', 'sante'] })], MAINTENANT);
  eq(p.find(x => x.id === 'maison').partagees, 1, 'côté Maison');
  eq(p.find(x => x.id === 'sante').partagees, 1, 'côté Santé');
});
gate('placeParCoin ignore tout ce qui n\'est pas actif', () => {
  eq(placeParCoin([T({ statut: 'fini', coins: ['maison'] })], MAINTENANT).length, 0, 'liste vide');
});
gate('placeParCoin classe du coin le plus chargé au moins chargé', () => {
  const taches = [
    T({ id: 'a', coins: ['sante'] }),
    T({ id: 'b', coins: ['maison'] }),
    T({ id: 'c', coins: ['maison'] }),
    T({ id: 'd', coins: ['maison'] }),
  ];
  eq(placeParCoin(taches, MAINTENANT)[0].id, 'maison', 'le plus chargé en tête');
});
gate('topOubliees rend les plus poussiéreuses, dans l\'ordre', () => {
  const taches = [5, 30, 15, 1].map((j, i) =>
    T({ id: 't' + i, derniereTouche: MAINTENANT - j * JOUR_MS }));
  const top = topOubliees(taches, 2, MAINTENANT);
  eq(top.length, 2, 'longueur demandée');
  eq(top[0].t.id, 't1', 'la plus oubliée (30 jours)');
  eq(top[1].t.id, 't2', 'ensuite (15 jours)');
  assert(top[0].d > top[1].d, 'ordre décroissant');
});
gate('topOubliees écarte les tâches non actives', () => {
  const taches = [
    T({ id: 'finie', statut: 'fini', derniereTouche: MAINTENANT - 90 * JOUR_MS }),
    T({ id: 'active', derniereTouche: MAINTENANT - 3 * JOUR_MS }),
  ];
  const top = topOubliees(taches, 5, MAINTENANT);
  eq(top.length, 1, 'une seule');
  eq(top[0].t.id, 'active', 'la bonne');
});
gate('topOubliees ne dépasse jamais la taille demandée', () => {
  const taches = Array.from({ length: 20 }, (_, i) => T({ id: 't' + i }));
  eq(topOubliees(taches, 5, MAINTENANT).length, 5, 'plafond');
  eq(topOubliees([], 5, MAINTENANT).length, 0, 'liste vide');
});
gate('fluxJournalier rend une entrée par jour, la dernière étant aujourd\'hui', () => {
  const f = fluxJournalier([], 14, MAINTENANT);
  eq(f.length, 14, 'nombre de jours');
  eq(f[13].jour, BASE, 'dernier jour');
  eq(f[0].jour, BASE - 13 * JOUR_MS, 'premier jour');
  for (let i = 1; i < f.length; i++) {
    eq(f[i].jour - f[i - 1].jour, JOUR_MS, `écart au jour ${i}`);
  }
});
gate('fluxJournalier compte les créations et les tâches barrées', () => {
  const taches = [
    T({ id: 'a', cree: BASE, termine: null }),
    T({ id: 'b', cree: BASE - 2 * JOUR_MS, termine: BASE }),
    T({ id: 'c', cree: BASE - 2 * JOUR_MS, termine: BASE - JOUR_MS }),
  ];
  const f = fluxJournalier(taches, 5, MAINTENANT);
  const auj = f[4], hier = f[3], avant = f[2];
  eq(auj.ajout, 1, 'créées aujourd\'hui');
  eq(auj.fini, 1, 'barrées aujourd\'hui');
  eq(hier.fini, 1, 'barrées hier');
  eq(avant.ajout, 2, 'créées avant-hier');
});
gate('fluxJournalier ignore ce qui sort de la fenêtre', () => {
  const f = fluxJournalier([T({ cree: BASE - 60 * JOUR_MS })], 7, MAINTENANT);
  eq(f.reduce((s, d) => s + d.ajout, 0), 0, 'rien compté');
});

/* ═══════════════════════════════════════════════════════════════
   11. Mémoire locale
   ═══════════════════════════════════════════════════════════════ */
section('Mémoire locale');

gate('seqDepuis reprend le compteur au-dessus du plus grand identifiant', () => {
  eq(seqDepuis([]), 1, 'aucune tâche');
  eq(seqDepuis(null), 1, 'liste absente');
  eq(seqDepuis([{ id: 't1' }, { id: 't7' }, { id: 't3' }]), 8, 'maximum 7');
  eq(seqDepuis([{ id: 't42' }]), 43, 'une seule tâche');
});
gate('seqDepuis ignore les identifiants d\'une autre forme', () => {
  eq(seqDepuis([{ id: 'abc' }, { id: 't5' }, { id: 't' }, { id: '9' }]), 6, 'seuls les tN comptent');
  eq(seqDepuis([{ id: 't2x' }, { id: 'xt9' }]), 1, 'aucun identifiant valide');
  eq(seqDepuis([{}, null, { id: null }]), 1, 'entrées abîmées');
});
gate('seqDepuis empêche d\'écraser une tâche existante', () => {
  /* le bug qu'on répare : sans reprise, la 1re tâche de la 2e séance
     reprendrait l'identifiant t1 et écraserait la première */
  const existantes = [{ id: 't1' }, { id: 't2' }, { id: 't3' }];
  const prochain = 't' + seqDepuis(existantes);
  assert(!existantes.some(t => t.id === prochain), `collision sur ${prochain}`);
  return `prochain identifiant : ${prochain}`;
});

const DB = readFileSync(join(RACINE, 'js', 'db.js'), 'utf8');

gate('js/db.js est syntaxiquement valide', () => {
  new Function(DB);
  return `${DB.split('\n').length} lignes`;
});
gate('js/db.js déclare les trois magasins', () => {
  ['taches', 'coins', 'reglages'].forEach(m => {
    assert(DB.includes(`createObjectStore('${m}'`), `magasin « ${m} » absent`);
  });
  assert(DB.includes("'kairos-db'"), 'nom de la base absent');
});
gate('js/db.js attend le commit réel avant de confirmer une écriture', () => {
  assert(DB.includes('tx.oncomplete'), 'aucune attente de commit : « enregistré » ne voudrait rien dire');
  assert(DB.includes('tx.onabort'), 'un abandon de transaction passerait inaperçu');
});
gate('js/db.js ne touche jamais au DOM', () => {
  const interdits = ['document.', 'getElementById', 'querySelector', 'innerHTML'];
  const trouves = interdits.filter(m => DB.includes(m));
  assert(trouves.length === 0, `références au DOM : ${trouves.join(', ')}`);
});
gate('charger() ne rend des données que si la base a été amorcée', () => {
  assert(/if\s*\(!r\['amorce-faite'\]\)\s*return null/.test(DB),
    'sans ce verrou, une base vide passerait pour une base restaurée');
});
gate('charger() restitue l\'ordre des anneaux', () => {
  assert(/sort\(\(a, b\) => \(a\.pos \|\| 0\) - \(b\.pos \|\| 0\)\)/.test(DB),
    'l\'ordre des coins — donc des anneaux — serait perdu au rechargement');
  assert(DB.includes('pos: i'), 'la position des coins n\'est pas enregistrée');
});
gate('semer() n\'est appelée que faute de mémoire amorcée', () => {
  const m = HTML.match(/async function demarrer\(\)\{[\s\S]*?\n\}/);
  assert(m, 'fonction demarrer() introuvable');
  const bloc = m[0];
  assert(/if\(repris && repris\.coins\)\{/.test(bloc), 'la reprise n\'est pas conditionnée');
  assert(/\}\s*else\s*\{[\s\S]*semer\(\)/.test(bloc), 'semer() doit vivre dans la branche « sinon »');
  eq((HTML.match(/^\s*semer\(\);/gm) || []).length, 1, 'appels à semer() hors de demarrer()');
});
gate('la sauvegarde est branchée dans ecrire(), et nulle part ailleurs', () => {
  assert(HTML.includes('if(cles.some(k => CLES_PERSISTEES.indexOf(k) >= 0)) planifierSauvegarde()'),
    'le branchement dans ecrire() a disparu');
  const appels = (HTML.match(/planifierSauvegarde\(\)/g) || []).length;
  eq(appels, 2, 'planifierSauvegarde doit être définie une fois et appelée une seule fois');
});
gate('annuler restaure les coins en même temps que les tâches', () => {
  /* défaut d'origine : supprimer un coin puis annuler ramenait les tâches
     mais pas le coin — elles pointaient vers un coin disparu */
  const m = HTML.match(/function memoriser\(\)\{[\s\S]*?\n\}/);
  assert(m, 'memoriser() introuvable');
  assert(m[0].includes('pileCoins.push'), 'les coins ne sont pas mémorisés');
  const a = HTML.match(/function annuler\(\)\{[\s\S]*?\n\}/);
  assert(a, 'annuler() introuvable');
  assert(a[0].includes('pileCoins.pop()'), 'les coins ne sont pas rendus');
  assert(a[0].includes('categories:coins'), 'les coins ne sont pas réécrits dans l\'état');
});
gate('les deux piles d\'annulation sont plafonnées ensemble', () => {
  const m = HTML.match(/function memoriser\(\)\{[\s\S]*?\n\}/)[0];
  assert(/while\(pileCoins\.length > PILE_MAX\) pileCoins\.shift\(\)/.test(m),
    'sans le même plafond, les deux piles se désynchroniseraient');
  assert(m.includes('empiler(etat.pile, etat.taches, PILE_MAX)'), 'plafond des tâches perdu');
});
gate('la pile d\'annulation reste volontairement volatile', () => {
  const m = HTML.match(/const CLES_PERSISTEES = \[([^\]]*)\]/);
  assert(m, 'liste des clés persistées introuvable');
  assert(!m[1].includes('pile'), 'la pile d\'annulation ne doit pas être enregistrée');
  ['taches', 'categories', 'theme'].forEach(k =>
    assert(m[1].includes(`'${k}'`), `la clé « ${k} » devrait être enregistrée`));
});
gate('rien ne s\'enregistre avant que la mémoire ait été relue', () => {
  assert(/function planifierSauvegarde\(\)\{\s*if\(!memoirePrete/.test(HTML),
    'sans ce verrou, l\'état vide du démarrage écraserait les données');
  assert(/async function sauvegarder\(\)\{\s*if\(!memoirePrete/.test(HTML), 'même verrou attendu sur sauvegarder()');
});
gate('une mémoire en panne laisse quand même l\'app utilisable', () => {
  assert(/\}\s*finally\s*\{[\s\S]*classList\.add\('pret'\)/.test(HTML),
    'l\'affichage doit être débloqué dans un finally, sinon un échec laisse un écran vide');
  assert(HTML.includes('#app.pret{opacity:1}'), 'la règle de révélation est absente');
});
gate('le geste en cours est écrit avant la mise en arrière-plan', () => {
  assert(HTML.includes("document.visibilityState === 'hidden'"),
    'sans ce filet, fermer l\'app pendant le délai d\'attente perdrait le dernier geste');
});

/* ═══════════════════════════════════════════════════════════════
   12. Application installable (PWA)
   ═══════════════════════════════════════════════════════════════ */
section('Application installable');

const MANIFEST = JSON.parse(readFileSync(join(RACINE, 'manifest.webmanifest'), 'utf8'));
const SW = readFileSync(join(RACINE, 'sw.js'), 'utf8');

gate('le manifeste porte tout ce qu\'exige une installation', () => {
  ['name', 'short_name', 'start_url', 'scope', 'display', 'icons',
   'background_color', 'theme_color'].forEach(c =>
    assert(MANIFEST[c] !== undefined, `champ « ${c} » manquant`));
  eq(MANIFEST.display, 'standalone', 'mode d\'affichage');
  eq(MANIFEST.lang, 'fr', 'langue');
  assert(MANIFEST.short_name.length <= 12, `nom court trop long (${MANIFEST.short_name.length}) : il sera coupé sous l'icône`);
  return `« ${MANIFEST.short_name} », ${MANIFEST.display}`;
});
gate('les icônes déclarées existent et font la taille annoncée', () => {
  assert(MANIFEST.icons.length >= 2, 'au moins une icône 192 et une 512 sont attendues');
  MANIFEST.icons.forEach(ic => {
    const chemin = join(RACINE, ic.src);
    assert(existsSync(chemin), `fichier absent : ${ic.src}`);
    const d = readFileSync(chemin);
    assert(d.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
      `${ic.src} n'est pas un PNG`);
    const largeur = d.readUInt32BE(16), hauteur = d.readUInt32BE(20);
    const [ln, hn] = ic.sizes.split('x').map(Number);
    eq(largeur, ln, `largeur de ${ic.src}`);
    eq(hauteur, hn, `hauteur de ${ic.src}`);
  });
  return `${MANIFEST.icons.length} icônes`;
});
gate('une icône masquable est fournie', () => {
  const m = MANIFEST.icons.filter(i => String(i.purpose).includes('maskable'));
  assert(m.length >= 1, 'sans icône masquable, Android rogne le cadran dans un cercle');
  const grande = m.find(i => i.sizes === '512x512');
  assert(grande, 'l\'icône masquable doit être en 512x512');
});
gate('le thème du manifeste s\'accorde à celui de la page', () => {
  const m = HTML.match(/<meta name="theme-color" content="([^"]+)"/);
  assert(m, 'balise theme-color absente de la page');
  eq(MANIFEST.theme_color.toUpperCase(), m[1].toUpperCase(), 'couleur de thème');
  eq(MANIFEST.background_color.toUpperCase(), m[1].toUpperCase(), 'couleur de fond');
});
gate('la page déclare le manifeste et une icône Apple', () => {
  assert(/<link rel="manifest" href="manifest\.webmanifest">/.test(HTML), 'lien vers le manifeste absent');
  assert(/rel="apple-touch-icon"/.test(HTML), 'sans elle, iOS invente une icône à partir de la capture d\'écran');
});
gate('le service worker est versionné et purge les anciens caches', () => {
  const m = SW.match(/const VERSION = '([^']+)'/);
  assert(m, 'constante VERSION absente : impossible de livrer une mise à jour');
  assert(/^kairos-v\d+$/.test(m[1]), `version mal formée : ${m[1]}`);
  assert(SW.includes('caches.delete'), 'les anciens caches ne sont jamais purgés');
  assert(SW.includes('skipWaiting'), 'la nouvelle version attendrait la fermeture de tous les onglets');
  assert(SW.includes('clients.claim'), 'la nouvelle version ne prendrait pas la main sur la page ouverte');
  return m[1];
});
gate('toute ressource listée par le service worker existe vraiment', () => {
  const bloc = SW.slice(SW.indexOf('const RESSOURCES'), SW.indexOf('];', SW.indexOf('const RESSOURCES')));
  const chemins = [...bloc.matchAll(/'\.\/([^']+)'/g)].map(m => m[1]);
  assert(chemins.length > 5, `trop peu de ressources listées (${chemins.length})`);
  const absents = chemins.filter(c => !existsSync(join(RACINE, c)));
  assert(absents.length === 0, `mises en cache mais introuvables : ${absents.join(', ')}`);
  return `${chemins.length + 1} ressources`;
});
gate('le service worker met en cache tout ce que la page charge', () => {
  const attendus = ['index.html', 'js/db.js', 'manifest.webmanifest', 'fonts/kairos-fonts.css'];
  const oublis = attendus.filter(a => !SW.includes(a));
  assert(oublis.length === 0, `absents du cache, donc indisponibles hors ligne : ${oublis.join(', ')}`);
});
gate('le service worker n\'intercepte jamais le réseau des autres', () => {
  assert(SW.includes("e.request.method !== 'GET'"), 'les envois vers Drive seraient interceptés');
  assert(SW.includes('url.origin !== location.origin'), 'les services tiers seraient interceptés');
});
gate('la page navigue en réseau d\'abord, cache en secours', () => {
  assert(/e\.request\.mode === 'navigate'/.test(SW), 'aucun traitement particulier de la navigation');
  const bloc = SW.slice(SW.indexOf("e.request.mode === 'navigate'"));
  const iFetch = bloc.indexOf('fetch(e.request)'), iCache = bloc.indexOf('caches.match');
  assert(iFetch >= 0 && iCache > iFetch,
    'le cache passe avant le réseau : une mise à jour resterait invisible');
});
gate('les polices sont embarquées, donc lisibles hors ligne', () => {
  assert(!/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(HTML),
    'la page appelle encore Google Fonts : la typographie casserait hors ligne');
  const css = readFileSync(join(RACINE, 'fonts', 'kairos-fonts.css'), 'utf8');
  assert(!/https?:\/\//.test(css), 'la feuille de polices contient encore une adresse distante');
  const fichiers = [...css.matchAll(/url\(\.\/([^)]+)\)/g)].map(m => m[1]);
  const absents = fichiers.filter(f => !existsSync(join(RACINE, 'fonts', f)));
  assert(absents.length === 0, `polices déclarées mais absentes : ${absents.join(', ')}`);
  ['Bricolage Grotesque', 'Instrument Sans', 'Space Mono'].forEach(f =>
    assert(css.includes(`font-family: '${f}'`), `famille « ${f} » manquante`));
  return `${new Set(fichiers).size} fichiers, 3 familles`;
});
gate('l\'enregistrement du service worker ne peut pas boucler', () => {
  assert(HTML.includes("navigator.serviceWorker.register('sw.js')"), 'aucun enregistrement');
  const m = HTML.match(/controllerchange[\s\S]{0,220}/);
  assert(m, 'aucune reprise à la livraison d\'une mise à jour');
  assert(/if\(recharge\) return;/.test(m[0]),
    'sans ce verrou, chaque nouvelle version relancerait la page en boucle');
});

/* ═══════════════════════════════════════════════════════════════
   13. Sauvegarde Google Drive
   ═══════════════════════════════════════════════════════════════ */
section('Sauvegarde Google Drive');

const SYNC = readFileSync(join(RACINE, 'js', 'sync.js'), 'utf8');
const PONT = readFileSync(join(RACINE, 'apps-script', 'Code.gs'), 'utf8');

gate('js/sync.js est syntaxiquement valide', () => {
  new Function(SYNC);
  return `${SYNC.split('\n').length} lignes`;
});
gate('js/sync.js ne touche jamais au DOM', () => {
  const interdits = ['document.', 'getElementById', 'querySelector', 'innerHTML'];
  const trouves = interdits.filter(m => SYNC.includes(m));
  assert(trouves.length === 0, `le client réseau doit rester sans interface : ${trouves.join(', ')}`);
});
gate('aucune clé ni adresse en dur dans le client', () => {
  assert(!/api[_-]?key|secret|token|Bearer/i.test(SYNC), 'un secret traîne dans le code');
  const urls = [...SYNC.matchAll(/https:\/\/[^\s'"`)]+/g)].map(m => m[0])
    .filter(u => !u.includes('script.google'));
  assert(urls.length === 0, `adresse en dur : ${urls.join(', ')}`);
});
gate('l\'adresse du pont est validée avant tout envoi', () => {
  const m = SYNC.match(/const FORME_URL = (\/.+\/);/);
  assert(m, 'aucune validation de forme d\'URL');
  const re = new Function('return ' + m[1])();
  assert(re.test('https://script.google.com/macros/s/AKfy123/exec'), 'une adresse Google valide est refusée');
  assert(re.test('https://script.googleusercontent.com/macros/s/AK/exec'), 'le domaine de contenu est refusé');
  assert(!re.test('http://script.google.com/macros/s/AK/exec'), 'le HTTP non chiffré devrait être refusé');
  assert(!re.test('https://exemple.com/exec'), 'un domaine tiers devrait être refusé');
  assert(!re.test('https://script.google.com/macros/s/AK/dev'), 'une URL de test /dev devrait être refusée');
  return '5 formes vérifiées';
});
gate('l\'envoi reste une requête simple, sans pré-vol CORS', () => {
  const bloc = SYNC.slice(SYNC.indexOf('async function envoyer'), SYNC.indexOf('let fournirInstantane'));
  assert(!/headers|Content-Type/i.test(bloc),
    'un en-tête déclencherait un pré-vol CORS, qu\'Apps Script ne sait pas traiter');
  assert(bloc.includes('method: \'POST\''), 'méthode POST attendue');
});
gate('la sauvegarde ne bloque jamais l\'app', () => {
  assert(SYNC.includes('if (!navigator.onLine)'), 'hors connexion, l\'envoi devrait être différé, pas tenté');
  assert(/catch \(e\)[\s\S]{0,400}return \{ ok: false/.test(SYNC), 'un échec réseau doit être rattrapé');
  assert(SYNC.includes('envoiEnCours'), 'deux envois simultanés seraient possibles');
});
gate('la copie Drive suit l\'enregistrement local, jamais l\'inverse', () => {
  const m = HTML.match(/async function sauvegarder\(\)\{[\s\S]*?\n\}/);
  assert(m, 'fonction sauvegarder() introuvable');
  const iLocal = m[0].indexOf('KairosDB.enregistrer');
  const iDrive = m[0].indexOf('KairosSync.planifier');
  assert(iLocal >= 0 && iDrive > iLocal, 'le disque doit être écrit avant que le réseau soit sollicité');
});
gate('la sauvegarde lit l\'état au moment de l\'envoi', () => {
  assert(SYNC.includes('fournirInstantane()'), 'l\'instantané doit être demandé à l\'envoi');
  assert(HTML.includes('KairosSync.brancher(instantaneKairos)'), 'l\'app ne fournit pas son instantané');
  const m = HTML.match(/function instantaneKairos\(\)\{[\s\S]*?\n\}/);
  assert(m, 'instantaneKairos() introuvable');
  assert(m[0].includes('instantane(etat.taches)'), 'l\'envoi doit partir d\'une copie profonde');
  ['taches', 'coins'].forEach(c => assert(m[0].includes(c + ':'), `champ « ${c} » absent de l'instantané`));
});
gate('restaurer ne remplace jamais rien sans confirmation', () => {
  assert(HTML.includes("act === 'drive-restaurer'"), 'action de restauration absente');
  const bloc = HTML.slice(HTML.indexOf("act === 'drive-restaurer'"), HTML.indexOf("act === 'drive-annuler-restaure'"));
  assert(!/ecrire\(\{ taches/.test(bloc), 'la lecture ne doit rien écrire : elle demande confirmation');
  assert(bloc.includes('aConfirmer'), 'aucune étape de confirmation');
  const conf = HTML.slice(HTML.indexOf("act === 'drive-confirmer-restaure'"));
  assert(conf.includes('memoriser()'), '« Annuler » doit pouvoir revenir sur une restauration');
  assert(/SEQ = Math\.max\(SEQ, seqDepuis\(i\.taches\)\)/.test(conf),
    'sans reprise du compteur, la tâche suivante écraserait une tâche restaurée');
});
gate('la restauration annonce ce qu\'elle va écraser', () => {
  const bloc = HTML.slice(HTML.indexOf('if(d.aConfirmer)'), HTML.indexOf('el.innerHTML = h;', HTML.indexOf('if(d.aConfirmer)')));
  assert(bloc.includes('i.taches.length'), 'le nombre de tâches restaurées n\'est pas montré');
  assert(bloc.includes('etat.taches.length'), 'le nombre de tâches écrasées n\'est pas montré');
});
gate('le pont Apps Script répond au test et à la relecture', () => {
  assert(/function doGet\(e\)/.test(PONT), 'doGet absent');
  assert(/function doPost\(e\)/.test(PONT), 'doPost absent');
  assert(PONT.includes("service: 'kairos-bridge'"), 'signature de service absente : le test ne peut pas aboutir');
  assert(PONT.includes("action === 'lire'"), 'aucune relecture possible, donc aucune restauration');
});
gate('le pont refuse un instantané mal formé', () => {
  assert(/!Array\.isArray\(recu\.instantane\.taches\)/.test(PONT), 'aucune validation du contenu reçu');
  assert(PONT.includes("replace(/[^0-9\\-]/g, '')"), 'la date n\'est pas nettoyée avant de nommer un fichier');
  assert(/replace\(\/\[\\\\\\\/:\*\?"<>\|\]\/g, '-'\)/.test(PONT), 'le nom de fichier n\'est pas nettoyé');
});
gate('le pont garde un historique et remplace au lieu de dupliquer', () => {
  assert(PONT.includes("'kairos-' + jour + '.json'"), 'aucun fichier daté : pas d\'historique');
  assert(PONT.includes('FICHIER_DERNIER'), 'aucun fichier « dernier » : la restauration ne saurait quoi lire');
  assert(/existants\.hasNext\(\)[\s\S]{0,160}setContent/.test(PONT),
    'un fichier existant doit être remplacé, sinon Drive accumule des doublons');
});
gate('le service worker laisse passer les requêtes vers Drive', () => {
  assert(SW.includes("e.request.method !== 'GET'"), 'les envois POST seraient interceptés');
  assert(SW.includes('url.origin !== location.origin'), 'les appels à script.google.com seraient interceptés');
  assert(!SW.includes('script.google'), 'le service worker ne doit rien connaître du pont');
});

/* ═══════════════════════════════════════════════════════════════
   14. CONTRAT DOM — le garde-fou de l'étape visuelle
   ═══════════════════════════════════════════════════════════════ */
section('CONTRAT DOM (garde-fou du glow up)');

const ID_REQUIS = [
  'app', 'titre-vue', 'date-jour', 'btn-coins', 'btn-annuler', 'btn-theme',
  'vue-cadran', 'vue-vrac', 'vue-dates', 'vue-menage', 'vue-pouls',
  'tabs', 'fab', 'voile', 'toast',
  'feuille-tache', 'feuille-capture', 'feuille-coins', 'feuille-trio',
  'feuille-blocage', 'feuille-decoupe',
  'champ-capture', 'apercu-capture', 'capture-valider',
  'trio-liste', 'blocage-titre', 'decoupe-titre',
  'dec-1', 'dec-2', 'dec-3', 'dec-valider',
  'tache-titre', 'tache-date', 'tache-heure',
  'nouveau-nom', 'ajouter-coin',
  'btn-sauver', 'feuille-drive', 'drive-url',
];
const DATA_REQUIS = [
  'data-theme', 'data-fermer', 'data-arc', 'data-noyau', 'data-ouvrir',
  'data-aller', 'data-portee', 'data-coin-filtre', 'data-date', 'data-blocage',
  'data-act', 'data-id', 'data-coin', 'data-encre', 'data-prise', 'data-nom-coin',
];
const ACTIONS_REQUISES = [
  'ranger-coin', 'ranger-jour', 'ranger-semaine', 'tomber',
  'basculer-coin', 'promouvoir-coin', 'monter', 'descendre',
  'desengager', 'engager', 'repousser', 'decouper', 'fini',
  'editer-encre', 'teindre', 'coin-monter', 'coin-descendre',
  'coin-supprimer', 'coin-annuler-suppr', 'coin-confirmer', 'choisir-encre',
  'drive-tester', 'drive-auto', 'drive-envoyer', 'drive-restaurer',
  'drive-annuler-restaure', 'drive-confirmer-restaure',
];
/* classes sur lesquelles le JS agit directement (querySelector, classList, closest) */
const CLASSES_PILOTEES = ['feuille', 'ouverte', 'ouvert', 'prise', 'active', 'paillette', 'voile', 'anime'];
/* classes posées par le JS dans le HTML qu'il génère : sans règle CSS, le rendu s'effondre */
const CLASSES_GENEREES = [
  'rangee', 'finie', 'coche', 'corps', 'meta', 'chip', 'neutre', 'retard',
  'frais', 'tiede', 'poussiere', 'jf', 'pt', 'mono', 'eyebrow',
  'arc', 'engage', 'choisi', 'arc-touche', 'alerte-arc', 'noyau-fond', 'creneau-arc', 'piste',
  'cadran', 'apercu-arc', 'plein', 'vide', 'legende', 'segm', 'titre-bloc', 'cpt',
  'bandeau', 'charge', 'gros', 'ranger', 'indice', 'cats', 'gestes', 'rejet',
  'panneau', 'sous', 'chiffres', 'ligne-o', 'legende-g', 'vide-etat',
  'coin-ligne', 'pastille', 'coin-nom', 'coin-fleche', 'coin-suppr', 'nuancier',
  'ajout-coin', 'note', 'avert', 'grille-actes', 'acte', 'fort', 'large',
  'dates', 'saisie', 'raccourcis-date', 'titre-edit', 'champ', 'apercu', 'astuce',
  'choix', 'bloc', 'mini', 'entete', 'outils', 'vue', 'tabs', 'fab', 'legende-ring',
];

gate('tous les identifiants d\'éléments sont toujours là', () => {
  const manquants = ID_REQUIS.filter(id =>
    !HTML.includes(`id="${id}"`) && !HTML.includes(`id = '${id}'`) && !HTML.includes(`'${id}'`));
  assert(manquants.length === 0, `identifiants disparus : ${manquants.join(', ')}`);
  return `${ID_REQUIS.length} identifiants`;
});
gate('tous les attributs data-* sont toujours là', () => {
  const manquants = DATA_REQUIS.filter(d => !HTML.includes(d));
  assert(manquants.length === 0, `attributs disparus : ${manquants.join(', ')}`);
  return `${DATA_REQUIS.length} attributs`;
});
gate('toutes les valeurs de data-act sont toujours là', () => {
  const manquants = ACTIONS_REQUISES.filter(a => !HTML.includes(`"${a}"`) && !HTML.includes(`'${a}'`));
  assert(manquants.length === 0, `actions disparues : ${manquants.join(', ')}`);
  return `${ACTIONS_REQUISES.length} actions`;
});
gate('les classes pilotées par le JS existent toujours', () => {
  const manquants = CLASSES_PILOTEES.filter(c => !HTML.includes(c));
  assert(manquants.length === 0, `classes disparues : ${manquants.join(', ')}`);
  return `${CLASSES_PILOTEES.length} classes`;
});
gate('toute classe posée par le JS a une règle CSS correspondante', () => {
  const CSS = HTML.slice(HTML.indexOf('<style>'), HTML.indexOf('</style>'));
  const orphelines = CLASSES_GENEREES.filter(c => !new RegExp(`\\.${c}[\\s,{:.\\[)>]`).test(CSS));
  assert(orphelines.length === 0, `classes sans style : ${orphelines.join(', ')}`);
  return `${CLASSES_GENEREES.length} classes stylées`;
});
gate('les cinq vues et les cinq onglets sont au complet', () => {
  ['cadran', 'vrac', 'dates', 'menage', 'pouls'].forEach(v => {
    assert(HTML.includes(`id="vue-${v}"`), `section vue-${v} absente`);
    assert(new RegExp(`id:\\s*'${v}'`).test(HTML), `entrée de navigation « ${v} » absente`);
  });
  return '5 vues';
});
gate('window.KAIROS expose toujours la logique pure', () => {
  const m = HTML.match(/window\.KAIROS\s*=\s*\{([\s\S]*?)\};/);
  assert(m, 'bloc window.KAIROS introuvable');
  const exposes = m[1].split(',').map(s => s.split(':')[0].trim()).filter(Boolean);
  const attendus = [
    'calculerPoussiere', 'etatFraicheur', 'analyserCapture', 'peutRepousser',
    'construireAnneaux', 'arcAnnulaire', 'configCadran', 'ordonner', 'deplacer',
    'creerCoin', 'supprimerCoin', 'retirerCoinDesTaches', 'grouperParDate',
  ];
  const manquants = attendus.filter(n => !exposes.includes(n));
  assert(manquants.length === 0, `non exposés : ${manquants.join(', ')}`);
  return `${exposes.length} entrées exposées`;
});
gate('chaque arc est peint par le dégradé de son encre, pas par un aplat', () => {
  assert(/<radialGradient id="kg-/.test(HTML), 'aucun dégradé déclaré dans le cadran');
  assert(HTML.includes('fill="url(#kg-\' + an.coin.encre + \')"'), 'les arcs ne pointent pas vers le dégradé de leur coin');
  assert(HTML.includes('gradientUnits="userSpaceOnUse"'), 'le dégradé doit suivre les coordonnées du cadran');
});
gate('le déploiement du cadran est conditionné, jamais systématique', () => {
  assert(HTML.includes('signerCadran'), 'la signature du cadran est absente');
  assert(HTML.includes("(redeploie ? ' anime' : '')"), 'la classe « anime » n\'est plus conditionnelle');
  assert(!/signerCadran\(\)\s*\{[^}]*taches/.test(HTML),
    'la signature ne doit pas dépendre des tâches : le cadran se ré-animerait à chaque validation');
  assert(HTML.includes('@keyframes deploi-arc'), 'l\'animation de déploiement est absente');
});
gate('les zones de toucher du cadran ne sont jamais animées', () => {
  const CSS = HTML.slice(HTML.indexOf('<style>'), HTML.indexOf('</style>'));
  const regles = CSS.split('}').filter(r => /animation:\s*deploi/.test(r));
  assert(regles.length > 0, 'aucune règle de déploiement trouvée');
  const fautives = regles.filter(r => r.includes('.arc-touche'));
  assert(fautives.length === 0, 'les zones de toucher sont animées : le cadran deviendrait insensible au doigt');
  return `${regles.length} règles vérifiées`;
});
gate('les préférences de mouvement réduit sont respectées', () => {
  assert(HTML.includes('prefers-reduced-motion'), 'règle CSS absente');
  assert(HTML.includes('matchMedia(\'(prefers-reduced-motion:reduce)\')'), 'garde JS absent (confettis)');
});
gate('la page reste un document HTML valide et complet', () => {
  assert(HTML.trim().startsWith('<!doctype html>'), 'déclaration de type manquante');
  assert(HTML.includes('<meta name="viewport"'), 'balise viewport manquante');
  assert(HTML.trim().endsWith('</html>'), 'document non refermé');
  eq((HTML.match(/<script>/g) || []).length, 1, 'nombre de blocs script');
});

/* ═══════════════════════════════════════════════════════════════
   Résumé
   ═══════════════════════════════════════════════════════════════ */
console.log('\n\x1b[1mKAIROS — gates\x1b[0m');
console.log(details.join('\n'));
const total = passes + echecs;
console.log(
  echecs === 0
    ? `\n\x1b[32m\x1b[1m✓ ${passes}/${total} gates au vert.\x1b[0m\n`
    : `\n\x1b[31m\x1b[1m✗ ${echecs} gate(s) en échec sur ${total}.\x1b[0m\n`
);
process.exit(echecs === 0 ? 0 : 1);
