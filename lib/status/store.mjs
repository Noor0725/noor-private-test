import {StatusError,MAX_OWNER_EVENTS} from './contract.mjs';
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
export function statusStore(db){
 return {
  event:(grant,eventId)=>q(db,'SELECT * FROM noor_status_events WHERE owner_id=? AND source_id=? AND event_id=?',grant.ownerId,grant.sourceId,eventId).first(),
  sequence:(grant,event)=>q(db,'SELECT * FROM noor_status_events WHERE owner_id=? AND source_id=? AND task_id=? AND sequence=?',grant.ownerId,grant.sourceId,event.taskId,event.sequence).first(),
  async commit(grant,event,hash,receivedAt){
   const scope=[grant.ownerId,grant.sourceId];
   const insert=q(db,`INSERT INTO noor_status_events(owner_id,source_id,event_id,task_id,body_hash,sequence,observed_at,received_at,status,evidence_code,disposition)
    SELECT ?,?,?,?,?,?,?,?,?,?, CASE WHEN EXISTS(SELECT 1 FROM noor_status_heads WHERE owner_id=? AND source_id=? AND task_id=? AND (sequence>=? OR observed_at>?)) THEN 'ignored_older' ELSE 'accepted' END
    WHERE (SELECT COUNT(*) FROM noor_status_events WHERE owner_id=? AND source_id=?) < ? AND (SELECT COUNT(*) FROM noor_status_events WHERE owner_id=?) < ?`,
    ...scope,event.eventId,event.taskId,hash,event.sequence,event.observedAt,receivedAt,event.status,event.evidenceCode,...scope,event.taskId,event.sequence,event.observedAt,...scope,grant.maxEvents,grant.ownerId,MAX_OWNER_EVENTS);
   const update=q(db,`INSERT INTO noor_status_heads(owner_id,source_id,task_id,event_id,sequence,observed_at,received_at,status,evidence_code)
    SELECT owner_id,source_id,task_id,event_id,sequence,observed_at,received_at,status,evidence_code FROM noor_status_events
    WHERE owner_id=? AND source_id=? AND event_id=? AND body_hash=? AND disposition='accepted'
    ON CONFLICT(owner_id,source_id,task_id) DO UPDATE SET event_id=excluded.event_id,sequence=excluded.sequence,observed_at=excluded.observed_at,received_at=excluded.received_at,status=excluded.status,evidence_code=excluded.evidence_code
    WHERE excluded.sequence>noor_status_heads.sequence AND excluded.observed_at>=noor_status_heads.observed_at`,...scope,event.eventId,hash);
   const result=await db.batch([insert,update]);
   if(!result[0].meta.changes)throw new StatusError(429,'source_capacity_reached');
   return this.event(grant,event.eventId);
  },
  async heads(owner){return (await q(db,'SELECT source_id,task_id,event_id,sequence,observed_at,received_at,status,evidence_code FROM noor_status_heads WHERE owner_id=? ORDER BY source_id,task_id LIMIT 3200',owner).all()).results;},
  async snapshot(owner){
   const rows=await db.batch([q(db,'SELECT * FROM noor_status_events WHERE owner_id=? ORDER BY source_id,task_id,sequence LIMIT ?',owner,MAX_OWNER_EVENTS+1),q(db,'SELECT * FROM noor_status_heads WHERE owner_id=? ORDER BY source_id,task_id LIMIT 3201',owner)]);
   return {events:rows[0].results,heads:rows[1].results};
  }
 };
}
