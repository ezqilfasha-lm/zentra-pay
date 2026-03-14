import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
  type DocumentData,
  type QueryConstraint,
  type DocumentReference,
  type CollectionReference,
} from "firebase/firestore";
import { db } from "./config";

const COLLECTIONS = {
  companies: "companies",
  profiles: "profiles",
  user_roles: "user_roles",
  module_permissions: "module_permissions",
  employees: "employees",
  payroll_runs: "payroll_runs",
  payslips: "payslips",
  backups: "backups",
  // Additional feature collections (not part of original Supabase schema but used in app):
  attendance_logs: "attendance_logs",
  leave_requests: "leave_requests",
  announcements: "announcements",
  custom_roles: "custom_roles",
} as const;

function col(name: keyof typeof COLLECTIONS): CollectionReference {
  return collection(db, COLLECTIONS[name]);
}

function document(collectionName: keyof typeof COLLECTIONS, id: string): DocumentReference {
  return doc(db, COLLECTIONS[collectionName], id);
}

/** Recursively remove undefined values so Firestore accepts the payload (it does not allow undefined). */
function stripUndefined<T>(value: T): T {
  if (value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as T;
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

/** Get a single document by id. Returns { data: row | null, error }. Row includes id. */
export async function getOne<T = DocumentData>(
  collectionName: keyof typeof COLLECTIONS,
  id: string
): Promise<{ data: (T & { id: string }) | null; error: Error | null }> {
  try {
    const snap = await getDoc(doc(db, COLLECTIONS[collectionName], id));
    if (!snap.exists()) return { data: null, error: null };
    return { data: { id: snap.id, ...snap.data() } as T & { id: string }, error: null };
  } catch (e) {
    return { data: null, error: e as Error };
  }
}

/** Query documents with optional where/orderBy/limit. Returns { data: rows, error }. */
export async function getMany<T = DocumentData>(
  collectionName: keyof typeof COLLECTIONS,
  opts: {
    where?: [string, string, unknown];
    orderByField?: string;
    orderAsc?: boolean;
    limitCount?: number;
  } = {}
): Promise<{ data: (T & { id: string })[]; error: Error | null }> {
  try {
    const c = col(collectionName);
    const constraints: QueryConstraint[] = [];
    if (opts.where) {
      constraints.push(where(opts.where[0], opts.where[1] as any, opts.where[2]));
    }
    if (opts.orderByField) {
      constraints.push(orderBy(opts.orderByField, opts.orderAsc !== false ? "asc" : "desc"));
    }
    if (opts.limitCount != null) {
      constraints.push(limit(opts.limitCount));
    }
    const q = constraints.length ? query(c, ...constraints) : query(c);
    const snap = await getDocs(q);
    const data = snap.docs.map((d) => ({ id: d.id, ...d.data() } as T & { id: string }));
    return { data, error: null };
  } catch (e) {
    return { data: [], error: e as Error };
  }
}

/** Get all documents in a collection ordered by a field. */
export async function getAllOrdered<T = DocumentData>(
  collectionName: keyof typeof COLLECTIONS,
  orderByField: string = "created_at",
  orderAsc: boolean = true
): Promise<{ data: (T & { id: string })[]; error: Error | null }> {
  return getMany(collectionName, { orderByField, orderAsc });
}

/** Generate a UUID for use as document id. */
function generateId(): string {
  return crypto.randomUUID?.() ?? "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** Insert a document with auto-generated id. Returns { data: { id, ... }, error }. Adds created_at if not present. */
export async function insertOne<T extends Record<string, unknown>>(
  collectionName: keyof typeof COLLECTIONS,
  payload: T
): Promise<{ data: (T & { id: string }) | null; error: Error | null }> {
  const id = generateId();
  const withTimestamp = "created_at" in payload ? payload : { ...payload, created_at: new Date().toISOString() };
  const { error } = await setOne(collectionName, id, withTimestamp as T);
  if (error) return { data: null, error };
  return getOne(collectionName, id);
}

/** Insert a document with a specific id. Returns { data: { id, ... }, error }. */
export async function insertOneWithId<T extends Record<string, unknown>>(
  collectionName: keyof typeof COLLECTIONS,
  id: string,
  payload: T
): Promise<{ data: (T & { id: string }) | null; error: Error | null }> {
  const { error } = await setOne(collectionName, id, payload);
  if (error) return { data: null, error };
  return getOne(collectionName, id);
}

/** Insert a document with a specific id. Strips undefined (Firestore does not allow undefined). */
export async function setOne<T extends Record<string, unknown>>(
  collectionName: keyof typeof COLLECTIONS,
  id: string,
  payload: T
): Promise<{ error: Error | null }> {
  try {
    const safe = stripUndefined(payload) as Record<string, unknown>;
    await setDoc(doc(db, COLLECTIONS[collectionName], id), safe);
    return { error: null };
  } catch (e) {
    return { error: e as Error };
  }
}

/** Update a document by id. Strips undefined (Firestore does not allow undefined). */
export async function updateOne(
  collectionName: keyof typeof COLLECTIONS,
  id: string,
  updates: DocumentData
): Promise<{ error: Error | null }> {
  try {
    const safe = stripUndefined(updates) as DocumentData;
    await updateDoc(doc(db, COLLECTIONS[collectionName], id), safe);
    return { error: null };
  } catch (e) {
    return { error: e as Error };
  }
}

/** Delete a document by id. */
export async function deleteOne(
  collectionName: keyof typeof COLLECTIONS,
  id: string
): Promise<{ error: Error | null }> {
  try {
    await deleteDoc(doc(db, COLLECTIONS[collectionName], id));
    return { error: null };
  } catch (e) {
    return { error: e as Error };
  }
}

/** Delete all documents in a collection matching a field value. */
export async function deleteWhere(
  collectionName: keyof typeof COLLECTIONS,
  field: string,
  value: string
): Promise<void> {
  const { data } = await getMany(collectionName, { where: [field, "==", value] });
  const batch = writeBatch(db);
  data.forEach((d) => {
    batch.delete(doc(db, COLLECTIONS[collectionName], d.id));
  });
  await batch.commit();
}

/** Query with single equality. */
export async function getWhere<T = DocumentData>(
  collectionName: keyof typeof COLLECTIONS,
  field: string,
  op: string,
  value: unknown,
  orderByOpts?: { field: string; asc?: boolean }
): Promise<{ data: (T & { id: string })[]; error: Error | null }> {
  console.log("getWhere collectionName",collectionName);
  console.log("getWhere field",field);
  console.log("getWhere op",op);
  console.log("getWhere value",value);
  console.log("getWhere orderByOpts",orderByOpts);
  return getMany(collectionName, {
    where: [field, op, value],
    orderByField: orderByOpts?.field,
    orderAsc: orderByOpts?.asc,
  });
}

/** Get first document matching where, or null (Supabase .single() style). */
export async function getWhereSingle<T = DocumentData>(
  collectionName: keyof typeof COLLECTIONS,
  field: string,
  value: unknown
): Promise<{ data: (T & { id: string }) | null; error: Error | null }> {
  const { data, error } = await getWhere<T>(collectionName, field, "==", value);
  if (error) return { data: null, error };
  return { data: data.length > 0 ? data[0] : null, error: null };
}

export { COLLECTIONS, col, document };
