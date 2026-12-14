import { formatPriceRange } from '../../utils/format.js';
import { bucketToRange, isBucketActive } from './filters.js';

function Section({ title, onClear, children }) {
  return (
    <section className="border-b py-4 first:pt-0">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        {onClear && (
          <button type="button" onClick={onClear} className="text-xs text-blue-600 hover:underline">
            Clear
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

// Facet counts come from the API with disjunctive faceting: each facet ignores
// its own filter, so ticking Dell still shows HP and Lenovo with their counts.
export default function FilterSidebar({ facets, filters, onChange }) {
  const selected = new Set(filters.brands);
  // A selected brand can drop out of the facet list when another filter
  // excludes all its products; keep it visible (count 0) so it can be unticked.
  const brands = [...(facets?.brands ?? [])];
  for (const b of filters.brands) {
    if (!brands.some((x) => x.value === b)) brands.push({ value: b, count: 0 });
  }

  function toggleBrand(value) {
    const next = selected.has(value)
      ? filters.brands.filter((b) => b !== value)
      : [...filters.brands, value];
    onChange({ brand: next });
  }

  const priceActive = filters.minPrice != null || filters.maxPrice != null;

  return (
    <aside aria-label="Filters" className="text-sm">
      <Section
        title="Brand"
        onClear={filters.brands.length ? () => onChange({ brand: null }) : null}
      >
        <ul className="space-y-1.5">
          {brands.map((b) => (
            <li key={b.value}>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={selected.has(b.value)}
                  onChange={() => toggleBrand(b.value)}
                  className="h-4 w-4 accent-gray-900"
                />
                <span className="flex-1">{b.value}</span>
                <span className="text-xs text-gray-500">{b.count}</span>
              </label>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title="Price"
        onClear={priceActive ? () => onChange({ minPrice: null, maxPrice: null }) : null}
      >
        <ul className="space-y-1.5">
          {(facets?.priceBuckets ?? []).map((bucket) => {
            const active = isBucketActive(filters, bucket);
            return (
              <li key={bucket.min}>
                <label
                  className={`flex items-center gap-2 ${bucket.count === 0 && !active ? 'text-gray-400' : 'cursor-pointer'}`}
                >
                  <input
                    type="radio"
                    name="price"
                    checked={active}
                    disabled={bucket.count === 0 && !active}
                    onChange={() => onChange(bucketToRange(bucket))}
                    className="h-4 w-4 accent-gray-900"
                  />
                  <span className="flex-1">{formatPriceRange(bucket.min, bucket.max)}</span>
                  <span className="text-xs text-gray-500">{bucket.count}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section
        title="Customer rating"
        onClear={filters.minRating != null ? () => onChange({ minRating: null }) : null}
      >
        <ul className="space-y-1.5">
          {(facets?.ratings ?? []).map((r) => (
            <li key={r.min}>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="rating"
                  checked={filters.minRating === r.min}
                  onChange={() => onChange({ minRating: r.min })}
                  className="h-4 w-4 accent-gray-900"
                />
                <span className="flex-1">{r.min}★ & above</span>
                <span className="text-xs text-gray-500">{r.count}</span>
              </label>
            </li>
          ))}
        </ul>
      </Section>
    </aside>
  );
}
