export const ALLERGENS = ["nuts", "gluten", "lactose", "peanut", "seafood", "eggs", "honey", "soy", "fish", "citrus", "sesame"] as const;
export const DISLIKES = ["mushrooms", "onion", "garlic", "olives", "eggplant", "cilantro", "spicy", "sugar", "pork", "red_meat", "caffeine", "tofu"] as const;
export const EQUIPMENT = ["stove", "oven", "micro", "multicooker", "airfryer", "blender", "steamer", "grillpan", "kazan"] as const;
export const DIETS = ["omni", "halal", "pescatarian", "vegetarian", "vegan"] as const;
export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;
export const DEPARTMENTS = ["meat", "fish", "dairy", "vegetables", "fruits", "grocery", "bakery", "frozen", "spices", "other"] as const;
export const ORIGINS = ["meat", "poultry", "fish", "seafood", "dairy", "egg", "honey", "plant"] as const;
export const UNITS = ["g", "ml", "pcs"] as const;
export const CUISINES = ["kyrgyz", "uzbek", "uyghur", "dungan", "russian", "european", "asian"] as const;

export type Allergen = (typeof ALLERGENS)[number];
export type Dislike = (typeof DISLIKES)[number];
export type Equipment = (typeof EQUIPMENT)[number];
export type Diet = (typeof DIETS)[number];
export type MealType = (typeof MEAL_TYPES)[number];
export type Department = (typeof DEPARTMENTS)[number];
export type Origin = (typeof ORIGINS)[number];
export type Unit = (typeof UNITS)[number];
export type Cuisine = (typeof CUISINES)[number];

export const LABELS: Record<string, string> = {
  // allergens
  nuts: "орехи", gluten: "глютен", lactose: "лактоза", peanut: "арахис", seafood: "морепродукты",
  eggs: "яйца", honey: "мёд", soy: "соя", fish: "рыба", citrus: "цитрусовые", sesame: "кунжут",
  // dislikes
  mushrooms: "грибы", onion: "лук", garlic: "чеснок", olives: "оливки", eggplant: "баклажаны",
  cilantro: "кинза", spicy: "острое", sugar: "сахар", pork: "свинина", red_meat: "красное мясо",
  caffeine: "кофеин", tofu: "тофу",
  // equipment
  stove: "плита", oven: "духовка", micro: "микроволновка", multicooker: "мультиварка",
  airfryer: "аэрогриль", blender: "блендер", steamer: "пароварка", grillpan: "сковорода-гриль", kazan: "казан",
  // diets
  omni: "всеядный", halal: "халяль", pescatarian: "пескетарианец", vegetarian: "вегетарианец", vegan: "веган",
  // meal types
  breakfast: "завтрак", lunch: "обед", dinner: "ужин", snack: "перекус",
  // departments
  meat: "мясо и птица", dairy: "молочное и яйца", vegetables: "овощи и зелень", fruits: "фрукты и ягоды",
  grocery: "бакалея", bakery: "хлеб", frozen: "заморозка", spices: "специи и соусы", other: "прочее",
  // origins (meat/fish/seafood/honey shared above)
  poultry: "птица", egg: "яйцо", plant: "растительное",
  // cuisines
  kyrgyz: "кыргызская", uzbek: "узбекская", uyghur: "уйгурская", dungan: "дунганская",
  russian: "русская", european: "европейская", asian: "азиатская",
  // units
  g: "г", ml: "мл", pcs: "шт",
};

// Origin labels for the product form (more descriptive than the shared LABELS).
export const ORIGIN_LABELS: Record<Origin, string> = {
  meat: "красное мясо (говядина, баранина, конина, свинина)",
  poultry: "птица",
  fish: "рыба",
  seafood: "морепродукты",
  dairy: "молочное",
  egg: "яйца",
  honey: "мёд",
  plant: "растительное",
};

// Department-specific labels (the `fish` code means "рыба" as allergen/origin, "рыба и морепродукты" as department).
export const DEPARTMENT_LABELS: Record<(typeof DEPARTMENTS)[number], string> = {
  meat: "мясо и птица", fish: "рыба и морепродукты", dairy: "молочное и яйца", vegetables: "овощи и зелень",
  fruits: "фрукты и ягоды", grocery: "бакалея", bakery: "хлеб", frozen: "заморозка", spices: "специи и соусы", other: "прочее",
};
