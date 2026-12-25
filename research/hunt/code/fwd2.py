"""the locked models, walked forward. fwd2.py <full|app> <folds...> -> d/p3-<tag>-<fold>.npy : T, p, y 5 s late, y 60 s late (5 minutes held)"""
import sys,time,numpy as np; from ml2 import *; exec([l for l in open('dev2.py') if l.startswith('APPDROP')][0])
V=dict(full=[dict(seed=1),dict(seed=2,drop='^m '),dict(leaves=15,trees=500,seed=3)],app=[dict(drop=APPDROP,seed=6),dict(drop=APPDROP,leaves=15,trees=500,seed=8)]); tag=sys.argv[1]
for f in map(int,sys.argv[2:]):
    t=time.time(); a=32+2*f; G=[Model(M[:a],'5s 5m',th=4,**v) for v in V[tag]]; L=month(M[a-1])[0]; sc=[g.predict(L).std() for g in G]; out=[]
    for m in M[a:a+2]: X,Y,T,yn,_=month(m); out.append(np.c_[T,sum(g.predict(X)/s for g,s in zip(G,sc))/len(G),Y[:,yn.index('5s 5m')],Y[:,yn.index('60s 5m')]])
    o=np.concatenate(out); np.save(f'd/p3-{tag}-{f}.npy',o); [g.g.save_model(f'd/p3-{tag}-{f}-{i}.txt') for i,g in enumerate(G)]; print(tag,'learned to',M[a-1],'| measured',M[a:a+2],tops(o[:,1],o[:,2],o[:,3],o[:,0]),round(time.time()-t),'s',flush=True)
