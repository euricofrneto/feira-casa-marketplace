'use server';
import 'server-only';

// Image upload via server action — uses SUPABASE_SERVICE_ROLE_KEY
// which is only available server-side (not exposed to browser).
import { supabaseAdmin } from '@/lib/supabaseAdmin';
import { requireUser } from '@/lib/auth';

const BUCKETS = ['product-images', 'catalog-images', 'site-assets', 'banners'] as const;
type Bucket = typeof BUCKETS[number];

// Strips path traversal / directory components so a crafted fileName or
// folder (e.g. "../../other-vendor/banner.png") can't escape the intended
// storage prefix or overwrite another vendor's object.
function sanitizePathSegment(segment: string): string {
  return segment
    .replace(/\\/g, '/')
    .split('/')
    .map(part => part.replace(/[^a-zA-Z0-9_.-]/g, '_'))
    .filter(part => part.length > 0 && part !== '.' && part !== '..')
    .join('/');
}

async function ensureBucket(bucket: Bucket) {
  const { error } = await supabaseAdmin.storage.createBucket(bucket, {
    public: true,
    fileSizeLimit: 10485760,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
  });
  // Ignore error if bucket already exists
  if (error && !error.message.includes('already exists') && !error.message.includes('Duplicate')) {
    console.warn(`[upload] Could not create bucket ${bucket}:`, error.message);
  }
}

/**
 * Upload a file from a base64 data-URL or a Buffer.
 * Returns the public URL on success.
 */
export async function uploadImageAction(payload: {
  base64: string;       // full data URL: "data:image/jpeg;base64,..."
  fileName: string;     // e.g. "banner-1234567890.jpg"
  folder?: string;      // e.g. "products" | "vendors/uuid" | "catalog"
  bucket?: Bucket;
}): Promise<{ success: boolean; url?: string; error?: string }> {
  const { base64, fileName, folder = 'uploads', bucket = 'product-images' } = payload;

  try {
    await requireUser();

    // Strip data URL prefix and decode
    const matches = base64.match(/^data:([^;]+);base64,(.+)$/);
    if (!matches) return { success: false, error: 'Invalid base64 string' };

    const contentType = matches[1];
    const buffer = Buffer.from(matches[2], 'base64');

    const safeFolder = sanitizePathSegment(folder);
    const safeFileName = sanitizePathSegment(fileName);
    if (!safeFileName) return { success: false, error: 'Invalid fileName' };
    const path = safeFolder ? `${safeFolder}/${safeFileName}` : safeFileName;

    // Ensure bucket exists
    await ensureBucket(bucket);

    const { error } = await supabaseAdmin.storage
      .from(bucket)
      .upload(path, buffer, { contentType, upsert: true });

    if (error) return { success: false, error: error.message };

    const { data: { publicUrl } } = supabaseAdmin.storage.from(bucket).getPublicUrl(path);

    return { success: true, url: publicUrl };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}
