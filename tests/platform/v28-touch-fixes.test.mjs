import test from 'node:test';
import assert from 'node:assert/strict';
import {shortIdentifier,identifierMarkup,mountIdentifierCopy} from '../../public/js/identifier-copy.js';
import {mountVideoFrameCover} from '../../public/js/video-frame-cover.js';
import {renderNightBusiness} from '../../public/js/night-business.js';
import {dynamicAppearance} from '../../public/js/dynamic-settings.js';

test('identifier presentation is bounded but copy receives the original and only confirms after fulfillment',async()=>{
 const full='local-54fea972f4a4a49e09a096585ea6688fcbcaf864308d0e135c5d2b552bc2f0e5';
 assert.equal(shortIdentifier('12345678901234567890'),'12345678901234567890');
 assert.equal(shortIdentifier(full),'local-54...c2f0e5');
 assert.match(identifierMarkup('<unsafe"&'+'a'.repeat(30)),/&lt;unsafe&quot;&amp;/);
 let handler,finish,passed;
 const status={textContent:''},button={disabled:false,dataset:{copyIdentifier:full},parentElement:{querySelector:()=>status}};
 const root={addEventListener:(_k,f)=>handler=f,removeEventListener:()=>handler=null,contains:b=>b===button};
 const dispose=mountIdentifierCopy(root,{writeText:txt=>{passed=txt;return new Promise(resolve=>finish=resolve);}});
 const promise=handler({target:{closest:()=>button},preventDefault(){},stopPropagation(){}});
 assert.equal(passed,full);assert.equal(status.textContent,'');assert.equal(button.disabled,true);
 finish();await promise;assert.equal(status.textContent,'已复制完整标识');assert.equal(button.disabled,false);dispose();assert.equal(handler,null);
});
test('clipboard denial is reported and keeps the full identifier available',async()=>{
 let handler;const status={textContent:''},button={dataset:{copyIdentifier:'full-id'},parentElement:{querySelector:()=>status}};
 const root={addEventListener:(_k,f)=>handler=f,removeEventListener(){},contains:()=>true};
 mountIdentifierCopy(root,{writeText:async()=>{throw Error('denied');}});
 await handler({target:{closest:()=>button},preventDefault(){},stopPropagation(){}});
 assert.equal(status.textContent,'复制失败，请重试');assert.equal(button.dataset.copyIdentifier,'full-id');assert.equal(button.disabled,false);
});
test('activity cover waits for a decoded frame, remains on pause, returns on buffering and survives replay',()=>{
 const events=new Map(),callbacks=new Map();let id=0;
 const video={readyState:1,error:null,addEventListener:(k,f)=>events.set(k,f),removeEventListener:k=>events.delete(k),requestVideoFrameCallback:f=>{callbacks.set(++id,f);return id;},cancelVideoFrameCallback:i=>callbacks.delete(i)};
 const figure={dataset:{}},stop=mountVideoFrameCover(video,figure);
 const event=k=>events.get(k)?.();const paint=()=>{const batch=[...callbacks.values()];callbacks.clear();batch.forEach(f=>f());};
 assert.equal(figure.dataset.videoFrame,'pending');event('loadedmetadata');assert.equal(callbacks.size,0);
 video.readyState=2;event('loadeddata');assert.equal(figure.dataset.videoFrame,'pending');paint();assert.equal(figure.dataset.videoFrame,'ready');
 event('pause');assert.equal(figure.dataset.videoFrame,'ready');event('waiting');assert.equal(figure.dataset.videoFrame,'pending');
 event('playing');paint();assert.equal(figure.dataset.videoFrame,'ready');event('ended');assert.equal(figure.dataset.videoFrame,'ready');
 event('emptied');assert.equal(figure.dataset.videoFrame,'pending');event('playing');stop();assert.equal(callbacks.size,0);assert.equal(events.size,0);
});
test('artifact list shows every real file as a thin-row view, preserves filters and opens existing detail',()=>{
 const files=Array.from({length:9},(_,i)=>({id:'f'+i,name:'文件 '+i,projectId:'p',currentVersionId:'v'+i,versions:[{id:'v'+i,label:'v1',at:'2026-10-30T00:00:00Z'}]}));
 const d={isDemo:true,projects:[{id:'p',name:'合成项目'}],files,approvals:[]};
 const opts={page:'artifacts',d,q:new URLSearchParams('project=p&q=keep'),list:files,selected:null,parts:{filters:'filter',detail:'existing-detail'}};
 const html=renderNightBusiness(opts);assert.equal((html.match(/class="night-file-ledger-row"/g)||[]).length,9);assert.doesNotMatch(html,/night-file-group|night-file-icon/);
 assert.match(html,/所属项目/);assert.match(html,/更新时间/);assert.match(html,/#\/artifacts\?project=p&amp;q=keep&amp;selected=f8/);
 const detail=renderNightBusiness({...opts,selected:files[8]});assert.match(detail,/existing-detail/);assert.match(detail,/#\/artifacts\?project=p&amp;q=keep/);
});
test('dynamic appearance exposes three core cards and nine editable styles in a closed advanced disclosure',()=>{
 const html=dynamicAppearance({preferences:{density:'standard',reducedMotion:false}});
 assert.equal((html.match(/class="dynamic-setting-card"/g)||[]).length,3);
 assert.match(html,/<details class="dynamic-advanced-settings">/);assert.doesNotMatch(html,/<details[^>]+\bopen\b/);
 assert.equal((html.match(/data-page-theme=/g)||[]).length,9);
 for(const id of ['density','reduced-motion','cursor-style','cursor-reset','display-mode'])assert.ok(html.includes('id="'+id+'"'),id);
 for(const action of ['theme-save','theme-cancel','theme-defaults'])assert.ok(html.includes('data-action="'+action+'"'));
});
