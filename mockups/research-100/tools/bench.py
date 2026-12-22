"""one bench for every method: learned on left-out blocks of about two months (2021 .. Nov 2025), its limit set so that it is right as often as the formula of PR 88 learned the same way.
bench.py name=family+family[:small] ...   'eight' = the 8 measures of PR 88"""
import sys,os,json,time,numpy as np,lightgbm as lgb
from lab import hold,_score,_reach,_stay,MS,DEP,D
COIN=bool(os.environ.get('COIN')); PL=[(tf,d) for tf in MS if not (tf=='M1' and (COIN or os.environ.get('NOM1'))) for d in DEP]; EIGHT=['d1','v1','p0.5','e0.5','m0.5','w0.5','z0.5len','z1age']; MONO=[1,1,1,1,1,0,1,0]; ON={'M1':.75,'M5':.75,'M15':.69}; W=1500; STEP={'M1':9,'M5':6,'M15':2}; R=f'{D}/r100x/' if COIN else f'{D}/r100/'
SMALL=dict(objective='cross_entropy',learning_rate=.18,num_leaves=8,min_data_in_leaf=1000,bagging_fraction=.6,bagging_freq=1,lambda_l2=20,num_threads=4,verbose=-1,max_bin=63,seed=7)
BIG=dict(SMALL,learning_rate=.1,num_leaves=24,feature_fraction=.6)
def names(f,p): S,P=json.load(open(f'{R}{f}-{p[0]}-{p[1]}.json')); return S,P
def table(fs,p):
    X=[];s=[];n=[]
    for f in fs:
        S,P=names('rel' if f=='eight' else f,p); x=np.load(f'{R}{p[0]}-{p[1]}-{"rel" if f=="eight" else f}.npy',mmap_mode='r'); a=S+P; g=[-1]*len(S)+[1]*len(P)
        i=[a.index(q) for q in EIGHT] if f=='eight' else range(len(a)); X.append(np.asarray(x[:,list(i)] if f=='eight' else x)); s+=[g[q] for q in i]; n+=[f+'.'+a[q] for q in i]
    return np.concatenate(X,1),np.array(s,np.float32),n
class Place:
    def __init__(o,p):
        o.p=p; o.T=np.load(f'{R}{p[0]}-{p[1]}-truth.npy'); px=np.load(f'{R}{p[0]}-{p[1]}-px.npy'); o.c=np.ascontiguousarray(px[:,0]); t=np.load(f'{R}{p[0]}-{p[1]}-t.npy'); o.y=t[:,0].astype(int); o.t=t[:,1]; n=len(o.y); o.A=np.ascontiguousarray(o.T[:,0]); o.B=np.ascontiguousarray(o.T[:,1])
        gap=np.where((np.diff(o.t)>MS[p[0]]*1.5)|(np.diff(o.y)!=0))[0]+1; e=np.concatenate([[0],gap,[n]]); o.seg=[(a,b) for a,b in zip(e[:-1],e[1:])]; o.blk=np.zeros(n,int); q=0; m=int(61*86400000/MS[p[0]]); near=np.full(n,-1)
        for a,b in o.seg:
            for i in range(a,b,m):
                f=min(b,i+m)
                if f-i<m/3 and i>a: o.blk[i:f]=q-1; continue
                o.blk[i:f]=q; q+=1
        for a,b in o.seg:
            for i in np.where(np.diff(o.blk[a:b])!=0)[0]+a: near[max(a,i-W):i+1]=o.blk[i+1]; near[i+1:min(b,i+W)]=o.blk[i]
        o.near=near; o.chk=o.y==2026; o.Y=np.column_stack([(o.T==1).mean(1),(o.T==-1).mean(1)]); o.i=np.arange(n)[::STEP[p[0]]]; o.i=o.i[~o.chk[o.i]]
        o.per=[(y,[s for s in o.seg if o.y[s[0]]==y]) for y in (2021,2022,2023,2024,2025,2026)]
    def fold(o,i): return o.blk[i]%5
    def score(o,s,y):
        """the mean of the two yardsticks, over the pieces of one year"""
        Q=[]
        for a,b in dict(o.per)[y]:
            r=[]
            for T in (o.A,o.B): x=_score(s,T,a,b); z=_reach(s,T,o.c,a,b); r.append((x[0],x[1],x[2],x[3],100*z[1]/max(z[0],1),z[2],z[3]))
            st,n=_stay(s,a,b); Q.append([*np.mean(r,0),st,n*86400000/MS[o.p[0]]/(b-a)])
        return np.mean(Q,0)
COL=('lit','right','opp','quiet','reach','late','gone','stay','perDay')
P={p:Place(p) for p in PL} if os.path.exists(f'{R}M5-main-truth.npy') else {}
def answers(fs,par,trees,mono=None,keep=False):
    """chances of every candle from models that never saw its block (nor 1500 candles about it)"""
    rng=np.random.default_rng(3); A=[];Y=[];F=[];N=[]; sg=None
    for p,o in P.items(): X,sg,nm=table(fs,p); A.append(X[o.i]); Y.append(o.Y[o.i]); F.append(o.fold(o.i)); N.append(np.where(o.near[o.i]>=0,o.near[o.i]%5,-1))
    A=np.concatenate(A);Y=np.concatenate(Y);F=np.concatenate(F);N=np.concatenate(N); w=rng.random(len(A))<.5; A[w]*=sg; Y=np.where(w,Y[:,1],Y[:,0]); M=[]
    q=dict(par); 
    if mono: q.update(monotone_constraints=mono,monotone_constraints_method='advanced')
    ds=lgb.Dataset(A,Y,free_raw_data=False).construct()
    for f in range(6): i=np.where((F!=f)&(N!=f))[0]; M.append(lgb.train(q,ds.subset(i),trees))
    out={}
    for p,o in P.items():
        X,_,_=table(fs,p); u=np.zeros((len(X),2),np.float32); fo=np.where(o.chk,5,o.blk%5)
        for f in range(6):
            i=np.where(fo==f)[0]
            if len(i): Z=X[i]; u[i,0]=M[f].predict(Z,num_threads=4); u[i,1]=M[f].predict(Z*sg,num_threads=4)
        out[p]=u
    return (out,M,nm) if keep else (out,None,nm)
def lit(o,u,t,back=.12): return hold(u[:,0]-2*u[:,1],u[:,1]-2*u[:,0],t,t-back)
def clean(o,s):
    return s
DY=(2021,2022,2023,2024,2025)
def at(o,u,goal,back=.12):
    lo,hi=-.6,.99
    for _ in range(11):
        t=(lo+hi)/2; q=np.array([o.score(lit(o,u,t,back),y)[:2] for y in DY]); lo,hi=(t,hi) if q[:,1].mean()<goal and q[:,0].min()>0 else (lo,t) # a year without any light: the limit is too high, not too low
    return hi
def judge(name,U,goal=None,back=.12,show=True):
    """goal: {place: right share}; none = the limits of PR 88"""
    Z={}
    for p,o in P.items(): t=ON[p[0]] if goal is None else at(o,U[p],goal[p],back); s=lit(o,U[p],t,back); Z[p]=(t,np.array([o.score(s,y) for y in DY+(2026,)]))
    m=np.mean([z[1] for z in Z.values()],0); d=m[:5].mean(0)
    if show: print(f'{name:34s} '+' '.join(f'{c} {v:5.2f}' for c,v in zip(COL,d))+' | lit by year '+' '.join(f'{v:.2f}' for v in m[:5,0])+' gone '+' '.join(f'{v:.1f}' for v in m[:5,6])+f' | check lit {m[5,0]:.2f} right {m[5,1]:.2f} opp {m[5,2]:.2f} gone {m[5,6]:.1f}',flush=True)
    return Z,m
def quality(U):
    """how good the chances are by themselves: mean log loss on the develop years (less is better)"""
    L=[]
    for p,o in P.items(): i=~o.chk; q=np.clip(U[p][i],1e-4,1-1e-4); y=o.Y[i]; L.append(-(y*np.log(q)+(1-y)*np.log(1-q)).mean())
    return float(np.mean(L))
if __name__=='__main__':
    t0=time.time(); B,_,_=answers(['eight'],SMALL,40,MONO); Zb,mb=judge('PR 88 formula, same recipe',B); goal={p:Zb[p][1][:5,1].mean() for p in P}; print('log loss',round(quality(B),4),round(time.time()-t0),flush=True); np.save(R+('goal6.npy' if os.environ.get('NOM1') else 'goal.npy'),np.array([goal[p] for p in PL])); np.savez(R+('base6.npz' if os.environ.get('NOM1') else 'base.npz'),**{f'{a}-{b}':x for (a,b),x in B.items()})
    for arg in sys.argv[1:]:
        fs=arg.split('+'); U,M,nm=answers(fs,BIG,90,keep=True); Z,m=judge(arg,U,goal); g=M[5].feature_importance('gain'); o=np.argsort(-g)[:6]
        row=dict(name=arg,loss=round(quality(U),4),develop={c:round(float(v),2) for c,v in zip(COL,m[:5].mean(0))},years=[[round(float(v),2) for v in x] for x in m],times=round(float(m[:5,0].mean()/mb[:5,0].mean()),3),best=[nm[i] for i in o]); print('   log loss',row['loss'],'times',row['times'],row['best'],round(time.time()-t0),flush=True); open(R+('results6.jsonl' if os.environ.get('NOM1') else 'results.jsonl'),'a').write(json.dumps(row)+'\n')
