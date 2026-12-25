"""how fast must one be? the same strict signals, entered 2 ... 60 seconds after them, 1-minute and 5-minute trades. late.py <app|full>"""
import sys,glob,datetime as dt,numpy as np; from strictlib import *
def prices(T):
    P={}
    for m in sorted({dt.datetime.fromtimestamp(t,dt.UTC).strftime('%Y-%m') for t in T}|{'2025-09'}):
        try: P[m]=np.load(f'd/BTCUSDT-{m}.npy',mmap_mode='r')[3]
        except FileNotFoundError: pass
    return P
def ret(P,T,d,h):
    out=np.full(len(T),np.nan)
    for m,c in P.items():
        t0=int(dt.datetime(int(m[:4]),int(m[5:]),1,tzinfo=dt.UTC).timestamp()); i=(T-t0).astype(int)+d; g=(i>=0)&(i+h<len(c))&((T-t0)>=0); out[g]=np.asarray(c)[i[g]+h]/np.asarray(c)[i[g]]-1
    return out
for tag in sys.argv[1:]:
    for nm,pat,h in (('1-minute trades','p1',60),('5-minute trades','p3',300)):
        o=np.concatenate([np.load(f) for f in sorted(glob.glob(f'd/{pat}-{tag}-?.npy'))]); T,p,y,_=o.T; sd=np.sign(p); A=app(T); tr=(sd*A['main']>=0)&(sd*A['card']>=0)
        for per in (20,75):
            k=pick(T,np.abs(p),per,tr,60); P=prices(T[k]); r=[]
            for d in (2,5,10,15,20,30,60): z=sd[k]*ret(P,T[k],d,h); z=z[np.isfinite(z)&(z!=0)]; r.append(f'{d} s {100*(z>0).mean():.1f}')
            z=sd[k]*ret(P,T[k],5,h); g=np.isfinite(z)&np.isfinite(y[k]); assert np.allclose(z[g]*1e4,(sd*y)[k][g],atol=.02); print(tag,nm,f'trend side [{per}]:',', '.join(r),flush=True)
