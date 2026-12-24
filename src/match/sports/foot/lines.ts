/**
 * The commentary of a match, sentence by sentence. `text.ts` picks and fills them.
 *
 * Slots: `{p}` the player, `{p2}` the passer or the player going off, `{gk}` the keeper in front, `{d1}` and `{d2}` the
 * two defenders who left a gap, `{team}` the team it is good or bad for, `{rival}` the other one, `{score}` the higher
 * figure first, `{geste}` how the goal was scored (see `GESTURES`), always next to the player it describes. `{de p}`,
 * `{à team}` bend the name to the sentence. A line is only drawn when all it names is known.
 *
 * A line must hold with every name and every club: no agreement with a club's name, and nothing the match may contradict
 * without a condition. One exclamation mark at most, 90 characters once filled.
 */
import type { FootPos } from "../../../data/types";
import type { GoalKind, Mode } from "./types";

export type TextKind = "coup_envoi" | "but_jeu" | "but_tete" | "but_loin" | "but_contre" | "but_penalty" | "but_csc"
  | "but_lien_club" | "trou_defense"
  // What a goal means, whatever the way it was scored.
  | "but_ouverture" | "but_egalisation" | "but_avantage" | "but_break" | "but_large" | "but_espoir" | "but_honneur"
  | "but_double" | "but_triple" | "but_remplacant" | "but_revanche" | "but_riposte" | "but_coup_sur_coup"
  | "arret" | "poteau" | "a_cote" | "contre" | "trou_occasion" | "penalty_manque"
  | "jaune" | "rouge" | "second_jaune" | "blessure" | "remplacement" | "remplacement_blessure" | "remplacement_gardien"
  | "plan_attaque" | "plan_ferme" | "plan_normal" | "plan_contre" | "plan_pressing"
  | "mi_temps" | "fin_victoire" | "fin_nul" | "fin_defaite";

/** What the match is living when the line is said. « Told » means told by the commentary: some shots never are. */
export interface Facts {
  min: number;
  /** The team plays at home. */
  home: boolean;
  /** Goals of the team and of the other one, the one being told included. */
  us: number;
  them: number;
  goal: GoalKind | null;
  /** Nobody gave the scorer the ball. */
  solo: boolean;
  outcome: "arret" | "poteau" | "a_cote" | "contre" | null;
  /** Where the player stands, when the card says the same line: a forward lent to the defence is neither. */
  pos: FootPos | null;
  /** The player stands in goal, a goalkeeper or not. */
  keeping: boolean;
  /** One of the best players of the game. */
  star: boolean;

  /** The largest lead and the largest deficit of the team before this. */
  led: number;
  trailed: number;
  /** The largest deficit of the team since the score was last level. */
  deficit: number;
  /** Players gone and not replaced, the one being told included. */
  missing: number;
  /** Minutes since the first of them went, and goals conceded since. */
  shortFor: number;
  concededShort: number;
  /** Minutes since the last goal of each team. */
  sinceOurs: number;
  sinceTheirs: number;
  /** The minute the score last went from level to a lead, or back to level. */
  turned: number;
  /** The line just before told a goal. */
  afterGoal: boolean;
  /** Chances told so far, both teams. */
  chances: number;

  /** The player's match so far, a goal being told included. */
  goals: number;
  /** Minutes since the player's previous goal, and since they came on. */
  sinceOwn: number;
  sinceEntry: number;
  /** The coach brought them on by choice, and not for an injured player or an empty goal. */
  chosen: boolean;
  posts: number;
  wides: number;
  /** Chances of the player stopped by this very keeper. */
  stopped: number;
  tries: number;
  missedPenalty: boolean;
  /** Goals of the player against this very keeper, before this one. */
  against: number;
  /** Saves of this keeper told so far, and goals let in before this one. */
  saves: number;
  conceded: number;

  /** Both defenders of the gap are centre-backs; the same two were caught before. */
  central: boolean;
  again: boolean;

  /** Cards told so far, and minutes since the last one. */
  cards: number;
  sinceCard: number;

  /** Injury: someone can come on. */
  replaced: boolean;
  /** Change: more attacking (above 0) or more defensive than the player going off. */
  shift: number;
  /** Changes of the team told just before, in the same minute. */
  streak: number;
  /** What the player going off did. */
  outGoals: number;
  outBooked: boolean;
  /** An outfield player comes on to keep goal. */
  gloves: boolean;

  /** The posture the team leaves, and whether half-time has just been whistled. */
  from: Mode;
  resumed: boolean;
}

type When = (f: Facts) => boolean;
/** `weight`: how much likelier than a general line it is, when it can be said. */
export interface Entry { text: string; when?: When; weight?: number }

const any = (...texts: string[]): Entry[] => texts.map((text) => ({ text }));
/** Lines that would be wrong otherwise. */
const when = (cond: When, ...texts: string[]): Entry[] => texts.map((text) => ({ text, when: cond }));
/** Lines that say something of the match, in a situation it often comes to. */
const apt = (cond: When, ...texts: string[]): Entry[] => texts.map((text) => ({ text, when: cond, weight: 2 }));
/** Lines written for a moment that may not come back. */
const rare = (cond: When, ...texts: string[]): Entry[] => texts.map((text) => ({ text, when: cond, weight: 5 }));
/** Plain ones, for three names too long to say more. */
const brief = (...texts: string[]): Entry[] => texts.map((text) => ({ text, weight: 0.05 }));

const all = (...conds: When[]): When => (f) => conds.every((c) => c(f));
const either = (...conds: When[]): When => (f) => conds.some((c) => c(f));
const not = (cond: When): When => (f) => !cond(f);
const between = (from: number, to: number): When => (f) => f.min >= from && f.min <= to;
const stoppage: When = (f) => f.min > 90;
const home: When = (f) => f.home;
const away: When = (f) => !f.home;
/** Goals ahead, exactly; below 0, behind. */
const by = (n: number): When => (f) => f.us - f.them === n;
const ahead: When = (f) => f.us > f.them;
const behind: When = (f) => f.us < f.them;
const level: When = (f) => f.us === f.them;
const solo: When = (f) => f.solo;
const kind = (...kinds: GoalKind[]): When => (f) => f.goal !== null && kinds.includes(f.goal);
const at = (...places: FootPos[]): When => (f) => f.pos !== null && places.includes(f.pos);
const back = at("DC", "DD", "DG");
const midfield = at("MDC", "MC", "MOC");
const winger = at("AD", "AG");
const front = at("BU", "AD", "AG");
const keeping: When = (f) => f.keeping;
const outcome = (o: NonNullable<Facts["outcome"]>): When => (f) => f.outcome === o;
const ten: When = (f) => f.missing === 1;
/** At ten for so long that the match has been about it. */
const tenFor = (minutes: number): When => all(ten, (f) => f.shortFor >= minutes);
/** Minutes the same team has led, or the score been level. */
const steady = (f: Facts) => f.min - f.turned;
/** One goal is enough: level, or a goal behind. */
const within: When = either(level, by(-1));
/** On for a short while, when the others have an hour in their legs. */
const fresh: When = (f) => f.sinceEntry <= 15 && f.min >= 55;
const served = not(solo);
/** Nothing told yet. */
const quiet: When = (f) => f.chances === 0 && f.us + f.them === 0;

/** How the goal was scored, to go with a line about what it means. */
export const GESTURES: Record<Exclude<GoalKind, "csc">, readonly string[]> = {
  jeu: [
    "du plat du pied", "d’une frappe croisée", "d’une frappe sèche", "à bout portant", "à ras de terre", "en force",
    "d’un ballon piqué", "servi par {p2}", "sur une passe {de p2}", "sur un service {de p2}",
  ],
  tete: [
    "de la tête", "d’un coup de tête", "d’une tête croisée", "d’une tête piquée", "sur un centre {de p2}", "sur un corner {de p2}",
  ],
  loin: ["de loin", "des vingt-cinq mètres", "d’une frappe lointaine", "d’une frappe de loin"],
  contre: ["en contre", "au bout du contre", "sur un contre éclair", "lancé par {p2}"],
  penalty: ["sur penalty", "d’un penalty en force", "d’un penalty à contre-pied"],
};

export const LINES: Record<TextKind, readonly Entry[]> = {
  coup_envoi: any(
    "C’est parti entre {team} et {rival} !",
    "Le ballon roule. Premières passes, premiers duels, on se jauge.",
    "On y est. {team} reçoit {rival}, et les tribunes donnent déjà de la voix.",
    "Les capitaines se serrent la main, l’arbitre regarde sa montre… c’est parti.",
    "Un dernier mot dans le rond central, un coup de sifflet, et ça joue.",
    "{team} contre {rival}. Quatre-vingt-dix minutes pour se départager.",
    "Long ballon devant, d’entrée. Personne ne veut perdre le premier duel.",
    "Les écharpes sont levées, le ballon est au centre… allez, on joue.",
    "{rival} se présente chez {team}. Coup d’envoi.",
    "Dernières consignes du banc, l’arbitre porte le sifflet à sa bouche… et ça démarre.",
    "Les gardiens tapent dans leurs gants, les tribunes chantent. En avant.",
    "Fini de parler, place au jeu entre {team} et {rival}.",
    "Les maillots sont encore propres, ça ne va pas durer. C’est parti.",
    "Le rond central se vide, l’arbitre lève le bras… le match commence.",
    "Le stade retient son souffle… coup de sifflet, on joue.",
    "Onze d’un côté, onze de l’autre, un ballon au milieu. {team} contre {rival}, c’est parti.",
  ),

  // --- Goals, by the way they are scored ---

  but_jeu: [
    ...any(
      "{p} élimine son vis-à-vis, entre dans la surface et ajuste {gk}.",
      "Crochet {de p}, frappe enroulée… pleine lucarne !",
      "{gk} effleure le ballon, pas plus. La frappe {de p} est au fond.",
      "À l’entrée de la surface, {p} ne se pose pas de question. Petit filet !",
      "Quel sang-froid… {p} attend {que gk} se couche, et place son ballon.",
      "{p} se retourne dans un mouchoir de poche et frappe. Au ras du poteau, dedans.",
      "Au premier poteau, là où personne ne l’attendait : {p} surprend {gk}.",
      "Le petit ballon piqué, il l’a osé ! {p} laisse {gk} assis sur la pelouse.",
      "Frappe croisée {de p}… poteau rentrant !",
      "Personne ne sort sur {p}. Il arme, il croise, et {gk} n’y peut rien.",
      "Entre les jambes {de gk} ! {p} ne pouvait pas mieux viser.",
      "Volée {de p}, sans contrôle… {gk} n’a pas bougé.",
      "La défense recule, recule encore, et {p} la punit à ras de terre.",
      "Aux six mètres, {p} devance tout le monde. Du bout du pied, mais au fond.",
      "Contrôle, crochet, frappe, but. {p} a tout fait juste.",
      "Plein axe, {p} décoche… et le filet tremble encore.",
      "Un temps d’avance sur tout le monde, {p} glisse le ballon sous {gk}.",
      "{p2} glisse entre les lignes, {p} contrôle et croise. Dedans.",
      "Décalage {de p2}, {p} n’a plus qu’à ouvrir son pied. Petit filet.",
      "{p2} lève la tête, trouve {p} dans la surface… du plat du pied, au fond.",
      "Une-deux avec {p2}, et {p} se retrouve seul devant {gk}. Il ne tremble pas.",
      "Ballon par-dessus la défense, signé {p2}. {p} reprend de volée, imparable.",
      "En retrait {de p2}… {p} arrive lancé et claque sous la barre !",
      "{p} part dans le dos de la défense, {p2} l’a vu… et c’est au fond.",
      "La passe {de p2} casse deux lignes, {p} fait le reste.",
      "Tout part {de p2}, tout finit par {p}, au second poteau.",
      "{p2} attire trois hommes et décale. {p} remercie, du plat du pied.",
      "Long ballon {de p2}, {p} contrôle de la poitrine et croise. Au fond, quel geste.",
      "Talonnade {de p2} dans la surface, {p} surgit… et le ballon est au fond.",
      "La défense regarde {p2}, {p2} regarde {p}. Trop tard, c’est dedans.",
    ),
    ...when(solo,
      "Ballon mal dégagé, {p} a suivi… et ne se fait pas prier pour marquer.",
      "Ça cafouille devant le but, {p} traîne par là et pousse au fond.",
      "{gk} repousse, mais dans les pieds {de p}. Ça ne pardonne pas.",
      "Relance ratée, {p} intercepte et file marquer. Quel cadeau.",
    ),
    ...rare(at("DD", "DG"), "Le latéral est monté jusque dans la surface… et c’est {p} qui marque !"),
    ...rare(at("DC"), "Un défenseur central en renard des surfaces ? Oui, {p}, et c’est au fond."),
    ...rare(back, "Mais que fait {p} si haut ? Eh bien, il marque."),
    ...rare(midfield, "{p} s’est projeté depuis le milieu, personne ne l’a suivi. Dedans."),
    ...rare(winger, "{p} repique dans l’axe, enroule… {gk} est trop court."),
    ...rare(at("BU"), "Dos au but, {p} pivote et frappe dans le même mouvement. Du travail d’avant-centre."),
    ...rare(all(front, (f) => f.star), "Un appel, un contrôle, un but. {p} dans ses œuvres."),
  ],

  but_tete: [
    ...any(
      "{p} s’élève plus haut que tout le monde. Coup de tête, filet.",
      "Ballon au second poteau, {p} arrive lancé. De la tête, en force, imparable.",
      "{p} prend le meilleur dans les airs. Tête croisée, {gk} est battu.",
      "Dans le paquet, une tête dépasse : celle {de p}. Au fond.",
      "{gk} hésite à sortir, {p} n’hésite pas. De la tête, sous la barre.",
      "Tête décroisée {de p}… le ballon lobe {gk} et retombe dans le but.",
      "{p} se défait du marquage et pique sa tête au sol. {gk} est trop court.",
      "Ils sont deux sur {p}. Il saute plus haut, et marque de la tête.",
      "Le coup de tête {de p} part comme une frappe. {gk} ne voit rien passer.",
      "Tête plongeante {de p}, et c’est au fond ! Il fallait oser.",
      "On a oublié {p} devant le but, et sa tête ne pardonne pas.",
      "Centre {de p2}… {p} coupe de la tête au premier poteau. Dedans !",
      "Corner {de p2}, tout le monde saute, {p} saute mieux. C’est au fond.",
      "{p2} dépose le ballon sur la tête {de p}. Il n’avait plus qu’à piquer.",
      "Coup franc {de p2}, la défense dort, {p} non. De la tête, au fond.",
      "Le centre {de p2} est tendu, {p} plonge… tête au ras du poteau, dedans.",
      "Quelle détente {de p} ! Le centre {de p2} était parfait, la tête aussi.",
      "{p2} centre fort, {p} dévie du front, et {gk} est pris à contre-pied.",
    ),
    ...when(solo,
      "Le ballon reste en l’air une éternité… {p} s’arrache, de la tête, au fond.",
      "Ça flotte au-dessus des six mètres, et c’est {p} qui place son front.",
      "Second ballon après un corner, {p} remet la tête… et ça rentre !",
    ),
    ...rare(at("DC"),
      "{p} était monté pour le corner, et il a bien fait : coup de tête gagnant.",
      "La tour de contrôle a parlé. Coup de tête {de p}, sans contestation.",
    ),
  ],

  but_loin: [
    ...any(
      "{p} arme des vingt-cinq mètres… pleine lucarne !",
      "On lui laisse de l’espace, {p} en profite. De loin, en force, sous la barre.",
      "Frappe lointaine {de p}, le ballon flotte… et {gk} est battu.",
      "Vingt-cinq mètres, trente peut-être… {p} s’en moque, c’est au fond !",
      "Un missile {de p}, de loin. {gk} a surtout entendu le filet.",
      "Personne ne sort ? Alors {p} arme, de loin, et trouve le petit filet.",
      "Quelle frappe {de p} ! De loin, le ballon touche la barre et rentre.",
      "{gk} est trop avancé, {p} l’a vu… lobé, de quarante mètres !",
      "{p} ouvre son pied aux vingt-cinq mètres, le ballon s’enroule et meurt au fond.",
      "Sans élan, de très loin, {p} surprend tout le stade. Et surtout {gk}.",
      "Ça part comme un boulet du pied {de p}, à trente mètres. {gk} plonge trop tard.",
      "Contrôle, coup d’œil, et {p} l’envoie dans la lucarne, de loin.",
      "Remise {de p2}, {p} prend sa chance de loin… dans le mille !",
      "{p2} lui laisse le ballon, {p} allume de loin. Ras du poteau, dedans.",
      "Passe {de p2}, contrôle orienté {de p}, et une mine des vingt-cinq mètres. Au fond.",
    ),
    ...when(solo,
      "Coup franc direct, {p} contourne le mur. {gk} reste planté sur sa ligne.",
      "Le mur saute, la frappe {de p} passe dessous… et c’est au fond !",
      "Le ballon revient sur {p} à trente mètres. Demi-volée… lucarne !",
    ),
    ...when(home, "Le public criait « frappe », {p} l’a écouté. De loin, en pleine lucarne."),
    ...rare(midfield, "{p} récupère au milieu, avance, avance… et lâche une mine de loin. Dedans."),
  ],

  but_contre: [
    ...when(served, "Ballon récupéré, trois passes, et {p} est au bout. Un modèle de contre."),
    ...any(
      "De leur surface à l’autre en dix secondes, et {p} termine le travail.",
      "Perte de balle au milieu, et c’est parti… {p} va au bout, {gk} est battu.",
      "{p} part de son camp, personne ne le rattrape. Face à {gk}, il croise.",
      "Ça va trop vite pour {rival}… {p} élimine {gk} et marque dans le but vide.",
      "Le corner d’en face est repoussé, et {p} file au but. En contre, sans pitié.",
      "{rival} avait laissé la porte ouverte, {p} s’y engouffre et marque.",
      "Une relance, une accélération, une frappe {de p}… dedans. Quel contre.",
      "Le bloc {de rival} est coupé en deux, {p} passe au milieu et file marquer.",
      "{p} se lance dans la course de sa vie… et il lui reste assez de jus pour marquer.",
      "Interception, premier ballon vers l’avant, {p} est déjà parti. Et il marque.",
      "Les défenseurs courent après {p}, ils ne le reverront pas. Au fond.",
      "{p2} lance {p} dans le dos de la défense. Il file seul, et conclut.",
      "Quatre contre deux ! {p2} temporise, sert {p}… et c’est au fond.",
      "{p2} porte, {p} appelle, la passe arrive à l’heure. But, le contre est parfait.",
      "Transition éclair {de p2}, et {p} ajuste {gk} du bout du pied.",
      "À trois contre un, {p2} fait le bon choix : {p}, seul, du plat du pied.",
      "{p2} a levé la tête avant tout le monde. {p} court, {p} marque.",
    ),
  ],

  but_penalty: any(
    "Penalty. {p} s’élance, {gk} part du mauvais côté… c’est au fond.",
    "{p} pose son ballon, souffle, et transforme le penalty en force.",
    "Penalty bien deviné par {gk}, mais trop bien frappé par {p}.",
    "Main dans la surface, l’arbitre montre le point de penalty. {p} ne tremble pas.",
    "Fauché dans la surface, {p} se fait justice lui-même. Penalty transformé.",
    "Une panenka… {p} a osé la panenka, sur ce penalty !",
    "Petite course d’élan, contre-pied parfait : {p} transforme le penalty.",
    "Tout le monde retient son souffle, {p} s’avance… penalty transformé !",
    "Penalty sous la barre, en pleine puissance. {p} n’a pas voulu réfléchir.",
    "{gk} a plongé trop tôt, {p} a attendu. Penalty au milieu, tranquille.",
    "Croche-pied dans la surface, penalty indiscutable… et {p} s’en charge bien.",
    "À ras de terre, petit filet. Sur ce penalty, {p} n’a laissé aucune chance à {gk}.",
    "{gk} part du bon côté, il touche même le ballon… mais le penalty {de p} rentre.",
    "Le penalty est sifflé, les protestations n’y changent rien. {p} transforme.",
    "Onze mètres, {p} face à {gk}. Le penalty est sans appel.",
  ),

  // The scorer plays for the other side: {p} and {gk} are team-mates.
  but_csc: [
    ...any(
      "Centre tendu devant le but, {p} veut dégager… et trompe son propre gardien.",
      "Quelle malchance pour {p} ! Son tacle finit dans son propre but.",
      "{p} dévie la frappe, {gk} est pris à contre-pied. Contre son camp.",
      "Oh, {p}… Il voulait la mettre en corner, il marque contre son camp.",
      "Contre son camp ! {p} a coupé le centre, mais dans le mauvais sens.",
      "Mésentente entre {p} et {gk}, et le ballon roule dans leur propre but.",
      "Le ballon ricoche sur le genou {de p} et file au fond. Contre son camp.",
      "{p} se prend la tête à deux mains. Il vient de marquer contre son camp.",
      "Personne ne l’avait vu venir, surtout pas {gk} : {p} marque contre son camp.",
      "Tête en retrait {de p}, {gk} était déjà sorti… Contre son camp.",
      "Ballon chaud dans les six mètres, {p} le pousse du mauvais côté. Contre son camp.",
      "{team} n’en demandait pas tant : {p} marque contre son camp.",
      "Le centre n’avait rien de dangereux. {p} y met le pied, contre son camp.",
    ),
    ...rare(level, "Et c’est {p}, contre son camp, qui remet les deux équipes à égalité."),
    ...rare((f) => f.us === 1 && f.them === 0, "Drôle de façon d’ouvrir le score : {p} marque contre son camp."),
  ],

  but_lien_club: any(
    "{p2} pour {p}, et but : ces deux-là se trouvent les yeux fermés.",
    "Ils jouent ensemble toute l’année, et ça se voit. {p2} sert {p}, but.",
    "{p2} n’a pas besoin de regarder, il sait où est {p}. Passe, but.",
    "Un appel {de p}, {p2} a déjà compris, et c’est au fond. La force de l’habitude.",
    "Un mouvement répété cent fois à l’entraînement : {p2}, puis {p}, et le filet.",
    "Même club, même longueur d’onde : {p2} à la passe, {p} à la finition.",
    "{p2} lève les yeux, un regard suffit. {p} était déjà parti, et il conclut.",
    "Quelle entente entre {p2} et {p} ! But, et des heures d’entraînement derrière.",
    "{p} démarre avant même la passe, et marque. Avec {p2}, il connaît la musique.",
    "Coéquipiers en club, complices ici : {p2} offre, {p} marque.",
    "On dirait qu’ils se parlent sans un mot. {p2} donne, {p} finit.",
    "{p2} savait, {p} aussi, la défense non. Voilà à quoi servent les automatismes.",
    "Entre {p2} et {p}, pas besoin de grands discours. Passe, finition, but.",
    "Ça, c’est du vécu : {p2} cherche {p} sans se poser de question. Au fond.",
    "{p2} pour {p}, et au fond. Comme toutes les semaines.",
    "{p2} et {p} se connaissent par cœur, et ça finit au fond.",
  ),

  trou_defense: [
    ...any(
      "Qui prend {p} ? Ni {d1}, ni {d2}. Et ça se paie cash.",
      "{d1} regarde {d2}, {d2} regarde {d1}… et {p} marque.",
      "{d1} et {d2} ne se sont pas parlé. {p}, lui, a compris, et marque.",
      "Zéro entente entre {d1} et {d2}, et {p} n’en demandait pas tant.",
      "« Je l’ai », a dû penser {d1}. « Je l’ai », a dû penser {d2}. Merci, dit {p}.",
      "{d1} d’un côté, {d2} de l’autre, et personne sur {p}. Au fond.",
    ),
    ...when((f) => f.central, "La charnière grince : {d1} et {d2} se gênent, {p} en profite."),
    ...brief("{d1} et {d2} se regardent, {p} marque.", "Ni {d1} ni {d2} sur {p}. Au fond.", "Entre {d1} et {d2}, il y a {p}. But."),
    ...when(kind("jeu", "contre"),
      "Un boulevard entre {d1} et {d2}. {p} s’y promène, et marque.",
      "{d1} joue le hors-jeu, pas {d2}. {p} part dans le dos et conclut.",
      "{d1} monte, {d2} couvre, et {p} se retrouve seul au milieu. Dedans.",
      "Aucun lien entre {d1} et {d2} : la porte s’ouvre, {p} s’engouffre et marque.",
    ),
    ...when(all(kind("jeu", "contre"), (f) => f.central),
      "Dans l’axe, {d1} et {d2} se sont perdus de vue. {p} marque entre les deux.",
      "Plein axe, entre {d1} et {d2}, il y avait la place pour un camion. {p} marque.",
    ),
    ...when(kind("tete"),
      "{d1} laisse à {d2}, {d2} laisse à {d1}, et {p} s’impose de la tête.",
      "Au marquage, {d1} et {d2} se sont oubliés. {p}, seul, marque de la tête.",
    ),
    ...when(kind("loin"),
      "{d1} attend {que d2} sorte, {d2} attend {d1}. {p} n’attend pas : de loin, dedans.",
      "Personne pour gêner {p}, ni {d1}, ni {d2}. De loin, il ajuste {gk}.",
    ),
    ...rare((f) => f.again,
      "Encore {d1} et {d2}, encore un trou entre les deux. Et {p} marque.",
      "Toujours pas un mot entre {d1} et {d2}, et {p} présente l’addition.",
    ),
  ],

  // --- Goals, by what they mean ---

  but_ouverture: [
    ...any(
      "{geste}, {p} débloque le match.",
      "1-0 ! {p}, {geste}, vient de tout changer.",
      "Le premier coup est pour {team} : {p}, {geste}.",
      "Et c’est {p} qui frappe le premier, {geste}.",
      "{p2} avait vu l’ouverture, {p} en fait un but.",
    ),
    ...when(between(1, 75), "{p} ouvre la marque, {geste}. Le match est lancé pour de bon."),
    ...when(between(1, 85), "{rival} va devoir courir après le score. {p} a marqué, {geste}."),
    ...when(home, "Le stade se lève d’un bond : {p} ouvre le score, {geste}."),
    ...when(away, "Silence dans les tribunes. {p} vient d’ouvrir le score, {geste}."),
    ...rare(between(1, 10),
      "À froid ! {p}, {geste}, et {rival} est déjà derrière.",
      "On s’installe à peine, et {p} a déjà marqué, {geste}.",
      "Quelle entame ! {p} marque d’entrée, {geste}.",
    ),
    ...rare(between(27, 77),
      "Le verrou saute enfin ! {p}, {geste}.",
      "On attendait une étincelle, la voilà. {p}, {geste}, ouvre le score.",
      "Il fallait bien que quelqu’un s’y colle… {p}, {geste}.",
    ),
    ...rare(between(43, 45), "Juste avant la pause, {p} ouvre le score, {geste}. Le moment parfait."),
    ...rare(between(46, 49), "On vient de reprendre, et {p} marque déjà, {geste}."),
    ...rare((f) => f.min >= 78,
      "Et si c’était le but du match ? {p} marque, {geste}.",
      "Si tard, un but vaut de l’or. {p}, {geste}, ouvre le score.",
    ),
    ...rare((f) => f.saves >= 2, "{gk} avait tout repoussé. Il finit par céder devant {p}, {geste}."),
  ],

  but_egalisation: [
    ...any(
      "{score}, balle au centre. {p} vient d’égaliser, {geste}.",
      "Et revoilà {team} ! {p} égalise, {geste}.",
      "{geste}, {p} remet les deux équipes à égalité.",
      "{p} égalise, {geste}, et file ramasser le ballon.",
      "{rival} avait fait le plus dur… {p} remet tout à plat, {geste}.",
      "{p2} trouve {p}, {p} trouve le filet. {score}, plus rien n’est fait.",
    ),
    ...when(not(stoppage), "Tout est à refaire : {p} égalise, {geste}."),
    ...when(home, "Le stade explose : {p} égalise, {geste}."),
    ...when(away, "Douche froide pour le public. {p} égalise, {geste}."),
    ...rare((f) => steady(f) <= 10, "L’avantage {de rival} n’aura pas duré. {p} égalise, {geste}."),
    ...rare(between(41, 45), "Juste avant la pause, {p} remet tout le monde à hauteur, {geste}."),
    ...rare(all(between(65, 90), (f) => steady(f) >= 20), "On commençait à ne plus y croire… {p} égalise, {geste}."),
    ...rare(between(80, 90),
      "Au bout du suspense, {p} égalise, {geste} !",
      "Il restait quelques minutes, {p} n’en demandait pas plus. {score}.",
    ),
    ...rare(stoppage, "Dans le temps additionnel ! {p} arrache l’égalisation, {geste}."),
    ...rare(all(stoppage, (f) => steady(f) >= 5), "On rangeait déjà les écharpes… {p} égalise dans les arrêts de jeu !"),
    ...rare((f) => f.deficit === 2, "Deux buts de retard, et plus rien. {p} efface tout, {geste}."),
    ...rare((f) => f.deficit >= 2, "{team} revient de très loin. {p} égalise, {geste}."),
  ],

  // Level goes to a lead, and the other side has scored too.
  but_avantage: [
    ...any(
      "{score}… {p}, {geste}, fait pencher la balance.",
      "Quel match ! {p} donne l’avantage aux siens, {geste}.",
      "{p2} à la baguette, {p} à la conclusion : {team} est devant.",
      "{geste}, {p} met {team} aux commandes.",
      "{p} choisit son moment, {geste}. {rival} est derrière.",
    ),
    ...when((f) => f.led === 0,
      "{team} passe devant ! {p}, {geste}.",
      "{geste}, {p} renverse le match.",
      "Derrière tout à l’heure, devant maintenant. {p}, {geste}.",
    ),
    ...when((f) => f.led > 0,
      "{team} reprend l’avantage : {p}, {geste}.",
      "{p} redonne l’avantage aux siens, {geste}.",
      "Les revoilà devant ! {p}, {geste}.",
    ),
    // The last goal was the equaliser.
    ...when((f) => f.led > 0 && f.sinceTheirs <= 6 && f.sinceTheirs < f.sinceOurs,
      "{rival} recollait à peine… {p} remet un but d’écart, {geste}.",
    ),
    ...when(home, "Les tribunes tremblent : {p}, {geste}, et {team} est devant."),
    ...when(away, "Le public n’en croit pas ses yeux. {p}, {geste}, et {team} est devant."),
    ...rare(between(80, 90),
      "Le match bascule dans les dernières minutes ! {p}, {geste}.",
      "Si près de la fin… {p}, {geste}, fait chavirer le match.",
    ),
    ...rare(stoppage,
      "{p} marque dans le temps additionnel ! Quelle fin de match.",
      "{p} crucifie {rival} dans les arrêts de jeu, {geste}.",
    ),
  ],

  but_break: [
    ...any(
      "Le break est fait ! {p}, {geste}.",
      "{p} enfonce le clou, {geste}.",
      "{geste}, {p} donne de l’air aux siens.",
      "{team} prend le large : {p}, {geste}.",
      "{p2} offre à {p} le but du break. Il ne le refuse pas.",
      "Deux longueurs d’avance, maintenant. {p}, {geste}, creuse l’écart.",
      "{score}, et {rival} commence à avoir mal. {p}, {geste}.",
    ),
    ...when((f) => f.sinceOurs >= 5, "{rival} cherchait l’égalisation… {p} trouve le break, {geste}."),
    ...when((f) => f.us === 2, "Et de deux pour {team} ! {p}, {geste}."),
    ...when(kind("contre"), "{rival} se découvrait, {p} punit, {geste}."),
    ...rare(between(1, 25), "Déjà deux buts d’avance ! {p}, {geste}, et {rival} perd pied."),
    ...rare(between(46, 51), "Dès la reprise, {p} fait le break, {geste}."),
    ...rare((f) => f.min >= 85,
      "Cette fois, c’est plié. {p}, {geste}.",
      "{p} met tout le monde d’accord, {geste}. Fin du suspense.",
    ),
  ],

  but_large: [
    ...any(
      "Ça tourne à la démonstration : {p}, {geste}.",
      "{score}, et personne ne lève le pied. {p}, {geste}.",
      "L’addition s’alourdit : {p}, {geste}.",
      "{p} se régale, {geste}.",
      "Tout rentre ! {p}, {geste}.",
    ),
    ...when((f) => f.sinceTheirs > 20, "{rival} ne répond plus. {p} marque, {geste}."),
    ...when((f) => f.conceded >= 1, "{gk} va encore chercher le ballon au fond. {p}, {geste}."),
    ...when((f) => f.min >= 45, "Ça devient long pour {rival}. {p} marque, {geste}."),
    ...when(not(kind("penalty")), "Plus personne ne défend vraiment… {p} en profite, {geste}."),
    ...when((f) => f.us === 3 && f.them === 0 && f.min >= 60, "Et de trois ! {p}, {geste}, et le match est plié."),
    ...when((f) => f.goals === 1, "Tout le monde veut le sien : {p} marque à son tour, {geste}.", "{geste}, {p} s’invite à la fête."),
    ...rare(back, "Même les défenseurs s’y mettent. {p}, {geste}."),
    ...rare((f) => f.us - f.them >= 4, "C’est une déroute. {p} marque, {geste}, et {rival} baisse la tête."),
    ...rare((f) => f.min >= 70, "Vivement la fin pour {rival}. {p} marque, {geste}."),
  ],

  but_espoir: [
    ...any(
      "Et si rien n’était joué ? {p} réduit la marque, {geste}.",
      "{team} est encore en vie : {p}, {geste}.",
      "{score}, et {rival} se met à douter. {p}, {geste}.",
      "{p} marque et file remettre le ballon au centre. Il y croit.",
      "{geste}, {p} ramène les siens à un but.",
      "Ça change tout ! {p} marque, {geste}, et le banc se lève.",
      "{p} rallume la lumière, {geste}.",
      "{rival} se croyait à l’abri. {p} lui rappelle que non, {geste}.",
    ),
    ...when(not(stoppage),
      "{p} relance le match, {geste}. Plus qu’un but d’écart.",
      "{p2} sert {p}, et l’écart fond. Le match est relancé.",
    ),
    ...when(all(home, (f) => f.sinceOurs >= 10 && f.min >= 15), "Le public se réveille : {p} réduit l’écart, {geste}."),
    ...rare(between(46, 51), "Dès la reprise, {p} relance tout, {geste}."),
    ...rare(between(80, 90), "Il reste quelques minutes… et {p} redonne de l’espoir, {geste}."),
    ...rare(stoppage, "Trop tard ? {p} réduit l’écart dans le temps additionnel."),
  ],

  but_honneur: [
    ...any(
      "{p} réduit l’écart, {geste}. Le chemin reste long.",
      "Ça n’efface pas tout, mais ça fait du bien : {p}, {geste}.",
      "{p} ne fête rien, il ramasse le ballon et court vers le rond central.",
      "{team} a encore de la fierté. {p}, {geste}.",
      "{geste}, {p} marque pour les siens. C’est peu, c’est déjà ça.",
      "{p} marque, {geste}, mais {rival} garde de la marge.",
      "{p2} pour {p}, et but… Au moins, ils n’ont pas lâché.",
      "Pas de quoi trembler pour {rival}, mais {p} a marqué, {geste}.",
      "Un but {de p}, {geste}, et le banc retrouve un peu de voix.",
    ),
    ...when((f) => f.saves >= 1 && f.conceded === 0, "{gk} s’incline enfin. {p}, {geste}."),
    ...rare(between(1, 60), "Il reste du temps, et {p} veut y croire. Il marque, {geste}."),
    ...rare((f) => f.us === 1 && f.min >= 70,
      "{p} sauve l’honneur, {geste}.",
      "L’honneur est sauf : {p}, {geste}.",
    ),
  ],

  but_double: [
    ...any(
      "Et de deux pour {p}, {geste} !",
      "Encore lui ! {p}, {geste}, s’offre un doublé.",
      "On ne l’arrête plus : {p} marque son deuxième but, {geste}.",
      "{rival} connaît le refrain : {p}, {geste}. Doublé.",
      "Un but, c’était un début. {p} signe le doublé, {geste}.",
      "Qui d’autre {que p} ? C’est son deuxième, et il a encore faim.",
      "{geste}, {p} s’offre un doublé.",
      "{p2} cherche {p}, toujours {p}. Et ça fait deux.",
      "Il avait ouvert son compteur, {p} en remet un, {geste}.",
      "Grand jour pour {p}, qui marque encore, {geste}.",
    ),
    ...when((f) => f.against >= 1, "{gk} en a assez de le voir. {p} signe un doublé, {geste}."),
    ...when(not(kind("penalty")), "Laissez un mètre à {p}, il en fait un but. Deux, même."),
    ...rare((f) => f.us === 2, "{team} a marqué deux fois, {p} aussi. Faites le compte."),
    ...rare((f) => f.sinceOwn <= 8, "Deux buts en quelques minutes ! {p}, {geste}, est intenable."),
  ],

  but_triple: [
    ...any(
      "On a changé de marquage, pas de buteur : {p}, {geste}.",
      "{p} marque encore, {geste}. La défense ne sait plus qu’en faire.",
      "Toujours {p}, {geste}. Il a faim, et ça se voit.",
      "Et encore un pour {p}, {geste} !",
    ),
    ...when((f) => f.goals === f.us, "Encore {p} ! À lui seul, il fait le match."),
    ...rare((f) => f.goals === 3,
      "Le triplé ! {p}, {geste}, gardera le ballon du match.",
      "Et de trois pour {p}, {geste}. Le ballon est pour lui.",
      "Coup du chapeau ! {p} marque encore, {geste}.",
      "Un, deux, trois… le compte est bon pour {p}, {geste}.",
      "Il en manquait un au bonheur {de p}. Le voilà, et c’est un triplé.",
      "{rival} en fera des cauchemars : triplé {de p}.",
      "{p} est seul au monde, {geste}. C’est un triplé.",
    ),
    ...rare((f) => f.goals === 3 && f.against === 2, "{gk} a compris : ce match, c’est celui {de p}. Triplé."),
    ...rare((f) => f.goals === 4, "Oui, vous avez bien compté : quadruplé {de p}."),
    ...rare((f) => f.goals >= 4,
      "{p}, encore et toujours, {geste}. On ne compte plus.",
      "Il ne s’arrêtera donc jamais ? {p} marque, {geste}.",
      "{geste}, {p} en rajoute un. Rien ne l’arrête.",
    ),
  ],

  but_remplacant: [
    ...any(
      "Entré en cours de match, {p} fait mouche, {geste}.",
      "{p} attendait son heure, elle est arrivée. Au fond.",
      "Le banc a du bon : {p}, {geste}.",
      "Remplaçant au coup d’envoi, buteur maintenant : {p}, {geste}.",
      "Parti du banc, {p} finit buteur, {geste}.",
    ),
    ...when((f) => f.us - f.them >= -1, "Tout le banc est debout : {p}, le remplaçant, vient de marquer."),
    ...when(not(behind), "{p} sort du banc et marque, {geste}. Le coach peut sourire."),
    ...when((f) => f.chosen,
      "Coaching gagnant ! {p}, {geste}.",
      "On lui demandait du sang neuf, {p} apporte un but, {geste}.",
      "{geste}, {p} récompense son entraîneur.",
    ),
    ...when((f) => !f.chosen, "Entré sur un coup dur, le voilà buteur : {p}, {geste}."),
    ...when(fresh, "Des jambes fraîches, et ça se voit : {p}, {geste}."),
    ...when(all(fresh, (f) => f.min >= 65), "{p2} trouve {p}, tout frais, qui marque. La défense n’a plus les jambes."),
    ...rare((f) => f.sinceEntry <= 6,
      "Il vient à peine d’entrer ! {p}, {geste}.",
      "Le temps de faire trois pas, et {p} marque, {geste}.",
      "À peine entré, déjà buteur. {p}, {geste}.",
    ),
  ],

  // The scorer has tried before.
  but_revanche: [
    ...any(
      "Cette fois, c’est la bonne ! {p}, {geste}.",
      "{p} avait prévenu. Il marque, {geste}.",
      "Il lui fallait ce but. {p} se libère, {geste}.",
      "{p} a la tête dure. Il retente sa chance, et il marque.",
      "Tout à l’heure, non. Maintenant, oui. {p}, {geste}.",
      "{geste}, {p} obtient enfin ce qu’il cherchait.",
    ),
    ...apt((f) => f.tries >= 2, "À force d’insister, {p} trouve la faille, {geste}."),
    ...rare((f) => f.posts > 0,
      "Il avait trouvé le poteau, il trouve le filet : {p}, {geste}.",
      "Le montant lui devait bien ça. {p} marque, {geste}.",
    ),
    ...rare((f) => f.missedPenalty,
      "Le penalty manqué est oublié. {p} marque, {geste}.",
      "{p} avait un penalty à se faire pardonner. C’est fait.",
    ),
    ...rare((f) => f.stopped > 0,
      "{gk} l’avait écœuré, {p} tient sa revanche, {geste}.",
      "{p} a fini par trouver la clé face à {gk}, {geste}.",
    ),
    ...rare((f) => f.wides > 0, "La mire est réglée. Cette fois, {p} marque, {geste}."),
  ],

  // The other side had just scored.
  but_riposte: [
    ...any(
      "La réponse est immédiate ! {p}, {geste}.",
      "{rival} n’a pas eu le temps de savourer. {p} marque, {geste}.",
      "On parlait encore du but d’avant… {p} marque déjà, {geste}.",
      "Œil pour œil ! {p}, {geste}.",
      "{geste}, {p} répond du tac au tac.",
      "Quelle réaction {de team} ! {p} marque dans la foulée, {geste}.",
      "Piqués au vif, ils repartent à l’attaque… et {p} marque, {geste}.",
      "Les supporters {de rival} chantaient encore quand {p} a marqué.",
      "{p2} et {p} n’ont pas traîné : la riposte est déjà là.",
      "Ça part dans tous les sens ! {p} répond, {geste}.",
    ),
    ...apt((f) => f.sinceTheirs <= 2,
      "But, engagement, but. {p} répond aussitôt, {geste}.",
      "{gk} fêtait encore le but des siens. {p} le refroidit, {geste}.",
    ),
  ],

  // The same side had just scored.
  but_coup_sur_coup: [
    ...any(
      "Et ça continue ! {p}, {geste}.",
      "Pas le temps de souffler pour {rival} : {p} marque, {geste}.",
      "La tempête ne se calme pas : {p}, {geste}.",
      "Un but en appelle un autre. {p}, {geste}.",
      "{rival} avait encore la tête au but d’avant… {p} en profite, {geste}.",
      "Ça tombe comme à Gravelotte : {p}, {geste}.",
      "{p2} repart aussitôt à l’assaut, {p} conclut. Quelle folie.",
    ),
    ...when((f) => f.conceded >= 1, "{gk} venait à peine de relever la tête… {p} marque, {geste}."),
    ...when(ahead,
      "Coup sur coup ! {p}, {geste}, et {rival} est dans les cordes.",
      "{team} appuie là où ça fait mal. {p}, {geste}.",
    ),
    ...when((f) => f.us - f.them >= 2,
      "Deux buts en un éclair ! {p}, {geste}, met {rival} au tapis.",
      "{geste}, {p} remue le couteau dans la plaie.",
    ),
  ],

  // --- Chances ---

  arret: [
    ...any(
      "{p} frappe… {gk} se détend et sort le ballon du bout des gants.",
      "Quelle parade {de gk} ! La frappe {de p} filait sous la barre.",
      "{p} arme à l’entrée de la surface, {gk} est bien placé.",
      "Face à face entre {p} et {gk}… le gardien en sort vainqueur.",
      "Frappe à ras de terre {de p}, {gk} se couche et garde le ballon.",
      "{gk} sort dans les pieds {de p}. Courageux, et décisif.",
      "Tête {de p}, claquée par {gk} au-dessus de la barre.",
      "Réflexe {de gk} ! À bout portant, {p} n’en revient pas.",
      "C’est cadré, c’est puissant, mais c’est sur {gk}. {p} peut s’en vouloir.",
      "Du pied ! {gk} repousse la tentative {de p}.",
      "{p} vise le petit filet, {gk} avait lu la trajectoire.",
      "Coup franc {de p}, bien frappé, encore mieux capté par {gk}.",
      "Frappe trop molle {de p}, {gk} s’en empare sans trembler.",
      "{gk} relâche… et se jette sur le ballon juste avant {p}. Chaud !",
      "Sur sa ligne, {gk} oppose une main ferme à {p}.",
      "Il fallait un grand {gk} sur ce coup-là. {p} avait tout bien fait.",
      "Volée {de p}, {gk} boxe le ballon loin de son but.",
      "De loin, {p} tente sa chance. Ça rebondit devant {gk}, qui s’en sort bien.",
      "Un contre un. {p} pique son ballon, {gk} reste debout et l’arrête.",
      "Dans la surface, {p} contrôle, pivote, frappe. {gk} ferme l’angle.",
      "Tir croisé {de p}, {gk} détourne en corner.",
      "Ballon flottant {de p}. {gk} préfère repousser des deux poings.",
      "La reprise {de p} est instantanée, l’arrêt {de gk} aussi.",
      "{p} cherche la lucarne, {gk} va la chercher avec lui.",
      "Tranquille, {gk}. La frappe {de p} manquait de conviction.",
      "Une main, une seule, et {gk} dégoûte {p}.",
      "Bien trouvé dans l’axe, {p} frappe fort. {gk} répond présent.",
      "Le tir {de p} est masqué, {gk} le voit au dernier moment. Quel arrêt.",
    ),
    ...when(home, "{p} enroule, le stade se lève… {gk} s’envole et sauve les siens."),
    ...when((f) => f.conceded === 0, "{gk} a tout l’air d’un mur. {p} vient de s’y cogner."),
    ...rare(quiet, "Première alerte ! {p} oblige {gk} à se détendre."),
    ...rare(all(quiet, (f) => f.min >= 12), "Le match se réveille : frappe {de p}, premier arrêt {de gk}."),
    ...rare((f) => f.stopped === 1 && f.against === 0, "Nouveau duel entre {p} et {gk}, même vainqueur."),
    ...rare((f) => f.tries >= 1, "{p} insiste, {gk} résiste."),
    ...rare((f) => f.saves === 1 && f.stopped === 0, "Encore {gk} ! Cette fois, c’est {p} qui bute sur lui."),
    ...rare((f) => f.saves >= 2, "{gk}, toujours {gk}. {p} lève les yeux au ciel."),
    ...rare((f) => f.saves >= 2 && f.conceded <= 1, "{gk} est en train de sortir un grand match. {p} s’y casse les dents."),
    ...rare(between(43, 45), "Juste avant la pause, {p} force {gk} à la parade."),
    ...rare(all(by(-1), (f) => f.min >= 60), "{p} tient la balle d’égalisation… {gk} la lui reprend !"),
    ...rare(all(by(1), (f) => f.min >= 60), "{p} peut tuer le match. {gk} garde les siens en vie."),
    ...rare(all(level, (f) => f.min >= 82), "La balle de match au bout du pied {de p}… et {gk} dit non !"),
    ...rare(all(stoppage, within), "Dans le temps additionnel, {p} y croit encore… {gk} aussi."),
  ],

  poteau: [
    ...any(
      "La barre ! {p} avait battu {gk}, pas la transversale.",
      "Poteau ! La frappe {de p} revient en jeu, {gk} n’avait pas bougé.",
      "{p} enroule… le ballon embrasse le montant et ressort.",
      "À quelques centimètres près… {p} trouve le poteau.",
      "Ça sonne sur la barre {de gk}. {p} n’y croit pas.",
      "{gk} était battu, le poteau non. {p} se prend la tête.",
      "Frappe {de p}, poteau, et personne pour suivre.",
      "Le ballon tape le montant, longe la ligne… et ne rentre pas. Pauvre {p}.",
      "Tête {de p}… sur la transversale !",
      "Tout le monde a vu le but {de p}. Sauf le poteau.",
      "{p} tire fort, tire juste, ou presque : c’est sur la barre.",
      "Quel bruit, ce poteau ! {p} y avait mis tout ce qu’il avait.",
      "{p} lobe {gk}… et la barre s’en mêle.",
      "Ras de terre, croisé, parfait… non, poteau. {p} reste figé.",
    ),
    ...rare((f) => f.posts === 1, "Deuxième montant pour {p} ! Il y a des jours comme ça."),
    ...rare(by(-1), "Le poteau prive {p} de l’égalisation !"),
    ...rare(all(level, (f) => f.min >= 75), "À un poteau près, {p} faisait basculer le match."),
  ],

  a_cote: [
    ...any(
      "{p} ouvre trop son pied, ça file à côté.",
      "Au-dessus ! {p} avait pourtant le temps d’ajuster.",
      "Frappe croisée {de p}… un rien à côté du second poteau.",
      "{p} s’arrache pour reprendre, mais le ballon s’envole dans les tribunes.",
      "La tête {de p} passe de peu à côté. {gk} n’aurait rien pu faire.",
      "Quel raté {de p} ! Seul au second poteau, il met au-dessus.",
      "{p} tente de loin. Les ramasseurs de balles sont prévenus.",
      "Ça chauffe devant le but {de gk}. {p} frappe… à côté, de justesse.",
      "Trop croisé. {p} le sait, il a déjà les mains sur les hanches.",
      "Bon appel {de p}, bon contrôle, mauvaise frappe.",
      "{gk} suit des yeux la frappe {de p}. C’était tout près.",
      "{p} vise la lucarne, le ballon finit en virage.",
      "Coup franc {de p}… au ras de la barre, mais du mauvais côté.",
      "Reprise de volée {de p}. Spectaculaire, pas cadrée.",
      "Il manquait trente centimètres à {p}.",
      "Personne à la retombée du centre… si, {p} ! Mais c’est à côté.",
      "Dans un angle fermé, {p} tente quand même. Ça fuit le cadre.",
      "{p} se retourne bien, frappe mal. Six mètres pour {gk}.",
      "Ballon enroulé {de p}… ça tourne, ça tourne, pas assez.",
      "{p} dévisse complètement. Il en sourit, son entraîneur un peu moins.",
      "Trop d’envie, pas assez de précision. {p} manque le cadre.",
    ),
    ...when(home, "Le petit filet… extérieur. {p} a fait se lever les tribunes pour rien."),
    ...rare(quiet, "Premier frisson du match, une frappe {de p} qui frôle le montant."),
    ...rare(back, "{p} s’offre une montée. La frappe, elle, reste une frappe de défenseur."),
    ...rare((f) => f.wides === 1, "Encore {p}, encore à côté. Il règle la mire."),
    ...apt(by(-1), "L’égalisation était là… {p} la laisse filer à côté."),
    ...apt(by(1), "{p} avait la balle du break. À côté."),
    ...rare(all((f) => f.us - f.them >= 3, (f) => f.goals === 0), "{p} veut participer à la fête… au-dessus."),
    ...rare(all(level, (f) => f.min >= 80), "{p} pouvait faire basculer le match… ça rase le poteau, du mauvais côté."),
    ...rare(all(stoppage, within), "Dans les arrêts de jeu, {p} tire au-dessus. C’était peut-être la dernière."),
  ],

  // A shot blocked by the defence.
  contre: [
    ...any(
      "{p} arme, un défenseur se jette. Contré.",
      "La frappe {de p} tape dans un mollet et file en corner.",
      "Il y a du monde devant {gk}… {p} bute sur un mur de jambes.",
      "{p} frappe un peu tard, le tacle était déjà là.",
      "Sauvetage sur la ligne ! {p} levait déjà les bras.",
      "Quel retour défensif ! {p} se voyait déjà marquer.",
      "Tir {de p}, dos d’un défenseur, corner.",
      "{rival} défend en nombre dans sa surface, {p} ne trouve pas le trou.",
      "{p} cherche l’angle, le cherche encore… et se fait contrer.",
      "Ça tire dans tous les sens, {p} le dernier, et la défense repousse.",
      "Corps opposé au dernier moment. La frappe {de p} n’ira pas plus loin.",
      "{p} avait fait le plus dur… un pied surgit et détourne.",
      "La défense {de rival} se jette devant {p}. C’est dégagé.",
      "Frappe déviée {de p}, {gk} était déjà couché… ça sort en corner.",
      "Une jambe qui traîne, et la demi-volée {de p} finit en touche.",
      "{p} crochète une fois de trop. La défense avait eu le temps de revenir.",
      "Ils sont tous revenus derrière le ballon, {p} tire dans le tas.",
      "Tacle glissé, propre, parfait. {p} n’a même pas pu cadrer.",
      "La reprise {de p} était cadrée, jusqu’à ce tibia.",
      "{p} s’ouvre le chemin du but, un défenseur le referme.",
    ),
    ...rare((f) => f.tries >= 1, "{p} remet ça, et trouve quelqu’un sur sa route."),
    ...apt(by(-1), "{p} croyait tenir l’égalisation, un tacle désespéré la lui enlève."),
    ...rare(all(by(-1), (f) => f.min >= 75), "{rival} défend comme si sa vie en dépendait. {p} est contré."),
  ],

  trou_occasion: [
    ...any(
      "{p}, tout seul entre {d1} et {d2}… ils ont eu chaud.",
      "{d1} et {d2} s’expliquent après coup. {p} était passé entre les deux.",
      "Entre {d1} et {d2}, un courant d’air. {p} n’en profite pas.",
    ),
    ...brief("{p} se faufile entre {d1} et {d2}. Chaud !", "{d1} et {d2} laissent filer {p}. Ouf !", "Ni {d1} ni {d2} sur {p}. Ouf."),
    ...when(outcome("arret"),
      "Aucun lien entre {d1} et {d2}, {p} s’engouffre… {gk} sauve la baraque.",
      "{d1} et {d2} se marchent dessus. {p} en profite, mais {gk} veille.",
      "Qui devait sortir, {d1} ou {d2} ? {gk} répond pour eux, devant {p}.",
      "Un trou entre {d1} et {d2}, {p} plonge dedans… arrêt {de gk} !",
      "{d1} appelle, {d2} n’entend pas. {gk} doit s’employer devant {p}.",
      "Seul entre {d1} et {d2}, {p} a tout son temps… {gk} rattrape le coup.",
      "{d1} pointe {d2} du doigt, {d2} pointe {d1}. {gk}, lui, a sorti la frappe {de p}.",
      "Pas un regard entre {d1} et {d2}. {p} fonce au milieu, {gk} l’arrête.",
    ),
    ...when(all(outcome("arret"), (f) => f.against === 0),
      "{p} a trouvé la faille entre {d1} et {d2}, pas encore celle {de gk}.",
    ),
    ...when(outcome("a_cote"),
      "{p} file entre {d1} et {d2} comme dans du beurre… mais il croise trop.",
      "Personne ne se parle entre {d1} et {d2}. {p}, seul, manque le cadre.",
      "{d1} laisse filer, {d2} aussi. {p} avait le but ouvert… à côté.",
      "« À toi », dit {d1}. « À toi », dit {d2}. {p} frappe… à côté.",
      "Aucun lien entre {d1} et {d2}. {p} s’y glisse, et frappe au-dessus.",
    ),
    ...when(outcome("poteau"),
      "{d1} et {d2} ne se sont pas compris, {p} frappe… le poteau les sauve.",
      "Le trou est béant entre {d1} et {d2}. {p} arme… le montant !",
      "Ni {d1} ni {d2} sur {p}… poteau ! Ils s’en sortent bien.",
      "Aucun lien entre {d1} et {d2}, {p} surgit… et trouve la barre.",
    ),
    ...rare(all((f) => f.again, outcome("arret")), "Encore un ballon entre {d1} et {d2}. {gk} ne sauvera pas tout."),
    ...rare(all((f) => f.again, outcome("a_cote")), "Encore un trou entre {d1} et {d2}. {p} les épargne, pour l’instant."),
  ],

  penalty_manque: [
    ...any(
      "Penalty manqué ! {p} se cache le visage dans son maillot.",
      "Le penalty ne rentre pas. {p} a laissé passer sa chance.",
      "{p} avait un penalty au bout du pied, il n’en a rien fait.",
    ),
    ...when(outcome("arret"),
      "Penalty arrêté ! {gk} part du bon côté et repousse la frappe {de p}.",
      "{p} s’élance… {gk} a tout lu. Le penalty est stoppé !",
      "{gk} se détend, la main est ferme. Le penalty {de p} ne passe pas.",
      "Penalty trop mou {de p}, {gk} s’en saisit. Quelle occasion gâchée.",
      "Il a attendu, attendu… et {gk} sort le penalty {de p} !",
      "Duel à onze mètres, et c’est {gk} qui le gagne. Penalty raté par {p}.",
    ),
    ...when(outcome("poteau"),
      "Penalty {de p}… sur le poteau ! {gk} était parti de l’autre côté.",
      "La barre repousse le penalty {de p}. Il reste là, les mains sur la tête.",
      "Le penalty {de p} claque sur le montant et revient en jeu.",
      "{gk} à contre-pied, le penalty {de p}… sur le poteau.",
    ),
    ...when(outcome("a_cote"),
      "Penalty… au-dessus ! {p} a voulu frapper trop fort.",
      "{p} glisse au moment de frapper, et le penalty part à côté.",
      "{gk} n’a même pas eu à plonger. Penalty à côté, {p} est effondré.",
      "Trop de pression. {p} envoie son penalty dans les tribunes.",
      "Le petit filet était visé, il est frôlé. {p} manque son penalty.",
    ),
    ...rare(by(-1), "C’était le penalty de l’égalisation… et {p} le manque !"),
    ...rare(all(level, (f) => f.min >= 80), "Le penalty qui pouvait tout faire basculer… et {p} le manque !"),
  ],

  // --- Cards ---

  jaune: [
    ...any(
      "Carton jaune pour {p}. Il ne proteste même pas.",
      "L’arbitre avait prévenu. Cette fois, c’est jaune pour {p}.",
      "Discussion un peu vive avec l’arbitre, et voilà {p} averti.",
      "{p} écarte les bras, personne ne le croit. Jaune.",
      "Le banc se lève, l’arbitre reste calme : jaune pour {p}.",
      "Ça monte d’un ton, et c’est {p} qui prend le jaune.",
    ),
    ...when(between(1, 80), "Avertissement pour {p}, qui va devoir se tenir à carreau."),
    ...when(not(keeping),
      "{p} arrive en retard, l’arbitre met la main à la poche. Jaune.",
      "Tirage de maillot {de p}, au tarif habituel : carton jaune.",
      "Semelle un peu haute {de p}, il s’en tire avec un jaune.",
      "Faute utile {de p}, qui coupe l’attaque et prend son carton.",
      "Le ballon était déjà loin quand {p} est arrivé. Jaune.",
      "Accrochage le long de la touche, {p} voit jaune.",
      "Il laisse traîner la jambe, et l’arbitre n’a rien raté. Jaune pour {p}.",
      "Tacle par-derrière, trop engagé. {p} s’en sort bien avec un jaune.",
      "Un coup d’épaule de trop, et le nom {de p} est dans le carnet.",
      "{p} est pris de vitesse, il s’accroche… carton jaune.",
      "Pied levé trop haut {de p}. Averti, et c’est bien payé.",
      "Croche-patte, coup de sifflet, carton. {p} n’a rien à dire.",
      "{p} joue l’homme, pas le ballon. Averti, logiquement.",
      "Le tacle {de p} part d’un bon sentiment. Il finit en carton jaune.",
    ),
    ...rare(keeping,
      "Le gardien s’en mêle : {p} sort trop loin, et prend un jaune.",
      "{p} garde le ballon un peu trop longtemps dans ses gants. Jaune.",
    ),
    ...when(back, "Jaune pour {p}. Un défenseur averti en vaut deux, paraît-il."),
    ...apt(all(either(back, midfield), between(1, 25)), "Averti si tôt, {p} va devoir défendre sur un fil."),
    ...apt(front, "Quand un attaquant défend… {p} arrive en retard, carton jaune."),
    ...rare(all(ahead, (f) => f.min >= 78), "{p} prend tout son temps, l’arbitre prend son carton."),
    ...rare(all(behind, (f) => f.min >= 65), "La frustration parle : {p} y va trop fort, jaune."),
    ...rare((f) => f.cards >= 1 && f.sinceCard <= 6, "Encore un carton, pour {p} cette fois. Le match se tend."),
    ...rare((f) => f.cards >= 4, "Le carnet de l’arbitre se remplit. {p} rejoint la liste."),
  ],

  rouge: [
    ...any(
      "L’arbitre ne réfléchit pas longtemps : rouge pour {p}.",
      "{p} a vu rouge, l’arbitre aussi. Exclusion.",
      "Geste d’humeur {de p}, et c’est le carton rouge. Quelle erreur.",
      "{p} ne discute même pas. Rouge direct, il file aux vestiaires.",
      "Carton rouge ! {p} n’en revient pas, son entraîneur non plus.",
    ),
    ...when(not(keeping),
      "Rouge direct ! {p} a levé le pied bien trop haut.",
      "Semelle sur la cheville. {p} est exclu, il sort la tête basse.",
      "Le tacle est terrible, la sanction aussi : {p} est expulsé.",
    ),
    ...rare(back, "Dernier défenseur, la faute… {p} est expulsé."),
    ...rare(keeping, "Sortie manquée, attaquant fauché. Rouge pour {p}, le gardien."),
    ...rare(ten, "À dix ! {team} perd {p} sur un rouge direct."),
    ...rare((f) => f.missing === 2, "Ils ne sont plus que neuf : carton rouge pour {p}."),
  ],

  second_jaune: [
    ...any(
      "{p} avait déjà un jaune, il l’a oublié. L’arbitre, non. Expulsé.",
      "Une faute de trop {de p}. Jaune, puis rouge, il sort.",
      "Il jouait avec le feu depuis son premier jaune. {p} est exclu.",
      "Second avertissement, {p} connaît la suite. Direction les vestiaires.",
      "Un jaune, puis un autre : {p} en a terminé.",
      "Sur un fil depuis son avertissement, {p} vient de tomber. Rouge.",
      "L’arbitre sort le jaune, puis cherche l’autre poche… {p} est expulsé.",
      "{p} lève les bras, rien n’y fait : deuxième jaune, carton rouge.",
      "Cette faute-là, {p} ne pouvait pas se la permettre. Deuxième jaune, dehors.",
    ),
    ...rare(ten, "Deuxième jaune pour {p}, et donc rouge. Il laisse les siens à dix."),
    ...rare((f) => f.missing === 2, "Deuxième jaune {de p}. Les voilà réduits à neuf."),
  ],

  // --- Injuries and changes: in a change, {p} comes on for {p2} ---

  blessure: [
    ...any(
      "{p} se tient la cuisse. Il fait signe au banc, c’est fini pour lui.",
      "{p} reste au sol. Les soigneurs entrent, et le verdict tombe vite.",
      "Mauvais appui {de p}, la cheville a tourné. Il ne pourra pas continuer.",
      "Ça sent la blessure musculaire pour {p}, qui s’arrête net.",
      "On voit {p} grimacer, puis s’asseoir. Il ne reviendra pas.",
      "Choc dans les airs, {p} se relève mal. Il doit sortir.",
      "Le visage {de p} en dit long. C’est terminé pour lui.",
      "{p} tente de repartir… non, la jambe ne suit pas.",
      "Le stade applaudit {p}, qui sort en boitant.",
    ),
    ...when((f) => f.replaced,
      "Coup dur pour {team} : {p} demande le changement.",
      "Le soigneur se tourne vers le banc et mouline des bras. {p} ne peut pas continuer.",
    ),
    ...rare((f) => !f.replaced,
      "{p} sort blessé, et personne ne peut le remplacer.",
      "{p} boite jusqu’à la touche. Plus personne à faire entrer, ils feront sans lui.",
    ),
    ...rare(all((f) => !f.replaced, ten), "Personne pour remplacer {p}, qui sort blessé. {team} continue à dix."),
    ...rare((f) => f.sinceEntry < 90, "Entré en cours de match, {p} doit déjà ressortir. Cruel."),
    ...rare((f) => f.goals > 0, "Il avait marqué, il ne verra pas la fin. {p} est touché."),
    ...rare(between(1, 12), "Le match commence à peine, et c’est déjà fini pour {p}."),
  ],

  remplacement: [
    ...any(
      "{p} entre, {p2} souffle.",
      "Du sang neuf : {p} à la place {de p2}.",
      "{p2} a tout donné, {p} prend le relais.",
      "Le numéro {de p2} s’affiche. {p} piétinait déjà au bord du terrain.",
      "{p2} cède sa place à {p}. Une tape dans la main, une consigne à l’oreille.",
      "Des jambes fraîches, celles {de p}. {p2} rejoint le banc.",
      "{p} enlève sa chasuble, {p2} lui laisse la place.",
      "Changement pour {team} : {p2} sort, {p} entre.",
      "{p2} marque le pas, {p} arrive avec des jambes neuves.",
      "Le coach regarde son banc, et c’est {p} qu’il choisit. {p2} sort.",
      "Poignée de main sur la ligne, {p2} passe le témoin à {p}.",
      "{p2} jette un œil au panneau : oui, c’est bien lui. {p} le remplace.",
      "Fin de match pour {p2}. À {p} de jouer.",
      "L’entraîneur n’attend plus : {p} remplace {p2}.",
      "Dernière consigne à l’oreille {de p}, et le voilà sur la pelouse. {p2} sort.",
      "On a vu {p} s’échauffer, le voilà. {p2} sort en trottinant.",
    ),
    ...apt(all((f) => f.shift > 0, front), "Un choix offensif : {p} entre, {p2} sort."),
    ...apt(all((f) => f.shift < 0, at("DC", "DD", "DG", "MDC"), not(behind)), "Un choix prudent : {p} entre, {p2} sort."),
    ...when(not(behind), "On fait tourner : {p} pour {p2}."),
    ...when(between(57, 63), "Il reste une demi-heure, et c’est {p} qui entre. {p2} sort."),
    ...rare((f) => f.outGoals === 1, "{p2} sort avec un but dans la poche. {p} le remplace."),
    ...rare((f) => f.outGoals === 2, "{p2} sort avec un doublé dans la poche. {p} le remplace."),
    ...rare(all((f) => f.outGoals > 0, home), "Le stade se lève pour son buteur. {p2} sort, {p} entre."),
    ...rare((f) => f.outBooked, "{p2} avait un jaune, le coach ne prend pas de risque. {p} entre."),
    ...apt((f) => f.streak === 1,
      "Et ce n’est pas tout : {p} entre aussi, pour {p2}.",
      "Dans la foulée, {p} prend la place {de p2}.",
      "Le panneau ne s’est même pas éteint : {p} entre pour {p2}.",
      "Deuxième changement d’affilée. {p2} sort, {p} le remplace.",
    ),
    ...apt((f) => f.streak === 2,
      "Et de trois changements d’un coup : {p2} sort, {p} entre.",
      "Tout le banc va y passer ! {p} remplace {p2}, troisième changement à la suite.",
      "Un troisième pour la route : {p} entre à la place {de p2}.",
    ),
    ...rare(all(behind, front, (f) => f.min >= 55), "Il faut marquer, alors {p} entre. {p2} sort."),
  ],

  remplacement_blessure: [
    ...any(
      "{p} s’échauffe à la hâte et remplace {p2}.",
      "{p} n’a pas eu le temps de s’échauffer. {p2} sort, il entre.",
      "C’est donc {p} qui entre. Courage à {p2}.",
      "{p} se jette dans le grand bain, {p2} part aux soins.",
      "Pas le temps de gamberger pour {p} : {p2} sort, c’est à lui.",
      "{p} hérite de la place {de p2}. À lui de jouer.",
      "Tout le monde a un mot pour {p2}. {p} entre à sa place.",
      "On réorganise en vitesse : {p} prend la place {de p2}.",
    ),
    ...rare((f) => f.gloves, "Pas de gardien sur le banc. {p} enfile les gants à la place {de p2}."),
  ],

  // The backup keeper comes on for an outfield player.
  remplacement_gardien: any(
    "Il faut un gardien. {p} enfile les gants, {p2} est sacrifié.",
    "{p} entre dans les buts, et c’est {p2} qui paie la note.",
    "Choix cruel, mais logique : {p2} sort, {p} file dans les buts.",
    "{p2} n’a rien fait de mal, mais il faut un gardien. {p} entre.",
    "Le banc a tranché : {p} dans les buts, {p2} sur la touche.",
    "{p} ne pensait pas jouer. Le voilà dans les buts, à la place {de p2}.",
    "Premiers ballons à froid pour {p}, le gardien remplaçant. {p2} sort.",
    "{p2} rend son maillot, {p} met ses gants. Le but est gardé.",
  ),

  // --- Plans ---

  plan_attaque: [
    ...any(
      "Depuis le banc, le message est clair : tout le monde devant.",
      "{team} jette ses forces devant. Attention au contre.",
      "Les défenseurs montent, les milieux aussi. Ça va pousser.",
      "Le coach lève les bras, il veut voir son équipe plus haut.",
      "{team} met la pression, quitte à se découvrir.",
      "Ça laissera des espaces derrière, mais tant pis : on attaque.",
      "Ballons dans la boîte, et du monde à la réception. {team} pousse.",
      "Plus de monde devant, moins de calculs : {team} attaque.",
    ),
    ...apt(behind, "Il faut aller chercher ce retard. {team} pousse.", "Un but ne viendra pas tout seul : {team} avance d’un cran."),
    ...apt(all(behind, (f) => f.min >= 60),
      "{team} n’a plus rien à perdre, et se rue à l’attaque.",
      "Derrière au score, ils n’ont plus le choix : il faut attaquer.",
    ),
    ...rare(all(behind, (f) => f.min >= 65), "Le chrono tourne. {team} lance toutes ses forces dans la bataille."),
    ...rare(by(-2), "Deux buts à remonter… {team} y va franco."),
    ...apt((f) => f.resumed,
      "On a dû se parler dans le vestiaire : {team} repart pied au plancher.",
      "Au retour des vestiaires, le ton change. {team} attaque.",
    ),
    ...rare(ahead, "{team} mène, et en veut encore. Ça pousse devant."),
    ...rare(by(1), "Pas question de gérer : {team} cherche le but du break."),
    ...rare(all(level, (f) => f.min >= 60), "Le nul ne suffit pas {à team}. Tout le monde monte."),
    ...rare(ten, "À dix, et pourtant {team} attaque. Il faut oser."),
  ],

  plan_ferme: [
    ...any(
      "{team} recule d’un cran et ferme la boutique.",
      "Lignes serrées, peu d’espaces : {team} verrouille.",
      "Le message du banc : on défend ensemble, on ne se découvre plus.",
      "Bloc bas, tout le monde derrière le ballon. Il va falloir être malin pour passer.",
      "Plus personne ne monte, même sur corner. {team} protège son but.",
      "Les attaquants défendent, c’est tout dire. {team} fait bloc.",
      "Le coach baisse les deux mains : on se calme, on se replace.",
    ),
    ...apt(ahead,
      "Devant au score, {team} baisse le rideau.",
      "On casse le rythme, on garde le ballon. {team} endort le match.",
      "{team} tient son avantage, et n’a pas l’intention de le lâcher.",
    ),
    ...rare(all(ahead, (f) => f.min >= 75), "Il n’y a plus qu’à tenir. {team} se regroupe devant sa surface."),
    ...rare(behind, "Avant de penser à revenir, {team} colmate les brèches."),
    ...rare(all(level, (f) => f.min >= 75), "Le nul a l’air de convenir {à team}. On ne prend plus de risques."),
    ...apt((f) => f.resumed,
      "Au retour des vestiaires, {team} s’installe plus bas.",
      "Quinze minutes de discussion, et une consigne : {team} défend plus bas.",
    ),
    ...rare(ten, "À dix, on serre les rangs et on serre les dents."),
  ],

  plan_normal: [
    ...any(
      "{team} retrouve un visage plus classique.",
      "On remet de l’ordre : {team} retrouve son équilibre.",
      "Le coach remet tout le monde à sa place. On joue, tout simplement.",
      "Ni tout devant, ni tout derrière. {team} cherche le bon dosage.",
      "Chacun reprend son poste. {team} remet le curseur au milieu.",
      "Les consignes changent encore : retour à l’équilibre.",
    ),
    ...rare((f) => f.from === "attaque",
      "Fini de courir partout, {team} remet de l’ordre dans ses lignes.",
      "{team} redescend d’un cran, sans pour autant s’enterrer.",
    ),
    ...rare((f) => f.from === "ferme",
      "{team} ressort de sa coquille.",
      "Le bloc {de team} remonte de dix mètres. On rejoue.",
    ),
  ],

  plan_contre: any(
    "{team} laisse venir, et guette le ballon à piquer.",
    "Changement d’idée : on attend, et on partira vite. {team} joue le contre.",
    "Laisser le ballon {à rival} et piquer en contre, voilà le plan.",
    "Les flèches sont prêtes devant, {team} va jouer le contre.",
    "Bloc regroupé, deux hommes prêts à partir. {team} tend le piège.",
    "{team} rend le ballon, mais pas les armes. Place au contre.",
    "Le coach mime un long ballon : on défend, on récupère, on file.",
    "Moins de ballon, plus d’espaces : {team} joue l’embuscade.",
  ),

  plan_pressing: any(
    "{team} va chercher {rival} jusque dans sa surface.",
    "Pressing tout terrain : plus une relance tranquille pour {rival}.",
    "Le bloc {de team} monte d’un coup. Ça va courir.",
    "On étouffe la relance : {team} presse haut, très haut.",
    "Le coach tape dans ses mains : plus haut, plus vite, tout de suite.",
    "{team} ne laisse plus respirer le porteur du ballon.",
    "Voler le ballon haut, frapper vite. {team} met le feu au match.",
    "Tant pis pour les jambes, {team} presse à tout-va.",
  ),

  // --- Whistles: told from the player's side, or from the winner's when no one plays ---

  mi_temps: [
    ...any(
      "C’est la pause. Le temps de souffler, de boire, et de se parler.",
      "L’arbitre renvoie tout le monde au vestiaire. {score} à la mi-temps.",
      "Mi-temps. Les entraîneurs ont un quart d’heure pour trouver les mots.",
      "Tout le monde au vestiaire. {score}, et encore quarante-cinq minutes à jouer.",
      "On souffle un peu. {score} après une période.",
    ),
    ...apt((f) => f.us + f.them === 0,
      "Zéro à zéro à la pause. Il manque le dernier geste.",
      "Pas de but, mais ça peut basculer à tout moment. Mi-temps.",
      "Les deux gardiens rentrent au vestiaire sans avoir cédé.",
    ),
    ...rare((f) => f.us + f.them === 0 && f.chances <= 2, "Une première période à oublier. On en reparle après les citrons."),
    ...apt((f) => f.us === 1 && f.them === 1, "Un but partout, et tout le monde au vestiaire."),
    ...apt((f) => f.us === f.them && f.us > 0,
      "{score} à la pause. Personne n’a su garder l’avantage.",
      "Dos à dos à la pause, {score}. Tout reste à faire.",
    ),
    ...apt(by(1),
      "{team} rentre au vestiaire avec un but d’avance. C’est peu, et c’est beaucoup.",
      "Mi-temps. {team} devant, {rival} pas loin.",
      "{team} mène à la pause. Reste à tenir, ou à en remettre un.",
      "Un but d’avance au moment de souffler. {team} s’en contentera, pour l’instant.",
    ),
    ...rare(by(2), "Deux buts d’avance à la pause, {team} a fait le plus dur."),
    ...rare((f) => f.us - f.them >= 2 && f.sinceTheirs > 10, "On siffle la pause, et pour {rival} c’est presque un soulagement."),
    ...apt(by(-1),
      "{team} rentre avec un but de retard. Rien n’est perdu.",
      "Un but à remonter, quarante-cinq minutes pour le faire. {team} connaît la mission.",
    ),
    ...apt(all(by(-1), (f) => f.sinceOurs > 10), "La pause fera du bien {à team}, qui court après le score."),
    ...apt(all(by(-1), (f) => f.us === 0), "{rival} mène à la pause, {team} cherche encore la clé."),
    ...rare((f) => f.us - f.them <= -2,
      "Dure première période pour {team}. Il va falloir tout revoir.",
      "{score} à la mi-temps. Dans le vestiaire {de team}, ça va gronder.",
    ),
    ...rare((f) => f.us + f.them >= 4, "{score} à la mi-temps, on n’a pas eu le temps de s’asseoir."),
    ...rare((f) => f.afterGoal && Math.min(f.sinceOurs, f.sinceTheirs) <= 1,
      "Et c’est sur ce but que l’arbitre siffle la pause. {score}.",
    ),
    ...rare(tenFor(10), "À dix, {team} attendait la pause. La voilà."),
  ],

  // {team} is the winner.
  fin_victoire: [
    ...any(
      "C’est fini ! {team} s’impose {score}.",
      "Trois coups de sifflet, et {team} peut lever les bras.",
      "C’est terminé. Au bout de l’effort, la victoire est pour {team}.",
      "{team} l’emporte {score}. Les remplaçants sont déjà sur la pelouse.",
      "Coup de sifflet final, {score}. {team} peut savourer.",
      "{score}, score final. {team} a fait le travail.",
      "L’arbitre siffle, et le banc {de team} entre sur la pelouse. Victoire {score} !",
    ),
    ...when(home, "Le public peut chanter : {team} gagne à la maison, {score}."),
    ...when(away, "{team} repart avec la victoire. Le déplacement valait le coup."),
    ...apt(by(1),
      "Le plus petit des écarts, le plus grand des soulagements. {team} gagne {score}.",
      "Ça s’est joué à un but, et c’est {team} qui l’a marqué.",
    ),
    ...apt(all(by(1), (f) => steady(f) >= 10), "Un but d’écart, et il aura fallu le défendre. {team} gagne {score}."),
    ...apt((f) => f.us === 1, "Un seul but, et il vaut tout l’or du monde. {team} gagne 1-0."),
    ...apt(by(2), "Deux buts d’écart, et rien à redire. {team} l’emporte {score}."),
    ...apt(all(by(2), (f) => f.trailed === 0 && f.sinceOurs >= 20), "{team} gagne {score}, sans trop trembler."),
    ...apt((f) => f.them === 0, "Une victoire, et pas un but encaissé. Du travail propre {de team}."),
    ...apt((f) => f.us - f.them >= 3,
      "{score}, sans appel. {team} a tout fait mieux.",
      "Une correction. {team} s’impose {score}, {rival} a hâte de rentrer.",
    ),
    ...rare((f) => f.trailed > 0,
      "{team} était derrière, {team} gagne. Quel retournement.",
      "Que c’est bon, une remontée. {team} l’emporte {score}.",
    ),
    ...rare((f) => f.us - f.them === 1 && f.turned >= 80, "Il aura fallu attendre la fin, mais {team} tient sa victoire."),
    ...rare((f) => f.us + f.them >= 6, "{score} ! On en a eu pour notre argent. Victoire pour {team}."),
    ...rare(all(tenFor(20), (f) => f.us - f.them <= 2), "À dix, {team} a tenu bon. Cette victoire a du caractère."),
  ],

  fin_nul: [
    ...any(
      "C’est fini, {score}. Les deux équipes se quittent dos à dos.",
      "L’arbitre en reste là. Match nul, {score}.",
      "Ni vainqueur, ni vaincu. Chacun repart avec ses regrets.",
      "On n’a pas réussi à les départager : {score}.",
      "Égalité au coup de sifflet final, {score}. Chacun a eu sa chance.",
      "{score}, et une poignée de main pour tout le monde.",
    ),
    ...apt((f) => f.us === 0,
      "Zéro à zéro, score final. Les défenses ont eu le dernier mot.",
      "Pas de but, pas de vainqueur. Les gardiens dormiront bien.",
    ),
    ...apt((f) => f.us === 1, "Un but partout, et on s’arrête là."),
    ...apt((f) => f.us >= 2 && f.led <= 1 && f.trailed <= 1 && Math.min(f.sinceOurs, f.sinceTheirs) <= 15,
      "Coup pour coup jusqu’au bout, et {score} à l’arrivée.",
    ),
    ...rare((f) => f.us >= 2, "{score}, et personne ne méritait de perdre un match pareil."),
    ...rare((f) => f.us >= 1 && f.sinceOurs <= 12 && f.sinceOurs < f.sinceTheirs,
      "{team} arrache le nul dans les dernières minutes.",
    ),
    ...rare((f) => f.us >= 1 && f.sinceTheirs <= 12 && f.sinceTheirs < f.sinceOurs,
      "{team} tenait sa victoire, et la laisse filer. {score}.",
    ),
    ...rare(all(tenFor(20), (f) => f.led === 0), "À dix, {team} sauve un nul qui a de la valeur."),
  ],

  // {team} has lost; the score still reads the winner's goals first.
  fin_defaite: [
    ...any(
      "C’est terminé. {team} s’incline {score}.",
      "Coup de sifflet final. {rival} exulte, {team} encaisse.",
      "{rival} gagne {score}. {team} serre quelques mains et file au vestiaire.",
      "Rideau. Il faudra se remettre au travail, {rival} l’emporte {score}.",
      "{score} pour {rival}, score final. Chez {team}, on refait déjà le match.",
      "L’arbitre siffle, les têtes se baissent. {rival} gagne {score}.",
    ),
    ...when(home, "Le public attendait mieux. {team} s’incline à la maison, {score}."),
    ...when(away, "Le retour en car sera long pour {team}."),
    ...apt(by(-1),
      "Il a manqué un but, un seul, {à team}.",
      "Un petit but d’écart, et de gros regrets pour {team}.",
      "À un but près, {team} repartait avec quelque chose.",
    ),
    ...apt(by(-2), "Deux buts d’écart, et {rival} ne les a pas volés."),
    ...apt((f) => f.us === 0, "La défaite, et pas un but à se mettre sous la dent pour {team}."),
    ...apt((f) => f.us - f.them <= -3,
      "Lourde défaite {de team}, {score}. Il faudra vite tourner la page.",
      "L’addition est salée : {score}. {team} a pris l’eau.",
    ),
    ...rare((f) => f.led > 0, "{team} menait, {team} repart sans rien. Dur à avaler."),
    ...rare((f) => f.us - f.them === -1 && f.turned >= 80, "Cruel. {team} cède dans les dernières minutes."),
    // Without the goals conceded at ten, they would not have lost.
    ...rare(all(tenFor(20), (f) => f.concededShort >= f.them - f.us), "À dix, c’était trop demander {à team}."),
  ],
};
