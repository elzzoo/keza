# Xalifly Orchestration State

Updated: 2026-12-15 (Africa/Dakar)

## E-01 · Pages locales des tarifs réservés à un statut

- Vérifié localement sur `codex/batch-k`, base `50168cc`. `/tarifs-speciaux` et `/en/special-fares` partagent un explorateur qui affiche le catalogue complet sans âge et applique `getEligibleSpecialFares` avec un âge valide. Les fiches indiquent les conditions, la source et la date de vérification. `data/specialFares.ts` correspond à `HEAD`.
- Les métadonnées, le sitemap, le pied de page et le sélecteur de langue relient les deux versions. Les traductions des fiches sont dans `app/tarifs-speciaux/fareTranslations.ts`.
- `npx tsc --noEmit`, `npm run lint` et `git diff --check` réussis. Avec une clé Resend factice, 9 tests Jest pour l’explorateur et les données et 28 pour le sitemap, le pied de page et les chemins localisés réussis. Build et E2E non exécutés.
- Aucun blocage local, commit, push, déploiement, port ouvert ni worker. Reprise master ou Claude : relire le diff local avant toute intégration ultérieure.

## P3-01 · Découpage local des alertes prix

- `codex/batch-j`, base `893860c`. Gabarits et envoi dans `lib/alerts/priceAlertEmails.ts`. Stockage Redis/Postgres et quota dans `lib/alerts/priceAlertStorage.ts`. `lib/alerts.ts` réexporte les 21 symboles publics. Les blocs déplacés ont été comparés à l’original, et les mocks existants passent.
- Jest hors ligne avec clé Resend factice : 2 734 tests réussis, 13 ignorés. TypeScript, lint et `git diff --check` réussis. Cache Jest supprimé. Build et E2E non exécutés dans ce lot local.
- Aucun blocage local, commit, déploiement, accès réseau, e-mail envoyé, paquet installé ni fichier `.env` lu. Passation master ou Claude pour une éventuelle reprise : relire le diff dans ce checkout. La partie UI/data de P3-01 reste à traiter dans un lot distinct.

## Migration Next.js 16 et ESLint 9

- Branche `claude/next-16`, base `893860c`. Versions et verrou déjà modifiés à l'arrivée. Configuration ESLint plate et commandes npm, CI et hooks alignés. Webpack reste explicite pour Sentry et l'analyse du bundle. Aucune règle ni aucun test désactivé.
- Proxy Node.js avec le même matcher, les mêmes redirections et la CSP par requête. Les tests vérifient le nonce, les en-têtes transmis au rendu et les en-têtes de traçage. Les en-têtes statiques du build ont été comparés aux valeurs d'origine. Les appels à `params`, `cookies()` et `headers()` étaient déjà asynchrones.
- Les routes Edge migrées vers Node.js restent dynamiques dans le build. Les avatars Google bénéficient d'une liste d'autorisation limitée à leur hôte et à leurs chemins. Le minimum du cache image reste de 60 s. Les téléversements Sentry restent conditionnés à Vercel et aux variables de la cible.
- Vérifications hors ligne réussies. Jest : 313 suites et 2 736 tests réussis, 13 tests déjà ignorés. TypeScript, lint, build avec secrets factices et `git diff --check` réussis. Cache Jest dédié supprimé. Aucun paquet installé, aucun fichier `.env` lu, aucun commit ni déploiement.
- Reprise master ou Claude : relire le diff local avant toute livraison. React 18 reste installé et déclenche un avertissement de dépréciation. Le rendu navigateur, la latence après le passage des routes à Node.js et le téléversement réel Sentry restent à vérifier dans un environnement autorisé.

## Double opt-in des alertes prix

- V-05 vérifié localement dans `codex/batch-i` à partir de `4b5e07b`. Création immédiate avec session correspondante. Pour les autres demandes, lien FR/EN à usage unique (24 h), trois réservations d’envoi par heure glissante et par adresse, et activation sur POST explicite. Une tentative d’envoi échouée conserve sa place dans le compteur car le fournisseur peut avoir accepté le message. Le jeton est transmis dans le fragment du lien et filtré par Sentry. La création Redis consomme le jeton dans la même opération que la décision de quota et de doublon.
- Tests écrits et constatés en échec avant implémentation. Jest hors ligne avec clé Resend factice : 2 734 tests réussis, 13 ignorés, code de sortie 0 en série après le SIGSEGV d’un processus de la passe parallèle. TypeScript, lint, scripts Lua exécutés sur des commandes Redis simulées, liste des tests Playwright et `git diff --check` vérifiés. Cache Jest supprimé. Chromium, build, Redis et livraison réels non exécutés, conformément au périmètre local.
- `/api/alerts/seat` exige une session NextAuth et prend l’adresse de la session Google. La route ne permet pas de saisir l’adresse d’un tiers et n’applique pas de double opt-in propre aux sièges.
- Aucun commit, déploiement, accès réseau réel, e-mail réel, fichier .env lu ou paquet installé. Aucun worker. Reprise master ou Claude : relire le diff local, puis vérifier le parcours complet dans un environnement isolé si ce périmètre est autorisé.

## Checkpoint local du 2026-12-13

- Lot demandé terminé dans le checkout `codex/batch-h` à partir de `d8fee28`. Vouvoiement de l’interface, des métadonnées et des images OpenGraph. Relecture des objets et gabarits des e-mails d’alertes, de parrainage, de newsletter et de liste d’attente Pro. Formulaire `/miles-alerts` empilé sur mobile et titre H1 visible sur `/compte` hors connexion.
- Test de non-régression en échec avant correction. Jest hors ligne avec une clé Resend factice : 2 700 tests réussis, 13 ignorés. TypeScript, lint et `git diff --check` réussis. Formulaire isolé vérifié dans Chromium hors ligne à 390 px, y compris pendant le chargement, et à 800 px. Suite E2E et build de production non lancés.
- Aucun commit ni déploiement, aucun accès externe. Reprise master ou Claude : partir du diff local pour la revue. Aucun travailleur assigné. `.tutoiement.txt` reste disponible dans le checkout.

## Lot technique du 13/12

- Branche `codex/batch-g`, base `d8fee28`. Correctifs locaux, sans commit ni déploiement. Aucun worker actif.
- V-04 : revendication Redis atomique par empreinte du corps signé. Les doublons traités sont acquittés pendant sept jours. Une erreur libère la revendication si le propriétaire la détient encore. Un arrêt brutal laisse expirer le verrou après dix minutes. Tests Jest de rejeu, concurrence et événements distincts.
- A-21 et P1-01 (recherche) : scénario Flying Blue aligné sur le formulaire aller simple et la fixture SSE. Quinze tests API fournisseur sur activation explicite. Le job E2E inclut `e2e/search.spec.ts`. Playwright a listé les tests, mais Next.js n'a pas pu ouvrir le port local (`listen EPERM`, demande d'autorisation en échec).
- Recherche SSE : après 150 ms de cache en attente, le chargement des valeurs miles et promotions démarre en parallèle. Sur cache manquant simulé à 1,5 s et chargement de prix à 6 s, le premier lot passe de 7,5 s à 6,15 s. Le test vérifie les prix et l'ordre du lot final. `first_result_time` mesure le délai serveur jusqu'à l'émission du premier événement SSE non vide sur les recherches menées à terme. La latence réelle reste à mesurer.
- Vérifications : Jest 2 697 réussis, 13 ignorés. TypeScript, lint, typage du spec, lecture YAML et `git diff --check` réussis. Build et production non vérifiés.
- Reprise / passation Claude : vérifier les deux specs du job E2E avec Chromium et un serveur local sans jetons. Mesurer ensuite le premier lot en production si un contrôle externe est autorisé. Toute mise en production du webhook reste soumise à la décision humaine prévue par le protocole.
## Lot produit local du 13/12

- Branche `codex/batch-f`, base `d8fee28`. Lot P2-02, P2-03, P2-04, P3-02. Aucun commit ni déploiement.
- Recherche déjà annoncée comme gratuite. Alertes et écrans de souscription FR/EN précisent le quota gratuit et l’abonnement Pro à 9 $ US par mois. L’essai de 7 jours est présenté selon l’admissibilité. Les alertes multi-passagers et l’accès anticipé ont été retirés de la présentation. L’historique affiché couvre 30 jours selon les données disponibles et le push n’est plus présenté comme un avantage exclusif de Pro.
- Le calculateur présente, pour chaque valeur existante, la date de revue, la source enregistrée ou la mention « Estimation interne », et le seuil de 90 jours. Les valeurs et les dates du référentiel sont conservées.
- Navigation, fils d’Ariane et aperçus sociaux anglais corrigés. Les canonicals et paires hreflang du sitemap existaient déjà et ont été vérifiés. Le retour après paiement en anglais mène encore à `/pro?upgraded=1` via le module Lemon Squeezy exclu du lot.
- Le portefeuille reste en saisie manuelle. Aucun appel d’interface actif n’a été trouvé pour les recommandations ML ou les itinéraires multi-trajets. Leurs usages expérimentaux sont inventoriés dans `docs/audits/2026-10-22-feature-readiness.md`.
- Vérifications hors ligne. Les trois suites ciblées ont échoué avant correction. Jest final a validé 2 699 tests dans 307 suites, avec 13 tests ignorés. TypeScript, lint et `git diff --check` passent. Le cache Jest dédié a été supprimé. Aucun E2E ni build de production dans ce lot local.
- Handoff Claude. Relire le diff local pour la reprise. Traiter la langue du retour de paiement seulement dans un lot autorisant l’intervention sur Lemon Squeezy.

## Previous run (2026-10-18)

- Status: `ready` (P1-01 local E2E smoke implemented and verified; broader E2E coverage remains queued).
- Reconcile Git before every run; the authoritative commit is `git log -1`.
- Active sprint: none. P1-01 phase 1 is complete locally; P1-01 as a whole remains open.
- Active worker agents: none. Claude MCP task `6a295f0d-91ef-4d01-b157-e1359f203187` completed the bounded smoke spec in an isolated worktree; master reviewed and integrated it, correcting the EN title assertion. The earlier broad task `1794c1d8-018d-42c1-9206-cef8d6faa788` failed without changes.
- Scheduled wake: active hourly heartbeat `xalifly-cto-reprise-du-backlog`, attached to this conversation. It checks limits at wake; it cannot detect the exact reset instant. Local work requires the computer and Codex app to be running.
- Claude bridge: `keza_claude` supports read-only review and asynchronous coding tasks in isolated worktrees. Its source is versioned in `tools/claude-bridge`; local configuration and job/worktree state remain under `~/.codex`. Smoke tests and P1-07 implementation completed. The master reviewed P1-07 and ran focused tests (63 passed), bridge tests (5 passed), TypeScript, lint, and a production build (existing Sentry/OpenTelemetry bundling warnings only). No Claude coding task is active. At resume, call `list_claude_code_tasks` before starting a new Claude assignment and inspect any unfinished worktree.
- Next candidate: `P0-01` in `BACKLOG.md` (unverified public conversion/revenue events).
- External approval needed before: any production data migration, secret/payment configuration change, or broad auth policy change.

## Verified baseline

- Production `/api/version` matched `e1bb3d5`; `/api/health` returned Redis `ok`, cron `running` on 2026-10-18.
- Production `/api/version` matched `cc99145` after the P1-07 release on 2026-10-18. The Claude P1-07 worktree was removed after verifying its files matched `main`.
- `npx tsc --noEmit` and `npm run lint` passed.
- Offline Jest: 247 suites, 2243 tests passed, 13 skipped; open-handle warning after completion.
- E2E are disabled in CI. Live provider, payment, email delivery, and database restoration were not verified by the audit.
- Existing unrelated untracked files at setup: `.cloud_work/`, `build_travel_workbook.mjs`, `outputs/`. Do not stage or delete them.

## Sprint ledger

| Item | Status | Owner | Commit | Verification | Next |
| --- | --- | --- | --- | --- | --- |
| Audit 360 and orchestration setup | complete | Master | See Git history for this documentation change | Source review, live UI/version, TS/lint/Jest, independent protocol review | Start P0-01 on a later run |
| P0-01 public conversion integrity | queued | Master | none | Not started | Inspect consumers and define verified conversion source |
| P0-02 trial uniqueness | queued | Unassigned | none | Not started | Wait for P0-01 sprint checkpoint |
| P0-03 daily cron dispatch | queued | Unassigned | none | Not started | Wait for P0-02 sprint checkpoint |
| P0-04 personalized search cache | queued | Unassigned | none | Not started | Wait for P0-03 sprint checkpoint |
| P0-05 live price truth | queued | Unassigned | none | Not started | Verify supplier coverage and product claims |
| P1-07 roundtrip return date | verified | Claude MCP + Master | See Git history | 63 focused tests, TypeScript, lint, build passed; full pre-push gate on release | Verify deployed SHA and close worktree |
| P1-01 E2E smoke phase | verified locally, release pending | Claude MCP + Master | pending | 5/5 Chromium smoke tests passed with fake CI env; TypeScript, lint, YAML syntax passed | Push bounded CI gate, observe GitHub Actions; then add isolated tests for search/results, alerts, sign-in, checkout |

## Claude handoff

`docs/orchestration/CLAUDE_HANDOFF.md` documents the original P1-01 assignment. The smaller MCP assignment succeeded. The new smoke gate tests FR/EN home title, FR search entry, and FR/EN alert links only; it does not claim alert creation, sign-in, checkout, or supplier search coverage. Clicking through to the alert page with fake Redis did not render its heading in a local exploratory run; the exact cause is not yet isolated. Keep this as an E2E fixture/workflow follow-up, not a green alert-page claim. Claude must not overlap the master's P0 files or push from its worktree.

## Resume instruction

Read the latest user message first. Then reconcile this file with Git and deployment state, check usage, and choose the smallest sprint that can be completed and verified before the current window ends. Update this ledger before stopping.
