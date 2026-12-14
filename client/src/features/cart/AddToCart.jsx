import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/authContext.js';
import { useCart, useSetCartItem } from './useCart.js';
import { errorMessage } from '../../api/client.js';

export default function AddToCart({ product }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: cart } = useCart();
  const setItem = useSetCartItem();
  const inCart = cart?.items.find((i) => i.productId === product._id);
  const maxQty = Math.min(10, product.stock);
  const [qty, setQty] = useState(1);

  if (product.stock === 0) {
    return (
      <button type="button" disabled className="rounded-md bg-gray-200 px-6 py-3 text-gray-500">
        Out of stock
      </button>
    );
  }

  function submit() {
    if (!user) {
      navigate('/login', { state: { from: location.pathname } });
      return;
    }
    setItem.mutate({ productId: product._id, qty: Math.min(qty, maxQty) });
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          Qty
          <select
            value={Math.min(qty, maxQty)}
            onChange={(e) => setQty(Number(e.target.value))}
            className="rounded-md border border-gray-300 bg-white px-2 py-2"
          >
            {Array.from({ length: maxQty }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={submit}
          disabled={setItem.isPending}
          className="rounded-md bg-gray-900 px-6 py-2.5 font-medium text-white hover:bg-gray-700 disabled:opacity-50"
        >
          {setItem.isPending ? 'Adding…' : inCart ? 'Update cart' : 'Add to cart'}
        </button>
      </div>
      {inCart && !setItem.isError && (
        <p className="text-sm text-green-700" role="status">
          {inCart.qty} in your cart ·{' '}
          <Link to="/cart" className="font-medium underline">
            View cart
          </Link>
        </p>
      )}
      {setItem.isError && (
        <p className="text-sm text-red-600" role="alert">
          {errorMessage(setItem.error, 'Could not add to cart')}
        </p>
      )}
    </div>
  );
}
