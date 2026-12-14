import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { cartApi } from '../../api/endpoints.js';
import { useAuth } from '../auth/authContext.js';

// User-specific queries live under ['me', ...] so logout clears them all.
export const CART_KEY = ['me', 'cart'];

export function useCart() {
  const { user } = useAuth();
  return useQuery({ queryKey: CART_KEY, queryFn: cartApi.get, enabled: !!user });
}

// Every cart mutation returns the full cart, so the cache is updated directly.
export function useSetCartItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, qty }) => cartApi.setItem(productId, qty),
    onSuccess: (cart) => queryClient.setQueryData(CART_KEY, cart),
  });
}
