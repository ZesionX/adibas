import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ordersApi } from '../../api/endpoints.js';
import { errorCode, errorMessage } from '../../api/client.js';
import { useCart, CART_KEY } from '../cart/useCart.js';
import { addressSchema } from './schemas.js';
import FormField from '../../components/FormField.jsx';
import { PageLoader, ErrorState } from '../../components/states.jsx';
import { formatPrice } from '../../utils/format.js';

export default function CheckoutPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: cart, isPending, isError, refetch } = useCart();
  const [serverError, setServerError] = useState(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(addressSchema) });

  // Only the address is sent. The server builds the order from its own copy
  // of the cart and the current database prices.
  const placeOrder = useMutation({
    mutationFn: ordersApi.place,
    onSuccess: (order) => {
      queryClient.setQueryData(CART_KEY, { items: [], subtotal: 0, itemCount: 0 });
      queryClient.invalidateQueries({ queryKey: ['me', 'orders'] });
      navigate(`/orders/${order._id}?placed=1`, { replace: true });
    },
    onError: (err) => {
      if (errorCode(err) === 'OUT_OF_STOCK') {
        setServerError('An item in your cart just sold out. Your cart has been updated.');
        refetch();
      } else {
        setServerError(errorMessage(err, 'Could not place the order'));
      }
    },
  });

  if (isPending) return <PageLoader />;
  if (isError) return <ErrorState message="Could not load your cart." onRetry={refetch} />;
  if (!cart.items.length && !placeOrder.isSuccess) return <Navigate to="/cart" replace />;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <section className="rounded-lg border bg-white p-6">
        <h1 className="mb-5 text-xl font-bold">Shipping address</h1>
        <form
          id="checkout"
          noValidate
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={handleSubmit((shippingAddress) => {
            setServerError(null);
            placeOrder.mutate(shippingAddress);
          })}
        >
          <div className="sm:col-span-2">
            <FormField
              id="line1"
              label="Address"
              autoComplete="street-address"
              error={errors.line1?.message}
              {...register('line1')}
            />
          </div>
          <FormField
            id="city"
            label="City"
            autoComplete="address-level2"
            error={errors.city?.message}
            {...register('city')}
          />
          <FormField
            id="state"
            label="State"
            autoComplete="address-level1"
            error={errors.state?.message}
            {...register('state')}
          />
          <FormField
            id="pincode"
            label="PIN code"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={6}
            error={errors.pincode?.message}
            {...register('pincode')}
          />
        </form>
      </section>

      <aside className="h-fit space-y-4 rounded-lg border bg-white p-5">
        <h2 className="font-semibold">Order summary</h2>
        <ul className="space-y-2 text-sm">
          {cart.items.map((l) => (
            <li key={l.productId} className="flex justify-between gap-3">
              <span className="line-clamp-1">
                {l.name} × {l.qty}
              </span>
              <span className="shrink-0">{formatPrice(l.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <div className="flex justify-between border-t pt-3 text-lg font-semibold">
          <span>Total</span>
          <span>{formatPrice(cart.subtotal)}</span>
        </div>
        {serverError && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {serverError}{' '}
            <Link to="/cart" className="underline">
              Review cart
            </Link>
          </p>
        )}
        <button
          type="submit"
          form="checkout"
          disabled={placeOrder.isPending}
          className="w-full rounded-md bg-gray-900 py-2.5 font-medium text-white hover:bg-gray-700 disabled:opacity-50"
        >
          {placeOrder.isPending ? 'Placing order…' : 'Place order'}
        </button>
        <p className="text-xs text-gray-500">Demo store: no payment is taken.</p>
      </aside>
    </div>
  );
}
