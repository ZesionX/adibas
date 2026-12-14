import { Link } from 'react-router';
import { useCatalogConfig } from '../../hooks/useCatalogConfig.js';
import { ErrorState } from '../../components/states.jsx';

export default function HomePage() {
  const { data, isPending, isError, refetch } = useCatalogConfig();

  return (
    <div>
      <section className="mb-8 rounded-xl bg-gray-900 px-8 py-10 text-white">
        <h1 className="text-3xl font-bold">Shop by category</h1>
        <p className="mt-2 text-gray-300">50,000 products across 12 categories.</p>
      </section>

      {isError && <ErrorState message="Could not load categories." onRetry={refetch} />}

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {isPending &&
          Array.from({ length: 12 }, (_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-lg bg-gray-200" />
          ))}
        {data?.categories.map((c) => (
          <Link
            key={c.slug}
            to={`/c/${c.slug}`}
            className="group rounded-lg border bg-white p-5 transition hover:border-gray-900 hover:shadow-sm"
          >
            <h2 className="font-semibold group-hover:underline">{c.name}</h2>
            <p className="mt-1 line-clamp-2 text-sm text-gray-500">
              {c.brands.slice(0, 4).join(', ')}
              {c.brands.length > 4 && ' and more'}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
