# Stock Liban sur Seine – installation

Application de gestion du stock, installable sur Android (et iPhone), avec le stock partagé entre tous les téléphones de l'équipe. Elle fonctionne aussi sans internet : les changements sont envoyés dès que la connexion revient.

## 1. Créer la base de données gratuite (Firebase, environ 10 min, sur ordinateur)

1. Allez sur https://console.firebase.google.com et connectez-vous avec un compte Google.
2. **Créer un projet** : nommez-le par exemple `liban-sur-seine-stock`. Vous pouvez désactiver Google Analytics.
3. Menu de gauche **Créer > Firestore Database > Créer une base de données** :
   - emplacement : `eur3 (Europe)` ;
   - mode : **production**.
   - Onglet **Règles** : remplacez tout par le contenu du fichier `firestore.rules`, puis **Publier**.
4. Menu **Créer > Authentication > Commencer** :
   - onglet **Mode de connexion** : activez **Adresse e-mail/Mot de passe** ;
   - onglet **Utilisateurs > Ajouter un utilisateur** : créez votre compte, puis un compte par employé.
5. Roue dentée **Paramètres du projet > Vos applications > icône Web `</>`** : donnez un nom, cliquez **Enregistrer l'application** (ne cochez pas Hosting). Copiez le bloc `firebaseConfig` affiché.
6. Collez ces valeurs dans le fichier `config.js` (ou envoyez-les à Claude, qui le fera pour vous).

## 2. Mettre l'application en ligne (Netlify, gratuit, 2 min)

1. Allez sur https://app.netlify.com/drop.
2. Glissez-déposez **le dossier** `stock-liban-pwa` entier dans la page.
3. Créez un compte gratuit quand Netlify le propose, sinon le site est supprimé au bout d'une heure.
4. Notez l'adresse obtenue, par exemple `https://liban-stock.netlify.app`.
5. Dans Firebase : **Authentication > Paramètres > Domaines autorisés > Ajouter un domaine**, puis collez cette adresse sans `https://`.

## 3. Installer sur le téléphone Android

1. Ouvrez l'adresse Netlify dans **Chrome**.
2. Touchez **« Installer l'application »** (le bouton dans l'application ou le menu ⋮ > *Installer l'application*).
3. L'icône **Stock LSS** apparaît sur l'écran d'accueil. Connectez-vous avec l'e-mail et le mot de passe créés à l'étape 1.

Sur iPhone : ouvrez l'adresse dans Safari > Partager > *Sur l'écran d'accueil*.

## Au premier lancement

Cliquez sur **« Charger le catalogue type »** (29 ingrédients courants d'une cuisine libanaise), corrigez les seuils et les prix, puis faites un **Inventaire** pour saisir les vraies quantités.

## Ajouter ou retirer un employé

Firebase > Authentication > Utilisateurs : **Ajouter un utilisateur**, ou menu ⋮ > *Désactiver le compte*.
