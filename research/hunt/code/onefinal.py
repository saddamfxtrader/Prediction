"""one-minute trades, strict: bar from the 30 days before, one signal a minute at most. ties: left out, and as losses. how large are the moves?"""
import sys,glob,datetime as dt,numpy as np; from strictlib import *; rng=np.random.default_rng(1)
for tag in sys.argv[1:]:
    fs=sorted(glob.glob(f'd/p1-{tag}-?.npy')); o=np.concatenate([np.load(f) for f in fs]); T,p,y5,y60=o.T; sd=np.sign(p); A=app(T); tr=(sd*A['main']>=0)&(sd*A['card']>=0); nd=len(np.unique(T//86400))-30; print(tag,len(fs),'folds, usual 1-minute move',np.nanmedian(np.abs(y5)).round(2),'bps')
    for nm,mk in (('trend side',tr),('any side',np.ones(len(T),bool))):
        for per in (5,20,75,150):
            k=pick(T,np.abs(p),per,mk,60); z=sd[k]*np.nan_to_num(y5[k]); z6=sd[k]*np.nan_to_num(y60[k]); f=lambda v:100*(v[v!=0]>0).mean(); day=(T[k]//86400).astype(int); D=np.unique(day); a=np.array([((z>0)&(day==d)).sum() for d in D]); n=np.array([((z!=0)&(day==d)).sum() for d in D]); b=[(lambda i:a[i].sum()/n[i].sum())(rng.integers(0,len(D),len(D))) for _ in range(1000)]
            mm=np.array([dt.datetime.fromtimestamp(t,dt.UTC).strftime('%y-%m') for t in T[k]]); end=0; s=0; R=[]; cur=0; st=mx=0
            for t,v in zip(T[k],z):
                if t<end or v==0: continue
                end=t+65; g=(1,2)[s]*np.sign(v); cur+=g
                if v>0 or s: R.append(cur); cur=0; s=0
                else: s=1
            for v in z: st=st+1 if v<0 else 0; mx=max(mx,st)
            R=np.array(R); print(f'{nm} [{per}]: {len(k)/nd:.0f}/day, {f(z):.1f} ({100*np.quantile(b,.025):.1f}-{100*np.quantile(b,.975):.1f}), ties as losses {100*(z>0).mean():.1f}, a minute late {f(z6):.1f}, median move {np.median(np.abs(z)):.2f} bps, mean {z.mean():+.2f}, losing run {mx} | rounds {len(R)/nd:.0f}/day won {100*(R>0).mean():.1f} | '+' '.join(f'{m} {f(z[mm==m]):.0f}' for m in np.unique(mm)))
