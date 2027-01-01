import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import {randomUUID,createHash} from 'node:crypto';
import native from './donors/IDGAF.cjs';
export const makeParcel=(title='A synthetic method')=>{const body={title,method:'Check a local fixture before use.',check:'Compare output independently.',origin:'waseca',kind:'method',authority:'NONE',status:'OWNER_REPORTED_METHOD'};return {schema:'reclamation.travelling-fruit/v1',body,digest:'sha256:'+createHash('sha256').update(native.canonical(body)).digest('hex')}};
export function pack(parcel){if(!parcel||parcel.schema!=='reclamation.travelling-fruit/v1'||Object.keys(parcel).sort().join('|')!=='body|digest|schema')throw Error('Invalid parcel');return native.canonical(parcel.body)}
export async function boot(path='memory://'){
 const db=new PGlite(path);await db.waitReady;
 const {rows}=await db.query("select to_regclass('living_world.parcels') as present");
 if(!rows[0].present){for(const f of ['sql/fixture-auth.sql','donors/fellowSHIP/db__neon-schema.sql','donors/fellowSHIP/db__005_create_room_rpc.sql','sql/012-shared-worlds.sql']){let source=await readFile(new URL(f,import.meta.url),'utf8');if(f.endsWith('db__neon-schema.sql'))source=source.replace('as $ select auth.uid(); $;',()=>'as $$ select auth.uid(); $$;');await db.exec(source);}}
 return db
}
// Test-only adapter: trusted server sets UID on a transaction local to each request.
// Production must instead use provider verified JWT; clients never connect as owner.
export async function actor(db,uid,fn,role='authenticated'){
 if(!['authenticated','anonymous'].includes(role))throw Error('Bad role');
 return db.transaction(async tx=>{await tx.exec('set local role '+role);await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[uid||'']);return fn(tx)})
}
export async function fixtureUser(db,verified=true){const id=randomUUID();await db.query('insert into neon_auth."user" values ($1,$2,$3)',[id,id+'@example.invalid',verified]);return id;}
export async function room(db,uid,name){const cid=randomUUID();return actor(db,uid,async tx=>{await tx.query('insert into public.communities(id,name,created_by) values($1,$2,$3)',[cid,name,uid]);return (await tx.query('select public.create_fellowship_room($1,$2) as id',[cid,name])).rows[0].id})}
export const open=(db,uid,src,dst)=>actor(db,uid,async tx=>(await tx.query('select living_world.open_gate($1,$2) as id',[src,dst])).rows[0].id);
export const send=(db,uid,g,parcel,nonce=randomUUID())=>actor(db,uid,async tx=>(await tx.query('select living_world.send_fruit($1,$2,$3,$4) as id',[g,nonce,parcel.digest,pack(parcel)])).rows[0].id);
export const decide=(db,uid,p,c)=>actor(db,uid,async tx=>(await tx.query('select living_world.decide_fruit($1,$2) as result',[p,c])).rows[0].result);
export const inbox=(db,uid,room,after=0)=>actor(db,uid,async tx=>(await tx.query('select p.id,p.seq,p.digest,p.body_text,p.sent_at,g.source_room,g.destination_room,d.decision from living_world.parcels p join living_world.gates g on g.id=p.gate_id left join living_world.decisions d on d.parcel_id=p.id where (g.destination_room=$1 or g.source_room=$1) and p.seq>$2 order by p.seq limit 100',[room,after])).rows);
