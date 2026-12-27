import {authorizeAgent} from './agent-upload.mjs';
import {BUSINESS_OWNER_ID as owner} from './upload-workspace.mjs';
import {machineWorkspace} from './service.mjs';
import {catalogPage,previewRow,selectedRows,checkChecksum} from './ppt-catalog.mjs';
import {assetKey,checkedManifest,privateAssets,validatePicks,requirePpt,PptLibraryError} from './ppt-manifest.mjs';
import {roundInputsChanged} from '../../public/js/project-rounds.js';
import {Sha256} from '../../public/js/sha256-stream.js';
import {readBoundedBytes,sha256Hex} from './bytes.mjs';

const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',Vary:'Authorization'};
const reply=(body,status=200)=>Response.json(body,{headers,status});
const current=(a,b)=>a.asset_id===b.id&&a.version_id===b.version&&a.digest===b.sha256;

async function forRound(env,agent,params,pick){
  const projectId=params.get('projectId'),number=Number(params.get('round'));
  requirePpt(projectId&&Number.isSafeInteger(number)&&number>0,400,'请提供对应项目和轮次');
  const {data}=await machineWorkspace({DB:env.NOOR_DB},owner);
  const record=data.projectRounds?.find(p=>p.projectId===projectId);
  const round=record?.rounds.at(-1);
  requirePpt(round?.pptSelection&&record.rounds.length===number&&!record.finalRound&&!round.decision&&
    data.projects.some(p=>p.id===projectId&&p.lifecycle==='active')&&!roundInputsChanged(data,projectId,round)&&
    (agent==='grok-bot'||round.assignments.some(a=>a.agent===agent)),
    403,'仅限本轮已分配任务');
  const rows=await selectedRows(env,owner,projectId,number,round.pptSelection);
  return rows.find(r=>current(r,pick));
}

async function content(object,f){
  requirePpt(object&&object.size===f.size,409,'对象与清单不一致');
  checkChecksum(object,f);
  if(f.size<=4*1024*1024){
    const b=await readBoundedBytes(object.body,f.size,()=>new PptLibraryError(409,'文件大小不符'));
    requirePpt(b.length===f.size&&await sha256Hex(b)===f.sha256,409,'素材校验失败');
    return b;
  }
  // For large files do not buffer a presentation in the Worker. The client also verifies
  // SHA-256 before renaming its temporary file. A failed stream can never be a valid deck.
  const hash=new Sha256();let size=0;
  return object.body.pipeThrough(new TransformStream({
    transform(chunk,controller){
      size+=chunk.byteLength;
      requirePpt(size<=f.size,409,'文件长度异常');
      hash.update(chunk);controller.enqueue(chunk);
    },
    flush(){requirePpt(size===f.size&&hash.hex()===f.sha256,409,'文件校验失败');},
  }));
}

export async function handlePptLibrary(request,env,agent,action){
  try{
    await authorizeAgent(request,env,agent);
    requirePpt(request.method==='GET',405,'素材入口只读');
    const params=new URL(request.url).searchParams;
    if(action==='catalog'){
      requirePpt(agent==='grok-bot',403,'仅限派单负责人浏览');
      return reply(await catalogPage(env,params));
    }
    requirePpt(action==='file',404,'无此入口');
    requirePpt(privateAssets(env),503,'独立素材区尚未绑定');
    const pick={id:params.get('id'),version:params.get('version'),sha256:params.get('sha256')};
    validatePicks([pick]);
    const browsing=agent==='grok-bot'&&!params.has('projectId')&&!params.has('round');
    const row=browsing?await previewRow(env.NOOR_DB,pick):await forRound(env,agent,params,pick);
    requirePpt(row,404,'找不到可用的素材版本');
    const m=await checkedManifest(row),f=m.files.find(item=>item.slot===params.get('slot'));
    requirePpt(f&&(!browsing||f.kind!=='deck'),403,'此对象不在授权范围');
    const obj=await env.NOOR_PPT_ASSETS.get(assetKey(m,f));
    const ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','text/markdown':'md'}[f.mime]||'pptx';
    const how=f.mime.startsWith('image/')?'inline':'attachment';
    return new Response(await content(obj,f),{headers:{...headers,'Content-Type':f.mime,
      'Content-Length':String(f.size),'Content-Security-Policy':"default-src 'none'; sandbox",
      'Content-Disposition':how+'; filename="'+m.id+'-'+m.version+'-'+f.slot+'.'+ext+'"',
      'X-Content-SHA256':f.sha256}});
  }catch(e){
    if(e instanceof PptLibraryError)return reply({error:e.message},e.status);
    return reply({error:e.status===401?'智能体验证失败':'素材服务暂不可用'},e.status||503);
  }
}
