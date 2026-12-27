import test from 'node:test';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {stageMaterial} from '../../scripts/plan-ppt-material.mjs';
import {checkedManifest} from '../../lib/noor/ppt-manifest.mjs';

test('private material planner keeps names and paths outside D1, never treats local references as reusable',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'ppt-stage-')),sql=new DatabaseSync(':memory:');
  try{
    sql.exec(readFileSync('drizzle/0103_ppt_assets.sql','utf8'));
    const input=join(dir,'index.json');
    const project={id:'school-review',version:'2026-12',topic:'standard-school-report',label:"Reading team's evidence",
      usage:'一页观察、一页作品',tags:['校内','作品'],rights:'original',licenceRef:'created-01',until:null,
      clearance:{teamReuse:true,privacyCleared:true,editionReviewed:true},
      files:[{kind:'body',slot:'inside',name:'original-image.png'},{kind:'design',slot:'rules',name:'DESIGN.md'}]};
    const stage=async change=>{
      await writeFile(input,JSON.stringify({...project,...change}));
      return stageMaterial(input);
    };
    await writeFile(join(dir,'original-image.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'));
    await writeFile(join(dir,'DESIGN.md'),'# 试验性版式\n\n让学生作品成为主图');
    const plan=await stage({});
    assert.ok(!plan.sql.includes('original-image.png')&&!plan.sql.includes('DESIGN.md')&&!plan.sql.includes(dir));
    sql.exec(plan.sql);
    const row=sql.prepare('SELECT * FROM noor_ppt_assets').get();
    const record=await checkedManifest(row);
    assert.equal(record.label,project.label);assert.match(row.terms,/学校汇报/);
    assert.equal(row.digest,plan.pick.sha256);
    assert.ok(plan.objects.every(o=>o.key.endsWith(o.sha256)));
    await assert.rejects(stage({rights:'local-only'}),/本机/);
    await assert.rejects(stage({clearance:{privacyCleared:true}}),/本机/);
    await assert.rejects(stage({until:1}),/到期/);
    await assert.rejects(stage({files:[{name:'../other.pptx',slot:'deck',kind:'deck'}]}),/同目录/);
    await writeFile(join(dir,'DESIGN.md'),'# /Users/owner/source');
    await assert.rejects(stage({}),/私有定位/);
    assert.equal(sql.prepare('SELECT count(*) AS n FROM noor_ppt_assets').get().n,1);
  }finally{sql.close();await rm(dir,{recursive:true,force:true});}
});
