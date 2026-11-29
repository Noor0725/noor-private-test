import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {it} from 'node:test';
import assert from 'node:assert/strict';

it('verifies the Python completion hook, explicit files and idempotent partial recovery', async()=>{
  const test=fileURLToPath(new URL('./finish_client.py',import.meta.url));
  const {stderr}=await promisify(execFile)('python3',[test],{timeout:20000});
  assert.match(stderr,/OK/);
});
