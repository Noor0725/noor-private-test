import {assetKey,checkedManifest,privateAssets,requirePpt,isPptStandard,validatePicks} from './ppt-manifest.mjs';
import {contentRoute} from '../../public/js/presentation-guidance.js';
import {approvedSampleIndex} from '../../public/js/presentation-order.js';
import {orderTemplates} from '../../public/js/order-templates.js';
import {matchesTopic,searchPhrase,vocabulary} from '../../public/js/library-terms.js';
import {UPLOAD_ROOT} from '../../public/js/upload-contract.js';

const allowed="status='active' AND (valid_until IS NULL OR valid_until>?)";
const deliverable="status IN ('active','retained') AND (valid_until IS NULL OR valid_until>?)";
const lookup=(db,sql,...args)=>db.prepare(sql).bind(...args);
const byKey='SELECT * FROM noor_ppt_assets WHERE asset_id=? AND version_id=? AND digest=? AND ';

function relevantStandards(search,topic){
  return orderTemplates.filter(t=>isPptStandard(t)&&(!topic||t.id===topic))
    .map(t=>({t,keys:vocabulary(t.id,t.name,[t.label+'模板',t.label+'母版'])}))
    .filter(({keys})=>!search.literal||matchesTopic(search,keys))
    .sort((a,b)=>Number(b.keys.includes(search.joined))-Number(a.keys.includes(search.joined)))
    .map(({t})=>({id:t.id,name:t.name,direction:t.direction,outline:t.outline,acceptance:t.acceptance,contentRoute:contentRoute(t.id)}));
}

export async function catalogPage(env,params){
  const q=params.get('q')||'',topic=params.get('topic')||'',page=Number(params.get('page')||1);
  requirePpt(Number.isSafeInteger(page)&&page>=1&&page<=100000&&q.length<=96&&topic.length<=100,
    400,'检索词或页码无效');
  const search=searchPhrase(q);
  requirePpt(search.parts.length<=20,400,'请缩短检索条件');
  const standards=relevantStandards(search,topic);
  if(!privateAssets(env))return {storage:'unbound',standards,items:[],page,more:false};
  if(search.literal&&!search.parts.length)return {storage:'private',standards,items:[],page,more:false};
  const filters=[allowed],values=[Date.now()];
  if(topic){filters.push('topic=?');values.push(topic);}
  for(const w of search.parts){
    filters.push('instr(terms,?)>0');
    values.push(/^[a-z0-9]+$/.test(w)?' '+w+' ':w);
  }
  const rows=await lookup(env.NOOR_DB,'SELECT * FROM noor_ppt_assets WHERE '+filters.join(' AND ')+
    ' ORDER BY (instr(terms,?)>0) DESC,published_at DESC,asset_id ASC LIMIT 21 OFFSET ?',
    ...values,' '+search.joined+' ',(page-1)*20).all();
  const items=await Promise.all(rows.results.slice(0,20).map(row=>describe(row,'grok-bot')));
  return {storage:'private',standards,items,page,more:rows.results.length>20};
}

async function describe(row,agent,scope){
  const m=await checkedManifest(row);
  const pick={id:m.id,version:m.version,sha256:row.digest};
  const files=m.files.filter(f=>scope||f.kind!=='deck').map(f=>{
    const query=new URLSearchParams({...pick,slot:f.slot,...scope});
    return {...f,path:UPLOAD_ROOT+'/'+agent+'/ppt/file?'+query};
  });
  return {pick,topic:m.topic,title:m.label,usage:m.usage,tags:m.tags,until:m.until,
    template:m.files.some(f=>f.kind==='deck'),files};
}

// Retired versions can follow an existing pick into a revision or confirmed full round.
// A new project cannot select them. Revocation always takes precedence.
function priorSelection(project,round){
  const refs=project?.rounds.slice(0,round-1).filter(r=>r.pptSelection&&r.decision);
  return refs?.at(-1)?.pptSelection?.operationId||'';
}
const selectable="(status='active' OR (status='retained' AND EXISTS (SELECT 1 FROM noor_ppt_choices c"+
  ' WHERE c.owner_id=? AND c.project_id=? AND c.operation_id=? AND c.asset_id=noor_ppt_assets.asset_id'+
  ' AND c.version_id=noor_ppt_assets.version_id AND c.digest=noor_ppt_assets.digest)))'+
  ' AND (valid_until IS NULL OR valid_until>?)';

export async function preparePptChoices(env,owner,body,data,result){
  if(!['roundAssign','roundIntake'].includes(body.action))return;
  const {projectId,round}=result,project=data.projectRounds.find(p=>p.projectId===projectId);
  const picks=body.args?.pptAssets;
  const index=approvedSampleIndex(project);
  const anchor=index>=0?project.rounds[index]:null;
  if(anchor){
    const locked=anchor.pptSelection;
    requirePpt((locked?.count||0)===(picks?.length||0),409,'请沿用已确认样稿的选材，如需换版请重新确认样稿');
    if(locked){
      const expected=await selectedRows(env,owner,projectId,index+1,locked);
      requirePpt(expected.every((r,i)=>r.asset_id===picks[i]?.id&&r.version_id===picks[i]?.version&&
        r.digest===picks[i]?.sha256),409,'全稿素材与确认样稿不一致');
    }
  }
  if(picks===undefined)return;
  validatePicks(picks);
  requirePpt(privateAssets(env),503,'独立素材区尚未绑定');
  const revision=priorSelection(project,round);
  const bind=p=>[p.id,p.version,p.sha256,owner,projectId,revision,Date.now()];
  const bucket=env.NOOR_PPT_ASSETS;
  for(const p of picks){
    const row=await lookup(env.DB,byKey+selectable,...bind(p)).first();
    requirePpt(row,409,'选中版本不可用，请重新核对预览和授权');
    const m=await checkedManifest(row);
    // Only HEAD, never copy into the project bucket. A missing file must fail before dispatch.
    for(const f of m.files){
      const head=await bucket.head(assetKey(m,f));
      requirePpt(head&&head.size===f.size,409,'所选素材尚未完整就绪');
      checkChecksum(head,f);
    }
  }
  // Execute under the same owner/revision guard as the order and its idempotency receipt.
  // A concurrent withdrawal produces a NOT NULL failure and rolls back the entire batch.
  return (guard,guardArgs)=>picks.map((p,i)=>lookup(env.DB,
    'INSERT INTO noor_ppt_choices(owner_id,project_id,round_number,operation_id,rank,asset_id,version_id,digest) '+
    'SELECT ?,?,?,?,?,?,?,(SELECT digest FROM noor_ppt_assets WHERE asset_id=? AND version_id=? AND digest=? AND '+
    selectable+') WHERE '+guard,
    owner,projectId,round,body.operationId,i,p.id,p.version,...bind(p),...guardArgs));
}

export function checkChecksum(object,file){
  const sum=object.checksums?.sha256;
  if(sum){
    const value=Array.from(new Uint8Array(sum),b=>b.toString(16).padStart(2,'0')).join('');
    requirePpt(value===file.sha256,409,'R2 校验值不符');
  }
}

export async function selectedRows(env,owner,projectId,round,selection){
  requirePpt(privateAssets(env),503,'独立素材区尚未绑定');
  const rows=(await lookup(env.NOOR_DB,
    'SELECT a.* FROM noor_ppt_choices c JOIN noor_ppt_assets a ON a.asset_id=c.asset_id AND '+
    'a.version_id=c.version_id AND a.digest=c.digest WHERE c.owner_id=? AND c.project_id=? '+
    'AND c.round_number=? AND c.operation_id=? AND '+deliverable+' ORDER BY c.rank',
    owner,projectId,round,selection.operationId,Date.now()).all()).results;
  requirePpt(rows.length===selection.count,409,'选中版本缺失、到期或已撤回');
  return rows;
}
export async function describeSelection(env,owner,projectId,round,selection,agent){
  const rows=await selectedRows(env,owner,projectId,round,selection);
  return Promise.all(rows.map(row=>describe(row,agent,{projectId,round:String(round)})));
}

export async function previewRow(db,pick){
  validatePicks([pick]);
  return lookup(db,byKey+allowed,pick.id,pick.version,pick.sha256,Date.now()).first();
}
