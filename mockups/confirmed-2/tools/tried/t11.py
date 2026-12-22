from lab import *
b5,b15=load('b','M5'),load('b','M15'); a5,a15=load('a','M5'),load('a','M15')
R=[(a5,a15,0,when(a5,'2022-01-04','2022-12-31')),(b5,b15,1,when(b5,'2024-01-04','2025-01-01')),(b5,b15,1,when(b5,'2025-01-04','2025-12-01')),(b5,b15,1,when(b5,'2025-12-04','2026-05-31'))]
CA=[card(k,u) for k,u,_,_ in R]; av=lambda a:sum(a)/2
G=dict(lit=lambda x:x['lit'],rA=lambda x:x['right'][0],rB=lambda x:x['right'][1],oA=lambda x:x['opp'][0],oB=lambda x:x['opp'][1],quiet=lambda x:av(x['quiet']),stay=lambda x:x['stay'],day=lambda x:x['day'],reach=lambda x:av(x['reach']),late=lambda x:av(x['late']),gone=lambda x:av(x['gone']))
def ev(f): q=[tell(f(j),R[j][0],'main',R[j][3],show=False,H=(12,)) for j in range(4)]; return np.array([[np.mean([g(x) for x in q[:3]]),g(q[3])] for g in G.values()])
pr=lambda n,x:print(f'{n:34s}',' '.join(f'{g} {a:5.1f}|{b:5.1f}' for g,(a,b) in zip(G,x)),flush=True)
now=ev(lambda j:CA[j][1]); pr('card now',now); W=(now[1,0]+now[2,0])/2
if __name__=="__main__":
  for nm,fa,fb in (('one small formula','f-a-M5-main.npy','f-b-M5-main.npy'),('own small, with M15','p-main-small-tiny-a.npy','p-main-small-tiny-b.npy'),('own large, with M15','p-main-a.npy','p-main-b.npy')):
      P=[np.load(fa).astype(float),np.load(fb).astype(float)]
      for lam in (0,1,2):
          for gap in (0,.06):
              def f(j,t): p=P[R[j][2]]; s=hold(p[:,0]-lam*p[:,1],p[:,1]-lam*p[:,0],t,t-gap*(1+lam/2)); return np.where(s==CA[j][0],s,0).astype(np.int8)
              lo,hi=.3,.97
              for _ in range(10):
                  t=(lo+hi)/2; x=ev(lambda j:f(j,t)); lo,hi=(t,hi) if (x[1,0]+x[2,0])/2<W else (lo,t)
              pr(f'{nm} -{lam} gap {gap} {hi:.3f}',x)
