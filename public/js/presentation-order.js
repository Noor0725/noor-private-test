import { projectCategory } from './business-categories.js';

// Course-only lesson plans and standalone speeches remain document work.
export function isDeck(project){
  const label=projectCategory(project?.category);
  if(label==='PPT')return true;
  if(!['精品课','演讲稿','课程作业'].includes(label))return false;
  const description=String(project?.description||project?.brief||'');
  if(/(?:仅|只)(?:做|交|需|要|提供)?(?:教案|教学设计|讲稿|演讲稿|文字稿|文稿)|(?:不(?:需要|要|做|含|交)|无需)(?:配套)?(?:课件|PPT|演示文稿)/iu.test(description))return false;
  return label==='精品课'||/(?:含|另附|附带|配套|需做|制作|交付|提交|另交|提供)(?:一套|一份|一版)?\s*(?:PPTX?|演示文稿|课件)/iu.test(description);
}

// One writer owns the only deliverable. A peer sees a read-only copy from
// business, never the writer's identity, upload credentials or queue.
export const deckModes=Object.freeze({
  auto:'单人 · 由 business 选派',codex:'Codex',antigravity:'Antigravity',
  'codex-peer':'Codex 制作 · Antigravity 复核',
  'antigravity-peer':'Antigravity 制作 · Codex 复核',
});
export const peerMode=mode=>mode==='codex-peer'||mode==='antigravity-peer';
export const primaryAgent=mode=>peerMode(mode)?mode.split('-')[0]:mode;
export function reviewTask(mode){
  const maker=primaryAgent(mode);
  return {
    reviewer:peerMode(mode)?(maker==='codex'?'antigravity':'codex'):'business',
    readOnly:true,
    instruction:'在独立上下文只看脱敏任务、获准证据、同版主件与预览。先看后半普通页和图表，再核全篇。按页码、对象、证据、修法和复测动作退回。复核者不改主件、不接收制作凭据、不代替本人确认。',
  };
}

export const sampleScope='先交约三页有效正文，覆盖最长标题、最复杂的图表或证据、步骤或实物，至少一页来自后半段普通正文。按实际材料组合，短稿不凑页。封面、目录和过渡页另计。等本人确认本轮样稿后再做全稿。';
export const fullScope='依本人已确认的样稿与变更意见完成全稿。比对后半段普通页，保留已确认的人工精修。';
export const deckScope=plan=>(plan.stage==='sample'?sampleScope:fullScope)+'交可编辑主件与从该版本导出的同版预览，按约定核验。';

export function approvedSampleIndex(record){
  if(record?.rounds.at(-1)?.plan?.stage!=='full')return -1;
  return record.rounds.findLastIndex(r=>r.plan?.stage==='sample'&&r.decision?.status==='advanced');
}

export function permittedDeckPlan(plan,project){
  return isDeck(project)?Object.hasOwn(deckModes,plan.mode)&&plan.preview:!peerMode(plan.mode);
}
