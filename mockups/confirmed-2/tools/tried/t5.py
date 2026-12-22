"""kinds of model on the same question (is M5 Main's side right): argv kind"""
import sys; kind=sys.argv[1]; sys.argv=['t1']+(['f'] if 'flow' in kind else [])
exec(open('t1.py').read().split("if __name__")[0])
SM=['v4','v13','v30','v55','v80','d13','d39','d55','d80','p24','p55','p110','p220','m12','m48','m96','w55','w110','a14','z11.0_0','z11.0_1','z11.0_2','z20.5_0','z20.5_1','z20.5_2','z20.5_3','z21.0_0','z21.0_1','z21.0_2','z21.0_3','z21.0_4','z21.0_5','M15.v13','M15.v55','M15.d55','M15.m12','M15.p55','M15.z21.0_0','M15.z21.0_1','M15.z21.0_4','M15.z21.0_5']
if 'small' in kind or 'line' in kind:
    ix=[nm.index(x) for x in SM]; Xa,Xb,sg=Xa[:,ix],Xb[:,ix],sg[ix]; nm=SM
par['num_threads']=2
def train(te):
    A=[];Y=[]
    for X,k,f in ((Xa,a5,fa),(Xb,b5,fb)):
        i=np.where(pur(f,te))[0][::3]; u,d=y(k,2); A+=[X[i],X[i]*sg]; Y+=[u[i],d[i]]
    A,Y=np.concatenate(A),np.concatenate(Y)
    if 'line' in kind:
        from sklearn.linear_model import LogisticRegression
        sd=A.std(0)+1e-9; f=lambda Z:np.column_stack([np.clip(Z/sd,-4,4),np.tanh(Z/sd*1.5)]).astype(np.float32); Z=f(A)
        m=LogisticRegression(C=.05,max_iter=200).fit(np.concatenate([Z,Z]),np.concatenate([np.ones(len(Z)),np.zeros(len(Z))]),np.concatenate([Y,1-Y])); return lambda X:m.predict_proba(f(X))[:,1]
    q={**par}; r=250
    if 'tiny' in kind: q.update(num_leaves=15,learning_rate=.08,feature_fraction=.6); r=60
    if 'deep' in kind: q.update(num_leaves=63,learning_rate=.02,feature_fraction=.2); r=500
    m=lgb.train(q,lgb.Dataset(A,Y),r); return lambda X:m.predict(X,num_threads=2)
pa=np.zeros((a5.n,2)); pb=np.zeros((b5.n,2)); nB=na+nb
for q in range(5):
    te=[x for x in range(nB) if x%5==q]; m=train(te)
    for f,X,p in ((fa,Xa,pa),(fb,Xb,pb)): i=np.where(np.isin(f,te))[0]; p[i,0]=m(X[i]); p[i,1]=m(X[i]*sg)
m=train([]); i=np.arange(V[0]-200,V[1]); pb[i,0]=m(Xb[i]); pb[i,1]=m(Xb[i]*sg)
np.save(f'p-main-{kind}-a.npy',pa); np.save(f'p-main-{kind}-b.npy',pb); print(kind,'done')
