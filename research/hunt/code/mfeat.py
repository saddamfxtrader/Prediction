"""ML measures every STEP seconds of a month, from what was known at that second. mfeat.py <month>"""
import sys,numpy as np; from datetime import datetime,timezone as Z; from numba import njit
m=sys.argv[1]; STEP=20; y,mo=map(int,m.split('-')); ts=lambda y,mo:int(datetime(y,mo,1,tzinfo=Z.utc).timestamp()); t0=ts(y,mo); pm=f'{y-(mo==1)}-{(mo-2)%12+1:02d}'; nm=f'{y+mo//12}-{mo%12+1:02d}'
def ld(s,k): 
    try: return np.load(f'd/{s}-{k}.npy',mmap_mode='r')
    except FileNotFoundError: return None
PRE=2*86400; POST=2*3600
def join(s):
    a=ld(s,pm); b=ld(s,m); c=ld(s,nm); L=[a[:,-PRE:] if a is not None else np.repeat(b[:,:1],PRE,1)*np.array([1,1,1,1,0,0,0],np.float32)[:,None],b]; L.append(c[:,:POST] if c is not None else np.full((7,POST),np.nan,np.float32)); return np.concatenate(L,1).astype(np.float64)
B=join('BTCUSDT'); E=join('ETHUSDT'); o,h,l,c,v,b,n=B; N=len(c); s=np.arange(PRE,N-POST,STEP) # row k: known up to and with second s-1
j=s-1; F={}; cs=lambda x:np.r_[0,np.cumsum(np.nan_to_num(x))]; lc=np.log(c); le=np.log(E[3]); D=np.r_[0,np.diff(lc)]; V2=cs(D**2); sg=lambda w:np.sqrt((V2[s]-V2[s-w])/w)+1e-7
vol=sg(3600); F['vol 1h']=vol*1e4; F['vol 5m/1h']=sg(300)/vol; F['vol 30s/5m']=sg(30)/sg(300); F['vol 1h/1d']=vol/sg(86400); F['vol 15m/4h']=sg(900)/sg(14400)
for w in (1,3,5,10,20,30,60,120,180,300,600,900,1800,3600,7200,14400,43200,86400): F[f'ret {w}']=(lc[j]-lc[j-w])/vol/np.sqrt(w)
cv,cb,cn=cs(v),cs(b),cs(n); r=lambda a,w:a[s]-a[s-w]; big=cs(np.where(n>0,(2*b-v)*np.sqrt(np.maximum(v,0)),0))
for w in (3,10,30,60,180,300,900,3600,14400): F[f'takers {w}']=(2*r(cb,w)-r(cv,w))/np.maximum(r(cv,w),1e-6)
for w in (10,60,300,900): F[f'volume {w}']=np.log((r(cv,w)/w+1e-6)/(r(cv,14400)/14400+1e-6)); F[f'trades {w}']=np.log((r(cn,w)/w+1e-3)/(r(cn,14400)/14400+1e-3))
for w in (60,300): F[f'big takers {w}']=r(big,w)/np.maximum(r(cv,w),1e-6)
@njit
def ext(x,w,s,mx):
    o=np.empty(len(s)); q=np.empty(len(x),np.int64); a=b=0; k=0
    for i in range(len(x)):
        while b>a and ((x[q[b-1]]<=x[i]) if mx else (x[q[b-1]]>=x[i])): b-=1
        q[b]=i; b+=1
        while q[a]<=i-w: a+=1
        if k<len(s) and s[k]-1==i: o[k]=x[q[a]]; k+=1
    return o
@njit
def ema(x,w,s):
    e=x[0]; g=2/(w+1); o=np.empty(len(s)); k=0
    for i in range(len(x)):
        e+=g*(x[i]-e)
        if k<len(s) and s[k]-1==i: o[k]=e; k+=1
    return o
for w in (60,300,900,3600,14400,86400): hh,ll=ext(h,w,s,True),ext(l,w,s,False); F[f'place {w}']=(c[j]-ll)/np.maximum(hh-ll,1e-2); F[f'range {w}']=np.log(hh/ll)/vol/np.sqrt(w)
Em={w:ema(lc,w,s) for w in (30,120,600,1800,3600*2,3600*5,3600*24)}
for w,e in Em.items(): F[f'from ema {w}']=(lc[j]-e)/vol/np.sqrt(w)
F['H1 9-21']=(ema(lc,3600*9,s)-ema(lc,3600*21,s))/vol/300; F['M15 9-21']=(ema(lc,900*9,s)-ema(lc,900*21,s))/vol/150; F['M5 9-21']=(ema(lc,300*9,s)-ema(lc,300*21,s))/vol/85; F['M1 9-21']=(ema(lc,60*9,s)-ema(lc,60*21,s))/vol/38
up,dn=np.maximum(D,0),np.maximum(-D,0)
for w in (60,300,900,2700,3600*3): u,d=ema(up,w,s),ema(dn,w,s); F[f'rsi {w}']=u/(u+d+1e-12)
cp=cs(c*v)
for w in (300,1800,14400,86400): F[f'from vwap {w}']=(c[j]/np.maximum(r(cp,w)/np.maximum(r(cv,w),1e-6),1)-1)/vol/np.sqrt(w)
for w in (60,300): F[f'zigzag {w}']=(lc[j]-lc[j-w])/(cs(np.abs(D))[s]-cs(np.abs(D))[s-w]+1e-7)
DE=np.r_[0,np.diff(le)]; VE=cs(DE**2); ve=np.sqrt((VE[s]-VE[s-3600])/3600)+1e-7; ev,eb=cs(E[4]),cs(E[5])
for w in (1,3,5,10,30,60,300,900,3600): F[f'eth {w}']=(le[j]-le[j-w])/ve/np.sqrt(w); F[f'eth-btc {w}']=F[f'eth {w}']-(lc[j]-lc[j-w])/vol/np.sqrt(w)
for w in (10,60,300): F[f'eth takers {w}']=(2*r(eb,w)-r(ev,w))/np.maximum(r(ev,w),1e-6)
T=t0-PRE+s; z=np.load('d/slow.npz')
def asof(a,late): i=np.searchsorted(a[:,0],T,side='right')-1; ok=(i>=0); x=a[np.maximum(i,0)].copy(); x[~ok|(T-x[:,0]>late)]=np.nan; return i,x
fu=z['fut']; i,x=asof(fu,180); mc=np.log(fu[:,1]); q=c[np.clip((x[:,0]-1-(t0-PRE)-1).astype(float),0,N-1).astype(int)] if np.isfinite(x[:,0]).all() else c[np.clip(np.nan_to_num(x[:,0]-2-(t0-PRE)),0,N-1).astype(int)]
F['basis']=(np.log(x[:,1])-np.log(q))*1e4; fv,fb=cs(fu[:,2]),cs(fu[:,3])
for w in (1,5,15,60,240): a=np.maximum(i+1-w,0); F[f'fut takers {w}m']=(2*(fb[i+1]-fb[a])-(fv[i+1]-fv[a]))/np.maximum(fv[i+1]-fv[a],1e-6); F[f'fut volume {w}m']=np.log((fv[i+1]-fv[a])/w/np.maximum((fv[i+1]-fv[np.maximum(i-1439,0)])/1440,1e-6)+1e-6)
bs=F['basis']; k=[int(w//STEP) for w in (300,3600)]
for w,kk in zip((300,3600),k): F[f'basis move {w}']=bs-np.r_[np.full(kk,np.nan),bs[:-kk]]
pr=z['prem']; i,x=asof(pr,180); F['premium']=x[:,1]*1e4
for w in (5,60,480): F[f'premium move {w}m']=(x[:,1]-pr[np.maximum(i-w,0),1])*1e4
me=z['met']; i,x=asof(me,900); oi=np.log(np.maximum(me[:,1],1))
for w in (1,3,12,48,288): F[f'oi {w*5}m']=(oi[i]-oi[np.maximum(i-w,0)])*1e3
for q,nn in ((3,'top count'),(4,'top sum'),(5,'all count'),(6,'taker ratio')): F[nn]=np.log(np.maximum(x[:,q],1e-3)); F[nn+' move 1h']=F[nn]-np.log(np.maximum(me[np.maximum(i-12,0),q],1e-3))
bk=z['book']; co=list(z['cols']); i,x=asof(bk,120); col=lambda a,p:a[:,1+co.index(p)]
for p in (.2,1.,2.,5.): f=lambda a:np.log(np.maximum(col(a,-p),1)/np.maximum(col(a,p),1)); F[f'book {p}']=f(x); F[f'book {p} move 5m']=f(x)-f(bk[np.maximum(i-10,0)])
F['book size']=np.log(np.maximum(col(x,-1.)+col(x,1.),1))
F['in M1']=T%60; F['in M5']=T%300; F['in M15']=T%900; F['in H1']=T%3600; F['hour']=(T%86400)/3600; F['weekday']=(T//86400+3)%7
for w in (300,900,3600): st=(T//w)*w-(t0-PRE); F[f'bar {w} move']=(lc[j]-np.log(o[np.minimum(st,N-1)]))/vol/np.sqrt(w)
Y={}
for dl in (5,60):
    for hz in (1,3,5,10,15,30,60): a=s+dl; e=a+hz*60; x=np.where(e<N,c[np.minimum(e,N-1)]/c[a]-1,np.nan); Y[f'{dl}s {hz}m']=x*1e4
exec(open('join.py').read())
names=list(F); X=np.stack([np.asarray(F[q],np.float32) for q in names],1); X[~np.isfinite(X)]=np.nan
np.savez(f'd/ml-{m}.npz',X=X,names=names,T=T,Y=np.stack([Y[q] for q in Y],1).astype(np.float32),yn=list(Y),price=c[j].astype(np.float32)); print(m,X.shape,'nan',np.isnan(X).mean().round(3),flush=True)
