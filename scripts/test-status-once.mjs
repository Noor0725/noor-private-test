// Executable demonstration using public synthetic placeholders only; no network.
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import assert from 'node:assert/strict';
import {runOnce,freshEvent} from '../tests/status/cli-harness.mjs';
const qa=fileURLToPath(new URL('../qa/',import.meta.url));fs.mkdirSync(qa,{recursive:true});const dir=fs.mkdtempSync(path.join(qa,'single-run-evidence-'));
const event=freshEvent('grok'),failed=await runOnce(dir,{source:'grok',input:{event},scenario:'response-loss'});assert.equal(failed.code,75);assert.equal(fs.readdirSync(path.join(dir,'outbox')).length,1);
const retry=await runOnce(dir,{source:'grok',input:{retryEventId:event.eventId}});assert.equal(retry.code,0);assert.equal(retry.result.disposition,'duplicate');assert.equal(fs.readdirSync(path.join(dir,'outbox')).length,0);
const evidence={syntheticOnly:true,networkUsed:false,credentialTransport:'private inherited pipe fd3; event fd4; no key in argv, logs or persisted files',runs:[failed.result,retry.result],localState:path.basename(dir)};
fs.writeFileSync(path.join(qa,'single-run-result.json'),JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify(evidence,null,2));
