// Keep operational notes with business. Filter labelled operating fields, not
// financial words in the customer's evidence ("回款" may be a real KPI).
const internalIds=new Set(['sop-order','sop-intake','sop-brief','sop-sample','sop-handoff','prompt-brief','prompt-plan']);
const operationsTitle=/^(?:接单到结算|筛单与首次对接|需求确认与报价|样稿、看稿与放行|定稿交付清单|从来信提取需求|排期与范围确认|商务运营\s*SOP)$/u;
const reserved=/^\s*(?:【(?:商务运营|接单运营|仅限\s*business|商务备注)】|(?:本单报价|委托费用|接单报价|平台单号|接单渠道|平台报酬|渠道扣费|结算节点|对外水印|商务备注|接单倒排|筛单意见)\s*[:：])/iu;
export function productionText(s){
  return typeof s==='string'?s.split(/\r?\n/u).filter(line=>!reserved.test(line)).join('\n').trim():s;
}
export function productionSources(sources){
  return sources.filter(r=>!internalIds.has(r.materialId)&&!operationsTitle.test(r.name||'')&&
    !operationsTitle.test((r.content||'').split('\n',1)[0].replace(/^#+\s*/u,'').trim()));
}
export function productionPacket(item){
  const task={...item};
  delete task.order;
  delete task.description;
  const previous=task.previous;
  if(previous){
    const decision=previous.decision;
    task.previous={...previous,brief:productionText(previous.brief),
      ...(decision?{decision:{status:decision.status,comment:productionText(decision.comment),at:decision.at}}:{})};
  }
  for(const key of ['brief','originalBrief','instruction','acceptance']){
    if(key in task)task[key]=productionText(task[key]);
  }
  if(task.plan?.stage==='full'&&task.template){
    task.template={name:task.template.name,outline:task.template.outline};
  }
  task.sources=productionSources(task.sources);
  return task;
}
