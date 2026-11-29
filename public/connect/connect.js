const API='/api/noor/connect/v1';
export const TEXT_BYTE_LIMIT=30000;
export const REQUEST_BYTE_LIMIT=32768;
export const STATUS_LABELS=Object.freeze({registered:'已登记 · 待结果',pending_review:'待审批',confirmed:'已确认',returned:'已退回'});
export const statusFilter=value=>value==='superseded'?'returned':value;
export const statusLabel=value=>value==='superseded'?'版本已更新':STATUS_LABELS[value]||'状态待核对';
export const textFits=value=>typeof value==='string'&&new TextEncoder().encode(value).length<=TEXT_BYTE_LIMIT;
export const requestFits=value=>typeof value==='string'&&new TextEncoder().encode(value).length<=REQUEST_BYTE_LIMIT;
export const validState=value=>Boolean(value&&Number.isSafeInteger(value.revision)&&value.revision>=0&&Array.isArray(value.jobs)&&value.jobs.every(job=>job&&typeof job.id==='string'&&typeof job.title==='string'&&Object.hasOwn(STATUS_LABELS,statusFilter(job.status))));

// A returned single-result task stays immutable. Reuse only its original input
// as a new, unsaved draft; the normal create form still requires a user submit.
export function fillReturnedTaskDraft(form,job){
 if(job?.status!=='returned'||typeof job.title!=='string'||typeof job.input?.content!=='string')throw Error('原输入暂不可读取，请手动登记新任务。');
 const title=form.elements.namedItem('title'),instruction=form.elements.namedItem('instruction');
 title.value=job.title;instruction.value=job.input.content;instruction.focus();
}

// Keep an uncertain write's exact UUID and body in memory. An edited payload is
// a new operation. Neither form values nor session state enter browser storage.
export function createOperationCache(uuid=()=>crypto.randomUUID()){
 const pending=new Map();
 return {
  prepare(key,fields,revision){
   if(!Number.isSafeInteger(revision)||revision<0)throw Error('记录版本无效，请刷新后重试。');
   const payload=JSON.stringify({...fields,expectedRevision:revision});
   const previous=pending.get(key);
   if(previous?.payload===payload)return previous.body;
   const body=JSON.stringify({...fields,operationId:uuid(),expectedRevision:revision});
   pending.set(key,{payload,body});return body;
  },
  complete(key){pending.delete(key)},clear(){pending.clear()}
 };
}

export function createApiClient({fetchImpl=fetch,csrf=null,shared=false}={}){
 let token=csrf;
 return {
  setCsrf(value){token=typeof value==='string'&&value.length<=512?value:null},
  clear(){token=null},
  async request(path,{method='GET',body}={}){
   if(!path.startsWith('/api/noor/'))throw Error('无效的工作区入口。');
   const headers={Accept:'application/json'};
   if(method!=='GET'){
    if(!shared&&!token)throw Object.assign(Error('请先登录后再保存。'),{status:401});
    headers['Content-Type']='application/json';
    if(shared)headers['X-Noor-Request']='1';else headers['X-Noor-CSRF']=token;
   }
   const response=await fetchImpl(path,{method,headers,body,credentials:'same-origin',cache:'no-store',redirect:'error'});
   if(response.ok&&response.status===204)return null;
   let data;try{data=await response.json()}catch{throw Object.assign(Error('没有收到有效回执，请保留当前内容后重试。'),{status:response.status})}
   if(!response.ok){
    const raw=data?.error;
    const message=typeof raw==='string'?raw:typeof raw?.message==='string'?raw.message:'操作未完成，请保留内容后重试。';
    throw Object.assign(Error(message),{status:response.status,code:raw?.code,revision:raw?.revision});
   }
   return data;
  }
 };
}

const element=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node};
function field(form,{id,label,name,value='',rows=4,textarea=false,required=false,maxLength}){
 const group=element('div','connect-field'),caption=element('label',null,label);caption.htmlFor=id;
 const input=element(textarea?'textarea':'input');input.id=id;input.name=name;input.value=value;input.required=required;
 if(textarea)input.rows=rows;else input.autocomplete='off';if(maxLength)input.maxLength=maxLength;
 group.append(caption,input);form.append(group);return input;
}
const STEPS=['登记指令','提交结果','审批','完成'];
function progress(status){
 const completed={registered:1,pending_review:2,confirmed:4,returned:3}[statusFilter(status)];
 const list=element('ol','job-progress');
 list.setAttribute('aria-label','交接进度');
 STEPS.forEach((label,index)=>{
  const returned=statusFilter(status)==='returned'&&index===3;
  const item=element('li',null,returned?statusLabel(status):label);
  item.dataset.state=returned?'returned':index<completed?'done':index===completed?'current':'todo';
  if(item.dataset.state==='current')item.setAttribute('aria-current','step');
  list.append(item);
 });
 return list;
}
function details(label,content,open=false){const node=element('details','job-section');node.open=open;node.append(element('summary',null,label),content);return node}
function copyBlock(value){const p=element('pre','body-copy',value||'');p.tabIndex=0;return p}

export function mountConnect(doc=document){
 const currentUrl=new URL(doc.location.href);
 const projectId=currentUrl.searchParams.get('projectId');
 const scope=path=>projectId?path+'?'+new URLSearchParams({projectId}):path;
 let wantedJob=currentUrl.searchParams.get('jobId');
 if(!wantedJob&&currentUrl.hash){try{wantedJob=decodeURIComponent(currentUrl.hash.slice(1));}catch{wantedJob=null;}}
 const shared=doc.location?.origin==='https://business.ethansilas.com';
 const get=id=>doc.getElementById(id),client=createApiClient({shared}),operations=createOperationCache(),drafts=new Map();
 const notice=get('notice'),workspace=get('workspace'),loginPanel=get('login-panel'),logout=get('logout'),jobsRoot=get('jobs'),createForm=get('create-job');
 if(projectId){get('back-link').href='/#/projects/'+encodeURIComponent(projectId);get('back-link').setAttribute('aria-label','返回项目');}
 let state=null,writing=false,reading=false,ready=false,activeFilter='all',lastRead='';
 let focusedJob='';
 const retry=get('retry-read'),composer=get('composer'),scopePicker=get('project-select');
 const openers=[...doc.querySelectorAll('[data-compose]')];
 function openComposer(){
  if(!ready||writing||reading)return;
  composer.hidden=false;get('inbox').hidden=true;
  get('task-title').focus();
 }
 for(const opener of openers)opener.addEventListener('click',openComposer);
 function closeComposer(){composer.hidden=true;get('inbox').hidden=false;get('compose-status').textContent='';}
 get('close-composer').addEventListener('click',()=>{closeComposer();openers[0].focus();});
 doc.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!composer.hidden){event.preventDefault();closeComposer();openers[0].focus();}
 });
 scopePicker.addEventListener('change',()=>{
  const next=new URL('/connect/',doc.location.origin);
  if(scopePicker.value)next.searchParams.set('projectId',scopePicker.value);else next.searchParams.set('screen','1');
  doc.location.assign(next.href);
 });
 function renderScope(next){
  const projects=Array.isArray(next.projects)?next.projects:[];
  const current=next.project;
  const choices=new Map(projects.filter(p=>p?.id&&p.name).map(p=>[p.id,p.name]));
  if(projectId&&current?.name)choices.set(projectId,current.name);
  const global=element('option',null,shared?'公共交接':'通用交接');global.value='';
  scopePicker.replaceChildren(global);
  for(const [id,name] of choices){const option=element('option',null,name);option.value=id;scopePicker.append(option);}
  scopePicker.value=projectId||'';get('project-picker').hidden=!choices.size;
  if(projectId&&current?.name)get('back-link').setAttribute('aria-label','返回项目 '+current.name);
 }
 function applyFilter(){
  for(const button of jobsRoot.querySelectorAll('.job-filter'))button.setAttribute('aria-pressed',String(button.dataset.filter===activeFilter));
  const cards=jobsRoot.querySelectorAll('article.job');
  for(const article of cards){
   article.hidden=focusedJob?article.dataset.jobId!==focusedJob:activeFilter!=='all'&&statusFilter(article.dataset.status)!==activeFilter;
   article.dataset.expanded=String(article.dataset.jobId===focusedJob);
   article.querySelector('h3 button').setAttribute('aria-expanded',article.dataset.expanded);
  }
  jobsRoot.querySelector('.job-summary').hidden=!!focusedJob;
  const empty=get('empty');empty.hidden=[...cards].some(article=>!article.hidden);
  empty.textContent=cards.length?'此状态下暂无交接记录。':'还没有交接记录。';
 }
 function summaryBar(jobs){
  const bar=element('div','job-summary');
  bar.setAttribute('role','group');bar.setAttribute('aria-label','按状态筛选');
  for(const [key,label] of Object.entries({all:'全部',...STATUS_LABELS})){
   const count=key==='all'?jobs.length:jobs.filter(job=>statusFilter(job.status)===key).length;
   const button=element('button','job-filter');
   button.type='button';button.dataset.filter=key;button.setAttribute('aria-label',label+' '+count);
   button.append(element('span',null,label),element('b',null,String(count)));
   button.addEventListener('click',()=>{activeFilter=key;applyFilter()});
   bar.append(button);
  }
  return bar;
 }
 if(shared){
  loginPanel.remove();logout.remove();
  get('input-limit').textContent='此处提交的文字可由访问本站的人读取。最多 30,000 UTF-8 字节。';
 }
 const inform=(message,tone='normal')=>{notice.textContent=message;notice.dataset.tone=tone;get('compose-status').textContent=!composer.hidden?message:'';};

 const lock=()=>{
  ready=false;state=null;lastRead='';activeFilter='all';client.clear();operations.clear();drafts.clear();retry.hidden=true;
  closeComposer();jobsRoot.replaceChildren();createForm.reset();workspace.hidden=true;if(!shared){loginPanel.hidden=false;logout.hidden=true;}
 };
 const handleError=error=>{
  if(error.status===401&&!shared){lock();inform('登录已过期，任务内容已从此页面清除。请重新登录。','error');return}
  if(error.status===409){inform('记录已在其他会话变化。当前输入已保留，请先刷新记录，再核对并重试。','error');return}
  inform(error.message||'操作未完成，请保留内容后重试。','error');
 };
 const syncControls=()=>{
  for(const opener of openers)opener.disabled=!ready||reading||writing;
  scopePicker.disabled=writing;
  for(const control of workspace.querySelectorAll('button[type="submit"]'))control.disabled=!ready||reading||writing;
  get('refresh').disabled=reading||writing;retry.disabled=reading||writing;if(!shared)logout.disabled=reading||writing;
 };
 const rememberDrafts=()=>{
  for(const form of jobsRoot.querySelectorAll('form[data-draft-key]')){
   const values={};for(const input of form.querySelectorAll('input[name],textarea[name]'))values[input.name]=input.value;
   drafts.set(form.dataset.draftKey,{...drafts.get(form.dataset.draftKey),...values});
  }
  for(const d of jobsRoot.querySelectorAll('details[data-open-key]'))drafts.set(d.dataset.openKey,{open:d.open});
 };
 const render=(next,{preserveDrafts=true}={})=>{
  if(!validState(next))throw Error('记录回执格式无效，当前输入已保留，请刷新后再试。');
  if(preserveDrafts)rememberDrafts();
  // A newly confirmed version starts collapsed, including immediately after a decision.
  const previous=new Map((state?.jobs||[]).map(job=>[job.id,job.status]));
  for(const job of next.jobs)if(job.status==='confirmed'&&previous.get(job.id)!=='confirmed'){
   drafts.delete(job.id+':input-open');drafts.delete(job.id+':result-open');
  }
  state=next;lastRead=new Date().toLocaleString('zh-CN',{hour12:false});
  renderScope(next);
  jobsRoot.replaceChildren();const jobs=Array.isArray(next.jobs)?next.jobs:[];get('empty').hidden=jobs.length>0;
  jobsRoot.append(summaryBar(jobs));
  jobs.forEach((job,index)=>{
   const article=element('article','panel connect-card job'),heading=element('div','job-heading'),status=element('span','status',statusLabel(job.status)),title=element('h3'),openJob=element('button',null,job.title);status.dataset.status=job.status;article.dataset.jobId=job.id;title.tabIndex=-1;
   const back=element('button','job-back','← 交接记录');back.type='button';
   back.addEventListener('click',()=>{focusedJob='';applyFilter();openJob.focus();});
   openJob.type='button';openJob.addEventListener('click',()=>{focusedJob=job.id;applyFilter();title.focus();});
   title.append(openJob);heading.append(title,status);article.append(heading,back);
   if(job.provenance==='upload'&&job.agent)article.append(element('p','record-meta',job.agent));article.dataset.status=job.status;
   article.append(progress(job.status));
   const metadata=element('div','record-meta');metadata.append(element('code',null,'任务 '+job.id));
   if(job.input){
    const input=copyBlock(job.input.content);metadata.append(element('code',null,'指令 SHA256 '+(job.input.sha256||'待核对')));
    const disclosure=details('输入文字 · '+(job.input.name||'指令'),input,drafts.get(job.id+':input-open')?.open??(job.status!=='confirmed'));disclosure.dataset.openKey=job.id+':input-open';article.append(disclosure);
   }
   if(job.result){
    const result=element('div');
    if(typeof job.result.content==='string'&&job.result.content)result.append(copyBlock(job.result.content));
    if(job.result.materialId){
     const link=element('a','outline-button','查看来源资料');
     const params=new URLSearchParams({selected:job.result.materialId});if(job.result.materialVersionId)params.set('version',job.result.materialVersionId);
     link.href='/#/library?'+params;result.append(link);
    }
    if(job.result.summary)result.append(element('p','review-comment',job.result.summary));
    metadata.append(element('code',null,'结果版本 '+job.result.versionId),element('code',null,'结果 SHA256 '+(job.result.sha256||'待核对')));
    const disclosure=details('文字结果 · '+job.result.name,result,drafts.get(job.id+':result-open')?.open??(job.status!=='confirmed'));disclosure.dataset.openKey=job.id+':result-open';article.append(disclosure);
   }
   // This minimal handoff accepts one result per task. Returned results remain
   // readable and can seed a new task, never overwrite their original review.
   if(job.status==='registered'){
    const draftKey=job.id+':result',draft=drafts.get(draftKey)||{},form=element('form','result-form');form.dataset.draftKey=draftKey;
    field(form,{id:'result-name-'+index,label:'结果名称',name:'name',value:draft.name||job.result?.name||'文字结果',required:true,maxLength:160});
    field(form,{id:'result-content-'+index,label:'结果正文',name:'content',value:draft.content||'',required:true,textarea:true,rows:6});
    field(form,{id:'result-summary-'+index,label:'执行说明 / 来源依据（必填）',name:'summary',value:draft.summary||'',required:true,maxLength:1000,textarea:true,rows:2});
    const submit=element('button','primary-button','提交审批');submit.type='submit';form.append(submit);
    form.addEventListener('submit',event=>{event.preventDefault();if(!ready||reading||writing)return;const values=Object.fromEntries(new FormData(form));if(!textFits(values.content)||!textFits(values.summary)){inform('文字超过 30,000 UTF-8 字节，请缩短后提交。','error');return}write(draftKey,API+'/jobs/'+encodeURIComponent(job.id)+'/result',values,()=>{drafts.delete(draftKey)})});
    const disclosure=details('提交文字结果',form,drafts.get(job.id+':submit-open')?.open??!job.result);disclosure.dataset.openKey=job.id+':submit-open';article.append(disclosure);
   }
   if(job.review){
    const review=element('section','job-section');review.append(element('h3',null,'审批'));metadata.append(element('code',null,'审批 '+job.review.id));
    if(job.review.status==='pending'&&job.result&&job.status==='pending_review'){
     const form=element('form','review-form'),draftKey=job.id+':review';form.dataset.draftKey=draftKey;
     field(form,{id:'review-comment-'+index,label:'审批意见（退回时必填，最多 2000 字）',name:'comment',value:drafts.get(draftKey)?.comment||'',maxLength:2000,textarea:true,rows:3});
     const buttons=element('div','button-row');for(const [decision,label]of [['confirmed','确认通过当前版本'],['returned','退回修改']]){const button=element('button',decision==='confirmed'?'primary-button':'outline-button',label);button.type='submit';button.name='decision';button.value=decision;button.dataset.decision=decision;buttons.append(button)}form.append(buttons);
     form.addEventListener('submit',event=>{event.preventDefault();if(!ready||reading||writing)return;const decision=event.submitter?.value;if(!['confirmed','returned'].includes(decision))return;const comment=form.elements.namedItem('comment').value.trim();if(decision==='returned'&&!comment){inform('请填写退回意见，再提交决定。','error');form.elements.namedItem('comment').focus();return}if(!textFits(comment)){inform('审批意见超过文字上限。','error');return}if(!window.confirm((decision==='confirmed'?'确认通过':'确认退回')+'当前结果版本？\n'+job.result.versionId+'\n此操作会保存你的审批决定。'))return;write(draftKey,API+'/reviews/'+encodeURIComponent(job.review.id),{decision,comment},()=>drafts.delete(draftKey))});
     review.append(form);
    }else{review.append(element('p','review-note',job.status==='superseded'?'关联材料已更新。':job.review.status==='confirmed'?'此版本已通过。':job.review.status==='returned'?'此版本已退回。':'审批状态待核对。'));if(job.review.comment)review.append(element('p','review-comment',job.review.comment))}
    article.append(review);
   }
   if(job.status==='returned'&&job.input){
    const retry=element('section','job-section'),button=element('button','outline-button','新建任务重提');button.type='button';
    retry.append(button);
    button.addEventListener('click',()=>{if(!ready||reading||writing)return;try{openComposer();fillReturnedTaskDraft(createForm,job);inform('原标题和指令已填入新任务草稿。请修改并核对后，再点击保存指令。')}catch(error){handleError(error)}});
    article.append(retry);
   }
   const info=details('记录信息',metadata,drafts.get(job.id+':meta-open')?.open??false);info.dataset.openKey=job.id+':meta-open';article.append(info);
   jobsRoot.append(article);
  });
  applyFilter();workspace.hidden=false;
  if(wantedJob){
   const id=wantedJob;wantedJob=null;
   const article=[...jobsRoot.querySelectorAll('article.job')].find(node=>node.dataset.jobId===id);
   if(article){focusedJob=id;activeFilter='all';applyFilter();
    article.querySelector('h3').focus();
   }else{get('empty').hidden=false;get('empty').textContent='此工作区未找到指定交接记录。';}
  }
  if(!shared){loginPanel.hidden=true;logout.hidden=false;}
 };
 async function write(key,path,fields,onSuccess){
  if(writing||reading||!ready||!state)return;
  const body=operations.prepare(key,fields,state.revision);
  if(!requestFits(body)){inform('本次提交的文字合计超过 32 KiB，请缩短正文或说明后重试。','error');return}
  const previousIds=new Set(state.jobs.map(job=>job.id));writing=true;syncControls();inform('正在保存，请保留当前内容…');
  try{const next=await client.request(scope(path),{method:'POST',body});if(!validState(next))throw Error('没有收到有效记录回执。输入已保留，请使用相同内容重试。');operations.complete(key);rememberDrafts();onSuccess?.();render(next,{preserveDrafts:false});const targetId=key==='new-job'?next.jobs.find(job=>!previousIds.has(job.id))?.id:key.slice(0,key.lastIndexOf(':'));if(targetId){focusedJob=targetId;applyFilter();}for(const article of jobsRoot.children)if(article.dataset.jobId===targetId)article.querySelector('h3')?.focus({preventScroll:true});inform('已保存。','success')}
  catch(error){
   if(error.status===409){ready=false;retry.hidden=false;}
   handleError(error);
  }finally{writing=false;syncControls()}
 }
 async function refresh(){
  if(reading||writing)return;reading=true;syncControls();
  try{
   if(!shared){
    const session=await client.request('/api/noor/auth/session');
    if(session.authenticated!==true){lock();inform('请先用本人账号登录。');return}
    client.setCsrf(session.csrf);
   }
   const next=await client.request(scope(API+'/state'));render(next);ready=true;retry.hidden=true;
   inform((shared?'共享云端记录':'本人工作区')+' · 最后读取 '+lastRead);
  }catch(error){
   ready=false;
   if(error.status===401&&!shared){handleError(error);return}
   retry.hidden=false;
   inform((state?'刷新失败。当前显示 '+lastRead+' 读取的记录，写入已暂停。':'文字交接读取失败。')+(error.message||''),'error');
  }finally{reading=false;syncControls()}
 }
 get('refresh').addEventListener('click',refresh);retry.addEventListener('click',refresh);
 if(!shared)logout.addEventListener('click',async()=>{if(writing)return;logout.disabled=true;try{await client.request('/api/noor/auth/logout',{method:'POST',body:'{}'});lock();inform('已退出，任务内容已从此页面清除。')}catch(error){handleError(error)}finally{logout.disabled=false}});
 createForm.addEventListener('submit',event=>{event.preventDefault();const values=Object.fromEntries(new FormData(createForm));if(!textFits(values.instruction)){inform('输入超过 30,000 UTF-8 字节，请缩短后提交。','error');return}write('new-job',API+'/jobs',values,()=>{createForm.reset();closeComposer();activeFilter='all';})});
 const deepLink=!!(wantedJob||projectId||currentUrl.searchParams.get('screen')==='1');
 void import('./crt-scene.js').then(({mountCrt})=>mountCrt(doc,{startFocused:deepLink,getLines:()=>{
  if(!state)return [];
  const selected=state.jobs.find(job=>job.id===focusedJob);
  return [projectId?state.project?.name:'',selected?.title||state.jobs[0]?.title,state.jobs.length+' 条交接记录'].filter(Boolean);
 },onFocus:()=>{
  if(focusedJob){const row=[...jobsRoot.querySelectorAll('article')].find(n=>n.dataset.jobId===focusedJob);row?.querySelector('h3')?.focus();}
 }})).catch(()=>{
  doc.body.classList.add('flat-crt');
  get('scene-photo').src='/connect/scenes/booth.jpg';
  const open=value=>{
   doc.body.dataset.crt=value?'on':'standby';
   get('glass').hidden=!value;get('power-on').hidden=value;get('power-off').hidden=!value;
   get(value?'workspace-title':'power-on').focus({preventScroll:true});
  };
  get('power-on').addEventListener('click',()=>open(true));
  get('power-off').addEventListener('click',()=>open(false));
  doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!get('glass').hidden)open(false);});
  if(deepLink)open(true);
 });
 refresh();
 return {refresh,clear:lock};
}

if(typeof document!=='undefined'&&document.getElementById('workspace'))mountConnect(document);
