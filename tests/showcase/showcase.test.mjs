import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker from '../../worker/showcase.mjs';
test('private APIs remain unavailable even for writes',async()=>{for(const [path,method] of [['/api','GET'],['/api/noor/state','GET'],['/api/noor/command','POST'],['/api/noor/public/files','POST']]){const res=await worker.fetch(new Request('https://example.test'+path,{method}));assert.equal(res.status,503);assert.equal(res.headers.get('cache-control'),'no-store');}});
test('bundled input is labelled synthetic and root selects dynamic',()=>{const sample=JSON.parse(fs.readFileSync('public/data/workflow-v3.json'));assert.equal(sample.isDemo,true);const html=fs.readFileSync('dist-showcase/index.html','utf8');assert.match(html,/dataset\.displayMode='dynamic'/);assert.match(html,/noor-visual/);});
test('public submission cannot be mistaken for working upload',()=>{const html=fs.readFileSync('dist-showcase/public-submit.html','utf8');assert.match(html,/尚未接通/);assert.doesNotMatch(html,/<form/i);});

test('normal display assets are delegated to the hosting platform',async()=>{const result=await worker.fetch(new Request('https://example.test/'),{ASSETS:{fetch:async()=>new Response('asset',{status:200})}});assert.equal(await result.text(),'asset');assert.equal((await worker.fetch(new Request('https://example.test/',{method:'POST'}),{})).status,405);});
