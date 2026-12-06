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
  r.timeline.forEach((s,i)=>{const w=(s.end-s.start)*scale;const d=el('div',undefined,'slice');d.style.width=w+'px';d.style.background=s.id===null?'#778198':colors.get(s.id);d.title=`${s.id??'IDLE'}: ${s.start}–${s.end}`;d.dataset.end=s.end;d.append(el('span',w>=24?(s.id??'IDLE'):''));if(i===0||w>=30)d.append(el('small',s.start));timeline.append(d);});
  $('legend').replaceChildren();for(const [id,color] of colors){const s=el('span');const sw=el('i',undefined,'swatch');sw.style.background=color;s.append(sw,document.createTextNode(id));$('legend').append(s);}if(r.timeline.some(s=>s.id===null)){const s=el('span','Idle');$('legend').append(s);}
  $('details').replaceChildren();r.processes.forEach(p=>{const row=$('details').insertRow();['id','at','bt','ct','tat','wt','rt','admissionDelay'].forEach(k=>row.insertCell().textContent=p[k]);});
}
$('algorithm').addEventListener('change',renderTimeline);
$('form').addEventListener('submit',async e=>{
  e.preventDefault();const status=$('status');const controls=[...$('form').querySelectorAll('input,button')];const payload={capacity:Number($('capacity').value),quantum:Number($('quantum').value),processes:[...$('rows').rows].map(r=>{const a=r.querySelectorAll('input');return{id:a[0].value.trim(),at:Number(a[1].value),bt:Number(a[2].value),mem:Number(a[3].value),interactive:a[4].checked};})};
  clearResults();status.classList.remove('error');status.textContent='Running C++ scheduling engine…';controls.forEach(c=>c.disabled=true);$('sample').disabled=$('heavy').disabled=true;
  try{const res=await fetch('/api/simulate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await res.json();if(!res.ok)throw new Error(data.error||'Simulation failed.');result=data;renderResults();status.textContent='Simulation complete. All three algorithms executed.';}
  catch(err){status.classList.add('error');status.textContent=err.message;}
  finally{controls.forEach(c=>c.disabled=false);$('sample').disabled=$('heavy').disabled=false;updateButtons();}
});
load(sample);
