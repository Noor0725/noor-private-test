import {READ_ONLY_MAINTENANCE} from '../noor/write-policy.mjs';import {exact,identifier} from './contract.mjs';
import {openQueue} from './queue.mjs';import {submitOnce} from './submit-once.mjs';import {createHttpsTransport} from './https-transport.mjs';
export async function runQueuedReport({directory,credential,input,requestImpl,readOnly=false}){
 if(READ_ONLY_MAINTENANCE||readOnly)return {ok:false,code:'maintenance_read_only',exitCode:65,attempted:false};
 if(!exact(credential,['sourceId','sourceKey','passageToken','siteAccess'])||!identifier(credential.sourceId)||typeof credential.sourceKey!=='string'||credential.sourceKey.length<32||credential.sourceKey.length>8192)throw Error('invalid_injection');
 if(!exact(input,['action','observation','observationId'])||!['submit','retry'].includes(input.action))throw Error('invalid_input');
 const transport=createHttpsTransport({passageToken:credential.passageToken,siteAccess:credential.siteAccess,...(requestImpl?{requestImpl}:{})});
 const queue=openQueue({directory,sourceId:credential.sourceId});
 try{
  let observationId;if(input.action==='submit'){if(input.observationId!==undefined)throw Error('invalid_input');queue.allocate(input.observation);observationId=input.observation.observationId;}
  else {if(input.observation!==undefined||!identifier(input.observationId))throw Error('invalid_input');observationId=input.observationId;}
  const claim=queue.claim(observationId);
  if(claim.alreadySent)return {ok:true,code:'already_acknowledged',exitCode:0,attempted:false,...claim.receipt};
  if(claim.waiting)return {ok:false,code:claim.waiting,exitCode:75,attempted:false};
  const result=await submitOnce({sourceId:credential.sourceId,event:claim.event,key:credential.sourceKey,transport});
  queue.finish(observationId,claim.lease,result);
  return {...result,sourceId:credential.sourceId,eventId:claim.event.eventId,sequence:claim.event.sequence,attempted:true,eventRetained:!result.ok};
 }finally{queue.close();}
}
