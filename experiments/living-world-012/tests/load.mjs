import {boot,actor,fixtureUser,room,open,send,makeParcel} from '../db.mjs';import {serve} from '../server.mjs';import assert from 'node:assert/strict';
const N=Number(process.argv[2]||1024);if(N<4||N>2048||N%2)throw Error('Even number 4–2048');const db=await boot(),users=[],rooms=[],start=performance.now();
for(let i=0;i<N;i++)users.push(await fixtureUser(db));
for(let i=0;i<N/2;i++)rooms.push(await room(db,users[i],'World '+i));
for(let i=0;i<N/2;i++)await actor(db,users[i],tx=>tx.query('insert into public.room_members(room_id,user_id,role) values($1,$2,$3)',[rooms[i],users[i+N/2],'viewer']));
let g=await open(db,users[1],rooms[0],rooms[1]);await send(db,users[0],g,makeParcel());const s=await serve(db,users);const t=performance.now();let total=0,visible=0,lat=[];
try{for(let i=0;i<N;i+=64){const out=await Promise.all(users.slice(i,i+64).map(async(u,j)=>{let at=performance.now(),r=await fetch(s.url+'/inbox?room='+rooms[1],{headers:{Authorization:'Bearer '+s.tokens[i+j]}});assert.equal(r.status,200);let x=await r.json();lat.push(performance.now()-at);return x}));for(const x of out){assert.ok(Array.isArray(x));total++;if(x.length)visible++}}
assert.equal(total,N);assert.equal(visible,4);lat.sort((x,y)=>x-y);console.log(JSON.stringify({identities:N,rooms:N/2,httpRequests:total,concurrentClientsPerBatch:64,expectedVisible:4,visible,isolated:total-visible,setupMs:Math.round(t-start),elapsedMs:Math.round(performance.now()-t),p95Ms:Math.round(lat[Math.floor(lat.length*.95)]),engine:'PGlite PostgreSQL WASM; one serialized server process, synthetic token identities, not live production'}));
}finally{await s.close();await db.close()}
