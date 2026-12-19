import {slidePlan,readSlidePlan,samplePlan} from './library-slide-plan.js';

const action=(name,label,css='outline-button')=>`<button type="button" data-plan="${name}" class="${css}">${label}</button>`;
const text=(key,label,mode='text')=>`<label>${label}<input type="text" name="${key}" inputmode="${mode}"></label>`;
const notes=(key,label)=>`<label>${label}<textarea name="${key}" rows="1"></textarea></label>`;
const control=(key,label)=>`<button type="button" class="text-link" data-plan="${key}">${label}</button>`;
const time=(key,label)=>text(key,label,'numeric');
const pageMarkup=`<fieldset>
  <legend></legend>
  <div class="slide-plan-tools">
    <select name="kind" aria-label="页面用途"><option value="main">主讲</option><option value="backup">备查</option></select>
    ${control('up','上移')}${control('down','下移')}${control('remove','移除')}
  </div>
  ${notes('title','标题或任务')}${notes('source','依据或出处')}${notes('visual','画面与口播')}
  <div class="slide-plan-time" data-page-time>${time('planned','计划秒数')}${time('actual','实测秒数')}</div>
</fieldset>`;

export function slidePlanForm(){
  return `<form class="order-form" id="library-plan" data-ephemeral data-reference-text-motion="off" autocomplete="off">
    <div class="project-form-fields">
      <div class="slide-plan-tools" data-plan-start>
        ${action('example','载入试排示例')}${action('open','打开逐页单')}
        <input type="file" hidden accept=".txt,text/plain" aria-label="本机逐页单">
      </div>
      <div role="alert"></div>
      ${text('version','稿名与版本')}
      <label>用途<select name="mode"><option value="live">现场讲述</option><option value="read">独立阅读</option></select></label>
      <div class="slide-plan-time" data-plan-time>${text('minutes','总时长（分）','decimal')}${time('qa','含问答（秒）')}${time('reserve','机动（秒）')}</div>
      <div data-plan-rows></div>
      <div class="slide-plan-tools">${action('add','添加一页')}</div>
      <label>逐页单<textarea name="result" rows="9" readonly></textarea></label>
    </div>
    <div class="project-form-actions"><output aria-live="polite"></output>
      <div class="button-row">${control('undo','撤销移除')}${action('download','下载逐页单')}${action('copy','复制逐页单','primary-button')}</div>
    </div>
  </form>`;
}

export function mountSlidePlan(form,copy,download){
  const field=name=>form.elements.namedItem(name);
  const rows=form.querySelector('[data-plan-rows]'),initial=form.querySelector('[data-plan-start]');
  const input=form.querySelector('input[type=file]'),feedback=form.querySelector('[role=alert]');
  const undo=form.querySelector('[data-plan=undo]'),removed=[];
  const summary=form.querySelector('output');
  const header=['version','mode','minutes','qa','reserve'];
  const parts=['title','source','visual','planned','actual'];
  const locate=(row,key)=>row.querySelector('[name='+key+']');
  function makeRow(row={}){
    const tpl=document.createElement('template');
    tpl.innerHTML=pageMarkup;
    const node=tpl.content.firstElementChild;
    for(const key of parts)locate(node,key).value=row[key]??'';
    locate(node,'kind').value=row.backup?'backup':'main';
    return node;
  }
  function read(){
    const plan=Object.fromEntries(header.map(k=>[k,field(k).value]));
    plan.pages=Array.from(rows.children,row=>{
      const item=Object.fromEntries(parts.map(k=>[k,locate(row,k).value]));
      return {...item,backup:locate(row,'kind').value==='backup'};
    });
    return plan;
  }
  function update(structure=false){
    const plan=read();
    const live=plan.mode==='live';
    if(structure){
      form.querySelector('[data-plan-time]').hidden=!live;
      undo.hidden=!removed.length;
      for(const [i,row] of Array.from(rows.children).entries()){
        const name='第 '+(i+1)+' 页';
        row.querySelector('legend').textContent=name;
        locate(row,'kind').options[0].textContent=live?'主讲':'正文';
        row.querySelector('[data-page-time]').hidden=!live||plan.pages[i].backup;
        row.querySelector('[data-plan=up]').disabled=i===0;
        row.querySelector('[data-plan=down]').disabled=!row.nextElementSibling;
        row.querySelector('[data-plan=remove]').disabled=rows.childElementCount===1;
        for(const button of row.querySelectorAll('button'))button.setAttribute('aria-label',button.textContent+name);
      }
    }
    const result=slidePlan(plan);
    field('result').value=result.text;
    if(summary.textContent!==result.status)summary.textContent=result.status;
  }
  function fill(plan){
    for(const key of header)field(key).value=plan[key]??(key==='mode'?'live':['qa','reserve'].includes(key)?'0':'');
    rows.replaceChildren(...plan.pages.map(makeRow));
    removed.length=0;
    update(true);
  }
  function started(){
    initial.hidden=true;
    feedback.textContent='';
  }
  function focusRow(node){
    locate(node,'title').focus({preventScroll:true});
    node.scrollIntoView({block:'nearest',behavior:'instant'});
  }
  fill({pages:[{}]});
  form.addEventListener('input',event=>{
    if(event.target===input||event.target.readOnly)return;
    started();
    update(event.target.tagName==='SELECT');
  });
  form.addEventListener('change',event=>{
    if(event.target.tagName==='SELECT')update(true);
  });
  input.addEventListener('change',async()=>{
    const file=input.files[0];
    input.value='';
    if(!file||initial.hidden)return;
    try{
      if(file.size>2*1024*1024)throw Error('文件过大');
      const plan=readSlidePlan(await file.text());
      if(initial.hidden||!form.isConnected)return;
      fill(plan);started();field('version').focus();
    }catch{
      feedback.textContent=file.size>2*1024*1024?'逐页单超过 2 MB':'无法读取这份逐页单';
    }
  });
  form.addEventListener('click',event=>{
    const button=event.target.closest('button[data-plan]');
    if(!button||button.disabled)return;
    const task=button.dataset.plan;
    if(task==='open'){input.click();return;}
    if(task==='copy'||task==='download'){
      update();
      if(task==='copy')void copy(button,field('result').value);
      else download(field('result').value,'text/plain;charset=utf-8','PPT 逐页单.txt',true);
      return;
    }
    started();
    if(task==='example'){fill(samplePlan());field('version').focus();return;}
    let row=button.closest('fieldset');
    if(task==='add'){
      row=makeRow();
      rows.append(row);
    }else if(task==='undo'){
      const prior=removed.pop();
      if(!prior)return;
      row=prior.row;
      rows.insertBefore(row,rows.children[prior.index]||null);
    }else if(task==='remove'&&rows.childElementCount>1){
      removed.push({row,index:Array.from(rows.children).indexOf(row)});
      row.remove();
      update(true);
      undo.focus({preventScroll:true});
      return;
    }else if(task==='up'&&row.previousElementSibling){
      row.previousElementSibling.before(row);
    }else if(task==='down'&&row.nextElementSibling){
      row.nextElementSibling.after(row);
    }else return;
    update(true);
    focusRow(row);
  });
}
