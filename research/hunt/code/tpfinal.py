"""take profit / stop loss, final: all signals, and one position at a time; against entering at random moments; months; losing runs. tpfinal.py <pred files...>"""
import sys,numpy as np,datetime as dt; from strictlib import *
o=np.concatenate([np.load(f) for f in sys.argv[1:]]); o=o[np.argsort(o[:,0])]; T,p=o[:,0],o[:,1]; mon=lambda x:dt.datetime.fromtimestamp(x,dt.UTC).strftime('%Y-%m'); ms=sorted({mon(x) for x in T[::4000]}); Z=[np.load(f'd/tp-{m}.npz') for m in ms]; cb=Z[0]['cb']; R=np.concatenate([z['R'] for z in Z]); H=np.concatenate([z['M'] for z in Z])
assert np.array_equal(np.concatenate([np.load(f'd/ml-{m}.npz')['T'] for m in ms]),T); side=(p<0).astype(int); sd=np.sign(p); A=app(T); trend=(sd*A['main']>=0)&(sd*A['card']>=0); D=np.unique(T//86400); first=D[30]*86400; nd=len(D)-30
pf=lambda v:v[v>0].sum()/max(1e-9,-v[v<0].sum())
def run(v): 
    st=mx=0
    for a in v: st=st+1 if a<0 else 0; mx=max(mx,st)
    return mx
for nm,mk in (('any side',np.ones(len(T),bool)),('trend side',trend)):
    for per in (75,):
        k=pick(T,np.abs(p),per,mk,60)
        for c in (6,7,10,11):
            x=R[k,side[k],c].astype(float); h=H[k,side[k],c]; g=np.isfinite(x); one=[]; end=0
            for j in np.flatnonzero(g):
                if T[k[j]]>=end: one.append(j); end=T[k[j]]+5+60*h[j]
            r=np.arange(len(T))[(T>=first)&mk][::97]; y=R[r,side[r]^(np.random.default_rng(0).random(len(r))<.5),c].astype(float); y=y[np.isfinite(y)]
            for lb,s in (('all signals',np.flatnonzero(g)),('one position at a time',np.array(one))):
                w=x[s]; mm=np.array([mon(t) for t in T[k[s]]]); print(f'{nm} TP {cb[c][0]:.0f} SL {cb[c][1]:.0f} {lb}: {len(w)/nd:.0f}/day win {100*(w>0).mean():.1f} (random entry {100*(y>0).mean():.1f}) a trade {w.mean():+.2f} bps (random {y.mean():+.2f}) PF fee 0/0.02/0.04 %: {pf(w):.2f}/{pf(w-2):.2f}/{pf(w-4):.2f} longest losing run {run(w)} held {h[s].mean():.0f} min | months win/PF '+' '.join(f'{100*(w[mm==m]>0).mean():.0f}/{pf(w[mm==m]):.2f}' for m in np.unique(mm)))
