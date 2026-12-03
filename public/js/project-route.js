export function workflowProjectHref(id,round){
 const q=new URLSearchParams({project:id});
 if(/^[1-9]\d*$/.test(round??''))q.set('round',round);
 return '#/workflows?'+q;
}

export function projectHref(id,round){
 const q=new URLSearchParams();
 if(/^[1-9]\d*$/.test(round??''))q.set('round',round);
 return '#/projects/'+encodeURIComponent(id)+(q.size?'?'+q:'');
}

export const projectUrl=(id,round)=>'/'+projectHref(id,round);

export function projectPathHash(pathname){
 if(pathname==='/projects/index.html')return '#/projects';
 const match=/^\/projects(?:\/([^/?#]+))?\/?$/.exec(pathname);
 if(!match)return null;
 try{if(match[1])decodeURIComponent(match[1]);}catch{return null;}
 return '#/projects'+(match[1]?'/'+match[1]:'');
}

export function isWorkflowProject(route){
 return route?.path[0]==='workflows'&&Boolean(route.q.get('project'))&&!route.q.has('view')&&(!route.q.has('step')||route.q.get('step')==='rounds');
}

export function letterReturnTarget(params){
 const from=params.get('from'),project=params.get('projectId');
 const suffix=query=>query.size?'?'+query:'';
 if(from==='activity')return {href:'/#/activity'+suffix(new URLSearchParams(params.get('fromQuery')||'')),label:'返回活动记录'};
 const origin=params.get('fromProject')||project;
 if(from==='project'&&origin){
  const q=new URLSearchParams(params.get('projectQuery')||'');
  return {href:projectUrl(origin)+suffix(q),label:'返回项目'};
 }
 if(from==='workflow'&&origin){
  const q=new URLSearchParams(params.get('fromQuery')||'');
  q.set('project',origin);
  return {href:'/#/workflows'+suffix(q),label:'返回工作流'};
 }
 if(from==='control')return {href:'/#/control',label:'返回中控台'};
 if(project)return {href:projectUrl(project),label:'返回项目'};
 return {href:'/#/overview',label:'返回工作台'};
}

export function letterStartsOpen(params,hash=''){
 return !params.get('projectId')&&params.get('cover')!=='1'&&Boolean(params.get('jobId')||params.get('approvalId')||
  hash||params.get('queue')==='1'||params.get('screen')==='1');
}
