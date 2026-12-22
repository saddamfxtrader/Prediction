"""what price does next: sign of the move over the next H M5 candles. argv: H flow?"""
import sys,time
H=int(sys.argv[1]); fl=sys.argv[2]=='1'; sys.argv=['t1']+(['f'] if fl else [])
exec(open('t1.py').read().split("if __name__")[0])
p2=dict(objective='binary',learning_rate=.03,num_leaves=15,min_data_in_leaf=4000,feature_fraction=.3,bagging_fraction=.5,bagging_freq=1,lambda_l2=50,num_threads=2,verbose=-1,max_bin=63)
def tgt(k): z=np.zeros(k.n); z[:-H]=(k.c[H:]-k.c[:-H])/k.ref[:-H]; return z
ra,rb=tgt(a5),tgt(b5)
def fit2(te):
    A=[];Y=[];
    for X,f,z in ((Xa,fa,ra),(Xb,fb,rb)):
        i=np.where(pur(f,te)&(z!=0))[0][::2]; A+=[X[i],X[i]*sg]; Y+=[z[i]>0,z[i]<0]
    return lgb.train(p2,lgb.Dataset(np.concatenate(A),np.concatenate(Y).astype(float)),200)
K=5; nB=na+nb; qa=np.zeros(a5.n); qb=np.zeros(b5.n)
for q in range(K):
    te=[x for x in range(nB) if x%K==q]; m=fit2(te)
    for f,X,p in ((fa,Xa,qa),(fb,Xb,qb)):
        i=np.where(np.isin(f,te))[0]; u,d=m.predict(X[i],num_threads=2),m.predict(X[i]*sg,num_threads=2); p[i]=(u-d)/2+.5
m=fit2([]); i=np.arange(V[0]-200,V[1]); qb[i]=(m.predict(Xb[i],num_threads=2)-m.predict(Xb[i]*sg,num_threads=2))/2+.5
np.save(f'next{H}-{int(fl)}-a.npy',qa); np.save(f'next{H}-{int(fl)}-b.npy',qb)
from sklearn.metrics import roc_auc_score as auc
print(f'H {H} flow {int(fl)}')
for n,q,z,r in (('2022',qa,ra,La[0]),('2024',qb,rb,Lb[0]),('2025',qb,rb,Lb[1]),('VAL',qb,rb,(V[0],V[1]-H))):
    a,b=r; x,y=q[a:b],z[a:b]; w=y!=0; x,y=x[w],y[w]; e=abs(x-.5); o=[]
    for s in (1,.3,.1,.03,.01): c=np.quantile(e,1-s); g=e>=c; o.append(f"{100*np.mean((x[g]>.5)==(y[g]>0)):.1f}({np.mean(np.sign(x[g]-.5)*y[g]):+.2f})")
    print(f'  {n}: auc {auc(y>0,x):.3f} | right (mean move) for the surest 100% 30% 10% 3% 1%:',' '.join(o),flush=True)
g=m.feature_importance('gain'); o=np.argsort(-g)[:14]; print('  ',[(nm[i],float(round(100*g[i]/g.sum(),1))) for i in o])
