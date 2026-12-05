import {prepareWorkspace, workspaceIntent, UploadError} from './upload-workspace.mjs';
import {isAgentEventId} from '../../public/js/agent-activity-client.js';
import {agentSpec} from '../../public/js/agent-spec.js';
export {UploadError} from './upload-workspace.mjs';
// NOOR agent upload contract (shared by Pages Functions and tests). No secrets here:
// each agent's token is read from its own environment variable at request time.
export const AGENTS=Object.freeze({
  'antigravity':{label:'Antigravity',tokenEnv:'NOOR_UPLOAD_TOKEN_ANTIGRAVITY'},
  'codex':{label:'Codex',tokenEnv:'NOOR_UPLOAD_TOKEN_CODEX'},
  'grok-bot':{label:'Grok Bot',tokenEnv:'NOOR_UPLOAD_TOKEN_GROK_BOT'}
});
export const TARGETS=Object.freeze(['handoff','artifact','library']);
export const LIMITS=Object.freeze({title:160,summary:2000,textBytes:30000,fileBytes:10*1024*1024,idempotencyKey:128});
const enc=new TextEncoder();
const json=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
async function sha256Hex(bytes){const d=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,'0')).join('');}
async function sameSecret(a,b){if(typeof a!=='string'||typeof b!=='string'||!a||!b)return false;const [x,y]=await Promise.all([sha256Hex(enc.encode(a)),sha256Hex(enc.encode(b))]);let diff=0;for(let i=0;i<x.length;i++)diff|=x.charCodeAt(i)^y.charCodeAt(i);return diff===0;}
function bearer(request){const h=request.headers.get('Authorization')||'';const m=/^Bearer\s+(.+)$/i.exec(h);return m?m[1].trim():'';}

function independentUploadToken(env,agent){
  const current=env[AGENTS[agent].tokenEnv];
  return typeof current==='string' && current.length>0 &&
    Object.entries(AGENTS).every(([slug,spec])=>slug===agent || env[spec.tokenEnv]!==current);
}

// Only the token configured for THIS agent opens THIS agent's path.
export async function authorizeAgent(request,env,agent){
  const spec=Object.hasOwn(AGENTS,agent)&&AGENTS[agent];if(!spec)throw new UploadError(404,'unknown_agent','未知的智能体入口');
  const expected=env[spec.tokenEnv];
  if(!expected)throw new UploadError(503,'not_configured',`${spec.label} 上传入口尚未配置`);
  if(!independentUploadToken(env,agent))
    throw new UploadError(503,'token_collision','请为每个智能体分别配置独立的 Token');
  if(!(await sameSecret(bearer(request),expected)))throw new UploadError(401,'unauthorized','身份校验失败');
  return spec;
}

function b64ToBytes(s){const bin=atob(s);const out=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i);return out;}
export async function validateUpload(target,body){
  if(!TARGETS.includes(target))throw new UploadError(404,'unknown_target','未知的上传去向');
  if(!body||typeof body!=='object'||Array.isArray(body))throw new UploadError(400,'bad_json','请求体须为 JSON 对象');
  const spec=agentSpec(body);
  if(body.model!==undefined&&!spec.model)throw new UploadError(400,'bad_model','model 须为不超过 80 个字符的英文型号');
  if(body.reasoningEffort!==undefined&&!spec.reasoningEffort)throw new UploadError(400,'bad_reasoning_effort','reasoningEffort 须为 LOW、MEDIUM、HIGH 或 XHIGH');
  const title=typeof body.title==='string'?body.title.trim():'';
  if(!title||title.length>LIMITS.title)throw new UploadError(400,'bad_title',`title 必填，最多 ${LIMITS.title} 字`);
  const summary=typeof body.summary==='string'?body.summary.trim():'';
  if(summary.length>LIMITS.summary)throw new UploadError(400,'bad_summary',`summary 最多 ${LIMITS.summary} 字`);
  const key=typeof body.idempotencyKey==='string'?body.idempotencyKey.trim():'';
  if(!/^[A-Za-z0-9._:-]{8,128}$/.test(key))throw new UploadError(400,'bad_idempotency_key','idempotencyKey 须为 8-128 位字母数字或 ._:-');
  const projectId=typeof body.projectId==='string'&&body.projectId.trim()?body.projectId.trim():null;
  if(projectId && projectId.length>200)throw new UploadError(400,'bad_project','projectId 最多 200 字');
  if(target==='artifact'&&!projectId)throw new UploadError(400,'project_required','项目产物须提供 projectId');
  const workspace=workspaceIntent(body,target,projectId);
  const instruction=body.instruction;
  if (instruction !== undefined) {
    if (!workspace || !projectId || target!=='handoff' || workspace.jobId ||
        !instruction || typeof instruction!=='object' || Object.keys(instruction).sort().join()!=='content,title' ||
        typeof instruction.title!=='string' || !instruction.title.trim() || instruction.title.trim().length>160 ||
        typeof instruction.content!=='string' || !instruction.content.trim() || enc.encode(instruction.content).length>LIMITS.textBytes)
      throw new UploadError(400,'bad_instruction','指令须随项目的新文字交接提交');
    workspace.instructionHash=await sha256Hex(enc.encode(JSON.stringify([instruction.title.trim(),instruction.content])));
  }
  if(body.completionDigest!==undefined) {
    if(!workspace || !projectId || target!=='handoff' || typeof body.completionDigest!=='string' ||
        !/^[a-f0-9]{64}$/.test(body.completionDigest))
      throw new UploadError(400,'bad_completion','完成事件标识无效');
    workspace.completionDigest=body.completionDigest;
  }
  const hasText=typeof body.content==='string',hasFile=body.file&&typeof body.file==='object';
  if(hasText===Boolean(hasFile))throw new UploadError(400,'content_xor_file','content（文字）与 file（文件）二选一');
  if(hasText){
    const bytes=enc.encode(body.content);
    if(!body.content.trim())throw new UploadError(400,'empty_content','content 不能为空');
    if(bytes.length>LIMITS.textBytes)throw new UploadError(413,'text_too_large',`文字最多 ${LIMITS.textBytes} UTF-8 字节`);
    return {workspace,instruction,target,title,summary,idempotencyKey:key,projectId,kind:'text',text:body.content,size:bytes.length,sha256:await sha256Hex(bytes),...spec};
  }
  if(target==='handoff')throw new UploadError(400,'handoff_text_only','文字交接只接受文字 content');
  const {name,mime,base64}=body.file;
  if(typeof name!=='string'||!name.trim()||name.length>200||/[\\/]/.test(name))throw new UploadError(400,'bad_file_name','file.name 无效');
  if(typeof mime!=='string'||!/^[\w.+-]+\/[\w.+-]+$/.test(mime))throw new UploadError(400,'bad_file_mime','file.mime 无效');
  if(typeof base64!=='string')throw new UploadError(400,'bad_base64','file.base64 无法解码');
  if(base64.length>Math.ceil(LIMITS.fileBytes/3)*4)throw new UploadError(413,'file_too_large','文件最多 10 MiB');
  let bytes;try{bytes=b64ToBytes(base64);}catch{throw new UploadError(400,'bad_base64','file.base64 无法解码');}
  if(!bytes.length)throw new UploadError(400,'empty_file','文件为空');
  if(bytes.length>LIMITS.fileBytes)throw new UploadError(413,'file_too_large','文件最多 10 MiB');
  const sha=await sha256Hex(bytes);
  if(body.file.sha256&&body.file.sha256!==sha)throw new UploadError(400,'sha_mismatch','file.sha256 与内容不符');
  return {workspace,target,title,summary,idempotencyKey:key,projectId,kind:'file',bytes,fileName:name.trim(),mime,size:bytes.length,sha256:sha,...spec};
}

const FAILURE_CODES = new Set(['upload_failed', 'task_failed', 'source_unavailable', 'validation_failed', 'transfer_failed']);
const MAX_BODY_BYTES = Math.ceil(LIMITS.fileBytes / 3) * 4 + 32 * 1024;
const uploadFields = 'id, agent, target, project_id, title, summary, content_kind, file_name, file_mime, size_bytes, sha256, created_at';
const activityFields = 'id, agent, target, outcome, upload_id, title, detail, created_at';
const now = () => new Date().toISOString();
const failure = error => json(error.status, {ok:false, error:{code:error.code, message:error.message}});
const unavailable = () => new UploadError(500, 'storage_failed', '存储暂不可用，请稍后重试');

export async function readBody(request, maxBytes) {
  if (Number(request.headers.get('Content-Length')) > maxBytes) throw new UploadError(413, 'body_too_large', '请求体过大');
  const reader = request.body?.getReader();
  if (!reader) throw new UploadError(400, 'bad_json', '请求体须为 JSON 对象');
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new UploadError(413, 'body_too_large', '请求体过大');
      }
      text += decoder.decode(value, {stream:true});
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    if (error instanceof UploadError) throw error;
    throw new UploadError(400, 'bad_json', '请求体不是有效 JSON');
  } finally {
    reader.releaseLock();
  }
}

function activityStatement(db, {agent, target=null, outcome, uploadId=null, title=null, detail='', id='act_'+crypto.randomUUID(), at=now()}, deduplicate=false) {
  const conflict = deduplicate ? ' ON CONFLICT(id) DO NOTHING' : '';
  return db.prepare('INSERT INTO agent_activity (id,agent,target,outcome,upload_id,title,detail,created_at) VALUES (?,?,?,?,?,?,?,?)' + conflict)
    .bind(id, agent, target, outcome, uploadId, title, detail, at);
}

function lookupUpload(db, agent, key) {
  return db.prepare('SELECT ' + uploadFields + ", (SELECT detail FROM agent_activity WHERE id='saved_'||agent_uploads.id) AS publication FROM agent_uploads WHERE agent=? AND idempotency_key=?").bind(agent, key).first();
}

function uploadView(row) {
  return {id:row.id, agent:row.agent, agentLabel:AGENTS[row.agent].label, target:row.target,
    projectId:row.project_id, title:row.title, kind:row.content_kind, sizeBytes:row.size_bytes,
    sha256:row.sha256, createdAt:row.created_at,...agentSpec(row.publication&&JSON.parse(row.publication))};
}

async function duplicateResponse(db, row, input) {
  const publication=row.publication ? JSON.parse(row.publication) : null;
  const matches = JSON.stringify(publication?.intent ?? null) === JSON.stringify(input.workspace)
    && publication?.model === input.model && publication?.reasoningEffort === input.reasoningEffort
    && row.target === input.target && row.sha256 === input.sha256
    && row.project_id === input.projectId && row.title === input.title && row.summary === input.summary
    && row.content_kind === input.kind && row.file_name === (input.fileName ?? null)
    && row.file_mime === (input.mime ?? null);
  if (!matches) throw new UploadError(409, 'idempotency_conflict', '同一 idempotencyKey 已用于不同提交');
  await activityStatement(db, {agent:row.agent, target:row.target, outcome:'duplicate', uploadId:row.id, title:row.title}).run();
  return json(200, {ok:true, duplicate:true, upload:{...uploadView(row),...(publication?.result ? {workspace:publication.result} : {})}});
}

async function saveUpload(env, db, agent, input) {
  const existing = await lookupUpload(db, agent, input.idempotencyKey);
  if (existing) return duplicateResponse(db, existing, input);
  const id = 'upl_' + crypto.randomUUID();
  const at = now();
  const isFile = input.kind === 'file';
  const r2Key = isFile ? `agent-uploads/${agent}/${input.target}/${id}` : null;
  if (isFile && !env.NOOR_UPLOADS) throw new UploadError(503, 'r2_unbound', 'NOOR_UPLOADS 未绑定');
  const insert = db.prepare('INSERT INTO agent_uploads (id,agent,target,project_id,title,summary,content_kind,text_content,r2_key,file_name,file_mime,size_bytes,sha256,idempotency_key,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .bind(id, agent, input.target, input.projectId, input.title, input.summary, input.kind,
      input.text ?? null, r2Key, input.fileName ?? null, input.mime ?? null, input.size, input.sha256, input.idempotencyKey, at);

  const receipt = {id, agent, agentLabel:AGENTS[agent].label, target:input.target, projectId:input.projectId,
    title:input.title, kind:input.kind, sizeBytes:input.size, sha256:input.sha256, createdAt:at,...agentSpec(input)};
  if (isFile) {
    try {
      await env.NOOR_UPLOADS.put(r2Key, input.bytes, {httpMetadata:{contentType:input.mime},
        customMetadata:{agent, target:input.target, sha256:input.sha256}});
    } catch (error) {
      // This UUID belongs exclusively to the current attempt, even if put reached R2.
      await env.NOOR_UPLOADS.delete(r2Key);
      throw error;
    }
  }
  try {
    for (let attempt=0;attempt<4;attempt++) {
      const projection=input.workspace ? await prepareWorkspace(db,agent,input,id,at,r2Key) : null;
      // Extend the existing publication receipt in the same D1 transaction.
      const detail=JSON.stringify({intent:input.workspace,result:projection?.result,
        fileName:input.fileName,sizeBytes:input.size,...agentSpec(input)});
      const saved=activityStatement(db,{id:'saved_'+id,agent,target:input.target,outcome:'saved',uploadId:id,title:input.title,at,detail});
      try {
        await db.batch([insert,saved,...(projection?.statements ?? [])]);
        if(projection) receipt.workspace=projection.result;
        return json(201,{ok:true,upload:receipt});
      } catch(error) {
        const primary=env.NOOR_DB.withSession?.('first-primary') ?? db;
        const winner=await lookupUpload(primary,agent,input.idempotencyKey);
        if(winner?.id===id) {
          if(projection) receipt.workspace=projection.result;
          return json(201,{ok:true,upload:receipt});
        }
        if(winner) throw error;
        if(projection) {
          const live=await primary.prepare('SELECT revision FROM noor_workspaces WHERE owner_id=?').bind(projection.owner).first();
          if((live?.revision ?? 0)!==projection.revision) {
            if(attempt<3) continue;
            throw new UploadError(409,'workspace_busy','工作区正在更新，请用原请求重试');
          }
        }
        throw error;
      }
    }
  } catch(error) {
    // A failed readback after a transport error does not prove rollback:
    // retain the object if the primary cannot confirm the outcome.
    const primary=env.NOOR_DB.withSession?.('first-primary') ?? db;
    const stored=await lookupUpload(primary,agent,input.idempotencyKey);
    if(isFile && stored?.id!==id) await env.NOOR_UPLOADS.delete(r2Key);
    if(stored && stored.id!==id) return duplicateResponse(primary,stored,input);
    throw error;
  }

}

async function recordFailure(db, agent, body) {
  if (body?.status !== 'failed' || !TARGETS.includes(body.target)) {
    throw new UploadError(400, 'bad_status', '请提供 failed 状态和上传去向');
  }
  const code = body.code ?? 'upload_failed';
  if (!FAILURE_CODES.has(code)) throw new UploadError(400, 'bad_failure_code', '失败原因代码无效');
  const title = body.title ?? null;
  if (title !== null && (typeof title !== 'string' || title.length > LIMITS.title)) {
    throw new UploadError(400, 'bad_title', '标题最多 160 字');
  }
  const key = body.idempotencyKey;
  if (key !== undefined && (typeof key !== 'string' || !/^[A-Za-z0-9._:-]{8,128}$/.test(key))) {
    throw new UploadError(400, 'bad_idempotency_key', 'idempotencyKey 格式无效');
  }
  const id = key ? 'act_status_'+await sha256Hex(enc.encode(agent+'\n'+key)) : 'act_'+crypto.randomUUID();
  const event = {id, agent, target:body.target, outcome:'error',
    uploadId:null, title:title?.trim() || null, detail:code, at:now()};
  const result = await activityStatement(db, event, Boolean(key)).run();
  if (key && (result.meta?.changes ?? result.changes) === 0) {
    const row = await db.prepare('SELECT ' + activityFields + ' FROM agent_activity WHERE id=?').bind(id).first();
    if (!row || row.target !== event.target || row.detail !== code || row.title !== event.title) {
      throw new UploadError(409, 'idempotency_conflict', '同一 idempotencyKey 已用于不同状态上报');
    }
    return json(200, {ok:true, duplicate:true, activity:activityView(row)});
  }
  return json(201, {ok:true, activity:{...event, agentLabel:AGENTS[agent].label}});
}

export async function handleUpload(request, env, agent, target) {
  if (request.method !== 'POST') return failure(new UploadError(405, 'method', '只接受 POST'));
  if (!env.NOOR_DB) return failure(new UploadError(503, 'db_unbound', 'NOOR_DB 未绑定'));
  if (!Object.hasOwn(AGENTS, agent)) return failure(new UploadError(404, 'unknown_agent', '未知的智能体入口'));
  const db = env.NOOR_DB.withSession?.('first-primary') ?? env.NOOR_DB;
  try {
    await authorizeAgent(request, env, agent);
    if (target === 'status') return await recordFailure(db, agent, await readBody(request, 4096));
    if (!TARGETS.includes(target)) throw new UploadError(404, 'unknown_target', '未知的上传去向');
    const input = await validateUpload(target, await readBody(request, MAX_BODY_BYTES));
    return await saveUpload(env, db, agent, input);
  } catch (error) {
    const reason = error instanceof UploadError ? error : unavailable();
    const outcome = reason.status === 401 ? 'unauthorized' : reason.status >= 500 ? 'error' : 'rejected';
    try {
      await activityStatement(db, {agent, target:TARGETS.includes(target) ? target : null, outcome, detail:reason.code}).run();
    } catch {
      // Keep authentication fail-closed if the audit store is also unavailable.
      if (reason.status !== 401) return failure(unavailable());
    }
    return failure(reason);
  }
}

function activityView(row) {
  let workspace, metadata={};
  if(row.outcome==='saved' && row.detail?.startsWith('{')) {
    const publication=JSON.parse(row.detail);
    metadata={...agentSpec(publication),
      ...(publication.fileName ? {fileName:publication.fileName} : {}),
      ...(Number.isSafeInteger(publication.sizeBytes) ? {sizeBytes:publication.sizeBytes} : {})};
    if(publication?.intent?.visibility==='workspace' && publication.result?.target===row.target) {
      const result=publication.result;
      workspace={target:row.target,projectId:result.projectId ?? null};
      if(Number.isSafeInteger(result.round))workspace.round=result.round;
      for(const field of ['jobId','fileId','versionId','approvalId','materialId','materialVersionId','attachmentId']){
        if(typeof result[field]==='string') workspace[field]=result[field];
      }
    }
  }
  return {id:row.id, agent:row.agent, agentLabel:AGENTS[row.agent]?.label ?? row.agent,
    target:row.target, outcome:row.outcome, uploadId:row.upload_id, title:row.title, detail:row.outcome==='saved'?'':row.detail, at:row.created_at,
    ...metadata,...(workspace?{workspace}:{})};
}

const failureOutcomes="('error','rejected','unauthorized')";
const eventSelect='SELECT '+activityFields+' FROM agent_activity';
const recentOrder=' ORDER BY created_at DESC, rowid DESC';
// Saved entries include a publication receipt only when an upload reaches the workspace.
const sharedPublication=`outcome='saved' AND CASE WHEN json_valid(detail) THEN
  json_extract(detail,'$.intent.visibility')='workspace' AND json_extract(detail,'$.result.target')=target
  ELSE 0 END`;

function specQueries(db,agent,visibility){
  return ['model','reasoningEffort'].map(field=>db.prepare(eventSelect+
    " WHERE agent=? AND outcome='saved'"+visibility+
    ` AND CASE WHEN json_valid(detail) THEN json_type(detail,'$.${field}')='text' ELSE 0 END`+recentOrder+' LIMIT 1').bind(agent));
}
const specRows=pages=>[...new Map(pages.flatMap(({results})=>results).map(row=>[row.id,activityView(row)])).values()];

async function sharedAgentDetail(db,env,agent,limit){
  const filter=' WHERE agent=? AND '+sharedPublication;
  const [counts,page,...specs]=await db.batch([
    db.prepare(`SELECT COUNT(*) AS uploads, COUNT(CASE WHEN target='handoff' THEN 1 END) AS handoffs
      FROM agent_activity`+filter).bind(agent),
    db.prepare(eventSelect+filter+recentOrder+' LIMIT ?').bind(agent,limit),
    ...specQueries(db,agent,' AND '+sharedPublication)
  ]);
  const {uploads,handoffs}=counts.results[0];
  const items=page.results.map(activityView);
  const latestSuccess=items[0]??null;
  const configured=independentUploadToken(env,agent)&&typeof env.NOOR_UPLOADS?.put==='function';
  return json(200,{ok:true,scope:'workspace',agent,items,latestSuccess,latestSpecs:specRows(specs),readAt:now(),
    stats:{uploads,handoffs},
    channel:{configured,verifiedAt:latestSuccess?.at??null}});
}

async function agentDetail(db,env,agent,limit){
  const filtered=eventSelect+' WHERE agent=?';
  const acceptedCodes=[...FAILURE_CODES];
  const placeholders=acceptedCodes.map(()=>'?').join(',');
  const aggregate=db.prepare(`SELECT (SELECT COUNT(*) FROM agent_uploads WHERE agent=?) AS uploads,
    COUNT(*) AS total, COUNT(CASE WHEN outcome='saved' THEN 1 END) AS success,
    COUNT(CASE WHEN outcome IN ${failureOutcomes} THEN 1 END) AS failed,
    COUNT(CASE WHEN outcome='duplicate' THEN 1 END) AS duplicates, MAX(created_at) AS lastEventAt,
    MAX(CASE WHEN outcome IN ('saved','duplicate') OR (outcome='error' AND detail IN (${placeholders}))
      THEN created_at END) AS verifiedAt FROM agent_activity WHERE agent=?`).bind(agent,...acceptedCodes,agent);
  const [counts,page,saved,failed,...specs]=await db.batch([
    aggregate,db.prepare(filtered+recentOrder+' LIMIT ?').bind(agent,limit),
    db.prepare(filtered+" AND outcome='saved'"+recentOrder+' LIMIT 1').bind(agent),
    db.prepare(filtered+' AND outcome IN '+failureOutcomes+recentOrder+' LIMIT 1').bind(agent),
    ...specQueries(db,agent,'')
  ]);
  const {verifiedAt,...stats}=counts.results[0];
  const tokenConfigured=independentUploadToken(env,agent);
  const r2Bound=typeof env.NOOR_UPLOADS?.put==='function';
  return json(200,{ok:true,agent,items:page.results.map(activityView),stats,
    latestSuccess:saved.results.length?activityView(saved.results[0]):null,
    latestFailure:failed.results.length?activityView(failed.results[0]):null,
    latestSpecs:specRows(specs),
    channel:{configured:tokenConfigured && r2Bound,tokenConfigured,d1Bound:true,r2Bound,verifiedAt},readAt:now()});
}

export async function handleActivity(request, env, {ownerSession=async()=>false,allowSharedRead=false}={}) {
  if (request.method !== 'GET') return failure(new UploadError(405, 'method', '只接受 GET'));
  const url = new URL(request.url);
  const view = url.searchParams.get('view');
  const ownerOnly = view === 'detail' || view === 'event';
  if (!ownerOnly && !env.NOOR_DB) return failure(new UploadError(503, 'db_unbound', 'NOOR_DB 未绑定'));
  try {
    const readSecret = env.NOOR_ACTIVITY_READ_TOKEN;
    const independent = readSecret && !Object.values(AGENTS).some(agent => env[agent.tokenEnv] === readSecret);
    const tokenAuthorized = !ownerOnly && independent && await sameSecret(bearer(request), readSecret);
    const fullAccess = tokenAuthorized || await ownerSession(request, env);
    if (!fullAccess && !allowSharedRead) return failure(new UploadError(401, 'unauthorized', '需要所有者身份'));
    if (!env.NOOR_DB) return failure(new UploadError(503, 'db_unbound', 'NOOR_DB 未绑定'));
    const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') || '50', 10) || 50, 1), 200);
    const agent = url.searchParams.get('agent');
    if (agent !== null && !Object.hasOwn(AGENTS, agent)) return failure(new UploadError(400, 'unknown_agent', '未知的智能体'));
    const db = env.NOOR_DB.withSession?.('first-primary') ?? env.NOOR_DB;
    const visibility=fullAccess?'':' AND '+sharedPublication;
    if (view === 'event') {
      const id=url.searchParams.get('id');
      if(!isAgentEventId(id))return failure(new UploadError(400,'invalid_event_id','活动标识无效'));
      const row=await db.prepare(eventSelect+' WHERE id=?'+visibility).bind(id).first();
      return row?json(200,{ok:true,item:activityView(row)}):failure(new UploadError(404,'event_missing','未找到上传活动'));
    }
    if(view==='detail'){
      if(!agent)return failure(new UploadError(400,'unknown_agent','请选择智能体'));
      return fullAccess?await agentDetail(db,env,agent,limit):await sharedAgentDetail(db,env,agent,limit);
    }
    const list = agent ? db.prepare(eventSelect+' WHERE agent=?'+visibility+recentOrder+' LIMIT ?').bind(agent,limit)
      : db.prepare(eventSelect+(fullAccess?'':' WHERE '+sharedPublication)+recentOrder+' LIMIT ?').bind(limit);
    if (agent) return json(200, {ok:true, items:(await list.all()).results.map(activityView)});
    // Latest per agent stays visible even after a burst of rejected uploads.
    const queries = Object.keys(AGENTS).map(slug => db.prepare(eventSelect+" WHERE agent=? AND outcome='saved'"+visibility+recentOrder+' LIMIT 1').bind(slug));
    const [items, ...latest] = await db.batch([list, ...queries]);
    const latestSubmissions = latest.flatMap(({results}) => results.map(activityView)).sort((a,b) => b.at.localeCompare(a.at));
    return json(200, {ok:true, items:items.results.map(activityView), latestSubmissions});
  } catch {
    return failure(unavailable());
  }
}
