const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

// Prices travel as integer paise; format only for display.
export function formatPrice(paise) {
  return inr.format(paise / 100);
}

export function formatPriceRange(min, max) {
  if (max == null) return `${formatPrice(min)} & above`;
  if (min === 0) return `Under ${formatPrice(max)}`;
  return `${formatPrice(min)} – ${formatPrice(max)}`;
}
