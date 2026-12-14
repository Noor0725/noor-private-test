import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readBoundedBytes, sha256Hex } from '../../lib/noor/bytes.mjs';
import { readBody } from '../../lib/noor/agent-upload.mjs';

test('split UTF-8 at the byte limit survives JSON decoding and produces the canonical SHA-256', async () => {
  const text = JSON.stringify({ name: '工作区 🚀' });
  const bytes = new TextEncoder().encode(text);
  const stream = new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  assert.deepEqual(await readBody({ headers: new Headers(), body: stream }, bytes.length), JSON.parse(text));
  assert.equal(stream.locked, false);
  const hash = createHash('sha256').update(text).digest('hex');
  assert.equal(await sha256Hex(bytes), hash);
  assert.equal(await sha256Hex(text), hash);
});

test('over-limit streams cancel once, release locks and preserve the caller error', async () => {
  let cancelled = 0;
  const stream = new ReadableStream({
    pull(controller) {
      controller.enqueue(new Uint8Array(3));
    },
    cancel() {
      cancelled++;
      throw Error('cancellation failure');
    },
  });
  const expected = Error('too large');
  await assert.rejects(
    readBoundedBytes(stream, 5, () => expected),
    (error) => error === expected
  );
  assert.equal(cancelled, 1);
  assert.equal(stream.locked, false);
  const input = new Response(new Uint8Array([1, 2, 3]));
  assert.deepEqual(await readBoundedBytes(input.body, 3, () => expected), Uint8Array.of(1, 2, 3));
  assert.equal(input.body.locked, false);
});
