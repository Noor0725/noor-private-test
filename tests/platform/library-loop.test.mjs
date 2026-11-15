import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {libraryPage} from '../../public/js/library-index.js';
import {libraryLoopEligible,libraryLoopItems,materialPreview,materialKind} from '../../public/js/library-loop-view.js';
import {renderNightWorkspacePage} from '../../public/js/night-workspace.js';
const seed=JSON.parse(fs.readFileSync('public/data/workspace-v1.json'));
function fixture(n){return {isDemo:true,preferences:{reducedMotion:false},projects:[{id:'p',name:'Project'}],workspace:{materials:Array.from({length:n},(_,i)=>{const m=structuredClone(seed.materials[0]);m.id='test-'+i;m.currentVersionId+='-test'+i;m.versions.forEach(v=>v.id+='-test'+i);return m;}),references:[{materialId:'test-0',projectId:'p'}]}};}
const q=new URLSearchParams('view=files&type=text');
test('seven stays ordinary; eight activates; filtering and reduced motion fall back without mutation',()=>{
 for(const [n,eligible]of [[0,false],[7,false],[8,true]]){const d=fixture(n),before=JSON.stringify(d);assert.equal(libraryLoopEligible(d,q),eligible);assert.equal(JSON.stringify(d),before);}
 const d=fixture(8);assert.equal(libraryLoopEligible(d,new URLSearchParams('view=files&q=absent')),false);
 assert.equal(libraryLoopEligible(d,new URLSearchParams('selected=test-0')),false);
 d.preferences.reducedMotion=true;assert.equal(libraryLoopEligible(d,q),false);
});
test('all filtered records loop beyond the old page boundary; detail URLs resolve exact versions',()=>{
 const d=fixture(57),before=JSON.stringify(d),items=libraryLoopItems(d,q);assert.equal(items.length,57);
 for(let i=0;i<items.length;i++){const params=new URLSearchParams(items[i].link.split('?')[1]);assert.equal(params.has('page'),false);const page=libraryPage(d,params);assert.equal(page.selected.id,'test-'+i);assert.equal(page.selected.currentVersionId,seed.materials[0].currentVersionId+'-test'+i);}
 assert.match(items[0].subtitle,/文字资料 \/ Project \/ 未记录日期/);assert.equal(JSON.stringify(d),before);
});
test('images retain authenticated endpoints and original bytes; documents use covers or existing thumbnails',()=>{
 const image={name:'photo.png',type:'image'};
 assert.equal(materialPreview(image,{attachment:{fileId:'private-id',mime:'image/png'}}),'/api/noor/files/private-id?preview=1');
 assert.equal(materialPreview(image,{attachment:{mime:'image/png',base64:'AAAA'}}),'data:image/png;base64,AAAA');
 assert.equal(materialPreview(image,{url:'./assets/samples/library-structure-v1.svg'}),'https://ethansilas.com/assets/samples/library-structure-v1.svg');
 const ppt={type:'restricted',name:'slides.pptx'},doc={type:'restricted',name:'notes.docx'},pdf={type:'pdf',name:'report.pdf'};
 assert.equal(materialKind(ppt,{}),'PPT');assert.notEqual(materialPreview(ppt,{}),materialPreview(doc,{}));assert.notEqual(materialPreview(pdf,{}),materialPreview(doc,{}));
 assert.equal(materialPreview(pdf,{previewImage:'./assets/samples/manual-v1.png'}),'https://ethansilas.com/assets/samples/manual-v1.png');
 assert.equal(materialPreview(pdf,{thumbnailUrl:'/assets/thumb.png'}),'https://ethansilas.com/assets/thumb.png');
 assert.match(materialPreview(pdf,{thumbnailUrl:'https://external.test/tracker'}),/^data:image\/svg\+xml,/);
});
test('existing category cards remain when the library is large',()=>{
 const d=fixture(8),e=String,ui={e,url:(p,q)=>'#/'+p+'?'+new URLSearchParams(q),a:(p,t)=>'<a>'+t+'</a>'};
 const html=renderNightWorkspacePage(d,['library'],new URLSearchParams(),ui);assert.equal((html.match(/class="library-atlas-entry /g)||[]).length,3);assert.doesNotMatch(html,/class=".*vloop/);
});
