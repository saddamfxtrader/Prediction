"""1-13 July 2026, never seen by the second: models learned to June 2026, bars from June. july.py learn <app5|full5|app1|full1>  |  july.py show"""
import sys,numpy as np; from ml2 import *; from strictlib import *; exec([l for l in open('dev2.py') if l.startswith('APPDROP')][0]); J='2026-07'
V={'full5':[dict(seed=1),dict(seed=2,drop='^m '),dict(leaves=15,trees=500,seed=3)],'app5':[dict(drop=APPDROP,seed=6),dict(drop=APPDROP,leaves=15,trees=500,seed=8)],'app1':[dict(drop=APPDROP,seed=11,rows=1_000_000,trees=250)],'full1':[dict(seed=11,rows=1_000_000,trees=250)]}
if sys.argv[1]=='learn':
    for v in sys.argv[2:]:
        h='5s 5m' if v[-1]=='5' else '5s 1m'; G=[Model(M,h,th=4,**x) for x in V[v]]; L=month(M[-1])[0]; sc=[g.predict(L).std() if v[-1]=='5' else 1 for g in G]; X,Y,T,yn,_=month(J); np.save(f'd/july-{v}.npy',np.c_[T,sum(g.predict(X)/s for g,s in zip(G,sc))/len(G),Y[:,yn.index(h)],Y[:,yn.index(h.replace('5s','60s',1))]]); [g.g.save_model(f'd/july-{v}-{i}.txt') for i,g in enumerate(G)]; print(v,'learned',flush=True)
else:
    rng=np.random.default_rng(1)
    for v in ('app5','full5','app1','full1'):
        old=np.load(f"d/{'p3' if v[-1]=='5' else 'p1'}-{v[:-1]}-4.npy"); old=old[old[:,0]>=1782864000-30*86400]; o=np.concatenate([old,np.load(f'd/july-{v}.npy')]); T,p,y,y6=o.T; sd=np.sign(p); A=app(T); tr=(sd*A['main']>=0)&(sd*A['card']>=0)
        for nm,mk in (('trend side',tr),('any side',np.ones(len(T),bool))):
            for per in (5,20,75):
                k=pick(T,np.abs(p),per,mk,60); z=sd[k]*y[k]; z6=sd[k]*y6[k]; g=np.isfinite(z)&np.isfinite(z6); z,z6,d=z[g],z6[g],(T[k][g]//86400).astype(int); f=lambda q:100*(q[q!=0]>0).mean(); D=np.unique(d); a=np.array([((z>0)&(d==x)).sum() for x in D]); n=np.array([((z!=0)&(d==x)).sum() for x in D]); b=[(lambda i:a[i].sum()/n[i].sum())(rng.integers(0,len(D),len(D))) for _ in range(2000)]; print(f'{v} {nm} [{per}]: {len(z)} signals, {len(z)/13:.0f}/day, {f(z):.1f} ({100*np.quantile(b,.025):.0f}-{100*np.quantile(b,.975):.0f}) | a minute late {f(z6):.1f} | ties as losses {100*(z>0).mean():.1f}')
