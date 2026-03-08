import { httpsCallable } from "firebase/functions";
import { getIdToken } from "./auth";
import { functions } from "./config";

/** Call Firebase callable function (e.g. createUser, sendPayslipEmail, generateBackup, restoreBackup). */
export async function callFunction<T = unknown, R = unknown>(
  name: string,
  body: T
): Promise<{ data: R | null; error: Error | null }> {
  try {
    const fn = httpsCallable<T, R>(functions, name);
    const result = await fn(body);
    return { data: result.data ?? null, error: null };
  } catch (e) {
    return { data: null, error: e as Error };
  }
}

/** Get ID token for Authorization header (e.g. for payroll-chat or other HTTP endpoints). */
export async function getAuthToken(): Promise<string | null> {
  return getIdToken();
}

/** Base URL for HTTP Cloud Functions if using Firebase HTTP triggers. */
export function getFunctionsBaseUrl(): string {
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "";
  return `https://us-central1-${projectId}.cloudfunctions.net`;
}
