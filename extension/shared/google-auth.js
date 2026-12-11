// "Sign in with Google" for the Gemini API: OAuth through chrome.identity.launchWebAuthFlow, so
// the person never copies a key. The OAuth client and its project belong to whoever builds the
// extension; docs/google-sign-in.md says how to create them. The session lives in storage.local.

// Fill in from the Google Cloud project (docs/google-sign-in.md). Neither value is a secret.
export const GOOGLE_OAUTH = {
  clientId: '',
  projectId: '',
};

const SCOPES = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/cloud-platform',
  'https://www.googleapis.com/auth/generative-language.retriever',
];
const STORE_KEY = 'googleAuth';
const EARLY_MS = 60_000; // refresh a minute before the token expires

export class GoogleAuthError extends Error {}

export function isConfigured() {
  return !!(GOOGLE_OAUTH.clientId && GOOGLE_OAUTH.projectId);
}

export async function loadSession() {
  const { [STORE_KEY]: s } = await chrome.storage.local.get(STORE_KEY);
  return s?.accessToken ? s : null;
}

function authUrl({ interactive, email, nonce }) {
  const u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search = new URLSearchParams({
    client_id: GOOGLE_OAUTH.clientId,
    redirect_uri: chrome.identity.getRedirectURL(),
    response_type: 'token id_token',
    scope: SCOPES.join(' '),
    nonce,
    include_granted_scopes: 'true',
    ...(interactive ? { prompt: 'select_account' } : { prompt: 'none' }),
    ...(email ? { login_hint: email } : {}),
  }).toString();
  return u.toString();
}

function emailFromIdToken(idToken) {
  try {
    const payload = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(decodeURIComponent(escape(atob(payload)))).email || '';
  } catch {
    return '';
  }
}

async function authorize(interactive, email = '') {
  if (!isConfigured()) throw new GoogleAuthError('not-configured');
  const nonce = crypto.randomUUID();
  let redirect;
  try {
    redirect = await chrome.identity.launchWebAuthFlow({ url: authUrl({ interactive, email, nonce }), interactive });
  } catch (e) {
    throw new GoogleAuthError(e?.message || 'cancelled');
  }
  const params = new URLSearchParams(new URL(redirect).hash.slice(1));
  if (params.get('error') || !params.get('access_token')) throw new GoogleAuthError(params.get('error') || 'no-token');
  const session = {
    accessToken: params.get('access_token'),
    expiresAt: Date.now() + Number(params.get('expires_in') || 3600) * 1000,
    email: emailFromIdToken(params.get('id_token') || '') || email,
  };
  await chrome.storage.local.set({ [STORE_KEY]: session });
  return session;
}

// Called from a click: opens Google's window.
export function signIn() {
  return authorize(true);
}

export async function signOut() {
  const s = await loadSession();
  await chrome.storage.local.remove(STORE_KEY);
  if (s?.accessToken) {
    fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(s.accessToken)}`, { method: 'POST' }).catch(() => {});
  }
}

// A valid access token, refreshed without a window while the browser stays signed in to Google.
// Returns null when there is no session; throws GoogleAuthError when it cannot be renewed.
export async function accessToken() {
  const s = await loadSession();
  if (!s) return null;
  if (s.expiresAt - EARLY_MS > Date.now()) return s.accessToken;
  return (await authorize(false, s.email)).accessToken;
}
