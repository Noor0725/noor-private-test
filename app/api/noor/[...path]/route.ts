import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../../chatgpt-auth';
import {handlePublicNoor} from '../../../../lib/noor/public-access.mjs';
import {handleMachineV1} from '../../../../lib/noor/machine-v1.mjs';
export const dynamic='force-dynamic';
async function handle(request:Request){if(new URL(request.url).pathname.startsWith('/api/noor/agent/v1/'))return handleMachineV1(request,env);const user=await getChatGPTUser();return handlePublicNoor(request,env,user?.userId??null);}
export const GET=handle;export const POST=handle;export const HEAD=handle;
