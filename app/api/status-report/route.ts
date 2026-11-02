import {env} from 'cloudflare:workers';
import {handleSourceStatus} from '../../../lib/status/service.mjs';
import {runtimeFromBindings} from '../../../lib/status/runtime.mjs';
import {READ_ONLY_MAINTENANCE} from '../../../lib/noor/write-policy.mjs';
export const dynamic='force-dynamic';
const handle=(request:Request)=>handleSourceStatus(request,runtimeFromBindings(env),{readOnly:READ_ONLY_MAINTENANCE});
export const GET=handle;export const POST=handle;export const PUT=handle;export const DELETE=handle;export const PATCH=handle;export const OPTIONS=handle;
