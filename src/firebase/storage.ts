import { ref, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { storage } from "./config";

const BUCKETS = {
  payslips: "payslips",
  backups: "backups",
} as const;

/** Get download URL for an existing file (e.g. after upload). */
export async function getDownloadUrlForPath(
  bucket: keyof typeof BUCKETS,
  path: string
): Promise<string> {
  return getDownloadURL(ref(storage, `${BUCKETS[bucket]}/${path}`));
}

/** Upload a file to a bucket. Returns public URL or throws. */
export async function uploadFile(
  bucket: keyof typeof BUCKETS,
  path: string,
  blob: Blob,
  contentType?: string
): Promise<string> {
  const storageRef = ref(storage, `${BUCKETS[bucket]}/${path}`);
  const metadata = contentType ? { contentType } : undefined;
  await uploadBytes(storageRef, blob, metadata);
  return getDownloadURL(storageRef);
}

/** Download a file as Blob (for backups). */
export async function downloadFile(bucket: keyof typeof BUCKETS, path: string): Promise<Blob> {
  const url = await getDownloadURL(ref(storage, `${BUCKETS[bucket]}/${path}`));
  const res = await fetch(url);
  if (!res.ok) throw new Error("Download failed");
  return res.blob();
}

/** Delete a file. */
export async function removeFile(bucket: keyof typeof BUCKETS, path: string): Promise<void> {
  await deleteObject(ref(storage, `${BUCKETS[bucket]}/${path}`));
}

export { BUCKETS };
