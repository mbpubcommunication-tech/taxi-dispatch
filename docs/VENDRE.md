# Vendre l'application à un client (un dispatcheur)

## Le principe

- Vous êtes le **propriétaire** de la plateforme (page `#/super`).
- Pour chaque client, vous créez un **code de licence** (`DSP-XXXX-XXXX`).
- Le client crée son espace avec ce code : il devient l'admin de **son** espace.
- Ses chauffeurs, ses courses, ses positions GPS ne sont visibles **que par lui**. Vous-même ne les voyez pas.
- S'il ne paie plus : bouton **Suspendre** dans `#/super`. Son espace (admin et chauffeurs) est bloqué jusqu'à **Réactiver**.

## Étapes pour un nouveau client

1. Ouvrir `https://…/#/super` → saisir le nom du client → **Créer un code**.
2. Bouton **WhatsApp** (ou **Copier le message**) : le client reçoit le lien `…/#/creer` et son code.
3. Le client ouvre le lien, saisit le nom de sa société, le code, ses coordonnées : son tableau de bord s'ouvre.
4. Dans **Chauffeurs**, il envoie le lien d'invitation dans son groupe WhatsApp ; il valide chaque chauffeur inscrit.

Un code ne sert qu'une seule fois.

## Montrer l'application avant la vente

Envoyez le lien de la démo (`…/demo/`) : boutons **Dispatcheur** et **Chauffeur** pour se connecter en un clic, 5 chauffeurs fictifs qui roulent et répondent aux courses.

## Combien de clients sur un projet Firebase gratuit ?

L'offre gratuite permet 100 connexions simultanées et 1 Go stocké par projet. Comptez environ 3 à 5 petits groupes (20 chauffeurs chacun) par projet.
Pour un gros client, créez-lui un projet Firebase à son nom (sur son propre Gmail) et un site à part : il reste à 0 € et ne dépend pas des autres.
