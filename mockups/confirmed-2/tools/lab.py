import numpy as np, datetime as dt, os
from numba import njit
D=os.path.dirname(os.path.abspath(__file__)); MS={'M1':60000,'M5':300000,'M15':900000}; DEP={'micro':0,'middle':1,'main':2}; LEN={'micro':7,'middle':26,'main':110}
class Tf: pass
def load(span,tf):
    a=np.load(f'{D}/{span}-{tf}.npy'); f=np.load(f'{D}/{span}-{tf}-fut.npy'); k=Tf(); k.span,k.tf,k.n=span,tf,len(a)
    k.t,k.o,k.h,k.l,k.c,k.v,k.nt,k.tb=[np.ascontiguousarray(a[:,j]) for j in range(8)]; k.fc,k.fv,k.fnt,k.ftb=[np.ascontiguousarray(f[:,j]) for j in (4,5,6,7)]
    k.ref=np.fromfile(f'{D}/{span}-{tf}.ref'); T=np.fromfile(f'{D}/{span}-{tf}.truth',np.int8).reshape(-1,6); k.A=[np.ascontiguousarray(T[:,j]) for j in range(3)]; k.B=[np.ascontiguousarray(T[:,3+j]) for j in range(3)]
    k.st=np.fromfile(f'{D}/{span}-{tf}.state',np.float32).reshape(-1,3,5); return k
def below(k,u):
    """for every candle of k the last candle of u closed by then"""
    return np.maximum(((k.t+MS[k.tf]-k.t[0])//MS[u.tf]-1).astype(int),0)
def when(k,a,b):
    x=lambda s:np.searchsorted(k.t,dt.datetime.fromisoformat(s+'+00:00').timestamp()*1000); return x(a),x(b)
def card(k,u):
    s=k.st[:,2,1].astype(np.int8); hi=u.st[below(k,u),2,1]; on=(s!=0)&(hi!=-s)&(k.st[:,2,3]!=7)&(k.st[:,1,1]!=-s); c=np.where(on,s,0).astype(np.int8); return c,np.where(k.st[:,2,4]>=2,c,0).astype(np.int8)
@njit(cache=True)
def _score(s,t,a,b):
    on=r=w=fl=q=tr=0
    for i in range(a,b):
        x,y=s[i],t[i]
        if y==0:
            fl+=1; q+=x==0
        else: tr+=1
        if x!=0:
            on+=1; r+=x==y; w+=x==-y
    return 100*on/(b-a),100*r/max(on,1),100*w/max(on,1),100*q/max(fl,1),100*r/max(tr,1)
@njit(cache=True)
def _reach(s,t,c,a,b):
    late=[];gone=[];al=0;got=0;way=0.;cap=0.;i=a
    while i<b:
        e=i
        while e<b and t[e]==t[i]: e+=1
        if t[i]!=0 and i!=a and e!=b:
            al+=1; d=t[i]; W=d*(c[e-1]-c[i]); way+=max(W,0.); f=0
            for j in range(i,e):
                if s[j]==d:
                    if not f:
                        f=1; got+=1; late.append(j-i)
                        if W>0: gone.append(100*d*(c[j]-c[i])/W)
                    if j+1<e: cap+=d*(c[j+1]-c[j])
        i=e
    return al,got,np.median(np.array(late)) if late else 0.,np.median(np.array(gone)) if gone else 0.,100*cap/max(way,1e-9)
@njit(cache=True)
def _stay(s,a,b):
    L=[];f=a
    for i in range(a+1,b):
        if s[i]!=s[i-1]:
            if s[i-1]!=0: L.append(i-f)
            f=i
    return (np.median(np.array(L)) if L else 0.),len(L)
def after(s,k,r,H,lit=True,p=None):
    a,b=r; p=k.c if p is None else p; i=np.arange(a+1,b-H); m=(s[i]!=0)&((s[i]!=s[i-1])|(not lit)); i=i[m]; x=s[i]*(p[i+H]-p[i]); return 100*np.mean(x>0),float(np.mean(x/k.ref[i])),len(i)
def tell(s,k,d,r,name='',H=(3,12,48),show=True):
    a,b=r; j=DEP[d]; A=_score(s,k.A[j],a,b); B=_score(s,k.B[j],a,b); ra=_reach(s,k.A[j],k.c,a,b); rb=_reach(s,k.B[j],k.c,a,b); st,n=_stay(s,a,b); per=86400000/MS[k.tf]/(b-a)
    q=dict(lit=A[0],right=(A[1],B[1]),opp=(A[2],B[2]),quiet=(A[3],B[3]),stay=st,day=n*per,reach=(100*ra[1]/max(ra[0],1),100*rb[1]/max(rb[0],1)),late=(ra[2],rb[2]),gone=(ra[3],rb[3]),cap=(ra[4],rb[4]),after=[after(s,k,r,h) for h in H],all=[after(s,k,r,h,False) for h in H])
    if show:
        f=lambda x:'/'.join(f'{y:.1f}' for y in x)
        print(f"{name:26s} lit {q['lit']:5.1f} right {f(q['right'])} opp {f(q['opp'])} quiet {f(q['quiet'])} stay {st:.0f} day {q['day']:.1f} reach {f(q['reach'])} late {f(q['late'])} gone {f(q['gone'])} caught {f(q['cap'])} | first {' '.join(f'{x[0]:.1f}' for x in q['after'])} all {' '.join(f'{x[0]:.1f}' for x in q['all'])} mean {' '.join(f'{x[1]:+.2f}' for x in q['all'])}",flush=True)
    return q
@njit(cache=True)
def hold(u,d,a,b):
    s=np.zeros(len(u),np.int8); w=0
    for i in range(len(u)):
        if w==1 and u[i]<b: w=0
        if w==-1 and d[i]<b: w=0
        if w==0: w=1 if u[i]>=a else -1 if d[i]>=a else 0
        s[i]=w
    return s
