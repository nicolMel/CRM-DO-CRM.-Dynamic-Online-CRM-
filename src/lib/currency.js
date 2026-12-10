// Deal currencies. A deal, its milestones and its billing statements are priced in PHP or USD;
// dashboards and totals convert everything to PHP at the current USD → PHP rate.
// Pure helpers; exports CURRENCIES, currencyOf, formatAmount, formatCode and toPhp.

/** Currencies a deal can be priced in. */
export const CURRENCIES = ['PHP', 'USD']

const formatters = {
  PHP: new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }),
  USD: new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
}
const plain = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** 'USD' for USD records; everything else (including older records with no currency) is PHP. */
export const currencyOf = record => (record?.currency === 'USD' ? 'USD' : 'PHP')

const numeric = value => {
  const number = Number(value ?? 0)
  return Number.isFinite(number) ? number : 0
}

/** ₱1,250.00 for PHP, "USD 1,250.00" for USD. */
export function formatAmount(value, currency = 'PHP') {
  return currency === 'USD' ? `USD ${formatters.USD.format(numeric(value))}` : formatters.PHP.format(numeric(value))
}

/** "PHP 1,250.00" / "USD 1,250.00": the currency-code style used on billing statements. */
export const formatCode = (value, currency = 'PHP') => `${currency === 'USD' ? 'USD' : 'PHP'} ${plain.format(numeric(value))}`

/** The amount in PHP. USD needs a rate; without one the USD figure is returned unchanged. */
export function toPhp(value, currency, rate) {
  const amount = numeric(value)
  if (currency !== 'USD') return amount
  return Number.isFinite(rate) && rate > 0 ? Math.round(amount * rate * 100) / 100 : amount
}
