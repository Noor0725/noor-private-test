// Existing workflow DOM is the single source of business data. One layout
// produces both the visible texture and its deformed, alpha-encoded link IDs.
const SIZE=1024;
const font='-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
const mono='"JetBrains Mono", ui-monospace, monospace';
const text=(node,selector)=>node.querySelector(selector)?.textContent.trim()||'';
function round(ctx,x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
function fit(ctx,value,x,y,width,size,weight=500){
 while(size>25){ctx.font=`${weight} ${size}px ${font}`;if(ctx.measureText(value).width<=width)break;size-=1;}
 ctx.fillText(value,x,y);
}
function blob(canvas){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(URL.createObjectURL(b)):reject(Error('Workflow texture encoding failed')),'image/png'));}
export async function workflowCardTexture(card,index,count,firstLinkId){
 const canvas=document.createElement('canvas'),pick=document.createElement('canvas');
 canvas.width=canvas.height=pick.width=pick.height=SIZE;
 const c=canvas.getContext('2d'),p=pick.getContext('2d');
 c.scale(SIZE/1000,SIZE/1000);p.scale(SIZE/1000,SIZE/1000);
 round(c,4,4,992,992,25);c.clip();
 const ground=c.createLinearGradient(0,0,1000,1000);ground.addColorStop(0,'#30241c');ground.addColorStop(.5,'#211b17');ground.addColorStop(1,'#151b1b');c.fillStyle=ground;c.fillRect(0,0,1000,1000);
 const light=c.createRadialGradient(920,-140,20,920,-140,950);light.addColorStop(0,'#ed702653');light.addColorStop(.5,'#b8522222');light.addColorStop(1,'#b8522200');c.fillStyle=light;c.fillRect(0,0,1000,1000);
 c.strokeStyle='#b8865a65';c.lineWidth=2;round(c,5,5,990,990,24);c.stroke();
 c.fillStyle='#ed793c';c.fillRect(69,4,166,4);
 let seed=491+index;for(let i=0;i<6500;i++){seed=(seed*16807)%2147483647;const x=seed%1000;seed=(seed*16807)%2147483647;const y=seed%1000;c.fillStyle=i%2?'#ffe9cf06':'#00000008';c.fillRect(x,y,1.5,1.5);}
 c.strokeStyle='#e7ceac';c.lineWidth=2.5;c.beginPath();c.moveTo(74,77);c.lineTo(115,77);c.lineTo(139,102);c.lineTo(139,159);c.lineTo(74,159);c.closePath();c.moveTo(115,77);c.lineTo(115,103);c.lineTo(139,103);c.moveTo(88,121);c.lineTo(124,121);c.moveTo(88,134);c.lineTo(124,134);c.stroke();
 c.fillStyle='#d5bba0';c.font=`30px ${mono}`;c.textAlign='right';c.fillText(`${index+1} / ${count}`,930,113);c.textAlign='left';
 const deadline=text(card,'.workflow-order-copy p');if(deadline){c.font=`26px ${mono}`;c.fillText(deadline,175,114);}
 c.fillStyle='#f5e8d5';fit(c,text(card,'.workflow-order-copy h3'),70,252,860,62,600);
 c.strokeStyle='#dec6a628';c.lineWidth=1;c.beginPath();c.moveTo(70,293);c.lineTo(930,293);c.stroke();
 c.fillStyle='#c8b6a0';fit(c,text(card,'.workflow-order-status > p'),70,359,860,39);
 c.fillStyle='#f5e8d5';fit(c,text(card,'.workflow-order-status h4'),70,426,860,53,600);
 c.fillStyle='#f4a36c';c.font=`38px ${font}`;c.fillText('查看当前节点',70,516);c.font=`38px ${mono}`;c.fillText('↗',332,516);
 const links=[];
 const hit=(link,x,y,w,h)=>{if(!link)return;const id=firstLinkId+links.length;p.fillStyle=`rgba(255,255,255,${id/255})`;p.fillRect(x,y,w,h);links.push({id,link});};
 hit(card.querySelector('.workflow-order-link'),48,172,904,119);
 hit(card.querySelector('.workflow-current-link'),48,452,452,124);
 const progress=Number(card.querySelector('.workflow-progress-track > span')?.style.getPropertyValue('--workflow-progress'))||0;
 c.fillStyle='#77614a55';round(c,70,586,860,8,4);c.fill();
 c.fillStyle='#e8793d';round(c,70,586,Math.max(0,Math.min(1,progress))*860,8,4);c.fill();
 const steps=[...card.querySelectorAll('.workflow-card-node')];
 steps.forEach((link,i)=>{
  const x=70+(i%3)*294,y=666+Math.floor(i/3)*153;
  const current=link.getAttribute('aria-current')==='step',ready=link.parentElement.classList.contains('is-ready');
  c.fillStyle=current?'#f3a568':ready?'#e4c2a0':'#a99c8d';c.font=`25px ${mono}`;c.fillText(String(i+1).padStart(2,'0'),x,y);
  c.fillStyle=current?'#fff0da':ready?'#e7d7c0':'#c1b7a9';fit(c,text(link,'strong'),x,y+58,272,38,current?600:400);
  hit(link,x-18,y-34,282,136);
 });
 const [image,pickImage]=await Promise.all([blob(canvas),blob(pick)]);
 return {image,pickImage,links,imageSize:{width:SIZE,height:SIZE}};
}
