import {gsap} from './vendor/gsap-3.12.5/index.js';
import {ScrollTrigger} from './vendor/gsap-3.12.5/ScrollTrigger.js';
import {mountWorkflowGallery} from './workflow-gallery-motion.js';
gsap.registerPlugin(ScrollTrigger);
// This optional gallery owns its own ScrollTriggers and cleanup.
export function mountDemoMotion(root,clock){
 return mountWorkflowGallery(root,clock,{gsap,ScrollTrigger});
}
