"""1-minute trades with the settings of hold.py, walked forward once. one.py <app|full> <folds> -> d/p1-<tag>-<fold>.npy : T, p, y 5 s late, y 60 s late (bps)"""
import sys,time,numpy as np; from ml2 import *; exec([l for l in open('dev2.py') if l.startswith('APPDROP')][0]); tag=sys.argv[1]
for f in map(int,sys.argv[2:]):
    t=time.time(); a=32+2*f; g=Model(M[:a],'5s 1m',th=4,drop=APPDROP if tag=='app' else None,seed=11,rows=1_000_000,trees=250); out=[]
    for m in M[a:a+2]: X,Y,T,yn,_=month(m); out.append(np.c_[T,g.predict(X),Y[:,yn.index('5s 1m')],Y[:,yn.index('60s 1m')]])
    o=np.concatenate(out); np.save(f'd/p1-{tag}-{f}.npy',o); print(tag,'learned to',M[a-1],'| measured',M[a:a+2],tops(o[:,1],o[:,2],o[:,3],o[:,0]),round(time.time()-t),'s',flush=True)
