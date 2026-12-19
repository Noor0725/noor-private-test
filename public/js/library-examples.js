import {escapeHtml as e} from './markup.js';

const tail=['参考文献','致谢','附录'];
const examples=new Map([
  ['format-simple',{
    file:'zh-styles-ba2dc7d8.docx',label:'下载 Word 样式稿',proof:'zh-styles-73746f98',
    pages:['摘要与关键词','三级目录','正文第 1 页，含引言和三级标题',...tail],
  }],
  ['format-bilingual',{
    file:'bilingual-styles-eb8dffa8.docx',label:'下载 Word 样式稿',proof:'bilingual-styles-7d23ec2a',
    pages:['中文题名、摘要与关键词','英文题名、Abstract 与 Key Words','三级目录','正文第 1 页，含三级标题和三线表',...tail],
  }],
  ['format-charts',{
    file:'seats-49e85680.pptx',label:'下载 PPTX 图表示例',proof:'seats-c993783e',
    pages:['模拟数据，四次午间座位使用率依次为 60%、65%、70%、80%，空置率为 40%、35%、30%、20%',
      '模拟数据，第 4 周午间开放 120 席，在用 96 席占 80%，空置 24 席占 20%'],
  }],
]);

export function libraryExample(id){return examples.get(id);}

function pageImage({proof,pages},index){
  return `<img src="/assets/library/proof/${proof}-${index+1}.png" alt="${e(pages[index])}" draggable="false">`;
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
      <a download="${e(item.name)}.pdf" href="/assets/library/${example.proof}.pdf">下载 PDF</a>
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
