import { useParams, useSearchParams, Link } from 'react-router';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { catalogApi } from '../../api/endpoints.js';
import { errorMessage } from '../../api/client.js';
import { useCatalogConfig } from '../../hooks/useCatalogConfig.js';
import { ErrorState, EmptyState } from '../../components/states.jsx';
import Pagination from '../../components/Pagination.jsx';
import FilterSidebar from './FilterSidebar.jsx';
import { ProductCard, ProductCardSkeleton } from './ProductCard.jsx';
import { SORT_OPTIONS, readFilters, apiQueryString, withChanges } from './filters.js';

const MAX_PAGE = 50;

export default function CatalogPage() {
  const { category } = useParams();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const qs = apiQueryString(params);
  const { data: config } = useCatalogConfig();
  const categoryInfo = config?.categories.find((c) => c.slug === category);

  // Cached per URL: going back to a filter combination is instant.
  const { data, isPending, isError, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ['products', category, qs],
    queryFn: () => catalogApi.products(category, qs),
    placeholderData: keepPreviousData,
  });

  // Functional update: always apply changes to the latest URL, so two quick
  // changes in a row (e.g. rating then sort) never drop the first one.
  const update = (changes) => setParams((prev) => withChanges(prev, changes));
  const goToPage = (page) => {
    update({ page: page === 1 ? null : page });
    window.scrollTo({ top: 0 });
  };

  if (config && !categoryInfo) {
    return (
      <EmptyState title="Category not found">
        <Link to="/" className="text-blue-600 hover:underline">
          Browse all categories
        </Link>
      </EmptyState>
    );
  }

  const hasFilters =
    filters.brands.length ||
    filters.minPrice != null ||
    filters.maxPrice != null ||
    filters.minRating != null;
  const totalPages = data ? Math.min(MAX_PAGE, Math.ceil(data.total / data.pageSize)) : 0;

  return (
    <div>
      <nav className="mb-2 text-sm text-gray-500">
        <Link to="/" className="hover:underline">
          Home
        </Link>{' '}
        / {categoryInfo?.name ?? category}
      </nav>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{categoryInfo?.name ?? '…'}</h1>
          <p className="text-sm text-gray-600" aria-live="polite">
            {data ? `${data.total.toLocaleString('en-IN')} products` : ' '}
            {hasFilters ? (
              <button
                type="button"
                onClick={() => setParams(params.get('sort') ? { sort: params.get('sort') } : {})}
                className="ml-3 text-blue-600 hover:underline"
              >
                Clear all filters
              </button>
            ) : null}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          Sort by
          <select
            value={filters.sort}
            onChange={(e) =>
              update({ sort: e.target.value === 'rating_desc' ? null : e.target.value })
            }
            className="rounded-md border border-gray-300 bg-white px-2 py-1.5"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-6 md:grid-cols-[15rem_1fr]">
        <div className="rounded-lg border bg-white p-4 md:self-start">
          {data ? (
            <FilterSidebar facets={data.facets} filters={filters} onChange={update} />
          ) : (
            <div className="space-y-2">
              {Array.from({ length: 8 }, (_, i) => (
                <div key={i} className="h-4 animate-pulse rounded bg-gray-200" />
              ))}
            </div>
          )}
        </div>

        <div className="space-y-6">
          {isError && !data && (
            <ErrorState
              message={errorMessage(error, 'Could not load products.')}
              onRetry={refetch}
            />
          )}

          {isPending && (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 12 }, (_, i) => (
                <ProductCardSkeleton key={i} />
              ))}
            </div>
          )}

          {data && data.items.length === 0 && (
            <EmptyState title="No products match these filters">
              Try removing a filter or choosing a wider price range.
            </EmptyState>
          )}

          {data && data.items.length > 0 && (
            <div
              className={`grid grid-cols-2 gap-4 transition-opacity lg:grid-cols-3 xl:grid-cols-4 ${isPlaceholderData ? 'opacity-50' : ''}`}
            >
              {data.items.map((p) => (
                <ProductCard key={p._id} product={p} />
              ))}
            </div>
          )}

          {data && <Pagination page={filters.page} totalPages={totalPages} onPage={goToPage} />}
          {data && data.total > MAX_PAGE * data.pageSize && filters.page === MAX_PAGE && (
            <p className="text-center text-xs text-gray-500">
              Showing the first {MAX_PAGE} pages. Narrow the filters to see more.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
