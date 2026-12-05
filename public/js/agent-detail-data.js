import {ACTIVITY_PATH,isAgentEventId} from './agent-activity-client.js';
import {AGENT_DIRECTORY_ROLES,uploadAgentRole} from './agent-roles.js';

export {isAgentEventId};
const roles=AGENT_DIRECTORY_ROLES.filter(role=>!['KIMI','GENSPARK'].includes(role.id));
const slugOf=value=>String(value||'').trim().toLowerCase().replaceAll(' ','-');
const dateValid=value=>typeof value==='string' && Number.isFinite(Date.parse(value));
const countValid=value=>Number.isSafeInteger(value) && value>=0;
const recentLimit=20;

export function agentDetailIdentity(value){
  const slug=slugOf(value);
  const role=roles.find(item=>slugOf(item.id)===slug || slugOf(item.name)===slug);
  if(!role)return null;
  return {id:role.id,slug:slugOf(role.name),name:role.name,role:role.role,upload:Boolean(uploadAgentRole(role.id))};
}

function model(identity,state){
  return {identity,state,items:[],stats:null,latestSuccess:null,latestFailure:null,channel:null,readAt:null,reports:[]};
}

function eventWithLink(row){
  if(!isAgentEventId(row?.id)||!dateValid(row.at)||!['saved','duplicate','error','rejected','unauthorized'].includes(row.outcome))
    throw Error('Invalid upload activity');
  return {...row,href:'#/activity?'+new URLSearchParams({selected:row.id,agentEvent:'1'})};
}

// Use one deadline for the entire detail read, including its optional local status lookups.
async function boundedRead(signal,read){
  const controller=new AbortController();
  const abort=()=>controller.abort();
  if(signal?.aborted)abort();
  else signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,8000);
  try{return await read(controller.signal);}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}

async function getJSON(path,fetchImpl,signal){
  const res=await fetchImpl(path,{method:'GET',credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'},signal});
  const body=await res.json().catch(()=>null);
  if(res.ok && body)return {state:'ok',body};
  if(res.status===401 || res.status===403)return {state:'unauthorized'};
  if(res.status===404)return {state:'missing'};
  return {state:body?.error?.code==='db_unbound'?'unconfigured':'error',status:res.status};
}

export async function fetchAgentEvent(id,{signal,fetchImpl=globalThis.fetch}={}){
  if(!isAgentEventId(id))return {state:'missing',item:null};
  try{
    return await boundedRead(signal,async current=>{
      const params=new URLSearchParams({view:'event',id});
      const r=await getJSON(ACTIVITY_PATH+'?'+params,fetchImpl,current);
      if(r.state!=='ok')return {state:r.state,item:null};
      if(!r.body.ok || r.body.item?.id!==id)throw Error('Invalid event');
      return {state:'ok',item:eventWithLink(r.body.item)};
    });
  }catch{return {state:'error',item:null};}
}

const localStates=new Set(['running','completed','failed','interrupted']);
const sourceStates=new Set(['queued','running','blocked','completed','failed','cancelled']);
async function hermesReports(local,data,fetchImpl,signal){
  if(!local){
    const r=await getJSON('/api/status-report/view',fetchImpl,signal);
    if(r.state!=='ok')return {reportState:r.status===503||r.state==='missing'?'unconfigured':r.state,reports:[]};
    if(r.body.enabled===false)return {reportState:'unconfigured',reports:[]};
    if(r.body.enabled!==true||!Array.isArray(r.body.reports))return {reportState:'error',reports:[]};
    const reports=r.body.reports.filter(row=>row?.agent==='HERMES' && row.synthetic===false && row.sourceBound===true &&
      row.verifiedAgent===false && sourceStates.has(row.status) && dateValid(row.observedAt) && dateValid(row.receivedAt))
      .map(row=>({taskId:row.taskId,id:row.eventId,status:row.status,observedAt:row.observedAt,receivedAt:row.receivedAt,source:'status-report',synthetic:false}));
    return {reportState:reports.length?'ok':'empty',reports};
  }
  const files=new Set((data?.files||[]).filter(f=>f.type==='text').map(f=>f.id));
  const tasks=(data?.tasks||[]).filter(t=>/^[A-Za-z0-9_-]{1,128}$/.test(t.id) && files.has('text-'+t.id)).slice(-8).reverse();
  const reports=[];
  let incomplete=false;
  for(let i=0;i<tasks.length;i+=2){
    const pair=await Promise.all(tasks.slice(i,i+2).map(async t=>{
      const r=await getJSON('/local-api/hermes?'+new URLSearchParams({taskId:t.id}),fetchImpl,signal);
      if(r.state!=='ok'||!Object.hasOwn(r.body,'job')){incomplete=true;return null;}
      const job=r.body.job;
      if(!job)return null;
      if(job.taskId!==t.id||!localStates.has(job.status)||!dateValid(job.startedAt)){incomplete=true;return null;}
      return {taskId:t.id,id:job.id,sourceVersionId:job.sourceVersionId,status:job.status,observedAt:job.startedAt,
        receivedAt:dateValid(job.finishedAt)?job.finishedAt:job.startedAt,source:'local-hermes',synthetic:false};
    }));
    reports.push(...pair.filter(Boolean));
  }
  return {reportState:incomplete?'error':reports.length?'ok':'empty',reports:reports.sort((a,b)=>Date.parse(b.receivedAt)-Date.parse(a.receivedAt))};
}

export async function fetchAgentDetail(value,{local=false,data,fetchImpl=globalThis.fetch,signal}={}){
  const identity=agentDetailIdentity(value);
  const result=model(identity,local?'local':'unsupported');
  if(!identity)return result;
  try{
    if(identity.id==='HERMES'){
      const details=await boundedRead(signal,current=>hermesReports(local,data,fetchImpl,current));
      return {...result,...details};
    }
    if(!identity.upload||local)return result;
    return await boundedRead(signal,async current=>{
      const params=new URLSearchParams({view:'detail',agent:identity.slug,limit:String(recentLimit)});
      const r=await getJSON(ACTIVITY_PATH+'?'+params,fetchImpl,current);
      if(r.state!=='ok')return model(identity,r.state==='missing'?'unconfigured':r.state);
      const {agent,stats,items,latestSuccess,latestFailure,latestSpecs=[],channel,readAt,scope}=r.body;
      const shared=scope==='workspace';
      const counts=shared?['uploads','handoffs']:['uploads','total','success','failed','duplicates'];
      const channelFlags=shared?['configured']:['configured','tokenConfigured','d1Bound','r2Bound'];
      const dates=shared?[channel?.verifiedAt]:[stats?.lastEventAt,channel?.verifiedAt];
      if(!r.body.ok || agent!==identity.slug || !Array.isArray(items) || !dateValid(readAt) ||
        !counts.every(k=>countValid(stats?.[k])) || !channelFlags.every(k=>typeof channel?.[k]==='boolean') ||
        !dates.every(t=>t===null||dateValid(t)))throw Error('Invalid agent detail');
      const item=row=>{
        if(row.agent!==agent)throw Error('Wrong agent');
        return eventWithLink(row);
      };
      return {...result,scope,state:stats.total||stats.uploads?'ok':'empty',items:items.map(item),stats,channel,readAt,latestSpecs:latestSpecs.map(item),
        latestSuccess:latestSuccess?item(latestSuccess):null,latestFailure:latestFailure?item(latestFailure):null};
    });
  }catch{return identity.id==='HERMES'?{...result,reportState:'error'}:model(identity,'error');}
}
