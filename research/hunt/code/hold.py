"""which holding time is easiest to call? learned 2023-24, checked on the choosing months 2025-01..08 only. app-only measures, signals 5 s late"""
import sys,time,numpy as np; from ml2 import *; exec([l for l in open('dev2.py') if l.startswith('APPDROP')][0])
for hz in map(int,sys.argv[1:]):
    t=time.time(); g=Model(M[:24],f'5s {hz}m',th=4,drop=APPDROP,seed=11,rows=1_000_000,trees=250); P=[];Y=[];T=[]
    for m in M[24:32]: X,y,t_,yn,_=month(m); P.append(g.predict(X)); Y.append(y[:,[yn.index(f'5s {hz}m'),yn.index(f'60s {hz}m')]]); T.append(t_)
    Y=np.concatenate(Y); print(f'{hz} minutes:',tops(np.concatenate(P),Y[:,0],Y[:,1],np.concatenate(T)),round(time.time()-t),'s',flush=True)
