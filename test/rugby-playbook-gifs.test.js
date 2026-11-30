'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const book=require('../public/rugby-playbook-data'),manifest=require('../public/media/rugby-playbook/manifest.json');
const root=path.resolve(__dirname,'../public');
function inspectGif(bytes){
 assert.match(bytes.toString('ascii',0,6),/^GIF8[79]a$/);const width=bytes.readUInt16LE(6),height=bytes.readUInt16LE(8);
 let cursor=13+((bytes[10]&128)?3*(2<<(bytes[10]&7)):0),frames=0,durationMs=0,delay=0;
 function blocks(){let size;while((size=bytes[cursor++])!==0){assert.ok(Number.isInteger(size)&&cursor+size<=bytes.length);cursor+=size;}}
 while(cursor<bytes.length){const type=bytes[cursor++];if(type===0x3b)return {width,height,frames,durationMs};
  if(type===0x21){const label=bytes[cursor++];if(label===0xf9){assert.equal(bytes[cursor],4);delay=bytes.readUInt16LE(cursor+2)*10;}blocks();}
  else if(type===0x2c){const packed=bytes[cursor+8];cursor+=9;if(packed&128)cursor+=3*(2<<(packed&7));cursor++;blocks();frames++;durationMs+=delay;delay=0;}
  else assert.fail('Unexpected GIF block: '+type);
 }
 assert.fail('Missing GIF trailer');
}
test('every original play has one complete, correctly labelled animation from the shared engine',()=>{
 for(const [key,file]of [['engineSha256','public/rugby-playbook-data.js'],['generatorSha256','scripts/generate-rugby-playbook-gifs.py']])assert.equal(manifest[key],crypto.createHash('sha256').update(fs.readFileSync(path.resolve(__dirname,'..',file))).digest('hex'));
 assert.equal(manifest.plays.length,book.plays.length);assert.deepEqual(manifest.plays.map(x=>x.id),book.plays.map(x=>x.id));
 for(const entry of manifest.plays){
  const p=book.getPlay(entry.id),example=book.gifExamples[p.id];assert.equal(entry.name,p.name);
  for(const key of ['format','defense','receiver'])assert.equal(entry[key],example[key]);
  const scene=book.scenario(p.id,example.format,example.defense,example.receiver);assert.ok(scene.frames.at(-1).terminal);assert.equal(scene.result.pressure,false,'The demonstration must not force a pass under modeled release pressure');
  for(const caption of ['read','move','release','adjust'])assert.ok(example[caption].length>35);
  const bytes=fs.readFileSync(path.join(root,entry.gif));assert.equal(bytes.length,entry.bytes);assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),entry.sha256);
  assert.deepEqual(inspectGif(bytes),{width:720,height:1040,frames:entry.frames,durationMs:entry.durationMs});assert.ok(entry.frames>40&&entry.durationMs>=12000);assert.ok(entry.bytes<1000000);
  const poster=fs.readFileSync(path.join(root,entry.poster));assert.equal(poster.toString('hex',0,8),'89504e470d0a1a0a');assert.equal(poster.readUInt32BE(16),720);assert.equal(poster.readUInt32BE(20),1040);assert.equal(crypto.createHash('sha256').update(poster).digest('hex'),entry.posterSha256);
 }
});
test('return example includes two legal exchanges and no fifth attacker is introduced',()=>{
 const e=book.gifExamples.m06,frames=book.scenario('m06',e.format,e.defense,e.receiver).frames;assert.deepEqual(frames.slice(0,5).map(f=>f.owner),[0,0,1,1,0]);
 for(const id of ['m07','m08']){const e=book.gifExamples[id];assert.equal(book.scenario(id,e.format,e.defense,e.receiver).frames[0].attack.length,4);}
});
