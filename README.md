# dispatch. — Taxi & VTC

Plateforme de dispatch pour groupes de chauffeurs taxi / VTC qui travaillent via WhatsApp ou Telegram.
Chaque dispatcheur (client) a **son propre espace privé** : ses chauffeurs, ses courses, sa carte, ses statistiques.

Une idée de **digibaf@cherif** · 07 83 56 28 23

## Ce que fait l'application

**Dispatcheur (tableau de bord)**
- Carte en direct des chauffeurs en ligne (OpenStreetMap)
- Création de course (adresses OpenStreetMap, prix, client, réservation)
- Message prêt à partager dans WhatsApp / Telegram avec le lien de la course
- Classement des chauffeurs par **temps de trajet réel** jusqu'au client
- Attribution manuelle en un clic, ou automatique au volontaire le plus proche
- Une course = un seul chauffeur
- Suivi en direct : en route, arrivé, client à bord, client déposé
- **Preuve GPS** à chaque étape, alerte si validée à plus de 500 m du bon endroit, trajet enregistré
- Gestion des chauffeurs (validation, blocage, retrait), historique, statistiques, réglages

**Chauffeur (application installable sur Android)**
- Bouton en ligne / hors ligne : GPS actif seulement en ligne ou en course, position effacée hors ligne
- Liste des courses, « J'accepte » depuis le lien du groupe
- Navigation Waze / Google Maps, appel du client
- Étapes vérifiées par GPS, historique et total

**Propriétaire de la plateforme (`#/super`)**
- Création des codes de licence (un code = un client)
- Liste des clients, suspension / réactivation d'un espace

## Coût : 0 €

Firebase (offre gratuite Spark, sans carte bancaire) + OpenStreetMap + OSRM + GitHub Pages.
Pas de Google Maps API, pas de Twilio, pas d'API WhatsApp payante.

## Démo

Le dossier `/demo/` du site contient une version 100 % navigateur, sans Firebase, avec 5 chauffeurs fictifs qui roulent dans Paris et répondent aux courses. Idéale pour montrer l'application à un prospect.

## Guides

- [Installation (Firebase + mise en ligne)](docs/INSTALLATION.md)
- [Vendre à un client : codes de licence](docs/VENDRE.md)
- [Guide du dispatcheur](docs/GUIDE-DISPATCHEUR.md)
- [Guide du chauffeur](docs/GUIDE-CHAUFFEUR.md)

## Développement

```bash
npm install
npm run dev                 # application (après avoir rempli src/firebase-config.js)
VITE_DEMO=1 npm run dev     # démo sans Firebase
npm run test:rules          # 63 tests des règles de sécurité
VITE_FAKE=1 npx vite build --outDir dist-test && npm run test:e2e   # test complet navigateur
```

## Limites de l'offre gratuite

- Le GPS du chauffeur est envoyé quand l'application est ouverte (écran allumé ; l'application garde l'écran allumé en service).
- L'attribution automatique fonctionne quand le tableau de bord du dispatcheur est ouvert.
- Les alertes sont des sons et vibrations, quand l'application est ouverte.
- Offre Spark : 100 connexions simultanées et 1 Go de données par projet Firebase. Au-delà, utiliser un projet Firebase par client (voir le guide de vente).
