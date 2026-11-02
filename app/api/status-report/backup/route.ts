import {env} from 'cloudflare:workers';import {getChatGPTUser} from '../../../chatgpt-auth';
import {runtimeFromBindings} from '../../../../lib/status/runtime.mjs';import {handleStatusBackup} from '../../../../lib/status/backup.mjs';
export const dynamic='force-dynamic';
export async function GET(request:Request){const user=await getChatGPTUser();return handleStatusBackup(request,runtimeFromBindings(env),user?.userId??null);}
