from lab import *
@njit(cache=True)
def ema(x,n):
    a=2/(n+1); y=np.empty(len(x)); y[0]=x[0]
    for i in range(1,len(x)): y[i]=y[i-1]+a*(x[i]-y[i-1])
    return y
@njit(cache=True)
def reg(x,n):
    """slope t-value and r of the straight line through the last n closes"""
    N=len(x); t=np.zeros(N); mx=(n-1)/2; sxx=n*(n*n-1)/12
    for i in range(n-1,N):
        s=0.;q=0.;p=0.; b=x[i]
        for j in range(n):
            y=x[i-n+1+j]-b; s+=y; q+=y*y; p+=(j-mx)*y
        syy=q-s*s/n; r=p/np.sqrt(sxx*syy) if syy>0 else 0.; t[i]=r
    return t
@njit(cache=True)
def rmax(x,n):
    y=np.empty(len(x))
    for i in range(len(x)): y[i]=x[max(0,i-n+1):i+1].max()
    return y
@njit(cache=True)
def zz(h,l,c,ref,m):
    """swing: way, length so far, back from its best, age of the best, age of the turn; and the step of the last two highs and lows"""
    n=len(c); O=np.zeros((n,6)); d=0; hi=lo=20; ph0=ph1=pl0=pl1=np.nan; turn=20
    for i in range(21,n):
        if d>=0 and h[i]>=h[hi]: hi=i
        elif d<=0 and l[i]<=l[lo]: lo=i
        elif d>=0 and h[hi]-l[i]>m*ref[i]: ph0=ph1; ph1=h[hi]; turn=hi; d=-1; lo=i
        elif d<=0 and h[i]-l[lo]>m*ref[i]: pl0=pl1; pl1=l[lo]; turn=lo; d=1; hi=i
        if d==0:
            if h[i]>=h[hi]: hi=i
            if l[i]<=l[lo]: lo=i
        z=m*ref[i]; O[i,0]=d
        if d>0: O[i,1]=(h[hi]-(pl1 if pl1==pl1 else l[lo]))/z; O[i,2]=(h[hi]-c[i])/z; O[i,3]=i-hi; hh=h[hi]-ph1; ll=pl1-pl0
        elif d<0: O[i,1]=-((ph1 if ph1==ph1 else h[hi])-l[lo])/z; O[i,2]=-(c[i]-l[lo])/z; O[i,3]=-(i-lo); hh=ph1-ph0; ll=l[lo]-pl1
        else: hh=ll=0.
        O[i,4]=hh/z if hh==hh else 0.; O[i,5]=ll/z if ll==ll else 0.
    return O
def roll(x,n): s=np.concatenate([[0.],np.cumsum(x)]); i=np.arange(1,len(x)+1); return s[i]-s[np.maximum(i-n,0)]
def lag(x,n): return np.concatenate([np.repeat(x[0],n),x[:-n]])
YM={'M1':(2.83,6.85,14.4),'M5':(2.81,6.1,10.97),'M15':(2.76,5.54,11.09)}
def feats(k,flow=False,light=False):
    c,r=k.c,k.ref; S={}; P={}
    for n in (2,3,4,6,9,13,20,30,39,55,80,120,170): e=ema(c,n); S[f'v{n}']=(e-lag(e,1))/r*np.sqrt(n); S[f'd{n}']=(c-e)/r/np.sqrt(n)
    for n in (1,2,3,6,12,24,48,96,144,288): S[f'm{n}']=(c-lag(c,n))/r/np.sqrt(n)
    for n in (12,24,48,96,192): S[f'r{n}']=reg(c,n)
    ab=np.abs(c-lag(c,1))
    for n in (12,24,55,110,220): S[f'e{n}']=(c-lag(c,n))/np.maximum(roll(ab,n),1e-9)
    for n in (24,55,110,220):
        H=rmax(k.h,n); L=-rmax(-k.l,n); S[f'p{n}']=(2*c-H-L)/np.maximum(H-L,1e-9); P[f'w{n}']=(H-L)/r/np.sqrt(n)
    for j,m in enumerate(YM[k.tf]):
        for q in ((.5,.7,1.) if j==2 else (1.,)):
            z=zz(k.h,k.l,c,r,m*q)
            for x in range(6): S[f'z{j}{q}_{x}']=z[:,x]
    body=c-k.o; S['b']=body/r; S['wk']=((np.minimum(c,k.o)-k.l)-(k.h-np.maximum(c,k.o)))/r
    tr=k.h-k.l
    for n in (3,14,55): P[f'a{n}']=roll(tr,n)/n/r
    P['atr%']=r/c*100
    for j in range(3): S[f'st{j}']=k.st[:,j,1].astype(float); S[f'lv{j}']=k.st[:,j,2].astype(float)
    if flow:
        for nm,v,tb in (('s',k.v,k.tb),('f',k.fv,k.ftb)):
            im=2*tb-v
            for n in (1,3,12,48,144): S[f'{nm}f{n}']=roll(im,n)/np.maximum(roll(v,n),1e-9)
        for n in (12,48): S[f'cum{n}']=roll(2*k.tb-k.v,n)/np.maximum(roll(k.v,288)/288,1e-9)/np.sqrt(n)
        S['basis']=((k.fc-c)-ema(k.fc-c,288))/r
        P['vr']=roll(k.v,3)/3/np.maximum(roll(k.v,288)/288,1e-9)
    return S,P
def up(k,u,S,P,tag):
    j=below(k,u); return {tag+a:x[j] for a,x in S.items()},{tag+a:x[j] for a,x in P.items()}
KEEP=('v4','v13','v30','v55','v120','d13','d55','d120','m1','m12','m48','m96','m288','r24','r96','r192','e24','e110','e220','p55','p220','z01.0_0','z01.0_1','z01.0_2','z11.0_0','z11.0_1','z11.0_2','z20.5_0','z20.5_1','z20.5_2','z21.0_0','z21.0_1','z21.0_2','z21.0_3','z21.0_4','z21.0_5','st2','lv2','w110','a14')
def build(k,us=(),flow=False,low=None):
    S,P=feats(k,flow)
    for u in us:
        s,p=feats(u); s={a:x for a,x in s.items() if a in KEEP}; p={a:x for a,x in p.items() if a in KEEP}; s,p=up(k,u,s,p,u.tf+'.'); S.update(s); P.update(p)
    n=list(S)+list(P); X=np.column_stack([S[a] for a in S]+[P[a] for a in P]).astype(np.float32); sg=np.array([-1]*len(S)+[1]*len(P),np.float32); return X,sg,n
def folds(k,parts,K=5,days=61):
    """block number of every candle: about two months each"""
    f=np.full(k.n,-1); b=0
    for a,e in parts:
        for i in range(a,e,int(days*86400000/MS[k.tf])): f[i:min(e,i+int(days*86400000/MS[k.tf]))]=b; b+=1
    return f,b
