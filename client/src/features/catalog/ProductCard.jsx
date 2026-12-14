import { Link } from 'react-router';
import Stars from '../../components/Stars.jsx';
import { formatPrice } from '../../utils/format.js';

export function ProductCard({ product }) {
  return (
    <Link
      to={`/p/${product.slug}`}
      className="group flex flex-col overflow-hidden rounded-lg border bg-white transition hover:shadow-md"
    >
      <div className="aspect-square bg-gray-100">
        <img
          src={product.images?.[0]}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
        />
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{product.brand}</p>
        <h3 className="line-clamp-2 text-sm font-medium group-hover:underline">{product.name}</h3>
        <Stars rating={product.rating} />
        <div className="mt-auto flex items-baseline justify-between pt-1">
          <span className="font-semibold">{formatPrice(product.price)}</span>
          {product.stock === 0 && <span className="text-xs text-red-600">Out of stock</span>}
        </div>
      </div>
    </Link>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border bg-white">
      <div className="aspect-square animate-pulse bg-gray-200" />
      <div className="space-y-2 p-3">
        <div className="h-3 w-1/3 animate-pulse rounded bg-gray-200" />
        <div className="h-4 w-full animate-pulse rounded bg-gray-200" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-gray-200" />
      </div>
    </div>
  );
}
