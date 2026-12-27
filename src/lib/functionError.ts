export async function functionErrorMessage(error: unknown, fallback: string): Promise<string> {
  const response = (error as { context?: unknown } | null)?.context;
  if (!(response instanceof Response)) return fallback;
  try {
    const body = await response.json();
    return typeof body?.error === "string" ? body.error : fallback;
  } catch {
    return fallback;
  }
}
