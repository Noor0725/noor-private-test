// Run only against the isolated synthetic server on localhost:4195.
import assert from 'node:assert/strict';
const root='http://127.0.0.1:4195';
for(const [mode,boot,forbidden] of [['static','boot-static.js',/data-dynamic-css|boot-dynamic\.js/],['dynamic','boot-dynamic.js',/data-static-css|boot-static\.js|<template id="shell-/],['legacy','boot-legacy.js',null]]){
 const response=await fetch(root+(mode==='legacy'?'/?old=1':`/?display=${mode}`));assert.equal(response.status,200);const html=await response.text();assert.ok(html.includes(boot));if(forbidden)assert.doesNotMatch(html,forbidden);console.log(mode,'HTTP',response.status,'entry',boot,'html bytes',Buffer.byteLength(html));
}
const headers={'cookie':'noor_closure_synthetic_user=1'};
const a=await (await fetch(root+'/api/noor/state',{headers})).json(),b=await (await fetch(root+'/api/noor/state',{headers})).json();
assert.deepEqual(a,b);console.log('same synthetic state revision',a.revision,'projects',a.data.projects.length,'activities',a.data.activities.length);
