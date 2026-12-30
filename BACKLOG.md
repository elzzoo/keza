# Backlog Xalifly (KEZA)


## Priorités au 30/12

Voir [l'audit 360](docs/audits/2026-12-30-audit-360.md) : C-01 à C-06 et C-10 à C-13 (C-07 fait le 30/12). Il remplace l'ordre du 28/12.

## Priorites au 28/12

Voir [audit du 28/12](docs/audits/2026-12-28-audit.md) : B-01 couverture aller-retour, B-02 prix en direct (accord), B-03 adresses de contact (domaine tiers), B-04 domaine et e-mails, B-05 sauvegarde, puis B-06 a B-08. Les P0 passent avant toute nouvelle idee d'economie.

## Backlog courant - 2026-12-13

Base `80e8490`. Preuves : [audit 360 du 13/12](docs/audits/2026-12-13-audit-360.md). Tout ce qui suit la section "Archives" est historique.

Regle : les prix justes d'abord. Aucune nouvelle fonctionnalite tant qu'un P0 est ouvert.

Le [journal d’orchestration](docs/orchestration/STATE.md#lot-produit-local-du-1312) suit les corrections locales P2-02, P2-03, P2-04 et P3-02 demandées sur la branche `codex/batch-f`.

### Autonome (ni paiement, ni auth, ni base, ni email reel)

| ID | P | Action | Taille |
| --- | --- | --- | --- |
| A-01 | fait 13/12 | Prix de groupe multiplie deux fois (Duffel, Amadeus). | S |
| A-02 | fait 13/12 | Aller-retour sans vol retour affiche au prix de l'aller. | S |
| A-03 | fait 13/12 | Travelpayouts : ne garder que le jour demande. | M |
| A-04 | fait 13/12 | Verdict unique : cartes, tri, badge "Meilleure offre" et bloc du haut comparent au billet le moins cher. | M |
| A-05 | fait 13/12 | Carte mobile : badges qui recouvrent le titre ; menu bureau tronque. | S |
| A-06 | P1 | Preuve du total = la plus faible des deux trajets. **fait 13/12.** | S |
| A-07 | P1 | Transfert de points presente comme achat de miles ; achat non source hors verdict principal. **fait 13/12.** | M |
| A-08 | P1 | Bonus expire servi depuis le cache. **fait 13/12.** | S |
| A-09 | P1 | Segment incompatible ignore si un transporteur independant est present. **fait 13/12.** | S |
| A-10 | P1 | Place vue liee a l'itineraire exact (vols, cabine, passagers). **fait 13/12.** | M |
| A-11 | P1 | Retirer "en temps reel", unifier le vouvoiement, expliquer l'ecart avec le calendrier. **fait 13/12 (ecart calendrier : libelle indicatif).** | S |
| A-12 | P1 | Partage et comparateur de dates : garder passagers et date retour. **fait 13/12.** | S |
| A-13 | P1 | Portefeuille : separer points source et miles cible. **fait 13/12.** | S |
| A-14 | P1 | Deux actions distinctes : voir le tarif / verifier chez le programme, avec fiche a copier. **fait 13/12.** | M |
| A-15 | P1 | Echeance commune Travelpayouts (12 s possibles pour un budget de 10 s). **fait 13/12.** | M |
| A-16 | P2 | Ne pas mettre en cache une panne ; taux de change avec expiration. **fait 13/12.** | S |
| A-17 | P2 | Source "REAL" reservee aux bareme reels ; remises affichees a part. **fait 13/12 (remises pas encore affichees dans l'interface).** | S |
| A-18 | P2 | Premier lot SSE sans attendre Amadeus ; resultats charges apres soumission. **fait 13/12.** | M |
| A-19 | P2 | Accessibilite (programmes, dates, modale) ; scan des dependances en CI. **fait 13/12 (analyse des dependances en signalement seul : alertes existantes a mettre a jour).** | M |
| A-21 | P2 | `e2e/search.spec.ts` : parcours de recherche simulés et ajoutés au job E2E. Les 15 tests API qui exigent des fournisseurs sont ignorés par défaut. **Exécution Chromium à vérifier.** | S |
| A-20 | P2 | Vue par itineraire : tous les programmes et voies d'acquisition. **fait 13/12.** | L |

Livre le 13/12 apres relecture (`c0ca2b6`) : deduplication du webhook (V-04), `search.spec` en CI (A-21, P1-01), premier resultat plus tot sur cache lent, promesses gratuit/Pro exactes (P2-03), date et source des valeurs miles (P2-02), pages EN (P2-04), fonctions non livrees retirees (P3-02), vouvoiement, pages Reunion et Antananarivo.
P3-01 : découpage de `lib/alerts.ts` réalisé localement sur `codex/batch-j`. Les modules UI/data restent à traiter.
Reste sans accord : mesure de performance mobile (P2-05), mises a jour majeures (Next 16) sur branche a part.

### Demande votre accord

| ID | P | Action | Touche |
| --- | --- | --- | --- |
| V-01 | fait 13/12 | Revenus declarables anonymement (ancien P0-01, correctif `779e7e5` pret). | paiements |
| V-02 | fait 13/12 | Essai Pro renouvelable (ancien P0-02). | auth |
| V-03 | fait 13/12, a surveiller le 14/12 | Cron qui annonce un succes avant confirmation (ancien P0-03, correctif `fa85eec` pret). | emails |
| V-04 | P1 | Webhook Pro : mise a jour perdue possible ; checkout sans session. **Déduplication des livraisons identiques validée en Jest, déploiement en attente.** | paiements |
| V-05 | P1 | Alertes au nom d'un tiers, push vers URL arbitraire, emails dans les URL. **fait en partie 13/12 (preuve d'adresse a la creation et quota atomique restants).** **Quota atomique et double opt-in des alertes prix implémentés localement ; vérification en production en attente.** **preuve d'adresse (double opt-in) livree 13/12 ; envoi reel a confirmer par le proprietaire.** | auth, base, emails |
| V-06 | P1 | `/api/health` peut envoyer un email ; sauvegarde et restauration d'alertes non prouvees. **fait en partie 13/12 (sauvegarde/restauration non prouvee).** **restauration testee hors ligne 13/12 ; a repeter sur une vraie base.** | base, emails |
| V-07 | P1 | Alertes "sieges" et "miles" qui ne surveillent pas des places prime : renommer (autonome) puis refaire (base). **libelles corriges 13/12 (surveillance reelle a construire).** **Surveillance reelle bloquee : aucune source de disponibilite prime (accord fournisseur requis).** | base |

### Economies de voyage - vision du 15/12 (prix net le plus bas de A a B)

Fil conducteur : le moteur repond a "quel est le prix net le plus bas, pour MON profil et MON portefeuille ?". Chaque donnee affichee porte une source et une date de verification. Les pratiques contraires aux conditions des compagnies (ville cachee, billets jetables) ne sont jamais proposees sans etiquette de risque.

| ID | Impact | Faisabilite | Idee |
| --- | --- | --- | --- |
| E-01 | fort | facile | Tarifs reserves a un statut (etudiant, jeune, senior, enseignant, ONG, diaspora/visite famille, pelerin, marin), jeu de donnees source et date. |
| E-02 | fort | moyen | Prix net : taxes par pays de depart (taxe de solidarite FR, APD UK, Allemagne) et surcharges carburant des billets en miles = cout reel en euros des miles. |
| E-03 | fort | moyen | Profil de portefeuille (pays, cartes, soldes, statuts) : le meme vol a un prix net different par personne. |
| E-04 | moyen | facile | Escales gratuites ou offertes (hotel, nuit) : deux destinations pour un billet. Jeu de donnees petit. |
| E-05 | fort | moyen | Positionnement : depart depuis un hub voisin ou billets separes (risque de correspondance chiffre, trajet vers l'aeroport inclus). |
| E-06 | moyen | facile | Calendrier des bonus de transfert et promos de miles : "attendez, un bonus est prevu dans 3 semaines" + alerte. Base des bonus deja presente. |
| E-07 | moyen | moyen | Empilement : carte a points + cashback + bon d'achat remise + assurance carte, total detaille. |
| E-08 | faible | difficile | Paiement en devise locale / pays de vente (conseil d'abord, pas d'automatisation). |
| E-09 | moyen | moyen | Cout total du voyage : bagages, sieges, transfert aeroport, nuit d'hotel (points). |
| E-10 | moyen | moyen | Modes alternatifs (train+avion, bus, ferry, covoiturage) quand ils battent l'avion sur le cout total. |
| E-11 | moyen | moyen | Reclamation apres coup (indemnite retard/annulation, jusqu'a 600 EUR en Europe) : assistant qui pre-remplit le dossier. |

Avance 16/12 (E-02) : `data/departureTaxes.ts` (GB et DE officiels, FR a confirmer). Affiche depuis le 16/12 sur les resultats long-courriers au depart du Royaume-Uni, de l'Allemagne et de la France (note informative, sans promesse d'economie). Reste : taxes d'autres pays, bandes moyen-courrier, comparaison avec des aeroports voisins reels (E-05).

Revue critique par Codex le 15/12 (investisseur sceptique + juridique/donnees) : ordre revu. Pilote sur UN corridor (Paris <-> Dakar, deux sens separes, 1 a 2 bagages), a mesurer sur 30 recherches et 10 entretiens : prix retrouve au paiement, economie face au meilleur tarif public, temps de verification.

Ordre : E-09 (cout total, besoin de Duffel reel = accord) > E-01 (autonome, en cours) > E-05 > E-02 + E-03. Rabaisses : E-04, E-06, E-11 ; E-07 (empilement) abandonne pour l'instant ; E-08 devient un test sur le montant final payable, pas un conseil generique.
Avance 21/12 : page `/astuces` (`/en/savings-tools`) avec trois calculateurs sur chiffres saisis : positionnement (E-05), billet flexible (E-13), qui paie (E-12). Reste pour E-05 : comparer automatiquement les prix des aeroports voisins (recherches supplementaires).

Libelles obligatoires : "billets separes, correspondance a votre charge" (E-05) ; "eligibilite et disponibilite a confirmer" (E-01) ; "indicatif" tant qu'aucun devis du programme (E-02). Portefeuille : saisie declarative, aucun identifiant ni numero de carte (RGPD, E-03). Ville cachee : exclue, etiquette "risque contractuel" si jamais affichee.

| ID | Idee ajoutee par la revue |
| --- | --- |
| E-12 | "Qui paie le billet ?" : carte du payeur en France contre transfert d'argent puis achat local, frais et change compris (diaspora). |
| E-13 | Seuil de rentabilite du billet flexible : a partir de quelle probabilite de changement il devient interessant. |
| E-14 | Fenetre de presence ("a Dakar du 20 au 27") : dates autour de la fenetre, nuits reellement payees (hebergement chez des proches). |
| E-15 | Deux voyages deja prevus : deux A/R contre quatre allers simples contre offres multi-trajets. |
| E-16 | Devis d'agence locale contre prix en ligne sur le meme vol (franchise, conditions, frais d'emission). |

### Decisions exterieures

Duffel en production, message a Seats.aero, avis juridique, premier corridor et 10 entretiens.

Fermes depuis le 18/10 : P0-04 (cache par profil), en-tete Amadeus de P1-04.

## Archives - backlog du 2026-10-18 (non a jour)

Base `e1bb3d5` sur `main`. Audit et preuves: [audit 360](docs/audits/2026-10-18-audit-360.md). Les sections sous "Archives" ci-dessous sont des notes historiques du 2026-09-16, **pas** le backlog actif.

### Livrés depuis les anciens audits

- Next.js 15, routes FR/EN et SEO multilingue sur les pages principales.
- Moteur multi-fournisseur (Travelpayouts, Duffel, Amadeus), tests d'enrichissement et streaming.
- Alertes avec tokens de gestion, limitation de debit, lecture Postgres prioritaire et repli Redis quand le flag est actif.
- Dashboard admin protege et metriques de recherche issues de Postgres.
- CI lint, TypeScript, Jest et budget bundle. Production `e1bb3d5`, `/api/health` Redis OK le 2026-10-18.

### P0 - Verite, securite et revenus

| ID | Action | Critere de fin | Taille |
| --- | --- | --- | --- |
| P0-01 | Fermer ou authentifier `/api/analytics/conversion`; ne comptabiliser du revenu qu'apres paiement/reservation verifie. | Un anonyme ne peut plus ecrire `conversionValue`; dashboard distingue ventes confirmees et clics; tests d'abus. | M |
| P0-02 | Rendre l'essai Pro unique et atomique; retirer son attribution du rendu global et de la session repetee. | Aucune reattribution apres expiration, meme sous concurrence; test de non-regression. | M |
| P0-03 | Fiabiliser le dispatch du cron quotidien (attente ou file durable, retry, etat final). | Aucun job annonce declenche avant confirmation; incidents observables et rejouables. | M |
| P0-04 | Isoler `userPrograms` du cache de recherche classic/stream. | Deux profils miles differents ne recuperent pas la meme `optimization`; tests du cache et fallback. | M |
| P0-05 | Qualifier les prix/deals "live" par source, fraicheur et disponibilite reservable. | Zero estimation/cache presente comme tarif live garanti; validation sur 3 corridors. | L |

### P1 - Exploitation et contrats

| ID | Action | Critere de fin | Taille |
| --- | --- | --- | --- |
| P1-01 | Reactiver les E2E critiques dans la CI. | Recherche, alerte, connexion, checkout et navigation FR/EN passent sur `main`. | M |
| P1-02 | Etendre health/alerting a Postgres, fournisseurs et livraison de jobs/emails. | Incident simule remonte au tableau admin et a une alerte; runbook. | M |
| P1-03 | Verifier l'email avant activation d'alerte; aligner quota API avec essai Pro. | Un tiers ne peut pas saturer le quota d'une autre adresse; tests d'abus. | M |
| P1-04 | Reconciler analytics Redis/Postgres et origine des evenements; corriger l'en-tete Amadeus. | Metriques attribuables aux parcours reels, sources exactes. | M |
| P1-05 | Supprimer les emails bruts des URLs de pixels/gestion; verifier retention et privacy. | Identifiants opaques et politique coherente avec les logs. | M |
| P1-06 | Verifier sauvegarde/restauration et parite Postgres alertes en prod; actualiser le runbook. | Bascule et rollback testes, preview isolee. | M |
| P1-07 (fait 2026-10-18) | Exiger `returnDate` pour `roundtrip`. | 400 sur aller-retour incomplet; aucune reponse aller-simple mal etiquetee. | S |

### P2 - Experience et croissance

| ID | Action | Critere de fin | Taille |
| --- | --- | --- | --- |
| P2-01 | Refaire le parcours mobile recherche -> preuve -> decision -> alerte. | 5 tests utilisateurs et mesure d'abandon/conversion avant/apres. | L |
| P2-02 | Rafraichir et documenter les valeurs miles (home: revue affichee mai 2026). | Date, source, methode et seuil de peremption par programme. | M |
| P2-03 | Clarifier "100% gratuit" face a l'offre Pro payante. | Promesse coherente entre home, alertes, Pro et checkout. | S |
| P2-04 | Completer l'audit i18n/SEO secondaire. | Hreflang, canonicals, traductions et liens EN verifies par tests. | M |
| P2-05 | Mesurer CWV/latence et cout de `RootLayout` avant optimisation. | Baseline mobile/desktop, budgets par route, gains mesures. | M |

### P3 - Architecture et marches

| ID | Action | Critere de fin | Taille |
| --- | --- | --- | --- |
| P3-01 | Decouper `lib/alerts.ts` et les gros modules UI/data par responsabilite. | Contrats stables, tests verts, collaboration IA plus sure. | L |
| P3-02 | Classer les features placeholder/experimentales (balance sync, multi-leg, ML). | Statut `live/experimental/off` documente, promesses non livrees retirees. | M |
| P3-03 | Choisir les marches selon une matrice corridors x sources x devises x programmes. | Seuil minimal de resultats fiables par marche avant expansion. | M |

Regle: un sprint = un resultat utilisateur mesure + ses tests. Codex integre les changements transversaux; Claude peut prendre des taches bornees sans chevauchement de fichiers, avec rapport avant integration.

## Archives - constat du 2026-09-16 (non a jour)

> Document vivant. État au 2026-09-16. Items marqués **[Claude — analyse]** viennent de cette session (analyse/proposition uniquement, rien commité). Items marqués **[Codex]** viennent des sprints prod en cours ce soir sur `main`.

## Derniers sprints livrés
- `7fdfe4e` — backup Redis : ajout des métadonnées de namespace/env dans l'export critique et l'email de cron.
- Sprint en cours — migration progressive alertes Redis -> Postgres : ajout d'un statut de parité admin avant bascule de lecture.
- `7bb19ed` — i18n navigation/footer : ajout de `/en/legal`, `/en/privacy`, `/en/entreprises`, correction des liens EN et test Footer.
- `8b6ac10` — conformité privacy : alignement des politiques FR/EN avec auth, stockage local et Sentry.
- `9f1b238` — alerting automatique quand le health daily cron passe `stale` ou `degraded`.

## Backlog proposé par Codex (rappel)
1. Redis namespace par environnement + stratégie backup/export (metadata backup livré, exports manuels/cron opérationnels)
2. Alerting automatique quand cron health = stale/degraded (livré)
3. Nettoyage des `logWarn`/`logError` bruyants
4. Migration progressive des alertes utilisateurs de Redis vers Postgres (dual-write + backfill + statut de parité + garde-fou backup/confirmation en cours)
5. i18n URL réelle `/en` `/fr` + hreflang
6. Continuer à réduire les gros modules UI/data restants
7. Dev-experience : le build local pouvait se suspendre sur `sentry-cli releases new` quand `SENTRY_AUTH_TOKEN` était présent dans `.env.local`; corrigé en limitant l'upload Sentry aux builds CI/Vercel.

## Nouveaux items — analyse de ce soir

### Bundle
**[Claude — analyse]** Voir résultats détaillés de `ANALYZE=true npm run build` ci-dessous (section Bundle).

### Dette structurelle — fichiers volumineux
**[Claude — analyse]** `lib/globalPrograms.ts` (837 lignes) et `app/admin/page.tsx` (704 lignes) sont les deux plus gros fichiers restants après les extractions moteur. Propositions de découpage détaillées dans `docs/architecture.md` section 5.
Priorité : basse-moyenne. Risque d'implémentation : faible pour `globalPrograms.ts` (fichier de données pures), faible-moyen pour `admin/page.tsx` (extraction de présentation autour d'un fetch de données admin).

### Bug de données trouvé en passant
**[Claude — analyse, corrigé]** `lib/globalPrograms.ts` définissait `"Finnair Plus"` deux fois. Corrigé par Claude dans `f84a88b` avec un test de non-régression (`__tests__/lib/globalPrograms.test.ts`).

## Bundle — résultats `ANALYZE=true npm run build`

**[Claude — analyse]** Build de prod avec `ANALYZE=true` exécuté le 2026-09-16, rapports générés dans `.next/analyze/{client,nodejs,edge}.html` (non commités, ignorés par git). Tailles réelles extraites du blob de données de webpack-bundle-analyzer, pas de la sortie texte de Next (plus précise que le tableau `next build`).

### Chiffres de référence (sortie `next build`)
- First Load JS partagé par toutes les pages : **228 kB**, réparti en 3 chunks (53.4 kB, 39.1 kB, 132 kB) + 3.8 kB divers
- Pages quasi-statiques (mentions légales, confidentialité, robots.txt…) : ~229-230 kB — c'est le vrai plancher incompressible de l'app aujourd'hui
- Pages les plus lourdes : `/destinations/[iata]` (314 kB), `/flights/[route]` et `/en/flights/[route]` (313 kB) — attendu, ce sont les pages avec le moteur de recherche complet (SearchForm, Results, AirportPicker) ; pas une anomalie
- Middleware : 106 kB (edge runtime, calcul CSP/geo/auth par requête)

### Constat n°1 — Sentry Session Replay pesait une part disproportionnée du bundle partagé
`@sentry-internal/replay` apparaît à **120.7 kB** dans un chunk partagé chargé sur *toutes* les pages, plus une portion supplémentaire dupliquée (78.2 kB) dans le bundle `main`. C'est, de loin, la plus grosse dépendance tierce chargée globalement — plus lourde que React-DOM lui-même sur certains découpages.

Vérifié dans `instrumentation-client.ts` : `replaysSessionSampleRate` est déjà à 0.05 (5%) — donc **ce n'est pas un problème de sur-échantillonnage**. Le point important : `Sentry.replayIntegration()` est déclaré statiquement dans le tableau `integrations`, ce qui fait télécharger le code de Replay (~120 kB) à *chaque* visite, que la session soit effectivement enregistrée ou non (le taux de 5% ne contrôle que le déclenchement de l'enregistrement, pas le téléchargement du code). Avec un trafic quasi nul actuellement (0 recherche/jour au dernier relevé), le ratio coût (poids sur 100% des visites) / bénéfice (5% de sessions effectivement rejouées) est défavorable.

**Statut** : corrigé par Claude dans `c207c32` via lazy-loading de Replay. À re-mesurer avec `ANALYZE=true npm run build` lors du prochain audit bundle pour confirmer le gain exact en production.

En passant, `tracesSampleRate: 0.5` (50% des transactions tracées) est notable aussi — pas un problème de poids de bundle, mais un coût de quota Sentry potentiellement élevé pour un trafic aussi faible. À vérifier séparément, hors scope bundle.

Priorité résiduelle : basse — vérifier la capture Replay sur erreur réelle et surveiller le quota Sentry.

### Constat n°2 — `data/programs.ts` et `data/destinations.ts` dupliqués dans plusieurs chunks
`data/programs.ts` (10.3 kB) apparaît identique dans 3 chunks différents (`5295-*.js`, `7233-*.js`, `852-*.js`), et `data/destinations.ts` (8.2 kB) dans 3 autres chunks distincts. Ce sont des modules de données statiques importés par plusieurs pages indépendantes ; Next/webpack ne les a pas hissés dans un chunk commun, donc le même contenu est retéléchargé par des visiteurs qui naviguent d'une page à l'autre plutôt que d'être mis en cache une seule fois.
**Recommandation** : vérifier la config `splitChunks` dans `next.config.mjs` (seuil `minChunks` / `cacheGroups`) — ou plus simple, s'assurer que ces fichiers de données sont importés depuis un point d'entrée commun réutilisé plutôt que ré-importés indépendamment page par page.
Priorité : moyenne — gain réel mais plus petit (~20-30 kB cumulés sur la navigation, pas sur le First Load initial).

### Constat n°3 — `recharts` embarque `@reduxjs/toolkit` + `immer` en interne
`recharts` (utilisé uniquement par `components/dashboard/Charts.tsx`, routes admin `/dashboard/*`) tire avec lui `@reduxjs/toolkit` (11.4 kB) et `immer` (9.1 kB) pour sa gestion d'état interne, en plus de fragments d3 (`d3-shape`, `d3-scale`, `d3-color`…) et de `decimal.js-light` (12.6 kB). Bonne nouvelle : c'est bien isolé dans un chunk dédié (confirmé — les routes `/dashboard/*` ne pèsent que 231-234 kB, quasi le plancher de 228 kB), donc **pas d'impact sur les pages visiteurs**. C'est un constat pour info, pas une urgence : `/dashboard/*` est un outil interne à faible trafic.
Priorité : basse.

### Constat n°4 — `lib/globalPrograms.ts` ne bénéficiera pas en taille d'un découpage en fichiers
Point à clarifier avant d'implémenter le découpage proposé dans `docs/architecture.md` section 5 : les 5 consommateurs actuels importent tous `GLOBAL_PROGRAMS` (le tableau complet) ou `PROGRAMS_BY_NAME`, jamais un sous-ensemble par alliance. Un découpage en plusieurs fichiers avec ré-export via `index.ts` améliore la lisibilité/maintenabilité mais **ne réduira pas la taille du bundle** tant qu'aucun consommateur n'importe seulement une alliance spécifique. Si un futur consommateur n'a besoin que d'une alliance, le découpage proposé permettrait alors un import ciblé et un vrai tree-shaking — mais ce n'est pas le cas aujourd'hui.
Priorité : information à intégrer dans la décision d'implémentation (le découpage reste utile pour la maintenabilité, juste ne pas le vendre comme un gain de performance).
