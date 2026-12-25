"""five coins, minute candles, learned to 2025-08, measured once 2025-09..2026-06. ml5.py <rows>"""
import sys,time,datetime as dt,numpy as np,lightgbm as lgb; t0=time.time(); S=''
SRC=dict(BTC=[('L22','d/btc-2020-2024.f64'),('L23','d/btc-2020-2024.f64'),('C24','d/btc-2020-2024.f64'),('T25','d/btc-2024-2026.f64')],ETH=[(q,'d/ETHUSDT.f64') for q in ('ETA','ETB','ETC')],SOL=[('SOL','d/SOLUSDT.f64')],BNB=[('BNB','d/BNBUSDT.f64')],XRP=[('XRP','d/XRPUSDT.f64')]); ms=lambda s:dt.datetime.fromisoformat(s).replace(tzinfo=dt.UTC).timestamp()*1000; CUT,END=ms('2025-09-01'),ms('2026-07-01'); rows=int(sys.argv[1]); rng=np.random.default_rng(5); C={}
def ret(f,T,d):
    if f not in C: C[f]=np.fromfile(f).reshape(-1,7)[:,[0,1,4]]
    a=C[f]; i=np.searchsorted(a[:,0],T)+d; j=np.minimum(i+4,len(a)-1); i=np.minimum(i,len(a)-1); return (a[j,2]/a[i,1]-1)*1e4
def load(n): z=np.load(f'f/{n}.meta.npz'); return np.load(f'f/{n}.X.npy',mmap_mode='r'),z['T'],len(z['sn']),list(map(str,z['sn']))+list(map(str,z['pn']))
per=rows//12; A=[];Y=[]
for c,L in SRC.items():
    for n,f in L:
        X,T,ns,names=load(n); k=np.flatnonzero(T<CUT-6*60000)
        if len(k)<1000: continue
        q=per*(1 if c in('BTC','ETH') else 2); k=np.sort(rng.choice(k,min(q,len(k)),False)); lo,hi=k[0],k[-1]+1; r=ret(f,T[k],0)
        x=np.empty((len(k),len(names)),np.float32)
        for j in range(len(names)): x[:,j]=np.asarray(X[j,lo:hi])[k-lo]
        # one sigma of a 5-minute move, from the last day's M5 ranges, known at the time: the coin's own recent moves
        rr=np.abs(ret(f,T[k]-5*60000,0)); sg=np.median(rr)*1.48+1e-6; A.append(x); Y.append(.5+.5*np.tanh(r/sg*.9)); print(c,n,len(k),round(time.time()-t0),flush=True)
n=sum(map(len,A)); F=np.empty((2*n,len(names)),np.float32); i=0
for x in A: F[i:i+len(x)]=x; F[n+i:n+i+len(x)]=x; F[n+i:n+i+len(x),:ns]*=-1; i+=len(x)
A=None; y=np.concatenate(Y); D=lgb.Dataset(F,np.r_[y,1-y].astype(np.float32),free_raw_data=True)
g=lgb.train(dict(objective='cross_entropy',learning_rate=.04,num_leaves=31,min_data_in_leaf=1500,feature_fraction=.2,bagging_fraction=.4,bagging_freq=1,lambda_l2=20,num_threads=2,verbose=-1,max_bin=63,seed=9),D,350); g.save_model('d/ml5.txt'); del F,D; print('learned',round(time.time()-t0),flush=True)
out=[]
for ci,(c,L) in enumerate(SRC.items()):
    for n_,f in L:
        X,T,ns,names=load(n_); k=np.flatnonzero((T>=CUT)&(T<END))
        if not len(k): continue
        for s in range(0,len(k),50000):
            q=k[s:s+50000]; x=np.asarray(X[:,q[0]:q[-1]+1])[:,q-q[0]].T.astype(np.float32); m=x.copy(); m[:,:ns]*=-1; p=(g.predict(x,raw_score=True)-g.predict(m,raw_score=True))/2; I=[names.index('app M15.main.side'),names.index('app card')]; out.append(np.c_[T[q]/1000,np.full(len(q),ci),p,ret(f,T[q],0),ret(f,T[q],1),x[:,I]])
    print(c,'measured',round(time.time()-t0),flush=True)
np.save('d/ml5.npy',np.concatenate(out))
