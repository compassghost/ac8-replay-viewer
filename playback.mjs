// Reference playback policy. Native interpolation is not claimed to be identical.
export function dedupe(rows) {
  const out=[];
  for (const row of rows) {
    if (out.length && row[0]<out.at(-1)[0]) throw new Error('Track timestamps decrease');
    if (out.length && row[0]===out.at(-1)[0]) out[out.length-1]=row;
    else out.push(row);
  }
  return out;
}
export function bracket(rows,t) {
  if (!rows.length) return null;
  let lo=0,hi=rows.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(rows[mid][0]<=t)lo=mid+1;else hi=mid;}
  const a=rows[Math.max(0,lo-1)],b=rows[Math.min(rows.length-1,lo)];
  return [a,b,a===b||b.at(-1)||b[0]===a[0]?0:Math.max(0,Math.min(1,(t-a[0])/(b[0]-a[0])))];
}
export function positionAt(rows,t) {
  const pair=bracket(rows,t);if(!pair)return null;
  const [a,b,u]=pair;return a.slice(1,4).map((v,i)=>v+(b[i+1]-v)*u);
}
export function quaternionAt(rows,t) {
  const pair=bracket(rows,t);if(!pair)return [0,0,0,1];
  const [a,b,u]=pair;let qa=a.slice(1,5),qb=b.slice(1,5),dot=qa.reduce((n,v,i)=>n+v*qb[i],0);
  if(dot<0){qb=qb.map(v=>-v);dot=-dot;}
  let q;
  if(dot>0.9995)q=qa.map((v,i)=>v+(qb[i]-v)*u);
  else {const theta=Math.acos(Math.max(-1,Math.min(1,dot))),s=Math.sin(theta);q=qa.map((v,i)=>(Math.sin((1-u)*theta)*v+Math.sin(u*theta)*qb[i])/s);}
  const norm=Math.hypot(...q);return norm?q.map(v=>v/norm):[0,0,0,1];
}
export function headingAt(rows,t) {
  const [x,y,z,w]=quaternionAt(rows,t);return Math.atan2(2*(x*y+w*z),1-2*(y*y+z*z));
}
export function stateAt(rows,t) {
  let lo=0,hi=rows.length;while(lo<hi){const mid=(lo+hi)>>>1;if(rows[mid][0]<=t)lo=mid+1;else hi=mid;}
  return lo?rows[lo-1][1]:null;
}
// M28 Magnolia: missile acceleration changes from about 139 to 360 m/s^2.
// Boosted launches reach 7.51 km; normal launches in the second recording reach
// 8.31 km. 8 km is an estimate within that observed bracket, not a native field.
export function magnoliaEsmModel() {
  return {radius:8000,observedMin:7500,observedMax:8310,estimated:true};
}
export function magnoliaUnits(doc) {
  if(![22,29].includes(doc.mission?.MissionID))return [];
  // Both allied E-767s provide support in M21 and M28. Apply the shared
  // estimated radius independently to each aircraft.
  return doc.units.filter(u=>String(u.recordedLabel||'').toUpperCase()==='E-767'
    &&u.tracks.position.length&&(u.tracks.state||[]).some(r=>r[1]&128))
    .sort((a,b)=>a.tracks.position[0][0]-b.tracks.position[0][0]||a.id-b.id);
}
export function esmCylinderAt(unit,t,ceiling=20000) {
  if(!unit||!unit.tracks.position.length||t<unit.tracks.position[0][0])return null;
  const state=stateAt(unit.tracks.state||[],t);
  if(state==null||(state&3)!==3||!(state&128))return null;
  const p=positionAt(unit.tracks.position,t);
  // ESM uses horizontal range: the finite ceiling is only a drawing extent.
  return {center:p,radius:magnoliaEsmModel().radius,bottom:0,top:ceiling};
}
// Scene cuts: the player (and wingmen) teleport kilometres between two samples less than a second apart. Returns the sorted
// times (seconds) at which a new section starts, excluding 0. Derived, not a native field.
const SECTION_JUMP_METERS=2000,SECTION_JUMP_SECONDS=1;
export function detectSections(doc) {
  const player=doc.units.find(u=>u.isPlayer&&u.tracks.position.length);
  if(!player)return [];
  const rows=player.tracks.position,cuts=[];
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i];
    if(b[0]-a[0]>SECTION_JUMP_SECONDS||b[0]<=0)continue;
    if(Math.hypot(b[1]-a[1],b[2]-a[2],b[3]-a[3])>SECTION_JUMP_METERS&&(!cuts.length||b[0]-cuts.at(-1)>SECTION_JUMP_SECONDS))cuts.push(b[0]);
  }
  return cuts;
}
export function sectionIndex(sections,t) {
  let n=0;
  while(n<sections.length&&sections[n]<=t)n++;
  return n;
}
/* Ground grid level for a view `across` metres wide. Spacings double (…, 125, 250, 500 m, …) so every coarse line is also a fine
   line: the lines in between fade out as the view widens, and the level steps up exactly when they reach zero, so nothing snaps. */
export function gridLevel(across) {
  const t=Math.log2(Math.max(across,1e-3)/12/125),n=Math.floor(t),fine=125*2**n;
  return {fine,coarse:fine*2,fineWeight:1-(t-n)};
}
/* Minimal MP4 writer for one H.264 video track, used by the viewer's in-browser rendering (WebCodecs). samples = encoder output in
   decode order: {data: Uint8Array (AVCC), key: boolean, time: presentation time in microseconds}; description = the avcC bytes from the
   encoder's decoderConfig. Returns the file as a list of byte arrays (for a Blob), index first so it can play while loading. */
export function muxMp4({width,height,fps,description,samples}) {
  if(!samples.length)throw new Error('No video frames to write');
  if(!description||!description.byteLength)throw new Error('The video encoder gave no H.264 configuration');
  const u8=(...v)=>Uint8Array.from(v),u16=v=>u8(v>>>8&255,v&255),u32=v=>u8(v>>>24&255,v>>>16&255,v>>>8&255,v&255),ascii=s=>Uint8Array.from(s,c=>c.charCodeAt(0)),zero=n=>new Uint8Array(n);
  const join=parts=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.byteLength,0));let at=0;for(const p of parts){out.set(p,at);at+=p.byteLength;}return out;};
  const box=(type,...parts)=>{const body=join(parts);return join([u32(body.byteLength+8),ascii(type),body]);};
  const full=(type,version,flags,...parts)=>box(type,u32(version*16777216+flags),...parts);
  const table=rows=>join(rows.map(u32));
  const delta=1000,timescale=fps*delta,count=samples.length,duration=count*delta,movieDuration=Math.round(count*1000/fps),matrix=table([65536,0,0,0,65536,0,0,0,1073741824]);
  const offsets=samples.map((s,i)=>Math.round(s.time*fps/1e6)*delta-i*delta),reordered=offsets.some(v=>v!==0);
  const keys=[];samples.forEach((s,i)=>{if(s.key)keys.push(i+1);});
  const dataBytes=samples.reduce((n,s)=>n+s.data.byteLength,0);
  if(dataBytes>4e9)throw new Error('Video is too large for this MP4 writer');
  const moov=dataOffset=>box('moov',
    full('mvhd',0,0,table([0,0,1000,movieDuration,65536]),u16(256),zero(10),matrix,zero(24),u32(2)),
    box('trak',
      full('tkhd',0,7,table([0,0,1,0,movieDuration]),zero(8),zero(8),matrix,table([width*65536,height*65536])),
      box('mdia',
        full('mdhd',0,0,table([0,0,timescale,duration]),u16(0x55c4),u16(0)),
        full('hdlr',0,0,u32(0),ascii('vide'),zero(12),ascii('VideoHandler\0')),
        box('minf',
          full('vmhd',0,1,zero(8)),
          box('dinf',full('dref',0,0,u32(1),full('url ',0,1))),
          box('stbl',
            full('stsd',0,0,u32(1),box('avc1',zero(6),u16(1),zero(16),u16(width),u16(height),table([0x480000,0x480000,0]),u16(1),zero(32),u16(24),u16(0xffff),box('avcC',new Uint8Array(description)))),
            full('stts',0,0,table([1,count,delta])),
            ...(reordered?[full('ctts',1,0,u32(count),table(offsets.flatMap(v=>[1,v>>>0])))]:[]),
            full('stss',0,0,u32(keys.length),table(keys)),
            full('stsc',0,0,table([1,1,count,1])),
            full('stsz',0,0,table([0,count]),table(samples.map(s=>s.data.byteLength))),
            full('stco',0,0,table([1,dataOffset])))))));
  const ftyp=box('ftyp',ascii('isom'),u32(512),ascii('isomiso2avc1mp41')),head=moov(0).byteLength,index=moov(ftyp.byteLength+head+8);
  return [ftyp,index,join([u32(dataBytes+8),ascii('mdat')]),...samples.map(s=>s.data)];
}
export function prepare(doc) {
  if(doc.schema!=='ac8-tactical-replay'||doc.schemaVersion!==1)throw new Error('Unsupported replay JSON schema');
  const out={...doc,units:doc.units.map(u=>({...u,tracks:Object.fromEntries(Object.entries(u.tracks).map(([k,rows])=>[k,dedupe(rows)]))}))};
  out.sections=Array.isArray(doc.sections)?doc.sections:detectSections(out);
  return out;
}
