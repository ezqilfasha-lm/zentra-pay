import {
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged as firebaseOnAuthStateChanged,
  getAuth,
  type User as FirebaseUser,
  type Unsubscribe,
} from "firebase/auth";
import { auth } from "./config";

// Re-export Firebase User type for compatibility; app can treat it like Supabase User (id, email, etc.)
export type { FirebaseUser };

export async function signIn(email: string, password: string): Promise<{ user: FirebaseUser | null; error: Error | null }> {
  try {
    const userCred = await signInWithEmailAndPassword(auth, email, password);
    return { user: userCred.user, error: null };
  } catch (e) {
    return { user: null, error: e as Error };
  }
}

export async function signOut() {
  await firebaseSignOut(auth);
}

export function onAuthStateChanged(
  callback: (user: FirebaseUser | null) => void
): Unsubscribe {
  return firebaseOnAuthStateChanged(auth, callback);
}

export async function getCurrentUser(): Promise<FirebaseUser | null> {
  return getAuth(auth.app).currentUser;
}

export async function getIdToken(forceRefresh?: boolean): Promise<string | null> {
  const user = getAuth(auth.app).currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}

export async function getSession(): Promise<{
  user: FirebaseUser | null;
  access_token: string | null;
}> {
  const user = getAuth(auth.app).currentUser;
  if (!user) return { user: null, access_token: null };
  const token = await user.getIdToken();
  return { user, access_token: token };
}
