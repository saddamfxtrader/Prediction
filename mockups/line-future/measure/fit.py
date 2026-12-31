"""LIFE: M5/M1/M15 Main (and Middle) keeps its side for the next 6 candles. BIRTH: a Main without a side has the side its number leans to within 6 (12) candles.
Fitted on 2023-2024 alone, checked on 2025 - June 2026 and on July - November 2026."""
import numpy as np, os
R=os.environ['DATA']+'/'
Z={'micro':0,'middle':11,'main':22}; K=dict(side=0,ph=1,v=2,str=3,level=4,conf=5,up=6,down=7,age=8,hit=9,risk=10)
def load(d,id): return np.fromfile(f'{R}{d}/{id}.f32',dtype=np.float32).reshape(-1,33)
def t0(d): return np.fromfile(f'{R}{d}/m1.f64',dtype=np.float64,count=1)[0]
def logit(X,y,it=40,l2=1e-3):
    X=np.c_[np.ones(len(X)),X]; w=np.zeros(X.shape[1])
    for _ in range(it):
        p=1/(1+np.exp(-X@w)); g=X.T@(p-y)+l2*w; H=(X*(p*(1-p))[:,None]).T@X+l2*np.eye(len(w)); s=np.linalg.solve(H,g); w-=s
        if abs(s).max()<1e-8: break
    return w
pr=lambda w,X: 1/(1+np.exp(-(w[0]+X@w[1:])))
def cal(p,y,edges):
    o=[]
    for a,b in zip(edges,edges[1:]):
        m=(p>=a)&(p<b)
        if m.sum()>=40: o.append(f'{100*p[m].mean():.0f}>{100*y[m].mean():.0f}({m.sum()})')
    return ' '.join(o)
def auc(p,y):
    r=np.argsort(np.argsort(p)); n1=y.sum(); n0=len(y)-n1; return (r[y>0].sum()-n1*(n1-1)/2)/(n1*n0)
E=np.linspace(0,1.0001,11)
if __name__=='__main__':
  for id,ms in (('M5',300000),('M1',60000),('M15',900000)):
      A=load('trd',id); B=load('trd2',id); c=int((np.datetime64('2025-01-01').astype('datetime64[ms]').astype(float)-t0('trd'))/ms); s0={'M5':1560,'M1':7800,'M15':520}[id]
      sets=[A[s0:c],A[c:],B[s0:]]
      for d in ('main','middle'):
          z=Z[d]; G=[]
          for S in sets:
              side=S[:,z]; v=S[:,z+2]; n=len(S)-13; ok=np.isfinite(side[:n])
              nxt=np.stack([side[k:n+k] for k in range(1,13)],1); s=side[:n]; V=v[:n]; dv=V-np.r_[np.full(3,np.nan),V[:-3]]
              other=S[:n,Z['middle' if d=='main' else 'micro']]; up=S[:n,z+6]; dn=S[:n,z+7]; ph=S[:n,z+1]
              m=ok&(s!=0)&np.isfinite(dv)&np.isfinite(up); q=s[m]; X=np.c_[q*V[m],(q*V[m])**2,q*dv[m],q*other[m],np.where(q>0,up[m],dn[m]),(ph[m]==7)]
              life=(X,(nxt[m][:,:6]==q[:,None]).all(1).astype(float))
              m=ok&(s==0)&np.isfinite(dv)&np.isfinite(up); q=np.sign(V[m]); q[q==0]=1; Y=nxt[m]; f=lambda h:(Y[:,:h]==q[:,None]).any(1).astype(float)
              X=np.c_[q*V[m],(q*V[m])**2,q*dv[m],q*other[m],np.where(q>0,up[m],dn[m]),(ph[m]==1)]; G.append((life,(X,f(6)),(X,f(12))))
          for name,j in (('LIFE 6',0),('BIRTH 6',1),('BIRTH 12',2)):
              for cols,lab in (([0,1],'v'),([0,1,2,3],'v dv other'),([0,1,2,3,4],'+chance')):
                  w=logit(G[0][j][0][:,cols],G[0][j][1])
                  print(id,d,name,lab.ljust(11),'w',np.round(w,3).tolist())
                  for q,l in ((1,'25-26H1'),(2,'Jul-Nov')):
                      X,y=G[q][j]; p=pr(w,X[:,cols]); print('   ',l,'base',f'{100*y.mean():.0f}','auc',f'{auc(p,y):.3f}','|',cal(p,y,E))
  