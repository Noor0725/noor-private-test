// Current presentation roles are separate from immutable reporting identities.
// GENSPARK is a discussion/review role, not a new connected status source.
export const UPLOAD_AGENT_ROLES=Object.freeze([
 {id:'CODEX',identity:'CODEX',name:'Codex',role:'制作与交付',scene:'agent-codex-source-hq-20261028'},
 {id:'ANTIGRAVITY',identity:'ANTIGRAVITY',name:'Antigravity',role:'开发与交付',scene:'agent-grok-source-hq-20261028'},
 {id:'GROK',identity:'GROK BOT',name:'Grok Bot',role:'研究与对话',scene:'agents-source-hq-20261028'}
]);
export function uploadAgentRole(value){
 const key=String(value||'').toUpperCase().replaceAll('-',' ');
 return UPLOAD_AGENT_ROLES.find(role=>role.id===key||role.identity===key);
}
export const CURRENT_AGENT_ROLES=Object.freeze([
 {id:'HERMES',name:'Hermes',role:'任务与交接',scene:'overview-source-hq-20261028'},
 UPLOAD_AGENT_ROLES[0],
 {id:'GENSPARK',name:'GENSPARK',role:'多模型讨论与审查',scene:'agent-grok-source-hq-20261028',roleOnly:true}
]);
export const roleOnlySummary=()=>'<span class="agent-entry-status">讨论与审查角色</span><span class="agent-entry-task">由 HERMES / CODEX 监督</span><span class="agent-entry-provenance">不提供连接或自动调度</span>';

// Reserved presentation seats never become reporting identities or connections.
export const RESERVED_AGENT_ROLES=Object.freeze([
 {id:'CLAUDE-CODE',name:'Claude Code',role:'软件开发',image:'assets/night-sketches/door.jpeg',roleOnly:true,side:'left'},
 {id:'GEMINI',name:'Gemini',role:'协作',image:'assets/night-sketches/butterfly.jpeg',roleOnly:true,reserved:true},
 {id:'KIMI',name:'Kimi',role:'阅读与写作 · 预留',image:'assets/night-sketches/door.jpeg',roleOnly:true,reserved:true,side:'left'},
 {id:'DEEPSEEK',name:'DeepSeek',role:'推理与分析',image:'assets/night-sketches/vortex.jpeg',roleOnly:true,reserved:true,side:'right'},
 {id:'LOVABLE',name:'Lovable',role:'应用原型',scene:'portal',roleOnly:true,reserved:true,externalUrl:'https://lovable.dev/'}
]);
export const AGENT_DIRECTORY_ROLES=Object.freeze([...CURRENT_AGENT_ROLES,...UPLOAD_AGENT_ROLES.slice(1),...RESERVED_AGENT_ROLES]);
export const reservedAgentSummary=()=>'<span class="agent-entry-status">预留席位</span><span class="agent-entry-task">尚未接入</span><span class="agent-entry-provenance">不提供实时状态与自动执行</span>';
