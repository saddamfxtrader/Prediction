"""the small formula for all nine places: learned on left-out blocks (4) and once on everything (all). saves its answers"""
import sys,one,numpy as np,lightgbm as lgb,time
from one import *
USE=['d1','v1','p0.5','e0.5','m0.5','w0.5','z0.5len','z1age']; MONO=[1,1,1,1,1,0,1,0]
PAR=dict(objective='cross_entropy',learning_rate=.18,num_leaves=8,min_data_in_leaf=2000,bagging_fraction=.6,bagging_freq=1,lambda_l2=20,num_threads=4,verbose=-1,max_bin=63,monotone_constraints=MONO,monotone_constraints_method='advanced',seed=7,deterministic=True)
def learn():
    z=np.load('pack.npz'); nm=list(z['nm']); ix=[nm.index(a) for a in USE]; A,s,Y,bl=z['X'][:,ix],z['sg'][ix],z['Y'],z['F']//1000000000; M=[]
    for q in range(5):
        tr=bl%4!=q; M.append(lgb.train(PAR,lgb.Dataset(np.concatenate([A[tr],A[tr]*s]),np.concatenate([Y[tr,0],Y[tr,1]])),40))
    M[4].save_model('formula.txt'); return M,s
if __name__=='__main__':
    t0=time.time(); M,s=learn(); print('learned',round(time.time()-t0),flush=True)
    for tf in MS:
        sp,_=spans(tf)
        for k,f,L,v in sp:
            for d in DEP:
                X,_,nm=rel(k,d); X=X[:,[nm.index(a) for a in USE]]; p=np.zeros((k.n,2),np.float32); w=pur(f,[])
                for q in range(5):
                    if q<4: i=np.where((f>=0)&(f%4==q))[0]
                    elif v: i=np.arange(v[0]-300,v[1])
                    else: continue
                    if tf=='M1' and q<4: i=i[i>=L[-1][0]] if k.span=='b' else i[:0]
                    if len(i): p[i,0]=M[q].predict(X[i],num_threads=4); p[i,1]=M[q].predict(X[i]*s,num_threads=4)
                np.save(f'f-{k.span}-{tf}-{d}.npy',p)
        print(tf,round(time.time()-t0),flush=True)
