import {element} from '../js/markup.js';
import {roundOverview,roundChoices} from './letter-overview.js';
import {installLetterBack} from '../js/letter-navigation.js';
import {cloudLetters} from './letter-inbox.js';
import {letterStatusGroup,selectLetters} from '../js/letter-state.js';
import {paperReductionLabels,paperRetryPrompt} from '../js/paper-reduction.js';
import {agentSpec} from '../js/agent-spec.js';
import {agentName} from '../js/upload-contract.js';
import {loadPaperComparison,paperComparison} from './paper-comparison.js';
import {takeLetterPreview,targetLetter,selectProjectLetter} from '../js/letter-transfer.js';
import {letterReturnTarget,letterStartsOpen} from '../js/project-route.js';
import {mountLetter} from './letter-scene.js';
export const TEXT_BYTE_LIMIT=30000;
export const REQUEST_BYTE_LIMIT=32768;
export const STATUS_LABELS=Object.freeze({registered:'已登记 · 待结果',pending_review:'待审批',confirmed:'已确认',returned:'已退回'});
export const statusFilter=letterStatusGroup;
export const statusLabel=value=>value==='superseded'?'版本已更新':paperReductionLabels[value]||STATUS_LABELS[value]||'状态待核对';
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
    headers['X-Noor-Request']='1';if(token)headers['X-Noor-CSRF']=token;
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

function field(form,{id,label,name,value='',rows=4,textarea=false,required=false,maxLength}){
 const group=element('div','connect-field'),caption=element('label',null,label);caption.htmlFor=id;
 const input=element(textarea?'textarea':'input');input.id=id;input.name=name;input.value=value;input.required=required;
 if(textarea)input.rows=rows;else input.autocomplete='off';if(maxLength)input.maxLength=maxLength;
 group.append(caption,input);form.append(group);return input;
}
const stampFormat=new Intl.DateTimeFormat('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
function stamp(value){
 if(!value)return '';
 const date=new Date(value);return Number.isNaN(date.getTime())?'':stampFormat.format(date);
}
const iconPaths={
 input:'M5 4h12l3 3v13H5z M8 9h6m-6 4h9m-9 3h6',
 submit:'M3 18h18v3H3z M12 15V3m-5 5 5-5 5 5',
 review:'M5 3h12l3 3v15H5z M8 12l3 3 5-6',
 done:'M4 6h16v12H4z M4 7l8 6 8-6',
};
function lineIcon(name){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',iconPaths[name]);svg.append(path);return svg;
}
function progress(job){
 const section=element('section','letter-progress');
 section.append(element('h4','section-label','交付进度'));
 const list=element('ol','job-progress');
 const outcome=statusFilter(job.status);
 const pending=outcome==='pending_review',returned=outcome==='returned',confirmed=outcome==='confirmed';
 const history=[
  {icon:'input',label:'登记指令',detail:job.input?.name,state:'done'},
  {icon:'submit',label:'提交结果',detail:job.agent||job.result?.name,state:job.result?'done':'current'},
  {icon:'review',label:'版本审批',detail:job.review?.kind,state:confirmed||returned?'done':pending?'current':'waiting'},
  {icon:'done',label:returned?statusLabel(job.status):'完成交接',detail:confirmed||returned?stamp(job.at):'',state:returned?'returned':confirmed?'done':'waiting'}
 ];
 // A standalone version review begins with its submission; it has no instruction to register.
 if(job.source==='review'&&!job.input)history.shift();
 for(const row of history){
  const item=element('li');item.dataset.state=row.state;
  const copy=element('div');copy.append(element('strong',null,row.label));
  if(row.detail)copy.append(element('small',null,row.detail));
  item.append(lineIcon(row.icon),copy);
  const mark=element('span','step-mark');mark.setAttribute('aria-label',{done:'已完成',current:'当前步骤',waiting:'待处理',returned:'已退回'}[row.state]);
  if(row.state==='current')item.setAttribute('aria-current','step');
  item.append(mark);list.append(item);
 }
 section.append(list);return section;
}
function details(label,content,open=false){const node=element('details','job-section');node.open=open;node.append(element('summary',null,label),content);return node}
function copyBlock(value,verbatim=false){
 const p=element('pre','body-copy');p.tabIndex=0;
 for(const part of (value||'').split(/(`[^`\n]+`|--[\w-]+)/g)){
  if(part.startsWith('`')||part.startsWith('--'))p.append(element('code',null,!verbatim&&part.startsWith('`')?part.slice(1,-1):part));
  else p.append(document.createTextNode(part));
 }
 return p;
}

function previewDocument(docRecord,openKey,wasOpen,jobAgent){
 const face=element('div','document-preview');
 const raw=docRecord.content||docRecord.summary||'';
 const lines=raw.split(/\r?\n/);
 const heading=lines.find(line=>/^#{1,6}\s+/.test(line));
 const name=docRecord.name||heading?.replace(/^#{1,6}\s+/,'');
 if(name)face.append(element('p','document-name',name));
 const agent=agentName(docRecord.agent||jobAgent);
 const {model,reasoningEffort}=agentSpec(docRecord),hasSpec=Boolean(model||reasoningEffort);
 if(hasSpec){
  const metadata=element('p','document-spec'),names=[agent,model].filter(Boolean).join(' · ');
  const label=element('span','agent-spec',names);
  if(reasoningEffort){
   if(names)label.append(document.createTextNode(' · '));
   label.append(element('b',null,reasoningEffort));
  }
  metadata.append(label);face.append(metadata);
 }
 const paragraphs=lines.filter(line=>line.trim()&&!/^\s*(?:#{1,6}\s|\||```)/.test(line))
  .slice(0,2).map(line=>line.replace(/`([^`]+)`/g,'$1').replace(/^\s*[-*]\s+/,'').trim());
 const summary=hasSpec&&docRecord.summary?.trim()===agent+' 提交'?'':docRecord.summary;
 const excerpt=summary||paragraphs.join(' ')||heading?.replace(/^#{1,6}\s+/,'');
 if(excerpt)face.append(element('p','document-excerpt',excerpt));
 const tools=element('div','document-tools');
 if(raw){
  const full=element('details','document-original');
  full.dataset.openKey=openKey;
  full.append(element('summary',null,'完整原文'));
  function showOriginal(){
   if(full.open&&full.children.length===1){
    full.append(docRecord.contentTruncated?element('p','document-excerpt','正在读取完整原文…'):copyBlock(raw,true));
   }
  }
  full.open=wasOpen;showOriginal();full.addEventListener('toggle',showOriginal);
  tools.append(full);
 }
 if(docRecord.versionLabel)tools.append(element('small','document-version',docRecord.versionLabel));
 face.append(tools);return face;
}

export function mountConnect(doc=document){
 const currentUrl=new URL(doc.location.href);
 const projectId=currentUrl.searchParams.get('projectId');
 const params=currentUrl.searchParams;
 const originPage=params.get('from');
 const wanted={id:params.get('jobId'),approval:params.get('approvalId')};
 if(!wanted.id&&currentUrl.hash){try{wanted.id=decodeURIComponent(currentUrl.hash.slice(1));}catch{}}
 let startQueue=params.get('queue')==='1';
 const deepLink=letterStartsOpen(params,currentUrl.hash);
 let openFirst=!params.has('filter')&&!params.has('q')&&params.get('screen')!=='1';
 const query=(params.get('q')||'').trim();
 const initialFilter=params.get('filter');
 let activeFilter=Object.hasOwn(STATUS_LABELS,initialFilter)||initialFilter==='done'?initialFilter:'all';
 const local=['127.0.0.1','localhost','[::1]'].includes(currentUrl.hostname);
 const shared=currentUrl.origin==='https://business.ethansilas.com',ownerLogin=!shared&&!local;
 const get=id=>doc.getElementById(id),client=createApiClient({shared}),operations=createOperationCache(),drafts=new Map();
 let adapter=local?null:cloudLetters(client);
 const notice=get('notice'),workspace=get('workspace'),loginPanel=get('login-panel'),logout=get('logout'),jobsRoot=get('jobs'),createForm=get('create-job');
 installLetterBack(doc);
 const back=get('back-link');
 const {href,label}=letterReturnTarget(params);
 back.href=href;back.setAttribute('aria-label',label);get('back-label').textContent=label;
 let state=null,writing=false,reading=false,ready=false,lastRead='',focusedJob='',showingPreview=false;
 const rowKey=row=>JSON.stringify([row.projectId||'',row.id]);
 const queueRows=()=>selectLetters(state.jobs,'pending_review',query);
 const retry=get('retry-read'),composer=get('composer'),scopePicker=get('project-select');
 const openers=projectId?[]:[...doc.querySelectorAll('[data-compose]')];
 let composeSource=null,composeOpener=null;
 if(projectId){
  doc.body.dataset.projectLetter='';
  get('close-letter').remove();
  get('close-composer').textContent='返回信纸';
  workspace.querySelector('.workspace-meta').remove();
 }
 function openComposer(source=null){
  if(!ready||writing||reading||source?.canSubmit===false||(!source&&state?.canCompose===false))return;
  composeSource=source;composeOpener=doc.activeElement;
  composer.hidden=false;get('inbox').hidden=true;
  get('task-title').focus();
 }
 for(const opener of openers)opener.addEventListener('click',()=>openComposer());
 function closeComposer(){composeSource=null;composer.hidden=true;get('inbox').hidden=false;get('compose-status').textContent='';}
 function returnFromComposer(){closeComposer();(composeOpener||openers[0])?.focus();}
 get('close-composer').addEventListener('click',returnFromComposer);
 doc.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!composer.hidden){event.preventDefault();returnFromComposer();}
 });
 scopePicker.addEventListener('change',()=>{
  const next=new URL(currentUrl.pathname,doc.location.origin);
  if(scopePicker.value)next.searchParams.set('projectId',scopePicker.value);
  next.searchParams.set('screen','1');
  if(['control','activity','project','workflow'].includes(originPage))next.searchParams.set('from',originPage);
  if(originPage==='project'||originPage==='workflow'){
   const origin=params.get('fromProject')||projectId;
   if(origin)next.searchParams.set('fromProject',origin);
   if(params.has('projectQuery'))next.searchParams.set('projectQuery',params.get('projectQuery'));
  }
  if(activeFilter!=='all')next.searchParams.set('filter',activeFilter);
  if(query)next.searchParams.set('q',query);
  doc.location.assign(next.href);
 });
 function renderScope(next){
  if(projectId){
   if(originPage!=='activity'&&next.project?.name&&!params.has('fromProject'))back.setAttribute('aria-label',label+' '+next.project.name);
   return;
  }
  const projects=Array.isArray(next.projects)?next.projects:[];
  const choices=new Map(projects.filter(p=>p?.id&&p.name).map(p=>[p.id,p.name]));
  const global=element('option',null,'全部项目');global.value='';
  scopePicker.replaceChildren(global);
  for(const [id,name] of choices){const option=element('option',null,name);option.value=id;scopePicker.append(option);}
  scopePicker.value='';get('project-picker').hidden=!choices.size;
 }
 function applyFilter(){
  for(const button of jobsRoot.querySelectorAll('.job-filter'))button.setAttribute('aria-pressed',String(button.dataset.filter===activeFilter));
  const cards=jobsRoot.querySelectorAll('article.job');
  const visible=new Set(selectLetters(state.jobs,activeFilter,query).map(rowKey));
  for(const article of cards){
   article.hidden=projectId||focusedJob?article.dataset.rowKey!==focusedJob:!visible.has(article.dataset.rowKey);
   article.dataset.expanded=String(article.dataset.rowKey===focusedJob);
   article.querySelector('h3 button')?.setAttribute('aria-expanded',article.dataset.expanded);
   const nav=article.querySelector('.round-links');
   if(nav&&article.dataset.expanded==='true'){
    loadPaperComparison(article);
    const job=state.jobs.find(row=>rowKey(row)===focusedJob);
    roundChoices(nav,job,n=>{
     const id='round:'+n,to=new URL(doc.location.href);
     to.hash='';to.searchParams.delete('cover');to.searchParams.delete('approvalId');
     to.searchParams.set('projectId',job.projectId);to.searchParams.set('jobId',id);
     if(projectId!==job.projectId){doc.location.assign(to.href);return;}
     const other=state.jobs.find(row=>row.projectId===job.projectId&&row.id===id);
     doc.defaultView.history.replaceState(doc.defaultView.history.state,'',to);
     wanted.id=id;wanted.approval=null;
     if(other)focusLetter(other);
     else refresh();
    });
   }
  }
  const summary=jobsRoot.querySelector('.job-summary');
  if(summary)summary.hidden=!!focusedJob;
  const empty=get('empty');empty.hidden=[...cards].some(article=>!article.hidden);
  empty.textContent=cards.length?'此状态下暂无交接记录。':'还没有交接记录。';
 }
 function summaryBar(jobs){
  const bar=element('div','job-summary');
  bar.setAttribute('role','group');bar.setAttribute('aria-label','按状态筛选');
  const filters={all:'全部',...STATUS_LABELS};if(initialFilter==='done')filters.done='已处理';
  for(const [key,label] of Object.entries(filters)){
   const count=selectLetters(jobs,key,query).length;
   const button=element('button','job-filter');
   button.type='button';button.dataset.filter=key;button.setAttribute('aria-label',label+' '+count);
   button.append(element('span',null,label),element('b',null,String(count)));
   button.addEventListener('click',()=>{activeFilter=key;applyFilter()});
   bar.append(button);
  }
  return bar;
 }
 if(!ownerLogin){
  loginPanel?.remove();logout?.remove();
 }
 if(shared){
  get('input-limit').textContent='此处提交的文字可由访问本站的人读取。最多 30,000 UTF-8 字节。';
 }
 const inform=(message,tone='normal')=>{notice.textContent=message;notice.dataset.tone=tone;get('compose-status').textContent=!composer.hidden?message:'';};

 const lock=()=>{
  ready=false;state=null;lastRead='';activeFilter='all';client.clear();operations.clear();drafts.clear();retry.hidden=true;
  closeComposer();jobsRoot.replaceChildren();createForm.reset();workspace.hidden=true;if(ownerLogin){loginPanel.hidden=false;logout.hidden=true;}
 };
 const handleError=error=>{
  if(error.status===401&&ownerLogin){lock();inform('登录已过期，任务内容已从此页面清除。请重新登录。','error');return}
  if(error.status===409){inform('记录已在其他会话变化。当前输入已保留，请先刷新记录，再核对并重试。','error');return}
  inform(error.message||'操作未完成，请保留内容后重试。','error');
 };
 const syncControls=()=>{
  for(const opener of openers)opener.disabled=!ready||reading||writing||state?.canCompose===false;
  if(!projectId)scopePicker.disabled=writing;
  for(const control of workspace.querySelectorAll('button[type="submit"]'))control.disabled=!ready||reading||writing;
  get('refresh').disabled=reading||writing;retry.disabled=reading||writing;if(ownerLogin)logout.disabled=reading||writing;
 };
 const rememberDrafts=()=>{
  for(const form of jobsRoot.querySelectorAll('form[data-draft-key]')){
   const values={};for(const input of form.querySelectorAll('input[name],textarea[name]'))values[input.name]=input.value;
   drafts.set(form.dataset.draftKey,{...drafts.get(form.dataset.draftKey),...values});
  }
  for(const d of jobsRoot.querySelectorAll('details[data-open-key]'))drafts.set(d.dataset.openKey,{open:d.open});
 };
 const render=(next,{preserveDrafts=true,preview=false}={})=>{
  if(!validState(next))throw Error('记录回执格式无效，当前输入已保留，请刷新后再试。');
  const updatingPreview=showingPreview&&!preview,paper=get('letter-paper'),scrollTop=paper.scrollTop;
  const active=updatingPreview&&jobsRoot.contains(doc.activeElement)?doc.activeElement:null;
  const activeRow=active?.closest('article.job')?.dataset.rowKey;
  showingPreview=preview;
  if(preserveDrafts)rememberDrafts();
  state=next;lastRead=new Date(preview?next.at:Date.now()).toLocaleString('zh-CN',{hour12:false});
  renderScope(next);
  jobsRoot.replaceChildren();const jobs=Array.isArray(next.jobs)?next.jobs:[];get('empty').hidden=jobs.length>0;
  if(!projectId)jobsRoot.append(summaryBar(jobs));
  jobs.forEach((job,index)=>{
   const key=rowKey(job);
   const article=element('article','panel connect-card job'),heading=element('div','job-heading'),status=element('span','status',statusLabel(job.status)),title=element('h3');
   status.dataset.status=job.status;article.dataset.jobId=job.id;article.dataset.rowKey=key;title.tabIndex=-1;
   if(job.review)article.dataset.approvalId=job.review.id;
   const subject=projectId?title:element('button');
   if(job.round){
    subject.append(element('span','letter-latin','Round '+String(job.round).padStart(2,'0')),doc.createTextNode(' · '),element('span','letter-subject',job.projectName||job.title.replace(/^Round \d+\s*·\s*/,'')));
   }else subject.textContent=job.title;
   heading.append(title,status);article.append(heading);
   if(!projectId){
    subject.type='button';subject.addEventListener('click',()=>focusLetter(job));
    title.append(subject);
    const back=element('button','job-back','← 交接记录');back.type='button';
    back.addEventListener('click',()=>{focusedJob='';applyFilter();subject.focus();});
    article.append(back);
   }
   article.dataset.status=job.status;
   const intro=element('div','letter-intro');
   intro.append(element('p','letter-greeting','Hi Ethan,'));
   const reported=agentSpec(job.result);
   const summary=(reported.model||reported.reasoningEffort)&&job.result.summary?.trim()===agentName(job.agent)+' 提交'?'':job.result?.summary;
   const lead=job.input?.content||summary||job.review?.question;
   const passages=[lead,summary,job.review?.question]
    .filter((text,index,all)=>text?.trim()&&all.findIndex(value=>value?.trim()===text.trim())===index);
   for(const text of passages)intro.append(copyBlock(text));
   article.append(intro);
   const sections=element('div','letter-sections');
   sections.append(job.round?roundOverview(job,statusLabel(job.status)):progress(job));
   const documents=job.paper?.draft?[]:job.documents||(job.result||job.input?[job.result||job.input]:[]);
   const previews=element('div','round-letter-previews');
   for(const docRecord of documents){
    const result=element('section','letter-result');
    const agent=({codex:'Codex',antigravity:'Antigravity'})[docRecord.agent]||docRecord.agent;
    result.append(element('h4','section-label'+(agent?' agent-name':''),agent||'文档预览'));
    const disclosureKey=key+':original:'+(docRecord.materialVersionId||docRecord.versionId||docRecord.name);
    const preview=previewDocument(docRecord,disclosureKey,!!drafts.get(disclosureKey)?.open,job.agent);
    const attachment=docRecord.attachment;
    if(attachment){
     const tools=preview.querySelector('.document-tools');
     if(attachment.name!==docRecord.name)tools.before(element('p','attachment-name',attachment.name));
     const view=element('button','attachment-action','网页预览');view.type='button';view.dataset.attachmentName=attachment.name;
     const download=element('a','attachment-action','下载原件');download.download=attachment.name;
     if(attachment.fileId)download.href='/api/noor/files/'+encodeURIComponent(attachment.fileId);
     else if(attachment.base64){
      download.href='#download';
      download.addEventListener('click',async event=>{event.preventDefault();const {downloadLocal}=await import('./letter-attachment.js');downloadLocal(attachment);});
     }else download.hidden=true;
     view.addEventListener('click',async()=>{
      const {openAttachment}=await import('./letter-attachment.js');
      openAttachment(doc,attachment,view,client);
     });
     tools.append(view,download);
    }else if(job.projectId&&(docRecord.materialId||docRecord.fileId)){
     const library=!!docRecord.materialId,link=element('a','attachment-action',library?'查看来源资料':'查看项目产物');
     const params=new URLSearchParams({selected:library?docRecord.materialId:docRecord.fileId});
     const version=library?docRecord.materialVersionId:docRecord.versionId;if(version)params.set('version',version);
     link.href='/#/'+(library?'library':'artifacts')+'?'+params;preview.querySelector('.document-tools').append(link);
    }
    result.append(preview);previews.append(result);
   }
   if(previews.children.length)sections.append(previews);
   article.append(sections);
   if(job.paper?.original&&job.paper.draft)article.append(paperComparison(doc,job.paper));
   if(job.paper?.original&&!local){
    const actions=element('section','job-section letter-review round-review paper-reduction-actions');
    const buttons=element('div','button-row');
    if(job.status==='reducing'){
     const refreshButton=element('button','outline-button','刷新降重状态');refreshButton.type='button';
     refreshButton.addEventListener('click',refresh);buttons.append(refreshButton);actions.append(buttons);
    }
    if(job.status==='reduction_failed')actions.prepend(element('p','paper-reduction-error',job.paper.error));
    if(['reduction_review','reduction_failed'].includes(job.status)){
     const identity={fileId:job.paper.selectedFileId,attemptId:job.paper.attemptId};
     const form=element('form','review-form');form.append(buttons);actions.append(form);
     if(job.status==='reduction_review'){
      const deliver=element('button','primary-button','确认降重稿并交付');deliver.type='submit';deliver.value='deliver';buttons.append(deliver);
     }
     const retryPaper=element('button','outline-button','重新降重');retryPaper.type='submit';retryPaper.value='retry';buttons.append(retryPaper);
     form.addEventListener('submit',event=>{
      event.preventDefault();if(!ready||reading||writing)return;
      if(event.submitter?.value==='retry'){
       if(window.confirm(paperRetryPrompt))void write(key+':paper-retry','/paper-retry',{...identity,confirmCost:true},null,job);
      }else if(event.submitter?.value==='deliver')void write(key+':paper-deliver','/paper-deliver',identity,null,job);
     });
    }
    if(actions.children.length)article.append(actions);
   }
   // This minimal handoff accepts one result per task. Returned results remain
   // readable and can seed a new task, never overwrite their original review.
   if(job.status==='registered'&&job.canSubmit!==false){
    const draftKey=key+':result',draft=drafts.get(draftKey)||{},form=element('form','result-form');form.dataset.draftKey=draftKey;
    field(form,{id:'result-name-'+index,label:'结果名称',name:'name',value:draft.name||job.result?.name||'文字结果',required:true,maxLength:160});
    field(form,{id:'result-content-'+index,label:'结果正文',name:'content',value:draft.content||'',required:true,textarea:true,rows:6});
    field(form,{id:'result-summary-'+index,label:'执行说明 / 来源依据（必填）',name:'summary',value:draft.summary||'',required:true,maxLength:1000,textarea:true,rows:2});
    const submit=element('button','primary-button','提交审批');submit.type='submit';form.append(submit);
    form.addEventListener('submit',event=>{event.preventDefault();if(!ready||reading||writing)return;const values=Object.fromEntries(new FormData(form));if(!textFits(values.content)||!textFits(values.summary)){inform('文字超过 30,000 UTF-8 字节，请缩短后提交。','error');return}write(draftKey,'/jobs/'+encodeURIComponent(job.id)+'/result',values,()=>{drafts.delete(draftKey)},job)});
    const disclosure=details('提交文字结果',form,drafts.get(key+':submit-open')?.open??!job.result);disclosure.dataset.openKey=key+':submit-open';article.append(disclosure);
   }
   const choices=(job.paper?.choices||[]).filter(choice=>choice.fileId!==job.paper.selectedFileId);
   const canReturn=job.canDecide||preview&&job.status==='pending_review';
   const sample=job.stage==='sample';
   const canSelect=!sample&&(job.paper?choices.length>0:canReturn);
   if(job.round&&(canReturn||canSelect)&&!local){
    const review=element('section','job-section letter-review round-review');
    review.append(element('h4','section-label','你的批复'));
    const form=element('form','review-form'),draftKey=key+':round';
    form.dataset.draftKey=draftKey;
    if(canReturn)field(form,{id:'round-comment-'+index,label:'修改意见',name:'comment',textarea:true,maxLength:2000,rows:4,value:drafts.get(draftKey)?.comment||''});
    let choice;
    if(choices.length>1){
     const label=element('label','paper-final-choice','终版文件');
     choice=element('select');choice.name='fileId';choice.required=true;
     const placeholder=element('option',null,'请选择一份论文稿件');placeholder.value='';choice.append(placeholder);
     for(const {fileId,name,agent} of choices){const option=element('option',null,agent?name+' · '+agent:name);option.value=fileId;choice.append(option);}
     label.append(choice);form.append(label);
    }
    const buttons=element('div','button-row');
    const decisions=[...(canReturn?[['returned',job.stage?'退改至 Round '+String(job.round+1).padStart(2,'0'):'提出修改意见（打回重做）']]:[]),
     ...(sample&&canReturn?[['advanced','样稿通过，开全稿']]:[]),
     ...(canSelect?[['confirmed',job.paper?(job.paper.selectedFileId?'更换终版':'选定终版'):'确认本轮定稿']]:[])];
    for(const [decision,label] of decisions){
     const button=element('button','outline-button',label);
     button.type='submit';button.value=decision;button.disabled=preview;button.formNoValidate=decision==='returned';buttons.append(button);
    }
    form.append(buttons);
    form.addEventListener('submit',async event=>{
     event.preventDefault();if(!ready||reading||writing)return;
     const decision=event.submitter?.value,comment=form.elements.comment?.value.trim()||'';
     if(decision==='returned'&&!comment){form.elements.comment.focus();inform('请填写修改意见。','error');return;}
     const fileId=decision==='confirmed'&&(choice?.value||choices[0]?.fileId);
     if(!['confirmed','returned','advanced'].includes(decision))return;
     const receipt=decision!=='returned'&&job.platformReceipt;
     if(receipt&&!window.confirm('本轮看稿记录已提交、客户已明确认可，并已收到'+(sample?'样稿':'终稿')+'确认通知？'))return;
     if(decision==='advanced'&&!receipt&&!window.confirm('确认样稿并进入全稿？'))return;
     if(decision==='confirmed'&&!window.confirm(job.paper?'选定这份论文稿件为终版并进入降重流程？':'将本轮选为交付终版？'))return;
     await write(draftKey,'/round-decision',{decision,comment,...(receipt?{receipt:true}:{}),...(fileId?{fileId}:{})},()=>drafts.delete(draftKey),job);
    });
    review.append(form);article.append(review);
   }else if(job.roundNote){
    const review=element('section','job-section letter-review');
    review.append(element('h4','section-label','修改意见'),copyBlock(job.roundNote));article.append(review);
   }
   if(job.review){
    const review=element('section','job-section letter-review');review.append(element('h4','section-label','你的批复'));
    if(job.review.question&&!passages.includes(job.review.question))review.append(element('p','review-question',job.review.question));
    if(job.review.status==='pending'&&job.result&&job.status==='pending_review'){
     const form=element('form','review-form'),draftKey=key+':review';form.dataset.draftKey=draftKey;
     const comment=field(form,{id:'review-comment-'+index,label:'审批意见（退回时必填）',name:'comment',value:drafts.get(draftKey)?.comment||'',maxLength:2000,textarea:true,rows:3});
     const count=element('output','comment-count');count.setAttribute('for',comment.id);
     const updateCount=()=>{count.textContent=comment.value.length+' / '+comment.maxLength;};
     updateCount();comment.addEventListener('input',updateCount);comment.parentElement.append(count);
     const buttons=element('div','button-row');for(const [decision,label]of [['confirmed','确认通过当前版本'],['returned','退回修改']]){const button=element('button',decision==='confirmed'?'primary-button':'outline-button',label);button.type='submit';button.name='decision';button.value=decision;button.dataset.decision=decision;buttons.append(button)}form.append(buttons);
     form.addEventListener('submit',event=>{event.preventDefault();if(!ready||reading||writing)return;const decision=event.submitter?.value;if(!['confirmed','returned'].includes(decision))return;const comment=form.elements.namedItem('comment').value.trim();if(decision==='returned'&&!comment){inform('请填写退回意见，再提交决定。','error');form.elements.namedItem('comment').focus();return}if(!textFits(comment)){inform('审批意见超过文字上限。','error');return}if(!window.confirm((decision==='confirmed'?'确认通过':'确认退回')+'当前结果版本？\n'+job.result.versionId+'\n此操作会保存你的审批决定。'))return;write(draftKey,'/reviews/'+encodeURIComponent(job.review.id),{decision,comment},()=>drafts.delete(draftKey),job)});
     review.append(form);
    }else{review.append(element('p','review-note',job.status==='superseded'?'关联材料已更新。':job.review.status==='confirmed'?'此版本已通过。':job.review.status==='returned'?'此版本已退回。':'审批状态待核对。'));if(job.review.comment)review.append(element('p','review-comment',job.review.comment))}
    article.append(review);
   }
   if(job.status==='returned'&&job.input?.content&&job.canSubmit!==false){
    const retry=element('section','job-section'),button=element('button','outline-button','新建任务重提');button.type='button';
    retry.append(button);
    button.addEventListener('click',()=>{if(!ready||reading||writing)return;try{openComposer(job);fillReturnedTaskDraft(createForm,job);inform('已载入原指令。')}catch(error){handleError(error)}});
    article.append(retry);
   }
   jobsRoot.append(article);
  });
  const target=projectId?selectProjectLetter(next.jobs,wanted):targetLetter(next.jobs,wanted);
  const requestMissing=(wanted.id||wanted.approval)&&!target;
  if(target)focusedJob=rowKey(target);
  else if(projectId)focusedJob='';
  else if(!requestMissing&&(startQueue||openFirst)){
   const first=queueRows()[0]||(openFirst&&next.jobs[0]);focusedJob=first?rowKey(first):'';
  }
  else if(!next.jobs.some(job=>rowKey(job)===focusedJob))focusedJob='';
  if(!projectId&&(!preview||jobs.length)){wanted.id=null;wanted.approval=null;startQueue=false;openFirst=false;}
  applyFilter();workspace.hidden=false;
  if(target&&doc.body.dataset.letter==='open'&&!preview&&!doc.activeElement?.closest('#workspace'))focusLetter(target);
  if(updatingPreview){
   const row=[...jobsRoot.querySelectorAll('article.job')].find(el=>el.dataset.rowKey===activeRow);
   const focused=active&&[...(row||jobsRoot).querySelectorAll('h3,button,a,summary,input,textarea,pre')].find(el=>
    el.tagName===active.tagName&&el.className===active.className&&el.name===active.name&&
    (el.name||el.dataset.filter===active.dataset.filter&&el.textContent===active.textContent));
   focused?.focus({preventScroll:true});
   paper.scrollTop=scrollTop;
  }
  if(requestMissing){get('empty').hidden=false;get('empty').textContent='此工作区未找到指定记录。';}
  if(ownerLogin){loginPanel.hidden=true;logout.hidden=false;}
 };
 const sourceName=local?'这台 Mac 的本地记录':shared?'共享云端记录':'本人工作区';
 const currentNotice=()=>sourceName+' · 最后读取 '+lastRead;
 function readFailed(error,prefix=''){
  ready=false;
  if(error.status===401&&ownerLogin){handleError(error);return;}
  retry.hidden=false;
  inform(prefix+(state?'当前显示 '+lastRead+' 读取的记录，写入已暂停。':'文字交接读取失败。')+(error.message||''),'error');
 }
 function focusLetter(job){
  focusedJob=job?rowKey(job):'';applyFilter();
  const article=[...jobsRoot.querySelectorAll('article.job')].find(node=>node.dataset.rowKey===focusedJob);
  (article?.querySelector('h3')||get('workspace-title')).focus({preventScroll:true});
  get('letter-paper').scrollTop=0;
 }
 async function write(key,path,fields,onSuccess,job=null){
  if(writing||reading||!ready||!state)return;
  const revision=job?.revision??state.revision;
  const operationScope=job?job.projectId:projectId;
  const operationKey=JSON.stringify([operationScope||'',key]);
  const body=operations.prepare(operationKey,fields,revision);
  if(!requestFits(body)){inform('本次提交的文字合计超过 32 KiB，请缩短正文或说明后重试。','error');return;}
  const previousIds=new Set(state.jobs.map(rowKey));
  writing=true;syncControls();inform('正在保存…');
  try{
   const created=await adapter.write({path,projectId:operationScope,body,job});
   operations.complete(operationKey);rememberDrafts();onSuccess?.();
   try{render(await adapter.read(projectId),{preserveDrafts:false});}
   catch(error){readFailed(error,'已保存，重新读取失败。');return;}
   ready=!state.readOnly;retry.hidden=true;
   const current=state.jobs.find(row=>job&&rowKey(row)===rowKey(job));
   if(!projectId&&path.startsWith('/reviews/')){
    const pending=queueRows();focusLetter(pending[0]||current);
    inform(pending.length?'已保存批复，已打开下一封。还剩 '+pending.length+' 封待审批。':'当前待审批已全部处理。','success');
   }else{
    focusLetter(path==='/jobs'?(state.jobs.find(row=>created&&row.id===created&&(!operationScope||row.projectId===operationScope))||state.jobs.find(row=>!previousIds.has(rowKey(row)))):current);
    inform('已保存。','success');
   }
  }catch(error){
   if(error.status===409){ready=false;retry.hidden=false;}
   handleError(error);
  }finally{writing=false;syncControls();}
 }
 async function refresh(){
  if(reading||writing)return;reading=true;syncControls();
  try{
   if(local&&!adapter){const {createLocalLetters}=await import('./letter-local.js');adapter=createLocalLetters();}
   if(ownerLogin){
    const session=await client.request('/api/noor/auth/session');
    if(session.authenticated!==true){lock();inform('请先用本人账号登录。');return;}
    client.setCsrf(session.csrf);
   }
   render(await adapter.read(projectId));ready=!state.readOnly;retry.hidden=true;
   inform(currentNotice()+(state.readOnly?' · 写入已暂停':''));
  }catch(error){readFailed(error);}
  finally{reading=false;syncControls();}
 }
 get('refresh').addEventListener('click',refresh);retry.addEventListener('click',refresh);
 if(ownerLogin)logout.addEventListener('click',async()=>{if(writing)return;logout.disabled=true;try{await client.request('/api/noor/auth/logout',{method:'POST',body:'{}'});lock();inform('已退出，任务内容已从此页面清除。')}catch(error){handleError(error)}finally{logout.disabled=false}});
 createForm.addEventListener('submit',event=>{event.preventDefault();const values=Object.fromEntries(new FormData(createForm));if(!textFits(values.instruction)){inform('输入超过 30,000 UTF-8 字节，请缩短后提交。','error');return}write('new-job','/jobs',values,()=>{createForm.reset();closeComposer();activeFilter='all';},composeSource)});
 if(projectId&&(local||shared)){
  try{const preview=takeLetterPreview(doc.defaultView.sessionStorage,currentUrl);if(preview&&validState(preview))render(preview,{preview:true});}catch{}
 }
 function paperFonts(){
  if(doc.getElementById('paper-serif-font'))return;
  const link=doc.createElement('link');link.id='paper-serif-font';link.rel='stylesheet';
  link.href='https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@300..400&display=swap';
  link.referrerPolicy='no-referrer';doc.head.append(link);
 }
 mountLetter(doc,{startFocused:deepLink,waitForPaper:()=>projectId&&!state?initialRead:null,onOpen:paperFonts,onFocus:()=>{
  if(!focusedJob)return;
  const row=[...jobsRoot.querySelectorAll('article')].find(node=>node.dataset.rowKey===focusedJob);
  row?.querySelector('h3')?.focus({preventScroll:true});
 }});
 const initialRead=refresh();
 return {refresh,clear:lock};
}

if(typeof document!=='undefined'&&document.getElementById('workspace'))mountConnect(document);
