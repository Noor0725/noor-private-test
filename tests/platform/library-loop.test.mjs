import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {emptyPersonalWorkspace} from '../../public/js/personal-workspace.js';
import {renderPage} from '../../public/js/workflow-views.js';
import {libraryPage} from '../../public/js/library-index.js';
import {libraryLoopEligible,libraryLoopItems,materialPreview,materialKind} from '../../public/js/library-loop-view.js';
import {renderNightWorkspacePage} from '../../public/js/night-workspace.js';
const seed=JSON.parse(fs.readFileSync('public/data/workspace-v1.json'));
function fixture(n){return {isDemo:true,preferences:{reducedMotion:false},projects:[{id:'p',name:'Project'}],workspace:{materials:Array.from({length:n},(_,i)=>{const m=structuredClone(seed.materials[0]);m.id='test-'+i;m.currentVersionId+='-test'+i;m.versions.forEach(v=>v.id+='-test'+i);return m;}),references:[{materialId:'test-0',projectId:'p'}]}};}
const q=new URLSearchParams('view=files&type=text');
test('every nonempty result loops regardless of motion preferences; empty results do not mount an engine',()=>{
 for(const [n,eligible]of [[0,false],[1,true],[2,true],[3,true],[7,true],[8,true]]){const d=fixture(n),before=JSON.stringify(d);assert.equal(libraryLoopEligible(d,q),eligible);assert.equal(JSON.stringify(d),before);}
 const d=fixture(8);assert.equal(libraryLoopEligible(d,new URLSearchParams('view=files&q=absent')),false);
 assert.equal(libraryLoopEligible(d,new URLSearchParams('selected=test-0')),false);
 d.preferences.reducedMotion=true;assert.equal(libraryLoopEligible(d,q),true);
 const prior=globalThis.matchMedia;globalThis.matchMedia=()=>({matches:true});try{assert.equal(libraryLoopEligible(d,q),true);}finally{globalThis.matchMedia=prior;}
});
test('all filtered records loop beyond the old page boundary; detail URLs resolve exact versions',()=>{
 const d=fixture(57),before=JSON.stringify(d),items=libraryLoopItems(d,q);assert.equal(items.length,57);
 for(let i=0;i<items.length;i++){const params=new URLSearchParams(items[i].link.split('?')[1]);assert.equal(params.has('page'),false);const page=libraryPage(d,params);assert.equal(page.selected.id,'test-'+i);assert.equal(page.selected.currentVersionId,seed.materials[0].currentVersionId+'-test'+i);}
 assert.equal('subtitle' in items[0],false);assert.equal(JSON.stringify(d),before);
});
test('material details preview the selected workspace version in full',()=>{
 const data=emptyPersonalWorkspace(),material=fixture(1).workspace.materials[0];
 data.workspace.materials.push(material);
 for(const version of material.versions){
  const query=new URLSearchParams({type:'text',view:'files',selected:material.id,version:version.id});
  const html=renderPage(data,['library'],query);
  const body=html.match(/<pre class="text-document">([\s\S]*?)<\/pre>/)?.[1];
  assert.equal(body,version.content);
 }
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

test('text previews contain current source content; fallback covers include the escaped filename and document icon',()=>{
 const svg=decodeURIComponent(materialPreview({type:'text',name:'notes.md'},{label:'v2',content:'# A real heading\n\nOnly this document content & details'}).split(',')[1]);
 assert.match(svg,/A real heading/);assert.match(svg,/Only this document content &amp; details/);assert.doesNotMatch(svg,/>TEXT</);
 const fallback=decodeURIComponent(materialPreview({type:'pdf',name:'Report <draft>.pdf'},{}).split(',')[1]);
 assert.match(fallback,/Report &lt;draft&gt;.pdf/);assert.match(fallback,/<path/);
});

test('empty categories and searches show only the existing empty message, with no ordinary list or loop engine markup',()=>{
 const d=fixture(0),ui={e:String},html=renderNightWorkspacePage(d,['library'],q,ui);
 assert.match(html,/暂无符合条件的资料/);assert.doesNotMatch(html,/vloop__scrolling-container|library-directory-row|night-pagination/);
 const source=fs.readFileSync('public/js/library-loop.js','utf8')+fs.readFileSync('public/js/library-loop-view.js','utf8');
 assert.doesNotMatch(source,/prefers-reduced-motion|reducedMotion|libraryMotionQuiet/);
});
