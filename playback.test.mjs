import assert from 'node:assert/strict';
import {dedupe,positionAt,quaternionAt,headingAt,stateAt,detectSections,sectionIndex,muxMp4,gridLevel,magnoliaEsmModel,magnoliaUnits,esmCylinderAt} from './playback.mjs';
{ // ESM follows its source, has horizontal range, and ends at source destruction.
  const source={id:10,recordedLabel:'E-767',tracks:{position:[[5,100,200,9000,1],[15,200,400,9500,0]],state:[[5,139],[12,137],[13,136]]}};
  const other={...source,id:11,tracks:{...source.tracks,state:[[5,139],[14,137]]}};
  const doc={mission:{MissionID:29},units:[other,source]};
  assert.deepEqual(magnoliaUnits(doc),[source,other],'Resolve both sources independently of unit array order');
  assert.deepEqual(magnoliaUnits({...doc,mission:{MissionID:22}}),[source,other],'Both M21 sources have support');
  assert.deepEqual(magnoliaUnits({...doc,mission:{MissionID:27}}),[],'Do not give unrelated AWACS an assumed ESM range');
  assert.equal(esmCylinderAt(null,10),null);
  assert.equal(esmCylinderAt(source,4.99),null,'No volume before spawn');
  assert.equal(esmCylinderAt({...source,tracks:{...source.tracks,state:[]}},10),null);
  const v=esmCylinderAt(source,10,30000);
  assert.deepEqual(v.center,[150,300,9250]);assert.equal(v.radius,8000);assert.equal(v.top,30000);
  assert.equal(esmCylinderAt(source,10,10000).radius,v.radius,'Display height cannot change horizontal support range');
  assert.equal(esmCylinderAt(source,12),null,'Remove support at destruction, before despawn');
  assert.ok(esmCylinderAt(other,12),'The other aircraft keeps its cylinder after the first dies');
  assert.equal(esmCylinderAt(source,13),null);
  assert.equal(magnoliaEsmModel().estimated,true);
  assert.ok(magnoliaEsmModel().observedMin<8000&&magnoliaEsmModel().observedMax>8000);
}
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
