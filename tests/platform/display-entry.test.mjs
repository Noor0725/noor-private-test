import test from 'node:test';
import assert from 'node:assert/strict';
import {navigateDisplayMode} from '../../public/js/display-mode.js';
test('mode navigation keeps path and hash, changes mode only on arrival',()=>{
 const before=globalThis.location;let assigned='';
 globalThis.location={href:'https://noor.example/?foo=bar#/projects/p1?tab=tasks',assign:url=>{assigned=url;}};
 try{navigateDisplayMode('dynamic');const u=new URL(assigned);assert.equal(u.searchParams.get('display'),'dynamic');assert.equal(u.searchParams.get('foo'),'bar');assert.equal(u.hash,'#/projects/p1?tab=tasks');}
 finally{if(before===undefined)delete globalThis.location;else globalThis.location=before;}
});
test('theme preview can select an explicit static page without touching saved data',()=>{
 const before=globalThis.location;let assigned='';globalThis.location={href:'https://noor.example/#/settings',assign:url=>{assigned=url;}};
 try{navigateDisplayMode('static','#/projects');const u=new URL(assigned);assert.equal(u.searchParams.get('display'),'static');assert.equal(u.hash,'#/projects');assert.throws(()=>navigateDisplayMode('invalid'));}
 finally{if(before===undefined)delete globalThis.location;else globalThis.location=before;}
});

test('explicit entry takes precedence without overwriting legacy preference',async()=>{
 const before=globalThis.location;globalThis.location={href:'https://noor.example/?display=static#/projects/p1'};
 try{const {readDisplayMode}=await import('../../public/js/display-mode.js');const old={getItem:()=> 'dynamic'};assert.equal(readDisplayMode(old),'static');globalThis.location.href='https://noor.example/?display=dynamic#/projects/p1';assert.equal(readDisplayMode({getItem:()=> 'static'}),'dynamic');globalThis.location.href='https://noor.example/#/projects/p1';assert.equal(readDisplayMode(old),'dynamic');}
 finally{if(before===undefined)delete globalThis.location;else globalThis.location=before;}
});
