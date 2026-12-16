export const STAT_NAMES = ["VIT", "END", "TEC", "PUI"] as const;
export const STAT_LABELS = ["Vitesse", "Endurance", "Technique", "Puissance"] as const;
export const RARITY_NAMES = ["Commun", "Peu commun", "Rare", "Épique", "Mythique"] as const;
export const RARITY_STARS = [0, 0, 3, 4, 5] as const;
export const SPORT_NAMES = { foot: "Football", basket: "Basket", mma: "MMA", catch: "Catch" } as const;
export const SPORT_SHORT = { foot: "FOOT", basket: "BASKET", mma: "MMA", catch: "CATCH" } as const;

/** Per-card rarity rates in a Standard pack (Commun..Mythique). */
export const PACK_RATES = [0.7, 0.2, 0.075, 0.02, 0.005];
export const ELITE_MULT = [1, 1, 1, 3, 3];
export const PACK_SIZE = 5;
export const PACK_PRICE = { standard: 100, sport: 150, elite: 500 } as const;
export const PACK_MIN_RARITY = { standard: 1, sport: 1, elite: 2 } as const;
export const PACK_NAMES = { standard: "Pack Standard", sport: "Pack Sport", elite: "Pack Élite" } as const;
export const PITY_EPIC = 20;
export const PITY_MYTHIC = 100;

export const DUST_VALUE = [5, 20, 50, 200, 800];
export const CRAFT_COST = [40, 100, 400, 1600, 6400];

export const TEAM_SIZE = 5;
export const TEAM_BUDGET = 15;
export const WINS_NEEDED = 3;
export const ROUNDS = 5;
export const REWARD_WIN = [30, 50, 80];
export const REWARD_OTHER = 10;
export const LEVEL_NAMES = ["Facile", "Normal", "Difficile"] as const;

export const STARTER_CARDS = 10;
export const STARTER_PACKS = 3;
export const SAVE_KEY = "mstcg-save-v1";
