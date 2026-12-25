"""95 % band by whole days (signals of one day lean on each other), locked models. band.py"""
import glob,numpy as np; from strictlib import *; rng=np.random.default_rng(1)
for tag in ('app','full'):
    o=np.concatenate([np.load(f) for f in sorted(glob.glob(f'd/p3-{tag}-?.npy'))]); T,p,y5,y60=o.T; sd=np.sign(p); A=app(T); tr=(sd*A['main']>=0)&(sd*A['card']>=0)
    for per in (5,20,75,300):
        k=pick(T,np.abs(p),per,tr,60); day=(T[k]//86400).astype(int); r=[]
        for y in (y5,y60):
            w=np.sign(np.nan_to_num(sd[k]*y[k])); D=np.unique(day); a=np.array([((w>0)&(day==d)).sum() for d in D]); n=np.array([((w!=0)&(day==d)).sum() for d in D]); b=[(lambda i:a[i].sum()/n[i].sum())(rng.integers(0,len(D),len(D))) for _ in range(2000)]; r.append(f'{100*a.sum()/n.sum():.1f} ({100*np.quantile(b,.025):.1f}-{100*np.quantile(b,.975):.1f})'); 
            if y is y5: pos=(a>n/2).mean(); nz=len(D)
        c=np.bincount(day-day.min()); print(f'{tag} trend side {per}/d: {r[0]} | a minute late {r[1]} | days with signals {nz}/273, days above half {100*pos:.0f} %, signals on a day: median {np.median(n):.0f}, middle half {np.quantile(n,.25):.0f}-{np.quantile(n,.75):.0f}')
