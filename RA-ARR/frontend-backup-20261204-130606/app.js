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
  try{const res=await fetch('/api/simulate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await res.json();if(!res.ok)throw new Error(data.error||'Simulation failed.');if(!data.results.some(r=>r.name==='RA-ARR V3'))throw new Error('Recompile engine/api.cpp for Phase 5.3.');result=data;renderResults();openFactory();status.textContent='Simulation ready. All five algorithms executed.';}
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
const actorSVG=`<svg class="actor-art" viewBox="0 0 80 76" aria-hidden="true"><ellipse cx="40" cy="70" rx="24" ry="4" fill="#080b16" opacity=".55"/><g class="actor-foot"><ellipse class="actor-body" cx="27" cy="64" rx="12" ry="8"/></g><g class="actor-foot"><ellipse class="actor-body" cx="53" cy="64" rx="12" ry="8"/></g><ellipse class="actor-body" cx="12" cy="39" rx="8" ry="10"/><ellipse class="actor-body" cx="68" cy="39" rx="8" ry="10"/><ellipse class="actor-body" cx="40" cy="35" rx="29" ry="29"/><ellipse cx="30" cy="15" rx="12" ry="5" fill="#fff" opacity=".28" transform="rotate(-20 30 15)"/><g class="actor-eye"><ellipse cx="30" cy="32" rx="4" ry="6"/><ellipse cx="50" cy="32" rx="4" ry="6"/><circle cx="29" cy="30" r="1.5" fill="#fff"/><circle cx="49" cy="30" r="1.5" fill="#fff"/></g><ellipse class="actor-blush" cx="21" cy="43" rx="6" ry="3"/><ellipse class="actor-blush" cx="59" cy="43" rx="6" ry="3"/><path class="actor-brows actor-mouth" d=""/><path class="actor-mouth actor-expression" d="M33 44Q40 55 47 44"/></svg>`;
function stopFactory(){clearTimeout(factoryTimer);factoryTimer=null;factoryPlaying=false;factoryWorld.classList.remove('playing');$('factory-play').textContent=factoryRun&&factoryTime>=factoryRun.metrics.elapsed?'Play again':'Play';}
function showConfiguration(){stopFactory();$('factory').hidden=true;$('results').hidden=true;$('configuration').hidden=false;window.scrollTo(0,0);}
function openFactory(){if(!result)return;stopFactory();$('configuration').hidden=true;$('results').hidden=true;$('factory').hidden=false;selectFactoryPolicy();window.scrollTo(0,0);}
function selectFactoryPolicy(event){stopFactory();factoryRun=result.results.find(r=>r.name===$('factory-policy').value);factoryTime=0;priorStates=new Map();actorMap=new Map();sliceMap=new Map(factoryRun.processes.map(p=>[p.id,[]]));for(const s of factoryRun.timeline)if(s.id!==null)sliceMap.get(s.id).push(s);$('factory-actors').replaceChildren();
  factoryRun.processes.forEach((p,i)=>{const a=el('div',undefined,'factory-actor');a.style.setProperty('--actor',palette[i%palette.length]);a.dataset.pid=p.id;a.hidden=true;const label=el('span',p.id,'actor-label');label.title=p.id;const art=el('div');art.innerHTML=actorSVG;const info=el('span','','actor-info');a.append(label,art,info);$('factory-actors').append(a);actorMap.set(p.id,a);});$('factory-seek').max=factoryRun.metrics.elapsed;renderFactory(false);}
function snapshot(t){const timeline=factoryRun.timeline;let lo=0,hi=timeline.length;while(lo<hi){const m=(lo+hi)>>1;if(timeline[m].end<=t)lo=m+1;else hi=m;}const active=timeline[lo]&&timeline[lo].start<=t?timeline[lo]:null;const groups={waiting:[],running:[],deferred:[],completed:[],future:[]};let used=0;
  for(const p of factoryRun.processes){let executed=0,lastEnd=-1;for(const s of sliceMap.get(p.id)){if(s.start>=t)break;executed+=Math.min(t,s.end)-s.start;if(s.end<=t)lastEnd=s.end;}
    const state=t<p.at?'future':t<p.admitted?'deferred':t>=p.ct?'completed':active?.id===p.id?'running':'waiting';const item={p,state,rem:p.bt-executed,since:lastEnd>=0?lastEnd:p.admitted,requeued:lastEnd>=0};groups[state].push(item);if(state==='waiting'||state==='running')used+=p.mem;
  }
  // At a boundary, admissions are appended before the just-preempted process.
  groups.waiting.sort((a,b)=>a.since-b.since||Number(a.requeued)-Number(b.requeued));groups.completed.sort((a,b)=>a.p.ct-b.p.ct);return{groups,used,active};}
function factoryPosition(state,i,width){const zones={completed:[.01,.19,2,145],running:[.21,.19,1,94],waiting:[.41,.35,3,75],deferred:[.77,.22,2,145]};const [left,span,cols,top]=zones[state];const col=i%cols,row=Math.floor(i/cols);return{x:width*(left+span*(col+.5)/cols)-43,y:top+row*110};}
function face(a,state){a.querySelector('.actor-brows').setAttribute('d',state==='waiting'?'M24 22L35 27 M45 27L56 22':state==='deferred'?'M24 27L35 22 M45 22L56 27':'');a.querySelector('.actor-expression').setAttribute('d',state==='waiting'||state==='deferred'?'M33 50Q40 40 47 50':'M33 44Q40 57 47 44');}
function renderFactory(instant=false){if(!factoryRun)return;const {groups,used,active}=snapshot(factoryTime);const width=factoryWorld.clientWidth||960;const rows=Math.max(1,Math.ceil(groups.completed.length/2),Math.ceil(groups.deferred.length/2),Math.ceil(groups.waiting.length/3));factoryWorld.style.height=Math.max(410,170+110*rows)+'px';factoryWorld.classList.toggle('busy',!!active?.id);factoryWorld.classList.toggle('instant',instant);factoryWorld.style.setProperty('--travel-time',`${Math.min(.55,.75/Number($('factory-speed').value))}s`);const nextStates=new Map();
  for(const [state,items] of Object.entries(groups)){items.forEach((item,i)=>{const {p,rem}=item,a=actorMap.get(p.id),old=priorStates.get(p.id);nextStates.set(p.id,state);if(state==='future'){a.hidden=true;return;}const pos=factoryPosition(state,i,width);const newlyVisible=a.hidden;a.hidden=false;a.className='factory-actor '+state;face(a,state);a.querySelector('.actor-info').textContent=state==='completed'?'DONE ✓':state==='deferred'?`${p.mem} MB requested`:`BT left: ${rem}`;a.title=`${p.id} · ${state} · AT ${p.at} · remaining BT ${rem} · RAM ${p.mem} MB`;
    if(!instant&&newlyVisible){const origin=factoryPosition('deferred',0,width);a.style.transform=`translate(${origin.x}px,${origin.y-35}px)`;void a.offsetWidth;}
    if(!instant&&old!==state){a.classList.add(state==='completed'?'celebrate':'travel');}
    a.style.transform=`translate(${pos.x}px,${pos.y}px)`;
  });}
  priorStates=nextStates;renderBrain(active);$('factory-clock').textContent=`${factoryTime} / ${factoryRun.metrics.elapsed}`;$('factory-cpu-status').textContent=active?.id?`${active.id} · ${active.end-factoryTime} left`:'Idle';$('factory-memory').textContent=`${used} / ${result.capacity} MB`;$('factory-memory-bar').style.width=`${100*used/result.capacity}%`;$('factory-done').textContent=`${groups.completed.length} / ${factoryRun.processes.length}`;$('factory-future').textContent=groups.future.length;$('factory-seek').value=factoryTime;
  const finished=factoryTime>=factoryRun.metrics.elapsed;let message=finished?'All processes completed. RAM has been released.':active?.id?`${active.id} is executing from t=${active.start} to t=${active.end}.`:'CPU is idle; waiting for the next arrival.';const arriving=factoryRun.processes.filter(p=>p.at===factoryTime).map(p=>p.id),admitted=factoryRun.processes.filter(p=>p.admitted===factoryTime).map(p=>p.id),done=factoryRun.processes.filter(p=>p.ct===factoryTime).map(p=>p.id);if(arriving.length)message+=` Arrived: ${arriving.join(', ')}.`;if(admitted.length)message+=` Admitted: ${admitted.join(', ')}.`;if(done.length)message+=` Finished: ${done.join(', ')}.`;if(groups.deferred.length)message+=` ${groups.deferred.length} awaiting RAM admission.`;$('factory-narration').textContent=message;$('factory-step').disabled=finished;$('factory-results').textContent=finished?'View comparison results →':'Skip playback → results';
  if(finished)stopFactory();
}
function scheduleFactory(){clearTimeout(factoryTimer);if(!factoryPlaying)return;factoryTimer=setTimeout(()=>{if(!factoryPlaying)return;factoryTime++;renderFactory();scheduleFactory();},950/Number($('factory-speed').value));}
$('factory-play').addEventListener('click',()=>{if(!factoryRun)return;if(factoryPlaying){stopFactory();return;}if(factoryTime>=factoryRun.metrics.elapsed){factoryTime=0;renderFactory(true);}factoryPlaying=true;factoryWorld.classList.add('playing');factoryWorld.classList.remove('instant');$('factory-play').textContent='Pause';scheduleFactory();});
$('factory-step').addEventListener('click',()=>{stopFactory();if(factoryTime<factoryRun.metrics.elapsed){factoryTime++;renderFactory();}});
$('factory-reset').addEventListener('click',()=>{stopFactory();factoryTime=0;renderFactory(true);});
$('factory-speed').addEventListener('change',()=>{if(factoryPlaying)scheduleFactory();});
$('factory-policy').addEventListener('change',selectFactoryPolicy);
$('factory-seek').addEventListener('input',e=>{stopFactory();factoryTime=Number(e.target.value);renderFactory(true);});
$('factory-back').addEventListener('click',showConfiguration);$('results-edit').addEventListener('click',showConfiguration);
$('factory-results').addEventListener('click',()=>{stopFactory();$('factory').hidden=true;$('results').hidden=false;$('algorithm').value=$('factory-policy').value;renderTimeline();window.scrollTo(0,0);});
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

