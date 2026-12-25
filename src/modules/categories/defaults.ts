import type { CategoryColor, CategoryIcon, CategoryKind } from "./types";

type Default = { kind: CategoryKind; name: string; icon: CategoryIcon; color: CategoryColor };

const expense = (name: string, icon: CategoryIcon, color: CategoryColor): Default => ({
  kind: "expense",
  name,
  icon,
  color,
});
const income = (name: string, icon: CategoryIcon, color: CategoryColor): Default => ({
  ...expense(name, icon, color),
  kind: "income",
});

/**
 * The starter set for a new vault. They are ordinary categories once created: the user can change
 * or delete them. Kept flat so that any one can be deleted on its own.
 */
export const DEFAULT_CATEGORIES: readonly Default[] = [
  expense("Food", "utensils", "orange"),
  expense("Groceries", "shopping-cart", "green"),
  expense("Transport", "bus", "blue"),
  expense("House rent", "house", "indigo"),
  expense("Utilities", "zap", "amber"),
  expense("Internet & mobile", "smartphone", "teal"),
  expense("Health", "heart-pulse", "red"),
  expense("Education", "graduation-cap", "purple"),
  expense("Shopping", "shopping-bag", "pink"),
  expense("Entertainment", "film", "purple"),
  expense("Family", "hand-heart", "pink"),
  expense("Gifts & donations", "gift", "red"),
  expense("Other expenses", "tag", "gray"),
  income("Salary", "briefcase", "green"),
  income("Business", "banknote", "teal"),
  income("Freelance", "laptop", "blue"),
  income("Investment returns", "trending-up", "indigo"),
  income("Gifts received", "gift", "pink"),
  income("Other income", "tag", "gray"),
];
