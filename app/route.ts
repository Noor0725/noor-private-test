import {READ_ONLY_MAINTENANCE} from '../lib/noor/write-policy.mjs';
import shell,{shellScriptHashes} from '../lib/noor/shell.mjs';
import staticShell from '../lib/noor/shell-static.mjs';
import dynamicShell from '../lib/noor/shell-dynamic.mjs';
export const dynamic='force-dynamic';
export async function GET(request: Request){
 const mode=new URL(request.url).searchParams.get('display');
 const selected=mode==='static'?staticShell:mode==='dynamic'?dynamicShell:shell;
 const content=READ_ONLY_MAINTENANCE?selected.replace('<section class="stats"','<aside class="notice" role="status">只读维护中：可查看和下载，所有写入已暂停。 <a href="/api/noor/maintenance-backup">下载兼容完整备份</a></aside><section class="stats"'):selected;
 return new Response(content,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':`default-src 'self'; script-src 'self' ${shellScriptHashes.join(' ')}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-src 'self' blob: https://view.officeapps.live.com; object-src 'none'; base-uri 'self'; form-action 'self'`}});
}
