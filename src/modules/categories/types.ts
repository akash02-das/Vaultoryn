export const CATEGORY_KINDS = ["income", "expense"] as const;
export type CategoryKind = (typeof CATEGORY_KINDS)[number];

/** Names of the icons a category can use (from the Lucide set). */
export const CATEGORY_ICONS = [
  "tag",
  "utensils",
  "shopping-cart",
  "shopping-bag",
  "house",
  "car",
  "bus",
  "plane",
  "fuel",
  "zap",
  "droplet",
  "wifi",
  "smartphone",
  "heart-pulse",
  "pill",
  "graduation-cap",
  "book-open",
  "film",
  "gamepad-2",
  "dumbbell",
  "shirt",
  "baby",
  "paw-print",
  "gift",
  "hand-heart",
  "briefcase",
  "laptop",
  "banknote",
  "piggy-bank",
  "trending-up",
  "receipt",
  "wrench",
] as const;

/** Colour names, not values: each theme picks shades with enough contrast. */
export const CATEGORY_COLORS = [
  "gray",
  "red",
  "orange",
  "amber",
  "green",
  "teal",
  "blue",
  "indigo",
  "purple",
  "pink",
] as const;

export type CategoryIcon = (typeof CATEGORY_ICONS)[number];
export type CategoryColor = (typeof CATEGORY_COLORS)[number];
