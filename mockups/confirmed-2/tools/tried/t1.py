import sys,lightgbm as lgb,time
from feat import *
b5,b15=load('b','M5'),load('b','M15'); a5,a15=load('a','M5'),load('a','M15'); FL=len(sys.argv)>1
Xb,sg,nm=build(b5,(b15,),FL); Xa,_,_=build(a5,(a15,),FL); print(Xb.shape)
W=1500; Lb=[when(b5,'2024-01-04','2025-01-01'),when(b5,'2025-01-04','2025-12-01')]; La=[when(a5,'2022-01-04','2022-12-31')]; V=when(b5,'2025-12-04','2026-05-31')
fa,na=folds(a5,La); fb,nb=folds(b5,Lb); fb=np.where(fb>=0,fb+na,-1)
y=lambda k,j:((k.A[j]==1)*.5+(k.B[j]==1)*.5,(k.A[j]==-1)*.5+(k.B[j]==-1)*.5)
def pur(f,te):
    bad=np.isin(f,te); i=np.where(np.diff(bad.astype(int))!=0)[0]
    for q in i: bad[max(0,q-W):q+W]=True
    return (f>=0)&~bad
par=dict(objective='cross_entropy',learning_rate=.04,num_leaves=31,min_data_in_leaf=1500,feature_fraction=.35,bagging_fraction=.6,bagging_freq=1,lambda_l2=20,num_threads=4,verbose=-1,max_bin=63)
def fit(j,te,rounds=250,st=3):
    A=[];Y=[]
    for X,k,f in ((Xa,a5,fa),(Xb,b5,fb)):
        i=np.where(pur(f,te))[0][::st]; u,d=y(k,j); A+=[X[i],X[i]*sg]; Y+=[u[i],d[i]]
    return lgb.train(par,lgb.Dataset(np.concatenate(A),np.concatenate(Y)),rounds)
def prob(m,X): return m.predict(X,num_threads=4),m.predict(X*sg,num_threads=4)
if __name__=='__main__':
    t=time.time(); K=5; nB=na+nb; pa=np.zeros((a5.n,2)); pb=np.zeros((b5.n,2)); print('blocks',nB)
    for q in range(K):
        te=[x for x in range(nB) if x%K==q]; m=fit(2,te)
        for f,X,p in ((fa,Xa,pa),(fb,Xb,pb)):
            i=np.where(np.isin(f,te))[0]; u,d=prob(m,X[i]); p[i,0]=u; p[i,1]=d
        print(q,round(time.time()-t),flush=True)
    m=fit(2,[]); i=np.arange(V[0]-200,V[1]); u,d=prob(m,Xb[i]); pb[i,0]=u; pb[i,1]=d
    np.save(f'p-main{"-flow" if FL else ""}-a.npy',pa); np.save(f'p-main{"-flow" if FL else ""}-b.npy',pb); m.save_model(f'main{"-flow" if FL else ""}.txt')
    g=m.feature_importance('gain'); o=np.argsort(-g)[:25]; print([(nm[i],round(100*g[i]/g.sum(),1)) for i in o])
