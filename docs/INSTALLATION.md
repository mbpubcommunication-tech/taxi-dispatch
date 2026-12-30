# Installation (environ 15 minutes, 0 €)

## 1. Créer le projet Firebase

1. Ouvrir https://console.firebase.google.com avec un compte Gmail.
2. **Créer un projet** → nom `taxi-dispatch` → désactiver Google Analytics → Créer.
3. Menu **Créer → Authentication** → Commencer → **E-mail/Mot de passe** → Activer → Enregistrer.
4. Menu **Créer → Realtime Database** → Créer une base de données → emplacement **europe-west1 (Belgique)** → démarrer en **mode verrouillé**.
5. Onglet **Règles** de la base : tout effacer, coller le contenu du fichier `database.rules.json`, puis **Publier**.
6. Roue dentée → **Paramètres du projet** → « Vos applications » → icône **</>** (Web) → nom `dispatch` → Enregistrer.
   Firebase affiche un bloc `firebaseConfig = { apiKey: …, databaseURL: … }`. Copier ces valeurs.
7. Authentication → **Paramètres → Domaines autorisés** → Ajouter le domaine du site (ex. `mbpubcommunication-tech.github.io`).

Aucune carte bancaire n'est demandée sur l'offre Spark.

## 2. Mettre la configuration dans l'application

Remplir `src/firebase-config.js` avec les valeurs copiées (ces clés sont publiques par conception ; la sécurité vient des règles).

## 3. Mettre en ligne (GitHub Pages)

1. Envoyer le projet sur GitHub (branche `main`).
2. Dépôt → **Settings → Pages** → Source : **GitHub Actions**.
3. Chaque envoi sur `main` teste les règles puis publie le site :
   - application : `https://<compte>.github.io/<dépôt>/`
   - démo : `https://<compte>.github.io/<dépôt>/demo/`

## 4. Devenir propriétaire de la plateforme

Ouvrir `https://…/#/super` et créer votre compte : **le premier compte créé ici devient propriétaire, définitivement**. Faites-le tout de suite après la mise en ligne.

## Mettre à jour les règles

Après toute modification de `rules/build-rules.mjs` : `node rules/build-rules.mjs`, puis recoller `database.rules.json` dans la console Firebase.
