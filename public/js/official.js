/* ---------- Matières, voies & cours officiels CRPE ---------- */
const SUBJ = {
  'Français': '📖', 'Mathématiques': '📐', 'Sciences et technologie': '🔬', 'Histoire-géographie': '🌍', 'EMC': '⚖️',
  'Arts': '🎨', 'EPS': '⚽', 'Langue vivante': '🗣️', 'Didactique et pédagogie': '🧠', 'Système éducatif': '🏫',
  'Master MEEF (mémoire, stage)': '🎓', 'Autre': '📁'
};
const subjIcon = s => SUBJ[s] || '📁';
const VOIES = {
  b3: 'Concours externe bac+3',
  b5: 'Concours externe bac+5 (transitoire)',
  autre: 'Autre voie (3e concours, interne…)',
  nd: 'Voie non définie'
};

const OFF_LINKS = [
  ['devenirenseignant.gouv.fr – épreuves et calendrier du CRPE', 'https://www.devenirenseignant.gouv.fr'],
  ['Éduscol – programmes et ressources d’accompagnement', 'https://eduscol.education.fr'],
  ['Bulletin officiel de l’Éducation nationale', 'https://www.education.gouv.fr/bulletin-officiel'],
  ['Légifrance – Code de l’éducation', 'https://www.legifrance.gouv.fr'],
  ['Rapports de jury du CRPE', 'https://www.devenirenseignant.gouv.fr']
];

const OFFICIAL = [
{ id: 'off-crpe', title: 'Le CRPE 2027 : voies, épreuves et barèmes', subject: 'Système éducatif', voies: ['b3', 'b5', 'autre', 'nd'], pages: [
`LES VOIES DU CONCOURS EN 2027
La session 2027 comporte deux concours externes. Le concours externe bac+3 est ouvert dès la licence : il est ouvert aux étudiants inscrits en troisième année de licence et aux titulaires d'une licence. Le concours externe bac+5 est un concours transitoire organisé une dernière fois en 2027. À partir de la session 2028, seul le concours bac+3 subsiste pour la voie externe.
Les lauréats du concours bac+3 suivent ensuite deux années de master sous statut, en étant rémunérés.
Le troisième concours et le second concours interne reprennent, à partir de la session 2027, les deux écrits et le second oral du concours externe bac+3.
Les épreuves écrites d'admissibilité ont lieu le mardi 30 et le mercredi 31 mars 2027 en métropole. Les oraux d'admission sont organisés ensuite par chaque académie, généralement entre avril et juin.`,
`CONCOURS EXTERNE BAC+3 : LES ÉCRITS
1. Première épreuve écrite : français et mathématiques. Durée 4 heures, coefficient 5. L'épreuve comporte deux parties notées chacune sur 10 points.
La partie de français s'appuie sur un texte de 500 mots au plus, qui sert de support à des questions de langue, de vocabulaire et à une courte réflexion rédigée.
La partie de mathématiques est composée d'exercices indépendants qui évaluent les connaissances, le raisonnement et la qualité des explications.
Une note inférieure ou égale à 2,5 sur 10 à l'une des deux parties est éliminatoire.
2. Deuxième épreuve écrite : trois domaines au choix parmi quatre. Durée 4 heures, coefficient 3. Les quatre domaines sont : sciences et technologie ; histoire-géographie et enseignement moral et civique ; arts ; langue vivante étrangère (allemand, anglais, espagnol ou italien). Une note inférieure ou égale à 5 sur 20 est éliminatoire.
Le programme de référence des écrits du concours bac+3 est le programme de français et de mathématiques du cycle 4 en vigueur à la rentrée scolaire 2026.`,
`CONCOURS EXTERNE BAC+3 : LES ORAUX
1. Première épreuve orale : exposé sur une notion de français ou de mathématiques, suivi d'un échange avec le jury. Coefficient 5. Préparation d'une heure. Pour 2027, la durée a été revue : 15 minutes d'exposé puis 30 minutes d'échange (à vérifier sur le texte officiel de la session). Il faut préparer les deux disciplines. La note de 0 est éliminatoire.
2. Seconde épreuve orale : EPS puis entretien avec le jury. Durée totale 55 minutes, coefficient 3. La partie EPS est notée sur 8 points et l'entretien sur 12 points. L'entretien porte sur la motivation, la connaissance du métier, les valeurs de la République et des mises en situation professionnelles. Une note de 0 à l'une des deux parties est éliminatoire.`,
`CONCOURS EXTERNE BAC+5 (TRANSITOIRE) ET MÉTHODE
Le concours bac+5 conserve le format issu de la réforme de 2022 : trois épreuves écrites de 3 heures (français, mathématiques, épreuve d'application dans un domaine au choix) puis deux oraux (leçon de français et de mathématiques ; entretien comprenant une partie EPS). Vérifier les coefficients et le programme de session publiés sur devenirenseignant.gouv.fr.
Méthode de préparation : la lecture des rapports de jury est indispensable, car ils décrivent les attentes, les erreurs fréquentes et les sujets donnés. La régularité est plus efficace que les révisions massées : des séances courtes, fréquentes et espacées, avec des tests réguliers, favorisent la mémorisation à long terme.
Les seuils éliminatoires imposent de ne négliger aucune partie : en particulier, il faut s'entraîner aux mathématiques comme au français pour l'écrit 1.`] },

{ id: 'off-sys', title: 'Système éducatif, valeurs de la République et école inclusive', subject: 'Système éducatif', voies: ['b3', 'b5', 'autre', 'nd'], pages: [
`ORGANISATION DE LA SCOLARITÉ
L'instruction est obligatoire de 3 à 16 ans depuis la loi pour une école de la confiance de 2019. Elle est complétée par une obligation de formation de 16 à 18 ans.
La scolarité est organisée en cycles. Le cycle 1 correspond à l'école maternelle (petite, moyenne et grande section). Le cycle 2 est le cycle des apprentissages fondamentaux (CP, CE1, CE2). Le cycle 3 est le cycle de consolidation (CM1, CM2, sixième). Le cycle 4 est le cycle des approfondissements (cinquième, quatrième, troisième).
Le socle commun de connaissances, de compétences et de culture définit ce que tout élève doit maîtriser à la fin de la scolarité obligatoire. Il comprend cinq domaines : les langages pour penser et communiquer ; les méthodes et outils pour apprendre ; la formation de la personne et du citoyen ; les systèmes naturels et les systèmes techniques ; les représentations du monde et l'activité humaine.`,
`LE FONCTIONNEMENT DE L'ÉCOLE
Le conseil d'école réunit notamment le directeur, les enseignants, les représentants élus des parents et le maire : il vote le règlement intérieur et donne son avis sur la vie de l'école. Le conseil des maîtres réunit l'équipe enseignante. Le conseil de cycle organise la continuité des apprentissages au sein d'un cycle.
Le projet d'école définit les priorités pédagogiques de l'école pour plusieurs années.
Le référentiel des compétences professionnelles des métiers du professorat et de l'éducation (2013) décrit les compétences attendues de tout enseignant : faire partager les valeurs de la République, inscrire son action dans le cadre des principes fondamentaux du système éducatif, maîtriser les savoirs disciplinaires et leur didactique, prendre en compte la diversité des élèves, évaluer les progrès, coopérer au sein d'une équipe et avec les parents.`,
`VALEURS DE LA RÉPUBLIQUE ET LAÏCITÉ
La laïcité est le principe qui garantit la liberté de conscience, la neutralité de l'État et l'égalité de tous devant la loi, quelles que soient leurs convictions.
Les grandes lois de référence sont : les lois Ferry de 1881-1882 (école primaire gratuite, obligatoire et laïque), la loi de 1905 de séparation des Églises et de l'État, et la loi de 2004 qui encadre le port de signes religieux ostensibles par les élèves dans les écoles, collèges et lycées publics.
La Charte de la laïcité à l'école (2013) est affichée dans les établissements publics. L'enseignant est soumis à une stricte obligation de neutralité.
Le harcèlement scolaire fait l'objet d'une politique de prévention (programme pHARe) : l'enseignant doit repérer, signaler et accompagner.`,
`L'ÉCOLE INCLUSIVE
L'école inclusive repose sur la loi de 2005 pour l'égalité des droits et des chances, la participation et la citoyenneté des personnes handicapées, qui affirme le droit à la scolarisation en milieu ordinaire.
Le PPS (projet personnalisé de scolarisation) concerne les élèves en situation de handicap ; il est élaboré avec la MDPH. Le PAP (plan d'accompagnement personnalisé) concerne les élèves présentant des troubles des apprentissages durables, comme les troubles « dys ». Le PAI (projet d'accueil individualisé) concerne les élèves atteints de maladies chroniques ou d'allergies. Le PPRE (programme personnalisé de réussite éducative) concerne les élèves qui risquent de ne pas maîtriser les connaissances attendues.
L'AESH (accompagnant des élèves en situation de handicap) accompagne certains élèves en classe. Le RASED (réseau d'aides spécialisées aux élèves en difficulté) apporte des aides spécialisées. L'ULIS (unité localisée pour l'inclusion scolaire) permet la scolarisation d'élèves en situation de handicap avec des temps d'inclusion en classe ordinaire.`] },

{ id: 'off-fr-langue', title: 'Français – maîtrise de la langue (niveau cycle 4)', subject: 'Français', voies: ['b3', 'b5', 'autre', 'nd'], pages: [
`CLASSES GRAMMATICALES (NATURES)
Les mots variables sont : le nom, le déterminant, l'adjectif, le pronom et le verbe. Les mots invariables sont : l'adverbe, la préposition, la conjonction de coordination, la conjonction de subordination et l'interjection.
Le déterminant est un mot qui précède le nom et forme avec lui un groupe nominal ; il indique le genre et le nombre.
Le pronom est un mot qui remplace ou représente un nom, un groupe nominal ou une idée.
L'adverbe est un mot invariable qui modifie le sens d'un verbe, d'un adjectif, d'un autre adverbe ou d'une phrase.
La préposition est un mot invariable qui introduit un complément (à, de, par, pour, sans, avec…).`,
`FONCTIONS SYNTAXIQUES
Le sujet est le groupe qui commande l'accord du verbe ; on le repère avec l'encadrement « c'est… qui ».
Le complément d'objet direct (COD) est un complément du verbe construit sans préposition ; il n'est ni déplaçable ni supprimable en général.
Le complément d'objet indirect (COI) est un complément du verbe introduit par une préposition (parler à quelqu'un, se souvenir de quelque chose).
Le complément circonstanciel est un complément de phrase, généralement déplaçable et supprimable, qui indique le temps, le lieu, la cause, le but, la manière, etc.
L'attribut du sujet est une expansion reliée au sujet par un verbe d'état (être, paraître, sembler, devenir, rester, demeurer).
L'épithète est une fonction de l'adjectif placé directement à côté du nom. Le complément du nom est un groupe, souvent introduit par une préposition, qui complète un nom.`,
`LA PHRASE COMPLEXE
Une phrase complexe contient plusieurs propositions, donc plusieurs verbes conjugués. Les propositions peuvent être juxtaposées (reliées par une ponctuation), coordonnées (reliées par une conjonction de coordination) ou subordonnées.
La proposition subordonnée relative est introduite par un pronom relatif (qui, que, quoi, dont, où, lequel) et complète un antécédent.
La proposition subordonnée conjonctive complétive est introduite par « que » et occupe souvent la fonction de COD du verbe principal.
La proposition subordonnée circonstancielle est introduite par une conjonction de subordination (quand, parce que, pour que, bien que, si…) et exprime une circonstance.`,
`VERBE, LEXIQUE ET ORTHOGRAPHE
Les modes personnels sont l'indicatif, le subjonctif, le conditionnel et l'impératif ; les modes impersonnels sont l'infinitif et le participe.
Le participe passé employé avec être s'accorde avec le sujet. Le participe passé employé avec avoir s'accorde avec le COD si celui-ci est placé avant le verbe.
La dérivation est un procédé de formation des mots qui ajoute un préfixe ou un suffixe à un radical. La composition est un procédé qui associe plusieurs mots ou radicaux pour former un mot nouveau.
La polysémie désigne le fait qu'un mot possède plusieurs sens. Un champ lexical est un ensemble de mots qui se rapportent à un même thème.
Le phonème est la plus petite unité sonore distinctive de la langue. Le graphème est la lettre ou le groupe de lettres qui transcrit un phonème. Le morphème est la plus petite unité porteuse de sens.`,
`FIGURES DE STYLE ET DISCOURS RAPPORTÉ
La comparaison rapproche deux éléments à l'aide d'un outil de comparaison (comme, tel, pareil à). La métaphore rapproche deux éléments sans outil de comparaison. La personnification attribue des caractéristiques humaines à un objet ou à un animal.
L'hyperbole est une exagération. La litote consiste à dire moins pour suggérer plus. L'euphémisme atténue une réalité déplaisante. L'antithèse oppose deux termes. L'oxymore associe deux termes contradictoires dans un même groupe. L'anaphore est la répétition d'un mot en début de phrase ou de vers.
Le discours direct rapporte les paroles telles quelles, avec guillemets ou tirets. Le discours indirect les intègre dans une subordonnée, avec des changements de pronoms et de temps. Le discours indirect libre mêle la voix du narrateur et celle du personnage sans subordination.`] },

{ id: 'off-fr-did', title: 'Didactique du français : lecture, écriture, oral', subject: 'Français', voies: ['b3', 'b5', 'autre', 'nd'], pages: [
`APPRENDRE À LIRE
Lire, c'est à la fois identifier les mots écrits et comprendre. Ce modèle est appelé « conception simple de la lecture » (Gough et Tunmer) : la compréhension en lecture est le produit du décodage et de la compréhension du langage oral.
La conscience phonologique est la capacité à percevoir et manipuler les unités sonores de la langue (syllabes, rimes, phonèmes). Elle se travaille dès la maternelle.
Le principe alphabétique est la compréhension que les lettres de l'écrit codent les sons de l'oral.
Les programmes privilégient un enseignement explicite et progressif des correspondances graphèmes-phonèmes au CP, avec des textes dont la part déchiffrable par l'élève est importante.`,
`FLUENCE ET COMPRÉHENSION
La fluence est la capacité à lire un texte avec rapidité, exactitude et expressivité ; on la mesure souvent en mots correctement lus par minute.
La compréhension s'enseigne : il faut apprendre aux élèves à faire des inférences, à se représenter la situation, à repérer les personnages et leurs intentions, à reformuler et à contrôler leur compréhension.
Une inférence est une information non explicite que le lecteur déduit en combinant le texte et ses connaissances.
L'enseignement explicite consiste à rendre visibles les stratégies : l'enseignant explique, montre (modelage), guide la pratique, puis laisse les élèves s'entraîner en autonomie.`,
`ÉCRITURE, ORAL ET NOUVEAUX PROGRAMMES
La production d'écrits s'enseigne en plusieurs étapes : planifier, mettre en texte, réviser. La réécriture à partir d'un premier jet est un levier central.
L'oral est à la fois un objet d'enseignement (apprendre à parler, écouter, débattre) et un outil d'apprentissage dans toutes les disciplines.
L'étude de la langue (grammaire, orthographe, lexique) doit être pratiquée régulièrement et en lien avec la lecture et l'écriture, avec des temps d'entraînement fréquents.
De nouveaux programmes de français et de mathématiques ont été publiés en 2024 pour l'école, avec une entrée en vigueur progressive à partir de la rentrée 2025. Vérifie le texte exact et le calendrier sur Éduscol et au Bulletin officiel.`] },

{ id: 'off-ma-c4', title: 'Mathématiques – contenus du cycle 4 pour l’écrit', subject: 'Mathématiques', voies: ['b3', 'b5', 'autre', 'nd'], pages: [
`NOMBRES ET CALCULS
Un nombre premier est un nombre entier qui admet exactement deux diviseurs : 1 et lui-même. Tout entier supérieur ou égal à 2 se décompose en produit de facteurs premiers.
Un nombre décimal est un nombre qui peut s'écrire sous la forme d'une fraction décimale. Un nombre rationnel est un nombre qui peut s'écrire sous la forme d'un quotient de deux entiers.
Les priorités opératoires imposent d'effectuer les calculs entre parenthèses, puis les puissances, puis multiplications et divisions, puis additions et soustractions.
Le calcul littéral utilise des lettres pour représenter des nombres. Développer consiste à transformer un produit en somme ; factoriser consiste à transformer une somme en produit. Les identités remarquables : (a+b)² = a² + 2ab + b², (a-b)² = a² - 2ab + b², (a+b)(a-b) = a² - b².
Résoudre une équation consiste à trouver toutes les valeurs de l'inconnue qui rendent l'égalité vraie.`,
`PROPORTIONNALITÉ ET FONCTIONS
Deux grandeurs sont proportionnelles si l'on passe des valeurs de l'une aux valeurs de l'autre en multipliant toujours par un même nombre, appelé coefficient de proportionnalité.
Les procédures de résolution sont : la propriété de linéarité additive, la propriété de linéarité multiplicative, le passage par l'unité, l'utilisation du coefficient de proportionnalité et le produit en croix.
Un pourcentage est une proportion exprimée sur 100. Augmenter de t % revient à multiplier par (1 + t/100).
Une fonction linéaire est une fonction de la forme x ↦ ax ; elle modélise une situation de proportionnalité et sa représentation graphique est une droite passant par l'origine. Une fonction affine est une fonction de la forme x ↦ ax + b ; sa représentation graphique est une droite.`,
`GÉOMÉTRIE, GRANDEURS ET MESURES
Le théorème de Pythagore : dans un triangle rectangle, le carré de l'hypoténuse est égal à la somme des carrés des deux autres côtés. Sa réciproque permet de démontrer qu'un triangle est rectangle.
Le théorème de Thalès permet de calculer des longueurs dans une configuration de deux droites sécantes coupées par deux droites parallèles. Sa réciproque permet de démontrer que deux droites sont parallèles.
La trigonométrie dans le triangle rectangle utilise le cosinus, le sinus et la tangente d'un angle aigu.
Le périmètre est la longueur du contour d'une figure. L'aire est la mesure de la surface d'une figure. Périmètre et aire sont deux grandeurs indépendantes : deux figures de même périmètre peuvent avoir des aires différentes.
Une homothétie ou un agrandissement de rapport k multiplie les longueurs par k, les aires par k² et les volumes par k³.`,
`STATISTIQUES, PROBABILITÉS ET ALGORITHMIQUE
La moyenne est la somme des valeurs divisée par l'effectif total. La médiane est la valeur qui partage la série ordonnée en deux groupes de même effectif. L'étendue est la différence entre la plus grande et la plus petite valeur.
La probabilité d'un événement est un nombre compris entre 0 et 1. Dans une situation d'équiprobabilité, elle est égale au nombre d'issues favorables divisé par le nombre d'issues possibles.
L'algorithmique au cycle 4 s'appuie notamment sur la programmation par blocs (Scratch) : boucles, instructions conditionnelles, variables.
Conseil pour l'écrit : rédiger des justifications complètes, car la qualité des explications est évaluée.`] },

{ id: 'off-ma-did', title: 'Didactique des mathématiques', subject: 'Mathématiques', voies: ['b3', 'b5', 'autre', 'nd'], pages: [
`NOMBRES ET NUMÉRATION
La numération décimale de position repose sur deux principes : le principe décimal (dix unités d'un rang forment une unité du rang supérieur) et le principe de position (la valeur d'un chiffre dépend de sa place dans l'écriture du nombre).
L'aspect cardinal du nombre exprime une quantité. L'aspect ordinal du nombre exprime une position dans une liste ordonnée.
La comptine numérique est la suite orale des nombres ; la réciter ne suffit pas pour savoir dénombrer. Le dénombrement exige la correspondance terme à terme et la compréhension que le dernier mot-nombre prononcé désigne la quantité totale.`,
`RÉSOLUTION DE PROBLÈMES
La résolution de problèmes est au cœur de l'activité mathématique. Les classifications de Vergnaud distinguent les structures additives (composition, transformation, comparaison) et les structures multiplicatives (proportionnalité simple, produit de mesures).
La modélisation consiste à passer d'une situation concrète à une représentation mathématique. Les schémas en barres sont recommandés pour aider à représenter les problèmes.
La démarche manipuler, verbaliser, abstraire organise les apprentissages : l'élève agit sur du matériel, explique ce qu'il fait, puis passe aux représentations symboliques.
Le calcul mental et les automatismes doivent être travaillés quotidiennement : ils libèrent la mémoire de travail pour la résolution de problèmes.`,
`CONCEPTS DE DIDACTIQUE
La théorie des situations didactiques est due à Guy Brousseau. Une situation adidactique est une situation où l'élève agit sur un problème sans que l'enseignant indique la solution, le milieu lui renvoyant des rétroactions.
La dévolution est le processus par lequel l'enseignant fait accepter à l'élève la responsabilité de résoudre le problème. L'institutionnalisation est le moment où l'enseignant donne un statut de savoir officiel à ce qui a été découvert.
Le contrat didactique désigne l'ensemble des attentes implicites réciproques entre l'enseignant et les élèves (exemple célèbre : « l'âge du capitaine »).
Un obstacle didactique est une difficulté qui provient de choix d'enseignement ; un obstacle épistémologique provient du savoir lui-même. L'erreur est une information sur la conception de l'élève : il faut l'analyser plutôt que simplement la sanctionner.
Erreur fréquente : penser que 2,15 est plus grand que 2,5 parce que 15 est plus grand que 5 ; elle révèle une conception des décimaux comme deux entiers séparés par une virgule.`] },

{ id: 'off-psy', title: 'Apprentissages, développement de l’enfant et gestion de classe', subject: 'Didactique et pédagogie', voies: ['b3', 'b5', 'autre', 'nd'], pages: [
`THÉORIES DU DÉVELOPPEMENT ET DE L'APPRENTISSAGE
Piaget décrit quatre stades : le stade sensori-moteur (0-2 ans), le stade préopératoire (2-7 ans), le stade des opérations concrètes (7-11 ans) et le stade des opérations formelles (à partir de 11-12 ans). Pour lui, l'enfant construit ses connaissances par assimilation et accommodation.
La zone proximale de développement, concept de Vygotski, désigne l'écart entre ce que l'enfant sait faire seul et ce qu'il peut réussir avec l'aide d'un adulte ou d'un pair.
L'étayage, concept de Bruner, désigne l'ensemble des interactions d'aide de l'adulte qui permettent à l'enfant de réaliser une tâche qu'il ne pourrait pas réussir seul.
Le conflit sociocognitif est un désaccord entre pairs qui oblige chacun à confronter et réorganiser ses représentations.`,
`SCIENCES COGNITIVES ET MÉMOIRE
La mémoire de travail est la mémoire qui maintient et manipule temporairement les informations ; sa capacité est limitée. La mémoire à long terme stocke durablement les connaissances.
L'effet test désigne le fait que s'interroger pour récupérer une information en mémoire renforce davantage l'apprentissage que relire. L'apprentissage espacé consiste à répartir les révisions dans le temps plutôt que de les concentrer.
La métacognition est la connaissance et le contrôle qu'un élève a de ses propres processus d'apprentissage.
Stanislas Dehaene identifie quatre piliers de l'apprentissage : l'attention, l'engagement actif, le retour sur erreur et la consolidation.
La motivation est renforcée par le sentiment d'efficacité personnelle et par la compréhension du sens des tâches.`,
`ÉVALUER ET DIFFÉRENCIER
L'évaluation diagnostique est réalisée avant un apprentissage pour connaître les acquis des élèves. L'évaluation formative accompagne l'apprentissage et sert à réguler. L'évaluation sommative fait le bilan des acquis à la fin d'une séquence.
La différenciation pédagogique consiste à adapter les contenus, les supports, les démarches ou l'accompagnement aux besoins des élèves, tout en visant les mêmes objectifs.
Les évaluations nationales repères permettent d'identifier en début d'année les besoins des élèves dans plusieurs niveaux de l'école élémentaire.
Une séquence est un ensemble de séances organisées autour d'un même objectif d'apprentissage. Une séance comprend en général une phase de découverte ou de recherche, une mise en commun, une phase de structuration ou d'institutionnalisation, puis un entraînement.
Une gestion de classe efficace repose sur des règles explicites, des routines, des consignes claires et une attention portée au climat scolaire.`] },

{ id: 'off-eps', title: 'EPS et préparation de l’oral 2', subject: 'EPS', voies: ['b3', 'b5', 'autre', 'nd'], pages: [
`LES CHAMPS D'APPRENTISSAGE EN EPS
À l'école élémentaire, l'EPS est organisée en quatre champs d'apprentissage : produire une performance optimale, mesurable à une échéance donnée ; adapter ses déplacements à des environnements variés ; s'exprimer devant les autres par une prestation artistique et/ou acrobatique ; conduire et maîtriser un affrontement collectif ou interpersonnel.
À l'école maternelle, les objectifs portent sur agir dans l'espace, dans la durée et sur les objets ; adapter ses équilibres et ses déplacements ; communiquer avec les autres au travers d'actions à visée expressive ou artistique ; collaborer, coopérer, s'opposer.
Le savoir nager est une priorité nationale : l'attestation du savoir-nager en sécurité (ASNS) peut être délivrée dès le cycle 2.
Trente minutes d'activité physique quotidienne sont généralisées à l'école élémentaire, en plus des heures d'EPS.`,
`CONCEVOIR UNE SITUATION EN EPS
Une situation d'apprentissage en EPS précise : l'objectif, le but pour l'élève, le dispositif matériel, les consignes, les critères de réussite, les critères de réalisation et les variables didactiques pour simplifier ou complexifier.
Les critères de réussite indiquent si le but est atteint ; les critères de réalisation indiquent comment s'y prendre.
La sécurité active et passive doit toujours être anticipée : matériel, espace, échauffement, règles.
Pour l'entretien, il faut connaître les valeurs de la République, la laïcité, le rôle de l'enseignant au sein de l'équipe, les relations avec les familles et savoir analyser une situation professionnelle concrète (conflit, harcèlement, élève à besoins particuliers) en s'appuyant sur le cadre réglementaire.`] },

{ id: 'off-autres', title: 'Sciences, histoire-géographie, EMC, arts et langues', subject: 'Sciences et technologie', voies: ['b3', 'b5', 'autre', 'nd'], pages: [
`SCIENCES ET TECHNOLOGIE
La démarche d'investigation comprend : une situation de départ et un questionnement, la formulation d'hypothèses, la conception et la réalisation d'expériences, l'analyse des résultats, puis une conclusion confrontée au savoir établi.
Une variable est un facteur que l'on fait varier dans une expérience ; il ne faut faire varier qu'un seul facteur à la fois pour tester une hypothèse.
Les conceptions initiales des élèves (représentations) doivent être recueillies et prises en compte pour construire le savoir scientifique.
Le cahier d'expériences permet à l'élève de garder la trace de ses hypothèses, de ses observations et de ses conclusions.`,
`HISTOIRE-GÉOGRAPHIE ET EMC
L'histoire à l'école s'appuie sur des repères chronologiques et sur l'étude de documents : la frise chronologique aide à situer les périodes.
La géographie à l'école part des espaces vécus par l'élève pour aller vers des espaces plus lointains : habiter, se déplacer, consommer.
L'enseignement moral et civique (EMC) vise à former un citoyen libre, responsable, capable de jugement critique. Un nouveau programme d'EMC a été publié en 2024, avec une mise en œuvre progressive : vérifie le texte sur Éduscol.
Le débat réglé et le conseil d'élèves sont des dispositifs fréquents en EMC.`,
`ARTS ET LANGUES VIVANTES
Le parcours d'éducation artistique et culturelle (PEAC) repose sur trois piliers : la rencontre avec des œuvres et des artistes, la pratique artistique et l'acquisition de connaissances.
Les arts plastiques développent l'expérimentation, la représentation et l'expression ; l'éducation musicale associe écoute et pratique vocale.
L'enseignement des langues vivantes commence dès le CP. Le cadre européen commun de référence pour les langues (CECRL) définit des niveaux de compétence : le niveau A1 est visé en fin d'école élémentaire.
Les activités langagières sont : comprendre l'oral, s'exprimer oralement en continu, prendre part à une conversation, comprendre l'écrit et écrire.`] }
].map(c => ({ ...c, src: 'officiel', upd: 1 }));