import {editorialHeading} from './study-layout.js';
import {gsap} from './vendor/gsap-3.12.5/index.js';
export const demoTicker=gsap.ticker;
const copy={
 projects:[['PROJECTS'],'项目','PROJECTS FOR A BIGGER TOMORROW','从故事到世界，<br>在这里发生。'],
 approvals:[['YOUR','DECISION'],'待我审批','HUMAN IN THE LOOP','核对版本，再审批。看清材料，留下你的决定。'],
 artifacts:[['THE','COLLECTION'],'项目产物','THE COLLECTION','所有的过程，都将汇聚成可被保存的成果。'],
 workflows:[['STEP BY STEP'],'工作流','STEP BY STEP','从想法，到被看见的每一步，都有清晰的路径。'],
 library:[['SOURCE BOOK'],'资料库','SOURCE BOOK','灵感、素材与文档，在这里沉淀，也在这里启发新的创作。'],
 agents:[['WORKING','TOGETHER'],'智能体','WORKING TOGETHER','三种智能，一同创造更远的可能。'],
 activity:[['WORK','IN TIME'],'活动记录','AUDIT TRAIL','每一次推进，都让想法更接近完成。'],
 settings:[['MAKE','IT YOURS'],'设置','PREFERENCES','此刻，调整属于你的节奏。下一次，继续出发。']
};
export function demoHeading(id,index){
 const content=copy[id];return content?editorialHeading(id,index,content):'';
}
// Chapter titles share the narrative clock. Films stay in normal document flow;
// the retained GSAP ticker also serves deliberate navigation/click animations.
export function mountDemoMotion(){return ()=>{};}
