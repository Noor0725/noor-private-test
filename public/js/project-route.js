export function workflowProjectHref(id,round){
 const q=new URLSearchParams({project:id});
 if(/^[1-9]\d*$/.test(round??''))q.set('round',round);
 return '#/workflows?'+q;
}

export function legacyProjectRoute(address){
 if(address==='#workflows')return '#/workflows';
 const match=/^#?\/projects\/([^/?#]+)\/?(?:\?([^#]*))?$/.exec(address);
 if(!match)return null;
 let id;
 try{id=decodeURIComponent(match[1]);}catch{return null;}
 return workflowProjectHref(id,new URLSearchParams(match[2]).get('round'));
}

export function isWorkflowProject(route){
 return route?.path[0]==='workflows'&&Boolean(route.q.get('project'))&&!route.q.has('view')&&(!route.q.has('step')||route.q.get('step')==='rounds');
}

export function letterReturnTarget(params){
 const from=params.get('from'),project=params.get('projectId');
 if(from==='activity')return {href:'/#/activity',label:'返回活动记录'};
 if(project)return {href:'/'+workflowProjectHref(project),label:'返回项目'};
 if(from==='control')return {href:'/#/control',label:'返回中控台'};
 return {href:'/#/overview',label:'返回工作台'};
}

export function letterStartsOpen(params,hash=''){
 return params.get('cover')!=='1'&&Boolean(params.get('jobId')||params.get('approvalId')||
  hash||params.get('queue')==='1'||params.get('screen')==='1');
}
