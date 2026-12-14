import { Link } from 'react-router';
import { useCart, useSetCartItem } from './useCart.js';
import { errorMessage } from '../../api/client.js';
import { ErrorState, EmptyState, PageLoader } from '../../components/states.jsx';
import { formatPrice } from '../../utils/format.js';

function CartLine({ line, onSetQty, busy }) {
  const maxQty = Math.max(1, Math.min(10, line.stock));
  return (
    <li className="flex gap-4 py-4">
      <img
        src={line.image}
        alt=""
        className="h-20 w-20 shrink-0 rounded-md bg-gray-100 object-cover"
      />
      <div className="flex flex-1 flex-col gap-1">
        <Link to={`/p/${line.slug}`} className="font-medium hover:underline">
          {line.name}
        </Link>
        <p className="text-sm text-gray-500">{formatPrice(line.price)} each</p>
        {!line.inStock && (
          <p className="text-sm text-red-600">
            {line.stock === 0 ? 'Out of stock' : `Only ${line.stock} left, lower the quantity`}
          </p>
        )}
        <div className="mt-1 flex items-center gap-3 text-sm">
          <select
            aria-label={`Quantity for ${line.name}`}
            value={line.qty}
            disabled={busy}
            onChange={(e) => onSetQty(Number(e.target.value))}
            className="rounded-md border border-gray-300 bg-white px-2 py-1"
          >
            {/* Keep the current qty selectable even if stock has since dropped below it. */}
            {Array.from({ length: Math.max(maxQty, line.qty) }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n} disabled={n > line.stock}>
                {n}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => onSetQty(0)}
            disabled={busy}
            className="text-red-600 hover:underline"
          >
            Remove
          </button>
        </div>
      </div>
      <p className="font-semibold">{formatPrice(line.lineTotal)}</p>
    </li>
  );
}

export default function CartPage() {
  const { data: cart, isPending, isError, refetch } = useCart();
  const setItem = useSetCartItem();

  if (isPending) return <PageLoader />;
  if (isError) return <ErrorState message="Could not load your cart." onRetry={refetch} />;
  if (!cart.items.length) {
    return (
      <EmptyState title="Your cart is empty">
        <Link to="/" className="text-blue-600 hover:underline">
          Start shopping
        </Link>
      </EmptyState>
    );
  }

  const blocked = cart.items.some((l) => !l.inStock);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <section className="rounded-lg border bg-white px-5">
        <h1 className="border-b py-4 text-xl font-bold">Your cart</h1>
        {setItem.isError && (
          <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {errorMessage(setItem.error)}
          </p>
        )}
        <ul className="divide-y">
          {cart.items.map((line) => (
            <CartLine
              key={line.productId}
              line={line}
              busy={setItem.isPending}
              onSetQty={(qty) => setItem.mutate({ productId: line.productId, qty })}
            />
          ))}
        </ul>
      </section>
      <aside className="h-fit space-y-4 rounded-lg border bg-white p-5">
        <div className="flex justify-between text-sm">
          <span>Items</span>
          <span>{cart.itemCount}</span>
        </div>
        <div className="flex justify-between text-lg font-semibold">
          <span>Subtotal</span>
          <span>{formatPrice(cart.subtotal)}</span>
        </div>
        <p className="text-xs text-gray-500">Prices are always the current store prices.</p>
        {blocked ? (
          <p className="text-sm text-red-600">Fix the items marked above to continue.</p>
        ) : (
          <Link
            to="/checkout"
            className="block rounded-md bg-gray-900 py-2.5 text-center font-medium text-white hover:bg-gray-700"
          >
            Proceed to checkout
          </Link>
        )}
      </aside>
    </div>
  );
}
