import sys,time,numpy as np; from ml2 import *; i=int(sys.argv[1]); t=time.time()
V=[dict(soft=False),dict(soft=True),dict(soft=True,leaves=15,trees=500),dict(soft=True,leaves=63,trees=200,mind=4000),dict(soft=True,drop=r'^m '),dict(soft=True,drop=r'^(hour|weekday|oi|top|all|book|premium|vol 1h$|ret 86400|place 86400)')]
g=Model(M[:24],'5s 5m',th=4,**V[i]); P=[];Y=[];T=[]
for m in M[24:32]: X,y,t_,yn,_=month(m); P.append(g.predict(X)); Y.append(y[:,[yn.index('5s 5m'),yn.index('60s 5m')]]); T.append(t_)
Y=np.concatenate(Y); print(V[i],tops(np.concatenate(P),Y[:,0],Y[:,1],np.concatenate(T)),round(time.time()-t),'s',flush=True)
im=g.g.feature_importance('gain'); n=np.array(g.names)[g.use]; print('    ',[str(n[j]) for j in np.argsort(-im)[:25]],flush=True)
