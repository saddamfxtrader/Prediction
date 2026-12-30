"""The life table of M5 Main: the share of 2023-2024 that keeps its side for six candles, by its number v; straight between the knots; checked on the other two periods."""
import numpy as np
from fit import load,Z,t0,cal,auc,E
K=np.array([-.15,.0,.075,.15,.3,.45,.6,.8,1,1.25,1.5,2,3])
A=load('trd','M5'); B=load('trd2','M5'); c=int((np.datetime64('2025-01-01').astype('datetime64[ms]').astype(float)-t0('trd'))/300000)
def xy(S):
    s=S[:,22]; v=S[:,24]; n=len(S)-7; m=np.isfinite(s[:n])&(s[:n]!=0); Y=np.stack([s[k:n+k] for k in range(1,7)],1); return (s[:n]*v[:n])[m],(Y[m]==s[:n][m][:,None]).all(1).astype(float),S[:n,23][m]
x,y,ph=xy(A[1560:c]); print('min v',x.min(), 'share under 0',(x<0).mean())
# least squares of a piecewise straight line, then never down
X=np.clip(x,K[1],K[-1]); k=K[1:]; H=np.zeros((len(X),len(k))); i=np.clip(np.searchsorted(k,X,side='right')-1,0,len(k)-2); f=(X-k[i])/(k[i+1]-k[i]); r=np.arange(len(X)); H[r,i]=1-f; H[r,i+1]=f
w=np.linalg.lstsq(H,y,rcond=None)[0]; w=np.maximum.accumulate(w); T=np.round(100*w).astype(int); print(list(zip(k.tolist(),T.tolist())))
for l,S in (('fit',A[1560:c]),('25-26H1',A[c:]),('Jul-Nov',B[1560:])):
    x,y,ph=xy(S); p=np.interp(x,k,T/100); print(l,f'auc {auc(p,y):.3f}',cal(p,y,E)); 
    m=ph==7; print('   ending',cal(p[m],y[m],E)); m=ph==6; print('   weakening',cal(p[m],y[m],E)); m=(ph!=6)&(ph!=7); print('   other',cal(p[m],y[m],E))
