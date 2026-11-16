import fs from 'node:fs';import {createHash} from 'node:crypto';
import './build-theme-split.mjs';
import './build-library-loop.mjs';
import {buildVisualRelease} from './build-visual-cache.mjs';
import {PAGE_THEMES,THEME_STYLES} from '../public/js/page-theme-config.js';
const themes=JSON.stringify(PAGE_THEMES),styles=JSON.stringify(Object.keys(THEME_STYLES));
const head=`(()=>{const entry=new URL(location.href);document.documentElement.dataset.displayMode=entry.searchParams.get('display')==='static'||entry.pathname.endsWith('/static.html')?'static':'dynamic';const pages=${themes},valid=${styles};const route=(location.hash.replace(/^#\\/?/,'').split(/[/?]/)[0]||'overview');const page=pages[route]||pages.overview;let choice;try{const saved=JSON.parse(localStorage.getItem('noor.page-themes.v1')||localStorage.getItem('noor.page-themes.v0')||'null');const raw=(saved?.pages||saved?.mapping||saved||{})[route];choice=typeof raw==='object'?raw?.id:raw;}catch{}const style=valid.includes(choice)?choice:page.id;document.documentElement.dataset.route=Object.hasOwn(pages,route)?route:'overview';document.documentElement.dataset.style=style;document.documentElement.dataset.layout=page.id;document.querySelector('meta[name="color-scheme"]').content=style==='paradise'?'light':'dark';})();`;
const body=`(()=>{const root=document.documentElement,id=root.dataset.style,t=document.getElementById('shell-'+id);if(root.dataset.displayMode!=='dynamic'){if(!t)return;for(const [target,source]of [['.identity','.identity'],['.hero','.hero'],['#page-backdrop','.theme-backdrop']]){document.querySelector(target).replaceChildren(...t.content.querySelector(source).cloneNode(true).childNodes);}document.getElementById('page-backdrop').hidden=id==='black';root.dataset.shellStyle=id;document.getElementById('page-theme-label').textContent=(${JSON.stringify(THEME_STYLES)})[id].name;const chapter=document.querySelector('.hero .chapter');if(chapter){const page=(${themes})[root.dataset.route];chapter.querySelector('small').textContent='CHAPTER '+page.chapter;chapter.querySelector('strong').textContent=page.label;}}const overview=root.dataset.route==='overview';document.querySelector('.stats').hidden=!overview;document.querySelector('.workspace-grid').hidden=!overview;const view=document.getElementById('route-view');view.hidden=overview;if(!overview&&!(root.dataset.displayMode==='dynamic'&&root.dataset.route==='projects')){const heading=document.createElement('h2');heading.textContent=(${themes})[root.dataset.route].label;heading.id='page-title';view.replaceChildren(heading);}document.getElementById('workspace-scope-bar').innerHTML='<p role="status" aria-live="polite" hidden></p>';})();`;
const template=fs.readFileSync('noor-shell.html','utf8');
const visual=buildVisualRelease();
const makeShell=mode=>{
 let source=template;
 if(mode!=='legacy'){
  source=source.replace('./js/boot-legacy.js',`./js/boot-${mode}.js`);
  source=source.replace(/<meta data-static-css="([^"]+)" data-dynamic-css="([^"]+)">/g,(_,stat,dyn)=>`<meta data-${mode}-css="${mode==='static'?stat:dyn}">`);
  source=source.replace(/<meta data-(static|dynamic)-css="[^"]+">/g,match=>match.includes(`data-${mode}-css=`)?match:'');
 }
 if(mode==='dynamic'){
  const before=source;source=source.replace(/<template id="shell-[^"]+">[\s\S]*?<\/template>/g,'');
  if(before===source)throw Error('static theme templates not found');
  source=source.replace(/<aside class="sidebar"[\s\S]*?<\/aside>/,'<aside class="sidebar" hidden></aside>');
  source=source.replace(/<header class="hero">[\s\S]*?<\/header>/,'<header class="hero" hidden></header>');
  source=source.replace(/<section class="stats"[\s\S]*?<\/section>/,'<section class="stats" hidden></section>');
  source=source.replace(/<div class="workspace-grid">[\s\S]*?<\/div>\s*(?=<div id="route-view")/,'<div class="workspace-grid" hidden></div>\n    ');
  if(source.includes('class="approval-note"')||source.includes('id="project-count"'))throw Error('static UI not removed from dynamic shell');
 }
 return visual.rewriteShell(source.replace('<!-- THEME_HEAD_BOOTSTRAP -->','<script>'+head+'</script>').replace('<!-- THEME_BODY_BOOTSTRAP -->','<script>'+body+'</script>'));
};
const hashes=[head,body].map(s=>"'sha256-"+createHash('sha256').update(s).digest('base64')+"'");
for(const mode of ['legacy','static','dynamic']){
 const file=mode==='legacy'?'lib/noor/shell.mjs':`lib/noor/shell-${mode}.mjs`;
 fs.writeFileSync(file,'export const shellScriptHashes='+JSON.stringify(hashes)+';\nexport default '+JSON.stringify(makeShell(mode))+';\n');
}
console.log('Generated independent static/dynamic shells and compatible legacy shell.');
