// DOM/canvas simulation only. This does not launch a browser or claim visual QA.
const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert/strict');
// reference-viewer.html no longer embeds a replay, so build the same page with Replay3.json embedded for these tests.
const bare=fs.readFileSync(path.join(__dirname,'reference-viewer.html'),'utf8');
assert.ok(bare.length<1e6,'Default reference-viewer.html does not embed a replay');
assert.match(bare,/<script type="application\/json" id="sample"><\/script>/,'Embedded replay slot is empty by default');
const html=fs.readFileSync(path.join(__dirname,'viewer.template.html'),'utf8').replace('__SAMPLE_JSON__',()=>fs.readFileSync(path.join(__dirname,'Replay3.json'),'utf8').replaceAll('<','\\u003c')).replace('__PLAYBACK_CODE__',()=>fs.readFileSync(path.join(__dirname,'playback.mjs'),'utf8').replaceAll('export function','function'));
const template=fs.readFileSync(path.join(__dirname,'viewer.template.html'),'utf8');
assert.doesNotMatch(template,/[\u00c2\u00c3]|\u00e2\u20ac/,'Viewer template contains encoding corruption');
{ // Wallpaper Engine's browser (CEF 146) crashes laying out a select under position:absolute or fixed, even before scripts run.
 const rule=template.match(/\.view-tools\{([^}]*)\}/)[1];assert.doesNotMatch(rule,/position:(absolute|fixed)/,'The box holding the camera dropdown is not absolutely positioned');
 assert.equal(template.match(/<select/g).length,2,'A new select needs checking against that crash (see .view-tools)');}
assert.ok(template.includes('3D \u00b7 METERS'));assert.ok(template.includes('speedSlider'));assert.ok(template.includes("+'\u00b0'"));
const sample=html.match(/<script type="application\/json" id="sample">([\s\S]*?)<\/script>/)[1];
const code=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
const elements=new Map(),ctx=new Proxy({},{get(o,k){return o[k]??(()=>{});},set(o,k,v){o[k]=v;return true;}});
function elem(id){if(!elements.has(id))elements.set(id,{textContent:'',value:id==='speed'?'1':'0',files:[],children:[],style:{},setAttribute(){},replaceChildren(...kids){this.children=kids;},getBoundingClientRect(){return {width:1000,height:650,left:0,top:0};},getContext(){return ctx;}});return elements.get(id);}
elem('sample').textContent=sample;const context=vm.createContext({document:{getElementById:elem,createElement:()=>({textContent:'',style:{},replaceChildren(...k){this.children=k;}})},devicePixelRatio:1,window:{},requestAnimationFrame(){},console});
vm.runInContext(code,context,{filename:'reference-viewer-inline.js'});
const setProj=on=>{if(!!vm.runInContext('missileToggle',context)!==on){const c=elem('dp-projectiles');c.checked=on;c.onchange({target:c});}};
if(JSON.parse(sample).mission.MissionID===29){
 assert.equal(vm.runInContext('unitName(units.find(u=>u.id===21))',context),'REX');
 assert.equal(vm.runInContext('unitName(units.find(u=>u.id===804))',context),'TASHA');
 assert.equal(vm.runInContext('unitName(units.find(u=>u.id===801))',context),'NOISE');
 assert.equal(vm.runInContext('units.find(u=>u.id===801).recordedLabel',context),'Noise');
 assert.equal(vm.runInContext('units.find(u=>u.id===66).recordedLabel',context),'TU-95');
 assert.equal(vm.runInContext('units.find(u=>u.id===2487).recordedLabel',context),'TU-160');
 elem('unitSearch').value='little bee';vm.runInContext('renderSearch()',context);
 assert.ok(elem('unitResults').children.length>=1,'Little Bee search returns a unit');
 assert.match(elem('unitResults').children[0].children.map(c=>c.textContent).join(''),/LITTLE BEE · \w+ · \d+ kills?/i);
 vm.runInContext('selected=21;time=2000;updateUnitPanel()',context);assert.match(elem('unitKills').textContent,/\d+ kills? so far · \d+ in mission/);
 assert.ok(vm.runInContext('killsOf(21).length',context)>100,'Rex has inferred kills');
 assert.equal(vm.runInContext('sideName(units.find(u=>u.id===21))',context),'Player');
 elem('unitSearch').value='';vm.runInContext('time=0;lastPanelKey=""',context);
}
assert.ok(elem('mission').textContent.includes('Mission ID '+JSON.parse(sample).mission.MissionID));assert.match(elem('clock').textContent,/00:00/);
vm.runInContext("$('play').onclick();frame(1000);frame(1100);",context);assert.equal(elem('play').textContent,'\u23F8');assert.match(elem('clock').textContent,/00:00\.2/);
vm.runInContext("$('play').onclick();$('timeline').oninput({target:{value:'200'}});",context);assert.match(elem('clock').textContent,/03:20/);
vm.runInContext("$('reset').onclick();",context);assert.equal(elem('play').textContent,'\u25B6');assert.match(elem('clock').textContent,/00:00\.0/);
context.nextDoc=JSON.parse(fs.readFileSync(path.join(__dirname,'Replay15.json')));vm.runInContext('load(nextDoc)',context);assert.match(elem('mission').textContent,/Mission ID 3/);
vm.runInContext(`
camera.yaw=0;camera.elevation=Math.PI/4;
if(!(projectVector(0,0,100)[1]<0))throw Error('Altitude must project upward');
if(!(projectVector(0,100,0)[1]>0))throw Error('Recorded positive Y must remain down');
$('topDown').onclick();
if(viewMode!=='2d'||Math.abs(projectVector(0,0,100)[1])>1e-8)throw Error('Top down must remove altitude projection');
$('viewMode').onclick();
if(viewMode!=='3d')throw Error('3D view button must select 3D');
canvas.onpointerdown({button:0,clientX:0,clientY:0,pointerId:1});
canvas.onpointermove({clientX:50,clientY:20});canvas.onpointerup();
if(camera.yaw===0)throw Error('Orbit drag did not change yaw');
const beforeZoom=camera.zoom;canvas.onwheel({preventDefault(){},deltaY:-100});
if(camera.zoom<=beforeZoom)throw Error('Zoom did not increase');
$('viewReset').onclick();
load({schema:'ac8-tactical-replay',schemaVersion:1,source:{file:'test'},mission:{MissionID:99},duration:10,events:[],units:[{id:77,iconType:'Air',iconTypeCode:1,classIndex:12,startTime:0,tracks:{position:[[0,0,0,1000,0],[10,0,100,2000,0]],quaternion:[[0,0,0,0,1,0]],state:[[0,7],[5,3]]}}]});
`,context);
vm.runInContext('selected=77;draw();',context);
assert.match(elem('selection').textContent,/Altitude [\d,]+ m/);assert.match(elem('selection').textContent,/Position -?[\d.]+, -?[\d.]+ km/);
vm.runInContext('time=2;',context);elem('fwd5').onclick();assert.equal(vm.runInContext('time',context),7);elem('fwd5').onclick();assert.equal(vm.runInContext('time',context),10);elem('back5').onclick();assert.equal(vm.runInContext('time',context),5);elem('back5').onclick();assert.equal(vm.runInContext('time',context),0);elem('sideCollapse').onclick();
vm.runInContext(`
const followUnit=(id,offset,player)=>({id,iconType:'Air',iconTypeCode:1,isPlayer:player,isWingman:!player,startTime:0,tracks:{position:[[0,100+offset,200,1000,0],[10,1100+offset,1200,2000,0]],quaternion:[[0,0,0,0,1,0]],state:[[0,3]]}});
load({schema:'ac8-tactical-replay',schemaVersion:1,source:{file:'formation-test'},mission:{MissionID:99},duration:10,events:[],units:[followUnit(1,0,true),followUnit(2,100,false)]});
$('follow').value='player';camera.zoom=2;draw();
for(const t of [0,5,10]){time=t;draw();const m=markers.find(m=>m.u.isPlayer);if(Math.abs(m.x-500)>1e-8||Math.abs(m.y-325)>1e-8)throw Error('Pilot is not centered across the timeline');}
canvas.onwheel({preventDefault(){},deltaY:-100});const centered=markers.find(m=>m.u.isPlayer);if(Math.abs(centered.x-500)>1e-8||Math.abs(centered.y-325)>1e-8)throw Error('Zoom lost pilot center');
if(Math.abs(markers[1].x-markers[0].x)<20)throw Error('Zoom does not separate nearby wingman');
selected=2;$('follow').value='selected';$('follow').onchange();if(cameraTarget().unit.id!==2)throw Error('Selected follow did not change subject');
selected=2;const wing=markers.find(m=>m.u.id===2);if(Math.abs(wing.x-500)>1e-8||Math.abs(wing.y-325)>1e-8)throw Error('Selected aircraft not centered');
load({schema:'ac8-tactical-replay',schemaVersion:1,source:{file:'target-test'},mission:{MissionID:99},duration:10,events:[],units:[followUnit(1,0,true),{id:9,iconType:'Air',iconTypeCode:1,startTime:0,tracks:{position:[[0,8000,200,1000,0],[10,9000,300,1000,0]],quaternion:[[0,0,0,0,1,0]],state:[[0,67]]}}]});selected=1;$('follow').value='target';$('follow').onchange();draw();if($('follow').value!=='selected'||!$('followTarget').disabled)throw Error('The pair camera needs a locked unit');if(targetOf(unitMap.get(1),0))throw Error('No target is guessed without a lock');selected=9;$('lockTarget').onclick();selected=1;$('follow').value='target';$('follow').onchange();draw();if($('follow').value!=='target'||$('followTarget').disabled||!$('followTarget').textContent.includes(' + '))throw Error('The pair option is offered and named once a different unit is locked');const tgt=targetOf(unitMap.get(1),0);if(!tgt||tgt.unit.id!==9)throw Error('Target view did not use the locked unit');setComponentKills(true);setComponentKills(false);if(!lock||lock.target!==9)throw Error('Rebuilding the kill list dropped the lock');window.replayApi.setup({follow:'target',unit:1,lockTarget:9,missiles:true,components:true});draw();if(!lock||lock.target!==9||$('follow').value!=='target')throw Error('A render setup dropped the locked unit');captureMode=false;captureSpeed=0;lock=null;draw();const tb=cameraTarget().box;if(tb.w<7000)throw Error('Target frame does not span selected unit and target');replay.events.push({t:4,type:'destroyed',unitId:9,position:[8500,250,1000]});buildKills();selected=9;$('lockTarget').onclick();if(!lock||lock.target!==9)throw Error('Lock did not capture the unit');selected=1;$('follow').value='target';time=8;draw();const held=targetOf(unitMap.get(1),8);if(!held||!held.dead||held.pos[0]!==8500)throw Error('Locked target did not hold its death point');selected=9;$('lockTarget').onclick();if(lock)throw Error('Unlock failed');selected=1;time=0;$('follow').value='player';$('follow').onchange();

$('follow').value='off';$('follow').onchange();if(cameraTarget().unit!==null)throw Error('Whole mission did not release follow');
`,context);
vm.runInContext(`
camera.yaw=0;camera.elevation=Math.PI/4;
const idq=[0,0,0,1],s2=Math.SQRT1_2,roll=[1,0,0,0],pitchUp=[0,-s2,0,s2];
const a=doritoPoints(idq),b=doritoPoints(roll),c=doritoPoints(pitchUp);
if(Math.abs(a.T[1]-b.T[1])<1)throw Error('Roll must change the projected fin position');
if(Math.abs(a.N[1]-c.N[1])<1)throw Error('Pitch must change the projected nose position');
const d=rotateByQuat(pitchUp,[1,0,0]);if(!(d[2]>0.99))throw Error('Positive pitch quaternion must raise the nose');
`,context);
context.m28=JSON.parse(fs.readFileSync(path.join(__dirname,'Replay10.json')));
vm.runInContext('load(m28)',context);assert.match(elem('mission').textContent,/Mission ID 28/);
assert.ok(vm.runInContext('units.length',context)>300&&vm.runInContext('hasAttribution',context),'Mission ID 28 loads with kill attribution');
vm.runInContext("time=300;draw();replayLabel({missionNumber:27,missionId:28,file:'Replay10.json',duration:620,killAttribution:true})",context);
assert.match(vm.runInContext("replayLabel({missionNumber:27,missionId:28,file:'Replay10.json',duration:620,killAttribution:true})",context),/^M27 · Mission ID 28/);
assert.ok(vm.runInContext("units.filter(isNonTarget).length",context)>=15,'Shutter and Naval Gun are flagged non-targets');
assert.equal(vm.runInContext("replay.events.filter(e=>{const v=unitMap.get(e.unitId);return v&&isNonTarget(v);}).length",context),0,'Non-targets have no destruction events');
assert.equal(vm.runInContext("sideName(units.find(isNonTarget))",context),'Non-target');
{const styles=[],orig=ctx.stroke;ctx.stroke=function(){styles.push(String(ctx.strokeStyle));};
 context.m29=JSON.parse(sample);vm.runInContext("load(m29);time=96;draw();",context);
 assert.ok(styles.some(s=>s.startsWith('rgba(255,64,64')),'Red kill line drawn from attacker to target');
 styles.length=0;vm.runInContext("time=1230;draw();",context);
 assert.ok(!styles.some(s=>s.startsWith('rgba(255,64,64')),'Kill lines fade out after KILL_LINE_SECONDS');ctx.stroke=orig;}
vm.runInContext("load(m29);$('follow').value='dynamic';$('follow').onchange();",context);
for(const t of [10,500,1500]){vm.runInContext(`time=${t};draw();`,context);
 const box=vm.runInContext('cameraTarget().box',context),whole=vm.runInContext('wholeBox()',context);
 assert.ok(box.w>=4000&&box.h>=4000,'Dynamic box has a minimum size');
 assert.ok(box.w<whole.w||box.h<whole.h,'Dynamic box is tighter than the whole mission at t='+t);
 const inside=vm.runInContext('combatPoints().every(p=>{const b=cameraTarget().box;return p[0]>=b.cx-b.w/2-1&&p[0]<=b.cx+b.w/2+1&&p[1]>=b.cy-b.h/2-1&&p[1]<=b.cy+b.h/2+1;})',context);
 assert.ok(inside,'All combat-relevant objects are inside the dynamic frame at t='+t);}
vm.runInContext("$('follow').value='off';$('follow').onchange();",context);
vm.runInContext("load(m29)",context);
{const cats=JSON.parse(vm.runInContext("JSON.stringify(units.reduce((c,u)=>{const k=nameplateCategory(u)||'none';c[k]=(c[k]||0)+1;return c;},{}))",context));
 assert.equal(cats.player,1);assert.ok(cats.wingmen>=1&&cats.enemyUnits>100&&cats.alliedUnits>=1&&cats.namedEnemies>=1,'Nameplate categories populated: '+JSON.stringify(cats));
 for(const id of [24,27,30])assert.equal(vm.runInContext(`nameplateCategory(units.find(u=>u.id===${id}))`,context),'namedAllies','JACKPOT '+id+' is a named ally');
 assert.equal(vm.runInContext("nameplateOn(units.find(u=>u.isPlayer))",context),true);
 assert.equal(vm.runInContext("nameplateOn(units.find(u=>nameplateCategory(u)==='enemyUnits'))",context),false,'Enemy unit plates are off by default');
 elem('np-enemyUnits').onchange({target:{checked:true}});
 assert.equal(vm.runInContext("nameplateOn(units.find(u=>nameplateCategory(u)==='enemyUnits'))",context),true,'Enemy units toggle turns plates on');
 elem('np-enemyUnits').onchange({target:{checked:false}});}
{const fills=[],origFill=ctx.fillRect;ctx.fillRect=function(){fills.push(String(ctx.fillStyle));};
 context.m29=JSON.parse(sample);vm.runInContext("load(m29);",context);
 const mid=vm.runInContext("(()=>{const m=replay.missiles.find(m=>m.t1-m.t0>10);return (m.t0+m.t1)/2;})()",context);
 vm.runInContext(`time=${mid};draw();`,context);assert.ok(fills.includes('#ffd27a'),'Projectiles are on by default');
 setProj(true);fills.length=0;vm.runInContext(`time=${mid};draw();`,context);
 assert.ok(fills.includes('#ffd27a'),'Missile head drawn when the Projectiles button is on');
 setProj(false);fills.length=0;vm.runInContext("draw();",context);assert.ok(!fills.includes('#ffd27a'),'Projectiles button turns them off again');
 ctx.fillRect=origFill;}
{vm.runInContext("load(m29);time=0;follow=undefined;draw();",context);const cv=elem('canvas'),mk=(x,y)=>({button:0,clientX:x,clientY:y,pointerId:1});
 elem('speedSlider').value='0';elem('speedSlider').oninput();if(elem('speed').value!=='1'||elem('speedLabel').textContent!=='1×')throw Error('Speed slider stop 0 must be 1x');elem('speedSlider').value='20';elem('speedSlider').oninput();if(elem('speed').value!=='40')throw Error('Speed slider max must be 40x');elem('speedSlider').value='3';elem('speedSlider').oninput();if(elem('speed').value!=='6')throw Error('Speed slider stop 3 must be 6x');elem('speedSlider').value='10';elem('speedSlider').oninput();elem('capPanelOpen').onclick();elem('capDraw').onclick();
 cv.onpointerdown(mk(200,150));cv.onpointermove(mk(420,260));cv.onpointerup();
 const f=JSON.parse(vm.runInContext("JSON.stringify(frameRect)",context));
 assert.ok(f&&f.x1>f.x0&&Math.abs((f.x1-f.x0)/(f.y1-f.y0)-2)<1e-6,'Freeform drag keeps whatever ratio was drawn (220x110 px = 2:1)');
 vm.runInContext("time=100;",context);elem('capSetStart').onclick();vm.runInContext("time=300;",context);elem('capSetEnd').onclick();
 const cmd=vm.runInContext("capCommand()",context);
 assert.match(cmd,/--from 100\.0 --to 300\.0 --speed 20 --view 3d --frame -?\d+,-?\d+,-?\d+,-?\d+ --yaw 0\.00 --elevation 45\.00/,'command carries range, frame and view');
 assert.match(cmd,/render_video\.mjs \.\\Replay3\.json/,'command names the replay');
 // moving the rectangle keeps its size
 const w0=f.x1-f.x0;cv.onpointerdown(mk(310,205));cv.onpointermove(mk(360,235));cv.onpointerup();
 const g=JSON.parse(vm.runInContext("JSON.stringify(frameRect)",context));assert.ok(Math.abs((g.x1-g.x0)-w0)<1e-6&&g.x0>f.x0,'Dragging inside moves the frame');
 // too-small drag is discarded, clear works
 elem('capClear').onclick();assert.equal(vm.runInContext("frameRect",context),null,'Clear removes the frame');
 // Draw frame must keep the current camera (here: follow selected) instead of resetting to whole mission
 elem('follow').value='selected';vm.runInContext("selected=27;time=500;draw();",context);const yawBefore=vm.runInContext("camera.yaw=0.4;camera.yaw",context);vm.runInContext("draw();",context);
 elem('capDraw').onclick();elem('capDraw').onclick();assert.equal(elem('follow').value,'selected','Draw frame keeps the follow camera');assert.equal(vm.runInContext("camera.yaw",context),yawBefore,'Draw frame keeps the camera angle');
 cv.onpointerdown(mk(300,200));cv.onpointermove(mk(450,330));cv.onpointerup();
 assert.ok(vm.runInContext("frameRect",context),'Frame can be drawn while following a unit');
 assert.match(vm.runInContext("capCommand()",context),/--camera selected --unit 27 .*--frame /,'command carries the follow camera');
 elem('follow').value='0';vm.runInContext("camera.yaw=0;",context);
 elem('capDraw').onclick();vm.runInContext("capStart=null;capEnd=null;",context);
 assert.match(vm.runInContext("capCommand()",context),/--from 0\.0 --to 2068\.0 /,'no markers = whole replay');}
{const sp=v=>{elem('speed').value=v;return vm.runInContext("capSpeedValue()",context);};
 assert.deepEqual([sp('7'),sp('1'),sp('40'),sp('99'),sp('0'),sp('abc'),sp('12.6')],[7,1,40,40,6,6,13],'Capture speed is a whole number from 1 to 40');elem('speed').value='20';}
{const cap=()=>elem('capCmd').value;vm.runInContext("capStart=null;capEnd=null;frameRect=null;",context);elem('capPanelOpen').onclick();if(elem('capPanel').hidden)elem('capPanelOpen').onclick();
 setProj(false);assert.ok(!/--missiles/.test(cap()),'command has no --missiles when off');
 setProj(true);assert.match(cap(),/--missiles/,'Projectiles button updates the capture command');
 elem('np-enemyUnits').onchange({target:{checked:true}});assert.match(cap(),/--plates [^ ]*enemyUnits/,'Nameplate toggle updates the capture command');
 elem('np-enemyUnits').onchange({target:{checked:false}});assert.ok(!/enemyUnits/.test(cap()),'Nameplate toggle off updates the capture command');
 setProj(false);elem('capPanelClose').onclick();}
{vm.runInContext("frameRect=null;frameView=null;camera.yaw=0.5;camera.elevation=0.6;camera.zoom=2;draw();",context);
 const c=vm.runInContext("capCommand()",context);
 assert.match(c,/--yaw 28\.65 --elevation 34\.38 --zoom 2\.000/,'Camera angle and zoom are captured without a frame');
 vm.runInContext("camera.yaw=0;camera.elevation=Math.PI/4;camera.zoom=1;",context);
 assert.match(vm.runInContext("capCommand()",context),/--yaw 0\.00 --elevation 45\.00(?! --zoom)/,'Default zoom is omitted');}
{const cv=elem('canvas'),mk=(x,y)=>({button:0,clientX:x,clientY:y,pointerId:1});vm.runInContext("frameRect=null;frameView=null;camera.zoom=1;draw();",context);
 const wasOn=vm.runInContext("capMode",context);if(!wasOn)elem('capDraw').onclick();
 cv.onpointerdown(mk(200,150));cv.onpointermove(mk(500,300));cv.onpointerup();
 let f=JSON.parse(vm.runInContext("JSON.stringify(frameRect)",context));assert.ok(Math.abs((f.x1-f.x0)/(f.y1-f.y0)-2)<1e-6,'Frames are freeform (300x150 px = 2:1)');
 assert.match(vm.runInContext("capInfoText()",context),/output 800×400/,'Frame renders at its own shape');
 vm.runInContext("frameRect=null;frameView=null;capMode=false;",context);assert.match(vm.runInContext("capInfoText()",context),/800×450 \(16:9\)/,'No frame: default render is 16:9');vm.runInContext("capMode=true;",context);
 elem('capDraw').onclick();vm.runInContext("frameRect=null;frameView=null;",context);}
{ // Units mounted on another unit (AEGIS guns/VLS, carrier parts) get no nameplate; only the parent does.
 context.m2=JSON.parse(fs.readFileSync(path.join(__dirname,'Replay2.json'),'utf8'));vm.runInContext("load(m2);",context);
 const r=JSON.parse(vm.runInContext("JSON.stringify((()=>{const a=units.find(u=>u.recordedLabel==='AEGIS');const kids=units.filter(u=>u.tracks.parent.some(r=>r[1]===a.id));return {parent:nameplateCategory(a),side:sideName(a),kids:kids.map(k=>[k.recordedLabel,nameplateCategory(k),isSubUnit(k)]),parentIsSub:isSubUnit(a)};})())",context));
 assert.ok(r.kids.length>=3&&r.kids.every(k=>k[2]===true&&k[1]===null),'AEGIS sub-units get no nameplate: '+JSON.stringify(r));
 assert.ok(['alliedUnits','enemyUnits','namedAllies','namedEnemies'].includes(r.parent),'AEGIS itself is labelled as a unit: '+JSON.stringify(r));
 assert.equal(vm.runInContext("replay.events.find(e=>e.type==='destroyed'&&e.unitId===18155).attacker.unitId",context),17595,'M26 cruiser kill is credited to REX (the missile whose flight ends at the kill), not the AEGIS missiles that hit earlier');
 assert.equal(vm.runInContext("units.filter(u=>u.iconType==='Air'&&isSubUnit(u)).length",context),0,'Aircraft are never treated as sub-units here');
 vm.runInContext("load(m29);",context);}
{ // Top-left panel buttons, renamed; Projectiles is a pressed-state button
 const tpl=fs.readFileSync(path.join(__dirname,'viewer.template.html'),'utf8');
 const top=tpl.match(/<div class="top-tools">([\s\S]*?)<\/div>/)[1];
 for(const [id,label] of [['selPanelOpen','Unit Info'],['unitPanelOpen','Unit Tracker'],['legendPanelOpen','Legend']])assert.ok(top.includes('id="'+id+'"')&&top.includes('>'+label+'<'),label+' button is in the top-left group');
 const tools=tpl.match(/<div class="view-tools">([\s\S]*?)<\/div><\/div><aside>/)[1];
 assert.ok(!/selPanelOpen|unitPanelOpen|legendPanelOpen/.test(tools),'Panel buttons are no longer in the camera toolbar');
 assert.ok(!/showMissiles|Projectiles/.test(tools),'Projectiles is no longer in the camera toolbar');
 const dp=tpl.match(/<aside>[\s\S]*?<\/aside>/)[0],lg=tpl.match(/id="legendPanel"[\s\S]*?<div class="unit-panel sel-panel"/)[0];
 assert.match(dp,/>Display Settings<\/span>[\s\S]*id="dp-terrain"|>Display Settings<\/span>[\s\S]*id="np-enemyUnits"/,'Display Settings is the side panel');assert.match(dp,/WASD - Pan<br>C - Center/,'The side panel lists the controls');
 assert.doesNotMatch(dp,/title=/,'No tooltips in the side panel');assert.doesNotMatch(dp,/class="legend"/);assert.doesNotMatch(template,/id="events"|Recent destruction events/,'No destruction list');assert.match(top.trim(),/<button id="sideTab"[^>]*>Display Settings<\/button>$/,'The collapsed-panel button is the rightmost');assert.match(lg,/class="legend"[\s\S]*Player[\s\S]*Target outline/,'The legend is a pop-up');
 assert.match(dp,/id="dp-projectiles" checked>Show projectiles/,'Projectiles is a checkbox in Display Settings, checked by default');
 setProj(true);assert.equal(elem('dp-projectiles').checked,true);setProj(false);assert.equal(elem('dp-projectiles').checked,false);}
{ // Clicking a kill in the Unit Tracker jumps 1 s before it AND centers the camera on the target
 vm.runInContext("load(m29);follow=undefined;selected=21;time=2000;lastPanelKey='';draw();",context);elem('follow').value='off';
 const li=elem('unitKillList').children[0];assert.ok(li&&li.onclick,'Unit Tracker kill rows are clickable');
 const ev=JSON.parse(vm.runInContext("JSON.stringify(killsOf(21)[0])",context));li.onclick();
 assert.ok(Math.abs(vm.runInContext("time",context)-Math.max(0,ev.t-1))<1e-9,'Jumps to 1 s before the kill');
 assert.equal(vm.runInContext("centerOn",context),ev.unitId,'Centers on the target (victim)');
 assert.equal(vm.runInContext("cameraTarget().unit.id",context),ev.unitId,'Camera follows the target');
 assert.equal(vm.runInContext("selected",context),ev.unitId,'Clicking a kill selects the victim, like clicking its marker');assert.ok(elem('unitKillList').children.length>0,'The tracker still lists the killer\'s kills (list does not vanish)');assert.equal(vm.runInContext("trackerId",context),21,'The tracker keeps browsing the killer');
 assert.match(vm.runInContext("capCommand()",context),new RegExp('--camera selected --unit '+ev.unitId+' '),'Capture command reproduces the centered camera');
 elem('follow').onchange();assert.equal(vm.runInContext("centerOn",context),null,'Changing the camera mode releases the lock');
 li.onclick();assert.equal(vm.runInContext("centerOn",context),ev.unitId);elem('viewReset').onclick();assert.equal(vm.runInContext("centerOn",context),null,'Reset view releases the lock');}
{ // The Unit Tracker also shows who destroyed the selected unit
 vm.runInContext("load(m29);follow=undefined;",context);elem('follow').value='off';const fate=()=>elem('unitFate').children.map(c=>c.textContent).join('');
 const ev=JSON.parse(vm.runInContext("JSON.stringify(replay.events.find(e=>e.type==='destroyed'&&e.attacker&&e.attacker.weapon==='missile'&&unitMap.has(e.unitId)&&unitMap.has(e.attacker.unitId)))",context));
 vm.runInContext(`selected=${ev.unitId};lastPanelKey='';time=0;draw();`,context);
 assert.ok(!/missile|gun|bomb/.test(fate()),'Weapon type is hidden by default: '+fate());vm.runInContext('showKillSource=true;lastPanelKey="";draw();',context);
 const killer=vm.runInContext(`unitName(unitMap.get(${ev.attacker.unitId}))`,context);
 assert.ok(fate().startsWith('Destroyed ')&&fate().includes(' by '+killer+' (missile'),'Fate line names the killer: '+fate());vm.runInContext('showKillSource=false;lastPanelKey="";',context);
 elem('unitFate').onclick();assert.equal(vm.runInContext("centerOn",context),ev.unitId,'Clicking the fate line centers on the unit');assert.ok(Math.abs(vm.runInContext("time",context)-(ev.t-1))<1e-9);
 elem('follow').onchange();
 vm.runInContext("selected=21;lastPanelKey='';draw();",context);assert.equal(fate(),'','Survivors have no fate line: '+fate());}
{ // Unlabelled parts mounted on another unit (a tank's turret) are not separate targets: no kill markers or kill credit
 context.m1=JSON.parse(fs.readFileSync(path.join(__dirname,'Replay1.json'),'utf8'));
 const raw=context.m1.events.filter(e=>e.type==='destroyed'&&e.unitId===7454).length;assert.equal(raw,1,'fixture: the export has a destroyed event for the TANK #7451 sub-object #7454');
 vm.runInContext("load(m1);",context);
 assert.equal(vm.runInContext("isNonTarget(unitMap.get(7454))",context),true,'Unlabelled sub-object of a TANK is a part');
 assert.equal(vm.runInContext("isNonTarget(unitMap.get(7451))",context),false,'The TANK itself is still a target');
 assert.equal(vm.runInContext("replay.events.filter(e=>e.unitId===7454).length",context),0,'Parts have no destruction events in the viewer');
 vm.runInContext("load(m29);",context);}
{ // Ground vehicles draw as cubes; ships with a recorded heading as pentagons
 vm.runInContext("load(m2);",context);
 const shape=id=>vm.runInContext(`groundShape(unitMap.get(${id}))`,context);
 assert.equal(shape(17651),'ship','AEGIS is a pentagon hull');
 const apc=JSON.parse(vm.runInContext("JSON.stringify(units.filter(u=>u.recordedLabel==='APC').map(u=>groundShape(u)))",context));assert.ok(apc.length&&apc.every(s=>s==='cube'),'APCs are cubes');
 const fills=[];const o=ctx.fill;ctx.fill=function(){fills.push(String(ctx.fillStyle));};
 vm.runInContext("time=10;draw();",context);ctx.fill=o;assert.ok(fills.some(f=>/38$/.test(f)),'cube faces drawn');assert.ok(fills.some(f=>/44$/.test(f)),'pentagonal prism hulls drawn');
 vm.runInContext("load(m29);",context);}
{ // selecting an unspawned unit from the tracker fast-forwards to its spawn; a timeline tick marks the spawn time
 vm.runInContext("load(m29);time=0;",context);
 const info=JSON.parse(vm.runInContext("JSON.stringify((()=>{const u=units.find(u=>spawnTime(u)>20&&!isNonTarget(u)&&unitName(u)&&units.filter(x=>unitName(x)===unitName(u)).length===1);return {id:u.id,name:unitName(u),t:spawnTime(u)};})())",context));
 elem('unitSearch').value=info.name;vm.runInContext('renderSearch()',context);
 for(const li of elem('unitResults').children){li.onclick();if(vm.runInContext('selected',context)===info.id)break;}
 assert.equal(vm.runInContext('selected',context),info.id);
 assert.ok(Math.abs(vm.runInContext('time',context)-info.t)<1e-6,'Selecting an unspawned unit jumps to its spawn time');
 assert.equal(elem('spawnTick').style.display,'block','Spawn tick shown on the timeline');
 vm.runInContext("time=info_t+5;",Object.assign(context,{info_t:info.t}));vm.runInContext("selected=units[0].id;",context);
 elem('unitSearch').value='';vm.runInContext("time=0;load(m29);",context);}
{ // Track component kills: AA guns / SAMs / parts are credited only when the option is on; vehicles always are
 vm.runInContext(`
 const mk=(id,type,code,label,x,extra={})=>Object.assign({id,iconType:type,iconTypeCode:code,recordedLabel:label,isPlayer:id===1,isWingman:false,startTime:0,tracks:{position:[[0,x,200,1000,0],[10,x+50,250,1000,0]],quaternion:[[0,0,0,0,1,0]],state:[[0,id===1?131:67]]}},extra);
 load({schema:'ac8-tactical-replay',schemaVersion:1,source:{file:'compkill-test'},mission:{MissionID:99},duration:10,
  events:[{t:5,type:'destroyed',unitId:2,position:[1,2,3],attacker:{unitId:1,weapon:'missile',confidence:'inferred-high'}},{t:6,type:'destroyed',unitId:3,position:[4,5,6],attacker:{unitId:1,weapon:'gun',confidence:'inferred-high'}}],
  units:[mk(1,'Air',1,'F-16C',0),mk(2,'Ground',5,'TANK',500),mk(3,'Building',6,'AA GUN',900)]});`,context);
 assert.equal(vm.runInContext("killsOf(1).length",context),1,'Only the vehicle kill is credited by default');
 assert.equal(vm.runInContext("replay.events.find(e=>e.unitId===3).attacker",context),null,'AA gun destruction stays unattributed by default');
 const c=elem('dp-compkills');c.checked=true;c.onchange({target:c});
 assert.equal(vm.runInContext("killsOf(1).length",context),2,'Component kill is credited when the option is on');
 const cap=()=>String(vm.runInContext('capCommand()',context));
 assert.match(cap(),/--component-kills/,'Capture command carries --component-kills');
 c.checked=false;c.onchange({target:c});
 assert.equal(vm.runInContext("killsOf(1).length",context),1,'Turning the option off removes the component kill again');
 assert.ok(!/--component-kills/.test(cap()),'No --component-kills flag when off');
 vm.runInContext("load(m29);",context);}{ // Unit Info shows the locked unit too, with distance and relative speed, when a different unit is selected
 vm.runInContext(`
 const lu=(id,x,y,vx,vy,player)=>({id,iconType:'Air',iconTypeCode:1,recordedLabel:player?'F-16C':'F-15C',isPlayer:player,isWingman:false,startTime:0,tracks:{position:[[0,x,y,1000,0],[10,x+vx*10,y+vy*10,1000,0]],quaternion:[[0,0,0,0,1,0]],state:[[0,id===1?131:67]]}});
 load({schema:'ac8-tactical-replay',schemaVersion:1,source:{file:'lock-test'},mission:{MissionID:99},duration:10,events:[],units:[lu(1,0,0,100,0,true),lu(2,3000,4000,-100,0,false)]});
 selected=1;time=2;draw();`,context);
 elem('lockTarget').onclick();
 vm.runInContext("selected=2;time=2;draw();",context);
 const txt=elem('selection').textContent+'\n'+elem('lockedInfo').textContent;assert.match(elem('selection').textContent,/SELECTED/,'Selected block is labelled');assert.ok(!/LOCKED/.test(elem('selection').textContent),'Locked info is in its own block, below the Lock button');
 assert.match(txt,/SELECTED/,'Panel labels the selected unit');assert.match(txt,/LOCKED/,'Panel labels the locked unit');
 assert.match(txt,/Distance 4\.\d\d km|Distance [345],\d{3} m/,'Distance between selected and locked');
 assert.match(txt,/Relative speed 720 km\/h/,'Relative speed is the velocity difference (200 m/s = 720 km/h)');
 assert.equal(elem('clearRow').style.display,'','Clear lock row is offered, at the bottom');
 elem('clearLock').onclick();assert.equal(elem('lockedInfo').style.display,'none','Clearing the lock hides the locked block');assert.ok(!/LOCKED/.test(elem('selection').textContent),'Clearing the lock returns to a single unit');
 vm.runInContext("load(m29);",context);}{ // Unit Tracker clicks behave like marker clicks: they select the unit and open Unit Info (where Lock lives)
 vm.runInContext("load(m29);time=0;",context);
 const info=JSON.parse(vm.runInContext("JSON.stringify((()=>{const k=[...killMap.keys()].find(id=>unitMap.has(id)&&killMap.get(id).some(e=>unitMap.has(e.unitId)&&e.unitId!==id));const e=killMap.get(k).find(e=>unitMap.has(e.unitId));return {killer:k,victim:e.unitId,killerName:unitName(unitMap.get(k))};})())",context));
 elem('selPanelClose').onclick();assert.equal(elem('selPanel').hidden,true,'Unit Info starts closed for this check');
 elem('unitSearch').value='';vm.runInContext('renderSearch()',context);
 let clicked=false;for(const li of elem('unitResults').children){li.onclick();if(vm.runInContext('selected',context)===info.killer){clicked=true;break;}}
 assert.ok(clicked,'A tracker row selects its unit');assert.equal(elem('selPanel').hidden,false,'Picking a unit in the tracker opens Unit Info, like clicking a marker');
 vm.runInContext("selected="+info.killer+";trackerId=null;lastPanelKey='';draw();",context);
 const row=elem('unitKillList').children[0];assert.ok(row,'Killer has kill rows');row.onclick();
 assert.ok(vm.runInContext("unitMap.has(selected)&&killMap.get("+info.killer+").some(e=>e.unitId===selected)",context),'Clicking a kill row selects the victim');
 assert.equal(elem('selPanel').hidden,false,'...and shows it in Unit Info');
 assert.equal(elem('unitName').textContent.split(' · ')[0],info.killerName,'The tracker keeps showing the killer whose kills are being browsed');
 vm.runInContext("trackerId=null;load(m29);",context);}{ // Firing line: drawn from the nose only while the player's trigger is down
 vm.runInContext(`
 load({schema:'ac8-tactical-replay',schemaVersion:1,source:{file:'fire-test'},mission:{MissionID:99},duration:10,events:[],playerFire:{unitId:1,intervals:[[2,4]]},
  units:[{id:1,iconType:'Air',iconTypeCode:1,recordedLabel:'F-16C',isPlayer:true,isWingman:false,startTime:0,tracks:{position:[[0,0,0,1000,0],[10,1000,0,1000,0]],quaternion:[[0,0,0,0,1,0]],state:[[0,131]]}}]});`,context);
 assert.equal(vm.runInContext("firingAt(1)",context),false,'Trigger up before the burst');assert.equal(vm.runInContext("firingAt(3)",context),true,'Trigger down inside the burst');assert.equal(vm.runInContext("firingAt(5)",context),false,'Trigger up after the burst');
 const nose=JSON.parse(vm.runInContext("JSON.stringify(noseDirection(units[0],3))",context));assert.ok(Math.abs(nose[0]-1)<1e-9&&Math.abs(nose[1])<1e-9,'Identity orientation points the nose along +X');
 const strokes=[],origStroke=ctx.stroke;ctx.stroke=function(){strokes.push(String(ctx.strokeStyle));};
 setProj(true);vm.runInContext('time=3;draw();',context);assert.ok(strokes.includes('#ffd84a'),'Firing line drawn while firing with projectiles on');
 strokes.length=0;ctx.strokeStyle='#000';setProj(false);vm.runInContext('time=3;draw();',context);assert.ok(!strokes.includes('#ffd84a'),'Firing line is part of the projectile display: hidden when projectiles are off');
 vm.runInContext('time=5;',context);setProj(true);strokes.length=0;ctx.strokeStyle='#000';vm.runInContext('draw();',context);assert.ok(!strokes.includes('#ffd84a'),'No firing line when the trigger is up');ctx.stroke=origStroke;
 vm.runInContext("load(m29);",context);}{ // Unit Tracker: the player's trigger time; no missile or bomb launch counts
 vm.runInContext(`
 const fu=(id,player)=>({id,iconType:'Air',iconTypeCode:1,recordedLabel:player?'F-16C':'F-15C',isPlayer:player,isWingman:false,startTime:0,tracks:{position:[[0,id*100,0,1000,0],[10,id*100+500,0,1000,0]],quaternion:[[0,0,0,0,1,0]],state:[[0,id===1?131:67]]}});
 load({schema:'ac8-tactical-replay',schemaVersion:1,source:{file:'fired-test'},mission:{MissionID:99},duration:10,events:[],
  playerFire:{unitId:1,intervals:[[1,3],[6,7]]},
  fire:{'2':{m:[2.5,8],b:[[4,5],[9,4]]}},
  units:[fu(1,true),fu(2,false)]});
 selected=2;lastPanelKey='';time=5;draw();`,context);
 let txt=elem('unitFired').textContent;
 assert.equal(txt,'','No launch counts, and nothing for a unit without a trigger');
 vm.runInContext("selected=1;lastPanelKey='';time=6.5;draw();",context);txt=elem('unitFired').textContent;
 assert.ok(!/missile|bomb/i.test(txt),'The player panel has no launch counts either');
 assert.match(txt,/Trigger down: 2\.5 s so far, 3\.0 s in mission/,'The player shows trigger time');
 vm.runInContext("load(m29);",context);}{ // Unit Tracker kill list: timeline by default, swappable to cumulative counts by type or label
 vm.runInContext(`
 const ku=(id,type,code,label,player)=>({id,iconType:type,iconTypeCode:code,recordedLabel:label,isPlayer:!!player,isWingman:false,startTime:0,tracks:{position:[[0,id*200,0,1000,0],[20,id*200+500,0,1000,0]],quaternion:[[0,0,0,0,1,0]],state:[[0,player?131:67]]}});
 const ke=(t,v)=>({t,type:'destroyed',unitId:v,position:[v*200,0,1000],attacker:{unitId:1,weapon:'gun',confidence:'inferred-aim'}});
 load({schema:'ac8-tactical-replay',schemaVersion:1,source:{file:'killview-test'},mission:{MissionID:99},duration:20,
  events:[ke(2,2),ke(4,3),ke(6,4),ke(8,5),ke(10,6)],
  units:[ku(1,'Air',1,'F-16C',true),ku(2,'Air',1,'A-6E'),ku(3,'Air',1,'A-6E'),ku(4,'Air',1,'F-4E'),ku(5,'BuildingParent',9,'DESTROYER'),ku(6,'Ground',5,'TANK')]});
 selected=1;trackerId=null;lastPanelKey='';time=7;draw();`,context);
 const rowsText=()=>[...elem('unitKillList').children].map(li=>li.textContent||[...li.children].map(c=>c.textContent).join(' ')).join(' | ');
 assert.equal(elem('unitKillList').children.length,5,'Timeline is the default: one row per kill');
 const btn=v=>elem('kv-'+v);
 btn('label').onclick();assert.match(rowsText(),/A-6E.*2 \/ 2/,'By label groups A-6E');assert.match(rowsText(),/F-4E.*1 \/ 1/,'...and F-4E');assert.match(rowsText(),/DESTROYER.*0 \/ 1/,'Kills after the clock (8 s and later) show as 0 / X');assert.match(rowsText(),/TANK.*0 \/ 1/,'...for every group');assert.match(rowsText(),/Total.*3 \/ 5/,'Total is so far / in mission');
 btn('type').onclick();assert.match(rowsText(),/Aircraft.*3 \/ 3/,'By type groups the aircraft');
 vm.runInContext('time=11;draw();',context);assert.match(rowsText(),/Naval.*1 \/ 1/,'Naval units appear once their kill is reached');assert.match(rowsText(),/Ground vehicles.*1 \/ 1/,'Ground vehicles appear too');assert.match(rowsText(),/Total.*5 \/ 5/,'Cumulative total grows with the clock');
 btn('label').onclick();vm.runInContext('time=0;lastPanelKey=String();draw();',context);assert.ok(!/No kills yet/.test(rowsText()),'No blank placeholder before the first kill');assert.match(rowsText(),/A-6E.*0 \/ 2/,'Before any kill every group is 0 / X');assert.match(rowsText(),/Total.*0 \/ 5/,'...and so is the total');assert.ok([...elem('unitKillList').children].slice(0,-1).every(li=>!li.onclick),'A row with no kills yet has nothing to jump to');vm.runInContext('selected=2;trackerId=null;lastPanelKey=String();draw();',context);assert.match(rowsText(),/Total.*0 \/ 0/,'A unit with no kills in the mission shows 0 / 0');vm.runInContext('selected=1;lastPanelKey=String();time=11;draw();',context);btn('timeline').onclick();assert.equal(elem('unitKillList').children.length,5,'Swapping back restores the timeline');
 vm.runInContext("load(m29);",context);}{ // Icon type AircraftCarrier is not ships: unlabelled ones are named and counted as structures, a labelled carrier stays a ship
 const r=JSON.parse(vm.runInContext(`(()=>{const mk=(id,label,parent)=>({id,iconType:'AircraftCarrier',iconTypeCode:4,recordedLabel:label,tracks:{position:[[0,0,0,0,0]],parent:parent?[[0,parent]]:[],state:[]}}),bare=mk(990101,null),named=mk(990102,'AIRCRAFT CARRIER'),reactor=mk(990103,'FUSION REACTOR'),child=mk(990104,null,990101);for(const u of [bare,child])unitMap.set(u.id,u);const out={names:[bare,named,child].map(unitName),groups:[bare,named,reactor].map(u=>killGroup(u,'type')),search:['structure','carrier'].map(q=>unitMatches(bare,q))};for(const u of [bare,child]){unitMap.delete(u.id);partCache.delete(u.id);}return JSON.stringify(out);})()`,context));
 assert.deepEqual(r.names,['STRUCTURE','AIRCRAFT CARRIER','STRUCTURE COMPONENT']);
 assert.deepEqual(r.groups,['Structures','Naval','Structures']);
 assert.deepEqual(r.search,[true,false],'Found as a structure, not as a carrier');
 assert.deepEqual(JSON.parse(vm.runInContext(`JSON.stringify([['Naval','SAM'],['Naval','TANK'],['Naval',null],['Naval','BATTLECRUISER'],['BuildingParent','DESTROYER'],['BuildingParent','LCAC']].map(([iconType,recordedLabel])=>killGroup({iconType,recordedLabel,tracks:{}},'type')))`,context)),['Ground vehicles','Ground vehicles','Ground vehicles','Naval','Naval','Naval'],'The Naval icon type is ground vehicles unless the label names a ship; ships and LCACs group as Naval');
 assert.equal(vm.runInContext("groundShape({id:990105,recordedLabel:'LCAC',tracks:{quaternion:[[0,0,0,0,1]]}})",context),'cube','An LCAC keeps the cube marker');vm.runInContext('shapeCache.delete(990105)',context);}
{ // Units at the world origin, or a rounding trace off it, get no marker
 vm.runInContext(`
 const og=(id,p)=>({id,iconType:'AircraftCarrier',iconTypeCode:4,recordedLabel:null,isPlayer:false,isWingman:false,startTime:0,tracks:{position:[[0,...p,0],[10,...p,0]],quaternion:[[0,0,0,0,1,0]],state:[[0,67]]}});
 load({schema:'ac8-tactical-replay',schemaVersion:1,source:{file:'origin-test'},mission:{MissionID:99},duration:10,events:[],units:[og(1,[0,0,0]),og(2,[0,5.8e-13,0]),og(3,[3.5e-9,0,0]),og(4,[300,0,0]),og(5,[0,0,40])]});time=5;draw();`,context);
 assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(markers.map(m=>m.u.id).sort())',context)),[4,5],'Only the units with a real place are drawn');
 vm.runInContext("load(m29);",context);}
{ // 3D orbit in Capture: the command carries --orbit 30, and the renderer turns the camera by footage time
 vm.runInContext("load(m29);follow=undefined;",context);const cap=()=>String(vm.runInContext("capCommand()",context));
 elem('follow').value='player';elem('follow').onchange();
 assert.ok(!/--orbit/.test(cap()),'No --orbit by default');
 const c=elem('cap-orbit');c.checked=true;c.onchange({target:c});assert.match(cap(),/--orbit 30/,'The orbit checkbox adds --orbit 30');
 vm.runInContext("viewMode='2d';",context);assert.ok(!/--orbit/.test(cap()),'No orbit in the top-down view');vm.runInContext("viewMode='3d';",context);
 vm.runInContext("capStart=100;capEnd=190;",context);assert.match(elem('capInfo').textContent+vm.runInContext("capInfoText()",context),/one turn per 30 s of footage/,'The panel explains the orbit');
 c.checked=false;c.onchange({target:c});assert.ok(!/--orbit/.test(cap()),'Unchecking removes it');vm.runInContext("capStart=null;capEnd=null;",context);
 elem('canvas').toDataURL=()=>'data:image/png;base64,';
 vm.runInContext("window.replayApi.setup({view:'3d',speed:10,follow:'player',yaw:0.5,elevation:0.6,orbit:30});",context);
 const yawAt=s=>{vm.runInContext("window.replayApi.frame(100,'png',"+s+")",context);return vm.runInContext("camera.yaw",context);};
 const y0=yawAt(0);assert.ok(Math.abs(y0-0.5)<1e-9,'Footage second 0 keeps the starting yaw');
 assert.ok(Math.abs(yawAt(7.5)-(0.5+Math.PI/2))<1e-9,'A quarter turn after 7.5 s of footage');
 assert.ok(Math.abs(yawAt(30)-(0.5+2*Math.PI))<1e-9,'One full turn after 30 s of footage');
 vm.runInContext("window.replayApi.setup({view:'3d',speed:10,follow:'player',yaw:0.5,elevation:0.6});",context);vm.runInContext("window.replayApi.frame(100,'png',15)",context);assert.ok(Math.abs(vm.runInContext("camera.yaw",context)-0.5)<1e-9,'Without orbit the camera does not turn');
 vm.runInContext("captureMode=false;load(m29);",context);}{const fade=(t,play)=>vm.runInContext("replay.sections=[200];captureMode=false;playing="+play+";time="+t+";cutFade()",context);
 assert.strictEqual(fade(100,true),0,'No fade far from a cut');assert.ok(fade(200,true)>0.99,'Black at the cut while playing');assert.ok(fade(200.5,true)>0&&fade(200.5,true)<1,'Fades back in after the cut');assert.ok(fade(199.5,true)>0,'Fades out before the cut');assert.strictEqual(fade(200,false),0,'No fade when paused on a cut (section jump)');
 vm.runInContext("playing=false;replay.sections=[];",context);}
{ // Hovering a marker shows its name tag even when its label category is off; leaving clears it.
  vm.runInContext("captureMode=false;playing=false;time=Math.min(300,replay.duration/2);draw();",context);
  const m=vm.runInContext("markers.find(m=>!nameplateOn(m.u))||markers[0]",context);
  if(m){const cv=elem('canvas');
    cv.onpointermove({clientX:m.x,clientY:m.y});assert.equal(vm.runInContext('hoverId',context),m.u.id,'Pointer over a marker sets the hover unit');
    cv.onpointermove({clientX:m.x+500,clientY:m.y+500});assert.equal(vm.runInContext('hoverId',context),null,'Pointer away clears the hover unit');
    cv.onpointermove({clientX:m.x,clientY:m.y});cv.onpointerleave();assert.equal(vm.runInContext('hoverId',context),null,'Leaving the canvas clears the hover unit');}
}
{ // Smart unit scaling: each axis of a parent's marker is fitted to the box holding the parent and its components, never smaller than the normal marker.
  vm.runInContext("showComponents=true;smartScale=true",context);
  const found=vm.runInContext("(()=>{for(const [id] of partsOf){const u=unitMap.get(id),b=u&&partSpan(u);if(b&&Math.max(...b.hi.map((h,i)=>h-b.lo[i]))>5)return {id};}return null;})()",context);
  if(found){
    const at=ppm=>JSON.stringify(vm.runInContext(`scaleToParts(unitMap.get(${found.id}),0,${ppm})`,context)),big=JSON.parse(at(50));
    assert.ok(big.every(([a])=>a>=1)&&big.some(([a])=>a>1),'Zoomed in, a vehicle with spread-out components is stretched: '+at(50));
    assert.equal(at(0.0001),'[[1,0],[1,0],[1,0]]','Zoomed out the marker keeps its normal size');
    vm.runInContext("showComponents=false",context);assert.equal(at(50),JSON.stringify(big),'Hiding the component markers does not change the fit');vm.runInContext("showComponents=true",context);
    vm.runInContext("smartScale=false",context);assert.equal(at(50),'[[1,0],[1,0],[1,0]]','No fit when Smart unit scaling is off');vm.runInContext("smartScale=true",context);
    assert.equal(JSON.stringify(vm.runInContext(`partSpan(unitMap.get(${found.id}))`,context)),JSON.stringify(vm.runInContext(`partSpan(unitMap.get(${found.id}))`,context)),'The span is static');
  }
}
{ // Picking a unit in the Unit Tracker list switches Follow pilot to Follow selected (and leaves other camera modes alone).
  const pick=()=>{elem('unitSearch').value='';vm.runInContext("renderSearch()",context);const li=elem('unitResults').children[0];li.onclick();};
  elem('follow').value='player';pick();assert.equal(elem('follow').value,'selected','Tracker pick switches Follow pilot to Follow selected');
  elem('follow').value='off';pick();assert.equal(elem('follow').value,'off','Other camera modes are left alone');
  elem('follow').value='player';
}
{ // Ships keep a minimum width of 20% of their length even when every component lies along the hull.
  const r=JSON.parse(vm.runInContext("(()=>{units.push({id:-9002,recordedLabel:'LAND AEGIS',tracks:{position:[[0,0,0,0,0]],quaternion:[[0,0,0,0.01,0.99995,0]],state:[]},startTime:0,iconType:'BuildingParent',iconTypeCode:5});const u=units.at(-1);partsOf.set(u.id,[{tracks:{position:[[0,200,0,0,0]]}},{tracks:{position:[[0,-200,0,0,0]]}}]);spanCache.delete(u.id);smartScale=true;shapeCache.delete(u.id);const r=scaleToParts(u,0,1);const s=groundShape(u);partsOf.delete(u.id);units.pop();return JSON.stringify({r,s});})()",context));
  assert.equal(r.s,'ship');const len=r.r[0][0]*26,wid=r.r[1][0]*10;assert.ok(wid>=0.2*len-1e-6,'Ship width is at least 20% of its length: '+wid+' vs '+len);
}
{ // A one-sided component layout (all behind and either side of the origin) must move the marker box, not just stretch it symmetrically.
  vm.runInContext("units.push({id:-9001,tracks:{position:[[0,0,0,0,0]],quaternion:[[0,0,0,0,1,0]],state:[]},startTime:0,iconType:'Air',iconTypeCode:1})",context);
  const fit=JSON.parse(vm.runInContext("(()=>{const u=units.at(-1);partsOf.set(u.id,[{tracks:{position:[[0,-129,55,16,0]]}}]);spanCache.delete(u.id);smartScale=true;const r=scaleToParts(u,0,1);partsOf.delete(u.id);units.pop();return JSON.stringify(r);})()",context));
  const x=fit[0],noseX=10*x[0]+x[1],tailX=-6*x[0]+x[1];
  assert.ok(Math.abs(tailX+129)<1e-6&&Math.abs(noseX-129)<1e-6,'An aircraft marker is centred on the unit and reaches its furthest component each way: nose '+noseX+' tail '+tailX);
}
{ // H hides and shows the interface and changes nothing else; typing an h or a browser shortcut is left alone.
  const key=(extra={})=>{let used=false;context.document.onkeydown({key:'h',preventDefault(){used=true;},...extra});return used;};
  vm.runInContext('playing=false',context);
  assert.ok(key());assert.equal(vm.runInContext('uiHidden',context),true);assert.equal(vm.runInContext('playing',context),false,'H alone does not start playback');
  assert.ok(key({key:'H',target:{tagName:'INPUT',type:'range'}}));assert.equal(vm.runInContext('uiHidden',context),false);
  for(const ignored of [{target:{tagName:'INPUT',type:'search'}},{target:{tagName:'TEXTAREA'}},{ctrlKey:true},{metaKey:true},{altKey:true},{repeat:true},{key:'j'}])assert.ok(!key(ignored),'Ignored: '+JSON.stringify(ignored));
  assert.equal(vm.runInContext('uiHidden',context),false);
  vm.runInContext("viewMode='3d';camera.yaw=1;time=replay.duration-0.01;playing=true;last=0;frame(1000)",context);
  assert.equal(vm.runInContext('playing',context),false,'Without hideui, playback stops at the end');assert.equal(vm.runInContext('camera.yaw',context),1,'Without hideui, the camera does not orbit');
}
{ // ?hideui: starts hidden and fully zoomed out, plays by itself, circles the camera while playing and starts over at the end. ?hideui=0 is off.
  const open=search=>{const own=new Map(),classes=new Set(),el=id=>{if(!own.has(id))own.set(id,{textContent:'',value:id==='speed'?'6':'0',files:[],children:[],style:{},setAttribute(){},replaceChildren(...kids){this.children=kids;},getBoundingClientRect(){return {width:1000,height:650,left:0,top:0};},getContext(){return ctx;}});return own.get(id);};
    el('sample').textContent=sample;
    const page=vm.createContext({document:{getElementById:el,createElement:()=>({textContent:'',style:{},replaceChildren(...k){this.children=k;}}),body:{classList:{toggle:(name,on)=>{if(on)classes.add(name);else classes.delete(name);}}}},location:{search,protocol:'file:'},URLSearchParams,devicePixelRatio:1,window:{},requestAnimationFrame(){},console});
    vm.runInContext(code,page);return {run:s=>vm.runInContext(s,page),classes,page};};
  for(const off of ['','?hideui=0','?hideui=false','?other=1']){const p=open(off);assert.equal(p.run('playing'),false,'Off for '+off);assert.equal(p.classes.has('hideui'),false);}
  assert.equal(open('?hideui=1').run('HIDEUI'),true);
  const p=open('?hideui');
  assert.ok(p.classes.has('hideui'),'Interface starts hidden');assert.equal(p.run('playing'),true,'Playback starts by itself');assert.equal(p.run('camera.zoom'),0.2,'Starts fully zoomed out');assert.equal(open('').run('camera.zoom'),1,'Normal zoom without hideui');
  p.run('canvas.onwheel({preventDefault(){},deltaY:10000})');assert.equal(p.run('camera.zoom'),0.2,'0.2 is the wheel limit');
  p.run("viewMode='3d';camera.yaw=0;frame(1000);frame(1100)");
  assert.ok(p.run('time')>1,'Time advances');assert.ok(Math.abs(p.run('camera.yaw')-2*(2*Math.PI*0.1/30))<1e-9,'One turn per 30 s: '+p.run('camera.yaw'));
  p.run('time=replay.duration-0.01;frame(1200)');assert.equal(p.run('time'),0,'Starts over at the end');assert.equal(p.run('playing'),true);
  const yaw=()=>p.run('camera.yaw');let before=yaw();
  p.run("viewMode='2d';frame(1300)");assert.equal(yaw(),before,'No orbit in top-down view');
  p.run("viewMode='3d';drag={x:0,y:0,yaw:0,elevation:1};frame(1400)");assert.equal(yaw(),before,'No orbit while dragging');
  p.run("drag=null;playing=false;frame(1500)");assert.equal(yaw(),before,'No orbit while paused');
  p.page.document.onkeydown({key:'h',preventDefault(){}});assert.equal(p.classes.has('hideui'),false,'H shows the interface again');
  p.run('load(JSON.parse($(\'sample\').textContent))');assert.equal(p.run('playing'),true,'A newly loaded replay also plays by itself');
}
{ // Wallpaper Engine export: the saved view comes back in a page flagged standalone + hidden, and the frame limit is obeyed.
  const make=(flags,settings,search='')=>{const own=new Map(),classes=new Set(),el=id=>{if(!own.has(id))own.set(id,{textContent:'',value:id==='speed'?'6':'0',files:[],children:[],style:{},options:[{textContent:'Embedded sample'}],setAttribute(){},replaceChildren(...kids){this.children=kids;},getBoundingClientRect(){return {width:1000,height:650,left:0,top:0};},getContext(){return ctx;},showModal(){},close(){}});return own.get(id);};
    el('sample').textContent=sample;el('viewSettings').textContent=settings;
    const page=vm.createContext({document:{getElementById:el,createElement:()=>({textContent:'',style:{},replaceChildren(...k){this.children=k;}}),documentElement:{dataset:flags},body:{classList:{toggle:(name,on)=>{if(on)classes.add(name);else classes.delete(name);}}}},location:{search,protocol:'file:'},URLSearchParams,devicePixelRatio:1,window:{},requestAnimationFrame(){},console});
    vm.runInContext(code,page);return {run:s=>vm.runInContext(s,page),classes,el,page};};
  const first=make({},'');
  assert.equal(first.run('replaySource'),sample,'The loaded replay text is kept for export');assert.equal(first.el('replaySelect').options[0].textContent,'Embedded sample');
  first.run("setProjectiles(false);setComponents(false);showUnlabeledChildren=true;NAMEPLATES.enemyUnits=true;selected=804;lock={target:801};$('follow').value='target';camera.yaw=1.5;camera.elevation=0.6;camera.zoom=2;$('speedSlider').value='10'");
  const saved=first.run('JSON.stringify(viewSettings())');
  const out=make({standalone:'',hideui:''},saved);
  assert.ok(out.classes.has('hideui'),'The flag hides the interface without an address option');assert.equal(out.run('playing'),true);assert.equal(out.run('camera.zoom'),0.2);
  assert.deepEqual(JSON.parse(out.run("JSON.stringify([missileToggle,showComponents,showUnlabeledChildren,NAMEPLATES.enemyUnits,selected,lock,$('follow').value,camera.yaw,camera.elevation,$('speed').value])")),[false,false,true,true,804,{target:801},'target',1.5,0.6,'20']);
  assert.match(out.el('replaySelect').options[0].textContent,/^M\d+ · /);
  const shown=make({standalone:'',hideui:''},saved,'?hideui=0');assert.equal(shown.classes.has('hideui'),false,'The address overrides the flag');assert.equal(shown.run('camera.zoom'),2,'Saved zoom applies when not hidden');
  // 30 fps limit on a 60 Hz screen: half the callbacks draw, and replay time still advances in real time.
  out.run("var drawn=0,realDraw=draw;draw=()=>{drawn++;realDraw();};window.wallpaperPropertyListener.applyGeneralProperties({fps:30});time=0;last=1000;fpsSeen=1000;fpsBank=0;for(let i=1;i<=60;i++)frame(1000+i*1000/60);");
  assert.ok(Math.abs(out.run('drawn')-30)<=1,'Draws at the limit: '+out.run('drawn'));assert.ok(Math.abs(out.run('time')-20)<0.8,'One second at 20× is 20 s of replay: '+out.run('time'));
}
{ // The Export panel switches between its two choices; the drawn-frame mode ends with the video one.
  vm.runInContext("$('capPanel').hidden=false;capMode=true;setExportKind('wallpaper')",context);
  assert.equal(elem('expVideo').hidden,true);assert.equal(elem('expWallpaper').hidden,false);assert.equal(vm.runInContext('capMode',context),false);
  vm.runInContext("setExportKind('video')",context);assert.equal(elem('expVideo').hidden,false);assert.equal(elem('expWallpaper').hidden,true);
  vm.runInContext("$('capPanelClose').onclick()",context);assert.equal(elem('capPanel').hidden,true);
}
{ // optional terrain: drawn only for a listed mission
  let fills=0;const orig=ctx.fill;ctx.fill=rule=>{if(rule==='evenodd')fills++;};
  vm.runInContext('localTerrain={missions:{[replay.mission.MissionID]:{rings:[[[0,0],[500,0],[500,500]]]}}};draw()',context);assert.equal(fills,1,'Terrain is on by default: a listed mission draws its land');assert.equal(elem('terrainRows').hidden,false,'Controls show once a layer is loaded');
  assert.match(template,/id="dp-terrain" checked>/,'The checkbox starts ticked to match');assert.doesNotMatch(template,/id="dp-contours" checked/,'Contour lines start unticked');
  elem('dp-terrain').onchange({target:{checked:false}});elem('dp-contours').onchange({target:{checked:true}});assert.equal(fills,1,'Contour lines alone fill nothing');
  elem('dp-terrain').onchange({target:{checked:true}});assert.equal(fills,2,'Ticking terrain draws the land again');
  vm.runInContext('localTerrain={missions:{999:{rings:[[[0,0],[500,0],[500,500]]]}}};draw()',context);assert.equal(fills,2,'Another mission draws no land');
  vm.runInContext('localTerrain=null;draw()',context);assert.equal(fills,2,'No layer, no land');assert.equal(elem('terrainRows').hidden,true);ctx.fill=orig;
  // a mission with a height grid: nothing breaks without WebGL, and with it the surface is copied onto the view once per draw
  const hill='{missions:{[replay.mission.MissionID]:{mesh:{size:2,x0:0,y0:0,step:500,low:0,high:100,heights:\'AABkAAAAZAA=\'}}}}';
  let copies=0;const was=ctx.drawImage;ctx.drawImage=()=>{copies++;};context.atob=text=>Buffer.from(text,'base64').toString('binary');
  vm.runInContext('localTerrain='+hill+';draw()',context);assert.equal(copies,0,'No WebGL, no surface');
  vm.runInContext("terrainGL={cv:{},gl:new Proxy({},{get:()=>()=>0}),program:0,meshes:new Map()};draw()",context);assert.equal(copies,1,'The surface is drawn');
  assert.deepEqual(Array.from(vm.runInContext('terrainVertices(localTerrain.missions[replay.mission.MissionID].mesh).v.filter((v,i)=>i%6===2)',context)),[0,100,0,100],'Heights decode');
  assert.equal(vm.runInContext('drawLocalTerrain(()=>[0,0],10,10)===localTerrain.missions[replay.mission.MissionID].mesh',context),true,'The drawn surface is handed to the altitude lines');
  const slope="{size:2,x0:0,y0:0,step:10,heights:'AABkAAAAyAA='}";/* corners 0, 100, 0, 200 */
  assert.deepEqual([[0,0],[10,0],[10,10],[2,3],[8,6],[-1,0],[11,0]].map(([x,y])=>Math.round(vm.runInContext(`groundAt(${slope},${x},${y})`,context))),[0,100,200,20,120,0,0],'Ground height follows the drawn triangles, 0 off the grid');
  assert.deepEqual(['false','true'].map(sea=>vm.runInContext(`groundAt({size:2,x0:0,y0:0,step:10,sea:${sea},heights:'nP8AAAAAAAA='},0,0)`,context)),[-100,0],'Open sea is at 0');
  assert.equal(vm.runInContext("terrainVertices({size:2,x0:0,y0:0,step:1,low:0,high:1,sea:true,heights:'AAAAAAAAAAA='}).index.length",context),0,'Open sea has no surface');
  assert.equal(vm.runInContext("terrainVertices({size:2,x0:0,y0:0,step:1,low:0,high:100,sea:true,heights:'AABkAAAAZAA='}).index.length",context),6,'A coast does');
  assert.equal(vm.runInContext("terrainVertices({size:2,x0:0,y0:0,step:1,low:0,high:100,sea:true,heights:'AAAAAAAAZAA='}).index.length",context),6,'A cell with any land is kept whole, for the shore to trim');
  { // the shore picture: cut 0.5 m above the water, then corners rounded
    const grid=rows=>JSON.stringify({cols:rows[0].length,rows:rows.length,x0:0,y0:0,step:100,low:0,high:100,sea:true,heights:Buffer.from(Int16Array.from(rows.flat()).buffer).toString('base64')});
    const field=(rows,scale=4)=>{const f=JSON.parse(vm.runInContext(`JSON.stringify((f=>({width:f.width,height:f.height,data:Array.from(f.data)}))(coastField(${grid(rows)},${scale})))`,context));return {...f,at:(u,v)=>f.data[v*f.width+u]};};
    const shore=field(Array(5).fill([0,0,10,10,10])),across=Array.from({length:shore.width},(_,u)=>shore.at(u,8));
    assert.deepEqual([shore.width,shore.height],[17,17],'Four points per cell');
    assert.deepEqual([across[0],across[16]],[0,255],'Plainly water and plainly land away from the shore');
    assert.ok(across[4]<128&&across[5]>127,'The shore sits just past the last water point, where the surface passes 0.5 m: '+across.slice(3,8));
    assert.ok(across.every((value,u)=>!u||value>=across[u-1]),'Rising steadily from water to land');
    assert.ok(field([[0,0],[0,0]]).data.every(value=>value===0));assert.ok(field([[5,5],[5,5]]).data.every(value=>value===255));
    // a square block of land: its outer corner is trimmed more than the middle of a side
    const block=field([0,1,2,3,4,5].map(j=>[0,1,2,3,4,5].map(i=>i>2&&j>2?100:0))),edge=block.width-1;
    assert.ok(block.at(9,9)<block.at(9,edge),'Corners are rounded: '+[block.at(9,9),block.at(9,edge)]);
  }
  assert.equal(vm.runInContext("terrainVertices({cols:3,rows:2,x0:0,y0:0,step:1,low:0,high:100,heights:'AQACAAMABAAFAAYA'}).index.length",context),12,'A 3 by 2 grid is four triangles');
  assert.deepEqual(Array.from(vm.runInContext("terrainVertices({cols:3,rows:2,x0:10,y0:20,step:5,low:0,high:100,heights:'AQACAAMABAAFAAYA'}).v.slice(24,27)",context)),[15,25,5],'Rows follow columns');
  const before=copies;vm.runInContext("localTerrain={missions:{[replay.mission.MissionID]:{mesh:{size:2,x0:0,y0:0,step:500,low:0,high:100,sea:true,heights:'AABkAAAAZAA='}}}};draw()",context);assert.equal(copies,before+1,'A coast is drawn with its shore picture');assert.equal(vm.runInContext('[...terrainGL.meshes.values()].pop().coast.scale',context),4);
  ctx.drawImage=was;delete context.atob;vm.runInContext('localTerrain=null;terrainGL=null;showTerrain=showContours=false',context);
  assert.equal(vm.runInContext('JSON.stringify([terrainTint(0),terrainTint(1)])',context),'[[5,16,40],[78,138,205]]');
  // the stock file's address and the page's security policy are set separately, so check they agree
  const own='https://viewer.invalid',origin=new URL(vm.runInContext('STOCK_TERRAIN',context),own+'/').origin,allowed=template.match(/connect-src ([^;"]*)/)[1].split(' ');
  assert.ok(allowed.includes(origin===own?"'self'":origin),'connect-src allows the stock terrain: '+origin);
}
{ // terrain files, stock and opened: checked before use; the opened one wins, and opening it requests nothing
  const run=code=>vm.runInContext(code,context),refused=text=>{context.bad=JSON.parse(text);assert.throws(()=>run('checkTerrain(bad)'),undefined,text);},grid={size:2,x0:0,y0:0,step:500,low:0,high:100,heights:'AABkAAAAZAA='};
  for(const text of ['null','[]','{}','{"missions":{}}','{"missions":{"7":{}}}','{"missions":{"7":{"rings":[[[0,"a"]]]}}}','{"missions":{"7":{"rings":5}}}'])refused(text);
  for(const change of [{size:3},{size:4096},{step:0},{low:null},{heights:'AAAA'},{heights:'!!!!!!!!!!!='},{interval:'x'}])refused(JSON.stringify({missions:{7:{mesh:{...grid,...change}}}}));
  context.good={missions:{7:{mesh:grid},29:{rings:[[[0,0],[1,0],[1,1]]]}}};assert.equal(run('checkTerrain(good)===good'),true);
  const open=(name,text)=>{context.picked={name,text:async()=>text};return run('openTerrain(picked)');};
  var openedTerrainChecks=(async()=>{
    const stock=run('STOCK_TERRAIN'),asked=[],load=reply=>{context.fetch=async url=>{asked.push(url);return reply();};return run('loadTerrain()');};
    run('localTerrain=null;showTerrain=showContours=false');
    await load(()=>{throw new TypeError('blocked');});await load(()=>({ok:false}));await load(()=>({ok:true,json:async()=>({missions:{7:{}}})}));
    assert.equal(run('localTerrain'),null,'A blocked, missing or malformed stock file shows nothing');
    await load(()=>({ok:true,json:async()=>({missions:{27:{rings:[]},29:{rings:[]}}})}));
    assert.deepEqual(asked,[stock,stock,stock,stock],'Only the stock file is requested');assert.deepEqual(Object.keys(run('localTerrain.missions')),['27','29'],'A good stock file is used');
    asked.length=0;
    await open('mine.json','﻿'+JSON.stringify(context.good));
    assert.deepEqual(Object.keys(run('localTerrain.missions')),['7','27','29']);assert.equal(run('localTerrain.missions[29].rings.length'),1,'The opened file wins');
    assert.equal(run('showTerrain'),true,'Opening a file shows it');assert.match(elem('terrainStatus').textContent,/mine\.json: terrain for 2 missions/);
    await open('broken.json','not json');assert.match(elem('terrainStatus').textContent,/broken\.json was not opened: it is not a JSON file/);
    await open('short.json','{"missions":{"7":{}}}');assert.match(elem('terrainStatus').textContent,/was not opened: the entry for Mission ID 7/);
    assert.equal(run('localTerrain.missions[29].rings.length'),1,'A refused file changes nothing');assert.deepEqual(asked,[],'Nothing is requested');
    delete context.fetch;run('terrainLayers.shipped=terrainLayers.opened=null;localTerrain=null;showTerrain=false');
  })();
}
{ // very large aircraft are drawn by their wings: tip, tail, tip, taken from parts and parts mounted on parts
  const wing=kind=>JSON.parse(vm.runInContext(`(()=>{const at=(id,x,y)=>({id,tracks:{position:[[0,x,y,0,0]]}}),u={id:9000081,iconType:'${kind}',tracks:{position:[[0,0,0,0,0]],quaternion:[[0,0,0,0,1,0]]}};
    partsOf.set(u.id,[at(9000082,-150,0),at(9000083,0,-60),at(9000084,0,60)]);partsOf.set(9000083,[at(9000085,40,-200)]);partsOf.set(9000084,[at(9000086,40,200)]);wingCache.delete(u.id);const shape=wingShape(u);for(const id of [u.id,9000083,9000084])partsOf.delete(id);wingCache.delete(u.id);return JSON.stringify(shape);})()`,context));
  assert.deepEqual(wing('Air'),[[-150,-200,0],[40,0,0],[-150,200,0]],'Points forward: span from the outermost nested parts, nose the foremost, ends as far back as the rearmost');
  assert.equal(wing('Naval'),null,'Only aircraft');
  assert.equal(vm.runInContext("(()=>{const u={id:9000087,iconType:'Air',tracks:{position:[[0,0,0,0,0]],quaternion:[[0,0,0,0,1,0]]}};partsOf.set(u.id,[{id:9000088,tracks:{position:[[0,0,-17,0,0]]}},{id:9000089,tracks:{position:[[0,0,17,0,0]]}}]);const shape=wingShape(u);partsOf.delete(u.id);wingCache.delete(u.id);return shape;})()",context),null,'An ordinary aircraft keeps its dorito');
}
{ // altitude lines: aircraft only, not their components or surface units
  const shows=unit=>vm.runInContext('showsAltitude('+unit+')',context);
  assert.equal(shows("{iconType:'Air',tracks:{}}"),true);assert.equal(shows("{iconType:'AirParent',recordedLabel:'V-22',tracks:{}}"),true);
  for(const kind of ['Ground','Naval','Building','BuildingParent'])assert.equal(shows("{iconType:'"+kind+"',recordedLabel:'X',tracks:{}}"),false,kind+' has no altitude line');
  vm.runInContext("unitMap.set(9000071,{id:9000071,iconType:'Air',tracks:{}})",context);
  assert.equal(shows("{component:true,iconType:'Air',recordedLabel:'AA GUN',tracks:{parent:[[0,9000071]]}}"),false,'A component of an aircraft has none');
  assert.equal(shows("{id:9000073,iconType:'Air',tracks:{parent:[[0,9000071]]}}"),false,'Nor does an unlabeled part mounted on one');
  vm.runInContext('unitMap.delete(9000071)',context);
}
{ // Whole mission view zooms toward the pointer: the ground point under it stays where it was
  const run=code=>vm.runInContext(code,context),cv=elem('canvas');
  run("$('follow').value='off';centerOn=null;captureFrame=null;captureSize=null;captureMode=false;viewMode='2d';updateView();draw()");
  const under=()=>JSON.parse(run('(()=>{const p=cameraTarget().position;return JSON.stringify([p[0]+(800-500)/lastView.scale,p[1]+(150-325)/lastView.scale])})()'));
  const before=under();cv.onwheel({preventDefault(){},deltaY:-700,clientX:800,clientY:150});const after=under();
  assert.ok(run('camera.zoom')>1.9,'The wheel still zooms');assert.ok(Math.hypot(after[0]-before[0],after[1]-before[1])<1e-6*Math.max(1,Math.hypot(...before)),'The point under the pointer stays put');
  assert.ok(Math.hypot(...JSON.parse(run('JSON.stringify(camera.pan)')))>1,'The view centre moved');assert.match(run('capCommand()'),/--zoom [0-9.]+ --pan -?\d+,-?\d+/,'A render keeps the centre');
  run("$('viewReset').onclick()");assert.equal(run('JSON.stringify(camera.pan)'),'[0,0]','Reset view recentres');assert.doesNotMatch(run('capCommand()'),/--pan/);
  run("$('follow').value='player';draw()");cv.onwheel({preventDefault(){},deltaY:-300,clientX:800,clientY:150});assert.equal(run('JSON.stringify(camera.pan)'),'[0,0]','Follow modes stay on their unit');
}
{ // WASD pans along the screen; C centres on the pointer without zooming
  const run=code=>vm.runInContext(code,context),cv=elem('canvas'),pan=()=>JSON.parse(run('JSON.stringify(camera.pan)'));
  const press=(code,extra={})=>context.document.onkeydown({code,key:code.slice(-1).toLowerCase(),preventDefault(){},...extra});
  run("$('follow').value='off';centerOn=null;captureMode=false;captureFrame=null;captureSize=null;playing=false;viewMode='2d';updateView();heldPan.clear();last=1000;draw()");
  press('KeyD');run('frame(1100)');context.document.onkeyup({code:'KeyD'});assert.ok(pan()[0]>0&&Math.abs(pan()[1])<1e-9,'D pans right');run('frame(1200)');const held=pan();run('frame(1300)');assert.deepEqual(pan(),held,'Releasing the key stops');
  run('updateView()');press('KeyW');run('frame(1400)');context.document.onkeyup({code:'KeyW'});assert.ok(pan()[1]<0&&Math.abs(pan()[0])<1e-9,'W pans up the screen');
  run('camera.yaw=Math.PI/2;camera.pan=[0,0];draw()');press('KeyD');run('frame(1500)');context.document.onkeyup({code:'KeyD'});assert.ok(pan()[1]<0&&Math.abs(pan()[0])<1e-6,'Panning follows the turned view');
  run('updateView();camera.zoom=3;draw()');const at=JSON.parse(run('(()=>{const p=cameraTarget().position;return JSON.stringify([p[0]+(700-500)/lastView.scale,p[1]+(200-325)/lastView.scale])})()'));
  cv.onpointermove({clientX:700,clientY:200});press('KeyC');const now=JSON.parse(run('JSON.stringify(cameraTarget().position)'));
  assert.ok(Math.hypot(now[0]-at[0],now[1]-at[1])<1e-6*Math.max(1,Math.hypot(...at)),'C centres on the point under the mouse');assert.equal(run('camera.zoom'),3,'without zooming');
  cv.onpointerleave();const kept=pan();press('KeyC');assert.deepEqual(pan(),kept,'No pointer, no move');
  run('camera.pan=[0,0]');press('KeyA',{target:{tagName:'INPUT',type:'search'}});press('KeyA',{ctrlKey:true});assert.equal(run('heldPan.size'),0,'Ignored while typing or with Ctrl');
  run("$('follow').value='player';updateView();draw()");const unit=JSON.parse(run('JSON.stringify(cameraTarget().position)'));run('camera.pan=[250,0]');
  assert.equal(JSON.parse(run('JSON.stringify(cameraTarget().position)'))[0],unit[0]+250,'A follow mode keeps following, offset');assert.match(run('capCommand()'),/--pan 250,0/);run("$('viewReset').onclick()");assert.deepEqual(pan(),[0,0]);
}
{ // The estimated ESM volume appears only while Magnolia is alive; the toggle and exports agree.
  context.esmTestDoc=JSON.parse(fs.readFileSync(path.join(__dirname,'Replay3.json'),'utf8'));
  const run=code=>vm.runInContext(code,context),originalStroke=ctx.stroke;let esmStrokes=0;
  ctx.stroke=function(){if(ctx.strokeStyle==='rgba(103,232,190,0.6)')esmStrokes++;};
  run("load(esmTestDoc);viewMode='3d';setEsmSupport(true);time=1450;draw()");
  assert.ok(esmStrokes>=6,'Draw both cylinders while their sources are alive');
  assert.deepEqual(JSON.parse(run('JSON.stringify(esmSources.map(u=>u.id))')),[10086,10101],'Both E-767s receive support cylinders');
  assert.equal(elem('dp-esm').disabled,false);
  assert.equal(elem('esmOption').hidden,false,'Show the ESM option in M28');
  esmStrokes=0;run('time=1320;draw()');assert.equal(esmStrokes,0,'No support before spawn');
  esmStrokes=0;run('time=1666.535;draw()');assert.equal(esmStrokes,0,'No support after destruction');
  esmStrokes=0;run("time=1450;viewMode='2d';draw()");assert.equal(esmStrokes,2,'Top down shows both horizontal circles');
  esmStrokes=0;elem('dp-esm').onchange({target:{checked:false}});assert.equal(esmStrokes,0);
  assert.equal(run('viewSettings().esm'),false);assert.match(run('capCommand()'),/--no-esm/);
  run('const esmSaved=saveViewState();setEsmSupport(true);restoreViewState(esmSaved)');assert.equal(run('showEsm'),false);
  context.document.getElementById('viewSettings').textContent=JSON.stringify(JSON.parse(run('JSON.stringify(viewSettings())')));
  run('setEsmSupport(true);applyViewSettings()');assert.equal(run('showEsm'),false,'Wallpaper settings preserve the toggle');
  run("load({...esmTestDoc,mission:{MissionID:2}});setEsmSupport(true);time=1450;draw()");
  assert.equal(elem('dp-esm').disabled,true);assert.equal(run('esmSources.length'),0,'Do not retain the previous replay sources');
  assert.equal(elem('esmOption').hidden,true,'Hide the entire ESM option outside supported missions');
  context.esmM21Doc=JSON.parse(fs.readFileSync(path.join(__dirname,'Replay5.json'),'utf8'));run('load(esmM21Doc)');
  assert.deepEqual(JSON.parse(run('JSON.stringify(esmSources.map(u=>u.id))')),[1691,1701]);assert.equal(elem('esmOption').hidden,false,'Show the ESM option in M21');
  esmStrokes=0;run("viewMode='2d';time=865;draw()");assert.equal(esmStrokes,1,'The second M21 cylinder persists after the first source leaves');
  assert.doesNotMatch(template,/Estimated horizontal range\. Cylinder height is illustrative\./,'No ESM subtext');
  ctx.stroke=originalStroke;
}
const result={status:'passed',method:'Node DOM/canvas simulation',checks:['sample loads','play/pause changes clock','scrub updates events','reset restores start','another exported recording loads','altitude and corrected Y projection','top-down toggle','orbit and zoom','target ID selection and designation changes','pilot centered throughout playback and zoom','formation separation','selected aircraft follow and whole-mission release'],note:'Browser rendering not visually verified; local-file navigation was blocked by browser policy.'};
openedTerrainChecks.then(()=>{fs.writeFileSync(path.join(__dirname,'viewer-validation.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));},err=>{console.error(err);process.exit(1);});
