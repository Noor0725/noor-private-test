import {env} from 'cloudflare:workers';
import {PUBLIC_WORKSPACE_OWNER,publicReadRequest} from '../../../../lib/noor/public-access.mjs';
import {handleStatusView} from '../../../../lib/status/service.mjs';
import {runtimeFromBindings} from '../../../../lib/status/runtime.mjs';
import {READ_ONLY_MAINTENANCE} from '../../../../lib/noor/write-policy.mjs';
export const dynamic='force-dynamic';
export async function GET(request:Request){if(!publicReadRequest(request))return Response.json({error:'invalid_query'},{status:400});return handleStatusView(request,runtimeFromBindings(env),PUBLIC_WORKSPACE_OWNER,{readOnly:READ_ONLY_MAINTENANCE});}
