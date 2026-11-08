import {createLocalProjectStore,localProjectForm,LOCAL_PROJECT_NOTICE,LOCAL_PROJECT_KEY,LOCAL_PROJECT_FORMAT} from './local-project-workspace.js';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function mountLocalProjectPanel(){
 const panel=document.createElement('dialog');panel.className='local-project-panel';panel.setAttribute('aria-labelledby','local-panel-title');
 panel.innerHTML='<header class="local-panel-header"><div><p>NOOR / PROJECTS</p><h2 id="local-panel-title" tabindex="-1">本地项目</h2></div><button type="button" data-local-close aria-label="关闭本地项目">返回 ×</button></header><div class="local-panel-body"></div>';
 document.body.append(panel);
 const body=panel.querySelector('.local-panel-body');
 const store=createLocalProjectStore({storage:{getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v)},locks:navigator.locks});
 let snapshot=null,trigger=null,saving=false,importText=null,importBase=null,oldOverflow='',draft=null;
 const message=(text,error=false)=>{let status=body.querySelector('[data-local-status]');if(!status){status=document.createElement('p');status.dataset.localStatus='';status.setAttribute('role','status');body.prepend(status);}status.textContent=text;status.classList.toggle('is-error',error);};
 function download(text,name){const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 function list(){
  importText=null;
  try{snapshot=store.read();}catch(error){body.innerHTML='<p data-local-status role="alert"></p><button type="button" data-local-export>导出原始记录</button>';message(error.message,true);return;}
  body.innerHTML=`<p class="local-panel-note">${LOCAL_PROJECT_NOTICE}</p><div class="local-panel-toolbar"><button type="button" data-local-new>新建项目</button><button type="button" data-local-export>导出备份</button><button type="button" data-local-import>导入项目</button><button type="button" data-local-refresh>刷新记录</button><input type="file" accept="application/json,.json" data-local-file hidden></div><p data-local-status role="status">${snapshot.data.projects.length} 个本地项目</p><div class="local-panel-list">${snapshot.data.projects.map(p=>`<article><div><p class="local-panel-meta">${esc(p.category)} · ${esc(p.owner)}${p.deadline?' · '+esc(p.deadline):''}</p><h3>${esc(p.name)}</h3><p>${esc(p.description)}</p></div><div class="local-panel-progress"><span>${esc(p.stage)}</span><p>${esc(p.next)}</p></div><button type="button" data-local-edit="${esc(p.id)}" aria-label="编辑 ${esc(p.name)}">编辑</button></article>`).join('')||'<div class="local-panel-empty"><h3>从第一个项目开始。</h3><p>记录目标、验收标准、当前阶段和下一步。</p></div>'}</div><details class="local-panel-inbox"><summary>内容接收与数据去向</summary><p>导出的 JSON 备份可以保存到你指定的本机文件夹或 iCloud Drive。换浏览器或设备时，选择“导入项目”并核对项目名称后加入当前记录。</p><p>这里也预留为智能体交付项目文件后的人工接收入口。当前尚未连接自动提交服务；文件选择和保存位置由你控制。</p><p>自动提交需要另行配置带身份验证的接收服务、项目权限和服务器存储。现有个人文字任务工作区仍保留原入口。</p></details>`;
 }
 function editor(id){
  const project=id?snapshot.data.projects.find(p=>p.id===id):null;
  if(id&&!project)return;
  body.innerHTML='<button type="button" data-local-list>← 项目列表</button>'+localProjectForm(project).replace('id="local-project-form"','id="local-panel-form"').replace('data-action="close-dialog"','data-local-list');
  const form=body.querySelector('form');form.localExpectedRaw=snapshot.raw;
  if(draft&&draft.id===(id||'')){for(const [key,value]of Object.entries(draft.values)){const input=form.elements.namedItem(key);if(input)input.value=value;}form.localExpectedRaw=draft.raw;}
  form.querySelector('input')?.focus({preventScroll:true});
 }
 function retainDraft(){const form=body.querySelector('form');if(form)draft={id:form.dataset.project||'',raw:form.localExpectedRaw,values:Object.fromEntries(new FormData(form))};}
 function open(button){trigger=button;list();oldOverflow=document.documentElement.style.overflow;if(document.documentElement.dataset.displayMode!=='dynamic')document.documentElement.style.overflow='hidden';panel.showModal();panel.querySelector('h2').focus({preventScroll:true});if(draft)message('有尚未保存的输入，重新打开相应项目编辑即可继续。');}
 function close(){if(saving)return;retainDraft();panel.close();}
 document.addEventListener('click',event=>{const button=event.target.closest?.('[data-open-local-projects]');if(!button)return;event.preventDefault();open(button);});
 panel.addEventListener('close',()=>{if(document.documentElement.dataset.displayMode!=='dynamic')document.documentElement.style.overflow=oldOverflow;trigger?.focus({preventScroll:true});});
 panel.addEventListener('cancel',event=>{if(event.target!==panel)return;event.preventDefault();close();});
 panel.addEventListener('click',async event=>{
  event.stopPropagation();const button=event.target.closest('button');if(!button||saving)return;
  if(button.hasAttribute('data-local-close')){close();return;}
  if(button.hasAttribute('data-local-review-conflict')){const form=body.querySelector('form');form.localExpectedRaw=button.reviewedRaw;button.closest('[data-local-conflict]').remove();form.querySelector('.form-error').textContent='已核对最新记录，可继续修改并保存。';return;}
  if(button.hasAttribute('data-local-new')){editor();return;}
  if(button.hasAttribute('data-local-edit')){editor(button.dataset.localEdit);return;}
  if(button.hasAttribute('data-local-list')){retainDraft();list();return;}
  if(button.hasAttribute('data-local-refresh')){list();return;}
  if(button.hasAttribute('data-local-export')){try{download(store.backup(),`NOOR-projects-${new Date().toISOString().slice(0,10)}.json`);}catch(error){message(error.message,true);}return;}
  if(button.hasAttribute('data-local-import')){body.querySelector('[data-local-file]').click();return;}
  if(button.hasAttribute('data-local-import-confirm')&&importText){
   saving=true;button.disabled=true;
   try{await store.importProjects({expectedRaw:importBase,text:importText});list();message('项目已导入当前浏览器。');}catch(error){message(error.message,true);}finally{saving=false;button.disabled=false;}
  }
 });
 panel.addEventListener('change',async event=>{
  event.stopPropagation();if(!event.target.matches('[data-local-file]'))return;
  const file=event.target.files[0];event.target.value='';if(!file)return;
  try{
   if(file.size>2_000_000)throw Error('请选择小于 2 MB 的项目备份。');
   const text=await file.text(),preview=JSON.parse(text);
   if(preview.format!==LOCAL_PROJECT_FORMAT||!Array.isArray(preview.data?.projects)||!preview.data.projects.length)throw Error('请选择 NOOR 本地项目备份。');
   importText=text;importBase=snapshot.raw;body.querySelector('[data-local-import-preview]')?.remove();
   const review=document.createElement('section');review.dataset.localImportPreview='';review.className='local-import-preview';review.innerHTML=`<h3>核对待导入的 ${preview.data.projects.length} 个项目</h3><p>${preview.data.projects.map(p=>esc(p.name)).join(' · ')}</p><p>加入当前项目列表。相同项目标识会停止导入。</p><button type="button" data-local-import-confirm>确认导入</button>`;body.querySelector('.local-panel-toolbar').after(review);
  }catch(error){importText=null;message(error.message,true);}
 });
 panel.addEventListener('submit',async event=>{
  event.preventDefault();event.stopPropagation();const form=event.target;if(form.id!=='local-panel-form'||saving)return;
  saving=true;const submit=form.querySelector('[type=submit]');submit.disabled=true;
  try{await store.saveProject({scope:'local',expectedRaw:form.localExpectedRaw,projectId:form.dataset.project,input:Object.fromEntries(new FormData(form)),now:new Date().toISOString(),id:'project-'+crypto.randomUUID()});draft=null;list();message('项目已保存。');}catch(error){form.querySelector('.form-error').textContent=error.message;retainDraft();if(error.code==='conflict'){try{const current=store.read(),latest=current.data.projects.find(p=>p.id===form.dataset.project);form.querySelector('[data-local-conflict]')?.remove();const review=document.createElement('section');review.dataset.localConflict='';review.innerHTML='<h3>最新保存内容</h3><p>'+esc(latest?JSON.stringify(latest):'当前项目列表已更新')+'</p><button type="button" data-local-review-conflict>已核对最新记录，继续使用我的输入</button>';review.querySelector('button').reviewedRaw=current.raw;form.querySelector('.form-error').after(review);}catch{}}}finally{saving=false;submit.disabled=false;}
 });
 window.addEventListener('storage',event=>{if(panel.open&&(event.key===LOCAL_PROJECT_KEY||event.key===null))message('另一标签页已更新记录。你的输入仍保留，返回列表并刷新后核对。',true);});
 if(document.documentElement.dataset.displayMode!=='dynamic'){const button=document.createElement('button');button.className='local-project-entry local-project-static-entry';button.dataset.openLocalProjects='';button.textContent='本地项目';document.body.append(button);}
}
