import handler from 'vinext/server/fetch-handler';
import {handleNoor} from '../lib/noor/service.mjs';
import {privateFetch} from './private-policy.mjs';
const frameworkWorker = {fetch(request:Request,env:Cloudflare.Env,ctx:ExecutionContext){return privateFetch(request,env,ctx,{appFetch:(r:Request,e:Cloudflare.Env,c:ExecutionContext)=>handler.fetch(r,e,c),handleNoor});}};
export default frameworkWorker;
