import sys,numpy as np,lightgbm as lgb
z=np.load('pack.npz'); X,Y,F,P,sg,nm=z['X'],z['Y'],z['F'],z['P'],z['sg'],list(z['nm']); bl=F//1000000000
def cv(use,leaves,trees,lr,mono=False,ll=20):
    ix=[nm.index(a) for a in use]; A=X[:,ix]; s=sg[ix]; par=dict(objective='cross_entropy',learning_rate=lr,num_leaves=leaves,min_data_in_leaf=2000,feature_fraction=1. if len(ix)<16 else .6,bagging_fraction=.6,bagging_freq=1,lambda_l2=ll,num_threads=1,verbose=-1,max_bin=63)
    if mono: par['monotone_constraints']=[1 if a[0] in 'dvpme' or a.endswith('dir') or a.endswith('len') else 0 for a in use]
    out=np.zeros((len(A),2))
    for q in range(4):
        te=bl%4==q; tr=~te; m=lgb.train(par,lgb.Dataset(np.concatenate([A[tr],A[tr]*s]),np.concatenate([Y[tr,0],Y[tr,1]])),trees); out[te,0]=m.predict(A[te],num_threads=1); out[te,1]=m.predict(A[te]*s,num_threads=1)
    p=np.clip(out,1e-4,1-1e-4); L=-(Y*np.log(p)+(1-Y)*np.log(1-p)); f=p.ravel(); y=Y.ravel(); o=np.argsort(-f); c=np.cumsum(y[o])/np.arange(1,len(y)+1); n=np.where(c>=.9)[0]; big=100*2*(n[-1]+1)/len(y)*1. if len(n) else 0
    return L.mean(),big/1.
JOB={'a':[('all',nm,15,100,.08),('all',nm,31,200,.05)],
'b':[('8',['d1','v1','p0.5','d0.75','e0.5','m0.5','d1.45','w0.5'],q,t,.08) for q,t in ((2,300),(4,150),(8,100),(15,80))],
'c':[('12',['d1','v1','p0.5','d0.75','e0.5','m0.5','d1.45','w0.5','z0.5len','w1','p1','v0.75'],q,t,.08) for q,t in ((2,300),(4,150),(8,100),(15,80))],
'd':[('16',['d1','v1','p0.5','d0.75','e0.5','m0.5','d1.45','w0.5','z0.5len','w1','p1','v0.75','z1age','z0.7len','w2','m0.25'],q,t,.08) for q,t in ((4,150),(8,100),(15,80))]}
for n,u,l,t,lr in JOB[sys.argv[1]]: a,b=cv(u,l,t,lr); print(f'{n:4s} leaves {l:2d} trees {t:3d}: loss {a:.5f}  lit at 90% right {b:.2f}%',flush=True)
