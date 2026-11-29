import {authorizeAgent} from './agent-upload.mjs';
import {machineCommand,machineWorkspace} from './service.mjs';
import {BUSINESS_OWNER_ID} from './upload-workspace.mjs';

const reply=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

export async function handleRoundDispatch(request,env,agent,action){
 try{
  await authorizeAgent(request,env,agent);
  const serviceEnv={...env,DB:env.NOOR_DB};
  if(request.method==='GET'&&action==='rounds'){
   const {data}=await machineWorkspace(serviceEnv,BUSINESS_OWNER_ID);
   const jobs=new Map(data.agentWork?.jobs.map(job=>[job.id,job]));
   const queue=[];
   for(const record of data.projectRounds||[]){
    const round=record.rounds.at(-1),number=record.rounds.length;
    if(record.finalRound||round.decision)continue;
    const project=data.projects.find(project=>project.id===record.projectId);
    if(project?.lifecycle!=='active')continue;
    const sources=data.workspace.references.filter(source=>source.projectId===project.id).map(ref=>{
     const material=data.workspace.materials.find(source=>source.id===ref.materialId);
     const version=material?.versions.find(source=>source.id===ref.versionId);
     if(!version)return null;
     return {name:material.name,materialId:material.id,versionId:version.id,summary:version.summary,
      ...(version.attachment?.fileId?{attachment:version.attachment,download:'/api/noor/files/'+version.attachment.fileId}:{content:version.content})};
    }).filter(Boolean);
    const base={projectId:project.id,projectName:project.name,category:project.category,deadline:project.deadline,round:number,brief:round.brief,sources};
    if(agent==='grok-bot'&&!round.assignments.length)queue.push(base);
    const assignment=round.assignments.find(entry=>entry.agent===agent);
    if(assignment&&!jobs.get(assignment.jobId)?.deliveries.length)queue.push({...base,jobId:assignment.jobId,instruction:assignment.instruction});
   }
   return reply({queue});
  }
  if(request.method!=='POST'||action!=='dispatch'||agent!=='grok-bot')return reply({error:'此接口不接受该操作'},403);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return reply({error:'需要 JSON 请求'},415);
  if(!request.body)return reply({error:'派单为空'},400);
  const reader=request.body.getReader();
  const bytes=new Uint8Array(24000);
  let size=0;
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   if(size+value.length>bytes.length){await reader.cancel();return reply({error:'派单超过容量上限'},413);}
   bytes.set(value,size);size+=value.length;
  }
  const {operationId,...args}=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size)));
  if(!uuid.test(operationId||''))return reply({error:'需要 UUID operationId'},400);
  const command=args.projectId?'roundAssign':'roundIntake';
  for(let attempt=0;attempt<3;attempt++){
   const saved=await env.NOOR_DB.prepare('SELECT revision FROM noor_operations WHERE owner_id=? AND operation_id=?').bind(BUSINESS_OWNER_ID,operationId).first();
   const revision=saved?saved.revision-1:(await machineWorkspace(serviceEnv,BUSINESS_OWNER_ID)).revision;
   const response=await machineCommand(serviceEnv,BUSINESS_OWNER_ID,{operationId,expectedRevision:revision,action:command,args},{roundAuthority:'agent'});
   if(response.status===409&&!saved&&attempt<2)continue;
   if(!response.ok)return response;
   const {result,replayed}=await response.json();
   return reply({ok:true,...result,replayed:replayed===true},replayed?200:201);
  }
 }catch(error){
  return reply({error:error.status===401?'智能体验证失败':'轮次请求未完成'},error.status||(error instanceof SyntaxError?400:503));
 }
}
