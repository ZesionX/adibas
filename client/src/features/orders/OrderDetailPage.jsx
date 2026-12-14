import { Link, useParams, useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { ordersApi } from '../../api/endpoints.js';
import { errorCode } from '../../api/client.js';
import { EmptyState, ErrorState, PageLoader } from '../../components/states.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { formatPrice } from '../../utils/format.js';
import { formatDate } from '../../utils/date.js';

export default function OrderDetailPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const justPlaced = params.get('placed') === '1';
  const {
    data: order,
    isPending,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['me', 'orders', id],
    queryFn: () => ordersApi.get(id),
  });

  if (isPending) return <PageLoader />;
  if (isError) {
    if (['NOT_FOUND', 'FORBIDDEN', 'VALIDATION_ERROR'].includes(errorCode(error))) {
      return <EmptyState title="Order not found" />;
    }
    return <ErrorState message="Could not load this order." onRetry={refetch} />;
  }

  const a = order.shippingAddress;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {justPlaced && (
        <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-5">
          <h1 className="text-lg font-semibold text-green-900">Thank you, your order is placed!</h1>
          <p className="text-sm text-green-800">Order #{order._id.slice(-8).toUpperCase()}</p>
        </div>
      )}
      <section className="rounded-lg border bg-white p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Order #{order._id.slice(-8).toUpperCase()}</h2>
            <p className="text-sm text-gray-500">Placed {formatDate(order.createdAt)}</p>
          </div>
          <StatusBadge status={order.status} />
        </div>
        <ul className="divide-y text-sm">
          {order.items.map((item) => (
            <li key={item.productId} className="flex justify-between gap-4 py-2">
              <span>
                {item.name} <span className="text-gray-500">× {item.qty}</span>
              </span>
              <span>{formatPrice(item.price * item.qty)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex justify-between border-t pt-3 font-semibold">
          <span>Total</span>
          <span>{formatPrice(order.subtotal)}</span>
        </div>
      </section>
      <section className="rounded-lg border bg-white p-6 text-sm">
        <h3 className="mb-1 font-semibold">Shipping to</h3>
        <p>{a.line1}</p>
        <p>
          {a.city}, {a.state} {a.pincode}
        </p>
      </section>
      <Link to="/orders" className="inline-block text-sm text-blue-600 hover:underline">
        ← All orders
      </Link>
    </div>
  );
}
