// Workers-safe SHA-256 and byte helpers. The showcase bundle is built for the
// Workers runtime and must not import node:crypto or Buffer.
import { Sha256 } from '../../public/js/sha256-stream.js';

function toBytes(data) {
  if (typeof data === 'string') return new TextEncoder().encode(data);
  if (data instanceof Uint8Array) return data;
  throw Error('摘要输入无效');
}
export function createHash(algorithm) {
  if (algorithm !== 'sha256') throw Error('不支持的摘要算法');
  const hash = new Sha256();
  return {
    update(data) {
      hash.update(toBytes(data));
      return this;
    },
    digest(encoding) {
      if (encoding !== 'hex') throw Error('不支持的摘要编码');
      return hash.hex();
    },
  };
}
export function decodeLatin1(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let text = '';
  for (let i = 0; i < view.length; i++) text += String.fromCharCode(view[i]);
  return text;
}

export async function sha256(value) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', toBytes(value)));
}

export async function sha256Hex(value) {
  return Array.from(await sha256(value), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// Keep stream cleanup and byte accounting identical for fixed buffers and the
// large, incrementally decoded JSON upload. Callers own wire-specific errors.
export async function* boundedChunks(stream, limit, tooLarge) {
  const reader = stream.getReader();
  let size = 0,
    finished = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        finished = true;
        return;
      }
      size += value.byteLength;
      if (size > limit) throw tooLarge();
      yield value;
    }
  } finally {
    if (!finished) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function readBoundedBytes(stream, limit, tooLarge) {
  const buffer = new Uint8Array(limit);
  let size = 0;
  for await (const chunk of boundedChunks(stream, limit, tooLarge)) {
    buffer.set(chunk, size);
    size += chunk.byteLength;
  }
  return buffer.subarray(0, size);
}
