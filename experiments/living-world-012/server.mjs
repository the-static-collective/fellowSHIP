/* LOOPBACK REHEARSAL ONLY. Not production auth, never expose this server. */
import http from 'node:http';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {actor,open,send,decide,inbox} from './db.mjs';
export async function serve(db,principals,{port=0}={}){
 const tokens=new Map(principals.map(uid=>[randomBytes(32).toString('hex'),uid]));
 const json=(r,status,x)=>{r.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});r.end(JSON.stringify(x,(_,v)=>typeof v==='bigint'?String(v):v))};
 const server=http.createServer(async(q,r)=>{
  try{
   if(q.method==='GET'&&q.url==='/'){r.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'"});r.end(await readFile(new URL('index.html',import.meta.url)));return}
   const t=(q.headers.authorization||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1],u=tokens.get(t);if(!u){json(r,401,{error:'Not authenticated'});return}
   const url=new URL(q.url,'http://127.0.0.1');let b={};if(q.method==='POST'){let bytes=0,parts=[];for await(const p of q){bytes+=p.length;if(bytes>20000){json(r,413,{error:'Too large'});return}parts.push(p)}b=JSON.parse(Buffer.concat(parts).toString());}
   let result;
   if(q.method==='GET'&&url.pathname==='/rooms')result=await actor(db,u,async tx=>(await tx.query('select id,name,community_id from public.rooms order by name limit 100')).rows);
   else if(q.method==='GET'&&url.pathname==='/gates')result=await actor(db,u,async tx=>(await tx.query('select * from living_world.gates order by opened_at desc limit 100')).rows);
   else if(q.method==='GET'&&url.pathname==='/inbox')result=await inbox(db,u,url.searchParams.get('room'),Number(url.searchParams.get('after')||0));
   else if(q.method==='GET'&&url.pathname==='/tasks')result=await actor(db,u,async tx=>(await tx.query('select id,title,status from public.tasks where room_id=$1 order by created_at desc limit 100',[url.searchParams.get('room')])).rows);
   else if(q.method==='POST'&&url.pathname==='/gate')result={id:await open(db,u,b.source,b.destination)};
   else if(q.method==='POST'&&url.pathname==='/send')result={id:await send(db,u,b.gate,b.parcel,b.nonce)};
   else if(q.method==='POST'&&url.pathname==='/decide')result={decision:await decide(db,u,b.parcel,b.choice)};
   else if(q.method==='POST'&&url.pathname==='/revoke')result=await actor(db,u,async tx=>(await tx.query('select living_world.revoke_gate($1) as ok',[b.gate])).rows[0]);
   else if(q.method==='POST'&&url.pathname==='/task')result=await actor(db,u,async tx=>(await tx.query('insert into public.tasks(room_id,title,created_by) values($1,$2,$3) returning id',[b.room,b.title,u])).rows[0]);
   else{json(r,404,{error:'Unknown operation'});return}
   json(r,200,result)
  }catch(e){json(r,400,{error:'Request refused by local validation or database policy'})}
 });
 await new Promise((ok,no)=>{server.once('error',no);server.listen(port,'127.0.0.1',ok)});
 return {server,url:'http://127.0.0.1:'+server.address().port,tokens:[...tokens.keys()],close:()=>new Promise(r=>server.close(r))}
}
