#!/usr/bin/env python3
"""Local integration smoke test. No dependencies and no persistent server."""
import json, sys, threading, time, urllib.request, urllib.error
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import server
from benchmark import verify

def main():
    http=server.HTTPServer(('127.0.0.1',0),server.Handler)
    worker=threading.Thread(target=http.serve_forever,daemon=True);worker.start()
    def req(path,data=None,host='127.0.0.1:8000'):
        headers={'Host':host}
        if data is not None:headers['Content-Type']='application/json'
        return urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{http.server_port}'+path,data=data,headers=headers),timeout=10).read()
    try:
        assert b'Machine observatory' in req('/')
        a=json.loads(req('/api/monitor'));time.sleep(.2);b=json.loads(req('/api/monitor'))
        assert a['cpuPercent'] is None and 0<=b['cpuPercent']<=100
        assert b['memory']['totalMiB']>0
        try:req('/api/monitor',host='example.invalid');raise AssertionError('Host guard missing')
        except urllib.error.HTTPError as e:assert e.code==403
        rows=[('P1',0,8,300,1),('P2',0,4,200,1),('P3',1,10,400,1),('P4',2,3,200,1),('P5',3,5,300,0),('P6',0,5,200,0)]
        payload={'capacity':1000,'quantum':2,'processes':[dict(id=i,at=a,bt=b,mem=m,interactive=bool(f)) for i,a,b,m,f in rows]}
        out=json.loads(req('/api/simulate',json.dumps(payload).encode()))
        assert len(out['results'])==5
        for r in out['results']:verify(r,1000,rows)
        v3=out['results'][-1];p={x['id']:x for x in v3['processes']}
        assert p['P2']['ct']==8 and p['P3']['admitted']==8
        print('PASS: static frontend, telemetry, CPU deltas, local host guard, five-policy API and V3 memory-release invariants.')
    finally:http.shutdown();http.server_close();worker.join()
if __name__=='__main__':main()
