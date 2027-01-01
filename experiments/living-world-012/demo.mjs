import {boot,fixtureUser,room,makeParcel} from './db.mjs';
import {serve} from './server.mjs';
const db=await boot(),a=await fixtureUser(db),b=await fixtureUser(db),ra=await room(db,a,'Waseca fixture'),rb=await room(db,b,'Mirage fixture'),s=await serve(db,[a,b],{port:8765});
console.log('LOCAL SYNTHETIC REHEARSAL ONLY',s.url);
console.log('Waseca ID:',ra,'TOKEN:',s.tokens[0]);
console.log('Mirage ID:',rb,'TOKEN:',s.tokens[1]);
console.log('Example fruit to paste:',JSON.stringify(makeParcel()));
console.log('Open two browser windows. Mirage opens gate to Waseca; Waseca offers; Mirage reviews and downloads.');
process.on('SIGINT',async()=>{await s.close();await db.close();process.exit(0)})
