# Tandem — Fiche conformité

> Projet personnel — Formation « Développer avec l'IA »
> Base de discussion à valider avec le DPO et le juriste de Technobel. Ce document n'est pas un avis juridique.
> **V1 :** toutes les données sont fictives. Le RGPD ne s'applique donc pas encore en pratique, mais le modèle est conçu pour qu'il s'applique sans réécriture (protection des données dès la conception, article 25 du RGPD).

---

## 1. Données personnelles du projet

Une donnée est personnelle dès qu'elle concerne une personne identifiée ou **identifiable**, directement ou par recoupement. Agréger ne suffit pas : dans un petit groupe, le formateur peut reconnaître la personne derrière un comptage.

| Donnée | Personne concernée | Personnelle ? | Version |
|---|---|---|---|
| Profil formateur : nom affiché, préférences de plan | Formateur | **Oui** | V1 |
| Formations enseignées par le formateur | Formateur | **Oui** | V1 |
| Aisance par méthode et méthodes exclues | Formateur | **Oui** (auto-évaluation, sensible côté RH) | V1 |
| Plans générés (via `trainer_id`) et leurs sources | Formateur | **Oui** (activité d'une personne identifiée) | V1 |
| Profil de groupe agrégé : secteurs, tranches d'expérience, soft skills, participation | Apprenants | **Potentiellement** (petits groupes) | V1 |
| Niveaux par compétence du groupe | Apprenants | **Potentiellement** (petits groupes) | V1 |
| Prompts envoyés au LLM (profil de groupe, préférences) | Formateur, apprenants | **Potentiellement** | V1 |
| Journaux techniques (adresses IP, connexions) | Utilisateurs | **Oui** | V1 |
| Réponses au questionnaire apprenant (avant agrégation, non conservées) | Apprenants | **Oui** | Bonus / V2 |
| Résultats de test individuels (avant agrégation) | Apprenants | **Oui** | V2 |
| Retours d'expérience (auteur, texte libre) | Formateur, apprenants cités | **Oui** | Bonus |
| Identité SSO, e-mail, organisation | Formateur | **Oui** | V3 |

**Non concernés par le RGPD :** référentiel de compétences, métadonnées et contenu des supports (enjeu de confidentialité et de propriété intellectuelle), fiches méthode.

**Données exclues par conception :** nom, coordonnées, âge, genre, nationalité, photo, santé, situation familiale, employeurs et dates exactes des apprenants.

---

## 2. Réponses aux six questions RGPD

| Donnée | 1. À quoi sert-elle ? | 2. En ai-je vraiment besoin ? | 3. Combien de temps la garder ? | 4. Puis-je l'effacer sur demande ? | 5. À qui est-elle envoyée ? | 6. Qui peut y accéder ? |
|---|---|---|---|---|---|---|
| **Profil de groupe** | Adapter méthodes et plans, détecter les écarts de prérequis | Oui pour secteur, compétences, participation ; soft skills utiles mais non indispensables ; minorités seulement à partir de 2 personnes | Fin de session + 3 mois, puis suppression ou anonymisation complète | Aucune ligne individuelle stockée ; retirer la contribution d'une personne suppose de tracer les contributeurs (arbitrage DPO) | LLM, dans les prompts ; jamais exposé par le serveur MCP | Formateur du groupe, responsable pédagogique |
| **Profil formateur** | Préférences par défaut, adaptation des suggestions | Préférences et aisance : oui ; nom et e-mail seulement pour la connexion | Tant qu'il utilise l'outil ; 12 mois d'inactivité ou fin de collaboration | **Oui** : « supprimer mon profil » (plans supprimés ou anonymisés) | LLM, **sans nom ni e-mail** | Le formateur ; le responsable voit le profil, **pas l'aisance par méthode** |
| **Plan généré** | Aperçu, PDF, historique, traçabilité des versions | Oui ; le lien au groupe seulement pendant la session | Plan conservé comme ressource ; lien au groupe supprimé avec le profil de groupe | Oui, par le formateur | LLM, lors d'une correction | Formateur auteur, éventuellement responsable pédagogique |
| **Questionnaire apprenant** (bonus) | Constituer ou enrichir le profil de groupe ; collecté pour la pédagogie | Questions fermées sur les données minimales, sans nom | Zéro : le temps de l'import ; seul l'agrégat est conservé | Rien n'est conservé ; les réponses d'origine sont supprimées de l'outil de formulaire après l'import | Agrégat au LLM via le profil de groupe | Le formateur, pendant l'import |
| **Résultats de test** (V2) | Répartition des niveaux par compétence | Optionnel ; seulement si un test technique existe | Fichier supprimé après import ; l'agrégat suit le profil de groupe | Import agrégé : rien d'individuel ; sinon même arbitrage que le profil de groupe | Agrégat au LLM via le profil de groupe | Le responsable, puis mêmes accès que le profil de groupe |
| **Retour d'expérience** (bonus) | Qualité des suggestions, capitalisation | Note : oui ; commentaire : utile mais risqué | Durable, détaché du formateur et du groupe après la session | Oui, par son auteur | Indexé dans ChromaDB, renvoyé au LLM par le RAG : aucun nom autorisé | Auteur ; RAG de façon anonyme |
| **Journaux techniques** | Sécurité, diagnostic | Oui, sans prompts ni données de profil | Courte durée (ex. 30 jours) | Purge automatique | À personne | Administrateur technique |

---

## 3. Services externes et pays

| Service | Usage | Fournisseur et pays | Données transmises | Version | Remarque |
|---|---|---|---|---|---|
| **API Anthropic (Claude), clé payante** | LLM de l'application et générateur de données fictives | Anthropic, États-Unis (entité contractante européenne et lieu de traitement à vérifier) | Extraits de supports, profil de groupe agrégé, préférences formateur | V1 | Conditions commerciales : en principe pas d'entraînement sur les données et accord de sous-traitance disponible ; durée de conservation à vérifier. **Données fictives en V1** ; sous-traitant possible pour des données réelles après vérification |
| **Claude Desktop / Claude** | Démonstration du serveur MCP | Anthropic, États-Unis (entité contractante européenne à vérifier) | Questions et extraits de supports renvoyés par le serveur MCP | V1 (démo) | Données fictives uniquement |
| **Google Fonts** (si utilisées par le front) | Polices de l'interface | Google, États-Unis | Adresse IP du visiteur | V1 | **À éviter : héberger les polices dans l'application** |
| **Hugging Face** | Téléchargement du modèle d'embeddings à l'installation | Hugging Face, États-Unis | Aucune donnée personnelle (téléchargement unique) | V1 | Le modèle tourne ensuite en local |
| **npm, Docker Hub, GitHub** | Dépendances, images, code source | États-Unis | Aucune donnée personnelle | Développement | Pas de données réelles dans le dépôt |
| **LLM sous contrat** | LLM pour données réelles (le LLM local est écarté, voir ADR-0001) | Ex. API Anthropic sous accord de sous-traitance, Claude via un cloud en région UE, ou Mistral AI (France) | Extraits et profils | V3 | Contrat de sous-traitance (art. 28), hébergement UE, pas d'entraînement sur les données |
| **Fournisseur d'identité** | Connexion SSO | Keycloak (auto-hébergé, aucun tiers) ou Microsoft Entra ID (Microsoft, États-Unis, avec engagements de localisation UE) | Identité, e-mail des formateurs | V3 | Choix à faire avec Technobel |

**Services internes, sans transfert :** API NestJS, serveur MCP, ChromaDB, SQLite/PostgreSQL, modèle d'embeddings, Puppeteer.

**Transferts hors UE :** pour les données réelles (V3), tout service hors UE suppose un mécanisme de transfert valable (par exemple la certification du fournisseur au *Data Privacy Framework* UE–États-Unis, ou des clauses contractuelles types). La solution la plus simple reste un fournisseur hébergé dans l'UE.

---

## 4. Niveau AI Act

| Niveau | Concerné ? | Raison |
|---|---|---|
| **Interdit** (art. 5) | Non | Pas de notation sociale, de manipulation, ni de reconnaissance des émotions des apprenants |
| **Haut risque** (annexe III, point 3 : éducation et formation professionnelle) | **Non, sous conditions** | L'annexe III vise les systèmes qui décident de l'**admission**, **évaluent les acquis** d'une personne, orientent son parcours à partir de cette évaluation, ou surveillent les examens. Tandem ne fait rien de cela : il prépare des séances pour un **groupe**, à partir de données **agrégées**, et le formateur décide |
| **Transparence** (art. 50) | **Oui, de façon légère** | Le mode « question libre » est un échange avec une IA : l'utilisateur doit savoir qu'il échange avec une IA. Les contenus générés sont signalés comme tels dans l'interface |
| **Risque minimal** | **Oui** | Pour le reste : outil d'aide à la préparation, sous contrôle humain |

**Classement retenu : risque minimal, avec une obligation de transparence légère.**

**Ce qui ferait basculer en haut risque :**
- noter ou classer des apprenants individuellement ;
- utiliser l'outil pour sélectionner des candidats ;
- adapter automatiquement le parcours d'une personne à partir de ses résultats.

Le projet les exclut explicitement (hypothèses 6 et 9 du récapitulatif). Comme l'outil touche au domaine de l'annexe III, il est prudent de **documenter cette analyse** : si l'on considère qu'il relève de l'annexe III mais n'est pas à haut risque parce qu'il réalise une tâche préparatoire sans profilage, l'article 6 impose de documenter cette évaluation, et éventuellement de l'enregistrer.

**Autres obligations :**
- **Maîtrise de l'IA** (art. 4) : Technobel, en tant que déployeur, veille à ce que les formateurs qui utilisent l'outil soient formés à son usage et à ses limites.
- **Modèles d'IA à usage général** (Claude) : leurs obligations propres reposent sur leur fournisseur (Anthropic), pas sur Tandem.

---

## 5. Qui est qui

### RGPD

| Rôle | Qui | Pourquoi |
|---|---|---|
| **Responsable du traitement** | **Technobel** | Décide des finalités (préparer les formations) et des moyens (utiliser Tandem) pour les données de ses formateurs et apprenants |
| **Responsables conjoints** (possible, V3) | Technobel et les sociétés des formateurs externes | Si elles décident ensemble de l'usage de l'outil pour leurs formateurs : accord écrit nécessaire (art. 26) |
| **Sous-traitant** | L'éditeur de Tandem, s'il exploite l'outil pour Technobel ; l'hébergeur ; le LLM sous contrat ; le fournisseur d'identité | Traitent les données pour le compte de Technobel, sur ses instructions : contrat de sous-traitance obligatoire (art. 28) |
| **Sous-traitant possible** | Anthropic (API payante) | Conditions commerciales et accord de sous-traitance (art. 28) à vérifier avant tout usage de données réelles ; en V1, données fictives uniquement |
| **Personnes concernées** | Formateurs et apprenants | Droits d'accès, de rectification, d'effacement, d'information |
| **En V1 (projet de formation)** | Aucun traitement de données réelles | Données fictives uniquement |

### AI Act

| Rôle | Qui | Pourquoi |
|---|---|---|
| **Fournisseur** du système d'IA | Celui qui développe Tandem et le met en service sous son nom : l'éditeur (le porteur du projet), ou Technobel si l'outil est repris et mis en service sous son nom | Responsable de la conception, de la documentation et de la transparence |
| **Déployeur** | **Technobel** (et, en V3, les sociétés des formateurs externes qui l'utilisent pour leur compte) | Utilise le système sous son autorité dans le cadre professionnel |
| **Utilisateurs** | Les formateurs, responsables et coachs | Agissent sous l'autorité du déployeur (ce ne sont pas des déployeurs eux-mêmes) |
| **Fournisseurs de modèles à usage général** | Anthropic (Claude) | Obligations propres aux modèles d'IA à usage général |

---

## 6. Questions à poser au client

**Gouvernance et rôles**
1. Qui est le DPO de Technobel, et qui valide ce projet côté juridique ?
2. Tandem serait-il exploité par Technobel en interne, ou par un prestataire ? (Cela détermine qui est fournisseur et qui est sous-traitant.)
3. Les sociétés des formateurs externes utiliseraient-elles l'outil pour leur propre compte ? Faut-il un accord entre responsables conjoints ?

**Données et finalités**
4. Les candidats sont-ils informés que leurs résultats de test peuvent servir à préparer la formation, et pas seulement à la sélection ? Faut-il mettre à jour l'information qui leur est donnée ? (Le CV n'est plus utilisé : [ADR-0003](adr/0003-sources-profil-groupe.md).) Le texte d'information en tête du questionnaire apprenant convient-il ?
5. Les résultats de test peuvent-ils être fournis **déjà agrégés par groupe** par le prestataire ?
6. Quelle durée de conservation Technobel applique-t-elle déjà aux données des apprenants ? Les durées proposées (session + 3 mois, 12 mois d'inactivité) sont-elles compatibles ?
7. Quelle position sur le droit à l'effacement pour des données agrégées ?
8. Le traitement doit-il être inscrit au registre des traitements ? Une analyse d'impact (AIPD) est-elle requise pour la V3 ?

**Services externes**
9. Quels fournisseurs de LLM sont autorisés par Technobel ? L'API Anthropic (Claude) est-elle acceptable pour des données réelles ? Existe-t-il déjà un contrat (Microsoft, Google, Anthropic, autre) ?
10. Les données doivent-elles rester dans l'UE, voire en Belgique ? Quel fournisseur LLM sous contrat Technobel accepte-t-elle ?
11. Quel fournisseur d'identité est utilisé (Microsoft 365 / Entra ID) ? Comment donner accès aux formateurs externes ?

**Supports et confidentialité**
12. Les sociétés des formateurs externes acceptent-elles l'indexation de leurs supports ? Sous quelles conditions ?
13. Quels supports sont publics, internes ou confidentiels ?

**AI Act**
14. Qui porte le rôle de fournisseur si l'outil est repris par Technobel ?
15. Comment Technobel organise-t-elle la formation de ses formateurs à l'usage de l'IA (obligation de maîtrise de l'IA) ?
16. Technobel s'engage-t-elle à ne pas utiliser l'outil pour sélectionner ou évaluer des personnes ? (C'est la condition du classement en risque minimal.)
