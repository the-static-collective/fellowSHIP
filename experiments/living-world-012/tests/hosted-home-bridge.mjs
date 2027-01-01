import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const [mode,homeDir,file]=process.argv.slice(2);
assert.ok(['produce','consume'].includes(mode)&&homeDir&&file,'produce|consume path/to/Home011 path/to/fruit.json');
const home=resolve(homeDir), req=createRequire(home+'/src/season.js');
const Y=req('./season'),N=req('./nexus'),H=req('./home-core'),M=req('./harvest');
const day='2027-01-01';
if(mode==='produce'){
 let s=Y.newQuest(Y.fresh(),N.fresh(),'waseca',null,day),n=N.accept(s.nexus,s.nexus.selected),b=H.book(null,day),h=M.fresh(),task=N.plan(n,day).picked[0];
 let d=N.finish(b,n,n.selected,task.id,'SYNTHETIC: a checked fixture method',false,day);
 let seq=Y.sources(s.season,d.state,d.book,h,'waseca')[0].seq;
 h=Y.harvest(s.season,d.state,d.book,h,'waseca',seq,'method','Test fixture','Private note excluded');
 let parcel=await Y.pack(s.season,d.state,d.book,h,'waseca','fruit-1','Portable fixture','Compare independent inputs','Compare output');
 assert.equal(parcel.schema,'reclamation.travelling-fruit/v1');assert.ok(!JSON.stringify(parcel).includes('Private note'));
 await writeFile(file,JSON.stringify(parcel,null,2));console.log('PASS original Home 011 created clean traveling fruit.');
}else{
 let parcel=JSON.parse(await readFile(file,'utf8'));
 let s=await Y.receive(Y.fresh(),parcel,'mirage');s=Y.disposition(s,parcel.digest,'KEPT');let v=Y.inherit(s,N.fresh(),parcel.digest,day);
 assert.equal(v.nexus.goals[0].workspace.tasks.filter(t=>t.status==='done').length,0);
 assert.ok(v.nexus.goals[0].workspace.tasks[1].title.includes('Compare output'));
 console.log('PASS fresh Home 011 imported original method as candidate quest; no achievement inherited.');
}
