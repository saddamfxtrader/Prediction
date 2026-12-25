"""lock3.py choose: the 10 best on 2024 (>= 1 a day, a minute late and at once averaged), two per frequency band -> r/locked.json. lock3.py test: once on BTC 2025-01..2026-07-13 and SOL, BNB, XRP"""
import sys,json,os,hashlib,numpy as np; from check import *
thr=json.load(open('thr-trend.json')); nm=lambda J,c:' & '.join(f"{J['names'][thr[j][0]]} {'<=' if thr[j][1]<0 else '>='} {thr[j][2]:.3g}" for j in c if j>=0)
if sys.argv[1]=='choose':
    J,_=bits('trend'); JC,BC=bits('trend-c24'); BC=np.asarray(BC); L=[]
    for d in (2,3,4,5):
        R=np.fromfile(f'r/trend-{d}.bin',RT); o=count(BC,R['c'].astype(np.int64)); q=(o[:,1]+o[:,2])/np.maximum(2*o[:,0],1); L+=[(q[i],o[i,0]/JC['days'],R['s'][i],R['n'][i]/J['days'],R['c'][i].tolist()) for i in range(len(R)) if o[i,0]>=JC['days']]
    out=[]
    for a,b in ((1,5),(5,15),(15,50),(50,100),(100,300)):
        k=[x for x in L if a<=x[1]<b and a*.6<=x[3]<b*1.6]; k.sort(key=lambda x:-(x[0]+x[2])); used=[]
        for x in k:
            s=set(x[4])-{-1}
            if all(len(s&u)<2 for u in used): used.append(s); out.append(dict(band=[a,b],c=x[4],learn=float(x[2]),y24=float(x[0]),pd=float(x[1])))
            if len(used)==2: break
    json.dump(out,open('r/locked.json','w'),indent=1); print(hashlib.sha256(open('r/locked.json','rb').read()).hexdigest())
    for r in out: print(r['band'],f"learned {100*r['learn']:.1f} 2024 {100*r['y24']:.1f} {r['pd']:.0f}/d",nm(J,r['c']))
else:
    J,_=bits('trend'); L=json.load(open('r/locked.json')); C=np.array([r['c'] for r in L],np.int64); res={}
    for u in ('t25','SOL','BNB','XRP'): Ju,B=bits(f'trend-{u}'); o=count(np.asarray(B),C); res[u]=[(100*o[i,1]/max(1,o[i,0]),100*o[i,2]/max(1,o[i,0]),o[i,0]/Ju['days']) for i in range(len(L))]
    for i,r in enumerate(L): print(r['band'],f"learned {100*r['learn']:.1f} 2024 {100*r['y24']:.1f} | "+' | '.join(f'{u} {a:.1f}/{b:.1f} {d:.0f}/d' for u in res for a,b,d in [res[u][i]]),nm(J,r['c']))
