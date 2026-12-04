import {AGENT_DIRECTORY_ROLES} from './agent-roles.js';

const agentKey = value => value?.toLowerCase().replace(/[\s_-]+/g, '');

export function agentParticipation(data, id) {
  const role = AGENT_DIRECTORY_ROLES.find(item => item.id === id);
  const key = agentKey(role?.identity || id);
  const projects = new Map((data.projects || []).map(project => [project.id, project]));
  const jobs = new Map((data.agentWork?.jobs || []).filter(job => job.provenance === 'upload').map(job => [job.id, job]));
  const rounds = [];
  const projectIds = new Set();
  for (const record of data.projectRounds || []) {
    const project = projects.get(record.projectId);
    if (!project) continue;
    for (const [index, round] of record.rounds.entries()) {
      const assignments = round.assignments.filter(entry => id === 'GROK' || agentKey(entry.agent) === key);
      if (!assignments.length) continue;
      rounds.push({project, number:index + 1, assignments, at:jobs.get(assignments[0].jobId)?.createdAt || round.requestedAt});
      projectIds.add(project.id);
    }
  }
  const directJobs = [...jobs.values()].filter(job => agentKey(job.agent) === key && projects.has(job.projectId));
  for (const job of directJobs) projectIds.add(job.projectId);
  rounds.sort((a,b) => Date.parse(b.at) - Date.parse(a.at));
  const latest = [rounds[0]?.at, ...directJobs.map(job => job.updatedAt || job.createdAt)].filter(Boolean).sort().at(-1);
  const versions=new Set(directJobs.flatMap(job=>(job.deliveries||[]).map(item=>item.versionId||item.materialVersionId).filter(Boolean))).size;
  return {rounds, projects:projectIds.size, projectIds, versions, latest};
}

export function agentParticipationLabel(id, participation) {
  if (participation.rounds.length) return (id === 'GROK' ? '已派单 ' : '参与 ') + participation.rounds.length + ' 轮';
  return participation.projects ? '参与 ' + participation.projects + ' 个项目' : '现役主力';
}
