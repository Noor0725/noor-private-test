import {escapeHtml as e} from './markup.js';

const tail=['参考文献','致谢','附录'];
const examples=new Map([
  ['sop-ppt',{
    name:'阅览室座位需求 · 八分钟试排稿（模拟提案）',
    file:'reading-case-8ee4c4c7.pptx',label:'下载 PPTX 试排稿',proof:'reading-case-a06d6460',cover:'jpg',
    pages:[
      '请决定是否先补测全天需求。阅览室座位需求模拟提案，阳光落在书桌和空椅上。',
      '每周一午间清点一次。前两周各开放 100 席，后两周各开放 120 席，使用率按当次开放席数计算。',
      '使用率从 60% 升至 80%。四周依次为 60%、65%、70%、80%，空置率依次为 40%、35%、30%、20%。',
      '第四次仍有 24 个空位。开放 120 席，在用 96 席占 80%，空置 24 席占 20%。',
      '午间清点无法代表全天。早晚和周末没有记录，也无法从空位数推算排队人数。',
      '先补测还是立即调整。立即加座需搬运和添置，可能加错区域。先补测需记录工时，已有的等座问题可能延续。',
      '确定下一次复议安排。建议各区值班员连续一周早、中、晚清点，补测后首个周一先看反复满座且有人等候的区域。',
      '四次午间座位清点。模拟记录的在用数与开放数依次为 60/100、65/100、84/120、96/120。合并后为 305/440，约 69.3%。',
    ],
  }],
  ['format-simple',{
    file:'zh-styles-6b2e152e.docx',label:'下载 Word 样式稿',proof:'zh-styles-73746f98',
    pages:['摘要与关键词','三级目录','正文第 1 页，含引言和三级标题',...tail],
  }],
  ['format-bilingual',{
    file:'bilingual-styles-0c5748e8.docx',label:'下载 Word 样式稿',proof:'bilingual-styles-7d23ec2a',
    pages:['中文题名、摘要与关键词','英文题名、Abstract 与 Key Words','三级目录','正文第 1 页，含三级标题和三线表',...tail],
  }],
  ['format-charts',{
    file:'seats-1b4d6b59.pptx',label:'下载 PPTX 图表示例',proof:'seats-c993783e',
    pages:['模拟数据，四次午间座位使用率依次为 60%、65%、70%、80%，空置率为 40%、35%、30%、20%',
      '模拟数据，第 4 周午间开放 120 席，在用 96 席占 80%，空置 24 席占 20%'],
  }],
]);

export function libraryExample(id){return examples.get(id);}
export function exampleName(item){return libraryExample(item.id)?.name||item.name;}

function pageImage({proof,pages,cover},index){
  const ext=index===0&&cover?cover:'png';
  return `<img src="/assets/library/proof/${proof}-${index+1}.${ext}" alt="${e(pages[index])}" draggable="false">`;
}

export function exampleViewer(item){
  const example=libraryExample(item?.id);
  if(!example)return '';
  return `<div class="library-proof" data-layout="${example.file.endsWith('.pptx')?'slides':'paper'}" data-reference-text-motion="off">
    <div class="proof-window" tabindex="0" role="region" aria-label="样张">${pageImage(example,0)}</div>
    <div class="proof-controls">
      <button type="button" data-proof="prev" aria-label="上一页" disabled>←</button>
      <output aria-live="polite" aria-atomic="true">1 / ${example.pages.length}</output>
      <button type="button" data-proof="next" aria-label="下一页">→</button>
      <button type="button" data-proof="zoom" aria-pressed="false">放大</button>
      <a download="${e(exampleName(item))}.pdf" href="/assets/library/${example.proof}.pdf">下载 PDF</a>
    </div>
  </div>`;
}

export function mountExample(dialog,item){
  const root=dialog.querySelector('.library-proof'),example=libraryExample(item.id);
  const viewport=root.querySelector('.proof-window'),status=root.querySelector('output');
  const prev=root.querySelector('[data-proof=prev]'),next=root.querySelector('[data-proof=next]');
  const zoom=root.querySelector('[data-proof=zoom]'),last=example.pages.length-1;
  let index=0;
  function turn(to){
    if(to===index||to<0||to>last)return;
    index=to;
    viewport.innerHTML=pageImage(example,index);
    viewport.scrollTo(0,0);
    status.textContent=`${index+1} / ${last+1}`;
    const active=root.ownerDocument.activeElement;
    prev.disabled=index===0;
    next.disabled=index===last;
    if(active===prev&&prev.disabled)next.focus({preventScroll:true});
    if(active===next&&next.disabled)prev.focus({preventScroll:true});
  }
  prev.addEventListener('click',()=>turn(index-1));
  next.addEventListener('click',()=>turn(index+1));
  zoom.addEventListener('click',()=>{
    const enlarged=viewport.toggleAttribute('data-enlarged');
    zoom.textContent=enlarged?'适屏':'放大';
    zoom.setAttribute('aria-pressed',String(enlarged));
    viewport.scrollTo(0,0);
    if(enlarged)viewport.focus({preventScroll:true});
  });
  function navigate(event){
    if(!root.isConnected||event.defaultPrevented||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    if(viewport.hasAttribute('data-enlarged')&&event.target===viewport)return;
    const target={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:last}[event.key];
    if(!Number.isInteger(target))return;
    event.preventDefault();
    turn(target);
  }
  dialog.addEventListener('keydown',navigate);
  dialog.addEventListener('close',()=>dialog.removeEventListener('keydown',navigate),{once:true});
}
