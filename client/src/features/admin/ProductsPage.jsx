import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { adminApi } from '../../api/endpoints.js';
import { errorMessage } from '../../api/client.js';
import { useDebouncedValue } from '../../hooks/useDebouncedValue.js';
import { ErrorState, EmptyState, PageLoader } from '../../components/states.jsx';
import Pagination from '../../components/Pagination.jsx';
import { formatPrice } from '../../utils/format.js';

const PAGE_SIZE = 20;

export default function ProductsPage() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') ?? 1);
  const [search, setSearch] = useState(params.get('q') ?? '');
  const q = useDebouncedValue(search.trim(), 300);

  // Keep the debounced search in the URL; a new search starts at page 1.
  useEffect(() => {
    setParams(
      (prev) => {
        if ((prev.get('q') ?? '') === q) return prev;
        const next = new URLSearchParams(prev);
        if (q) next.set('q', q);
        else next.delete('q');
        next.delete('page');
        return next;
      },
      { replace: true },
    );
  }, [q, setParams]);

  const { data, isPending, isError, refetch, isPlaceholderData } = useQuery({
    queryKey: ['admin', 'products', q, page],
    queryFn: () => adminApi.products({ q: q || undefined, page, pageSize: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  const remove = useMutation({
    mutationFn: adminApi.deleteProduct,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'products'] }),
  });

  function onDelete(p) {
    if (window.confirm(`Delete "${p.name}"? This cannot be undone.`)) remove.mutate(p._id);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Products</h1>
        <Link
          to="/admin/products/new"
          className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
        >
          New product
        </Link>
      </div>
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by name (prefix), e.g. Dell"
        aria-label="Search products by name"
        className="w-full max-w-sm rounded-md border border-gray-300 px-3 py-2 text-sm"
      />
      {remove.isError && (
        <p role="alert" className="text-sm text-red-600">
          {errorMessage(remove.error, 'Delete failed')}
        </p>
      )}

      {isPending && <PageLoader />}
      {isError && <ErrorState message="Could not load products." onRetry={refetch} />}
      {data && data.items.length === 0 && <EmptyState title="No products found" />}
      {data && data.items.length > 0 && (
        <div
          className={`overflow-x-auto rounded-lg border bg-white ${isPlaceholderData ? 'opacity-50' : ''}`}
        >
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-500">
              <tr>
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-4 py-2 font-medium">Category</th>
                <th className="px-4 py-2 font-medium">Brand</th>
                <th className="px-4 py-2 text-right font-medium">Price</th>
                <th className="px-4 py-2 text-right font-medium">Stock</th>
                <th className="px-4 py-2 text-right font-medium">Rating</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.items.map((p) => (
                <tr key={p._id}>
                  <td className="max-w-xs truncate px-4 py-2">
                    <Link to={`/p/${p.slug}`} className="hover:underline">
                      {p.name}
                    </Link>
                  </td>
                  <td className="px-4 py-2">{p.category}</td>
                  <td className="px-4 py-2">{p.brand}</td>
                  <td className="px-4 py-2 text-right">{formatPrice(p.price)}</td>
                  <td className={`px-4 py-2 text-right ${p.stock === 0 ? 'text-red-600' : ''}`}>
                    {p.stock}
                  </td>
                  <td className="px-4 py-2 text-right">{p.rating.toFixed(1)}</td>
                  <td className="whitespace-nowrap px-4 py-2 text-right">
                    <Link
                      to={`/admin/products/${p.slug}/edit`}
                      className="text-blue-600 hover:underline"
                    >
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => onDelete(p)}
                      disabled={remove.isPending}
                      className="ml-3 text-red-600 hover:underline"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && (
        <>
          <p className="text-xs text-gray-500">{data.total.toLocaleString('en-IN')} products</p>
          <Pagination
            page={page}
            totalPages={Math.ceil(data.total / data.pageSize)}
            onPage={(p) =>
              setParams((prev) => {
                const next = new URLSearchParams(prev);
                if (p === 1) next.delete('page');
                else next.set('page', String(p));
                return next;
              })
            }
          />
        </>
      )}
    </div>
  );
}
