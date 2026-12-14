const efforts = new Set(['LOW', 'MEDIUM', 'HIGH', 'XHIGH']);
const modelName = /^[a-z0-9][a-z0-9 ._+()/\-]{0,79}$/i;

export function agentSpec(value) {
 const model = typeof value?.model === 'string' ? value.model.trim() : '';
 const reasoningEffort = typeof value?.reasoningEffort === 'string' ? value.reasoningEffort.trim().toUpperCase() : '';
 return {
  ...(validModelName(model) ? {model} : {}),
  ...(efforts.has(reasoningEffort) ? {reasoningEffort} : {})
 };
}

export function validAgentSpec(value) {
 const spec = agentSpec(value);
 return value.model === spec.model && value.reasoningEffort === spec.reasoningEffort;
}

export const validModelName=value=>modelName.test(value);
