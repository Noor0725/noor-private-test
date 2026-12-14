// Version 2 streaming container shared by local endpoint and offline tests.
import { createHash } from './bytes.mjs';
import {
  encodeManifest,
  validateManifest,
  MAX_MANIFEST_BYTES,
  MANIFEST_MAGIC,
} from '../../public/js/manifest-format.js';
const MAGIC = new TextEncoder().encode(MANIFEST_MAGIC),
  LIMIT = MAX_MANIFEST_BYTES,
  CHUNK = 65536;
const readU32 = (b) => ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
const writeU32 = (n) => {
  const out = new Uint8Array(4);
  out[0] = (n >>> 24) & 255;
  out[1] = (n >>> 16) & 255;
  out[2] = (n >>> 8) & 255;
  out[3] = n & 255;
  return out;
};
const same = (a, b) => {
  if (a.length !== b.length) return false;
  let n = 0;
  for (let i = 0; i < a.length; i++) n |= a[i] ^ b[i];
  return n === 0;
};
async function* manifestChunks({ value, encoded }, readFile) {
  yield MAGIC;
  yield writeU32(encoded.length);
  yield encoded;
  for (const f of value.files) {
    const hash = createHash('sha256');
    let size = 0;
    for await (const part of await readFile(f)) {
      const bytes = part instanceof Uint8Array ? part : new Uint8Array(part);
      for (let p = 0; p < bytes.length; p += CHUNK) {
        const b = bytes.subarray(p, p + CHUNK);
        size += b.length;
        if (size > f.size) throw Error('文件长度不符');
        hash.update(b);
        yield b;
      }
    }
    if (size !== f.size || hash.digest('hex') !== f.sha256) throw Error('文件摘要不符');
  }
}
export async function exportManifest(data, readFile, write) {
  const manifest = encodeManifest(data);
  for await (const chunk of manifestChunks(manifest, readFile)) await write(chunk);
  return manifest.value.files.length;
}
export function manifestStream(data, readFile) {
  const manifest = encodeManifest(data);
  const byteLength =
    MAGIC.length + 4 + manifest.encoded.length + manifest.value.files.reduce((n, file) => n + file.size, 0);
  const iterator = manifestChunks(manifest, readFile);
  const body = new ReadableStream({
    async pull(controller) {
      const next = await iterator.next();
      if (next.done) controller.close();
      else controller.enqueue(next.value);
    },
    async cancel() {
      await iterator.return();
    },
  });
  return { body, byteLength };
}
// Caller stages into a private temporary destination; commit is called only after
// EOF and every file hash. abort must remove/discard that caller-owned staging.
export async function importManifest(source, sink) {
  const iterator = source[Symbol.asyncIterator]();
  let pending = new Uint8Array(0),
    ended = false;
  async function take(n) {
    const out = new Uint8Array(n);
    let used = 0;
    while (used < n) {
      if (!pending.length) {
        const x = await iterator.next();
        if (x.done) throw Error('备份截断');
        const chunk = x.value instanceof Uint8Array ? x.value : new Uint8Array(x.value);
        if (chunk.length > CHUNK) throw Error('读取块超过 64 KiB');
        pending = new Uint8Array(chunk);
      }
      const count = Math.min(n - used, pending.length);
      out.set(pending.subarray(0, count), used);
      pending = pending.subarray(count);
      used += count;
    }
    return out;
  }
  try {
    if (!same(await take(MAGIC.length), MAGIC)) throw Error('备份标识无效');
    const len = readU32(await take(4));
    if (!len || len > LIMIT) throw Error('manifest 大小无效');
    let parsed;
    try {
      parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await take(len)));
    } catch {
      throw Error('manifest JSON 无效');
    }
    validateManifest(parsed, { canonicalOrder: true });
    await sink.begin(parsed.data);
    for (const f of parsed.files) {
      const hash = createHash('sha256');
      await sink.open(f);
      let remaining = f.size;
      while (remaining) {
        const b = await take(Math.min(CHUNK, remaining));
        hash.update(b);
        await sink.write(b);
        remaining -= b.length;
      }
      if (hash.digest('hex') !== f.sha256) throw Error('文件摘要不符');
      await sink.close(f);
    }
    if (pending.length) throw Error('备份有多余数据');
    const tail = await iterator.next();
    ended = tail.done;
    if (!ended) throw Error('备份有多余数据');
    await sink.commit();
    return parsed.data;
  } catch (e) {
    await sink.abort();
    throw e;
  } finally {
    if (!ended) await iterator.return?.();
  }
}
