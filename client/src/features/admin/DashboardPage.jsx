import { useQuery } from '@tanstack/react-query';
import { adminApi } from '../../api/endpoints.js';
import { ErrorState, PageLoader } from '../../components/states.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { formatPrice } from '../../utils/format.js';

function Card({ label, value, hint }) {
  return (
    <div className="rounded-lg border bg-white p-5">
      <p className="text-sm text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
      {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

export default function DashboardPage() {
  const {
    data: s,
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: adminApi.stats,
  });

  if (isPending) return <PageLoader />;
  if (isError) return <ErrorState message="Could not load stats." onRetry={refetch} />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card label="Revenue" value={formatPrice(s.revenue)} hint="Excludes cancelled orders" />
        <Card label="Orders" value={s.orderCount.toLocaleString('en-IN')} />
        <Card label="Products" value={s.productCount.toLocaleString('en-IN')} />
        <Card label="Customers" value={s.userCount.toLocaleString('en-IN')} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border bg-white p-5">
          <h2 className="mb-3 font-semibold">Orders by status</h2>
          <ul className="space-y-2">
            {Object.entries(s.ordersByStatus).map(([status, count]) => (
              <li key={status} className="flex items-center justify-between">
                <StatusBadge status={status} />
                <span className="font-medium">{count}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-lg border bg-white p-5">
          <h2 className="mb-3 font-semibold">Top 5 products by quantity sold</h2>
          {s.topProducts.length === 0 ? (
            <p className="text-sm text-gray-500">No sales yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500">
                <tr>
                  <th className="pb-2 font-medium">Product</th>
                  <th className="pb-2 text-right font-medium">Sold</th>
                  <th className="pb-2 text-right font-medium">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {s.topProducts.map((p) => (
                  <tr key={p.productId}>
                    <td className="py-2 pr-2">{p.name}</td>
                    <td className="py-2 text-right">{p.qtySold}</td>
                    <td className="py-2 text-right">{formatPrice(p.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}
