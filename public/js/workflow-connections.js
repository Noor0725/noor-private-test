export function drawWorkflowConnections(track){
 if(track.closest('[data-workflow-layout="projects"]'))return;
 let svg=track.querySelector(':scope > .workflow-connections');
 if(!svg){svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('workflow-connections');svg.setAttribute('aria-hidden','true');track.prepend(svg);}
 const groups=new Map();
 for(const node of track.querySelectorAll('[data-workflow-step]')){if(node.dataset.workflowReadingHidden==='true'||!node.offsetHeight)continue;const key=node.dataset.workflowProjectId;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(node);}
 const relative=node=>{let x=0,y=0;for(let parent=node;parent&&parent!==track;parent=parent.offsetParent){x+=parent.offsetLeft;y+=parent.offsetTop;}return{x,y:y+node.offsetHeight/2,w:node.offsetWidth};};
 const lines=[];
 for(const nodes of groups.values())for(let i=1;i<nodes.length;i++){
  const a=relative(nodes[i-1]),b=relative(nodes[i]),x=a.x+a.w,mid=(x+b.x)/2;
  lines.push(`<path class="${nodes[i].dataset.workflowSelected==='true'?'is-selected':''}" d="M ${x} ${a.y} C ${mid} ${a.y}, ${mid} ${b.y}, ${b.x} ${b.y}"/>`);
 }
 svg.innerHTML=lines.join('');svg.setAttribute('width',track.scrollWidth);svg.setAttribute('height',track.offsetHeight);
}
