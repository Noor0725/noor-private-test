// Only test mode maps the fixed HTTPS adapter to this fixed loopback harness.
import {request} from 'node:http';import {KEYS} from '../status/fixtures.mjs';
export const PASSAGE='SYNTHETIC_ONLY_CLOSURE_PASSAGE_NOT_REAL';
export function validateSyntheticInjection(c){if(!c||!Object.hasOwn(KEYS,c.sourceId)||c.sourceKey!==KEYS[c.sourceId]||c.passageToken!==PASSAGE)throw Error('synthetic_values_required');}
export function syntheticRequestImpl(options,callback){
 if(options.hostname!=='noor-preview-20261024.gritty-isle-2141.chatgpt.site'||options.path!=='/api/status-report'||options.headers['OAI-Sites-Authorization']!=='Bearer '+PASSAGE)throw Error('invalid_synthetic_wire');
 return request({hostname:'127.0.0.1',port:4195,path:'/api/status-report',method:'POST',headers:options.headers},callback);
}
