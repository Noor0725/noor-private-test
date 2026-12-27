import { appointment, missingRoles, roleName, roundScope, suggestedTasks } from '../../public/js/order-policy.js';
import { projectCategory } from '../../public/js/business-categories.js';
import { orderTemplate } from '../../public/js/order-templates.js';
import { approvedSampleIndex, isDeck, reviewTask } from '../../public/js/presentation-order.js';
import { productionPacket } from './ppt-production.mjs';
import { productionGuide } from '../../public/js/presentation-guidance.js';
import { roundInputsChanged, roundResults } from '../../public/js/project-rounds.js';
import { OPERATION_UUID as uuid } from './workspace-store.mjs';
import { readBoundedBytes } from './bytes.mjs';
import { describeSelection, selectedRows } from './ppt-catalog.mjs';
import { PptLibraryError } from './ppt-manifest.mjs';
import { authorizeAgent } from './agent-upload.mjs';
import { commitMachineCommand, machineWorkspace } from './service.mjs';
import { BUSINESS_OWNER_ID } from './upload-workspace.mjs';

const reply = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });

function taskFiles(item){
  const ref=(role,version)=>{
    const a=version?.attachment;
    return a?.fileId?[{agent:item.agent,role,name:a.name,sha256:a.sha256,download:'/api/noor/files/'+a.fileId}]:[];
  };
  return [...ref('main',item.sourceVersion),...ref('preview',item.previewVersion)];
}

function handoff(data,project,record,round,agent){
  const plan=round.plan;
  const template=orderTemplate(project.order?.templateId);
  const category=projectCategory(project.category);
  const deck=isDeck(project);
  const production=productionGuide(category,template?.id,roleName(plan,agent),plan.stage,deck);
  const anchor=deck?approvedSampleIndex(record):-1;
  const signed=anchor>=0?record.rounds[anchor]:null;
  const previous=record.rounds.at(-2);
  const outputs=previous?roundResults(data,previous).flatMap(taskFiles):[];
  const received=agent==='grok-bot'?[]:roundResults(data,round).filter(item=>item.agent===agent).flatMap(taskFiles);
  return {
    coordinator:'business',plan,order:project.order,reviewAt:appointment(project,round,record.rounds.length),originalBrief:record.rounds[0].brief,
    description:project.description,acceptance:project.acceptance,scope:roundScope(project,plan,agent),
    ...(production?{productionGuidance:production}:{}),
    ...(deck&&agent==='grok-bot'?{reviewTask:reviewTask(plan.mode)}:{}),
    ...(signed?{approvedSample:{round:anchor+1,at:signed.decision.at,outputs:roundResults(data,signed).flatMap(taskFiles)}}:{}),
    ...(template?{template:{name:template.name,direction:template.direction,outline:template.outline}}:{}),
    ...(previous?{previous:{round:record.rounds.length-1,brief:previous.brief,decision:previous.decision,outputs}}:{}),
    ...(agent==='grok-bot'?{suggestedAssignments:suggestedTasks(project,plan)}:{task:roleName(plan,agent),received}),
  };
}

export async function handleRoundDispatch(request, env, agent, action) {
  try {
    await authorizeAgent(request, env, agent);
    const serviceEnv = { ...env, DB: env.NOOR_DB };
    if (request.method === 'GET' && action === 'rounds') {
      const query=new URL(request.url).searchParams;
      const host=query.get('host')||'grok';
      if(!['grok','mac'].includes(host))return reply({error:'执行设备无效'},400);
      const { data } = await machineWorkspace(serviceEnv, BUSINESS_OWNER_ID);
      const jobs = new Map(data.agentWork?.jobs.map((job) => [job.id, job]));
      const queue = [];
      for (const record of data.projectRounds || []) {
        const round = record.rounds.at(-1),
          number = record.rounds.length;
        if (record.finalRound || round.decision || roundInputsChanged(data,record.projectId,round)) continue;
        if((round.plan?.host||'grok')!==host||query.has('projectId')&&query.get('projectId')!==record.projectId||
           query.has('round')&&query.get('round')!==String(number))continue;
        const assignment=round.assignments.find(item=>item.agent===agent);
        if(agent==='grok-bot'?round.assignments.length:!assignment)continue;
        const missing=assignment?missingRoles(round.plan,assignment,jobs.get(assignment.jobId)?.deliveries.length):[];
        if(assignment&&!missing.length)continue;
        const project = data.projects.find((project) => project.id === record.projectId);
        if (project?.lifecycle !== 'active') continue;
        const sources = data.workspace.references
          .filter((source) => source.projectId === project.id)
          .map((ref) => {
            const material = data.workspace.materials.find((source) => source.id === ref.materialId);
            const version = material?.versions.find((source) => source.id === ref.versionId);
            if (!version) return null;
            return {
              name: material.name,
              materialId: material.id,
              versionId: version.id,
              summary: version.summary,
              ...(version.attachment?.fileId
                ? { attachment: version.attachment, download: '/api/noor/files/' + version.attachment.fileId }
                : { content: version.content }),
            };
          })
          .filter(Boolean);
        const base = {
          projectId: project.id,
          projectName: project.name,
          category: project.category,
          deadline: project.deadline,
          round: number,
          brief: round.brief,
          sources,
        };
        if(round.plan)Object.assign(base,handoff(data,project,record,round,agent));
        if(agent==='grok-bot'&&base.previous){
          const last=record.rounds.at(-2);
          if(base.approvedSample){
            const anchor=record.rounds[base.approvedSample.round-1];
            if(anchor.pptSelection){
              try{
                const rows=await selectedRows(env,BUSINESS_OWNER_ID,project.id,base.approvedSample.round,anchor.pptSelection);
                base.approvedSample.pptAssets=rows.map(r=>({id:r.asset_id,version:r.version_id,sha256:r.digest}));
              }catch{
                base.approvedSample.selectionUnavailable=true;
              }
            }
          }
          if(last?.pptSelection){
            try {
              const pinned=await selectedRows(env,BUSINESS_OWNER_ID,project.id,number-1,last.pptSelection);
              base.previous.pptAssets=pinned.map(r=>({id:r.asset_id,version:r.version_id,sha256:r.digest}));
            } catch {
              base.previous.selectionUnavailable=true;
            }
          }
        }
        if(round.pptSelection){
          try {
            base.pptAssets=await describeSelection(env,BUSINESS_OWNER_ID,project.id,number,round.pptSelection,agent);
          } catch (error) {
            // A revoked set cannot make unrelated orders disappear from the queue.
            const message=error instanceof PptLibraryError?error.message:'独立素材区暂不可用';
            queue.push({projectId:project.id,round:number,blocked:true,error:message});
            continue;
          }
        }
        const item=assignment ? { ...base, jobId: assignment.jobId, instruction: assignment.instruction,
          ...(round.plan?{missingRoles:missing}:{}) } : base;
        queue.push(assignment&&isDeck(project)?productionPacket(item):item);
      }
      return reply({ queue });
    }
    if (request.method !== 'POST' || action !== 'dispatch' || agent !== 'grok-bot')
      return reply({ error: '此接口不接受该操作' }, 403);
    if (!request.headers.get('content-type')?.startsWith('application/json'))
      return reply({ error: '需要 JSON 请求' }, 415);
    if (!request.body) return reply({ error: '派单为空' }, 400);
    const overflow = Error('派单超过容量上限');
    let bytes;
    try {
      bytes = await readBoundedBytes(request.body, 24000, () => overflow);
    } catch (error) {
      if (error === overflow) return reply({ error: overflow.message }, 413);
      throw error;
    }
    const { operationId, ...args } = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!uuid.test(operationId || '')) return reply({ error: '需要 UUID operationId' }, 400);
    const command = args.projectId ? 'roundAssign' : 'roundIntake';
    const firstReview = args.order?.firstReview;
    if (command === 'roundIntake' && typeof firstReview === 'string' && /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(firstReview)) {
      args.order.firstReview = firstReview.replace(' ', 'T');
    }
    const response = await commitMachineCommand(
      serviceEnv,
      BUSINESS_OWNER_ID,
      command,
      operationId,
      args,
      'agent'
    );
    if (!response.ok) return response;
    const { result, replayed } = await response.json();
    return reply({ ok: true, ...result, replayed: replayed === true }, replayed ? 200 : 201);
  } catch (error) {
    return reply(
      { error: error.status === 401 ? '智能体验证失败' : '轮次请求未完成' },
      error.status || (error instanceof SyntaxError ? 400 : 503)
    );
  }
}
