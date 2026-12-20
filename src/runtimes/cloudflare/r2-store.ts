import type { BlobObject, BlobStore } from '../../server/platform';

/** Attachments and raw messages in R2. */
export class R2BlobStore implements BlobStore {
  constructor(private readonly bucket: R2Bucket) {}

  async put(
    key: string,
    body: ReadableStream<Uint8Array> | Uint8Array,
    meta: { contentType: string },
  ) {
    await this.bucket.put(key, body, { httpMetadata: { contentType: meta.contentType } });
  }

  async get(key: string): Promise<BlobObject | null> {
    const obj = await this.bucket.get(key);
    if (!obj) return null;
    return {
      body: obj.body as ReadableStream<Uint8Array>,
      contentType: obj.httpMetadata?.contentType ?? 'application/octet-stream',
      size: obj.size,
    };
  }

  async delete(keys: string | string[]) {
    const list = Array.isArray(keys) ? keys : [keys];
    // R2 deletes at most 1000 keys per call
    for (let i = 0; i < list.length; i += 1000) await this.bucket.delete(list.slice(i, i + 1000));
  }
}
