/** `decimals` is the number of minor-unit digits. Must match the seeded `currencies` table. */
export const CURRENCIES = {
  BDT: { name: "Bangladeshi Taka", symbol: "৳", decimals: 2 },
  INR: { name: "Indian Rupee", symbol: "₹", decimals: 2 },
  LKR: { name: "Sri Lankan Rupee", symbol: "Rs", decimals: 2 },
  NPR: { name: "Nepalese Rupee", symbol: "Rs", decimals: 2 },
  USD: { name: "US Dollar", symbol: "$", decimals: 2 },
  GBP: { name: "British Pound", symbol: "£", decimals: 2 },
  EUR: { name: "Euro", symbol: "€", decimals: 2 },
  THB: { name: "Thai Baht", symbol: "฿", decimals: 2 },
  AED: { name: "UAE Dirham", symbol: "AED", decimals: 2 },
  SAR: { name: "Saudi Riyal", symbol: "SAR", decimals: 2 },
  QAR: { name: "Qatari Riyal", symbol: "QAR", decimals: 2 },
  OMR: { name: "Omani Rial", symbol: "OMR", decimals: 3 },
  KWD: { name: "Kuwaiti Dinar", symbol: "KWD", decimals: 3 },
  MYR: { name: "Malaysian Ringgit", symbol: "RM", decimals: 2 },
  SGD: { name: "Singapore Dollar", symbol: "$", decimals: 2 },
  AUD: { name: "Australian Dollar", symbol: "$", decimals: 2 },
  CAD: { name: "Canadian Dollar", symbol: "$", decimals: 2 },
  CHF: { name: "Swiss Franc", symbol: "CHF", decimals: 2 },
  JPY: { name: "Japanese Yen", symbol: "¥", decimals: 0 },
  CNY: { name: "Chinese Yuan", symbol: "¥", decimals: 2 },
} as const;

export type CurrencyCode = keyof typeof CURRENCIES;

export const CURRENCY_CODES = Object.keys(CURRENCIES) as [CurrencyCode, ...CurrencyCode[]];
export const DEFAULT_CURRENCY: CurrencyCode = "BDT";

export function isCurrencyCode(value: string): value is CurrencyCode {
  return Object.hasOwn(CURRENCIES, value);
}

/** For dropdowns: "BDT: Bangladeshi Taka". */
export const CURRENCY_OPTIONS = CURRENCY_CODES.map((code) => ({
  value: code,
  label: `${code}: ${CURRENCIES[code].name}`,
}));
