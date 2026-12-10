// ISO 4217 Multi-Currency Engine (Client & Server Safe)
// Handles 0-decimal (JPY/KRW), 2-decimal (TRY/EUR/USD/GBP), and 3-decimal (TND/KWD/BHD)
// minor unit conversions, Stripe card currency compatibility, and localized money formatting.

const ZERO_DECIMAL_CURRENCIES = new Set<string>([
  'BIF',
  'CLP',
  'DJF',
  'GNF',
  'ISK',
  'JPY',
  'KMF',
  'KRW',
  'MGA',
  'PYG',
  'RWF',
  'UGX',
  'VND',
  'VUV',
  'XAF',
  'XOF',
  'XPF',
]);

const THREE_DECIMAL_CURRENCIES = new Set<string>([
  'BHD',
  'IQD',
  'JOD',
  'KWD',
  'LYD',
  'OMR',
  'TND',
]);

// Currencies supported by standard Stripe card checkout
const STRIPE_CARD_SUPPORTED_CURRENCIES = new Set<string>([
  'AED',
  'AUD',
  'BGN',
  'BRL',
  'CAD',
  'CHF',
  'CLP',
  'COP',
  'CZK',
  'DKK',
  'EGP',
  'EUR',
  'GBP',
  'HKD',
  'HUF',
  'IDR',
  'ILS',
  'INR',
  'JPY',
  'KES',
  'KRW',
  'MAD',
  'MXN',
  'MYR',
  'NGN',
  'NOK',
  'NZD',
  'PEN',
  'PHP',
  'PLN',
  'QAR',
  'RON',
  'SAR',
  'SEK',
  'SGD',
  'THB',
  'TRY',
  'TWD',
  'USD',
  'VND',
  'ZAR',
]);

const CURRENCY_SYMBOLS: Record<string, string> = {
  TRY: '₺',
  EUR: '€',
  USD: '$',
  GBP: '£',
  JPY: '¥',
  KRW: '₩',
  INR: '₹',
  BRL: 'R$',
  PLN: 'zł',
  CHF: 'CHF',
  CAD: 'CA$',
  AUD: 'A$',
  TND: 'TND',
  AED: 'AED',
  SAR: 'SAR',
  QAR: 'QAR',
  EGP: 'EGP',
  MAD: 'MAD',
  KWD: 'KWD',
  JOD: 'JOD',
  SEK: 'kr',
  NOK: 'kr',
  DKK: 'kr',
};

export function normalizeCurrencyCode(currencyCode: string | null | undefined): string {
  const cleaned = (currencyCode || 'TRY').trim().toUpperCase();
  return cleaned.length >= 3 ? cleaned : 'TRY';
}

export function getCurrencyDecimalDigits(currencyCode: string | null | undefined): 0 | 2 | 3 {
  const code = normalizeCurrencyCode(currencyCode);
  if (ZERO_DECIMAL_CURRENCIES.has(code)) return 0;
  if (THREE_DECIMAL_CURRENCIES.has(code)) return 3;
  return 2;
}

/**
 * Convert major currency units into integer ISO minor units without floating-point drift.
 * Examples: toMinorUnits(20, 'EUR') === 2000, toMinorUnits(20, 'TND') === 20000, toMinorUnits(500, 'JPY') === 500.
 */
export function toMinorUnits(amountMajor: number, currencyCode: string = 'TRY'): number {
  if (!Number.isFinite(amountMajor) || amountMajor < 0) {
    throw new Error('Payment amount must be a non-negative finite number');
  }
  const decimals = getCurrencyDecimalDigits(currencyCode);
  const factor = 10 ** decimals;
  return Math.round((amountMajor + Number.EPSILON) * factor);
}

/**
 * Convert integer ISO minor units back to major currency units.
 */
export function fromMinorUnits(amountMinor: number, currencyCode: string = 'TRY'): number {
  const decimals = getCurrencyDecimalDigits(currencyCode);
  const factor = 10 ** decimals;
  return Math.round(amountMinor) / factor;
}

/**
 * Check whether online card processing via Stripe supports the specified ISO currency.
 * Non-Stripe currencies (e.g. TND) cleanly route customers to Cash on Delivery / Pickup.
 */
export function isStripeCardCurrencySupported(currencyCode: string | null | undefined): boolean {
  const code = normalizeCurrencyCode(currencyCode);
  return STRIPE_CARD_SUPPORTED_CURRENCIES.has(code);
}

export function getCurrencySymbol(currencyCode: string | null | undefined): string {
  const code = normalizeCurrencyCode(currencyCode);
  return CURRENCY_SYMBOLS[code] ?? code;
}

/**
 * Format a numeric monetary value cleanly using its ISO currency decimals & symbol.
 * Examples:
 * - formatMoney(150.5, 'TRY') -> '₺150.50'
 * - formatMoney(20, 'EUR')    -> '€20.00'
 * - formatMoney(500, 'JPY')   -> '¥500'
 * - formatMoney(20, 'TND')    -> '20.000 TND'
 */
export function formatMoney(
  amount: number,
  currencyCode: string = 'TRY',
  symbolOverride?: string
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const code = normalizeCurrencyCode(currencyCode);
  const decimals = getCurrencyDecimalDigits(code);
  const symbol = (symbolOverride || getCurrencySymbol(code)).trim();
  const formatted = safe.toFixed(decimals);

  if (symbol.length <= 1 || symbol === 'CA$' || symbol === 'A$' || symbol === 'R$') {
    return `${symbol}${formatted}`;
  }
  return `${formatted} ${symbol}`;
}
