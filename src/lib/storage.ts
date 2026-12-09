import path from "path";
import fs from "fs/promises";
import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";

const STORAGE_ROOT = path.join(process.cwd(), ".storage");

export type StorageBucket = "reference-assets" | "submissions";

export function isSupabaseStorageEnabled(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

function assertStorageAvailable(): void {
  const isStrictProduction =
    process.env.VERCEL === "1" ||
    process.env.REQUIRE_EXTERNAL_SERVICES === "true";
  if (isStrictProduction && !isSupabaseStorageEnabled()) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in Vercel/production. Local filesystem storage is disabled."
    );
  }
}

function getSupabaseAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!.trim(),
    process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

async function ensureSupabaseBucket(bucket: StorageBucket): Promise<void> {
  const supabase = getSupabaseAdminClient();
  const { data: buckets } = await supabase.storage.listBuckets();
  const exists = buckets?.some((b) => b.name === bucket);
  if (!exists) {
    await supabase.storage.createBucket(bucket, { public: false });
  }
}

export function sanitizeFilename(name: string): string {
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, "_");
  return base.slice(0, 120) || "file";
}

export function getExtensionFromMime(mime: string, filename: string): string {
  const ext = path.extname(filename).toLowerCase().replace(".", "");
  if (ext) return ext;
  const map: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/webp": "webp",
    "image/svg+xml": "svg",
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov",
  };
  return map[mime] || "bin";
}

export async function createSignedUploadTarget(params: {
  bucket: StorageBucket;
  subFolder: string;
  originalName: string;
}): Promise<{ storagePath: string; signedUrl: string; token: string }> {
  assertStorageAvailable();
  if (!isSupabaseStorageEnabled()) {
    throw new Error("Signed upload URLs require Supabase Storage.");
  }

  await ensureSupabaseBucket(params.bucket);
  const safeName = sanitizeFilename(params.originalName);
  const uniquePrefix = crypto.randomBytes(8).toString("hex");
  const objectPath = `${params.subFolder}/${uniquePrefix}-${safeName}`;

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase.storage
    .from(params.bucket)
    .createSignedUploadUrl(objectPath);

  if (error || !data) {
    throw new Error(
      `Failed to create signed upload URL: ${error?.message || "unknown error"}`
    );
  }

  return {
    storagePath: `${params.bucket}/${objectPath}`,
    signedUrl: data.signedUrl,
    token: data.token,
  };
}

export async function createSignedDownloadUrl(
  storagePath: string,
  downloadFileName?: string
): Promise<string | null> {
  assertStorageAvailable();
  if (!isSupabaseStorageEnabled()) return null;

  const normalized = storagePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (normalized.includes("..")) {
    throw new Error("Invalid storage path");
  }
  const [bucket, ...rest] = normalized.split("/");
  const objectPath = rest.join("/");
  if (
    (bucket !== "reference-assets" && bucket !== "submissions") ||
    !objectPath
  ) {
    throw new Error("Invalid storage bucket path");
  }

  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(
      objectPath,
      300,
      downloadFileName ? { download: downloadFileName } : undefined
    );

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || "Failed to generate signed URL");
  }
  return data.signedUrl;
}

export async function saveUploadedFile(params: {
  bucket: StorageBucket;
  subFolder: string;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<string> {
  assertStorageAvailable();
  const safeName = sanitizeFilename(params.originalName);
  const uniquePrefix = crypto.randomBytes(8).toString("hex");
  const objectPath = `${params.subFolder}/${uniquePrefix}-${safeName}`;

  if (isSupabaseStorageEnabled()) {
    await ensureSupabaseBucket(params.bucket);
    const supabase = getSupabaseAdminClient();
    const { error } = await supabase.storage
      .from(params.bucket)
      .upload(objectPath, params.buffer, {
        contentType: params.mimeType,
        upsert: false,
      });
    if (error) {
      throw new Error(`Supabase storage upload failed: ${error.message}`);
    }
    return `${params.bucket}/${objectPath}`;
  }

  const targetPath = path.join(STORAGE_ROOT, params.bucket, objectPath);
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, params.buffer);
  return `${params.bucket}/${objectPath}`;
}

export async function readStoredFile(
  storagePath: string
): Promise<{ buffer: Buffer; contentType?: string }> {
  assertStorageAvailable();
  const normalized = storagePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (normalized.includes("..")) {
    throw new Error("Invalid storage path");
  }

  const [bucket, ...rest] = normalized.split("/");
  const objectPath = rest.join("/");

  if (
    (bucket !== "reference-assets" && bucket !== "submissions") ||
    !objectPath
  ) {
    throw new Error("Invalid storage bucket path");
  }

  if (isSupabaseStorageEnabled()) {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase.storage
      .from(bucket)
      .download(objectPath);
    if (error || !data) {
      throw new Error(error?.message || "File not found in Supabase storage");
    }
    const arrayBuf = await data.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuf),
      contentType: data.type || undefined,
    };
  }

  const fullPath = path.resolve(STORAGE_ROOT, bucket, objectPath);
  const bucketRoot = path.resolve(STORAGE_ROOT, bucket);
  if (!fullPath.startsWith(bucketRoot + path.sep)) {
    throw new Error("Path traversal detected");
  }

  const buffer = await fs.readFile(fullPath);
  return { buffer };
}

export async function deleteStoredFile(storagePath: string): Promise<void> {
  assertStorageAvailable();
  const normalized = storagePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (normalized.includes("..")) return;
  const [bucket, ...rest] = normalized.split("/");
  const objectPath = rest.join("/");
  if (!bucket || !objectPath) return;

  if (isSupabaseStorageEnabled()) {
    const supabase = getSupabaseAdminClient();
    await supabase.storage.from(bucket).remove([objectPath]);
    return;
  }

  const fullPath = path.resolve(STORAGE_ROOT, bucket, objectPath);
  const bucketRoot = path.resolve(STORAGE_ROOT, bucket);
  if (fullPath.startsWith(bucketRoot + path.sep)) {
    await fs.unlink(fullPath).catch(() => {});
  }
}

export async function ensureReferenceAsset(
  relativePath: string,
  content: Buffer,
  mimeType: string
): Promise<string> {
  assertStorageAvailable();
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");

  if (isSupabaseStorageEnabled()) {
    const [bucket, ...rest] = normalized.split("/");
    const objectPath = rest.join("/");
    if (bucket !== "reference-assets" || !objectPath) {
      throw new Error("Invalid reference asset path");
    }
    await ensureSupabaseBucket("reference-assets");
    const supabase = getSupabaseAdminClient();
    await supabase.storage.from("reference-assets").upload(objectPath, content, {
      contentType: mimeType,
      upsert: true,
    });
    return normalized;
  }

  const fullPath = path.join(STORAGE_ROOT, normalized);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  try {
    await fs.access(fullPath);
  } catch {
    await fs.writeFile(fullPath, content);
  }
  return normalized;
}
