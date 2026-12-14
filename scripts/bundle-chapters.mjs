import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {build,transform} from 'esbuild';
import {editorialOpening} from '../public/js/editorial-opening.js';
import {chapterPreviews} from '../public/js/chapter-previews.js';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

export async function bundleChapters(output, sourceHtml) {
 const sourcePrefix = sourceHtml.match(/\/noor-visual\/[a-f\d]{24}\//)[0];
 const sourceDir = path.join(output, sourcePrefix);
 const source = JSON.parse(await fs.readFile(path.join(sourceDir,'manifest.json'),'utf8'));
 const assetRoot = '/assets/v-' + hash(JSON.stringify(source.assets)).slice(0,16) + '/';
 // Rewrite authored file references; predicates such as startsWith('/assets/') still accept saved URLs.
 const assetReference = /(?:\.\.\/|\.\/|\/)assets\/(?=[\w$])/g;
 const version = text => text.replace(assetReference,assetRoot);
 const sources = {name:'chapter-assets',setup(builder) {
  builder.onLoad({filter:/\.js$/,namespace:'file'},async args=>({contents:version(await fs.readFile(args.path,'utf8')),loader:'js'}));
  builder.onResolve({filter:/^\.\/static-(?:business|workspace-views|agent-entry)\.js$/},args=>({path:args.path,namespace:'retired-ui'}));
  builder.onLoad({filter:/.*/,namespace:'retired-ui'},()=>({contents:'export {};'}));
 }};
 const common = {bundle:true,format:'esm',platform:'browser',target:'es2022',write:false,minify:true,legalComments:'inline',plugins:[sources]};
 const bundleModule = async options => (await build({...common,...options})).outputFiles[0].contents;
 const [app,motion,worker] = await Promise.all([
  bundleModule({stdin:{contents:"import './js/cursor-trial.js';import {startWorkspace} from './js/app.js';await startWorkspace();",resolveDir:sourceDir},external:['./demo-motion.js']}),
  bundleModule({entryPoints:[path.join(sourceDir,'js/demo-motion.js')]}),
  bundleModule({entryPoints:[path.join(sourceDir,'js/visual-cache-sw-runtime.js')]})
 ]);
 const sheets = [];
 const cssTokens = new Set();
 const fonts=[];
 let html = sourceHtml.replace(/<(?:link rel="stylesheet" href="[^"]+"(?: media="[^"]+")?|meta data-dynamic-css="[^"]+")>/g,tag=>{
  const [,resource] = tag.match(/(?:href|data-dynamic-css)="([^"]+)"/);
  sheets.push({file:path.join(output,resource),media:tag.match(/ media="([^"]+)"/)?.[1]});
  return sheets.length === 1 ? '<!--CHAPTER_STYLE-->' : '';
 }).replace(/<script type="module" src="[^"]+"><\/script>/g,(tag)=>tag.includes('boot-dynamic')?'<!--CHAPTER_APP-->':'');
 const sheetText = await Promise.all(sheets.map(async ({file,media})=>{
  let css = version(await fs.readFile(file,'utf8')).replace(/url\((["']?)(\/assets\/[^()'"]+\.(?:png|jpe?g|webp))\1\)/gi,(literal,urlQuote,url)=>{
   const token = '--noor-art-' + hash(url).slice(0,10);
   cssTokens.add(token);
   return 'var('+token+','+literal+')';
  });
  css=css.replace(/@font-face\s*\{[^}]*\}/gi,rule=>{
   if(!/CormorantGaramond-Regular|JetBrainsMono-Bold/.test(rule))return rule;
   fonts.push(rule);return '';
  });
  return media?'@media '+media+'{'+css+'}':css;
 }));
 const gate = '[data-chapter-deferred]{'+[...cssTokens].sort().map(x=>x+':none').join(';')+'}';
 const css = (await transform(sheetText.join('\n')+'\n'+gate,{loader:'css',minify:true,target:'es2022',legalComments:'inline'})).code;
 const bundles=[['workspace.js',app,'text/javascript'],['demo-motion.js',motion,'text/javascript'],['cache-runtime.js',worker,'text/javascript'],['workspace.css',css,'text/css'],['chapter-fonts.css',fonts.sort().join('\n'),'text/css']];
 const release=hash(JSON.stringify([source.release,assetRoot,...bundles.map(([name,bytes])=>[name,hash(bytes)])])).slice(0,24);
 const prefix='/noor-visual/'+release+'/',dir=path.join(output,prefix);
 await fs.mkdir(dir,{recursive:true});
 const core=[];
 for(const [name,bytes,type] of bundles){
  await fs.writeFile(path.join(dir,name),bytes);
  core.push({path:prefix+name,type,size:Buffer.byteLength(bytes),sha256:hash(bytes)});
 }
 const assets=source.assets.map(item=>({...item,path:version(item.path)}));
 const manifest={schema:1,runtimeShell:true,release,core,assets};
 await fs.writeFile(path.join(dir,'manifest.json'),JSON.stringify(manifest));
 const oldWorker=await fs.readFile(path.join(output,'noor-visual-sw.js'),'utf8');
 const serviceWorker=oldWorker.replace(/from '[^']+'/, "from '"+prefix+"cache-runtime.js'").replace(/manifest:\{[^\n]+\},origin:self/, 'manifest:'+JSON.stringify(manifest)+',origin:self');
 if(!serviceWorker.includes(prefix+'workspace.js')||!serviceWorker.includes(assetRoot))throw Error('Invalid bundled worker manifest');
 await fs.writeFile(path.join(output,'noor-visual-sw.js'),serviceWorker);
 const opening = '<section id="chapter-overview" class="dynamic-chapter stream-layout-overview" data-chapter="overview" data-stream-palette="pearl" data-chapter-theme="paradise">'+editorialOpening()+'</section>';
 const poster = assetRoot+'motion/overview-source-hq-20261028-first-v1.webp';
 const preload = "if(document.documentElement.dataset.route==='overview'){const link=document.createElement('link');link.rel='preload';link.as='image';link.fetchPriority='high';link.href="+JSON.stringify(poster)+";document.head.append(link);}";
 const showOpening = "if(document.documentElement.dataset.route==='overview'){const view=document.getElementById('route-view');view.hidden=false;view.replaceChildren(document.getElementById('first-overview').content);}";
 const projectPreview=chapterPreviews['projects/revelation/scene-03.jpg'][2];
 html=version(html.replace(/url\('\.\/assets\/projects\/revelation\/scene-03\.jpg'\)/,"url('data:image/webp;base64,"+projectPreview+"')"))
  .replace('<!--CHAPTER_STYLE-->','<link rel="stylesheet" href="'+prefix+'workspace.css"><link data-chapter-fonts="'+prefix+'chapter-fonts.css">')
  .replace('<!--CHAPTER_APP-->','<script type="module" src="'+prefix+'workspace.js"></script>')
  .replace(/(<script>[\s\S]*?)(<\/script>)/,(_all,script,end)=>script+preload+end)
  .replace('<script>(()=>{const root=document.documentElement;const overview=', '<template id="first-overview">'+version(opening)+'</template>\n<script>(()=>{const root=document.documentElement;const overview=')
  .replace(/(<script>\(\(\)=>\{const root=document.documentElement;const overview=[\s\S]*?\}\)\(\);)(<\/script>)/,(_all,script,end)=>script+showOpening+end);
 if(!html.includes(showOpening)||!html.includes(preload)||!html.includes(prefix+'workspace.js'))throw Error('Incomplete chapter shell');
 const scriptHashes=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([,code])=>"'sha256-"+createHash('sha256').update(code).digest('base64')+"'");
 return {html,scriptHashes,release,assetRoot};
}
