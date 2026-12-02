import {projectRoundMarkup} from './project-round-view.js';

export function workflowRoundMarkup(data,project,options){
 return projectRoundMarkup(data,project,{...options,workflow:true});
}
