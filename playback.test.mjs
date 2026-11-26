import assert from 'node:assert/strict';
import {dedupe,positionAt,quaternionAt,headingAt,stateAt,detectSections,sectionIndex,muxMp4,gridLevel} from './playback.mjs';
{ // Scene cuts: >2 km player jump within 1 s; two jumps at one instant (player and wingman rows) count once.
  const doc={units:[{isPlayer:true,tracks:{position:[[0,0,0,0,0],[1,100,0,0,0],[5,200,0,0,0],[5.5,20000,0,0,0],[6,20100,0,0,0],[9,60000,0,0,0],[9.5,70000,0,0,0]]}}]};
  assert.deepEqual(detectSections(doc),[5.5,9.5]);
  assert.deepEqual(detectSections({units:[]}),[]);
  assert.equal(sectionIndex([5.5,9.5],5),0);assert.equal(sectionIndex([5.5,9.5],5.5),1);assert.equal(sectionIndex([5.5,9.5],20),2);
}
assert.deepEqual(dedupe([[0,1],[0,2],[1,3]]),[[0,2],[1,3]]);
assert.throws(()=>dedupe([[1,1],[0,2]]));
const path=[[0,0,0,0,0],[10,10,20,30,0],[20,100,100,100,1]];
assert.deepEqual(positionAt(path,5),[5,10,15]);
assert.deepEqual(positionAt(path,15),[10,20,30]); // Do not sweep through a teleport.
assert.deepEqual(positionAt(path,20),[100,100,100]);
assert.deepEqual(positionAt(path,-1),[0,0,0]);
assert.deepEqual(positionAt(path,30),[100,100,100]);
const q=[[0,0,0,0,1,0],[10,0,0,1,0,0]];
assert.ok(Math.abs(headingAt(q,5)-Math.PI/2)<1e-6);
assert.ok(Math.abs(Math.hypot(...quaternionAt(q,5))-1)<1e-9);
const flip=[[0,0,0,0,1,0],[10,0,0,0,-1,0]];
assert.ok(Math.abs(quaternionAt(flip,5)[3]-1)<1e-9);
assert.equal(stateAt([[2,3],[4,1]],1),null);
assert.equal(stateAt([[2,3],[4,1]],3),3);
assert.equal(stateAt([[2,3],[4,1]],4),1);
{ // MP4 writer: box layout, sample sizes, keyframes, and the data offset pointing at the first sample.
  const samples=[{data:Uint8Array.of(1,2,3),key:true,time:0},{data:Uint8Array.of(4,5),key:false,time:33333}];
  const bytes=Buffer.concat(muxMp4({width:800,height:450,fps:30,description:Uint8Array.of(1,66,0,31,255,225,0,0,1,0,0),samples}));
  const top=[];for(let at=0;at<bytes.length;at+=bytes.readUInt32BE(at))top.push(bytes.toString('latin1',at+4,at+8));
  assert.deepEqual(top,['ftyp','moov','mdat']);
  const field=(type,skip)=>bytes.readUInt32BE(bytes.indexOf(type,0,'latin1')+4+skip);
  assert.equal(field('stco',8),bytes.length-5,'Chunk offset points at the first sample');
  assert.equal(bytes[bytes.length-5],1);
  assert.deepEqual([field('stsz',8),field('stsz',12),field('stsz',16)],[2,3,2]);
  assert.deepEqual([field('stss',4),field('stss',8)],[1,1]);
  assert.equal(bytes.indexOf('ctts',0,'latin1'),-1,'No composition offsets when frames are in order');
  assert.throws(()=>muxMp4({width:800,height:450,fps:30,description:null,samples}));
}
{ // Ground grid: nothing appears or disappears at a level change, and the density stays in range at any zoom.
  const weight=(across,x)=>{const g=gridLevel(across);return x%g.coarse===0?1:x%g.fine===0?g.fineWeight:0;};
  for(let across=20;across<2e6;across*=1.01){
    const g=gridLevel(across),next=across*1.01;
    assert.ok(across/g.fine>=12-1e-9&&across/g.fine<24+1e-9,'12 to 24 fine lines across at '+across);
    assert.ok(g.fineWeight>0&&g.fineWeight<=1);
    for(let k=0;k<=16;k++){const x=k*g.fine;assert.ok(Math.abs(weight(next,x)-weight(across,x))<0.02,'Line at '+x+' m changes smoothly between '+across+' and '+next);}
  }
}
console.log('Playback checks passed: duplicate times, clamping, teleport cuts, quaternion shortest arc, state boundaries.');
