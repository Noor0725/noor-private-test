import {projectSceneSample,projectStripLight} from '../../public/js/round-scene.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {projectBackground,projectBackgroundMarkup,PROJECT_BG_POOL,PROJECT_DEFAULT_BACKGROUND} from '../../public/js/project-background-transform.js';

test('the selected artworks replace old covers and arbitrary attachments',()=>{
 const project={id:'custom',cover:'/assets/workflow/bg-08.webp'};
 const d={projects:[project],files:[{projectId:'custom',type:'image',currentVersionId:'current',versions:[{id:'current',url:'/diagram.jpg',previewImage:'/slide.png'}]}]};
 assert.equal(PROJECT_BG_POOL.length,16);assert.equal(new Set(PROJECT_BG_POOL).size,16);
 assert.equal(PROJECT_DEFAULT_BACKGROUND,PROJECT_BG_POOL[15]);
 assert.equal(projectBackground(project,d).src,PROJECT_BG_POOL[0]);
 for(const cover of ['/diagram.jpg','/deck.webp','https://unverified.example/photo.jpg','/assets/samples/prototype-v1.png',null]){
  project.cover=cover;
  assert.equal(projectBackground(project,d).src,PROJECT_BG_POOL[0]);
 }
});
test('album tracks precede the selected additional scene and all image files exist',()=>{
 assert.deepEqual(PROJECT_BG_POOL.slice(0,13).map(path=>Number(path.match(/(\d{2})\.(?:png|jpg)$/)[1])),Array.from({length:13},(_,i)=>i+1));
 assert.ok(PROJECT_BG_POOL[13].endsWith('/scene-02.jpg'));
 for(const path of PROJECT_BG_POOL)assert.ok(existsSync(new URL(`../../public${path}`,import.meta.url)),path);
});
test('project backgrounds use all selected artworks in stable order and then cycle',()=>{
 const d={projects:Array.from({length:17},(_,i)=>({id:String(i),name:'项目 '+i}))};
 assert.deepEqual(d.projects.map(p=>projectBackground(p,d).src),[...PROJECT_BG_POOL,PROJECT_BG_POOL[0]]);
});
test('missing covers stay distinct and stable when the displayed list is filtered',()=>{
 const d={projects:Array.from({length:6},(_,i)=>({id:String(i),name:'项目 '+i})),files:[]};
 const sources=d.projects.map(p=>projectBackground(p,d).src);
 assert.equal(new Set(sources).size,6);
 const html=projectBackgroundMarkup({d,list:[d.projects[4]]});
 assert.ok(html.includes(`src="${sources[4]}"`));
 assert.ok(!html.includes('项目 0'));
});
test('unsafe image schemes fall back and project text cannot create markup',()=>{
 const p={id:'p',name:'<img src=x onerror=alert(1)>',description:'" onclick="alert(1)',cover:'javascript:alert(1)'};
 const d={projects:[p],files:[]};
 assert.equal(projectBackground(p,d).src,projectBackground(p,d).fallback);
 const html=projectBackgroundMarkup({d,list:[p]});
 assert.ok(html.includes('&lt;img'));
 assert.ok(!html.includes('onclick="alert'));
 assert.ok(!html.includes('javascript:'));
});
test('empty project data renders an empty state without demo rows',()=>{
 const html=projectBackgroundMarkup({d:{projects:[],files:[]},list:[]});
 assert.match(html,/role="status">还没有项目。/);
 assert.match(projectBackgroundMarkup({d:{projects:[{id:'p'}],files:[]},list:[]}),/没有符合筛选条件的项目。/);
 assert.ok(!html.includes('data-project-id='));
});


test('the hover strip uses the visible photographic crop and the reader reuses its palette',()=>{
 const data=new Uint8ClampedArray(36*36*4);
 for(let i=0;i<36*36;i++)data.set(i<36*18?[10,20,30,255]:[180,210,240,255],i*4);
 let reads=0;
 const context={drawImage(){},getImageData(){reads++;return {data};}};
 const image={src:'same-origin-photo',naturalWidth:400,naturalHeight:800,
  ownerDocument:{createElement:()=>({getContext:()=>context})},
  getBoundingClientRect:()=>({width:400,height:600,left:0,top:0})};
 const sample=projectSceneSample(image);
 const strip=top=>projectStripLight(sample,image,{left:0,right:400,top,bottom:top+20});
 assert.ok(strip(315)<.1); // An object-fit:cover photo retains its native 800px height.
 assert.ok(strip(470)>.75);
 assert.equal(projectSceneSample(image),sample);
 assert.equal(reads,1);
 assert.ok(Number(sample.tone.split(' ')[2])>Number(sample.tone.split(' ')[0]));
});
