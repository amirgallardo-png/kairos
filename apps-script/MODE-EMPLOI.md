# Créer le pont vers ton Google Drive

À faire **une seule fois**, environ 5 minutes. Aucune ligne de code à écrire :
il n'y a qu'à copier-coller un fichier et cliquer.

## Pourquoi un « pont » ?

Kairos garde tes tâches sur ton appareil. Pour qu'elles survivent à un
changement de téléphone, il faut en déposer une copie quelque part.

Plutôt que de passer par un service extérieur à qui confier tes données,
Kairos écrit **directement dans ton Drive, avec ton propre compte Google**.
Le « pont » est un petit script qui vit chez Google, dans ton compte, et qui
n'a le droit que d'écrire dans un dossier `Kairos`. Aucune clé, aucun serveur,
aucun intermédiaire.

---

## Les étapes

### 1. Ouvrir l'éditeur de scripts Google

Va sur **https://script.google.com** et connecte-toi avec ton compte Google
(le même que ton Drive).

Clique sur **Nouveau projet**.

### 2. Coller le code

Une fenêtre s'ouvre avec un fichier `Code.gs` contenant quelques lignes.

1. Sélectionne **tout** ce qu'il y a dedans et supprime-le
2. Ouvre le fichier `apps-script/Code.gs` du projet Kairos
3. Copie **tout** son contenu et colle-le à la place
4. En haut, clique sur l'icône de disquette (**Enregistrer**)

Donne un nom au projet quand il te le demande, par exemple `Pont Kairos`.

### 3. Déployer

1. En haut à droite, clique sur **Déployer** → **Nouveau déploiement**
2. Clique sur l'engrenage à côté de « Sélectionner le type » → choisis
   **Application Web**
3. Remplis :
   - **Description** : `Pont Kairos`
   - **Exécuter en tant que** : **Moi** (ton adresse)
   - **Qui a accès** : **Tout le monde**
4. Clique sur **Déployer**

### 4. Autoriser

Google va demander une autorisation. C'est normal : tu autorises **ton propre
script** à écrire dans **ton propre Drive**.

1. Clique sur **Autoriser l'accès**
2. Choisis ton compte
3. Un écran orange dit « Google n'a pas validé cette application ». C'est
   attendu : cette application, c'est la tienne, elle n'est publiée nulle part.
   Clique sur **Paramètres avancés**, puis sur **Accéder à Pont Kairos
   (non sécurisé)**
4. Clique sur **Autoriser**

### 5. Récupérer l'adresse

Google affiche une **URL d'application Web** qui ressemble à :

```
https://script.google.com/macros/s/AKfycbx…/exec
```

**Copie-la.**

### 6. La donner à Kairos

1. Ouvre Kairos
2. Touche le bouton en forme de **nuage** en haut de l'écran
3. Colle l'adresse dans le champ **Adresse du pont**
4. Touche **Tester et retenir** → tu dois lire « Pont joignable ✓ »
5. Touche **Copie auto : arrêtée** pour l'activer

C'est fini. À partir de là, Kairos dépose une copie de tes tâches dans ton
Drive, dans le dossier **Kairos**, sans que tu aies à y penser.

---

## Ce que tu trouveras dans ton Drive

Dans **Mon Drive / Kairos** :

| Fichier | À quoi il sert |
|---|---|
| `kairos-dernier.json` | La copie la plus récente. C'est celle que « Restaurer » relit. |
| `kairos-2026-08-22.json` | Une copie par jour. Ton historique. |

Les fichiers datés sont ta protection : si une fausse manœuvre efface des
tâches et que la copie automatique enregistre l'erreur, la version de la
veille est toujours là.

---

## Changer de téléphone, ou réinstaller

1. Ouvre Kairos sur le nouvel appareil
2. Touche le bouton **nuage**
3. Colle la même adresse de pont, touche **Tester et retenir**
4. Touche **Restaurer depuis Drive**
5. Kairos te dit ce qu'il a trouvé et ce qu'il va remplacer — confirme

Si tu te trompes, le bouton **Annuler** de l'écran principal revient en
arrière.

---

## Questions que tu te poses peut-être

**« Qui a accès : Tout le monde » — mes tâches sont publiques ?**
Non. Cela veut seulement dire que Google n'exige pas de connexion pour
*appeler* l'adresse. Or cette adresse est secrète et impossible à deviner, et
le script n'écrit que dans ton Drive à toi. Personne ne peut lire tes tâches
sans connaître cette adresse. Ne la publie simplement nulle part.

**Et si je perds l'adresse ?**
Retourne sur script.google.com, ouvre ton projet, **Déployer** → **Gérer les
déploiements**. Elle y est.

**Est-ce que ça marche sans réseau ?**
Kairos fonctionne entièrement hors ligne. La copie vers Drive attend
simplement le retour de la connexion.

**Est-ce que ça consomme mon espace Drive ?**
Une copie pèse environ 15 Ko — l'équivalent d'une petite photo pour une année
entière de sauvegardes quotidiennes.
