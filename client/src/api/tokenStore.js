// The access token lives only in this module's memory: never localStorage or
// sessionStorage, so an XSS payload can't read a stored token. A page reload
// loses it, and the app restores it from the httpOnly refresh cookie.
let accessToken = null;
const listeners = new Set();

export function getAccessToken() {
  return accessToken;
}

export function setAccessToken(token) {
  accessToken = token;
}

// The auth context subscribes so it can drop the user when a refresh fails.
export function onSessionLost(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function emitSessionLost() {
  accessToken = null;
  listeners.forEach((fn) => fn());
}
