'use strict';
const $ = id => document.getElementById(id);
const sample = [['P1',0,8,300,false],['P2',0,4,200,true],['P3',1,10,400,false],['P4',2,3,200,true],['P5',3,5,300,false]];
const heavy = [['P1',0,20,200,false],['P2',0,15,200,false],['P3',0,2,200,true],['P4',1,3,200,true],['P5',2,10,200,false]];
const palette=['#c4b5fd','#f9a8d4','#fcd34d','#93c5fd','#86efac','#fda4af','#67e8f9','#fdba74'];
let result=null;
function el(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function clearResults(){result=null;$('results').hidden=true;$('status').textContent='';}
function updateButtons(){const rows=[...$('rows').rows];rows.forEach(r=>r.querySelector('button').disabled=rows.length===1);$('add').disabled=rows.length>=100;}
function addRow(values){
  const r=$('rows').insertRow();
  const labels=['Process ID','Arrival time','Burst time','RAM in MB','Interactive'];
  values.forEach((v,i)=>{const td=r.insertCell(), input=document.createElement('input');input.setAttribute('aria-label',labels[i]);
    if(i===4){input.type='checkbox';input.checked=v;}else{input.required=true;input.type=i===0?'text':'number';input.value=v;
      if(i===0){input.maxLength=32;input.pattern='[A-Za-z0-9_\\-]{1,32}';}else{input.min=i===1?0:1;input.max=i===3?1000000:10000;input.step=1;}}
    td.append(input);
  });
  const b=el('button','Remove');b.type='button';b.addEventListener('click',()=>{r.remove();updateButtons();clearResults();});r.insertCell().append(b);updateButtons();
}
function load(values){$('rows').replaceChildren();$('capacity').value=1000;$('quantum').value=2;values.forEach(addRow);clearResults();}
$('adaptive-demo').addEventListener('click',()=>load([['P1',0,9,200,false],['P2',0,3,200,true],['P3',0,2,200,true]]));
$('preempt-demo').addEventListener('click',()=>load([['Compiler',0,24,300,false],['Editor',2,3,150,true],['Terminal',5,2,100,true],['Worker',6,15,300,false]]));
$('release-demo').addEventListener('click',()=>load([['P1',0,8,300,true],['P2',0,4,200,true],['P3',1,10,400,true],['P4',2,3,200,true],['P5',3,5,300,false],['P6',0,5,200,false]]));
$('sample').addEventListener('click',()=>load(sample));$('heavy').addEventListener('click',()=>load(heavy));
$('add').addEventListener('click',()=>{const ids=new Set([...$('rows').rows].map(r=>r.querySelector('input').value));let i=1;while(ids.has('P'+i))i++;addRow(['P'+i,0,5,200,false]);clearResults();});
$('form').addEventListener('input',clearResults);
const metrics=[['Average waiting time','waiting',2],['Average turnaround time','turnaround',2],['Average response time','response',2],['Interactive response time','interactiveResponse',2],['Average admission delay','admissionDelay',2],['Process-to-process switches','switches',0],['CPU dispatches','dispatches',0],['Peak allocated RAM (MB)','peakRAM',0],['Peak RAM utilization (%)','ramUtilization',2],['CPU utilization (%)','cpuUtilization',2],['Total elapsed time','elapsed',0]];
function renderResults(){
  $('metrics').replaceChildren();metrics.forEach(([name,key,digits])=>{const r=$('metrics').insertRow();r.insertCell().textContent=name;result.results.forEach(a=>{const v=a.metrics[key];r.insertCell().textContent=v===null?'N/A':v.toFixed(digits);});});
  $('results').hidden=false;renderTimeline();
}
function renderTimeline(){if(!result)return;const r=result.results.find(a=>a.name===$('algorithm').value);const colors=new Map(r.processes.map((p,i)=>[p.id,palette[i%palette.length]]));
  const timeline=$('timeline');timeline.replaceChildren();const scale=Math.max(.1,Math.min(45,900/r.metrics.elapsed));timeline.style.width=Math.max(900,r.metrics.elapsed*scale)+'px';
  r.timeline.forEach((s,i)=>{const w=(s.end-s.start)*scale;const d=el('div',undefined,'slice');d.style.width=w+'px';d.style.background=s.id===null?'#778198':colors.get(s.id);d.title=`${s.id??'IDLE'}: ${s.start}–${s.end}${s.quantum===undefined?'':` | Q=${s.quantum}, run=${s.end-s.start}`}`;d.dataset.end=s.end;d.append(el('span',w>=24?(s.id??'IDLE'):''));if(i===0||w>=30)d.append(el('small',s.start));timeline.append(d);});
  $('legend').replaceChildren();for(const [id,color] of colors){const s=el('span');const sw=el('i',undefined,'swatch');sw.style.background=color;s.append(sw,document.createTextNode(id));$('legend').append(s);}if(r.timeline.some(s=>s.id===null)){const s=el('span','Idle');$('legend').append(s);}
  $('details').replaceChildren();r.processes.forEach(p=>{const row=$('details').insertRow();['id','at','bt','ct','tat','wt','rt','admissionDelay'].forEach(k=>row.insertCell().textContent=p[k]);});
}
$('algorithm').addEventListener('change',renderTimeline);
$('form').addEventListener('submit',async e=>{
  e.preventDefault();const status=$('status');const controls=[...$('form').querySelectorAll('input,button')];const payload={capacity:Number($('capacity').value),quantum:Number($('quantum').value),processes:[...$('rows').rows].map(r=>{const a=r.querySelectorAll('input');return{id:a[0].value.trim(),at:Number(a[1].value),bt:Number(a[2].value),mem:Number(a[3].value),interactive:a[4].checked};})};
  clearResults();status.classList.remove('error');status.textContent='Running C++ scheduling engine…';controls.forEach(c=>c.disabled=true);$('sample').disabled=$('heavy').disabled=$('adaptive-demo').disabled=$('preempt-demo').disabled=$('release-demo').disabled=true;
  try{const res=await fetch('/api/simulate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await res.json();if(!res.ok)throw new Error(data.error||'Simulation failed.');if(!data.results.some(r=>r.name==='RA-ARR V3'))throw new Error('Recompile engine/api.cpp for Phase 5.3.');result=data;renderResults();renderAnalytics();openFactory();status.textContent='Simulation ready. All five algorithms executed.';}
  catch(err){status.classList.add('error');status.textContent=err.message;}
  finally{controls.forEach(c=>c.disabled=false);$('sample').disabled=$('heavy').disabled=$('adaptive-demo').disabled=$('preempt-demo').disabled=$('release-demo').disabled=false;updateButtons();}
});
load(sample);

// Phase 4: intro is isolated from the existing workload and result state.
(() => {
  const intro=$('awakening'), lab=$('laboratory'), lamp=$('lamp-screen'), chip=$('chip-screen');
  const stage=$('lamp-stage'), cord=$('pull-cord');
  let phase='lamp', pointer=null, startY=0, pull=0;
  const svgNS='http://www.w3.org/2000/svg';
  const traces=$('traces');
  function trace(points,delay){
    const d=points.map((p,i)=>(i?'L':'M')+p.join(' ')).join(' ');
    for(const cls of ['trace-base','trace-pulse']){
      const path=document.createElementNS(svgNS,'path');path.setAttribute('d',d);path.setAttribute('class',cls);path.style.setProperty('--delay',`${-delay}s`);traces.append(path);
    }
    const end=document.createElementNS(svgNS,'circle');end.setAttribute('cx',points.at(-1)[0]);end.setAttribute('cy',points.at(-1)[1]);end.setAttribute('r','3');end.setAttribute('class','trace-end');traces.append(end);
  }
  for(let i=0;i<5;i++){
    const offset=(i-2)*24;
    for(const sign of [-1,1]){
      trace([[360+sign*78,170+offset],[360+sign*113,170+offset],[360+sign*(145+i*10),170+offset*1.9],[360+sign*(245+((i%2)*32)),170+offset*1.9]],i*.31+(sign+1)*.22);
      trace([[360+offset,170+sign*78],[360+offset,170+sign*100],[360+offset*1.9,170+sign*123],[360+offset*1.9,170+sign*(141+i%2*10)]],i*.41+(sign+1)*.15);
    }
  }
  function resetPull(){pointer=null;pull=0;cord.classList.remove('dragging');cord.style.setProperty('--pull','0px');}
  function showChip(){
    if(phase!=='lit')return;
    phase='chip';intro.classList.remove('lamp-lit');lamp.hidden=true;chip.hidden=false;
    $('intro-step').textContent='02 / 05';window.scrollTo(0,0);$('enter-lab').focus({preventScroll:true});
  }
  function illuminate(){
    if(phase!=='lamp')return;
    phase='lit';resetPull();stage.classList.add('lit');intro.classList.add('lamp-lit');cord.disabled=true;
    $('lamp-message').textContent='The laboratory is awake. Take a moment, then power up the scheduler.';
    $('lamp-instruction').textContent='LIGHT ON / READY TO INITIALIZE';
    $('lamp-next').hidden=false;$('continue-chip').focus({preventScroll:true});
  }
  function enter(){phase='lab';resetPull();intro.hidden=true;lab.hidden=false;lab.classList.remove('laboratory-enter');void lab.offsetWidth;lab.classList.add('laboratory-enter');window.scrollTo(0,0);$('capacity').focus({preventScroll:true});}
  function replay(){
    showConfiguration();
    phase='lamp';resetPull();cord.disabled=false;stage.classList.remove('lit');intro.classList.remove('lamp-lit');
    $('lamp-next').hidden=true;$('lamp-message').textContent='Pull the cord to bring the laboratory to life.';
    $('lamp-instruction').textContent='DRAG OR PRESS ENTER';$('intro-step').textContent='01 / 05';
    chip.hidden=true;lamp.hidden=false;lab.hidden=true;intro.hidden=false;window.scrollTo(0,0);cord.focus({preventScroll:true});
  }
  cord.addEventListener('pointerdown',e=>{if(phase!=='lamp'||pointer!==null||e.button!==0)return;pointer=e.pointerId;startY=e.clientY;pull=0;cord.setPointerCapture(pointer);cord.classList.add('dragging');});
  cord.addEventListener('pointermove',e=>{if(e.pointerId!==pointer)return;pull=Math.max(0,Math.min(90,e.clientY-startY));cord.style.setProperty('--pull',`${pull}px`);});
  cord.addEventListener('pointerup',e=>{if(e.pointerId!==pointer)return;const dragged=pull>=32;const clicked=Math.abs(e.clientY-startY)<8;resetPull();if(dragged||clicked)illuminate();});
  cord.addEventListener('pointercancel',resetPull);
  cord.addEventListener('lostpointercapture',()=>{if(pointer!==null)resetPull();});
  cord.addEventListener('click',e=>{if(e.detail===0)illuminate();}); // keyboard / assistive technology
  $('continue-chip').addEventListener('click',showChip);
  $('skip-intro').addEventListener('click',enter);$('enter-lab').addEventListener('click',enter);$('replay-intro').addEventListener('click',replay);
})();

// Phase 5: playback of actual C++ results (not a second scheduler).
let factoryRun=null, factoryTime=0, factoryTimer=null, factoryPlaying=false;
let actorMap=new Map(), priorStates=new Map(), sliceMap=new Map();
const factoryWorld=$('factory-world');
const floorColors=new Map(); let floorLog=[]; let lastFloorTick=-1;
const actorSVG=`<svg class="actor-art" viewBox="0 0 80 76" aria-hidden="true"><ellipse cx="40" cy="70" rx="24" ry="4" fill="#080b16" opacity=".55"/><g class="actor-foot"><ellipse class="actor-body" cx="27" cy="64" rx="12" ry="8"/></g><g class="actor-foot"><ellipse class="actor-body" cx="53" cy="64" rx="12" ry="8"/></g><ellipse class="actor-body" cx="12" cy="39" rx="8" ry="10"/><ellipse class="actor-body" cx="68" cy="39" rx="8" ry="10"/><ellipse class="actor-body" cx="40" cy="35" rx="29" ry="29"/><ellipse cx="30" cy="15" rx="12" ry="5" fill="#fff" opacity=".28" transform="rotate(-20 30 15)"/><g class="actor-eye"><ellipse cx="30" cy="32" rx="4" ry="6"/><ellipse cx="50" cy="32" rx="4" ry="6"/><circle cx="29" cy="30" r="1.5" fill="#fff"/><circle cx="49" cy="30" r="1.5" fill="#fff"/></g><ellipse class="actor-blush" cx="21" cy="43" rx="6" ry="3"/><ellipse class="actor-blush" cx="59" cy="43" rx="6" ry="3"/><path class="actor-brows actor-mouth" d=""/><path class="actor-mouth actor-expression" d="M33 44Q40 55 47 44"/></svg>`;
function stopFactory(){clearTimeout(factoryTimer);factoryTimer=null;factoryPlaying=false;factoryWorld.classList.remove('playing');$('factory-play').textContent=factoryRun&&factoryTime>=factoryRun.metrics.elapsed?'Play again':'Play';}
function showConfiguration(){stopFactory();setFocus(false);$('factory').hidden=true;$('results').hidden=true;$('configuration').hidden=false;window.scrollTo(0,0);}
function openFactory(){if(!result)return;stopFactory();$('configuration').hidden=true;$('results').hidden=true;$('factory').hidden=false;selectFactoryPolicy();window.scrollTo(0,0);}
function selectFactoryPolicy(event){stopFactory();factoryRun=result.results.find(r=>r.name===$('factory-policy').value);factoryTime=0;priorStates=new Map();actorMap=new Map();floorColors.clear();floorLog=[];lastFloorTick=-1;sliceMap=new Map(factoryRun.processes.map(p=>[p.id,[]]));for(const s of factoryRun.timeline)if(s.id!==null)sliceMap.get(s.id).push(s);$('factory-actors').replaceChildren();
  factoryRun.processes.forEach((p,i)=>{const a=el('div',undefined,'factory-actor');a.style.setProperty('--actor',palette[i%palette.length]);floorColors.set(p.id,palette[i%palette.length]);a.style.setProperty('--phase',`${-(i%7)*.23}s`);a.dataset.pid=p.id;a.hidden=true;const label=el('span',p.id,'actor-label');label.title=p.id;const art=el('div');art.innerHTML=actorSVG;const info=el('span','','actor-info');a.append(label,art,info);$('factory-actors').append(a);actorMap.set(p.id,a);});$('factory-seek').max=factoryRun.metrics.elapsed;renderFactory(false);}
function snapshot(t){const timeline=factoryRun.timeline;let lo=0,hi=timeline.length;while(lo<hi){const m=(lo+hi)>>1;if(timeline[m].end<=t)lo=m+1;else hi=m;}const active=timeline[lo]&&timeline[lo].start<=t?timeline[lo]:null;const groups={waiting:[],running:[],deferred:[],completed:[],future:[]};let used=0;
  for(const p of factoryRun.processes){let executed=0,lastEnd=-1;for(const s of sliceMap.get(p.id)){if(s.start>=t)break;executed+=Math.min(t,s.end)-s.start;if(s.end<=t)lastEnd=s.end;}
    const state=t<p.at?'future':t<p.admitted?'deferred':t>=p.ct?'completed':active?.id===p.id?'running':'waiting';const item={p,state,rem:p.bt-executed,since:lastEnd>=0?lastEnd:p.admitted,requeued:lastEnd>=0};groups[state].push(item);if(state==='waiting'||state==='running')used+=p.mem;
  }
  // At a boundary, admissions are appended before the just-preempted process.
  groups.waiting.sort((a,b)=>a.since-b.since||Number(a.requeued)-Number(b.requeued));groups.completed.sort((a,b)=>a.p.ct-b.p.ct);return{groups,used,active};}
function factoryPosition(state,i,width){const zones={completed:[.01,.19,2,180],running:[.21,.19,1,137],waiting:[.41,.35,3,112],deferred:[.77,.22,2,180]};const [left,span,cols,top]=zones[state];const col=i%cols,row=Math.floor(i/cols);return{x:width*(left+span*(col+.5)/cols)-50,y:top+row*128};}
function face(a,state){a.querySelector('.actor-brows').setAttribute('d',state==='waiting'?'M24 22L35 27 M45 27L56 22':state==='deferred'?'M24 27L35 22 M45 22L56 27':'');a.querySelector('.actor-expression').setAttribute('d',state==='waiting'||state==='deferred'?'M33 50Q40 40 47 50':'M33 44Q40 57 47 44');}
function renderFactory(instant=false){if(!factoryRun)return;const {groups,used,active}=snapshot(factoryTime);const width=factoryWorld.clientWidth||960;const rows=Math.max(1,Math.ceil(groups.completed.length/2),Math.ceil(groups.deferred.length/2),Math.ceil(groups.waiting.length/3));factoryWorld.style.height=Math.max(420,245+128*rows)+'px';factoryWorld.classList.toggle('busy',!!active?.id);factoryWorld.classList.toggle('instant',instant);factoryWorld.style.setProperty('--travel-time',`${Math.min(.78,.84/Number($('factory-speed').value))}s`);const nextStates=new Map();
  for(const [state,items] of Object.entries(groups)){items.forEach((item,i)=>{const {p,rem}=item,a=actorMap.get(p.id),old=priorStates.get(p.id);nextStates.set(p.id,state);if(state==='future'){a.hidden=true;return;}const pos=factoryPosition(state,i,width);const newlyVisible=a.hidden;a.hidden=false;const moving=old!==state||a.dataset.position!==`${pos.x},${pos.y}`;a.dataset.position=`${pos.x},${pos.y}`;if(moving||instant){a.className='factory-actor '+state;}face(a,state);a.querySelector('.actor-info').textContent=state==='completed'?'DONE ✓':state==='deferred'?`${p.mem} MB requested`:`BT left: ${rem}`;a.title=`${p.id} · ${state} · AT ${p.at} · remaining BT ${rem} · RAM ${p.mem} MB`;
    if(!instant&&newlyVisible){const origin=factoryPosition('deferred',0,width);a.style.transform=`translate(${origin.x}px,${origin.y-35}px)`;void a.offsetWidth;}
    if(!instant&&moving){a.classList.remove('travel','celebrate');void a.offsetWidth;a.classList.add(state==='completed'?'celebrate':'travel');}
    a.style.transform=`translate(${pos.x}px,${pos.y}px)`;
  });}
  priorStates=nextStates;renderBrain(active);renderFloor(groups,used,active,instant);$('factory-clock').textContent=`${factoryTime} / ${factoryRun.metrics.elapsed}`;$('factory-cpu-status').textContent=active?.id?`${active.id} · ${active.end-factoryTime} left`:'Idle';$('factory-memory').textContent=`${used} / ${result.capacity} MB`;$('factory-memory-bar').style.width=`${100*used/result.capacity}%`;$('factory-done').textContent=`${groups.completed.length} / ${factoryRun.processes.length}`;$('factory-future').textContent=groups.future.length;$('factory-seek').value=factoryTime;
  const finished=factoryTime>=factoryRun.metrics.elapsed;let message=finished?'All processes completed. RAM has been released.':active?.id?`${active.id} is executing from t=${active.start} to t=${active.end}.`:'CPU is idle; waiting for the next arrival.';const arriving=factoryRun.processes.filter(p=>p.at===factoryTime).map(p=>p.id),admitted=factoryRun.processes.filter(p=>p.admitted===factoryTime).map(p=>p.id),done=factoryRun.processes.filter(p=>p.ct===factoryTime).map(p=>p.id);if(arriving.length)message+=` Arrived: ${arriving.join(', ')}.`;if(admitted.length)message+=` Admitted: ${admitted.join(', ')}.`;if(done.length)message+=` Finished: ${done.join(', ')}.`;if(groups.deferred.length)message+=` ${groups.deferred.length} awaiting RAM admission.`;$('factory-narration').textContent=message;$('factory-step').disabled=finished;$('factory-results').textContent=finished?'View comparison results →':'Skip playback → results';
  if(finished)stopFactory();
}
function scheduleFactory(){clearTimeout(factoryTimer);if(!factoryPlaying)return;factoryTimer=setTimeout(()=>{if(!factoryPlaying)return;factoryTime++;renderFactory();scheduleFactory();},950/Number($('factory-speed').value));}
$('factory-play').addEventListener('click',()=>{if(!factoryRun)return;if(factoryPlaying){stopFactory();return;}if(factoryTime>=factoryRun.metrics.elapsed){factoryTime=0;floorLog=[];lastFloorTick=-1;renderFactory(true);}factoryPlaying=true;factoryWorld.classList.add('playing');factoryWorld.classList.remove('instant');$('factory-play').textContent='Pause';scheduleFactory();});
$('factory-step').addEventListener('click',()=>{stopFactory();if(factoryTime<factoryRun.metrics.elapsed){factoryTime++;renderFactory();}});
$('factory-reset').addEventListener('click',()=>{stopFactory();factoryTime=0;floorLog=[];lastFloorTick=-1;renderFactory(true);});
$('factory-speed').addEventListener('change',()=>{if(factoryPlaying)scheduleFactory();});
$('factory-policy').addEventListener('change',selectFactoryPolicy);
$('factory-seek').addEventListener('input',e=>{stopFactory();factoryTime=Number(e.target.value);renderFactory(true);});
$('factory-back').addEventListener('click',showConfiguration);$('results-edit').addEventListener('click',showConfiguration);
$('factory-results').addEventListener('click',()=>{stopFactory();setFocus(false);$('factory').hidden=true;$('results').hidden=false;$('algorithm').value=$('factory-policy').value;renderTimeline();window.scrollTo(0,0);});
$('results-back').addEventListener('click',()=>{$('results').hidden=true;$('factory').hidden=false;renderFactory(true);window.scrollTo(0,0);});
window.addEventListener('resize',()=>{if(factoryRun&&!$('factory').hidden&&!$('laboratory').hidden)renderFactory(true);});

// All decision fields are recorded by C++ at dispatch; JS only displays them.
function renderBrain(active){
 const fields=['brain-mean','brain-q','brain-run','brain-left'];
 const busy=active && active.id!==null;
 const trace=busy && Number.isInteger(active.quantum);
 const release=$('brain-release');release.hidden=true;release.textContent='';
 const bursts=$('brain-bursts');bursts.replaceChildren();
 const hist=$('brain-history');hist.replaceChildren();
 const past=factoryRun.timeline.filter(s=>s.id!==null&&s.start<=factoryTime).slice(-8);
 for(const s of past){const chip=el('span',`t${s.start} · ${s.id}: Q ${s.quantum??'?'}/${s.end-s.start}${s.earlyPreempt?' · PREEMPT':''}${s.reason==='MEMORY_RELEASE'?' · RELEASE':''}`,'brain-chip');if(s===active)chip.classList.add('selected');hist.append(chip);}
 if(!trace){fields.forEach(id=>$(id).textContent='—');$('brain-mode').textContent=busy?'Trace unavailable':'Idle';$('brain-bar').style.width='0%';$('brain-formula').textContent=busy?'Recompile engine/api.cpp to enable quantum tracing.':factoryTime>=factoryRun.metrics.elapsed?'All dispatches finished.':'No process currently running.';$('brain-reason').textContent='';$('brain-pressure').textContent='';return;}
 const rr=factoryRun.name==='RR',ra=factoryRun.name==='RA-ARR',v3=factoryRun.name==='RA-ARR V3',v2=factoryRun.name==='RA-ARR V2'||v3,avg=active.sum/active.count,elapsed=factoryTime-active.start;
 $('brain-mode').textContent=rr?'FIXED RR':v2?`${v3?'V3':'V2'} · LIMIT ${active.quantumLimit}`:ra?(active.congested?'CONGESTED':'NORMAL'):'ADAPTIVE RR';
 $('brain-mean').textContent=avg.toFixed(2);$('brain-q').textContent=active.quantum;$('brain-run').textContent=active.end-active.start;$('brain-left').textContent=active.quantum-elapsed;$('brain-bar').style.width=`${100*(active.quantum-elapsed)/active.quantum}%`;
 for(const p of active.readyBursts){const chip=el('span',`${p.id}: ${p.remaining}`,'brain-chip');if(p.id===active.id)chip.classList.add('selected');bursts.append(chip);}
 $('brain-formula').textContent=rr?`Q = ${result.fixedQuantum} (fixed user input).`:v2?`Qmax = max(2, 12 − ${active.queuePenalty} − ${active.ramPenalty} − ${active.deferredPenalty}) = ${active.quantumLimit}; Qbase = clamp(floor(${active.sum}/${active.count}), 1, ${active.quantumLimit}) = ${active.baseQuantum}; Q = ${active.quantum}.`:`Qbase = clamp(floor(${active.sum} / ${active.count}), 1, 5) = ${active.baseQuantum}${ra&&active.congested&&factoryRun.processes.find(p=>p.id===active.id).interactive?`; Q = min(${active.baseQuantum}, 2) = ${active.quantum}`:`; Q = ${active.quantum}`}.`;
 const reason=active.reason==='MEMORY_RELEASE'?'Memory-release priority: bounded completion can unlock FIFO RAM admission.':active.reason==='AGING'?`Aging: ready wait ${active.wait} ≥ ${v2?12:8}.`:active.reason==='FIRST_RESPONSE'?'Interactive job has not yet received CPU.':active.reason==='INTERACTIVE'?(v2?'Interactive preference.':'Interactive preference during congestion.'):'FIFO ready queue.';
 $('brain-reason').textContent=`${active.id} selected. ${reason} ${active.earlyPreempt?`Early preemption after ${active.end-active.start} units: newly admitted interactive job needs CPU.`:`Run = min(Q ${active.quantum}, RBT ${active.remaining}) = ${active.end-active.start}.`}`;
 $('brain-pressure').textContent=`At dispatch t=${active.start}: RAM ${active.ram}/${result.capacity} MB · ${active.count} ready · ${active.deferred} deferred. ${v2?`${v3?'V3':'V2'} penalties: ready competition, RAM allocation and deferred jobs; interactive quantum cap 4 when competing (unless aging).${v3?' V3 may complete a short job to unblock RAM after aging and first-response checks.':''}`:ra?'Congestion threshold: RAM ≥ 80%, ready ≥ 3, or deferred > 0.':'Resource constraints shared; no congestion-based selection.'}`;
 if(v3 && active.reason==='MEMORY_RELEASE'){
   release.hidden=false;
   release.textContent=`MEMORY RELEASE · ${active.releaseMB} MB on completion · predicted FIFO admissions: ${active.unlockIds.join(', ')} · score ${active.unlockCount}/${active.remaining} = ${(active.unlockCount/active.remaining).toFixed(2)} jobs per CPU unit.${active.earlyPreempt?' Completion interrupted; release not yet guaranteed.':''}`;
 }
}


// Phase 6: presentation only. All state and event times are supplied by the engine.
function setFocus(on){$('laboratory').classList.toggle('factory-focus',on);$('factory-focus').setAttribute('aria-pressed',String(on));$('factory-focus').textContent=on?'Exit focus':'Focus mode';}
$('factory-focus').addEventListener('click',()=>{setFocus(!$('laboratory').classList.contains('factory-focus'));renderFactory(true);});
function renderFloor(groups,used,active,instant){
 const t=factoryTime,finished=t>=factoryRun.metrics.elapsed;
 $('quick-q').textContent=active?.id?active.quantum??'—':'—';$('quick-limit').textContent=active?.id?(factoryRun.name==='RR'?'Fixed RR':active.quantumLimit??5):'—';$('quick-reason').textContent=active?.id?`${active.id} · ${({'MEMORY_RELEASE':'Memory-release priority','FIRST_RESPONSE':'Interactive first response','AGING':'Aging protection','INTERACTIVE':'Interactive preference','FIFO':'FIFO order'})[active.reason]||active.reason||'Ready queue'}`:'CPU idle';
 $('floor-status').textContent=finished?'ALL JOBS COMPLETE':active?.id?'REACTOR ACTIVE':'REACTOR STANDBY';
 $('floor-future').textContent=groups.future.length;
 $('floor-cpu').textContent=active?.id?`${active.id} · SLICE ${active.end-t} LEFT`:'STANDBY';
 const rack=$('rack-blocks'),labels=$('rack-labels');rack.replaceChildren();labels.replaceChildren();
 const resident=[...groups.running,...groups.waiting];
 for(const {p,state} of resident){const c=floorColors.get(p.id);const block=el('div',p.mem/result.capacity>=.08?p.id:'','rack-block');block.style.flex=`0 0 ${100*p.mem/result.capacity}%`;block.style.background=c;block.title=`${p.id}: ${p.mem} MB (${state})`;rack.append(block);const label=el('span',undefined,'rack-label');const sw=el('i');sw.style.background=c;label.append(sw,document.createTextNode(`${p.id} · ${p.mem} MB${state==='running'?' / CPU':''}`));labels.append(label);}
 const free=result.capacity-used;if(free){const block=el('div',free/result.capacity>=.12?'FREE':'','rack-block rack-empty');block.style.flex=`0 0 ${100*free/result.capacity}%`;rack.append(block);}
 $('rack-free').textContent=`${free} MB free`;
 if(t!==lastFloorTick){
   if(t<lastFloorTick||t>lastFloorTick+1)floorLog=[];
   const events=[];const arrived=factoryRun.processes.filter(p=>p.at===t),admitted=factoryRun.processes.filter(p=>p.admitted===t),done=factoryRun.processes.filter(p=>p.ct===t);
   if(done.length)events.push(['release',`Completed: ${done.map(p=>p.id).join(', ')} · ${done.reduce((n,p)=>n+p.mem,0)} MB released`]);
   if(arrived.length)events.push(['arrival',`Arrival: ${arrived.map(p=>p.id).join(', ')}`]);
   if(admitted.length)events.push(['admit',`RAM admitted: ${admitted.map(p=>p.id).join(', ')}`]);
   if(active?.id&&active.start===t)events.push(['cpu',`${active.id} dispatched · Q ${active.quantum??'?'}${active.reason==='MEMORY_RELEASE'?' · memory-release priority':''}`]);
   if(t>0){const prev=factoryRun.timeline.find(s=>s.end===t);if(prev?.id&&!done.some(p=>p.id===prev.id)&&prev.id!==active?.id)events.push(['return',`${prev.id} returned to ready queue${prev.earlyPreempt?' · early preemption':''}`]);}
   if(!events.length&&lastFloorTick<0)events.push(['cpu',`Snapshot at t=${t}`]);
   for(const [kind,text] of events)floorLog.unshift({kind,text,t});floorLog=floorLog.slice(0,6);lastFloorTick=t;
   for(const [cls,on] of [['intake-pulse',arrived.length>0],['release-pulse',done.length>0]]){factoryWorld.classList.remove(cls);if(on&&!instant){void factoryWorld.offsetWidth;factoryWorld.classList.add(cls);}}
 }
 const log=$('floor-log');log.replaceChildren();for(const e of floorLog){const row=el('div',undefined,`event-row event-${e.kind}`);row.append(el('span',`T${e.t}`,'event-time'),el('span',e.text));log.append(row);}
 if(!floorLog.length)log.append(el('p','No event at this time.','muted'));
}

$('inspect-jump').addEventListener('click',()=> $('decision-inspector').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'}));

// Phase 7. Read-only host telemetry; polling only while the panel is open and visible.
let hostRunning=false, hostTimer=null, hostEpoch=0;
const hostFmt=(v,suffix='')=>v==null?'N/A':`${Number(v).toFixed(1)}${suffix}`;
function hostStop(){hostRunning=false;hostEpoch++;clearTimeout(hostTimer);$('host-toggle').textContent='Resume monitoring';$('host-status').textContent='Paused';}
function hostClose(){hostStop();$('host-panel').hidden=true;$('host-open').setAttribute('aria-expanded','false');}
function hostStart(){if(hostRunning)return;hostRunning=true;const epoch=++hostEpoch;$('host-toggle').textContent='Pause monitoring';$('host-status').textContent='Sampling…';hostPoll(epoch);}
async function hostPoll(epoch){
  if(!hostRunning||epoch!==hostEpoch)return;
  if(document.hidden||$('laboratory').hidden||$('host-panel').hidden){hostTimer=setTimeout(()=>hostPoll(epoch),2000);return;}
  try{
    const res=await fetch('/api/monitor',{cache:'no-store'});const h=await res.json();if(!res.ok)throw new Error(h.error||'Monitor unavailable');
    if(!hostRunning||epoch!==hostEpoch)return;
    $('host-cpu').textContent=h.cpuPercent==null?'Sampling…':hostFmt(h.cpuPercent,'%');$('host-cpu-bar').style.width=`${h.cpuPercent??0}%`;
    $('host-cores').textContent=`${h.logicalCPUs??'Unknown'} logical CPUs`;
    $('host-ram').textContent=hostFmt(h.memory.usedPercent,'%');$('host-ram-bar').style.width=`${h.memory.usedPercent??0}%`;
    $('host-free').textContent=`${hostFmt(h.memory.availableMiB,' MiB')} available / ${hostFmt(h.memory.totalMiB,' MiB')}`;
    $('host-load').textContent=h.loadAverage.map(n=>n.toFixed(2)).join(' / ');$('host-procs').textContent=`${h.visibleProcesses} visible processes`;
    $('host-swap').textContent=`${hostFmt(h.memory.swapUsedMiB)} / ${hostFmt(h.memory.swapTotalMiB)}`;
    for(const k of ['cpu','memory','io'])$('host-psi-'+k).textContent=hostFmt(h.pressure[k],'%');
    $('host-table').replaceChildren();for(const p of h.topRSS){const row=$('host-table').insertRow();for(const v of [p.pid,p.name,p.state,hostFmt(p.rssMiB)])row.insertCell().textContent=v;}
    $('host-status').textContent='Updated '+new Date(h.timestamp*1000).toLocaleTimeString();
  }catch(e){if(hostRunning&&epoch===hostEpoch)$('host-status').textContent='Unavailable / retrying';}
  finally{if(hostRunning&&epoch===hostEpoch)hostTimer=setTimeout(()=>hostPoll(epoch),2000);}
}
$('host-open').addEventListener('click',()=>{if(!$('host-panel').hidden){hostClose();return;}$('host-panel').hidden=false;$('host-open').setAttribute('aria-expanded','true');hostStart();});
$('host-close').addEventListener('click',hostClose);$('host-toggle').addEventListener('click',()=>hostRunning?hostStop():hostStart());
$('replay-intro').addEventListener('click',hostClose);

// Phase 8. Analyses use the returned C++ metrics; no client-side replacement scheduler.
const policyLabel=n=>n==='RA-ARR'?'RA-ARR V1':n;
function analyticsBars(target,entries){
  const root=$(target);root.replaceChildren();const max=Math.max(1,...entries.map(x=>x.value??0));
  for(const a of entries){const row=el('div',undefined,'analytics-row');const track=el('div',undefined,'analytics-track');const bar=el('div',undefined,'analytics-fill'+(a.name==='RA-ARR V3'?' v3':''));bar.style.width=`${100*(a.value??0)/max}%`;track.append(bar);row.append(el('span',policyLabel(a.name)),track,el('span',a.value==null?'N/A':a.value.toFixed(2),'analytics-value'));root.append(row);}
}
function renderAnalytics(){if(!result)return;const all=result.results,v3=all.find(r=>r.name==='RA-ARR V3'),arr=all.find(r=>r.name==='ARR');
  $('analytics-cards').replaceChildren();for(const [label,key] of [['Interactive response','interactiveResponse'],['Average waiting','waiting'],['Process switches','switches']]){
    const a=arr.metrics[key],v=v3.metrics[key],card=el('div',undefined,'analysis-card');let comparison='Not comparable';if(a!=null&&v!=null)comparison=a===0?(v===0?'Equal to ARR':'ARR baseline is zero'):`${Math.abs((v-a)/a*100).toFixed(1)}% ${v<a?'lower':v>a?'higher':'difference'} vs ARR`;
    card.append(el('small',label+' · V3'),el('strong',v==null?'N/A':v.toFixed(2)),el('span',comparison,'muted'));$('analytics-cards').append(card);
  }
  const key=$('analytics-metric').value;analyticsBars('analytics-bars',all.map(r=>({name:r.name,value:r.metrics[key]})));
  const cost=Number($('switch-cost').value);$('switch-cost-label').textContent=`Assumed cost: ${cost.toFixed(1)} time units per switch · lower estimated elapsed is better`;
  analyticsBars('overhead-bars',all.map(r=>({name:r.name,value:r.metrics.elapsed+cost*r.metrics.switches})));
  // Best numeric values highlighted only for metrics with a straightforward direction.
  const low=new Set(['waiting','turnaround','response','interactiveResponse','admissionDelay','switches','dispatches','elapsed']);
  [...$('metrics').rows].forEach((row,i)=>{const key=metrics[i][1],vals=all.map(r=>r.metrics[key]);const valid=vals.filter(v=>v!=null);const best=low.has(key)&&valid.length?Math.min(...valid):null;[...row.cells].slice(1).forEach((cell,j)=>cell.classList.toggle('metric-best',best!==null&&vals[j]!==null&&Math.abs(vals[j]-best)<1e-9));});
}
$('analytics-metric').addEventListener('change',renderAnalytics);$('switch-cost').addEventListener('input',renderAnalytics);
function saveFile(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('export-csv').addEventListener('click',()=>{if(!result)return;const rows=[['Metric',...result.results.map(r=>policyLabel(r.name))],...metrics.map(([name,key])=>[name,...result.results.map(r=>r.metrics[key]??'N/A')])];saveFile('RA-ARR-comparison.csv',rows.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n'),'text/csv;charset=utf-8');});
$('export-json').addEventListener('click',()=>{if(result)saveFile('RA-ARR-simulation.json',JSON.stringify(result,null,2),'application/json');});
