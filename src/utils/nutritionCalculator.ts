export type FoodCategory =
  | 'Protein'
  | 'Dairy'
  | 'Grains'
  | 'Fruits'
  | 'Vegetables'
  | 'Nuts and Seeds'
  | 'Legumes'
  | 'Supplements'
  | 'Other';

export const FOOD_CATEGORIES: FoodCategory[] = [
  'Protein',
  'Dairy',
  'Grains',
  'Fruits',
  'Vegetables',
  'Nuts and Seeds',
  'Legumes',
  'Supplements',
  'Other',
];

export type ServingUnit = 'g' | 'ml' | 'piece' | 'scoop' | 'serving';

export type PrepState = 'raw' | 'cooked' | 'dry' | 'ready';

export type PreparationMethod =
  | 'raw'
  | 'cooked'
  | 'dry'
  | 'hydrated'
  | 'packaged'
  | 'ready';

export interface FoodItem {
  id: string;
  name: string;
  category: FoodCategory;
  prepState: PrepState;
  servingUnit: ServingUnit;
  referenceQuantity: number;
  servingLabel: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  source: string;
  isEstimated: boolean;
  preparationMethod: PreparationMethod;
  referenceServing: string;
  lastUpdated: string;
  isCustom?: boolean;
  isEstimatedRecipe?: boolean;
}

export interface CalculatorEntry {
  food: FoodItem;
  quantity: number;
}

export interface MacroTotals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface CustomFoodInput {
  id?: string;
  name: string;
  category: FoodCategory;
  prepState?: PrepState;
  preparationMethod?: PreparationMethod;
  source?: string;
  isEstimated?: boolean;
  servingUnit: ServingUnit;
  referenceQuantity: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

interface RawFoodSeed {
  id: string;
  name: string;
  category: FoodCategory;
  prepState: PrepState;
  servingUnit: ServingUnit;
  referenceQuantity: number;
  servingLabel: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  isCustom?: boolean;
  isEstimatedRecipe?: boolean;
  source?: string;
  isEstimated?: boolean;
  preparationMethod?: PreparationMethod;
}

/**
 * Preloaded Indian & gym staple food database.
 * Values follow IFCT / USDA standard references and explicitly separate raw, dry, hydrated, and cooked forms.
 */
const RAW_INDIAN_FOODS: RawFoodSeed[] = [
  // ── PROTEIN SOURCES ──
  {
    id: 'whole_egg',
    name: 'Whole Egg (Boiled / Whole)',
    category: 'Protein',
    prepState: 'cooked',
    servingUnit: 'piece',
    referenceQuantity: 1,
    servingLabel: '1 piece (~50g)',
    calories: 72,
    protein: 6.3,
    carbs: 0.4,
    fat: 4.8,
  },
  {
    id: 'egg_white',
    name: 'Egg White (Boiled)',
    category: 'Protein',
    prepState: 'cooked',
    servingUnit: 'piece',
    referenceQuantity: 1,
    servingLabel: '1 piece (~33g)',
    calories: 17,
    protein: 3.6,
    carbs: 0.2,
    fat: 0.1,
  },
  {
    id: 'chicken_breast_raw',
    name: 'Chicken Breast (Raw)',
    category: 'Protein',
    prepState: 'raw',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g raw',
    calories: 120,
    protein: 22.5,
    carbs: 0,
    fat: 2.6,
  },
  {
    id: 'chicken_breast_cooked',
    name: 'Chicken Breast (Cooked / Grilled)',
    category: 'Protein',
    prepState: 'cooked',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g cooked',
    calories: 165,
    protein: 31.0,
    carbs: 0,
    fat: 3.6,
  },
  {
    id: 'chicken_thigh_raw',
    name: 'Chicken Thigh (Raw, Skinless)',
    category: 'Protein',
    prepState: 'raw',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g raw',
    calories: 121,
    protein: 19.7,
    carbs: 0,
    fat: 4.1,
  },
  {
    id: 'chicken_thigh_cooked',
    name: 'Chicken Thigh (Cooked, Skinless)',
    category: 'Protein',
    prepState: 'cooked',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g cooked',
    calories: 179,
    protein: 24.8,
    carbs: 0,
    fat: 8.2,
  },
  {
    id: 'paneer',
    name: 'Paneer (Full-Fat / Regular)',
    category: 'Dairy',
    prepState: 'ready',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g',
    calories: 265,
    protein: 18.3,
    carbs: 3.6,
    fat: 20.8,
  },
  {
    id: 'paneer_low_fat',
    name: 'Paneer (Low-Fat / Skim)',
    category: 'Dairy',
    prepState: 'ready',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g (~low-fat)',
    calories: 175,
    protein: 21.0,
    carbs: 4.5,
    fat: 8.0,
  },
  {
    id: 'tofu',
    name: 'Tofu (Firm)',
    category: 'Protein',
    prepState: 'ready',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g',
    calories: 76,
    protein: 8.1,
    carbs: 1.9,
    fat: 4.8,
  },
  {
    id: 'soya_chunks_dry',
    name: 'Soya Chunks (Dry)',
    category: 'Protein',
    prepState: 'dry',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g dry',
    calories: 345,
    protein: 52.0,
    carbs: 33.0,
    fat: 0.5,
  },
  {
    id: 'soya_chunks_cooked',
    name: 'Soya Chunks (Boiled / Hydrated)',
    category: 'Protein',
    prepState: 'cooked',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g boiled',
    calories: 115,
    protein: 17.3,
    carbs: 11.0,
    fat: 0.2,
  },
  {
    id: 'whey_protein',
    name: 'Whey Protein Powder',
    category: 'Supplements',
    prepState: 'dry',
    servingUnit: 'scoop',
    referenceQuantity: 1,
    servingLabel: '1 scoop (30g)',
    calories: 120,
    protein: 24.0,
    carbs: 3.0,
    fat: 1.5,
  },

  // ── DAIRY ──
  {
    id: 'milk_toned',
    name: 'Milk (Toned)',
    category: 'Dairy',
    prepState: 'ready',
    servingUnit: 'ml',
    referenceQuantity: 100,
    servingLabel: '100 ml',
    calories: 60,
    protein: 3.1,
    carbs: 4.8,
    fat: 3.1,
  },
  {
    id: 'milk_full_cream',
    name: 'Milk (Full Cream)',
    category: 'Dairy',
    prepState: 'ready',
    servingUnit: 'ml',
    referenceQuantity: 100,
    servingLabel: '100 ml',
    calories: 87,
    protein: 3.2,
    carbs: 4.7,
    fat: 6.0,
  },
  {
    id: 'greek_yogurt',
    name: 'Greek Yogurt (Plain)',
    category: 'Dairy',
    prepState: 'ready',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g',
    calories: 73,
    protein: 9.9,
    carbs: 3.9,
    fat: 1.9,
  },
  {
    id: 'curd_dahi',
    name: 'Curd / Dahi (Whole Milk)',
    category: 'Dairy',
    prepState: 'ready',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g',
    calories: 60,
    protein: 3.1,
    carbs: 4.0,
    fat: 3.3,
  },
  {
    id: 'curd_low_fat',
    name: 'Curd / Dahi (Low-Fat)',
    category: 'Dairy',
    prepState: 'ready',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g (low-fat)',
    calories: 45,
    protein: 3.5,
    carbs: 4.7,
    fat: 1.2,
  },
  {
    id: 'curd_katori',
    name: 'Curd / Dahi (1 Katori / Bowl)',
    category: 'Dairy',
    prepState: 'ready',
    servingUnit: 'serving',
    referenceQuantity: 1,
    servingLabel: '1 bowl (~120g · ~Est.)',
    calories: 72,
    protein: 3.7,
    carbs: 4.8,
    fat: 4.0,
    isEstimatedRecipe: true,
  },

  // ── LEGUMES ──
  {
    id: 'dal_raw',
    name: 'Dal (Toor / Moong, Raw Dry)',
    category: 'Legumes',
    prepState: 'dry',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g dry',
    calories: 343,
    protein: 22.3,
    carbs: 62.8,
    fat: 1.5,
  },
  {
    id: 'dal_cooked',
    name: 'Dal (Cooked, Standard)',
    category: 'Legumes',
    prepState: 'cooked',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g cooked',
    calories: 105,
    protein: 6.8,
    carbs: 18.0,
    fat: 0.6,
  },
  {
    id: 'rajma_raw',
    name: 'Rajma / Kidney Beans (Raw Dry)',
    category: 'Legumes',
    prepState: 'dry',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g dry',
    calories: 333,
    protein: 23.6,
    carbs: 60.0,
    fat: 0.8,
  },
  {
    id: 'rajma_cooked',
    name: 'Rajma / Kidney Beans (Cooked)',
    category: 'Legumes',
    prepState: 'cooked',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g cooked',
    calories: 127,
    protein: 8.7,
    carbs: 22.8,
    fat: 0.5,
  },
  {
    id: 'chana_raw',
    name: 'Chana / Chickpeas (Raw Dry)',
    category: 'Legumes',
    prepState: 'dry',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g dry',
    calories: 364,
    protein: 19.3,
    carbs: 60.6,
    fat: 6.0,
  },
  {
    id: 'chana_cooked',
    name: 'Chana / Chickpeas (Boiled / Cooked)',
    category: 'Legumes',
    prepState: 'cooked',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g cooked',
    calories: 164,
    protein: 8.9,
    carbs: 27.4,
    fat: 2.6,
  },
  {
    id: 'sprouts_raw',
    name: 'Moong Sprouts (Raw)',
    category: 'Legumes',
    prepState: 'raw',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g raw',
    calories: 30,
    protein: 3.0,
    carbs: 5.9,
    fat: 0.2,
  },

  // ── GRAINS & CARBOHYDRATE SOURCES ──
  {
    id: 'white_rice_raw',
    name: 'White Rice (Raw)',
    category: 'Grains',
    prepState: 'raw',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g raw',
    calories: 356,
    protein: 6.8,
    carbs: 78.2,
    fat: 0.5,
  },
  {
    id: 'white_rice_cooked',
    name: 'White Rice (Cooked)',
    category: 'Grains',
    prepState: 'cooked',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g cooked',
    calories: 130,
    protein: 2.7,
    carbs: 28.2,
    fat: 0.3,
  },
  {
    id: 'brown_rice_raw',
    name: 'Brown Rice (Raw)',
    category: 'Grains',
    prepState: 'raw',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g raw',
    calories: 367,
    protein: 7.5,
    carbs: 76.2,
    fat: 3.2,
  },
  {
    id: 'brown_rice_cooked',
    name: 'Brown Rice (Cooked)',
    category: 'Grains',
    prepState: 'cooked',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g cooked',
    calories: 112,
    protein: 2.3,
    carbs: 23.5,
    fat: 0.8,
  },
  {
    id: 'roti',
    name: 'Roti / Chapati (Whole Wheat)',
    category: 'Grains',
    prepState: 'cooked',
    servingUnit: 'piece',
    referenceQuantity: 1,
    servingLabel: '1 piece (~35g)',
    calories: 104,
    protein: 3.1,
    carbs: 21.0,
    fat: 0.9,
  },
  {
    id: 'whole_wheat_bread',
    name: 'Whole Wheat Bread',
    category: 'Grains',
    prepState: 'ready',
    servingUnit: 'piece',
    referenceQuantity: 1,
    servingLabel: '1 slice (~28g)',
    calories: 70,
    protein: 3.5,
    carbs: 12.0,
    fat: 1.0,
  },
  {
    id: 'oats_dry',
    name: 'Rolled Oats (Dry)',
    category: 'Grains',
    prepState: 'dry',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g dry',
    calories: 389,
    protein: 16.9,
    carbs: 66.3,
    fat: 6.9,
  },
  {
    id: 'poha_dry',
    name: 'Poha / Flattened Rice (Dry)',
    category: 'Grains',
    prepState: 'dry',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g dry',
    calories: 346,
    protein: 6.6,
    carbs: 77.3,
    fat: 1.2,
  },
  {
    id: 'poha_cooked',
    name: 'Poha (Cooked)',
    category: 'Grains',
    prepState: 'cooked',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g cooked',
    calories: 130,
    protein: 2.5,
    carbs: 28.0,
    fat: 1.0,
  },
  {
    id: 'upma_cooked',
    name: 'Upma (Sooji, Cooked)',
    category: 'Grains',
    prepState: 'cooked',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g cooked',
    calories: 135,
    protein: 3.5,
    carbs: 23.0,
    fat: 3.2,
  },

  // ── VEGETABLES & TUBERS ──
  {
    id: 'potato_raw',
    name: 'Potato (Raw)',
    category: 'Vegetables',
    prepState: 'raw',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g raw',
    calories: 77,
    protein: 2.0,
    carbs: 17.5,
    fat: 0.1,
  },
  {
    id: 'potato_boiled',
    name: 'Potato (Boiled)',
    category: 'Vegetables',
    prepState: 'cooked',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g boiled',
    calories: 87,
    protein: 1.9,
    carbs: 20.1,
    fat: 0.1,
  },
  {
    id: 'sweet_potato_boiled',
    name: 'Sweet Potato (Boiled)',
    category: 'Vegetables',
    prepState: 'cooked',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g boiled',
    calories: 76,
    protein: 1.4,
    carbs: 17.7,
    fat: 0.1,
  },
  {
    id: 'mixed_vegetables',
    name: 'Mixed Vegetables (Cooked)',
    category: 'Vegetables',
    prepState: 'cooked',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g cooked',
    calories: 65,
    protein: 2.5,
    carbs: 11.0,
    fat: 1.2,
  },
  {
    id: 'cucumber_raw',
    name: 'Cucumber (Raw)',
    category: 'Vegetables',
    prepState: 'raw',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g raw',
    calories: 15,
    protein: 0.7,
    carbs: 3.6,
    fat: 0.1,
  },
  {
    id: 'tomato_raw',
    name: 'Tomato (Raw)',
    category: 'Vegetables',
    prepState: 'raw',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g raw',
    calories: 18,
    protein: 0.9,
    carbs: 3.9,
    fat: 0.2,
  },
  {
    id: 'onion_raw',
    name: 'Onion (Raw)',
    category: 'Vegetables',
    prepState: 'raw',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g raw',
    calories: 40,
    protein: 1.1,
    carbs: 9.3,
    fat: 0.1,
  },
  {
    id: 'spinach_raw',
    name: 'Spinach / Palak (Raw)',
    category: 'Vegetables',
    prepState: 'raw',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g raw',
    calories: 23,
    protein: 2.9,
    carbs: 3.6,
    fat: 0.4,
  },

  // ── FRUITS ──
  {
    id: 'banana',
    name: 'Banana (Medium)',
    category: 'Fruits',
    prepState: 'raw',
    servingUnit: 'piece',
    referenceQuantity: 1,
    servingLabel: '1 piece (~118g)',
    calories: 105,
    protein: 1.3,
    carbs: 27.0,
    fat: 0.4,
  },
  {
    id: 'apple',
    name: 'Apple (Medium)',
    category: 'Fruits',
    prepState: 'raw',
    servingUnit: 'piece',
    referenceQuantity: 1,
    servingLabel: '1 piece (~180g)',
    calories: 95,
    protein: 0.5,
    carbs: 25.1,
    fat: 0.3,
  },
  {
    id: 'seasonal_fruit',
    name: 'Seasonal Fruit (Papaya / Guava / Mango)',
    category: 'Fruits',
    prepState: 'raw',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g fresh',
    calories: 55,
    protein: 0.8,
    carbs: 13.5,
    fat: 0.3,
  },

  // ── NUTS AND SEEDS ──
  {
    id: 'peanut_butter',
    name: 'Peanut Butter (Natural)',
    category: 'Nuts and Seeds',
    prepState: 'ready',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g',
    calories: 588,
    protein: 25.1,
    carbs: 20.0,
    fat: 50.4,
  },
  {
    id: 'almonds',
    name: 'Almonds',
    category: 'Nuts and Seeds',
    prepState: 'raw',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g',
    calories: 579,
    protein: 21.2,
    carbs: 21.6,
    fat: 49.9,
  },
  {
    id: 'walnuts',
    name: 'Walnuts',
    category: 'Nuts and Seeds',
    prepState: 'raw',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g',
    calories: 654,
    protein: 15.2,
    carbs: 13.7,
    fat: 65.2,
  },
  {
    id: 'cashews',
    name: 'Cashews',
    category: 'Nuts and Seeds',
    prepState: 'raw',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g',
    calories: 553,
    protein: 18.2,
    carbs: 30.2,
    fat: 43.9,
  },
  {
    id: 'peanuts_roasted',
    name: 'Peanuts (Roasted)',
    category: 'Nuts and Seeds',
    prepState: 'cooked',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g roasted',
    calories: 585,
    protein: 23.7,
    carbs: 21.5,
    fat: 49.7,
  },

  // ── FATS / OTHER ──
  {
    id: 'ghee',
    name: 'Desi Ghee',
    category: 'Other',
    prepState: 'ready',
    servingUnit: 'g',
    referenceQuantity: 100,
    servingLabel: '100 g',
    calories: 900,
    protein: 0,
    carbs: 0,
    fat: 100.0,
  },
  {
    id: 'olive_oil',
    name: 'Olive Oil',
    category: 'Other',
    prepState: 'ready',
    servingUnit: 'ml',
    referenceQuantity: 100,
    servingLabel: '100 ml',
    calories: 884,
    protein: 0,
    carbs: 0,
    fat: 100.0,
  },

  // ── MESS & HOUSEHOLD SERVING ESTIMATES (RECIPE & OIL VARY) ──
  {
    id: 'dal_bowl_mess',
    name: 'Dal (Cooked · 1 Katori / Bowl Est.)',
    category: 'Legumes',
    prepState: 'cooked',
    servingUnit: 'serving',
    referenceQuantity: 1,
    servingLabel: '1 bowl (~180g · ~Est., oil varies)',
    calories: 195,
    protein: 11.5,
    carbs: 28.0,
    fat: 3.5,
    isEstimatedRecipe: true,
  },
  {
    id: 'rice_bowl_mess',
    name: 'White Rice (Cooked · 1 Bowl Est.)',
    category: 'Grains',
    prepState: 'cooked',
    servingUnit: 'serving',
    referenceQuantity: 1,
    servingLabel: '1 bowl (~150g · ~Est.)',
    calories: 195,
    protein: 4.1,
    carbs: 42.3,
    fat: 0.5,
    isEstimatedRecipe: true,
  },
  {
    id: 'paneer_sabzi_mess',
    name: 'Paneer Sabzi / Gravy (1 Bowl Est.)',
    category: 'Protein',
    prepState: 'cooked',
    servingUnit: 'serving',
    referenceQuantity: 1,
    servingLabel: '1 bowl (~180g · ~Est., gravy/oil varies)',
    calories: 320,
    protein: 14.0,
    carbs: 11.0,
    fat: 24.5,
    isEstimatedRecipe: true,
  },
  {
    id: 'mixed_veg_bowl_mess',
    name: 'Mixed Veg Sabzi (1 Bowl Est.)',
    category: 'Vegetables',
    prepState: 'cooked',
    servingUnit: 'serving',
    referenceQuantity: 1,
    servingLabel: '1 bowl (~150g · ~Est., oil varies)',
    calories: 135,
    protein: 3.8,
    carbs: 16.5,
    fat: 5.5,
    isEstimatedRecipe: true,
  },
  {
    id: 'khichdi_cooked',
    name: 'Moong Dal Khichdi (1 Bowl Est.)',
    category: 'Grains',
    prepState: 'cooked',
    servingUnit: 'serving',
    referenceQuantity: 1,
    servingLabel: '1 bowl (~200g · ~Est., ghee varies)',
    calories: 230,
    protein: 8.2,
    carbs: 38.0,
    fat: 4.5,
    isEstimatedRecipe: true,
  },
  {
    id: 'fresh_salad',
    name: 'Fresh Veg Salad (Cucumber/Tomato/Onion)',
    category: 'Vegetables',
    prepState: 'raw',
    servingUnit: 'serving',
    referenceQuantity: 1,
    servingLabel: '1 plate (~100g)',
    calories: 22,
    protein: 0.9,
    carbs: 4.8,
    fat: 0.2,
    isEstimatedRecipe: true,
  },
  {
    id: 'poha_plate',
    name: 'Poha (Cooked · 1 Plate Est.)',
    category: 'Grains',
    prepState: 'cooked',
    servingUnit: 'serving',
    referenceQuantity: 1,
    servingLabel: '1 plate (~200g · ~Est., peanuts/oil vary)',
    calories: 265,
    protein: 5.2,
    carbs: 49.0,
    fat: 5.0,
    isEstimatedRecipe: true,
  },
  {
    id: 'upma_plate',
    name: 'Upma (Cooked · 1 Plate Est.)',
    category: 'Grains',
    prepState: 'cooked',
    servingUnit: 'serving',
    referenceQuantity: 1,
    servingLabel: '1 plate (~200g · ~Est., oil varies)',
    calories: 270,
    protein: 7.0,
    carbs: 44.0,
    fat: 6.8,
    isEstimatedRecipe: true,
  },
];

const REFERENCE_UPDATED_DATE = '2026-12-17';

const INDIAN_STAPLE_IDS = new Set([
  'paneer',
  'paneer_low_fat',
  'soya_chunks_dry',
  'soya_chunks_cooked',
  'milk_toned',
  'milk_full_cream',
  'curd_dahi',
  'curd_low_fat',
  'dal_raw',
  'dal_cooked',
  'rajma_raw',
  'rajma_cooked',
  'chana_raw',
  'chana_cooked',
  'sprouts_raw',
  'white_rice_raw',
  'white_rice_cooked',
  'brown_rice_raw',
  'brown_rice_cooked',
  'roti',
  'poha_dry',
  'poha_cooked',
  'upma_cooked',
  'ghee',
  'seasonal_fruit',
]);

const PACKAGED_REFERENCE_IDS = new Set([
  'whey_protein',
  'whole_wheat_bread',
  'milk_toned',
  'milk_full_cream',
  'greek_yogurt',
  'peanut_butter',
  'olive_oil',
]);

const VARIABLE_ESTIMATE_IDS = new Set([
  'roti',
  'dal_cooked',
  'poha_cooked',
  'upma_cooked',
  'mixed_vegetables',
  'seasonal_fruit',
  'paneer_low_fat',
  'whole_egg',
  'banana',
  'apple',
]);

export const INDIAN_FOODS_DB: FoodItem[] = RAW_INDIAN_FOODS.map((f) => {
  const isEst = Boolean(f.isEstimated ?? f.isEstimatedRecipe ?? VARIABLE_ESTIMATE_IDS.has(f.id));
  const prepMethod: PreparationMethod =
    f.preparationMethod ??
    (f.id === 'soya_chunks_cooked'
      ? 'hydrated'
      : PACKAGED_REFERENCE_IDS.has(f.id)
      ? 'packaged'
      : f.prepState);
  const src =
    f.source ??
    (f.isEstimatedRecipe
      ? 'IFCT / Mess Estimate'
      : INDIAN_STAPLE_IDS.has(f.id)
      ? 'IFCT'
      : 'USDA');

  return {
    ...f,
    source: src,
    isEstimated: isEst,
    isEstimatedRecipe: f.isEstimatedRecipe ?? isEst,
    preparationMethod: prepMethod,
    referenceServing: f.servingLabel,
    lastUpdated: REFERENCE_UPDATED_DATE,
  };
});

/**
 * Pure proportional macro calculator.
 * For 100g/100ml foods: nutrient * quantity / 100.
 * For any unit: nutrient * quantity / referenceQuantity.
 */
export function calculateFoodMacros(food: FoodItem, quantity: number): MacroTotals {
  const safeQty = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
  const refQty =
    Number.isFinite(food.referenceQuantity) && food.referenceQuantity > 0
      ? food.referenceQuantity
      : 100;
  const factor = safeQty / refQty;

  return {
    calories: Math.round(food.calories * factor),
    protein: r1(food.protein * factor),
    carbs: r1(food.carbs * factor),
    fat: r1(food.fat * factor),
  };
}

/**
 * Sums macros across all foods in a meal/calculator list.
 */
export function calculateMealTotals(entries: CalculatorEntry[]): MacroTotals {
  let calories = 0;
  let protein = 0;
  let carbs = 0;
  let fat = 0;

  for (const entry of entries) {
    const m = calculateFoodMacros(entry.food, entry.quantity);
    calories += m.calories;
    protein += m.protein;
    carbs += m.carbs;
    fat += m.fat;
  }

  return {
    calories: Math.round(calories),
    protein: r1(protein),
    carbs: r1(carbs),
    fat: r1(fat),
  };
}

/**
 * Additive daily log helper (never overwrites existing meals).
 */
export function addNutritionTotals(
  current: MacroTotals,
  addition: MacroTotals
): MacroTotals {
  return {
    calories: Math.max(0, Math.round((current.calories || 0) + addition.calories)),
    protein: Math.max(0, r1((current.protein || 0) + addition.protein)),
    carbs: Math.max(0, r1((current.carbs || 0) + addition.carbs)),
    fat: Math.max(0, r1((current.fat || 0) + addition.fat)),
  };
}

export function normalizeFoodKey(name: string, prepState: PrepState = 'ready'): string {
  return `${name.trim().toLowerCase().replace(/\s+/g, ' ')}::${prepState}`;
}

export function validateCustomFoodInput(input: CustomFoodInput): {
  valid: boolean;
  error?: string;
} {
  if (!input.name || !input.name.trim()) {
    return { valid: false, error: 'Food name is required.' };
  }
  if (!Number.isFinite(input.referenceQuantity) || input.referenceQuantity <= 0) {
    return { valid: false, error: 'Reference quantity must be greater than 0.' };
  }
  const fields: Array<[string, number]> = [
    ['Calories', input.calories],
    ['Protein', input.protein],
    ['Carbohydrates', input.carbs],
    ['Fat', input.fat],
  ];
  for (const [label, val] of fields) {
    if (!Number.isFinite(val) || val < 0) {
      return { valid: false, error: `${label} cannot be negative or invalid.` };
    }
  }
  return { valid: true };
}

export function buildCustomFoodItem(
  input: CustomFoodInput,
  id: string
): FoodItem {
  const prepState: PrepState = input.prepState ?? 'ready';
  const refQty = Number(input.referenceQuantity);
  const unitLabel = `${refQty} ${input.servingUnit}`;

  return {
    id,
    name: input.name.trim(),
    category: input.category,
    prepState,
    servingUnit: input.servingUnit,
    referenceQuantity: refQty,
    servingLabel: unitLabel,
    calories: Number(input.calories),
    protein: Number(input.protein),
    carbs: Number(input.carbs),
    fat: Number(input.fat),
    source: input.source?.trim() || 'Custom Label',
    isEstimated: input.isEstimated ?? false,
    isEstimatedRecipe: input.isEstimated ?? false,
    preparationMethod: input.preparationMethod ?? prepState,
    referenceServing: unitLabel,
    lastUpdated: new Date().toISOString().slice(0, 10),
    isCustom: true,
  };
}

export function filterFoods(
  foods: FoodItem[],
  query: string,
  category: FoodCategory | 'All' = 'All'
): FoodItem[] {
  const q = query.trim().toLowerCase();
  return foods.filter((f) => {
    const matchesCategory = category === 'All' || f.category === category;
    const matchesSearch =
      !q ||
      f.name.toLowerCase().includes(q) ||
      f.category.toLowerCase().includes(q) ||
      f.prepState.toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });
}

export function getDefaultQuantityForFood(food: FoodItem): number {
  if (food.servingUnit === 'g' || food.servingUnit === 'ml') {
    return food.referenceQuantity;
  }
  return 1;
}

export function getQuantityStepForFood(food: FoodItem): number {
  if (food.servingUnit === 'g' || food.servingUnit === 'ml') {
    if (food.category === 'Nuts and Seeds' || food.category === 'Other') return 10;
    return 25;
  }
  return 0.5;
}
