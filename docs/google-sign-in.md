# Setting up "Sign in with Google" for Gemini

The settings page can sign in to Gemini with a Google account instead of a pasted API key. Google
needs an OAuth client for that, owned by whoever builds the extension. It is created once, in a
Google Cloud project, and takes about ten minutes. Until it exists, the button is greyed out and
the API key keeps working as before.

## What it does

- "Sign in with Google" opens Google's own window. The extension gets an access token for the
  Gemini API and the account's email; no password or key passes through it.
- The token lasts an hour. The extension renews it without a window while the browser stays signed
  in to Google, and asks to sign in again only when that fails.
- Requests are counted against **the project below**, on its free tier while the project has no
  billing. Everyone who signs in through this client shares that quota.

## Steps

1. Open <https://console.cloud.google.com/>, create a project (for example `polyglot`) and note its
   **project ID**.
2. *APIs & Services → Library*: enable **Generative Language API**.
3. *Google Auth Platform* (the OAuth consent screen):
   - *Branding*: app name `Polyglot`, your email as the support and developer contact.
   - *Audience*: user type **External**, publishing status **Testing**. Add every Google account
     that will sign in as a **test user** (up to 100).
   - *Data access*: add the scopes `openid`, `email`,
     `https://www.googleapis.com/auth/cloud-platform` and
     `https://www.googleapis.com/auth/generative-language.retriever`.
4. *Clients → Create client*:
   - Application type: **Web application**.
   - Authorized redirect URI: `https://kcelcgdfhcaicdkgjhamdimnmpblfldg.chromiumapp.org/`
     (the extension's ID is pinned by the `key` in `manifest.json`, so this stays the same on every
     machine).
   - Copy the **client ID**.
5. Put the client ID and the project ID into `GOOGLE_OAUTH` in
   `extension/shared/google-auth.js`. Neither is a secret. Add `"identity"` to `permissions` in
   `manifest.json`: the store build leaves it out while there is no client, and the settings page
   shows no Google block until both are there.
   The Web Store gives the published extension its own ID, so its redirect URI is
   `https://mnnmkdhbbidbidcdnniknpjnckajmlbl.chromiumapp.org/`: add it to the same client.
6. Reload the extension on `chrome://extensions`. The pinned ID differs from the one an unpacked
   copy had before, so Chrome installs it as a new extension: settings and keys start over once.

## Limits

- While the app is in **Testing**, only the listed test users can sign in, and Google shows an
  "unverified app" warning first. Opening it to everyone means publishing the app, and Google
  reviews apps that ask for `cloud-platform`.
- The Gemini docs present OAuth as suited to testing and ask for `cloud-platform` together with
  `generative-language.retriever`. If generation works with the narrower scope alone, drop
  `cloud-platform` from `SCOPES` in `google-auth.js` and from the consent screen.
- This is the Gemini **API** free tier, not a Gemini app subscription: Google offers no way for a
  third-party extension to use a Google One or Gemini Advanced plan.
