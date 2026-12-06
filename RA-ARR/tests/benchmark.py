#!/usr/bin/env python3
"""Deterministic simulation benchmark; run from any directory with Python 3."""
import argparse, json, random, statistics, subprocess
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
POLICIES=['RR','ARR','RA-ARR','RA-ARR V2','RA-ARR V3']
CATEGORIES=['small','heavy','mixed','memory-limited','interactive-heavy','staggered','long-wait','background-only']
METRICS=['waiting','turnaround','response','interactiveResponse','admissionDelay','switches','dispatches','peakRAM','elapsed']

def workload(rng, category):
    n=rng.randint(5,16); cap=1000; rows=[]
    for i in range(n):
        interactive=rng.random()<.35
        at=rng.randint(0,15); bt=rng.randint(1,40); mem=rng.randint(50,350)
        if category=='small': bt=rng.randint(1,5)
        elif category=='heavy': bt=rng.randint(15,70)
        elif category=='memory-limited': mem=rng.randint(250,800); cap=850
        elif category=='interactive-heavy': interactive=rng.random()<.55; bt=rng.randint(1,6) if interactive else rng.randint(15,60)
        elif category=='staggered': at=i*rng.randint(2,8)
        elif category=='long-wait': interactive=i!=0; at=0 if i==0 else rng.randint(0,10); bt=60 if i==0 else rng.randint(2,14)
        elif category=='background-only': interactive=False
        rows.append((f'P{i+1}',at,bt,mem,int(interactive)))
    return cap,rows

def run(binary,cap,rows,q):
    data=f'{len(rows)} {cap} {q}\n'+''.join(' '.join(map(str,r))+'\n' for r in rows)
    return json.loads(subprocess.run([str(binary)],input=data,text=True,capture_output=True,check=True,timeout=10).stdout)['results']

def verify(r,cap,rows):
    ps={p['id']:p for p in r['processes']}; consumed={p:0 for p in ps}; first={}; last={}; end=0; events={}; prev=None; switches=0; dispatches=0
    assert len(ps)==len(rows)
    for s in r['timeline']:
        assert s['start']==end and s['end']>end
        end=s['end']; pid=s['id']
        if pid is None: prev=None; continue
        p=ps[pid]; length=s['end']-s['start']; assert p['at']<=p['admitted']<=s['start']
        assert 0<length<=s['quantum']; assert consumed[pid]+length<=p['bt']; assert s['remaining']==p['bt']-consumed[pid]
        if s.get('earlyPreempt'): assert r['name'] in ('RA-ARR V2','RA-ARR V3') and length<min(s['quantum'],s['remaining'])
        if r['name'] in ('RA-ARR V2','RA-ARR V3'): assert 2<=s['quantumLimit']<=12 and s['quantum']<=s['quantumLimit']
        if s.get('reason')=='MEMORY_RELEASE':
            assert r['name']=='RA-ARR V3' and s['deferred']>0 and s['releaseMB']==p['mem'] and s['quantum']==s['remaining']<=min(4,s['quantumLimit'])
            # Reconstruct FIFO waiting admission list from arrivals and final admission times.
            queue=[x for x in ps.values() if x['at']<=s['start']<x['admitted']]
            free=cap-s['ram']+p['mem']; predicted=[]
            for x in queue:
                if x['mem']>free: break
                free-=x['mem']; predicted.append(x['id'])
            assert predicted==s['unlockIds'] and len(predicted)==s['unlockCount']>0
            if not s['earlyPreempt']: assert s['end']==p['ct'] and all(ps[x]['admitted']==s['end'] for x in predicted)
        consumed[pid]+=length; first.setdefault(pid,s['start']); last[pid]=end; dispatches+=1
        if prev is not None and prev!=pid: switches+=1
        prev=pid
    for pid,p in ps.items():
        assert consumed[pid]==p['bt'] and first[pid]==p['first'] and last[pid]==p['ct']
        assert p['wt']==p['ct']-p['at']-p['bt']>=0 and p['rt']==p['first']-p['at']>=0
        events[p['admitted']]=events.get(p['admitted'],0)+p['mem']; events[p['ct']]=events.get(p['ct'],0)-p['mem']
    used=peak=0
    for t in sorted(events):
        used+=events[t]; peak=max(peak,used); assert 0<=used<=cap
    assert used==0 and peak==r['metrics']['peakRAM'] and end==r['metrics']['elapsed']
    assert switches==r['metrics']['switches'] and dispatches==r['metrics']['dispatches']
    for k,pk in [('waiting','wt'),('turnaround','tat'),('response','rt'),('admissionDelay','admissionDelay')]: assert abs(r['metrics'][k]-statistics.mean(p[pk] for p in ps.values()))<1e-7
    inter=[p['rt'] for p in ps.values() if p['interactive']]; assert r['metrics']['interactiveResponse'] is None if not inter else abs(r['metrics']['interactiveResponse']-statistics.mean(inter))<1e-7

def main():
    parser=argparse.ArgumentParser(description=__doc__); parser.add_argument('--seed',type=int,default=20261204); parser.add_argument('--per-category',type=int,default=50); parser.add_argument('--rr-quantum',type=int,default=2); parser.add_argument('--baseline',type=Path); parser.add_argument('--output',type=Path,default=ROOT/'benchmark-results.json'); args=parser.parse_args()
    if not 1<=args.per_category<=1000 or not 1<=args.rr_quantum<=10000: parser.error('Invalid run count or quantum')
    rng=random.Random(args.seed); records=[]; binary=ROOT/'engine/scheduler_api'; baseline_count=0; preempts=0
    for cat in CATEGORIES:
        for _ in range(args.per_category):
            cap,rows=workload(rng,cat); results=run(binary,cap,rows,args.rr_quantum)
            assert [r['name'] for r in results]==POLICIES
            for r in results: verify(r,cap,rows)
            if args.baseline:
                old=run(args.baseline.resolve(),cap,rows,args.rr_quantum)
                for a,b in zip(old,results):
                    assert a['metrics']==b['metrics'] and a['processes']==b['processes']
                    assert all({k:v for k,v in new.items() if k in prev}==prev for prev,new in zip(a['timeline'],b['timeline'])) and len(a['timeline'])==len(b['timeline'])
                baseline_count+=1
            preempts+=sum(s.get('earlyPreempt',False) for s in results[-1]['timeline'])
            records.append({'category':cat,'capacity':cap,'dataset':rows,'metrics':{r['name']:r['metrics'] for r in results}})
    def means(recs): return {p:{m:statistics.mean(v) if (v:=[r['metrics'][p][m] for r in recs if r['metrics'][p][m] is not None]) else None for m in METRICS} for p in POLICIES}
    summary=means(records); by_cat={c:means([r for r in records if r['category']==c]) for c in CATEGORIES}; counts={}
    for other in POLICIES[:-1]:
        counts[other]={}
        for m in METRICS:
            pairs=[(r['metrics']['RA-ARR V3'][m],r['metrics'][other][m]) for r in records if r['metrics']['RA-ARR V3'][m] is not None and r['metrics'][other][m] is not None]
            counts[other][m]={'lower':sum(a<b-1e-9 for a,b in pairs),'equal':sum(abs(a-b)<=1e-9 for a,b in pairs),'higher':sum(a>b+1e-9 for a,b in pairs)}
    args.output.write_text(json.dumps({'seed':args.seed,'rrQuantum':args.rr_quantum,'datasets':len(records),'baselineVerified':baseline_count,'earlyPreemptions':preempts,'means':summary,'categoryMeans':by_cat,'v3ComparedWith':counts,'workloads':records},indent=2)+'\n')
    print(f'{len(records)} datasets; {len(records)*5} invariant-checked policy runs; {baseline_count} old-engine regressions; {preempts} V3 early preemptions.')
    print(f'{"Metric":25s}'+''.join(f'{p:>14s}' for p in POLICIES))
    for m in METRICS: print(f'{m:25s}'+''.join(f'{summary[p][m]:14.2f}' if summary[p][m] is not None else f'{"N/A":>14s}' for p in POLICIES))
    print('Saved',args.output)
if __name__=='__main__': main()
