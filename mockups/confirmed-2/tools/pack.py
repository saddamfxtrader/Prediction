import one,numpy as np
from one import *
SP=one.SP={tf:spans(tf) for tf in MS}; Xs=[];Ys=[];F=[];Pl=[]
for g,(tf,d) in enumerate([(tf,d) for tf in MS for d in DEP]):
    for k,f,*_ in SP[tf][0]:
        X,sg,nm=rel(k,d); i=np.where(pur(f,[]))[0][::STR[tf]]; u,w=soft(k,DEP[d],i); Xs.append(X[i]); Ys.append(np.column_stack([u,w])); F.append(f[i]*1000000000+i); Pl.append(np.full(len(i),g))
np.savez('pack.npz',X=np.concatenate(Xs),Y=np.concatenate(Ys),F=np.concatenate(F),P=np.concatenate(Pl),sg=sg,nm=np.array(nm)); print(len(np.concatenate(Pl)))
