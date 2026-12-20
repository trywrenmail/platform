import { createReadStream } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import type { BlobObject, BlobStore } from '../../server/platform';

/** Stores blobs on a local volume (Docker: /data/blobs). Metadata sits next to each file. */
export class FsBlobStore implements BlobStore {
  private readonly root: string;

  constructor(root: string) {
    this.root = resolve(root);
  }

  /** Keys are generated server-side, but still refuse anything that escapes the root. */
  private path(key: string): string {
    const p = resolve(this.root, key);
    if (!p.startsWith(this.root + sep)) throw new Error('invalid storage key');
    return p;
  }

  async put(
    key: string,
    body: ReadableStream<Uint8Array> | Uint8Array,
    meta: { contentType: string },
  ) {
    const p = this.path(key);
    await mkdir(dirname(p), { recursive: true });
    const bytes =
      body instanceof Uint8Array ? body : new Uint8Array(await new Response(body).arrayBuffer());
    await writeFile(p, bytes);
    await writeFile(`${p}.meta.json`, JSON.stringify({ contentType: meta.contentType }));
  }

  async get(key: string): Promise<BlobObject | null> {
    const p = this.path(key);
    try {
      const [info, metaRaw] = await Promise.all([stat(p), readFile(`${p}.meta.json`, 'utf8')]);
      const meta = JSON.parse(metaRaw) as { contentType: string };
      const body = Readable.toWeb(createReadStream(p)) as ReadableStream<Uint8Array>;
      return { body, contentType: meta.contentType, size: info.size };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw err;
    }
  }

  async delete(keys: string | string[]) {
    for (const key of Array.isArray(keys) ? keys : [keys]) {
      const p = this.path(key);
      await rm(p, { force: true });
      await rm(`${p}.meta.json`, { force: true });
    }
  }
}
