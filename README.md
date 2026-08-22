# Kairos — le cadran

Un anneau par coin de ta vie, un arc par tâche. Ce qui traîne remonte tout seul.

Application web installable, pensée pour un pouce sur un écran de téléphone.

## Ce qu'elle fait

- **Le cadran** — chaque coin de ta vie est un anneau, chaque tâche un arc.
  La longueur de l'arc porte la durée estimée, l'étendue de l'anneau porte la charge.
- **La poussière** — ce qu'on laisse traîner remonte de soi-même, sans rappel culpabilisant.
- **Le trio du jour** — trois choses, pas trente.
- **Attraper une idée** — `Dentiste demain 9h !haut ~10min #sante` se range tout seul.

## Comment ça marche

Tout vit sur l'appareil, en IndexedDB. L'application fonctionne entièrement
hors ligne et s'installe sur l'écran d'accueil.

Une copie de sauvegarde peut être déposée sur un Google Drive personnel via un
pont Apps Script — aucune clé d'API côté client, aucun serveur exposé, aucun
intermédiaire. Voir `apps-script/MODE-EMPLOI.md`.

## Lancer en local

```
npm start          # sert le dossier sur http://localhost:8643
npm run gates      # lance la batterie de tests
```

Sous Windows, `Lancer Kairos.bat` fait la même chose en double-clic.

## Tests

`gates/run.mjs` couvre la logique pure (poussière, tri, géométrie du cadran,
capture en langage naturel, coins, dates, annulation), la mémoire locale,
l'installabilité et la sauvegarde — plus un « contrat DOM » qui fige les
identifiants et classes dont dépend le JavaScript, pour qu'aucune retouche
visuelle ne casse une interaction en silence.
