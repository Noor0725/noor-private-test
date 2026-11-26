const API='/api/noor/connect/v1';
export const TEXT_BYTE_LIMIT=30000;
export const REQUEST_BYTE_LIMIT=32768;
export const STATUS_LABELS=Object.freeze({registered:'已登记 · 待结果',pending_review:'待本人审批',confirmed:'已确认',returned:'已退回'});
export const statusLabel=value=>STATUS_LABELS[value]||'状态待核对';
export const textFits=value=>typeof value==='string'&&new TextEncoder().encode(value).length<=TEXT_BYTE_LIMIT;
export const requestFits=value=>typeof value==='string'&&new TextEncoder().encode(value).length<=REQUEST_BYTE_LIMIT;
export const validState=value=>Boolean(value&&Number.isSafeInteger(value.revision)&&value.revision>=0&&Array.isArray(value.jobs)&&value.jobs.every(job=>job&&typeof job.id==='string'&&typeof job.title==='string'&&Object.hasOwn(STATUS_LABELS,job.status)));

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
 const caption=element('label',null,label);caption.htmlFor=id;
 const input=element(textarea?'textarea':'input');input.id=id;input.name=name;input.value=value;input.required=required;
 if(textarea)input.rows=rows;else input.autocomplete='off';if(maxLength)input.maxLength=maxLength;
 form.append(caption,input);return input;
}
function details(label,content,open=false){const node=element('details','job-section');node.open=open;node.append(element('summary',null,label),content);return node}
function copyBlock(value){const p=element('pre','body-copy',value||'');p.tabIndex=0;return p}

export function mountConnect(doc=document){
 const shared=doc.location?.origin==='https://business.ethansilas.com';
 const get=id=>doc.getElementById(id),client=createApiClient({shared}),operations=createOperationCache(),drafts=new Map();
 const notice=get('notice'),workspace=get('workspace'),loginPanel=get('login-panel'),logout=get('logout'),jobsRoot=get('jobs'),createForm=get('create-job');
 let state=null,writing=false,reading=false,ready=false;
 if(shared){
  doc.querySelector('.topbar-label').textContent='TEXT HANDOFF';
  doc.querySelector('.intro .eyebrow').textContent='NOOR / 共享云端';
  doc.querySelector('footer').textContent='NOOR / 文字交接';
 }
 const inform=(message,tone='normal')=>{notice.textContent=message;notice.dataset.tone=tone};
 const lock=()=>{
  ready=false;state=null;client.clear();operations.clear();drafts.clear();
  jobsRoot.replaceChildren();createForm.reset();workspace.hidden=true;loginPanel.hidden=shared;logout.hidden=true;
 };
 const handleError=error=>{
  if(error.status===401&&!shared){lock();inform('登录已过期，任务内容已从此页面清除。请重新登录。','error');return}
  if(error.status===409){inform('记录已在其他会话变化。当前输入已保留，请先刷新记录，再核对并重试。','error');return}
  inform(error.message||'操作未完成，请保留内容后重试。','error');
 };
 const disableWrites=value=>{for(const control of workspace.querySelectorAll('button[type="submit"]'))control.disabled=value;get('refresh').disabled=value;logout.disabled=value};
 const rememberDrafts=()=>{
  for(const form of jobsRoot.querySelectorAll('form[data-draft-key]')){
   const values={};for(const input of form.querySelectorAll('input[name],textarea[name]'))values[input.name]=input.value;
   drafts.set(form.dataset.draftKey,{...drafts.get(form.dataset.draftKey),...values});
  }
  for(const d of jobsRoot.querySelectorAll('details[data-open-key]'))drafts.set(d.dataset.openKey,{open:d.open});
 };
 const render=(next,{preserveDrafts=true}={})=>{
  if(!validState(next))throw Error('记录回执格式无效，当前输入已保留，请刷新后再试。');
  if(preserveDrafts)rememberDrafts();state=next;
  get('project-name').textContent=next.project?.name||'NOOR 合成文字验收';get('revision').textContent='记录版本 '+next.revision;
  jobsRoot.replaceChildren();const jobs=Array.isArray(next.jobs)?next.jobs:[];get('empty').hidden=jobs.length>0;
  jobs.forEach((job,index)=>{
   const article=element('article','glass job'),heading=element('div','job-heading'),status=element('span','status',statusLabel(job.status)),title=element('h3',null,job.title);status.dataset.status=job.status;article.dataset.jobId=job.id;title.tabIndex=-1;
   heading.append(title,status);article.append(heading,element('p','provenance',shared?'共享云端 · 文字任务登记':'合成任务 · 通过本人登录会话登记；不代表智能体身份已核验。'),element('code','job-id',job.id));
   if(job.input){
    const input=element('div');input.append(copyBlock(job.input.content),element('code','hash','SHA256 '+(job.input.sha256||'待核对')));
    const disclosure=details('输入文字 · '+(job.input.name||'指令'),input,drafts.get(job.id+':input-open')?.open??true);disclosure.dataset.openKey=job.id+':input-open';article.append(disclosure);
   }
   if(job.result){
    const result=element('div');result.append(copyBlock(job.result.content));
    if(job.result.summary)result.append(element('p','review-comment',job.result.summary));
    result.append(element('code','hash','版本 '+job.result.versionId),element('code','hash','SHA256 '+(job.result.sha256||'待核对')));
    const disclosure=details('文字结果 · '+job.result.name,result,drafts.get(job.id+':result-open')?.open??true);disclosure.dataset.openKey=job.id+':result-open';article.append(disclosure);
   }
   // This minimal handoff accepts one result per task. Returned results remain
   // readable and can seed a new task, never overwrite their original review.
   if(job.status==='registered'){
    const draftKey=job.id+':result',draft=drafts.get(draftKey)||{},form=element('form','result-form');form.dataset.draftKey=draftKey;
    field(form,{id:'result-name-'+index,label:'结果名称',name:'name',value:draft.name||job.result?.name||'文字结果',required:true,maxLength:160});
    field(form,{id:'result-content-'+index,label:'结果正文',name:'content',value:draft.content||'',required:true,textarea:true,rows:6});
    field(form,{id:'result-summary-'+index,label:'执行说明 / 来源依据（必填）',name:'summary',value:draft.summary||'',required:true,maxLength:1000,textarea:true,rows:2});
    form.append(element('p','hint','如由实际 Agent 执行，请保留其会话和执行依据；这里的提交本身不能证明执行身份。'));
    const submit=element('button','primary','提交结果待本人审批');submit.type='submit';form.append(submit);
    form.addEventListener('submit',event=>{event.preventDefault();const values=Object.fromEntries(new FormData(form));if(!textFits(values.content)||!textFits(values.summary)){inform('文字超过 30,000 UTF-8 字节，请缩短后提交。','error');return}write(draftKey,API+'/jobs/'+encodeURIComponent(job.id)+'/result',values,()=>{drafts.delete(draftKey)})});
    const disclosure=details('提交文字结果',form,drafts.get(job.id+':submit-open')?.open??!job.result);disclosure.dataset.openKey=job.id+':submit-open';article.append(disclosure);
   }
   if(job.review){
    const review=element('section','job-section');review.append(element('p','eyebrow','本人审阅 / '+job.review.id));
    if(job.review.status==='pending'&&job.result){
     const form=element('form','review-form'),draftKey=job.id+':review';form.dataset.draftKey=draftKey;
     form.append(element('p','review-note','请先核对上方正文及当前版本。只有你点击以下按钮，才会提交决定。'));
     field(form,{id:'review-comment-'+index,label:'审批意见（退回时必填，最多 2000 字）',name:'comment',value:drafts.get(draftKey)?.comment||'',maxLength:2000,textarea:true,rows:3});
     const buttons=element('div','button-row');for(const [decision,label]of [['confirmed','确认通过当前版本'],['returned','退回修改']]){const button=element('button','decision',label);button.type='submit';button.name='decision';button.value=decision;button.dataset.decision=decision;buttons.append(button)}form.append(buttons);
     form.addEventListener('submit',event=>{event.preventDefault();const decision=event.submitter?.value;if(!['confirmed','returned'].includes(decision))return;const comment=form.elements.namedItem('comment').value.trim();if(decision==='returned'&&!comment){inform('请填写退回意见，再提交决定。','error');form.elements.namedItem('comment').focus();return}if(!textFits(comment)){inform('审批意见超过文字上限。','error');return}if(!window.confirm((decision==='confirmed'?'确认通过':'确认退回')+'当前结果版本？\n'+job.result.versionId+'\n此操作会保存你的审批决定。'))return;write(draftKey,API+'/reviews/'+encodeURIComponent(job.review.id),{decision,comment},()=>drafts.delete(draftKey))});
     review.append(form);
    }else{review.append(element('p','review-note',job.review.status==='confirmed'?'本人已确认此版本。':job.review.status==='returned'?'本人已退回此版本。':'审批状态待核对。'));if(job.review.comment)review.append(element('p','review-comment',job.review.comment))}
    article.append(review);
   }
   if(job.status==='returned'){
    const retry=element('section','job-section'),button=element('button','quiet','新建任务重提');button.type='button';
    retry.append(element('p','review-note','原结果和审批意见保留。只将原指令填入新任务草稿，不会自动保存。'),button);
    button.addEventListener('click',()=>{if(writing)return;try{fillReturnedTaskDraft(createForm,job);inform('原标题和指令已填入新任务草稿。请修改并核对后，再点击保存指令。')}catch(error){handleError(error)}});
    article.append(retry);
   }
   jobsRoot.append(article);
  });
  workspace.hidden=false;loginPanel.hidden=true;logout.hidden=shared;
 };
 async function write(key,path,fields,onSuccess){
  if(writing||!ready||!state)return;
  const body=operations.prepare(key,fields,state.revision);
  if(!requestFits(body)){inform('本次提交的文字合计超过 32 KiB，请缩短正文或说明后重试。','error');return}
  const previousIds=new Set(state.jobs.map(job=>job.id));writing=true;disableWrites(true);inform('正在保存，请保留当前内容…');
  try{const next=await client.request(path,{method:'POST',body});if(!validState(next))throw Error('没有收到有效记录回执。输入已保留，请使用相同内容重试。');operations.complete(key);rememberDrafts();onSuccess?.();render(next,{preserveDrafts:false});const targetId=key==='new-job'?next.jobs.find(job=>!previousIds.has(job.id))?.id:key.slice(0,key.lastIndexOf(':'));for(const article of jobsRoot.children)if(article.dataset.jobId===targetId)article.querySelector('h3')?.focus({preventScroll:true});inform('已保存。记录和状态来自服务端。','success')}
  catch(error){handleError(error)}finally{writing=false;disableWrites(false)}
 }
 async function refresh(){
  if(reading||writing)return;reading=true;get('refresh').disabled=true;
  try{
   if(!shared){
    const session=await client.request('/api/noor/auth/session');
    if(session.authenticated!==true){lock();inform('请先用本人账号登录。');return}
    client.setCsrf(session.csrf);
   }
   const next=await client.request(API+'/state');render(next);ready=true;
   inform(shared?'已读取共享云端记录。':'已读取已保存记录。审批仍须你本人确认。');
  }catch(error){if(!ready&&!shared)lock();handleError(error)}finally{reading=false;get('refresh').disabled=false}
 }
 get('back-display').addEventListener('click',()=>window.location.assign('/#/agents'));
 get('login').addEventListener('click',()=>window.location.assign('/api/noor/auth/github/start'));
 get('refresh').addEventListener('click',refresh);
 logout.addEventListener('click',async()=>{if(writing)return;logout.disabled=true;try{await client.request('/api/noor/auth/logout',{method:'POST',body:'{}'});lock();inform('已退出，任务内容已从此页面清除。')}catch(error){handleError(error)}finally{logout.disabled=false}});
 createForm.addEventListener('submit',event=>{event.preventDefault();const values=Object.fromEntries(new FormData(createForm));if(!textFits(values.instruction)){inform('输入超过 30,000 UTF-8 字节，请缩短后提交。','error');return}write('new-job',API+'/jobs',values,()=>createForm.reset())});
 refresh();
 return {refresh,clear:lock};
}

if(typeof document!=='undefined'&&document.getElementById('workspace'))mountConnect(document);
