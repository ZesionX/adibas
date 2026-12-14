import axios from 'axios';
import { getAccessToken, setAccessToken, emitSessionLost } from './tokenStore.js';

// Same origin as the page (Nginx in production, the Vite proxy in dev), so a
// relative base URL works everywhere. withCredentials sends the rt cookie.
export const api = axios.create({ baseURL: '/api', withCredentials: true });

api.interceptors.request.use((config) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// One refresh at a time. Concurrent 401s (and React StrictMode's double effect
// on load) all await the same promise. That matters: the server treats a
// second use of the same refresh token as theft and revokes every session.
let refreshPromise = null;

export function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post('/api/auth/refresh', null, { withCredentials: true })
      .then((res) => {
        setAccessToken(res.data.accessToken);
        return res.data.accessToken;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

// On TOKEN_EXPIRED: refresh once, then retry the original request once.
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    const code = error.response?.data?.error?.code;
    if (error.response?.status === 401 && code === 'TOKEN_EXPIRED' && !original._retried) {
      original._retried = true;
      try {
        await refreshAccessToken();
      } catch (refreshError) {
        emitSessionLost();
        return Promise.reject(refreshError);
      }
      return api(original);
    }
    return Promise.reject(error);
  },
);

// Human-readable message from an API error in the standard shape.
export function errorMessage(error, fallback = 'Something went wrong') {
  return error?.response?.data?.error?.message ?? error?.message ?? fallback;
}

export function errorCode(error) {
  return error?.response?.data?.error?.code;
}
