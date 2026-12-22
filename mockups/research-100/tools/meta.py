"""meta-labelling (Lopez de Prado): a second judge looks only at the moments the first formula leans to a side, with every measure, and says how far to trust it"""
import sys,time; from bench import *
def second(U,fs,name,goal,trees=160,cutq=.62):
    A=[];Y=[];F=[];N=[]; rng=np.random.default_rng(5)
    for p,o in P.items():
        X,sg,nm=table(fs,p); u=U[p]; s=np.where(u[:,0]>=u[:,1],1,-1); lean=np.maximum(u[:,0],u[:,1]); th=np.quantile(lean[~o.chk],cutq); i=np.arange(len(u))[(lean>=th)&~o.chk]; i=i[rng.random(len(i))<min(1,90000/len(i))]
        Z=X[i]*np.where(s[i][:,None]>0,1,sg[None]); A.append(np.column_stack([Z,lean[i],np.minimum(u[i,0],u[i,1])]).astype(np.float32)); Y.append(np.where(s[i]>0,o.Y[i,0],o.Y[i,1])); F.append(o.fold(i)); N.append(np.where(o.near[i]>=0,o.near[i]%5,-1))
    A=np.concatenate(A);Y=np.concatenate(Y);F=np.concatenate(F);N=np.concatenate(N); ds=lgb.Dataset(A,Y,free_raw_data=False).construct(); q=dict(BIG,learning_rate=.05,num_leaves=16,feature_fraction=.35,lambda_l2=50); out={}
    M=[lgb.train(q,ds.subset(np.where((F!=f)&(N!=f))[0]),trees) for f in range(6)]
    for p,o in P.items():
        X,sg,nm=table(fs,p); u=U[p]; s=np.where(u[:,0]>=u[:,1],1,-1); lean=np.maximum(u[:,0],u[:,1]); fo=np.where(o.chk,5,o.blk%5); r=np.zeros(len(u)); w=lean>=np.quantile(lean[~o.chk],cutq)-.08
        for f in range(6): i=np.where((fo==f)&w)[0]; Z=np.column_stack([X[i]*np.where(s[i][:,None]>0,1,sg[None]),lean[i],np.minimum(u[i,0],u[i,1])]).astype(np.float32); r[i]=M[f].predict(Z,num_threads=4)
        out[p]=np.column_stack([np.where(s>0,r,0),np.where(s<0,r,0)]).astype(np.float32)
    return out
if __name__=='__main__':
    t0=time.time(); g=np.load(R+'goal.npy'); goal={p:x for p,x in zip([(a,b) for a in MS for b in DEP],g)}; b=np.load(R+'base.npz'); U={p:b[f'{p[0]}-{p[1]}'] for p in P}
    ALL=['rel']+'kalman+hmm+quickest+bocpd+jump+scan+cta+dc+l1+regime+smooth+signature+clock+flow+bigger'.split('+')
    for name,fs in (('second judge, 52 measures',['rel']),('second judge, every measure',ALL)):
        V=second(U,fs,name,goal); Z,m=judge(name,V,goal); print('  times',round(m[:5,0].mean()/13.27,3),round(time.time()-t0),flush=True); np.savez(R+('meta-all.npz' if len(fs)>1 else 'meta-rel.npz'),**{f'{a}-{b}':x for (a,b),x in V.items()})
