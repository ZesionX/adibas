import { useParams, Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { catalogApi } from '../../api/endpoints.js';
import { errorCode } from '../../api/client.js';
import { useCatalogConfig } from '../../hooks/useCatalogConfig.js';
import { ErrorState, EmptyState, PageLoader } from '../../components/states.jsx';
import Stars from '../../components/Stars.jsx';
import AddToCart from '../cart/AddToCart.jsx';
import { formatPrice } from '../../utils/format.js';

export default function ProductPage() {
  const { slug } = useParams();
  const { data: config } = useCatalogConfig();
  const {
    data: p,
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['product', slug],
    queryFn: () => catalogApi.product(slug),
  });

  if (isPending) return <PageLoader />;
  if (isError) {
    if (['NOT_FOUND', 'VALIDATION_ERROR'].includes(errorCode(error))) {
      return (
        <EmptyState title="Product not found">
          <Link to="/" className="text-blue-600 hover:underline">
            Back to the store
          </Link>
        </EmptyState>
      );
    }
    return <ErrorState message="Could not load this product." onRetry={refetch} />;
  }

  const categoryName = config?.categories.find((c) => c.slug === p.category)?.name ?? p.category;

  return (
    <div>
      <nav className="mb-4 text-sm text-gray-500">
        <Link to="/" className="hover:underline">
          Home
        </Link>{' '}
        /{' '}
        <Link to={`/c/${p.category}`} className="hover:underline">
          {categoryName}
        </Link>{' '}
        /{' '}
        <Link
          to={`/c/${p.category}?brand=${encodeURIComponent(p.brand)}`}
          className="hover:underline"
        >
          {p.brand}
        </Link>
      </nav>

      <div className="grid gap-8 md:grid-cols-2">
        <div className="aspect-square overflow-hidden rounded-xl border bg-gray-100">
          <img src={p.images?.[0]} alt={p.name} className="h-full w-full object-cover" />
        </div>

        <div className="space-y-4">
          <p className="text-sm font-medium uppercase tracking-wide text-gray-500">{p.brand}</p>
          <h1 className="text-2xl font-bold">{p.name}</h1>
          <div className="flex items-center gap-2">
            <Stars rating={p.rating} />
            <span className="text-sm text-gray-500">
              {p.numReviews.toLocaleString('en-IN')} ratings
            </span>
          </div>
          <p className="text-3xl font-semibold">{formatPrice(p.price)}</p>
          <p className={p.stock > 0 ? 'text-green-700' : 'text-red-600'}>
            {p.stock === 0 ? 'Out of stock' : p.stock <= 10 ? `Only ${p.stock} left` : 'In stock'}
          </p>

          <AddToCart product={p} />

          <dl className="grid grid-cols-[8rem_1fr] gap-y-1 border-t pt-4 text-sm">
            {p.attributes?.color && (
              <>
                <dt className="text-gray-500">Colour</dt>
                <dd className="capitalize">{p.attributes.color}</dd>
              </>
            )}
            {p.attributes?.size && (
              <>
                <dt className="text-gray-500">Size</dt>
                <dd>{p.attributes.size}</dd>
              </>
            )}
            <dt className="text-gray-500">Category</dt>
            <dd>{categoryName}</dd>
          </dl>
          <p className="border-t pt-4 leading-relaxed text-gray-700">{p.description}</p>
        </div>
      </div>
    </div>
  );
}
