import {HOSTED_STATUS_ENABLED} from './host-policy.mjs';
import {createStatusRuntime} from './service.mjs';
import {validateRegistry} from './contract.mjs';
import {PUBLIC_WORKSPACE_OWNER} from '../noor/public-owner.mjs';
// Server-only dependency injection. Never accept registry, owner or keyRef from a request.
// Candidate route cannot enable this with an environment variable or caller-supplied flag.
export function runtimeFromBindings(env,{enabled=HOSTED_STATUS_ENABLED}={}){
 if(!enabled)return null;
 // Sites exposes the existing DB binding. Status queries touch only noor_status_* tables.
 if(!env.DB||typeof env.NOOR_STATUS_CONFIGURATION!=='string')return null;
 try{
  const registry=JSON.parse(env.NOOR_STATUS_CONFIGURATION);
  const existing=validateRegistry(registry);
  // The original secret is never rewritten. Invalid/conflicting additions cannot disable it.
  let merged=registry;
  if(typeof env.NOOR_HERMES_STATUS_CONFIGURATION==='string'&&!existing.has('hermes')){
   try{
    const addition=JSON.parse(env.NOOR_HERMES_STATUS_CONFIGURATION);
    validateRegistry([addition]);
    if(addition.sourceId==='hermes'&&addition.agent==='HERMES'&&addition.ownerId===PUBLIC_WORKSPACE_OWNER&&addition.keyRef==='NOOR_STATUS_KEY_HERMES'&&registry.length<32)merged=[...registry,addition];
   }catch{/* Retain every original source; Hermes remains unavailable. */}
  }
  return createStatusRuntime({db:env.DB,registry:merged,keyForSource:g=>env[g.keyRef]});
 }catch{return null;}
}
