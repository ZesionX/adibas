import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AuthContext } from './authContext.js';
import { authApi } from '../../api/endpoints.js';
import { refreshAccessToken } from '../../api/client.js';
import { setAccessToken, onSessionLost } from '../../api/tokenStore.js';

// status: 'loading' while the session is being restored on app load,
// then 'authenticated' or 'anonymous'.
export default function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');

  const signIn = useCallback((data) => {
    setAccessToken(data.accessToken);
    setUser(data.user);
    setStatus('authenticated');
  }, []);

  const signOutLocally = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setStatus('anonymous');
    // Drop anything user-specific (cart, orders) from the cache.
    queryClient.removeQueries({ queryKey: ['me'] });
  }, [queryClient]);

  // On load: the access token is gone (memory only), but the httpOnly rt
  // cookie may still be valid. Trade it for a new access token, then load
  // the user. refreshAccessToken() is shared, so StrictMode's double effect
  // sends a single refresh request.
  useEffect(() => {
    let cancelled = false;
    refreshAccessToken()
      .then(() => authApi.me())
      .then((me) => {
        if (cancelled) return;
        setUser(me);
        setStatus('authenticated');
      })
      .catch(() => {
        if (!cancelled) signOutLocally();
      });
    return () => {
      cancelled = true;
    };
  }, [signOutLocally]);

  // A failed refresh mid-session (e.g. token reuse revoked everything).
  useEffect(() => onSessionLost(signOutLocally), [signOutLocally]);

  const value = useMemo(
    () => ({
      user,
      status,
      isAdmin: user?.role === 'admin',
      login: async (body) => signIn(await authApi.login(body)),
      register: async (body) => signIn(await authApi.register(body)),
      logout: async () => {
        try {
          await authApi.logout();
        } finally {
          signOutLocally();
        }
      },
    }),
    [user, status, signIn, signOutLocally],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
