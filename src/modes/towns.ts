/**
 * Real towns for the computer's clubs: known enough to ring true, none with a club of the catalogue nor a famous one.
 */
export interface Town { name: string; country: "fr" | "en" | "es" | "it" | "de" | "pt" | "nl" | "be" }

const of = (country: Town["country"], names: string): Town[] => names.split("|").map((name) => ({ name, country }));

export const TOWNS: readonly Town[] = [
  ...of("fr",
    "Saint-Malo|Vannes|Quimper|Saint-Brieuc|Morlaix|Lannion|Dinan|Fougères|Vitré|Pontivy|Saint-Nazaire|" +
    "Cholet|Saumur|Cognac|Saintes|Rochefort|Royan|Angoulême|Périgueux|Bergerac|Libourne|Agen|Dax|" +
    "Mont-de-Marsan|Tarbes|Auch|Montauban|Cahors|Albi|Castres|Millau|Carcassonne|Narbonne|Béziers|Sète|" +
    "Alès|Perpignan|Foix|Pamiers|Aurillac|Tulle|Brive|Guéret|Montluçon|Vichy|Moulins|Nevers|Bourges|" +
    "Vierzon|Blois|Vendôme|Romorantin|Chartres|Dreux|Évreux|Lisieux|Alençon|Flers|Saint-Lô|Avranches|" +
    "Cherbourg|Dieppe|Fécamp|Abbeville|Arras|Saint-Omer|Douai|Cambrai|Maubeuge|Compiègne|Beauvais|" +
    "Soissons|Épernay|Verdun|Saint-Dizier|Chaumont|Épinal|Colmar|Sélestat|Haguenau|Thionville|Belfort|" +
    "Vesoul|Dole|Mâcon|Beaune|Roanne|Annonay|Montélimar|Carpentras|Cavaillon|Arles|Aubagne|Hyères|Fréjus|" +
    "Draguignan|Menton|Manosque|Gap|Sens"),
  ...of("en",
    "Kendal|Whitby|Ludlow|Hexham|Penrith|Skipton|Ripon|Thirsk|Beverley|Louth|Spalding|Retford|Buxton|" +
    "Matlock|Leek|Lichfield|Tamworth|Daventry|Banbury|Witney|Abingdon|Newbury|Andover|Winchester|" +
    "Salisbury|Dorchester|Taunton|Barnstaple|Truro|Penzance|Tiverton|Frome|Cirencester|Stroud|Evesham|" +
    "Malvern|Lewes|Chichester|Horsham|Canterbury|Sevenoaks|Aylesbury|St Albans|Hitchin|Huntingdon|Ely|" +
    "Thetford|Lowestoft|Sudbury|Windermere"),
  ...of("es",
    "Teruel|Cuenca|Zamora|Segovia|Ávila|Palencia|Toledo|Cáceres|Mérida|Plasencia|Orihuela|Alcoy|Gandía|" +
    "Dénia|Tortosa|Figueres|Manresa|Igualada|Barbastro|Jaca|Calatayud|Alcañiz|Tudela|Calahorra|Aranda|" +
    "Benavente|Astorga|Antequera|Ronda|Écija|Úbeda|Motril|Guadix|Puertollano|Tomelloso|Llanes|Laredo"),
  ...of("it",
    "Lucca|Asti|Cuneo|Biella|Pavia|Lodi|Crema|Rovigo|Belluno|Feltre|Gorizia|Aosta|Imperia|Pistoia|" +
    "Grosseto|Viterbo|Rieti|Foligno|Gubbio|Spoleto|Orvieto|Macerata|Fermo|Jesi|Urbino|Faenza|Imola|" +
    "Voghera|Tortona|Ivrea|Saluzzo|Chieti|Matera|Barletta|Ragusa|Marsala|Oristano"),
  ...of("de",
    "Hameln|Celle|Goslar|Lüneburg|Cuxhaven|Emden|Lingen|Minden|Herford|Detmold|Soest|Siegen|Marburg|Fulda|" +
    "Wetzlar|Worms|Speyer|Landau|Trier|Neuwied|Rastatt|Offenburg|Konstanz|Ravensburg|Kempten|Memmingen|" +
    "Landshut|Passau|Straubing|Amberg|Bamberg|Coburg|Ansbach|Gotha|Weimar|Stendal|Wismar|Flensburg"),
  ...of("pt",
    "Lagos|Tavira|Silves|Beja|Évora|Elvas|Portalegre|Santarém|Tomar|Abrantes|Peniche|Alcobaça|Pombal|Ovar|" +
    "Lamego|Mirandela|Amarante|Covilhã|Guarda|Sintra"),
  ...of("nl",
    "Sneek|Hoorn|Gouda|Delft|Leiden|Amersfoort|Zutphen|Kampen|Meppel|Assen|Harlingen|Zaandam|Purmerend|" +
    "Middelburg|Roermond|Weert|Tiel"),
  ...of("be",
    "Dinant|Huy|Namur|Arlon|Bastogne|Tournai|Ath|Nivelles|Wavre|Verviers|Ypres|Tongres|Hasselt|Turnhout|" +
    "Ninove"),
];
