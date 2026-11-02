// Current presentation roles are separate from immutable reporting identities.
// GENSPARK is a discussion/review role, not a new connected status source.
export const CURRENT_AGENT_ROLES=Object.freeze([
 {id:'HERMES',name:'HERMES',role:'任务与交接',scene:'overview-source-hq-20261028'},
 {id:'CODEX',name:'CODEX',role:'制作与交付',scene:'agent-codex-source-hq-20261028'},
 {id:'GENSPARK',name:'GENSPARK',role:'多模型讨论与审查',scene:'agent-grok-source-hq-20261028',roleOnly:true}
]);
export const roleOnlySummary=()=>'<span class="agent-entry-status">讨论与审查角色</span><span class="agent-entry-task">由 HERMES / CODEX 监督</span><span class="agent-entry-provenance">不提供连接或自动调度</span>';
