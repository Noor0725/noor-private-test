import test from 'node:test';import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';import {PassThrough} from 'node:stream';
import {createHttpsTransport} from '../../lib/status/https-transport.mjs';
import {STATUS_HTTPS_TARGET} from '../../lib/status/fixed-target.mjs';
import {submitOnce} from '../../lib/status/submit-once.mjs';
import {signStatus} from '../../lib/status/contract.mjs';
import {handleSourceStatus} from '../../lib/status/service.mjs';
import {setupStatus,event,KEYS} from './fixtures.mjs';
const passage='SYNTHETIC_ONLY_SITES_PASSAGE_NOT_REAL';
function fakeWire(handler){
 const calls=[];return {calls,requestImpl(options,receive){const req=new EventEmitter();req.destroyed=false;req.destroy=()=>{req.destroyed=true;};req.end=body=>{calls.push({options,body:Buffer.from(body),req});queueMicrotask(async()=>{try{await handler({options,body,req,reply(status=202,text='{}',headers={'content-type':'application/json'}){if(req.destroyed)return;const res=new PassThrough();res.statusCode=status;res.headers=headers;receive(res);if(text!==null&&!res.destroyed)res.end(text);return res;}});}catch{req.emit('error',Error('SYNTHETIC_PRIVATE_FAILURE '+passage));}});};return req;}};
}
function raw(url=STATUS_HTTPS_TARGET,overrides={}){const body=JSON.stringify(event());return new Request(url,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','X-Noor-Source-Id':'hermes','X-Noor-Source-Signature':signStatus(body,KEYS.hermes)},body,...overrides});}
function submit(transport,ev=event()){return submitOnce({sourceId:'hermes',event:ev,key:KEYS.hermes,transport});}
test('real HTTPS adapter fixes destination/path/TLS and separates passage from source proof; simulated wire only',async()=>{
 const h=setupStatus();try{const f=fakeWire(async({options,body,reply})=>{const response=await handleSourceStatus(new Request(STATUS_HTTPS_TARGET,{method:'POST',headers:options.headers,body}),h.runtime);reply(response.status,await response.text());});const r=await submit(createHttpsTransport({passageToken:passage,requestImpl:f.requestImpl}));assert.equal(r.ok,true);assert.equal(f.calls.length,1);const {options,body}=f.calls[0];assert.equal(options.protocol,'https:');assert.equal(options.hostname,new URL(STATUS_HTTPS_TARGET).hostname);assert.equal(options.path,'/api/status-report');assert.equal(options.port,443);assert.equal(options.rejectUnauthorized,true);assert.equal(options.agent,false);assert.equal(options.headers['OAI-Sites-Authorization'],'Bearer '+passage);assert.equal(options.headers.Authorization,undefined);assert.equal(options.headers.Cookie,undefined);assert.equal(options.headers['X-Noor-Source-Signature'],signStatus(body,KEYS.hermes));assert.ok(!body.includes(Buffer.from(KEYS.hermes)));assert.ok(!JSON.stringify(r).includes(passage));}finally{h.close();}
});
test('foreign origins, URL credentials, query changes, HTTP, wrong routes/methods and forwarded headers never reach transport',async()=>{
 const f=fakeWire(()=>{}),t=createHttpsTransport({passageToken:passage,requestImpl:f.requestImpl});for(const url of ['https://evil.invalid/api/status-report',STATUS_HTTPS_TARGET+'?token=x',STATUS_HTTPS_TARGET.replace('https:','http:'),STATUS_HTTPS_TARGET.replace('https://','https://name:secret@'),STATUS_HTTPS_TARGET.replace('/api/status-report','/api/noor/state')])await assert.rejects(async()=>t(raw(url)),/target_or_method_refused|includes credentials/);
 await assert.rejects(t(new Request(STATUS_HTTPS_TARGET,{method:'GET',redirect:'error'})),/target_or_method_refused/);await assert.rejects(t(raw(STATUS_HTTPS_TARGET,{redirect:'follow'})),/target_or_method_refused/);const r=raw();r.headers.set('Authorization','SYNTHETIC_ONLY_SHOULD_NOT_FORWARD');await assert.rejects(t(r),/request_headers_refused/);assert.equal(f.calls.length,0);
});
test('every redirect is terminal with one request and never follows its Location or exposes a credential',async()=>{
 for(const status of [301,302,303,307,308]){const f=fakeWire(({reply})=>reply(status,'',{'location':'https://evil.invalid/collect','content-type':'text/html'}));const r=await submit(createHttpsTransport({passageToken:passage,requestImpl:f.requestImpl}));assert.equal(r.code,'redirect_refused');assert.equal(r.retryable,false);assert.equal(f.calls.length,1);assert.ok(!JSON.stringify(r).includes(passage));}
});
test('total deadline bounds both missing response and stalled response body; no automatic retry',async()=>{
 for(const handler of [()=>{},({reply})=>reply(200,null)]){const f=fakeWire(handler),t=createHttpsTransport({passageToken:passage,timeoutMs:20,requestImpl:f.requestImpl}),started=Date.now(),r=await submit(t);assert.equal(r.code,'transport_timeout');assert.equal(r.exitCode,75);assert.ok(Date.now()-started<1000);assert.equal(f.calls.length,1);assert.equal(f.calls[0].req.destroyed,true);}
});
test('commit then timeout and explicit retry reuse identical event bytes and yield one stored event',async()=>{
 const h=setupStatus();try{let attempt=0;const f=fakeWire(async({options,body,reply})=>{const res=await handleSourceStatus(new Request(STATUS_HTTPS_TARGET,{method:'POST',headers:options.headers,body}),h.runtime);if(++attempt>1)reply(res.status,await res.text());});const t=createHttpsTransport({passageToken:passage,timeoutMs:30,requestImpl:f.requestImpl});assert.equal((await submit(t)).code,'transport_timeout');assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_status_events').get().n,1);const again=await submit(t);assert.equal(again.disposition,'duplicate');assert.equal(f.calls.length,2);assert.ok(f.calls[0].body.equals(f.calls[1].body));assert.equal(h.sql.prepare('SELECT COUNT(*) n FROM noor_status_events').get().n,1);}finally{h.close();}
});
test('oversize and malformed responses, auth rejection and thrown private errors produce bounded safe receipts',async()=>{
 for(const [handler,code]of [[({reply})=>reply(200,'x'.repeat(4097)),'response_too_large'],[({reply})=>reply(200,'not JSON'),'ambiguous_response'],[({reply})=>reply(200,'<html>login</html>',{'content-type':'text/html'}),'ambiguous_response'],[({reply})=>reply(401,JSON.stringify({error:passage,retryable:false})),'source_auth_failed'],[()=>{throw Error(KEYS.hermes+passage);},'transport_failed']]){const f=fakeWire(handler),r=await submit(createHttpsTransport({passageToken:passage,requestImpl:f.requestImpl}));assert.equal(r.code,code);assert.ok(!JSON.stringify(r).includes(KEYS.hermes));assert.ok(!JSON.stringify(r).includes(passage));assert.equal(f.calls.length,1);}
});
test('injected configuration is validated without env/file lookup; cancelled calls send nothing',async()=>{
 for(const token of ['',passage+'\nBAD','contains spaces'])assert.throws(()=>createHttpsTransport({passageToken:token}),/transport_configuration_invalid/);const f=fakeWire(()=>{}),c=new AbortController();c.abort();const r=raw(STATUS_HTTPS_TARGET,{signal:c.signal});await assert.rejects(createHttpsTransport({passageToken:passage,requestImpl:f.requestImpl})(r),/transport_aborted/);assert.equal(f.calls.length,0);
});
