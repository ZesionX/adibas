import { Link, useSearchParams } from 'react-router';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { ordersApi } from '../../api/endpoints.js';
import { EmptyState, ErrorState, PageLoader } from '../../components/states.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import Pagination from '../../components/Pagination.jsx';
import { formatPrice } from '../../utils/format.js';
import { formatDate } from '../../utils/date.js';

export default function MyOrdersPage() {
  const [params, setParams] = useSearchParams();
  const page = Number(params.get('page') ?? 1);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['me', 'orders', 'list', page],
    queryFn: () => ordersApi.mine(page),
    placeholderData: keepPreviousData,
  });

  if (isPending) return <PageLoader />;
  if (isError) return <ErrorState message="Could not load your orders." onRetry={refetch} />;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">My orders</h1>
      {data.items.length === 0 ? (
        <EmptyState title="No orders yet">
          <Link to="/" className="text-blue-600 hover:underline">
            Start shopping
          </Link>
        </EmptyState>
      ) : (
        <ul className="divide-y rounded-lg border bg-white">
          {data.items.map((o) => (
            <li key={o._id}>
              <Link
                to={`/orders/${o._id}`}
                className="flex items-center gap-4 p-4 hover:bg-gray-50"
              >
                <div className="flex-1">
                  <p className="font-medium">Order #{o._id.slice(-8).toUpperCase()}</p>
                  <p className="text-sm text-gray-500">
                    {formatDate(o.createdAt)} · {o.items.reduce((n, i) => n + i.qty, 0)} items
                  </p>
                </div>
                <StatusBadge status={o.status} />
                <span className="w-28 text-right font-semibold">{formatPrice(o.subtotal)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination
        page={page}
        totalPages={Math.ceil(data.total / data.pageSize)}
        onPage={(p) => setParams(p === 1 ? {} : { page: String(p) })}
      />
    </div>
  );
}
