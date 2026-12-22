"""one formula for all nine places: measures relative to the depth's own size, from the timeframe's own candles only"""
import sys,time,json,lightgbm as lgb
from feat import *
EM={'micro':4,'middle':13,'main':55}; NZ={'M1':(1.0737,1.0685,1.0538),'M5':(1.0118,1.0081,.9669),'M15':(.8716,.8597,.8372)}
VR=(.35,.55,.75,1,1.45); DR=(.35,.75,1,1.45); MR=(.1,.25,.5,1,2,4); PR=(.25,.5,1,2,4); ER=(.5,1,2); ZR=(.5,.7,1,1.6)
def rel(k,d):
    j=DEP[d]; N=EM[d]; L=LEN[d]; c,r=k.c,k.ref; z=NZ[k.tf][j]; S={}; P={}
    for q in VR: n=N*q; e=ema(c,n); S[f'v{q}']=(e-lag(e,1))/r*np.sqrt(n)/z
    for q in DR: n=N*q; e=ema(c,n); S[f'd{q}']=(c-e)/r/np.sqrt(n)/z
    for q in MR: n=max(1,round(L*q)); S[f'm{q}']=(c-lag(c,n))/r/np.sqrt(n)/z
    for q in PR:
        n=max(3,round(L*q)); H=rmax(k.h,n); B=-rmax(-k.l,n); S[f'p{q}']=(2*c-H-B)/np.maximum(H-B,1e-9)
        if q in (.5,1,2): P[f'w{q}']=(H-B)/r/np.sqrt(n)/z
    ab=np.abs(c-lag(c,1))
    for q in ER: n=max(2,round(L*q)); S[f'e{q}']=(c-lag(c,n))/np.maximum(roll(ab,n),1e-9)
    for q in ZR:
        o=zz(k.h,k.l,c,r,YM[k.tf][j]*q)
        for x,nm in enumerate(('dir','len','back','age','hh','ll')): S[f'z{q}{nm}']=o[:,x]/(L if x==3 else 1)
    tr=k.h-k.l
    for n in (3,14): P[f'a{n}']=roll(tr,n)/n/r
    X=np.column_stack([S[a] for a in S]+[P[a] for a in P]).astype(np.float32); return X,np.array([-1]*len(S)+[1]*len(P),np.float32),list(S)+list(P)
W=1500; PER={'a':[('2022-01-04','2022-12-31')],'b':[('2024-01-04','2025-01-01'),('2025-01-04','2025-12-01')]}; VAL_=('2025-12-04','2026-05-31')
def pur(f,te):
    bad=np.isin(f,te)
    for q in np.where(np.diff(bad.astype(int))!=0)[0]: bad[max(0,q-W):q+W]=True
    return (f>=0)&~bad
def soft(k,j,i): return (k.A[j][i]==1)*.5+(k.B[j][i]==1)*.5,(k.A[j][i]==-1)*.5+(k.B[j][i]==-1)*.5
def spans(tf):
    out=[]; o=0
    for s in ('a','b'): k=load(s,tf); L=[when(k,*p) for p in PER[s]]; f,n=folds(k,L); f=np.where(f>=0,f+o,-1); o+=n; out.append((k,f,L,when(k,*VAL_) if s=='b' else None))
    return out,o
STR={'M1':25,'M5':4,'M15':1}
par=dict(objective='cross_entropy',learning_rate=.08,num_leaves=15,min_data_in_leaf=2000,feature_fraction=.6,bagging_fraction=.6,bagging_freq=1,lambda_l2=20,num_threads=4,verbose=-1,max_bin=63)
def rows(place,te,use=None):
    A=[];Y=[]
    for tf,d in place:
        for k,f,*_ in SP[tf][0]:
            i=np.where(pur(f,te))[0][::STR[tf]]; X=FE[(k.span,tf,d)][i]; X=X if use is None else X[:,use]; A+=[X,X*(sg if use is None else sg[use])]; Y+=[*soft(k,DEP[d],i)]
    return np.concatenate(A),np.concatenate(Y)
def report(tf,d,fit_of,gaps=(0,.06),kinds=('CONF',)):
    """fit_of(te) -> model function"""
    j=DEP[d]; sp,nB=SP[tf]; P=[np.zeros((k.n,2),np.float32) for k,*_ in sp]
    for q in range(4):
        te=[x for x in range(18) if x%4==q]; m=fit_of(q,te)
        for (k,f,L,v),p in zip(sp,P):
            i=np.where(np.isin(f,te))[0]
            if tf=='M1': i=i[(i>=L[-1][0])] if k.span=='b' else i[:0]
            if len(i): X=FE[(k.span,tf,d)][i]; p[i,0]=m(X); p[i,1]=m(X*sg)
    k,f,L,v=sp[1]; m=fit_of(4,[]); i=np.arange(v[0]-200,v[1]); X=FE[('b',tf,d)][i]; P[1][i,0]=m(X); P[1][i,1]=m(X*sg)
    Rg=[(sp[1][0],P[1],L[1]),(sp[1][0],P[1],v)] if tf=='M1' else [(sp[0][0],P[0],sp[0][2][0]),(k,P[1],L[0]),(k,P[1],L[1]),(k,P[1],v)]
    return P,Rg
def compare(tf,d,Rg,gaps=(0,.06),kinds=('CONF',),head=True,H=(12,)):
    j=DEP[d]; many=lambda f:[tell(f(k,p),k,d,r,show=False,H=H) for k,p,r in Rg]; prec=lambda q:np.mean([sum(x['right'])/2 for x in q[:-1]])
    m_=lambda q,g:f'{np.mean([g(x) for x in q[:-1]]):5.1f}|{g(q[-1]):5.1f}'; av=lambda a:sum(a)/2
    row=lambda q:' '.join(f'{n} {m_(q,g)}' for n,g in dict(lit=lambda x:x['lit'],right=lambda x:av(x['right']),opp=lambda x:av(x['opp']),quiet=lambda x:av(x['quiet']),stay=lambda x:x['stay'],day=lambda x:x['day'],reach=lambda x:av(x['reach']),late=lambda x:av(x['late']),gone=lambda x:av(x['gone'])).items()); o=[]
    for kd in kinds:
        q0=many(lambda k,p:np.where((k.st[:,j,4]>=2)|(kd=='SIDE'),k.st[:,j,1],0).astype(np.int8)); w=prec(q0)
        if head: print(f'{tf:3s} {d:6s} {kd} now         ',row(q0))
        for gap in gaps:
            lo,hi=.35,.97
            for _ in range(9):
                t=(lo+hi)/2; q=many(lambda k,p:hold(p[:,0],p[:,1],t,t-gap)); lo,hi=(t,hi) if prec(q)<w else (lo,t)
            print(f'{tf:3s} {d:6s} {kd} one gap {gap:.2f} {hi:.3f}',row(q),flush=True); o.append((hi,q))
    return o
if __name__=='__main__':
    t0=time.time(); SP={tf:spans(tf) for tf in MS}; FE={}
    for tf in MS:
        for k,*_ in SP[tf][0]:
            for d in DEP: FE[(k.span,tf,d)],sg,nm=rel(k,d)
    print('ready',round(time.time()-t0),len(nm),flush=True); PL=[(tf,d) for tf in MS for d in DEP]; MO={}
    def one(q,te):
        if q not in MO: X,Y=rows(PL,te); m=lgb.train(par,lgb.Dataset(X,Y),100); MO[q]=lambda Z,m=m:m.predict(Z,num_threads=4); MO[(q,'m')]=m
        return MO[q]
    for q in range(4): one(q,[x for x in range(18) if x%4==q])
    one(4,[]); print('learned',round(time.time()-t0),flush=True)
    for tf,d in PL:
        if tf=='M1' and '-m1' not in sys.argv: continue
        P,Rg=report(tf,d,one); compare(tf,d,Rg)
    g=MO[(4,'m')].feature_importance('gain'); o=np.argsort(-g); print([(nm[i],float(round(100*g[i]/g.sum(),1))) for i in o]); print(round(time.time()-t0))
