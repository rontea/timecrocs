import type { User } from 'firebase/auth';
import { auth } from './config.js';

export async function authFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
  userOverride?: User | null
): Promise<Response> {
  const user = userOverride ?? auth.currentUser;
  if (!user) {
    throw new Error('Authentication required. Please sign in with Google.');
  }

  const idToken = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${idToken}`);

  return fetch(input, {
    ...init,
    headers
  });
}
