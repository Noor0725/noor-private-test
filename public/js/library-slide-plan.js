const clean=value=>String(value??'').trim().replace(/\r\n?/g,'\n');
const numeric=value=>clean(value).normalize('NFKC');
const seconds=value=>/^\d{1,7}$/.test(numeric(value))?Number(numeric(value)):null;
function duration(value){
  const minutes=numeric(value);
  if(!/^\d{1,5}(?:\.\d{1,2})?$/.test(minutes))return null;
  const hundredths=Math.round(Number(minutes)*100);
  return hundredths%5===0?hundredths*3/5:null;
}
const balance=(used,budget)=>used===budget?'正好用完':used>budget?'超时 '+(used-budget)+' 秒':'余 '+(budget-used)+' 秒';
const fields=['title','source','visual'];
const labels=['标题或任务','依据或出处','画面与口播'];
const timeFields=['planned','actual'];
const timeLabels=['计划秒数','实测秒数'];
const line=(title,value)=>title+'　'+clean(value).replace(/\n/g,'\n　　');

// The same text is the prompt input, local file and reopenable draft. Summary
// lines are computed, never taken as evidence on import.
export function slidePlan(plan={}){
  const live=plan.mode!=='read';
  const pages=plan.pages?.length?plan.pages:[{}];
  const main=pages.filter(row=>!row.backup);
  const allocated=duration(plan.minutes),qa=seconds(plan.qa||'0'),reserve=seconds(plan.reserve||'0');
  const available=live&&allocated!=null&&qa!=null&&reserve!=null?allocated-qa-reserve:null;
  const budget=available>0?available:null;
  const invalid=live&&(allocated===null||qa===null||reserve===null);
  const overview=[main.length+(live?' 页主讲':' 页正文'),pages.length-main.length+' 页备查'];
  const problems=[];
  if(!clean(plan.version))problems.push('待填版本');
  if(!main.length)problems.push(live?'缺主讲页':'缺正文页');
  const missing=pages.filter(page=>fields.some(k=>!clean(page[k]))).length;
  if(missing)problems.push(missing+' 页待补内容');
  const totals={};
  if(live){
    if(invalid)problems.push(clean(plan.minutes)?'请核时长':'待填总时长');
    else if(budget===null)problems.push('净讲时间不足');
    else overview.push('净讲 '+budget+' 秒');
    for(const [i,k] of timeFields.entries()){
      const label=i?'实测':'计划';
      const timed=main.map(page=>seconds(page[k])).filter(n=>n>0);
      const sum=timed.reduce((a,b)=>a+b,0);
      totals[k]=timed.length===main.length&&main.length?sum:null;
      if(!timed.length&&i&&!main.some(page=>clean(page[k])))continue;
      if(timed.length<main.length){
        problems.push(label+'待补 '+(main.length-timed.length)+' 页');
        if(timed.length)overview.push(label+'已填 '+sum+' 秒'+(budget&&sum>budget?'，至少超时 '+(sum-budget)+' 秒':''));
      }else if(timed.length)overview.push(label+' '+sum+' 秒'+(budget?'，'+balance(sum,budget):''));
    }
  }
  const status=[...overview,...problems].join(' · ');
  const lines=['PPT 逐页单',line('稿名与版本',plan.version),line('用途',live?'现场讲述':'独立阅读')];
  if(live)lines.push(line('总时长（分）',plan.minutes),line('含问答（秒）',plan.qa||'0'),line('机动（秒）',plan.reserve||'0'));
  lines.push(line('汇总',status));
  for(const [i,page] of pages.entries()){
    lines.push('',line('第 '+(i+1)+' 页',page.backup?'备查':live?'主讲':'正文'));
    fields.forEach((k,j)=>lines.push(line(labels[j],page[k])));
    if(live&&!page.backup)timeFields.forEach((k,j)=>lines.push(line(timeLabels[j],page[k])));
  }
  return {budget,planned:totals.planned??null,actual:totals.actual??null,status,text:lines.join('\n')};
}

export function readSlidePlan(text){
  const lines=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n');
  let next=0;
  const take=key=>{
    const s=lines[next++];
    if(!s?.startsWith(key+'　'))throw Error('无法识别逐页单');
    let value=s.slice(key.length+1);
    if(labels.includes(key))while(lines[next]?.startsWith('　　'))value+='\n'+lines[next++].slice(2);
    return clean(value);
  };
  if(lines[next++]!=='PPT 逐页单')throw Error('无法识别逐页单');
  const version=take('稿名与版本'),modeName=take('用途');
  if(!['现场讲述','独立阅读'].includes(modeName))throw Error('无法识别用途');
  const live=modeName==='现场讲述';
  const plan={version,mode:live?'live':'read',pages:[]};
  if(live){
    plan.minutes=take('总时长（分）');
    plan.qa=take('含问答（秒）');
    plan.reserve=take('机动（秒）');
  }
  take('汇总');
  while(next<lines.length){
    if(lines[next]===''){next++;continue;}
    const kind=take('第 '+(plan.pages.length+1)+' 页');
    if(!['备查',live?'主讲':'正文'].includes(kind))throw Error('请核对页序');
    const row={backup:kind==='备查'};
    fields.forEach((k,i)=>{row[k]=take(labels[i]);});
    if(live&&!row.backup)timeFields.forEach((k,i)=>{row[k]=take(timeLabels[i]);});
    plan.pages.push(row);
  }
  if(!plan.pages.length)throw Error('缺少页面');
  return plan;
}

export function samplePlan(){
  const rows=[
    ['请决定是否先补测全天需求','本次试点议题','开场提出请求',25],
    ['每周一午间清点一次','四次清点原表','交代时点、开放范围与口径',40],
    ['使用率从 60% 升至 80%','四周使用及开放数','同尺度柱图，第三周起开放数增加',70],
    ['第四次仍有 24 个空位','第四周开放 120 席、使用 96 席','展示当次构成，解释 20% 空置',45],
    ['午间清点无法代表全天','原表仅记录周一中午','标出缺失的时段与等候记录',60],
    ['先补测还是立即调整','候选方案，工时和成本待核','对照人手、成本和误判风险',75],
    ['确定下一次复议安排','需现场确认的事项','确认补测时段、负责人及复议时间',45],
    ['四次午间座位清点','模拟原表','使用 / 开放依次为 60/100、65/100、84/120、96/120'],
  ];
  return {version:'座位需求试点 · 模拟例 v1',mode:'live',minutes:'8',qa:'90',reserve:'30',
    pages:rows.map(([title,source,visual,planned])=>({title,source,visual,planned,backup:!planned}))};
}
