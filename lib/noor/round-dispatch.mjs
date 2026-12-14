import { OPERATION_UUID as uuid } from './workspace-store.mjs';
import { readBoundedBytes } from './bytes.mjs';
import { authorizeAgent } from './agent-upload.mjs';
import { commitMachineCommand, machineWorkspace } from './service.mjs';
import { BUSINESS_OWNER_ID } from './upload-workspace.mjs';

const reply = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });

export async function handleRoundDispatch(request, env, agent, action) {
  try {
    await authorizeAgent(request, env, agent);
    const serviceEnv = { ...env, DB: env.NOOR_DB };
    if (request.method === 'GET' && action === 'rounds') {
      const { data } = await machineWorkspace(serviceEnv, BUSINESS_OWNER_ID);
      const jobs = new Map(data.agentWork?.jobs.map((job) => [job.id, job]));
      const queue = [];
      for (const record of data.projectRounds || []) {
        const round = record.rounds.at(-1),
          number = record.rounds.length;
        if (record.finalRound || round.decision) continue;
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
        if (agent === 'grok-bot' && !round.assignments.length) queue.push(base);
        const assignment = round.assignments.find((entry) => entry.agent === agent);
        if (assignment && !jobs.get(assignment.jobId)?.deliveries.length)
          queue.push({ ...base, jobId: assignment.jobId, instruction: assignment.instruction });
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
