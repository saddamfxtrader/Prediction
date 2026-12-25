"""mirror-true boosting on 288 measures. import: fit(months, target, kind), predict"""
import sys,time,re,numpy as np,lightgbm as lgb
M=[f'{y}-{m:02d}' for y in range(2023,2027) for m in range(1,13) if (y,m)<=(2026,6)]
PLAIN=re.compile(r'^(vol |volume|trades|range|fut volume|book size|in M|in H|hour|weekday|oi )'); HALF=re.compile(r'^(place|rsi) '); CENTER=re.compile(r'^(basis|premium|top count|top sum|all count|taker ratio|book [0-9.]+)$')
def month(m): z=np.load(f'd/ml-{m}.npz'); return z['X'],z['Y'],z['T'],list(map(str,z['yn'])),list(map(str,z['names']))
def kinds(names): return np.array([0 if PLAIN.match(n) else 2 if HALF.match(n) else 3 if CENTER.match(n) else 1 for n in names])
def mirror(X,k,mu): Z=X.copy(); Z[:,k==1]*=-1; Z[:,k==2]=1-Z[:,k==2]; c=k==3; Z[:,c]=2*mu[c]-Z[:,c]; return Z
class Model:
    def __init__(s,months,tgt,soft=True,rows=1_500_000,trees=300,leaves=31,seed=1,th=4,lr=.03,mind=2000,drop=None,ff=.25):
        rng=np.random.default_rng(seed); A=[];B=[]; hz=int(tgt.split()[1][:-1]); per=rows//len(months)
        for m in months:
            X,Y,T,yn,names=month(m); y=Y[:,yn.index(tgt)]; k=np.flatnonzero(np.isfinite(y)&(y!=0)&(T<T[-1]-hz*60-120)); k=np.sort(rng.choice(k,min(per,len(k)),False)); A.append(X[k]); sd=X[k][:,names.index('vol 1h')]*np.sqrt(hz*60); B.append(np.c_[y[k],y[k]/sd])
        X=np.concatenate(A); Y=np.concatenate(B); s.names=names; s.k=kinds(names); s.mu=np.nanmean(X,0); s.use=np.array([not (drop and re.match(drop,n)) for n in names])
        t=.5+.5*np.tanh(Y[:,1]*.9) if soft else (Y[:,0]>0).astype(float); X2=np.concatenate([X,mirror(X,s.k,s.mu)])[:,s.use]; del X,A; y2=np.r_[t,1-t].astype(np.float32)
        s.g=lgb.train(dict(objective='cross_entropy',learning_rate=lr,num_leaves=leaves,min_data_in_leaf=mind,feature_fraction=ff,bagging_fraction=.3,bagging_freq=1,lambda_l2=20,num_threads=th,verbose=-1,max_bin=63,seed=seed),lgb.Dataset(X2,y2,free_raw_data=True),trees)
    def predict(s,X): return (s.g.predict(X[:,s.use],raw_score=True)-s.g.predict(mirror(X,s.k,s.mu)[:,s.use],raw_score=True))/2
def tops(p,y5,y60,T,pers=(1,5,20,75,200)):
    days=len(np.unique(T//86400)); o=np.argsort(-np.abs(p)); sd=np.sign(p); r=[]
    for per in pers: k=o[:per*days]; f=lambda y:(lambda z:100*np.mean(z[np.isfinite(z)&(z!=0)]>0))(sd[k]*y[k]); r.append(f'{per}/d {f(y5):.1f}|{f(y60):.1f}')
    return '  '.join(r)
