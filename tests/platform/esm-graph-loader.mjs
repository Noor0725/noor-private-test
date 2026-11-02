import fs from 'node:fs';
export async function resolve(specifier,context,nextResolve){
 const result=await nextResolve(specifier,context);
 if(result.url.startsWith('file:') && process.env.NOOR_TEST_MODULE_GRAPH)fs.appendFileSync(process.env.NOOR_TEST_MODULE_GRAPH,new URL(result.url).pathname+'\n');
 return result;
}
