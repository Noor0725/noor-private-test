const efforts = new Set(['LOW', 'MEDIUM', 'HIGH', 'XHIGH']);
const modelName = /^[a-z0-9][a-z0-9 ._+()/\-]{0,79}$/i;

export function agentSpec(value) {
 const model = typeof value?.model === 'string' ? value.model.trim() : '';
 const reasoningEffort = typeof value?.reasoningEffort === 'string' ? value.reasoningEffort.trim().toUpperCase() : '';
 return {
  ...(modelName.test(model) ? {model} : {}),
  ...(efforts.has(reasoningEffort) ? {reasoningEffort} : {})
 };
}

export function validAgentSpec(value) {
 const spec = agentSpec(value);
 return value.model === spec.model && value.reasoningEffort === spec.reasoningEffort;
}

export function agentSpecMarkup(value, prefix = '') {
 const {model, reasoningEffort} = agentSpec(value);
 if (!model && !reasoningEffort) return '';
 const agent = modelName.test(prefix) ? prefix : '';
 const name = [agent, model].filter(Boolean).join(' · ');
 const effort = reasoningEffort ? (name ? ' · ' : '') + '<b>' + reasoningEffort + '</b>' : '';
 return '<span class="agent-spec">' + name + effort + '</span>';
}
