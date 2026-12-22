"""all three depths of one timeframe with small models: the rule in the app against the learned chance at the same share of right answers. argv tf"""
import sys,time,lightgbm as lgb
from feat import *
tf=sys.argv[1]; UP={'M1':'M5','M5':'M15'}.get(tf); t0=time.time()
SM=['v2','v4','v6','v13','v20','v30','v55','v80','d4','d13','d39','d55','d80','p24','p55','p110','p220','m1','m2','m3','m6','m12','m48','m96','r12','r24','e12','e24','w55','w110','a3','a14','b','wk','z01.0_0','z01.0_1','z01.0_2','z01.0_3','z01.0_4','z01.0_5','z11.0_0','z11.0_1','z11.0_2','z11.0_3','z11.0_4','z11.0_5','z20.5_0','z20.5_1','z20.5_2','z20.5_3','z21.0_0','z21.0_1','z21.0_2','z21.0_3','z21.0_4','z21.0_5']+([f'{UP}.{x}' for x in ('v13','v55','d55','m12','p55','z21.0_0','z21.0_1','z21.0_4','z21.0_5','z11.0_0','z11.0_1')] if UP else [])
W=1500; D_=[]
for s,parts,val in (('a',[('2022-01-04','2022-12-31')],None),('b',[('2024-01-04','2025-01-01'),('2025-01-04','2025-12-01')],('2025-12-04','2026-05-31'))):
    k=load(s,tf); us=(load(s,UP),) if UP else (); X,sg,nm=build(k,us); ix=[nm.index(x) for x in SM]; X=X[:,ix]; sg=sg[ix]; L=[when(k,*p) for p in parts]; f,n=folds(k,L); D_.append((k,X,f,n,L,when(k,*val) if val else None))
print(tf,'ready',round(time.time()-t0),flush=True)
off=D_[0][3]; D_[1]=(D_[1][0],D_[1][1],np.where(D_[1][2]>=0,D_[1][2]+off,-1),D_[1][3],D_[1][4],D_[1][5]); nB=off+D_[1][3]
def pur(f,te):
    bad=np.isin(f,te); 
    for q in np.where(np.diff(bad.astype(int))!=0)[0]: bad[max(0,q-W):q+W]=True
    return (f>=0)&~bad
st={'M1':25,'M5':4,'M15':1}[tf]; par=dict(objective='cross_entropy',learning_rate=.08,num_leaves=15,min_data_in_leaf=600,feature_fraction=.6,bagging_fraction=.6,bagging_freq=1,lambda_l2=20,num_threads=2,verbose=-1,max_bin=63)
for d,j in DEP.items():
    def train(te):
        A=[];Y=[]
        for k,X,f,*_ in D_: i=np.where(pur(f,te))[0][::st]; A+=[X[i],X[i]*sg]; Y+=[(k.A[j][i]==1)*.5+(k.B[j][i]==1)*.5,(k.A[j][i]==-1)*.5+(k.B[j][i]==-1)*.5]
        return lgb.train(par,lgb.Dataset(np.concatenate(A),np.concatenate(Y)),60)
    P=[np.zeros((k.n,2)) for k,*_ in D_]
    for q in range(4):
        te=[x for x in range(nB) if x%4==q]; m=train(te)
        for (k,X,f,*_),p in zip(D_,P): i=np.where(np.isin(f,te))[0]; p[i,0]=m.predict(X[i],num_threads=2); p[i,1]=m.predict(X[i]*sg,num_threads=2)
    m=train([]); v=D_[1][5]; i=np.arange(v[0]-200,v[1]); X=D_[1][1]; P[1][i,0]=m.predict(X[i],num_threads=2); P[1][i,1]=m.predict(X[i]*sg,num_threads=2)
    Rg=[(D_[0][0],P[0],D_[0][4][0]),(D_[1][0],P[1],D_[1][4][0]),(D_[1][0],P[1],D_[1][4][1]),(D_[1][0],P[1],v)]
    many=lambda f:[tell(f(k,p),k,d,r,show=False,H=(12,)) for k,p,r in Rg]; prec=lambda q:np.mean([sum(x['right'])/2 for x in q[:3]])
    m_=lambda q,g:f'{np.mean([g(x) for x in q[:3]]):5.1f}|{g(q[3]):5.1f}'; av=lambda a:sum(a)/2
    row=lambda q:' '.join(f'{n} {m_(q,g)}' for n,g in dict(lit=lambda x:x['lit'],right=lambda x:av(x['right']),opp=lambda x:av(x['opp']),quiet=lambda x:av(x['quiet']),stay=lambda x:x['stay'],day=lambda x:x['day'],reach=lambda x:av(x['reach']),late=lambda x:av(x['late']),gone=lambda x:av(x['gone'])).items())
    now=many(lambda k,p:np.where(k.st[:,j,4]>=2,k.st[:,j,1],0).astype(np.int8)); side=many(lambda k,p:k.st[:,j,1].astype(np.int8))
    for nm_,q0 in (('CONF',now),('SIDE',side)):
        print(tf,d,nm_,'now    ',row(q0))
        for gap in (0,.06):
            lo,hi=.35,.97
            for _ in range(9):
                t=(lo+hi)/2; q=many(lambda k,p:hold(p[:,0],p[:,1],t,t-gap)); lo,hi=(t,hi) if prec(q)<prec(q0) else (lo,t)
            print(tf,d,nm_,f'learned gap {gap} {hi:.2f}',row(q),flush=True)
print(round(time.time()-t0))
