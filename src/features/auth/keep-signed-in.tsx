'use client';

import { authClient } from './client';

// Renews the session cookie while the app is in use. Pages can't, because Server Components can't
// set cookies. Checks on each page load, and when someone comes back to the tab.
export function KeepSignedIn() {
  authClient.useSession();
  return null;
}
