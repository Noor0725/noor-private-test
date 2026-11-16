import test from 'node:test';
import assert from 'node:assert/strict';
import {projectBackground,projectBackgroundMarkup} from '../../public/js/project-background-transform.js';

test('only verified photographs can override the ordered pool; attached images are never backgrounds',()=>{
 const project={id:'custom',cover:'/assets/workflow/bg-08.webp'};
 const d={projects:[project],files:[{projectId:'custom',type:'image',currentVersionId:'current',versions:[{id:'current',url:'/diagram.jpg',previewImage:'/slide.png'}]}]};
 assert.equal(projectBackground(project,d).src,'/assets/workflow/bg-08.webp');
 for(const cover of ['/diagram.jpg','/deck.webp','https://unverified.example/photo.jpg','/assets/samples/prototype-v1.png',null]){
  project.cover=cover;
  assert.equal(projectBackground(project,d).src,'/assets/workflow/bg-01.webp');
 }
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
 assert.ok(html.includes('暂无符合条件的项目'));
 assert.ok(!html.includes('data-project-id='));
});
