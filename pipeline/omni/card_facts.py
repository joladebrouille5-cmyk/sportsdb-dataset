"""1 to 3 short facts in French for the back of a football card, all read from the player's real record.

Order: the titles and awards that weigh (honour weight >= 2: Ballon d'Or, World Cup, Champions League, top-5 league
titles...), the exploits (hat-tricks, player of the month), the other trophies, the national team, a wage of a
million or more, the super cups. A card with fewer than 2 of those is filled, in this order, with his youth caps, his
arrival at the club, his birthplace, his height, his player-of-the-match awards (no competition named, so they come
late), a smaller wage (many look like a default of the data) and then his birth year, which the card shows anyway:
every card tells at least one true thing and nearly all tell two.
overrides.json can drop a fact the data gets wrong ("drop_facts"); the next one in line takes its place.
"""
import os, re, sys, unicodedata

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from ratings import honour_rule, milestone_facts, plural_fr
from omni.nations import iso2

# TheSportsDB honour -> French label. A common noun starts in lower case: "Champion du monde 2018" but
# "2× champion du monde" (the first letter of each fact is raised at the end).
HONOURS_FR = {
    # individual awards
    "FIFA Ballon d Or": "Ballon d'Or", "FIFA The Best": "FIFA The Best",
    "FIFA Golden Ball": "Ballon d'or de la Coupe du monde", "UEFA Best Player in Europe Award": "meilleur joueur UEFA",
    "Laureus World Sports Award for Breakthrough of the Year": "Laureus de la révélation de l'année",
    "Yashin Trophy": "Trophée Yachine", "Kopa Trophy": "Trophée Kopa", "European Golden Shoe": "Soulier d'or européen",
    "Gerd Muller Trophy": "Trophée Gerd Müller", "African Footballer of the Year": "Ballon d'or africain",
    "FIFA FIFPro World XI": "équipe type FIFPro", "FIFA Puskás Award": "prix Puskás", "Socrates Award": "prix Sócrates",
    "Bravo Award": "trophée Bravo", "FIFA World Cup Golden Boot": "meilleur buteur de la Coupe du monde",
    "FIFA World Cup Golden Glove": "meilleur gardien de la Coupe du monde",
    "FIFA Young Player": "meilleur jeune de la Coupe du monde", "UEFA Team of the Year": "équipe type UEFA",
    "UEFA Champions League Team of the Season": "équipe type de la Ligue des champions",
    "UEFA Champions League Player of the Season": "meilleur joueur de la Ligue des champions",
    "UEFA Champions League Young Player of the Season": "meilleur jeune de la Ligue des champions",
    "UEFA Europa League Player Of The Season": "meilleur joueur de la Ligue Europa",
    "UEFA Europa Conference League Player Of The Season": "meilleur joueur de la Ligue Conférence",
    "UEFA European Championship Player of the Tournament": "meilleur joueur de l'Euro",
    "UEFA European Championship Young Player of the Tournament": "meilleur jeune de l'Euro",
    "UEFA European Championship Top Scorer": "meilleur buteur de l'Euro",
    "UEFA Nations League Top Scorer": "meilleur buteur de la Ligue des nations",
    "Africa Cup of Nations Golden Boot": "meilleur buteur de la CAN",
    "CONCACAF Gold Cup Golden Boot": "meilleur buteur de la Gold Cup",
    "English Premier League Golden Boot": "meilleur buteur de Premier League",
    "English Premier League Golden Glove": "gant d'or de Premier League",
    "English Premier League Player of the Season": "meilleur joueur de Premier League",
    "English Premier League Young Player of the Season": "meilleur jeune de Premier League",
    "English PFA Players Player of the Year": "joueur de l'année PFA",
    "English PFA Young Players Player of the Year": "jeune joueur de l'année PFA",
    "English PFA Premier League Team of the Year": "équipe type de Premier League",
    "English PFA Championship Team of the Year": "équipe type de Championship",
    "FWA Footballer of the Year": "footballeur de l'année FWA",
    "Football League Young Player of the Year": "meilleur jeune de l'EFL",
    "English EFL Championship Golden Boot": "meilleur buteur de Championship",
    "Spanish La Liga Player of the Season": "meilleur joueur de Liga",
    "Spanish La Liga Team of the Season": "équipe type de Liga",
    "Spanish La Liga Trofeo Pichichi": "meilleur buteur de Liga",
    "Spanish La Liga African Player of the Season": "meilleur Africain de Liga",
    "Spanish La Liga Goal of the Season": "plus beau but de Liga",
    "Italian Serie A Capocannoniere": "meilleur buteur de Serie A",
    "German Bundesliga Torjagerkanone": "meilleur buteur de Bundesliga",
    "German Bundesliga Player of the Season": "meilleur joueur de Bundesliga",
    "German Bundesliga Rookie of the Season": "révélation de Bundesliga",
    "French Ligue 1 Player of the Year": "meilleur joueur de Ligue 1",
    "French Ligue 1 Young Player of the Year": "meilleur espoir de Ligue 1",
    "Australian A-League Goalkeeper of the Year": "meilleur gardien d'A-League",
    # national teams
    "FIFA World Cup": "champion du monde", "UEFA European Championship": "champion d'Europe",
    "Copa America": "Copa América", "Africa Cup of Nations": "champion d'Afrique", "AFC Asian Cup": "champion d'Asie",
    "CONCACAF Gold Cup": "Gold Cup", "UEFA Nations League": "Ligue des nations",
    "CONCACAF Nations League": "Ligue des nations de la CONCACAF", "FIFA Confederations Cup": "Coupe des confédérations",
    "CONMEBOL-UEFA Cup of Champions": "Finalissima", "Soccer Olympics Gold": "champion olympique",
    "Soccer Olympics Silver": "médaille d'argent olympique", "Olympics Silver": "médaille d'argent olympique",
    "Soccer Olympics Bronze": "médaille de bronze olympique", "Olympics Bronze": "médaille de bronze olympique",
    "Soccer Asian Games Gold": "médaille d'or aux Jeux asiatiques",
    "UEFA European Under-21 Championship": "champion d'Europe Espoirs",
    "UEFA European Under 19 Championship": "champion d'Europe U19",
    "CONMEBOL Pre-Olympic Tournament": "tournoi préolympique",
    # club competitions
    "UEFA Champions League": "Ligue des champions", "UEFA Europa League": "Ligue Europa",
    "UEFA Europa Conference League": "Ligue Conférence", "UEFA Super Cup": "Supercoupe d'Europe",
    "FIFA Club World Cup": "Coupe du monde des clubs", "FIFA Intercontinental Cup": "Coupe intercontinentale",
    "UEFA Youth League": "UEFA Youth League", "Copa Libertadores": "Copa Libertadores",
    "CONMEBOL Sudamericana": "Copa Sudamericana", "CONMEBOL Recopa Sudamericana": "Recopa Sudamericana",
    "CONCACAF Champions League": "Ligue des champions de la CONCACAF",
    "AFC Champions League": "Ligue des champions de l'AFC", "AFC Champions League Elite": "Ligue des champions de l'AFC",
    "CAF Champions League": "Ligue des champions de la CAF", "Leagues Cup": "Leagues Cup",
    # league titles
    "English Premier League": "champion d'Angleterre", "Spanish La Liga": "champion d'Espagne",
    "Italian Serie A": "champion d'Italie", "German Bundesliga": "champion d'Allemagne",
    "French Ligue 1": "champion de France", "Dutch Eredivisie": "champion des Pays-Bas",
    "Portuguese Primeira Liga": "champion du Portugal", "Scottish Premier League": "champion d'Écosse",
    "Austrian Bundesliga": "champion d'Autriche", "Swiss Super League": "champion de Suisse",
    "Belgian Pro League": "champion de Belgique", "Croatian Prva Liga": "champion de Croatie",
    "Greek Superleague": "champion de Grèce", "Danish Superliga": "champion du Danemark",
    "Turkish Super Lig": "champion de Turquie", "Serbian Super Liga": "champion de Serbie",
    "Czech First League": "champion de Tchéquie", "Brazilian Brasileirao": "champion du Brésil",
    "Argentinian Primera Division": "champion d'Argentine", "Polish Ekstraklasa": "champion de Pologne",
    "Japanese J-League 1": "champion du Japon", "Korean K-League 1": "champion de Corée du Sud",
    "Swedish Allsvenskan": "champion de Suède", "Norwegian Eliteserien": "champion de Norvège",
    "Russian Premier League": "champion de Russie", "Ukrainian Premier League": "champion d'Ukraine",
    "Bulgarian First League": "champion de Bulgarie", "Slovak Super Liga": "champion de Slovaquie",
    "Saudi Pro League": "champion d'Arabie saoudite", "Mexican Primera League": "champion du Mexique",
    "Chile Primera Division": "champion du Chili", "Paraguayan Primera División": "champion du Paraguay",
    "Uruguayan Primera Division": "champion d'Uruguay", "Colombian Categoria Primera A": "champion de Colombie",
    "Ecuadorian Serie A": "champion d'Équateur", "Venezuelan Liga FUTVE": "champion du Venezuela",
    "Israeli Premier League": "champion d'Israël", "Romanian Liga I": "champion de Roumanie",
    "UAE Pro League": "champion des Émirats arabes unis", "Australian A-League Champions": "champion d'Australie",
    "Australian A-League Premiers": "vainqueur de la saison régulière d'A-League", "American MLS Cup": "MLS Cup",
    "American MLS Supporters Shield": "Supporters' Shield", "Campeonato Paulista": "championnat pauliste",
    "Campeonato Carioca": "championnat carioca", "Campeonato Paranaense": "championnat du Paraná",
    "English Championship": "champion de Championship", "Italian Serie B": "champion de Serie B",
    "German 2. Bundesliga": "champion de 2. Bundesliga", "Spanish La Liga 2": "champion de Segunda División",
    "French Ligue 2": "champion de Ligue 2", "English Football League 1": "champion de League One",
    "English Football League 2": "champion de League Two", "Scottish Championship": "champion de D2 écossaise",
    "Dutch Eerste Divisie": "champion de D2 néerlandaise",
    # cups
    "English FA Cup": "FA Cup", "English Football League Cup": "League Cup",
    "English FA Community Shield": "Community Shield", "English EFL Trophy": "EFL Trophy",
    "English FA Youth Cup": "FA Youth Cup", "Spanish Copa del Rey": "Coupe du Roi",
    "Spanish Supercopa de Espana": "Supercoupe d'Espagne", "Italian Coppa Italia": "Coupe d'Italie",
    "Italian Supercoppa Italiana": "Supercoupe d'Italie", "German DFB-Pokal": "Coupe d'Allemagne",
    "German DFL-Supercup": "Supercoupe d'Allemagne", "French Coupe de France": "Coupe de France",
    "French Trophée des Champions": "Trophée des champions", "French Coupe de la Ligue": "Coupe de la Ligue",
    "Dutch KNVB Cup": "Coupe des Pays-Bas", "Johan Cruijff Schaal": "Supercoupe des Pays-Bas",
    "Portuguese Taca de Portugal": "Coupe du Portugal", "Portuguese Taça da Liga": "Coupe de la Ligue portugaise",
    "Supertaça Cândido de Oliveira": "Supercoupe du Portugal", "Scottish Cup": "Coupe d'Écosse",
    "Scottish League Cup": "Coupe de la Ligue écossaise", "Austrian Cup": "Coupe d'Autriche",
    "Belgian Cup": "Coupe de Belgique", "Danish Cup": "Coupe du Danemark", "Slovak Cup": "Coupe de Slovaquie",
    "Russian Cup": "Coupe de Russie", "Greek Football Cup": "Coupe de Grèce", "Czech Cup": "Coupe de Tchéquie",
    "Turkish Cup": "Coupe de Turquie", "Turkish Super Cup": "Supercoupe de Turquie",
    "Swedish Svenska Cupen": "Coupe de Suède", "Japanese Emperors Cup": "Coupe de l'Empereur",
    "Japanese Super Cup": "Supercoupe du Japon", "Copa Argentina": "Coupe d'Argentine", "Copa Chile": "Coupe du Chili",
    "Brazilian Copa Do Brasil": "Coupe du Brésil", "Brazilian Supercopa do Brasil": "Supercoupe du Brésil",
    "Saudi Super Cup": "Supercoupe d'Arabie saoudite", "UAE League Cup": "Coupe de la Ligue des Émirats",
    "Irish FAI Cup": "Coupe d'Irlande", "Serbian Cup": "Coupe de Serbie",
}
# Awards filed as milestones: (French label, weight on the honours scale)
MILESTONE_AWARDS = {
    "FIFA World Cup Dream Team": ("équipe type de la Coupe du monde", 4),
    "English Premier League Playmaker Of The Season": ("meilleur passeur de Premier League", 3),
    "Eredivisie Player Of The Season": ("meilleur joueur d'Eredivisie", 4),
    "Canada Soccer Player Of The Year": ("joueur canadien de l'année", 4),
    "Eredivisie Team Of The Season": ("équipe type d'Eredivisie", 2), "MLS Best XI": ("équipe type de MLS", 2),
    "CONCACAF Gold Cup Best XI": ("équipe type de la Gold Cup", 2),
}
ADJ_FR = {  # nation code -> "International <adjective>"
    "fr": "français", "gb-eng": "anglais", "gb-sct": "écossais", "gb-wls": "gallois", "gb-nir": "nord-irlandais",
    "es": "espagnol", "de": "allemand", "it": "italien", "pt": "portugais", "nl": "néerlandais", "be": "belge",
    "ch": "suisse", "at": "autrichien", "dk": "danois", "se": "suédois", "no": "norvégien", "fi": "finlandais",
    "is": "islandais", "ie": "irlandais", "pl": "polonais", "cz": "tchèque", "sk": "slovaque", "si": "slovène",
    "hr": "croate", "rs": "serbe", "ba": "bosnien", "me": "monténégrin", "mk": "macédonien", "al": "albanais",
    "xk": "kosovar", "bg": "bulgare", "ro": "roumain", "hu": "hongrois", "gr": "grec", "tr": "turc", "ua": "ukrainien",
    "ru": "russe", "by": "biélorusse", "ee": "estonien", "lv": "letton", "lt": "lituanien", "lu": "luxembourgeois",
    "ge": "géorgien", "am": "arménien", "az": "azerbaïdjanais", "kz": "kazakh", "uz": "ouzbek", "il": "israélien",
    "cy": "chypriote", "mt": "maltais", "fo": "féroïen", "ar": "argentin", "br": "brésilien", "uy": "uruguayen",
    "py": "paraguayen", "cl": "chilien", "co": "colombien", "ec": "équatorien", "pe": "péruvien", "ve": "vénézuélien",
    "bo": "bolivien", "mx": "mexicain", "us": "américain", "ca": "canadien", "cr": "costaricien", "jm": "jamaïcain",
    "ht": "haïtien", "do": "dominicain", "pa": "panaméen", "hn": "hondurien", "sr": "surinamien", "cw": "curacien",
    "gp": "guadeloupéen", "mq": "martiniquais", "gf": "guyanais", "nc": "néo-calédonien", "ma": "marocain",
    "dz": "algérien", "tn": "tunisien", "eg": "égyptien", "sn": "sénégalais", "ci": "ivoirien", "ml": "malien",
    "gn": "guinéen", "gw": "bissau-guinéen", "gq": "équatoguinéen", "cm": "camerounais", "ng": "nigérian",
    "gh": "ghanéen", "bf": "burkinabé", "bj": "béninois", "tg": "togolais", "ne": "nigérien", "mr": "mauritanien",
    "gm": "gambien", "sl": "sierra-léonais", "lr": "libérien", "cv": "cap-verdien", "ga": "gabonais",
    "cg": "congolais", "cd": "congolais (RDC)", "cf": "centrafricain", "ao": "angolais", "zm": "zambien",
    "zw": "zimbabwéen", "mz": "mozambicain", "ke": "kényan", "tz": "tanzanien", "bi": "burundais", "km": "comorien",
    "za": "sud-africain", "ug": "ougandais", "et": "éthiopien", "ly": "libyen", "jp": "japonais", "kr": "sud-coréen",
    "cn": "chinois", "au": "australien", "nz": "néo-zélandais", "sa": "saoudien", "jo": "jordanien", "ir": "iranien",
    "iq": "irakien", "id": "indonésien", "my": "malaisien", "ph": "philippin", "th": "thaïlandais", "vn": "vietnamien",
    "qa": "qatarien", "lb": "libanais", "sy": "syrien",
}
SUPER_CUP = 0.5  # honours that weigh less (super cups, shields) come after the wage
# Birthplaces in French: the cities the data names in another language (key "City, Country" where the name is
# shared), and its few spelling slips. The other names are already the French ones.
CITY_FR = {
    "A Coruña": "La Corogne", "Barcelona": "Barcelone", "Cartagena": "Carthagène", "Córdoba, Spain": "Cordoue",
    "Donostia-San Sebastián": "Saint-Sébastien", "Gernika": "Guernica", "Girona": "Gérone", "Granada": "Grenade",
    "Las Palmas de Gran Canaria": "Las Palmas", "LHospitalet": "L'Hospitalet", "Lleida": "Lérida", "Madid": "Madrid",
    "Málaga": "Malaga", "Murcia": "Murcie", "Palma de Mallorca": "Palma de Majorque", "Pamplona": "Pampelune",
    "Santiago de Compostela": "Saint-Jacques-de-Compostelle", "Sevilla": "Séville", "Seville": "Séville",
    "seville": "Séville", "Toledo, Spain": "Tolède", "Valencia, Spain": "Valence", "València": "Valence",
    "Vitoria-Gasteiz": "Vitoria", "Zaragoza": "Saragosse",
    "Aachen": "Aix-la-Chapelle", "Augsburg": "Augsbourg", "Braunschweig": "Brunswick", "Bremen": "Brême",
    "Frankfurt": "Francfort", "Frankfurt am Main": "Francfort", "Freiburg im Breisgau": "Fribourg-en-Brisgau",
    "Hamburg": "Hambourg", "Hannover": "Hanovre", "Koblenz": "Coblence", "Köln": "Cologne", "Mainz": "Mayence",
    "München": "Munich", "Nürnberg": "Nuremberg", "Regensburg": "Ratisbonne", "Saarbrücken": "Sarrebruck",
    "Trier": "Trèves",
    "Aosta": "Aoste", "Bergamo": "Bergame", "Bologna": "Bologne", "Como": "Côme", "Genoa": "Gênes", "Genova": "Gênes",
    "Livorno": "Livourne", "Mantova": "Mantoue", "Milano": "Milan", "Modena": "Modène", "Napoli": "Naples",
    "Novara": "Novare", "Padova": "Padoue", "Palermo": "Palerme", "Parma": "Parme", "Piacenza": "Plaisance",
    "Pisa": "Pise", "Ravenna": "Ravenne", "Reggio Calabria": "Reggio de Calabre", "Reggio Emilia": "Reggio d'Émilie",
    "Roma": "Rome", "Torino": "Turin", "Treviso": "Trévise", "Vercelli": "Verceil", "Verona": "Vérone",
    "London": "Londres", "Edinburgh": "Édimbourg", "Den Haag": "La Haye", "Aalst": "Alost", "Antwerpen": "Anvers",
    "Brugge": "Bruges", "Brussel": "Bruxelles", "Brussels": "Bruxelles", "Leuven": "Louvain", "Ostend": "Ostende",
    "Sambrevile": "Sambreville", "Sint-Truiden": "Saint-Trond", "Ukkel": "Uccle", "Lisboa": "Lisbonne",
    "Basel": "Bâle", "Bern": "Berne", "Biel/Bienne": "Bienne", "Geneva": "Genève", "Genf": "Genève",
    "Luzern": "Lucerne", "Solothurn": "Soleure", "Zürich": "Zurich", "Vienna": "Vienne", "Wien": "Vienne",
    "Salzburg": "Salzbourg", "Copenhagen": "Copenhague", "Kopenhagen": "Copenhague", "København": "Copenhague",
    "Gothenburg": "Göteborg", "Warsaw": "Varsovie", "Warszawa": "Varsovie", "Plzeň": "Pilsen", "Athens": "Athènes",
    "Chania": "La Canée", "Piräus": "Le Pirée", "Thessaloniki": "Thessalonique", "Bucharest": "Bucarest",
    "St. Petersburg": "Saint-Pétersbourg", "Belgrad": "Belgrade", "Prishtinë": "Pristina", "Tbilisi": "Tbilissi",
    "Tiflis": "Tbilissi", "Yerevan": "Erevan",
    "Marseillle": "Marseille", "Saint Denis": "Saint-Denis", "Villeneuve-Saint-George": "Villeneuve-Saint-Georges",
    "Baghdad": "Bagdad", "Beni Melal": "Béni Mellal", "Cairo": "Le Caire", "Guernsey": "Guernesey",
    "Jeddah": "Djeddah", "Kuwait City": "Koweït", "La Docta": "Córdoba", "Marrakesh": "Marrakech",
    "Montreal": "Montréal", "New York City": "New York", "Santo Domingo, Dominican Republic": "Saint-Domingue",
    "Toshkent": "Tachkent", "Yaounde": "Yaoundé",
}
# First parts of a birthplace that are a region, a misspelt country or two towns run together, not a city
NOT_A_CITY = {"Bedfordshire", "Belguim", "Ibaraki", "Imo", "Kanagawa", "Kogi State", "Lome Dapaong", "Monufia"}


def honour_label(name):
    return HONOURS_FR.get(name)


def end_year(season):
    """'2024-2025' -> 2025: a season is named by the year its trophy is lifted, '2018' stays 2018."""
    years = re.findall(r"\d{4}", season or "")
    return int(years[-1]) if years else None


def _lines(rows):
    """(weight, label, year) rows -> '2× Ligue des champions', 'Champion du monde 2018', most prestigious first."""
    groups = {}
    for w, label, yr in rows:
        g = groups.setdefault(label, {"w": w, "years": []})
        g["years"].append(yr)
    order = sorted(groups.items(), key=lambda kv: (-kv[1]["w"] * (1 + 0.15 * (len(kv[1]["years"]) - 1)),
                                                   -max(y or 0 for y in kv[1]["years"]), kv[0]))
    out = []
    for label, g in order:
        n, years = len(g["years"]), [y for y in g["years"] if y]
        out.append(f"{label} {max(years)}" if n == 1 and years else plural_fr(n, label))
    return out


def _wage(p):
    if not p["wage"] or not p.get("wage_cur"):
        return None
    if p["wage"] >= 1e6:
        amount = f"{p['wage'] / 1e6:.1f}".replace(".0", "").replace(".", ",") + f" M{p['wage_cur']}"
    else:
        amount = f"{round(p['wage'], -3):,.0f}".replace(",", "\u00a0") + f" {p['wage_cur']}"
    return f"Salaire {amount}/an"


def _caps(p):
    """'International gallois' for a senior international; 'International espoirs' / 'U20' for youth caps."""
    team = (p.get("intl") or "").strip()
    m = re.match(r"^(.*\S)\s+U(\d\d)$", team)
    if m and iso2(m.group(1)):
        return None, "International espoirs" if int(m.group(2)) >= 21 else f"International U{m.group(2)}"
    code = iso2(team)
    return (f"International {ADJ_FR.get(code, 'A')}" if code else None), None


def _arrival(p):
    """'Au club depuis 2023', or 'Formé au club' when the club's academy is on his list too. Read from the former
    teams (TheSportsDB player_teams) by club id: the stint at his club that has not ended, from the loan that led to
    it if there was one. The profile's dateSigned is not used: it dates an older transfer (2 of 83 checked match)."""
    at = [t for t in p.get("teams") or [] if t.get("idFormerTeam") == p["club"]]
    senior = [t for t in at if t.get("strMoveType") != "Youth"]
    start = min((_years(t)[0] for t in senior if not (t.get("strDeparted") or "").strip() and _years(t)), default=None)
    if start is None:
        return None
    if len(senior) < len(at):
        return "Formé au club"
    for joined, left in sorted((y for y in map(_years, senior) if len(y) == 2), reverse=True):
        if joined < start <= left:  # a loan (or a first stint) that ran into the current one
            start = joined
    return f"Au club depuis {start}"


def _years(stint):
    """[joined, departed] of a former-teams entry, as far as they are years."""
    return [int(y) for y in (stint.get("strJoined"), stint.get("strDeparted")) if re.fullmatch(r"\d{4}", y or "")]


def _birthplace(p):
    """'Né à Lyon' from 'Lyon, France', in French ('Né à Londres', 'Né au Havre'); None for a country or a region."""
    parts = [x.strip() for x in (p.get("birthplace") or "").split(",")]
    city = re.sub(r"\s*\(.*\)$", "", parts[0])
    if not city or city in NOT_A_CITY or iso2(city):
        return None
    city = CITY_FR.get(f"{city}, {parts[-1]}", CITY_FR.get(city, city))
    for article, prep in (("Le ", "au "), ("Les ", "aux ")):
        if city.startswith(article):
            return "Né " + prep + city[len(article):]
    return "Né à " + city


def candidates(p):
    """(record, fallbacks): every fact of the card, best first. The record gives up to 3 facts; the fallbacks fill a
    card that has fewer than 2."""
    rows = [(honour_rule("foot", h.get("strHonour", ""))[0], honour_label(h.get("strHonour", "")),
             end_year(h.get("strSeason"))) for h in p["honours"]]
    for m in p["milestones"]:
        if m.get("strMilestone") in MILESTONE_AWARDS:
            label, w = MILESTONE_AWARDS[m["strMilestone"]]
            rows.append((w, label, end_year(m.get("dateMilestone"))))
    rows = [r for r in rows if r[1]]
    feats = milestone_facts([m.get("strMilestone", "") for m in p["milestones"] if "U23" not in m.get("strMilestone", "")])
    match = [f for f in feats if "homme du match" in f.lower()]  # no competition named: a weak fact
    senior, youth = _caps(p)
    wage = _wage(p)
    big_wage = wage if p["wage"] >= 1e6 else None
    record = (_lines([r for r in rows if r[0] >= 2]) + [f for f in feats if f not in match]
              + _lines([r for r in rows if SUPER_CUP <= r[0] < 2]) + [senior, big_wage]
              + _lines([r for r in rows if r[0] < SUPER_CUP]))
    height = f"{p['height'] / 100:.2f} m".replace(".", ",") if p.get("height") else None
    born = f"Né en {p['born'][:4]}" if p.get("born") else None
    fallbacks = [youth, _arrival(p), _birthplace(p), height] + match + [None if big_wage else wage, born]
    return [_cap(f) for f in record if f], [_cap(f) for f in fallbacks if f]


def _cap(fact):
    return fact[0].upper() + fact[1:]


def same_fact(a, b):
    """A fact typed in overrides.json matches the card's whatever its case and spaces (wages use a no-break space)."""
    def norm(t):
        return " ".join(unicodedata.normalize("NFC", t).split()).casefold()  # split() takes the no-break space too
    return norm(a) == norm(b)


def facts(p, drop=()):
    """The card's facts: up to 3 from the record, then the fallbacks until there are 2; `drop` removes facts the data
    gets wrong (overrides.json "drop_facts")."""
    record, fallbacks = candidates(p)
    record, fallbacks = ([f for f in fs if not any(same_fact(f, d) for d in drop)] for fs in (record, fallbacks))
    out = record[:3]
    for f in fallbacks:
        if len(out) >= 2:
            break
        out.append(f)
    return out
