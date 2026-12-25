"""walk forward: learn all months before, measure the next two. ml.py <horizon label> [threads]"""
import sys,time,numpy as np,lightgbm as lgb; tgt=sys.argv[1]; th=int(sys.argv[2]) if len(sys.argv)>2 else 2; t=time.time()
M=[f'{y}-{m:02d}' for y in (2025,2026) for m in range(1,13) if (y,m)<=(2026,6)]; Z={}
def get(m):
    if m not in Z: z=np.load(f'd/ml-{m}.npz'); Z[m]=(z['X'],z['Y'],z['T'],list(map(str,z['yn'])),list(map(str,z['names'])))
    return Z[m]
hz=int(tgt.split()[1][:-1]); late=tgt.replace('5s','60s'); out=[]
par=dict(objective='binary',learning_rate=.03,num_leaves=31,min_data_in_leaf=2000,feature_fraction=.3,bagging_fraction=.4,bagging_freq=1,lambda_l2=20,num_threads=th,verbose=-1,max_bin=63,seed=1)
rng=np.random.default_rng(0); imp=0
for f in range(8,18,2):
    A=[];B=[]
    for m in M[:f]:
        X,Y,T,yn,names=get(m); y=Y[:,yn.index(tgt)]; k=np.isfinite(y)&(y!=0); k&=rng.random(len(k))<min(1,8/f)
        if m==M[f-1]: k&=T<T[-1]-hz*60-120
        A.append(X[k]); B.append(y[k]>0)
    g=lgb.train(par,lgb.Dataset(np.concatenate(A),np.concatenate(B).astype(np.float32),free_raw_data=True),300); imp=imp+g.feature_importance('gain'); del A,B
    for m in M[f:f+2]:
        X,Y,T,yn,names=get(m); p=g.predict(X); out.append(np.c_[T,p,Y[:,yn.index(tgt)],Y[:,yn.index(late)]])
    for m in M[:max(0,f-8)]: Z.pop(m,None)
o=np.concatenate(out); np.save(f'd/pred-{hz}.npy',o)
days=len(np.unique(o[:,0]//86400)); q=np.abs(o[:,1]-.5); order=np.argsort(-q); sd=np.sign(o[:,1]-.5); txt=[]
for per in (1,5,20,75,200): k=order[:per*days]; k=k[np.isfinite(o[k,2])&np.isfinite(o[k,3])]; w=lambda c:100*np.mean((sd[k]*o[k,c]>0)[o[k,c]!=0]); txt.append(f'{per}/d {w(2):.1f}|{w(3):.1f}')
print(tgt,'all',f'{100*np.mean((sd*o[:,2]>0)[np.nan_to_num(o[:,2])!=0]):.1f}','  '.join(txt),round(time.time()-t),'s',flush=True); s=np.argsort(-imp)[:18]; print('   ',[names[i] for i in s],flush=True)
