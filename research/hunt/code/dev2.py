"""more variants on the same choosing months; predictions kept so that averages can be judged"""
import sys,time,os,numpy as np; from ml2 import *
APPDROP=r'^(eth|fut |basis|premium|oi |top |all count|taker ratio|book|big takers|trades|takers (3|10|30)$|ret (1|3|5|10|20|30)$|vol 30s|from ema 30$|volume 10$)'
V={'base':('5s 5m',{}),'seed2':('5s 5m',dict(seed=2,drop='^m ')),'15':('5s 5m',dict(leaves=15,trees=500,seed=3)),'h3':('5s 3m',dict(seed=4)),'h10':('5s 10m',dict(seed=5)),'app':('5s 5m',dict(drop=APPDROP,seed=6)),'long':('5s 5m',dict(leaves=15,trees=1200,lr=.015,seed=7))}
Y=T=None
for v in sys.argv[1:]:
    t=time.time(); tg,kw=V[v]; g=Model(M[:24],tg,th=4,**kw); P=[];Yl=[];Tl=[]
    for m in M[24:32]: X,y,t_,yn,_=month(m); P.append(g.predict(X)); Yl.append(y[:,[yn.index('5s 5m'),yn.index('60s 5m')]]); Tl.append(t_)
    P=np.concatenate(P); Y=np.concatenate(Yl); T=np.concatenate(Tl); np.save(f'd/dev-{v}.npy',P); print(v,kw.get('seed'),tops(P,Y[:,0],Y[:,1],T),round(time.time()-t),'s',flush=True)
F={v:np.load(f'd/dev-{v}.npy') for v in V if os.path.exists(f'd/dev-{v}.npy')}; F={k:x/x.std() for k,x in F.items()}
for c in (('base','15'),('base','seed2','15'),('base','seed2','15','h3','h10'),('base','seed2','15','long')):
    if all(x in F for x in c): print('+'.join(c),tops(sum(F[x] for x in c),Y[:,0],Y[:,1],T),flush=True)
