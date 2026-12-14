import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

test('architecture guard resolves aliases, re-exports and lazy imports and rejects reverse dependencies', t=>{
 const root=mkdtempSync(join(tmpdir(),'noor-graph-'));
 t.after(()=>rmSync(root,{force:true,recursive:true}));
 execFileSync('git',['init','-q'],{cwd:root});
 for (const folder of ['public/js','lib','worker']) mkdirSync(join(root,folder),{recursive:true});
 const write=(file,source)=>writeFileSync(join(root,file),source);
 const scan=()=>{
  const result=spawnSync(process.execPath,[resolve('scripts/architecture.mjs'),'--json'],{cwd:root,encoding:'utf8'});
  return {...JSON.parse(result.stdout),status:result.status};
 };
 write('lib/logic.mts',"export * from '../public/js/project-rounds.js';");
 write('worker/main.ts',"import '@/lib/logic.mjs';");
 write('public/js/project-rounds.js','export const version=1;');
 write('public/js/app.js',"import('./project-rounds.js');");
 const clean=scan();
 assert.equal(clean.status,0);
 assert.equal(clean.summary.edges,3);
 write('public/js/project-rounds.js',"import('./app.js'); fetch('/state');");
 write('lib/logic.mts',"export * from '../public/js/app.js';");
 const dirty=scan();
 assert.equal(dirty.status,1);
 assert.deepEqual(dirty.cycles,[['public/js/app.js','public/js/project-rounds.js']]);
 assert.ok(dirty.violations.some(line=>line.includes('lib/logic.mts -> public/js/app.js')));
 assert.ok(dirty.violations.some(line=>line.includes('project-rounds.js -> fetch')));
});
