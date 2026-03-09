import { vi } from "vitest";

// ─── Mock Supabase Query Builder ─────────────────────────────────────
export function createMockQueryBuilder(data: any = [], error: any = null) {
  const builder: any = {
    select: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    delete: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    neq: vi.fn().mockReturnThis(),
    gte: vi.fn().mockReturnThis(),
    lte: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data: Array.isArray(data) ? data[0] : data, error }),
    then: vi.fn((cb) => cb({ data, error, count: Array.isArray(data) ? data.length : 0 })),
  };

  // Make the builder itself resolve like a promise
  builder[Symbol.for("resolvePromise")] = { data, error };

  return builder;
}

// ─── Mock Supabase Auth ──────────────────────────────────────────────
export function createMockAuth(user: any = null) {
  return {
    getUser: vi.fn().mockResolvedValue({ data: { user }, error: null }),
    getSession: vi.fn().mockResolvedValue({ data: { session: user ? { user } : null }, error: null }),
    signInWithPassword: vi.fn().mockResolvedValue({ data: { user }, error: null }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
    onAuthStateChange: vi.fn().mockReturnValue({
      data: { subscription: { unsubscribe: vi.fn() } },
    }),
  };
}

// ─── Mock Supabase Client ────────────────────────────────────────────
export function createMockSupabaseClient(options: {
  data?: any;
  error?: any;
  user?: any;
} = {}) {
  const queryBuilder = createMockQueryBuilder(options.data, options.error);
  const auth = createMockAuth(options.user);

  return {
    from: vi.fn().mockReturnValue(queryBuilder),
    auth,
    functions: {
      invoke: vi.fn().mockResolvedValue({ data: null, error: null }),
    },
    channel: vi.fn().mockReturnValue({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn(),
    }),
  };
}

// ─── Setup Supabase Mock ─────────────────────────────────────────────
export function mockSupabaseModule(supabaseMock: ReturnType<typeof createMockSupabaseClient>) {
  vi.mock("@/integrations/supabase/client", () => ({
    supabase: supabaseMock,
  }));
}
