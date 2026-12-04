import fs from 'node:fs';
import {PROJECT_ENTRY_TTL,bootProjectEntry,projectEntryId,projectEntryKey,readProjectEntry,validProjectPalette} from '../public/js/project-entry.js';
import './build-library-loop.mjs';import {createHash} from 'node:crypto';
import './build-theme-split.mjs';
import {buildVisualRelease} from './build-visual-cache.mjs';
import {PAGE_THEMES,THEME_STYLES} from '../public/js/page-theme-config.js';
const themes=JSON.stringify(PAGE_THEMES),styles=JSON.stringify(Object.keys(THEME_STYLES));
const projectEntry=`if(location.hash==='#workflows')history.replaceState(history.state,'',location.pathname+location.search+'#/workflows');`;
const projectBoot=`const PROJECT_ENTRY_TTL=${PROJECT_ENTRY_TTL},projectEntryKey=${projectEntryKey.toString()};${projectEntryId.toString()};${readProjectEntry.toString()};${validProjectPalette.toString()};const id=projectEntryId(location.hash);if(id&&document.documentElement.dataset.displayMode==='dynamic'){let snapshot;try{snapshot=readProjectEntry(sessionStorage,id);}catch{}(${bootProjectEntry.toString()})(window,validProjectPalette(snapshot?.palette)?snapshot:null);}`;
const head=`(()=>{${projectEntry}try{const at=Number(sessionStorage.getItem('noor.letter-arrival'));sessionStorage.removeItem('noor.letter-arrival');if(at&&Math.abs(Date.now()-at)<8000)document.documentElement.dataset.letterArrival='';}catch{}const entry=new URL(location.href),only=document.documentElement.dataset.dynamicOnly==='true';if(only&&entry.searchParams.get('display')==='static'){entry.searchParams.delete('display');history.replaceState(history.state,'',entry.pathname+entry.search+entry.hash);}document.documentElement.dataset.displayMode=!only&&(entry.searchParams.get('display')==='static'||entry.pathname.endsWith('/static.html'))?'static':'dynamic';const pages=${themes},valid=${styles};const route=(location.hash.replace(/^#\\/?/,'').split(/[/?]/)[0]||'overview');const page=pages[route]||pages.overview;let choice;try{const saved=JSON.parse(localStorage.getItem('noor.page-themes.v1')||localStorage.getItem('noor.page-themes.v0')||'null');const raw=(saved?.pages||saved?.mapping||saved||{})[route];choice=typeof raw==='object'?raw?.id:raw;}catch{}const style=valid.includes(choice)?choice:page.id;document.documentElement.dataset.route=Object.hasOwn(pages,route)?route:'overview';document.documentElement.dataset.style=style;document.documentElement.dataset.layout=page.id;document.querySelector('meta[name="color-scheme"]').content=style==='paradise'?'light':'dark';})();`;
const body=`(()=>{const root=document.documentElement,id=root.dataset.style,t=document.getElementById('shell-'+id);if(root.dataset.displayMode!=='dynamic'){if(!t)return;for(const [target,source]of [['.identity','.identity'],['.hero','.hero'],['#page-backdrop','.theme-backdrop']]){document.querySelector(target).replaceChildren(...t.content.querySelector(source).cloneNode(true).childNodes);}document.getElementById('page-backdrop').hidden=id==='black';root.dataset.shellStyle=id;document.getElementById('page-theme-label').textContent=(${JSON.stringify(THEME_STYLES)})[id].name;const chapter=document.querySelector('.hero .chapter');if(chapter){const page=(${themes})[root.dataset.route];chapter.querySelector('small').textContent=page.chapter?'CHAPTER '+page.chapter:'PREFERENCES';chapter.querySelector('strong').textContent=page.label;}}const overview=root.dataset.route==='overview';document.querySelector('.stats').hidden=!overview;document.querySelector('.workspace-grid').hidden=!overview;const view=document.getElementById('route-view');view.hidden=overview;if(!overview&&!(root.dataset.displayMode==='dynamic'&&root.dataset.route==='projects')){const heading=document.createElement('h2');heading.textContent=(${themes})[root.dataset.route].label;heading.id='page-title';view.replaceChildren(heading);}document.getElementById('workspace-scope-bar').innerHTML='<p role="status" aria-live="polite" hidden></p>';})();`;
const template=fs.readFileSync('noor-shell.html','utf8');
const dynamicOnly=process.argv.includes('--public-dynamic-only');
const publicHead=head.replace("!only&&(entry.searchParams.get('display')==='static'||entry.pathname.endsWith('/static.html'))?'static':'dynamic'","'dynamic'");
const publicBody=body.replace(/^\(\(\)=>\{const root=.*?const overview=/,"(()=>{const root=document.documentElement;const overview=");
if(dynamicOnly&&(publicHead===head||publicBody===body))throw Error('Public dynamic bootstrap could not be isolated');
const prepareHead=script=>script.replace(/\}\)\(\);$/,projectBoot+'})();');
const prepareBody=script=>script.replace('view.hidden=overview;','view.hidden=overview||root.hasAttribute("data-project-entry");');
const scripts=dynamicOnly?[prepareHead(publicHead),prepareBody(publicBody)]:[prepareHead(head),prepareBody(body)];
const visual=buildVisualRelease({dynamicOnly});
const makeShell=mode=>{
 let source=dynamicOnly?template.replace('<html ','<html data-dynamic-only="true" '):template;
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
 return visual.rewriteShell(source.replace('<!-- THEME_HEAD_BOOTSTRAP -->','<script>'+scripts[0]+'</script>').replace('<!-- THEME_BODY_BOOTSTRAP -->','<script>'+scripts[1]+'</script>'));
};
const hashes=scripts.map(s=>"'sha256-"+createHash('sha256').update(s).digest('base64')+"'");
for(const mode of dynamicOnly?['dynamic']:['legacy','static','dynamic']){
 const file=mode==='legacy'?'lib/noor/shell.mjs':`lib/noor/shell-${mode}.mjs`;
 fs.writeFileSync(file,'export const shellScriptHashes='+JSON.stringify(hashes)+';\nexport default '+JSON.stringify(makeShell(mode))+';\n');
}
console.log(dynamicOnly?'Generated public dynamic shell.':'Generated independent static/dynamic shells and compatible legacy shell.');
