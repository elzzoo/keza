# Audit KEZA / Xalifly, 21 décembre 2026 (Claude Opus 5.5)

Base auditée : `d4406c4` (production). Audit précédent : [13/12](2026-12-13-audit-360.md).

## Méthode

- Une vraie recherche en production : Paris CDG → Dakar, aller-retour du 20 au 27 janvier 2027, économie, 1 passager. Chaque chiffre affiché a été remonté jusqu'au code.
- Inventaire des 75 routes API : authentification, limite de débit, validation.
- En-têtes de sécurité, `npm audit --omit=dev`, erreurs Sentry et Vercel sur 5 jours.
- Relecture critique du code livré depuis le 15/12 (tarifs à statut, taxe de départ, calculateurs).

Non couvert : lecture complète du moteur de prix, audit mobile, mesures Lighthouse, autres corridors. Une seule recherche ne prouve pas la fréquence des défauts.

## Verdict

La sécurité et l'exploitation sont solides. La vérité des prix ne l'est pas encore : sur le corridor pilote, le **meilleur prix affiché est probablement fictif** et marqué « Vérifié ». C'est la même promesse cassée que le 13/12, par une autre porte.

## P0 : vérité des prix

### 1. Offres Duffel de test affichées comme « Vérifié »

Observé : « Meilleur prix 379,90 $, Iberia, direct, 6 h 12, Vérifié ». Plus bas dans la liste, Vueling et ITA Airways sont proposées vers Dakar. Iberia n'opère pas de vol direct Paris–Dakar, et ni Vueling ni ITA ne desservent Dakar.

Cause probable : la production utilise la clé Duffel de test, d'après nos échanges précédents. Je n'ai pas lu la variable. En mode test, Duffel génère des offres fictives. Or le code ne lit jamais le champ `live_mode` des offres (`lib/duffelProvider.ts`). La confiance `HIGH` devient « Vérifié » (`lib/paymentPaths.ts:41`), et le filtre « Tarif fournisseur » compte 8 tarifs.

Correctif autonome : en production, écarter les offres `live_mode: false` (ou les marquer « tarif de démonstration », hors verdict). Correctif définitif : passer Duffel en mode réel, ce qui demande votre accord.

## P1 : chiffres faux ou contradictoires

### 2. Compagnies sans alliance proposées « via l'alliance »

Observé : Air Sénégal et Corsair « via Asiana Airlines Club (alliance) ». Les deux sont indépendantes (`lib/alliances.ts:86`, `:94`). De plus, Asiana est encore « Star Alliance » dans `lib/globalPrograms/data.ts:272`, alors que `lib/alliances.ts:50` note sa sortie de Star le 16/12. Cause exacte du rattachement à confirmer.

### 3. Programme hors alliance sur un vol Vueling

Observé : « Miles via l'alliance, Malaysia Airlines Enrich, Vol : Vueling ». Vueling n'est pas membre de oneworld. Ce défaut vient du même mécanisme que le n° 2.

### 4. Économie « tarif jeune » gonflée

Observé : « Air France, jusqu'à 30 %, soit environ 56,79 $ … hors taxes ». 56,79 $ correspondent à 30 % de 189,29 $. Or la seule carte Air France affichée est un prix estimé de 378 à 492 $, avec la mention « aucun vol confirmé ». Trois erreurs (`lib/statusFareHints.ts`) :
- le calcul accepte des résultats estimés ;
- le prix de base ne correspond pas au prix affiché ;
- le pourcentage s'applique au prix taxes comprises alors que le texte dit « hors taxes ».

Correctif : ne garder que les tarifs confirmés, partir du prix affiché et ne plus afficher de montant tant qu'on ne connaît pas la part hors taxes. Ce défaut vient de mon propre code du 15/12.

### 5. « Plus bas prix, toutes dates » calculé sur deux mois

Observé : en haut de page, « 213 $, toutes dates » ; juste en dessous, le calendrier affiche 189 $ en mars. Le chiffre du haut ne couvre que le mois en cours et le suivant (`app/flights/[route]/page.tsx:89-102`).

### 6. Devise ignorée

Le prix du haut de page est écrit en dollars en dur (`app/flights/[route]/RoutePageClient.tsx:321`), comme le texte de FAQ (`page.tsx:177`). Le calendrier, lui, respecte la devise choisie : un utilisateur en euros voit les deux devises sur la même page.

## P2

7. Valeurs des miles datées du 28/05/2026 : sept mois, affichées « à revalider ». Tous les coûts en miles en dépendent.
8. Textes centrés sur les États-Unis pour un public français : Amex MR, Chase et Citi dans le texte de la page route ; transferts de points détaillés « pour les cartes américaines » seulement. Le même conseil de saison générique (« octobre-novembre ») s'affiche sur toutes les routes, y compris Paris–Dakar.
9. Resend refuse les e-mails de sauvegarde (403) et d'alerte technique, tous les jours depuis le 16/12. Action de votre côté : vérifier le domaine d'envoi.
10. `npm audit --omit=dev` : 19 vulnérabilités (9 hautes), dont `zod` transitive via `inngest`. Les correctifs proposés sont majeurs (pas de `--force`).
11. Script Plausible en 404 : les statistiques d'audience ne sont pas collectées.
12. Une connexion Google échouée le 18/12 (« State cookie was missing »). Cas isolé, à surveiller.

## Ce qui tient

- En-têtes de sécurité complets : CSP avec nonce, HSTS preload, `frame-ancestors 'none'`.
- Toutes les routes admin, tableau de bord et cron sont protégées. La route de test est fermée en production.
- Liens de gestion des alertes signés (HMAC), signature du webhook de paiement vérifiée, limite de débit sur presque toutes les routes.
- CI verte, 2 807 tests Jest, 43 tests de bout en bout. Pages en 0,5 à 0,8 s.
- Avertissements de prudence bien en place sur les résultats (« à vérifier », « chiffre estimé », tarification dynamique Delta).

## Ordre recommandé

1. P0 n° 1 : écarter les offres Duffel de test en production (autonome), puis décider du mode réel.
2. N° 4 : corriger mon calcul d'économie des tarifs jeunes.
3. N° 2 et 3 : règle d'alliance pour les compagnies indépendantes et mise à jour d'Asiana.
4. N° 5 et 6 : plus bas prix exact et dans la bonne devise.
5. N° 7 : revalider les valeurs des miles.

## Suivi des corrections (21/12)

| N° | État |
| --- | --- |
| 1 | Corrigé : en production, les offres Duffel `live_mode: false` sont écartées (`shouldDropTestOffer`). Pour réutiliser une clé de test : `DUFFEL_ALLOW_TEST_OFFERS=true`. Le mode réel reste à décider. |
| 2 | Corrigé : un programme sans alliance connue, ou indépendant, ne s'applique plus qu'à sa propre compagnie (`costComparisonEngine`, `optionBuilder`). Asiana est passée en indépendante. |
| 3 | Corrigé : Vueling et Level ne sont plus classées oneworld ; elles reçoivent les seuls Avios (Iberia, British Airways). Tests de non-régression : ils échouent sans le correctif. |
| 4 | Corrigé : plus de montant estimé ; seulement le pourcentage publié, « sur le tarif hors taxes », et uniquement pour des vols confirmés. |
| 5 | Corrigé : le libellé dit « ce mois-ci et le suivant », la période réellement couverte. |
| 6 | Corrigé : le prix suit la devise choisie ; le texte de FAQ dit « $ US ». |
| 7 | Ouvert : revalider les valeurs des miles demande une recherche de marché sourcée. |
| 8 | Corrigé en partie : texte de page route neutre (American Express et autres programmes), conseil de saison Paris–Dakar revu. L'e-mail de newsletter cite encore Amex MR et Chase UR. |
| 9 à 12 | Hors code ou à surveiller (Resend, dépendances majeures, Plausible, connexion Google). |

Vérifié en production après publication (`38a949f`, cache de recherche passé en `v42`) : Paris → Dakar du 20 au 27 janvier ne renvoie plus d'offre Duffel ni de programme Asiana. Il reste 3 lignes estimées (Air Sénégal, Air France, Corsair) et aucun tarif confirmé. Sans Duffel en mode réel, le corridor pilote n'a pas de prix vérifiable.
