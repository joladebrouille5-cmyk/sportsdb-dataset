/**
 * Real-life duos and rivalries between cards of the catalogue (ids of public/data/cards.json; the names are checked by
 * data.test.ts). They work on one terrain, like club and nationality, and show in the power breakdown:
 *  - duo: both in your camp on the same terrain → +DUO each;
 *  - rivalité: your card joins a terrain where its rival (opposing camp) was already, from an earlier turn → +RIVAL.
 *    Whoever answers the rival gets the bonus, so it pays to keep the right card for the right moment.
 */
export const DUO = 3;
export const RIVAL = 5;

export type LinkKind = "duo" | "rival";
export interface Link {
  kind: LinkKind;
  a: number;
  b: number;
  names: [string, string];
  why: string;
}

const duo = (a: number, an: string, b: number, bn: string, why: string): Link => ({ kind: "duo", a, b, names: [an, bn], why });
const rival = (a: number, an: string, b: number, bn: string, why: string): Link => ({ kind: "rival", a, b, names: [an, bn], why });

export const LINKS: Link[] = [
  // Football
  duo(240, "Cristiano Ronaldo", 20, "Luka Modrić", "Real Madrid, 4 Ligues des champions ensemble (2014-2018)"),
  duo(5, "Vinícius Júnior", 20, "Luka Modrić", "Real Madrid, Ligues des champions 2022 et 2024"),
  duo(34, "Manuel Neuer", 824, "Thomas Müller", "Bayern et Allemagne, champions du monde 2014"),
  duo(251, "Robert Lewandowski", 824, "Thomas Müller", "Bayern, triplé 2020"),
  duo(17, "Kevin De Bruyne", 15, "Erling Haaland", "Manchester City, triplé 2023"),
  duo(17, "Kevin De Bruyne", 3, "Bernardo Silva", "Manchester City, 6 titres de champion ensemble"),
  duo(823, "Sadio Mané", 50, "Virgil van Dijk", "Liverpool, Ligue des champions 2019"),
  rival(249, "Lionel Messi", 240, "Cristiano Ronaldo", "15 ans de duel pour le Ballon d'Or"),
  // Basket
  duo(903, "Stephen Curry", 901, "Kevin Durant", "Warriors, titres NBA 2017 et 2018"),
  duo(902, "LeBron James", 910, "Anthony Davis", "Lakers, titre NBA 2020"),
  duo(902, "LeBron James", 929, "Kyrie Irving", "Cavaliers, titre NBA 2016"),
  duo(931, "Jayson Tatum", 969, "Jaylen Brown", "Celtics, titre NBA 2024"),
  duo(904, "Luka Dončić", 929, "Kyrie Irving", "Mavericks, finale NBA 2024"),
  rival(902, "LeBron James", 903, "Stephen Curry", "4 finales NBA de suite (2015-2018)"),
  rival(902, "LeBron James", 901, "Kevin Durant", "Finales NBA 2012, 2017 et 2018"),
  rival(911, "Nikola Jokić", 947, "Joel Embiid", "Duel pour le titre de MVP (2021-2023)"),
  // MMA
  duo(1303, "Khabib Nurmagomedov", 1311, "Islam Makhachev", "Amis d'enfance, même équipe au Daghestan"),
  duo(1303, "Khabib Nurmagomedov", 1484, "Daniel Cormier", "Partenaires d'entraînement à l'AKA"),
  duo(1305, "Israel Adesanya", 1314, "Alexander Volkanovski", "Équipe City Kickboxing"),
  duo(1348, "Merab Dvalishvili", 1320, "Aljamain Sterling", "Partenaires d'entraînement et meilleurs amis"),
  rival(1303, "Khabib Nurmagomedov", 1307, "Conor McGregor", "UFC 229 (2018)"),
  rival(1307, "Conor McGregor", 1327, "Dustin Poirier", "Trilogie (2014, 2021, 2021)"),
  rival(1395, "Justin Gaethje", 1327, "Dustin Poirier", "Deux guerres (2018, 2023)"),
  rival(1305, "Israel Adesanya", 1319, "Alex Pereira", "Du kickboxing à l'UFC (UFC 281 et 287)"),
  rival(1314, "Alexander Volkanovski", 1326, "Max Holloway", "Trilogie pour le titre (2019-2022)"),
  rival(1311, "Islam Makhachev", 1314, "Alexander Volkanovski", "UFC 284 et 294"),
  rival(1310, "Kamaru Usman", 1425, "Colby Covington", "UFC 245 et 268"),
  rival(1310, "Kamaru Usman", 1332, "Leon Edwards", "Trilogie, titre perdu en 2022"),
  rival(1312, "Amanda Nunes", 1318, "Valentina Shevchenko", "Deux combats (2016, 2017)"),
  rival(1312, "Amanda Nunes", 1467, "Julianna Peña", "UFC 269 et 277"),
  rival(1321, "Stipe Miocic", 1484, "Daniel Cormier", "Trilogie des lourds (2018-2020)"),
  rival(1365, "Zhang Weili", 1398, "Rose Namajunas", "UFC 261 et 268"),
  rival(1392, "Brandon Moreno", 1477, "Deiveson Figueiredo", "Quatre combats pour le titre"),
  rival(1323, "Dricus du Plessis", 1358, "Sean Strickland", "UFC 297 et 312"),
  rival(1348, "Merab Dvalishvili", 1349, "Sean O'Malley", "UFC 306 et 316"),
  // Catch
  duo(1687, "Jey Uso", 1699, "Jimmy Uso", "The Usos, frères jumeaux"),
  duo(1693, "Kofi Kingston", 1689, "Xavier Woods", "The New Day"),
  duo(1693, "Kofi Kingston", 1709, "Big E", "The New Day"),
  duo(1682, "Roman Reigns", 1681, "Seth Rollins", "The Shield"),
  duo(1727, "Rhea Ripley", 1788, "Dominik Mysterio", "The Judgment Day"),
  duo(1685, "Finn Bálor", 1736, "Damian Priest", "The Judgment Day"),
  duo(1729, "Gunther", 1755, "Ludwig Kaiser", "Imperium"),
  duo(1684, "Triple H", 1691, "Randy Orton", "Evolution"),
  rival(1732, "Cody Rhodes", 1682, "Roman Reigns", "WrestleMania 39 et 40"),
  rival(1732, "Cody Rhodes", 1681, "Seth Rollins", "Trilogie de 2022"),
  rival(1688, "Becky Lynch", 1756, "Charlotte Flair", "Rivalité depuis 2018"),
  rival(1681, "Seth Rollins", 1705, "CM Punk", "Rivalité de 2024-2025"),
  rival(1690, "Kevin Owens", 1686, "Sami Zayn", "Amis puis ennemis, des indés à la WWE"),
  rival(1744, "Rey Mysterio", 1788, "Dominik Mysterio", "Père contre fils, WrestleMania 39"),
  rival(1729, "Gunther", 1712, "Sheamus", "Guerres pour le titre Intercontinental"),
  rival(1683, "Logan Paul", 1696, "The Miz", "Partenaires puis ennemis (2022)"),
];

const index = new Map<number, { other: number; link: Link }[]>();
for (const l of LINKS) {
  index.set(l.a, [...(index.get(l.a) ?? []), { other: l.b, link: l }]);
  index.set(l.b, [...(index.get(l.b) ?? []), { other: l.a, link: l }]);
}

/** Duos and rivalries of a card: the other card and the link. */
export const linksOf = (id: number) => index.get(id) ?? [];
export const isDuo = (a: number, b: number) => linksOf(a).some((x) => x.other === b && x.link.kind === "duo");
export const isRival = (a: number, b: number) => linksOf(a).some((x) => x.other === b && x.link.kind === "rival");
