// Read-only checks of preserved baseline files; writes only this candidate's QA result.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const baseline=JSON.parse(fs.readFileSync(path.join(root,'qa/baseline.json')));
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const changed=[],missing=[],counts={};
for(const [file,expected] of Object.entries(baseline.protected)){
 const group=file.split('/outputs/')[1]?.split('/')[0]??'other';counts[group]=(counts[group]??0)+1;
 if(!fs.existsSync(file))missing.push(file);else if(hash(file)!==expected)changed.push(file);
}
const adaptedFiles=Object.entries(baseline.sourceFiles).filter(([p,h])=>!fs.existsSync(path.join(root,p))||hash(path.join(root,p))!==h).map(([p])=>p).sort();
const maintenance=path.resolve(root,'../NOOR_v0.5.3_r2_platform_maintenance');
const bindingChecks=[root,maintenance].map(p=>{const config=JSON.parse(fs.readFileSync(path.join(p,'dist/server/wrangler.json')));return {candidate:path.basename(p),d1:config.d1_databases.map(b=>b.binding),r2:config.r2_buckets.map(b=>b.binding),compiledWorkerSha256:hash(path.join(p,'dist/server',config.main)),manifestSha256:hash(path.join(p,'.openai/hosting.json')),migrationSha256:hash(path.join(p,'drizzle/0002_status_tables.sql')),hostedStatusDisabled:/HOSTED_STATUS_ENABLED\s*=\s*false/.test(fs.readFileSync(path.join(p,'lib/status/host-policy.mjs'),'utf8'))};});
const result={protectedFiles:Object.keys(baseline.protected).length,counts,changed,missing,adaptedFiles,bindingChecks,passed:changed.length===0&&missing.length===0&&bindingChecks.every(b=>JSON.stringify(b.d1)==='["DB"]'&&JSON.stringify(b.r2)==='["BUCKET"]'&&b.hostedStatusDisabled)&&bindingChecks[0].migrationSha256===bindingChecks[1].migrationSha256&&bindingChecks[0].manifestSha256===bindingChecks[1].manifestSha256};
fs.writeFileSync(path.join(root,'qa/preservation-final.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
if(!result.passed)process.exitCode=1;
