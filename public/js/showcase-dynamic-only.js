// This list names modules and styles exclusive to the retired static UI.
const STATIC_CLIENT_FILES = new Set([
 'js/boot-static.js','js/boot-legacy.js','js/static-business.js',
 'js/static-agent-entry.js','js/static-workspace-views.js',
 'css/style-variants.css','css/page-themes.css'
]);
export const retiredStaticEntry=path=>/^\/static(?:\.html)?\/?$/i.test(path);
export const retiredStaticClient=path=>STATIC_CLIENT_FILES.has(path.replace(/^\/?(?:noor-visual\/[a-f0-9]{24}\/)?/i,''));
