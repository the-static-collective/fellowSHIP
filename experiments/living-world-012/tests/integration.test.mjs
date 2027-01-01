import {test} from 'node:test';import assert from 'node:assert/strict';import {randomUUID,createHash} from 'node:crypto';import {mkdtemp,rm,readFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {actor,boot,fixtureUser,room,open,send,decide,inbox,makeParcel,pack} from '../db.mjs';import {serve} from '../server.mjs';import native from '../donors/IDGAF.cjs';
const q=(tx,sql,args=[])=>tx.query(sql,args);
test('exact native fellowship RLS, route lifecycle, API and hostile controls',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'lw012-'));let db=await boot(dir);let a=await fixtureUser(db),b=await fixtureUser(db),c=await fixtureUser(db),d=await fixtureUser(db,false);
 let ra=await room(db,a,'A room'),rb=await room(db,b,'B room'),rc=await room(db,c,'C room'),rd=await room(db,d,'D room');
 await actor(db,a,tx=>q(tx,'insert into public.tasks(room_id,title,created_by) values($1,$2,$3)',[ra,'PRIVATE fixture task',a]));
 assert.equal((await actor(db,b,tx=>q(tx,'select * from public.tasks where room_id=$1',[ra]))).rows.length,0);
 assert.equal((await actor(db,a,tx=>q(tx,'select * from public.tasks where room_id=$1',[ra]))).rows.length,1);
 await assert.rejects(()=>open(db,a,ra,rb));await assert.rejects(()=>open(db,d,ra,rd));await assert.rejects(()=>open(db,b,rb,rb));
 let g=await open(db,b,ra,rb);assert.equal(await open(db,b,ra,rb),g);
 await assert.rejects(()=>send(db,c,g,makeParcel()));await assert.rejects(()=>send(db,b,g,makeParcel()));
 await assert.rejects(()=>actor(db,a,tx=>q(tx,'insert into living_world.gates(source_room,destination_room,opened_by) values($1,$2,$3)',[ra,rc,a])));
 await assert.rejects(()=>actor(db,'',tx=>q(tx,'select * from living_world.parcels'), 'anonymous'));
 let parcel=makeParcel(),nonce=randomUUID(),p=await send(db,a,g,parcel,nonce);assert.equal(await send(db,a,g,parcel,nonce),p);assert.equal(await send(db,a,g,parcel),p);
 await assert.rejects(()=>send(db,a,g,makeParcel('Different'),nonce));
 await assert.rejects(()=>send(db,a,g,{...parcel,body:{...parcel.body,method:'changed'}}));
 const malicious={...parcel.body,authority:'ADMIN'};await assert.rejects(()=>send(db,a,g,{...parcel,body:malicious,digest:'sha256:'+createHash('sha256').update(native.canonical(malicious)).digest('hex')}));
 assert.equal((await inbox(db,c,rb)).length,0);assert.equal((await inbox(db,b,rb)).length,1);assert.equal((await inbox(db,a,ra)).length,1);assert.equal((await inbox(db,b,rb))[0].decision,null);
 await assert.rejects(()=>decide(db,a,p,'KEPT'));await assert.rejects(()=>decide(db,c,p,'KEPT'));assert.equal(await decide(db,b,p,'KEPT'),'KEPT');assert.equal(await decide(db,b,p,'KEPT'),'KEPT');await assert.rejects(()=>decide(db,b,p,'DECLINED'));
 assert.deepEqual(JSON.parse((await inbox(db,b,rb))[0].body_text),parcel.body);
 await assert.rejects(()=>actor(db,b,tx=>q(tx,"update living_world.decisions set decision='DECLINED' where parcel_id=$1",[p])));
 let p2=await send(db,a,g,makeParcel('Second method'));await actor(db,b,tx=>q(tx,'select living_world.revoke_gate($1)',[g]));await assert.rejects(()=>send(db,a,g,makeParcel('Third method')));await assert.rejects(()=>decide(db,b,p2,'KEPT'));assert.equal(await decide(db,b,p2,'DECLINED'),'DECLINED');
 assert.equal((await inbox(db,b,rb,1)).length,1);
 const s=await serve(db,[a,b,c]);const req=async(i,path,data)=>{let r=await fetch(s.url+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+s.tokens[i],'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});return [r.status,await r.json()]};try{
  assert.equal((await fetch(s.url+'/rooms')).status,401);assert.equal((await req(2,'/inbox?room='+rb))[1].length,0);assert.equal((await req(1,'/inbox?room='+rb))[1].length,2);
  const [st,newGate]=await req(1,'/gate',{source:ra,destination:rb,actor:a});assert.equal(st,200);
  let data={gate:newGate.id,parcel:makeParcel('HTTP specimen'),nonce:randomUUID()};let calls=await Promise.all(Array.from({length:20},()=>req(0,'/send',data)));assert.equal(new Set(calls.map(x=>x[1].id)).size,1);assert.ok(calls.every(x=>x[0]===200));let p3=calls[0][1].id;assert.equal((await req(0,'/decide',{parcel:p3,choice:'KEPT'}))[0],400);assert.equal((await req(1,'/decide',{parcel:p3,choice:'KEPT'}))[0],200);
  assert.equal((await req(2,'/tasks?room='+ra))[1].length,0);
  const got=(await req(1,'/inbox?room='+rb))[1].find(x=>x.id===p3);assert.equal(got.digest,data.parcel.digest);
 }finally{await s.close()}
 await db.close();db=await boot(dir);assert.equal((await inbox(db,b,rb)).length,3);assert.equal((await inbox(db,c,rb)).length,0);await db.close();await rm(dir,{recursive:true,force:true});
});
test('64 independent communities, 128 authenticated identities, 128 HTTP requests',async()=>{
 const db=await boot(),users=[],rooms=[];const start=performance.now();
 for(let i=0;i<128;i++)users.push(await fixtureUser(db));
 for(let i=0;i<64;i++)rooms.push(await room(db,users[i],'Fixture world '+i));
 for(let i=0;i<64;i++)await actor(db,users[i],tx=>q(tx,'insert into public.room_members(room_id,user_id,role) values($1,$2,$3)',[rooms[i],users[i+64],'viewer'])); // consent is fixture-only, native grants exercised
 const g=await open(db,users[1],rooms[0],rooms[1]);await send(db,users[0],g,makeParcel());
 const s=await serve(db,users);const t=performance.now();try{
 const all=await Promise.all(users.map((u,i)=>fetch(s.url+'/inbox?room='+rooms[1],{headers:{Authorization:'Bearer '+s.tokens[i]}}).then(r=>r.json())));
 assert.equal(all.filter(x=>x.length===1).length,4);assert.equal(all.filter(x=>x.length===0).length,124);
 console.log('LOAD_WITNESS',JSON.stringify({identities:128,rooms:64,requests:128,expectedVisible:4,actualVisible:all.filter(x=>x.length===1).length,elapsedMs:Math.round(performance.now()-t),setupMs:Math.round(t-start),engine:'single PostgreSQL WASM instance; queued transactions, not multi-node or production concurrency'}))
 }finally{await s.close();await db.close()}
});
