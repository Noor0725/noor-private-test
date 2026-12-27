import {sha256Hex} from './bytes.mjs';
import {orderTemplate} from '../../public/js/order-templates.js';
import {indexTerms} from '../../public/js/library-terms.js';

const key = /^[a-z0-9][a-z0-9._-]{0,79}$/;
const hex = /^[0-9a-f]{64}$/;
const image = ['image/png','image/jpeg','image/webp'];
export const slidesMime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const types = {body:image,cover:image,design:['text/markdown'],deck:[slidesMime]};
const fields=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(' ')===keys;
const token=(v,re=key)=>typeof v==='string'&&re.test(v);
const copy=(v,n)=>typeof v==='string'&&v.trim()&&v.length<=n&&!/[\u0000-\u001f\\]|\/Users\/|\/home\/|file:\/|https?:\/\/|@/iu.test(v);

export class PptLibraryError extends Error {
  constructor(status,message){super(message);this.status=status;}
}
export function requirePpt(ok,status,message){
  if(!ok)throw new PptLibraryError(status,message);
}

export function assetKey(m,f){
  // Neither a caller-supplied path nor a project filename can address R2.
  return ['v1',m.id,m.version,f.slot,f.sha256].join('/');
}

export function validatePicks(picks){
  requirePpt(Array.isArray(picks)&&picks.length>0&&picks.length<=12,400,'请核对所选素材');
  const seen=new Set();
  for(const p of picks){
    requirePpt(fields(p,'id sha256 version')&&token(p.id)&&token(p.version)&&token(p.sha256,hex)&&
      !seen.has(p.id),400,'同一素材限选一个明确版本');
    seen.add(p.id);
  }
}

// A local reference, a third-party URL and a client attachment are never importable.
// licenceRef is an internal clearance record number. The evidence stays off the public site.
export const isPptStandard=t=>t?.category==='slides'||t?.category==='course'||t?.id==='standard-speech';

export async function catalogRecord(m){
  requirePpt(fields(m,'files id label licenceRef rights tags topic until usage version')&&
    token(m.id)&&token(m.version)&&isPptStandard(orderTemplate(m.topic))&&
    copy(m.label,100)&&copy(m.usage,350)&&Array.isArray(m.tags)&&m.tags.length<=48&&m.tags.every(t=>copy(t,48)),
    400,'素材索引字段无效');
  requirePpt(['original','team-license'].includes(m.rights)&&token(m.licenceRef)&&
    (m.until===null||Number.isSafeInteger(m.until)&&m.until>0),403,'仅限本机或授权范围未核实');
  requirePpt(Array.isArray(m.files)&&m.files.length>=2&&m.files.length<=24,400,'请提供正文预览和风格卡');
  const slots=new Set(), count=k=>m.files.filter(f=>f.kind===k).length;
  for(const f of m.files){
    requirePpt(fields(f,'kind mime sha256 size slot')&&token(f.slot)&&!slots.has(f.slot)&&
      Object.hasOwn(types,f.kind)&&types[f.kind].includes(f.mime)&&token(f.sha256,hex)&&
      Number.isSafeInteger(f.size)&&f.size>0,400,'素材对象无效');
    slots.add(f.slot);
  }
  requirePpt(count('body')>=1&&count('design')===1&&count('deck')<=1,400,'缺正文预览、风格卡或存在重复母版');
  const manifest=JSON.stringify(m);
  return {
    asset_id:m.id,version_id:m.version,digest:await sha256Hex(manifest),topic:m.topic,
    label:m.label,usage_note:m.usage,terms:indexTerms(m.topic,m.label,m.tags),
    manifest,rights:m.rights,valid_until:m.until,
  };
}

export async function checkedManifest(row){
  const m=JSON.parse(row.manifest);
  const canonical=await catalogRecord(m);
  // A vocabulary reindex must not invalidate a previously selected file.
  requirePpt(Object.entries(canonical).every(([k,v])=>k==='terms'||row[k]===v),409,'素材版本与清单不一致');
  return m;
}

export function privateAssets(env){
  const b=env.NOOR_PPT_ASSETS;
  return !!b&&typeof b.get==='function'&&typeof b.head==='function'&&b!==env.BUCKET&&b!==env.NOOR_UPLOADS;
}
