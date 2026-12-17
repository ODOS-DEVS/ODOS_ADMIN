const ADMIN_TOKEN_KEY = "odos_admin_token";

/**
 * Where the session token lives, decided by "Keep me signed in on this
 * device" on the sign-in form.
 *
 * Checked, it goes to localStorage and survives a browser restart. Unchecked,
 * it goes to sessionStorage and is gone when the tab closes — which is what
 * someone signing in on a shared or borrowed machine is asking for.
 *
 * The frames label this "for 12 hours". That number is the server's to set
 * (`ACCESS_TOKEN_EXPIRE_MINUTES`, not fixed at 12h on this deployment) and the
 * admin login response does not report it, so the label here promises only
 * the part the browser actually controls.
 *
 * Reads check both, because a token written under the old always-localStorage
 * behaviour must keep working across this change.
 */
export function getStoredAdminToken() {
  return (
    window.sessionStorage.getItem(ADMIN_TOKEN_KEY) ??
    window.localStorage.getItem(ADMIN_TOKEN_KEY)
  );
}

export function setStoredAdminToken(token: string, persist = true) {
  const store = persist ? window.localStorage : window.sessionStorage;
  const other = persist ? window.sessionStorage : window.localStorage;
  store.setItem(ADMIN_TOKEN_KEY, token);
  // Never leave a copy behind in the store we did not choose.
  other.removeItem(ADMIN_TOKEN_KEY);
}

export function clearStoredAdminToken() {
  window.localStorage.removeItem(ADMIN_TOKEN_KEY);
  window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
}
