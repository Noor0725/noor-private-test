// Wire identifiers, persisted names and display labels are different keys.
// Permission to upload is granted separately by the Worker.
export const UPLOAD_ROOT='/api/noor/agent-upload/v1';
export const ACTIVITY_PATH=UPLOAD_ROOT+'/activity';
export const UPLOAD_IDENTITIES=Object.freeze({
 antigravity:Object.freeze({id:'ANTIGRAVITY',identity:'ANTIGRAVITY',name:'Antigravity'}),
 codex:Object.freeze({id:'CODEX',identity:'CODEX',name:'Codex'}),
 'grok-bot':Object.freeze({id:'GROK',identity:'GROK BOT',name:'Grok Bot'})
});
export function agentName(value) {
 const slug=value?.toLowerCase().replace(' ','-');
 const agent=slug==='grok'?'grok-bot':slug;
 return UPLOAD_IDENTITIES[agent]?.name || value;
}

export const UPLOAD_TARGETS=Object.freeze({handoff:'文字交接',artifact:'项目产物',library:'资料库'});
export const TARGETS=Object.freeze(Object.keys(UPLOAD_TARGETS));
export const FAILURE_CODES=Object.freeze([
 'upload_failed','task_failed','source_unavailable','validation_failed','transfer_failed'
]);
export const isFailureReport=row=>row.outcome==='error' && FAILURE_CODES.includes(row.detail);

const eventUuid='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const eventIdPattern=new RegExp('^(?:(?:act_|saved_upl_)'+eventUuid+'|act_status_[a-f0-9]{64})$');
export const isAgentEventId=id=>typeof id==='string' && eventIdPattern.test(id);
