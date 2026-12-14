import { useSearchParams, Link } from 'react-router';
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { adminApi } from '../../api/endpoints.js';
import { errorMessage } from '../../api/client.js';
import { ErrorState, EmptyState, PageLoader } from '../../components/states.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Pagination from '../../components/Pagination.jsx';
import { formatPrice } from '../../utils/format.js';
import { formatDate } from '../../utils/date.js';

// Mirrors the server's allowed transitions; the server is the authority.
const NEXT = {
  placed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};
const STATUSES = ['placed', 'shipped', 'delivered', 'cancelled'];

export default function OrdersPage() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const page = Number(params.get('page') ?? 1);

  const { data, isPending, isError, refetch, isPlaceholderData } = useQuery({
    queryKey: ['admin', 'orders', status, page],
    queryFn: () => adminApi.orders({ status: status || undefined, page, pageSize: 20 }),
    placeholderData: keepPreviousData,
  });

  const change = useMutation({
    mutationFn: ({ id, to }) => adminApi.setOrderStatus(id, to),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'stats'] });
    },
  });

  function onChange(order, to) {
    if (to === 'cancelled' && !window.confirm('Cancel this order and return its items to stock?'))
      return;
    change.mutate({ id: order._id, to });
  }

  const setQuery = (changes) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(changes)) {
        if (v) next.set(k, String(v));
        else next.delete(k);
      }
      return next;
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Orders</h1>
        <label className="flex items-center gap-2 text-sm">
          Status
          <select
            value={status}
            onChange={(e) => setQuery({ status: e.target.value, page: null })}
            className="rounded-md border border-gray-300 bg-white px-2 py-1.5 capitalize"
          >
            <option value="">All</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
      </div>
      {change.isError && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {errorMessage(change.error, 'Status change failed')}
        </p>
      )}

      {isPending && <PageLoader />}
      {isError && <ErrorState message="Could not load orders." onRetry={refetch} />}
      {data && data.items.length === 0 && <EmptyState title="No orders" />}
      {data && data.items.length > 0 && (
        <div
          className={`overflow-x-auto rounded-lg border bg-white ${isPlaceholderData ? 'opacity-50' : ''}`}
        >
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-500">
              <tr>
                <th className="px-4 py-2 font-medium">Order</th>
                <th className="px-4 py-2 font-medium">Customer</th>
                <th className="px-4 py-2 font-medium">Placed</th>
                <th className="px-4 py-2 text-right font-medium">Items</th>
                <th className="px-4 py-2 text-right font-medium">Total</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.items.map((o) => (
                <tr key={o._id}>
                  <td className="px-4 py-2 font-mono">
                    <Link to={`/orders/${o._id}`} className="hover:underline">
                      #{o._id.slice(-8).toUpperCase()}
                    </Link>
                  </td>
                  <td className="px-4 py-2">
                    <div>{o.customer?.name ?? 'Deleted user'}</div>
                    <div className="text-xs text-gray-500">{o.customer?.email}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2">{formatDate(o.createdAt)}</td>
                  <td className="px-4 py-2 text-right">{o.items.reduce((n, i) => n + i.qty, 0)}</td>
                  <td className="px-4 py-2 text-right">{formatPrice(o.subtotal)}</td>
                  <td className="px-4 py-2">
                    <StatusBadge status={o.status} />
                  </td>
                  <td className="px-4 py-2">
                    {NEXT[o.status].length > 0 ? (
                      <select
                        aria-label={`Change status of order ${o._id.slice(-8).toUpperCase()}`}
                        value=""
                        disabled={change.isPending}
                        onChange={(e) => onChange(o, e.target.value)}
                        className="rounded-md border border-gray-300 bg-white px-2 py-1 capitalize"
                      >
                        <option value="">Move to…</option>
                        {NEXT[o.status].map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-xs text-gray-400">Final</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && (
        <Pagination
          page={page}
          totalPages={Math.ceil(data.total / data.pageSize)}
          onPage={(p) => setQuery({ page: p === 1 ? null : p })}
        />
      )}
    </div>
  );
}
