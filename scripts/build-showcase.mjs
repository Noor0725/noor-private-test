// Publish the dynamic presentation and separately authenticated text workspace; retain static source.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';
import {bundleChapters} from './bundle-chapters.mjs';
import {retiredStaticClient} from '../public/js/showcase-dynamic-only.js';
const output=path.resolve('dist-showcase');
if(fs.existsSync(output))throw Error('dist-showcase already exists; do not overwrite an existing build');
const shell=spawnSync(process.execPath,['scripts/build-shell.mjs','--public-dynamic-only'],{stdio:'inherit'});
if(shell.status!==0)throw Error('Shell build failed');
const {default:dynamicHtml}=await import('../lib/noor/shell-dynamic.mjs');
const showcaseHtml=html=>html.replace('<html ','<html data-showcase="true" ');
fs.cpSync('public',output,{recursive:true,errorOnExist:true,force:false,filter:source=>{
 const relative=path.relative('public',source).split(path.sep).join('/');
 // Keep older dynamic bundles for already-open tabs; omit the retired client
 // modules from every release and stale manifests that advertised such files.
 return relative!=='public-submit.html'&&!retiredStaticClient(relative)&&
  (!/^noor-visual\/[a-f0-9]{24}\/manifest\.json$/.test(relative)||
   JSON.parse(fs.readFileSync(source,'utf8')).core.every(asset=>!retiredStaticClient(asset.path)));
}});
// Keep the standalone letter's entry graph in one request; its Mac adapter loads on demand.
const letterOutput=path.join(output,'connect','bundles');
const letter=await build({
 entryPoints:['public/connect/connect.js'],outdir:letterOutput,entryNames:'[name]-[hash]',chunkNames:'chunk-[hash]',
 bundle:true,splitting:true,minify:true,metafile:true,format:'esm',platform:'browser',target:'es2022'
});
const [entry,entryInfo]=Object.entries(letter.metafile.outputs).find(([,item])=>item.entryPoint==='public/connect/connect.js');
const letterModules=entryInfo.imports.filter(item=>item.kind==='import-statement')
 .map(item=>'/connect/bundles/'+path.basename(item.path));
const letterEntry='/connect/bundles/'+path.basename(entry);
const letterPreloads=letterModules.map(url=>'<link rel="modulepreload" href="'+url+'">').join('\n  ');
const cover=await build({entryPoints:{cover:'public/connect/letter-cover.js'},outdir:letterOutput,entryNames:'[name]-[hash]',
 bundle:true,minify:true,metafile:true,format:'esm',platform:'browser',target:'es2022'});
const coverFile=Object.keys(cover.metafile.outputs)[0],coverEntry='/connect/bundles/'+path.basename(coverFile);
fs.copyFileSync(coverFile,path.join(output,'connect','letter-cover.js'));
fs.appendFileSync(path.join(output,'connect','connect.css'),'\n'+fs.readFileSync('public/css/letter-navigation.css','utf8'));
const letterIndex=path.join(output,'connect','index.html');
fs.writeFileSync(letterIndex,fs.readFileSync(letterIndex,'utf8').replace('  <link rel="stylesheet" href="/css/letter-navigation.css">\n','')
 .replace('<script type="module"',letterPreloads+'\n  <script type="module" data-cover-entry="'+coverEntry+'"').replace('/connect/connect.js',letterEntry));
// Keep previously published immutable module URLs available to open tabs.
const previousReleases={
 '6923d479c5f8fef9d5b184fb':'6a702307558c5b2cb879a5da0fa424329775598c9391b2744ddde5fb2fb3dd60',
 '76233438c58a3ef6c37a57b2':'286de9c53ae060a0d007e0a8db9afc0c046dd013750c7ec5adb700fab02365bd',
 'e33ee4643bdeec470735994c':'ecf9bc3d3353d19b73038dbd00eddfb4194b7688fb6820aa3bf1e06c63bfe8a6',
 'a9d69bc67e045e96107d71a6':'804ca720f0647d7a8001a5aaf2a1e35a7413ca012b76287382696a909c27949f',
 '147838a6eb7234de81383d1b':'895d7f7389058c141c564ab45962e124056281ca66859f5ebc01f723c7df9434',
 '131b1ebca03f18037ebae567':'0e89f53a907c9120a1be1ac0be832d00a3ea10d4b07e254ff23fb30988adc814',
 '6844cefadd2e58747e50a42d':'4b3b15d750a000095069d6b6d51b68f7706345d4aa0de2f066c9efddbde2f85d',
 '98c46d4a744e7c267fc68c58':'4d0793be64aca81a7148de717ee94ef0bc1dad59837b5b26ec36c5a0e16c79e0',
 'd453e68112bb6ea1330ad613':'3ce18e4682a7206c00a8eaa1d9ae3e10f61601e12874cba2e4f37f4586a90e88',
 'a69f9f714b487f358f5de27f':'20ce67321e0c20ddc25a37eccfb15a1a2a98c72643677f7baee1404d80e32c81',
 '41c4b703982c62b6d1d9279a':'b1c4f660459709efe095e76ab2cc17bddd3539d578c6ffaba4a7df0a980208e9',
 'c9bdd416c7f57815571c9c32':'b68018f1a847ec9150b96473628a6033c3a08270aaca8e91974ebd8463e7093b',
 'a0f63789877df5fa99dd875c':'1c6a560c9edbc8b9cbaf343bb057ac12c97791dac5039fda9cba325bf36c0bd7',
 '0cf46da39468470023161985':'00a11e6ecd64503791599d39e30669ba8b3e153e15a728ab90fd3f095ea4d5da',
 '4333598c38c06d3f7bf3bbf9':'c1cf29e493465a9bb6f8e08a60638647f3e336e477bd3db70b49b385adae0228',
 'b35b5ca79f73cfe5bd11a07b':'77be1e1721b19a3401f0779863999aac3dbc6245f878ee7a30180221c425f136',
 '252927f760ac811d93b4c76b':'1925ecfe1a3736d9e1b4f5057ee153a1b0f02c87ca30b42b4620933c8be75c9d',
 'bc795b22ca2b5d1757a1b7f4':'1c134b09ad0446d424c085936f32828c9b98e5b3c8fa069c49d7ad3fd6b1f425',
 '47129079097134768b970322':'11572c9ebfe75bf531f02d942d84d2468d4b5e4f7e591fe715d2d7f0baf213fa',
 'd59c9b1d4f970ca05b1181df':'6ce68bc57197250403f8c06a8642c3553a482feba25dd09a7ca6d6cbcc523afe',
 '032d238559d37114ee7ea26b':'bf217ab3aa2df4a8326024e3f33770868e88d979ab21779385aa529ee87e12b6',
 'b9088d3e36522a4e1ebd83d8':'f0a271843c1b809aa90b9624494da159157fa083ce16d0fe2f4826d977fd1fbe',
 '2f138569026f7b572375f0d1':'7de1821bbefddb6aaf57f5de51b47ead0e3dda550a672d0e5e46a7d58f2d5650',
 '6bb21d5f88f319dc597500d6':'0a9629022a9d5a87a1a9fef55d432cfb32f5016635d278a2f844fc996823c501',
 '658422b6e8f374991396c39c':'ff49a88a97df3ee662bdf5aa6d3a664a542338f40eb72c80fd4c70e0fdd03ff7',
 'e2bafdc225b9f432b248622b':'10baad065ccfcd1a96322b27c5b583c6efaf1523c11fc7ae93369898430d4958',
 '0064673a6b196787f9e9e88c':'3f6f3404b061429035a102de7875626d6ff51ba7dc36d9bd1a4d903602ca7fc0',
 'b05db546b9d6339e389ea817':'a5dc31373f8431d2a60754e02629accfc3eb2b787fc49a3043d4abbbd9e122a2',
 'cd8a5ede9a2f1942b937e46a':'b26b06630844043593b2429b9e7d7c16e18dd867234865b96c766d77c8680c57',
 '54d632b0950b88bd5ed0cb77':'393045f5b25498972783472eb4fe4a41f08ac4bfa58bceddfca66c829fdf9966',
 'a7efb36a844bb0471e018728':'cfe05a379db52e9b0c13312c2e1645bbc2b264d8c9d9a7728aaee994720cec65',
 '3d3aa507df8026e21c791330':'de4b2e5f38d54ae9216b2c6a36454e8a681cbbef3856a70e51c29608a94e9b80',
 '557d9c1b867c86b704129f61':'5b03cf7175950045766cbbec2153499572563335afb9a1dd2823bdc1057baec7',
 '4c68fb67e4027df95f308822':'c07d49ff6552ceb1a686751ab5cbeb373690911bc220394ddc583d8ca37ee6bd',
 '632838b060cc2af92fd455cc':'94c3667244dd7f45081997f7bd608c2859482f5af89a666bde0d8e802076d41f',
 'a06b2b2902f26dd577cc8ffa':'f6ba7bf49514a027de23f402f6c4067a8ff4187ada020f4f551ad6a96719944d',
 '4b40db320364bf4f61b4d3d9':'517fa1a0d137a1a10df9b1c9bf6fbc426bfed1556dc41e915cbbb5cc9d37baae',
 '95403cbbc0bacfd352d48f82':'f1a010d0b8a194d68a098cd962181813a81005e517647d442165d12a2fce6cb5',
 'a67af44d8aa17d7839320b87':'626dadc9c7cff650d64abaacea1c52b3c1ae58df1034c1806eb9b89e1c55c6b9',
 'e4531397cff4840f887cac09':'23fe053b928a76597338c403e1c1836ce51171572c057d09d2b155f5a99fda22',
 'd1a411d9e60447391d52ecfc':'a6db4485161b97a8970ef1f79b4cdb51c195cac0930380030130f487e3d7a2bc',
 'f2e1f8294ed731cec1967382':'f9ff11abca45e3943408b3a41750cdbfc64f26441d7d8afc11ff01bf92ee8337',
 '17c25ddaac6b8566321c8af4':'921a7bfcd298cd4b6e2776b1f6da468ff2811bb4e1510d69275bf54168a795d1',
 'f61820b9dc38206b93c7e59f':'9e3461e2fec2e6e165d626bed0543b26568f9f5f277c86b99b8b46dd6756956a',
 '43a7c271abd373c3a5b5bd5f':'13719e7baa49efbf511cfdd987a5c7c063b09e36a74fe8f1e629353d70be1117',
 'a399e01d8161e8118a1a5664':'5acc3890391daec1562ec66d786fb1782bc59fc9a49ca57e86a375b00542da05',
 'b606dd5b4f26547e4e4d2d72':'69a990d3eabea4916c969b8126f856d380f67982c9a9c2650e2f74578582fd53',
 '8af16efb181e4a079d21898d':'8c74f2d5137921f78bf2a316159bf63d8cd77a3ab82365efb59b3cdfb4b3eeb7',
 '82e0700631a1e66224a58d59':'3121585cf61b1e4c73f8836bda88d0c378f8afc152607e583d34afbe42755b94',
 '7c0edae580b9dbc33a3052de':'b57f144bb345d91fe4c5269a0a3aeadcf307c5475e006c0b846729dc97652840',
 'e94110beb91f58070966a442':'44b96423649d27f754c98e6d23bdb8b1916c5600ee84fcbe70b755cdeaab31ad',
 '63d0d4e4881b930eeb6a0b5f':'528c40db319e88661a9a577c0e2e1d3d33de4eb4b909737812dabbdedeca1edb',
 'c32bdebb91a6816ad0f489f1':'dc909a16ba59726846a2a4d10cc57e410fa21f8065523f3a1072024ff80474d8',
 '5b3695a99abbcfc7c830185a':'ded61f6d0f05b10defa41b55dd7ec0e5913370b71a0579ca86342074a721068f',
 '699da8d88256e353c16a0a4f':'1df61699c13b7a0bce2b81ab41748771aa0cad9798ced86feb43a57d6d02925c',
 '510fef5331d132dd342c48cc':'2930a84a032e35ad03c5acac87a27ce0d9181da50d35bfc43d597d158d729069',
 '92617d323f3d36b976318292':'3af562a7bcef1b77a458ef1f31bfcdfa42a66791a6002c6d25d535e169805712',
 'c6f6937b9485d9092e3fa830':'783adb5e80d77213ae4a050b27e7efe0c8b34c890f7dce185068ae7fa15cbe40',
 'd34d94f669c169d760289ad4':'8e6950185c5c1e9fec8fb2aa7f053869a61144f5ba22b2b263f1229d33165dd2',
 '33c3678bb97b17c5ce9487f4':'d8eae66a8ae4a4de98b7d40f19ef4e21e795b577c2c222cd0e1934b744269012',
 '4efbd2976ebafd240390d062':'df81f2ea8d256992bdffc6bbdff5460b39aead8e7a77bc2bb27b7cca57b8d1a9',
 '7e0f494ce5be1f4930c8fb9f':'c1f9d46296a1ce92587f50602b7bc35d9f832b562cd4938184ee20df41bba750',
};
for(const [release,digest] of Object.entries(previousReleases)){
 const previousArchive=path.resolve('scripts/compat',release+'.tar.gz');
 if(createHash('sha256').update(fs.readFileSync(previousArchive)).digest('hex')!==digest)throw Error('Visual release archive differs: '+release);
 if(!fs.existsSync(path.join(output,'noor-visual',release)))execFileSync('tar',['-xzf',previousArchive,'-C',path.join(output,'noor-visual')]);
}
const {html,scriptHashes:shellScriptHashes,release}=await bundleChapters(output,showcaseHtml(dynamicHtml));
const workspace='/noor-visual/'+release+'/workspace';
fs.writeFileSync(letterIndex,fs.readFileSync(letterIndex,'utf8').replace('</head>',
 '<meta name="noor-workspace-entry" content="'+workspace+'.js '+workspace+'.css">\n</head>'));
const letterHints='<meta name="noor-letter-modules" content="'+[coverEntry,letterEntry,...letterModules].join(' ')+'">';
fs.writeFileSync(path.join(output,'index.html'),html.replace('</head>',letterHints+'</head>'),{flag:'wx'});
await build({stdin:{contents:"export {default} from './worker/showcase.mjs'",resolveDir:process.cwd(),sourcefile:'pages-entry.mjs'},outfile:path.join(output,'_worker.js'),bundle:true,format:'esm',platform:'browser',target:'es2022',conditions:['worker','browser'],logLevel:'warning'});
fs.writeFileSync(path.join(output,'public-submit.html'),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/"><title>NOOR</title><body><a href="/">返回工作台</a></body></html>',{flag:'wx'});
// Pages uses _worker.js as the advanced-mode script. Workers assets must not publish it.
fs.writeFileSync(path.join(output,'.assetsignore'),'_worker.js\n',{flag:'wx'});
const policy=`default-src 'self'; script-src 'self' ${shellScriptHashes.join(' ')}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-src 'self' blob: https://view.officeapps.live.com; object-src 'none'; base-uri 'self'; form-action 'self'`;
fs.writeFileSync(path.join(output,'_headers'),`/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: same-origin\n  Content-Security-Policy: ${policy}\n/\n  Cache-Control: no-store\n/index.html\n  Cache-Control: no-store\n/noor-visual-sw.js\n  Cache-Control: private, no-store\n/noor-visual/*\n  Cache-Control: public, max-age=31536000, immutable\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n/connect/*\n  Referrer-Policy: no-referrer\n/connect/bundles/*\n  Cache-Control: public, max-age=31536000, immutable\n/connect/letter/envelope-v1.webp\n  Cache-Control: public, max-age=31536000, immutable\n`,{flag:'wx'});
console.log('Built the NOOR workspace and its Cloudflare worker.');
