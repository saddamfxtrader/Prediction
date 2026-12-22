"""the families of methods taken from the studies, each as a few numbers of finished candles only.
Every family gives S (turns its sign when the chart is turned upside down) and P (does not)."""
from one import *
def unit(k):
    """one candle's step in its own usual size"""
    x=np.nan_to_num((k.c-lag(k.c,1))/k.ref,posinf=0,neginf=0); s=np.sqrt(np.maximum(ema(x*x,200),1e-6)); return np.clip(x/s,-6,6)
@njit(cache=True)
def _kal(c,r,q):
    """level and slope (local linear trend); slope over its own uncertainty, last surprise"""
    n=len(c); O=np.zeros((n,3)); l=c[0]; b=0.; p00=p11=r[0]**2; p01=0.; z=0.
    for i in range(1,n):
        R=r[i]**2; l+=b; p00+=2*p01+p11; p01+=p11; p11+=q*R; S=p00+R; v=c[i]-l; g0=p00/S; g1=p01/S; l+=g0*v; b+=g1*v
        a00=(1-g0)*p00; a01=(1-g0)*p01; a11=p11-g1*p01; p00,p01,p11=a00,a01,a11; z=.7*z+.3*v/np.sqrt(S); O[i,0]=b/np.sqrt(p11); O[i,1]=z; O[i,2]=(c[i]-l)/r[i]
    return O
@njit(cache=True)
def _bank(c,r,Q,f):
    """several speeds at once, weighted by how well each one foresaw the last candles (multiple model estimation)"""
    n=len(c); K=len(Q); O=np.zeros((n,2)); l=np.full(K,c[0]); b=np.zeros(K); p=np.zeros((K,3)); p[:,0]=p[:,2]=r[0]**2; w=np.zeros(K)
    for i in range(1,n):
        R=r[i]**2; s=0.; m=0.; W=-1e300
        for j in range(K):
            l[j]+=b[j]; p[j,0]+=2*p[j,1]+p[j,2]; p[j,1]+=p[j,2]; p[j,2]+=Q[j]*R; S=p[j,0]+R; v=c[i]-l[j]; g0=p[j,0]/S; g1=p[j,1]/S; l[j]+=g0*v; b[j]+=g1*v
            a=(1-g0)*p[j,0]; d=(1-g0)*p[j,1]; e=p[j,2]-g1*p[j,1]; p[j,0]=a; p[j,1]=d; p[j,2]=e; w[j]=f*w[j]-.5*(np.log(S/R)+v*v/S); W=max(W,w[j])
        for j in range(K): u=np.exp(w[j]-W); s+=u; m+=u*b[j]/np.sqrt(p[j,2]); O[i,1]+=u*j
        O[i,0]=m/s; O[i,1]/=s
    return O
@njit(cache=True)
def _hmm(e,M,V,A):
    """filtered chances of the states; M means, V sds, A moves between states"""
    n=len(e); K=len(M); O=np.zeros((n,K)); p=np.full(K,1/K); q=np.zeros(K)
    for i in range(n):
        s=0.
        for j in range(K):
            a=0.
            for h in range(K): a+=p[h]*A[h,j]
            q[j]=a*(np.exp(-.5*((e[i]-M[j])/V[j])**2)/V[j]+1e-9); s+=q[j]
        for j in range(K): p[j]=q[j]/s; O[i,j]=p[j]
    return O
@njit(cache=True)
def _bw(e,M,V,A,it):
    """Baum-Welch, scaled"""
    n=len(e); K=len(M); M=M.copy(); V=V.copy(); A=A.copy()
    for _ in range(it):
        B=np.zeros((n,K))
        for j in range(K): B[:,j]=np.exp(-.5*((e-M[j])/V[j])**2)/V[j]+1e-9
        a=np.zeros((n,K)); g=np.zeros(n); a[0]=B[0]/K; g[0]=a[0].sum(); a[0]/=g[0]
        for i in range(1,n):
            for j in range(K):
                s=0.
                for h in range(K): s+=a[i-1,h]*A[h,j]
                a[i,j]=s*B[i,j]
            g[i]=a[i].sum(); a[i]/=g[i]
        b=np.ones(K); X=np.zeros((K,K)); s0=np.zeros(K); s1=np.zeros(K); s2=np.zeros(K)
        for i in range(n-1,-1,-1):
            for j in range(K): w=a[i,j]*b[j]; s0[j]+=w; s1[j]+=w*e[i]; s2[j]+=w*e[i]**2
            if i==0: break
            nb=np.zeros(K)
            for h in range(K):
                for j in range(K): x=A[h,j]*B[i,j]*b[j]/g[i]; nb[h]+=x; X[h,j]+=a[i-1,h]*x
            b=nb
        M=s1/s0; V=np.sqrt(np.maximum(s2/s0-M**2,.01))
        for h in range(K): A[h]=X[h]/X[h].sum()
    return M,V,A
@njit(cache=True)
def _quick(e,m,D):
    """the two classic alarms (CUSUM and Shiryaev-Roberts), both ways, and candles since each last stood at zero"""
    n=len(e); O=np.zeros((n,4)); a=b=0.; x=y=0.
    for i in range(n):
        u=m*e[i]-m*m/2; v=-m*e[i]-m*m/2; a=max(0.,a+u); b=max(0.,b+v); O[i,0]=a; O[i,1]=b
        x=np.logaddexp(0.,x)+u if x<50 else 50+u; y=np.logaddexp(0.,y)+v if y<50 else 50+v; O[i,2]=x; O[i,3]=y
    return O
@njit(cache=True)
def _glr(e,W):
    """the most unusual run of steps that ends now, over every start: its size, its age"""
    n=len(e); O=np.zeros((n,2))
    for i in range(n):
        s=0.;best=0.;at=1
        for j in range(1,min(W,i+1)+1):
            s+=e[i-j+1]
            if j>=3:
                z=s/np.sqrt(j)
                if abs(z)>abs(best): best=z; at=j
        O[i,0]=best; O[i,1]=at/W
    return O
@njit(cache=True)
def _bocpd(e,D,t2,R):
    """Bayesian online change point (Adams & MacKay): drift since the last change, its certainty, how long ago, chance of a very new one"""
    n=len(e); O=np.zeros((n,4)); p=np.zeros(R+1); p[0]=1.; s=np.zeros(R+1); H=1/D; k=max(2,int(D/8))
    for i in range(n):
        q=np.zeros(R+1); z=np.zeros(R+1); c0=0.; tot=0.
        for r in range(R+1):
            if p[r]<1e-12: continue
            v=1/(1/t2+r); m=v*s[r]; w=p[r]*np.exp(-.5*(e[i]-m)**2/(1+v))/np.sqrt(1+v); c0+=w*H; j=min(r+1,R); q[j]+=w*(1-H); z[j]=s[r]+e[i] if r<R else s[r]*(1-1/R)+e[i]
        q[0]=c0; z[0]=0.; tot=q.sum(); p=q/tot; s=z; m=0.; a=0.; f=0.; g=0.
        for r in range(R+1):
            if p[r]<1e-12: continue
            v=1/(1/t2+r); m+=p[r]*v*s[r]; g+=p[r]*v*s[r]/np.sqrt(v); a+=p[r]*r
            if r<=k: f+=p[r]
        O[i,0]=m/np.sqrt(t2); O[i,1]=g; O[i,2]=a/D; O[i,3]=f
    return O
@njit(cache=True)
def _jump(F,C,lam):
    """statistical jump model, read online: the price of being in each state, a change costs lam"""
    n=len(F); K=len(C); V=np.zeros(K); O=np.zeros((n,K))
    for i in range(n):
        m=V.min()
        for j in range(K): V[j]=min(V[j],m+lam)+.5*((F[i]-C[j])**2).sum()
        V-=V.min(); O[i]=V
    return O
@njit(cache=True)
def _scan(c,W):
    """trend scanning: straight lines through the last w closes for every w; the strongest one"""
    n=len(c); K=len(W); O=np.zeros((n,5)); m=W.max()
    for i in range(m,n):
        best=0.;bw=0;a=0.;agree=0.; sl=0.
        for x in range(K):
            w=W[x]; s=0.;q=0.;p=0.;h=(w-1)/2
            for j in range(w): y=c[i-w+1+j]-c[i]; s+=y; q+=y*y; p+=(j-h)*y
            sx=w*(w*w-1)/12; sy=q-s*s/w; r=p/np.sqrt(sx*sy) if sy>0 else 0.; r=min(max(r,-.9999),.9999); t=r*np.sqrt((w-2)/(1-r*r)); a+=r/K; agree+=np.sign(r)/K
            if abs(t)>abs(best): best=t; bw=x; sl=r
        O[i,0]=np.sign(best)*np.log1p(abs(best)); O[i,1]=sl; O[i,2]=a; O[i,3]=agree; O[i,4]=bw/K
    return O
@njit(cache=True)
def _tv(y,lam):
    """L1 filter (total variation, Condat 2013) of one window; the last level and its age"""
    N=len(y); x=np.zeros(N); k=k0=km=kp=0; vmin=y[0]-lam; vmax=y[0]+lam; umin=lam; umax=-lam
    while True:
        if k==N-1:
            if umin<0:
                while k0<=km: x[k0]=vmin; k0+=1
                k=km=k0; vmin=y[k]; umin=lam; umax=vmin+lam-vmax; 
                continue
            elif umax>0:
                while k0<=kp: x[k0]=vmax; k0+=1
                k=kp=k0; vmax=y[k]; umax=-lam; umin=vmax-lam-vmin; 
                continue
            else:
                v=vmin+umin/(k-k0+1); return v,k-k0+1
        umin+=y[k+1]-vmin
        if umin<-lam:
            while k0<=km: x[k0]=vmin; k0+=1
            k=k0=km=kp=km+1 if False else k0; vmin=y[k]; vmax=vmin+2*lam; umin=lam; umax=-lam; km=kp=k; continue
        umax+=y[k+1]-vmax
        if umax>lam:
            while k0<=kp: x[k0]=vmax; k0+=1
            k=k0; vmax=y[k]; vmin=vmax-2*lam; umin=lam; umax=-lam; km=kp=k; continue
        k+=1
        if umin>=lam: km=k; vmin+=(umin-lam)/(km-k0+1); umin=lam
        if umax<=-lam: kp=k; vmax+=(umax+lam)/(kp-k0+1); umax=-lam
@njit(cache=True)
def _l1(e,W,lam):
    n=len(e); O=np.zeros((n,2))
    for i in range(W,n): v,a=_tv(e[i-W+1:i+1],lam); O[i,0]=v; O[i,1]=a/W
    return O
@njit(cache=True)
def _perm(e,W):
    """disorder of the order of three neighbours (permutation entropy)"""
    n=len(e); O=np.zeros(n); c=np.zeros(6); H=np.zeros(n,np.int64)
    for i in range(2,n):
        a,b,d=e[i-2],e[i-1],e[i]; H[i]=(a<b)*1+(b<d)*2+(a<d)*4; H[i]=[0,1,2,3,3,4,5,5][H[i]]; c[H[i]]+=1
        if i-W>=2: c[H[i-W]]-=1
        s=c.sum(); q=0.
        for j in range(6):
            if c[j]>0: q-=c[j]/s*np.log(c[j]/s)
        O[i]=q/1.7918
    return O
@njit(cache=True)
def _dc(h,l,c,th):
    """directional change: which way, how far beyond the turn, how long since, turns so far"""
    n=len(c); O=np.zeros((n,4)); d=1; x=c[0]; p=c[0]; t=0; N=0
    for i in range(1,n):
        if d>0:
            x=max(x,h[i])
            if x-c[i]>=th[i]: d=-1; p=c[i]; x=l[i]; t=i; N+=1
        else:
            x=min(x,l[i])
            if c[i]-x>=th[i]: d=1; p=c[i]; x=h[i]; t=i; N+=1
        O[i,0]=d; O[i,1]=(c[i]-p)/th[i]; O[i,2]=(i-t); O[i,3]=N
    return O
def conv(x,w):
    """w[0] is the newest"""
    y=np.convolve(x,w)[:len(x)]; y[:len(w)]=0; return y
def sg(n):
    """end slope of a parabola through the last n closes (Savitzky-Golay, one sided)"""
    t=-np.arange(n)[::1].astype(float); A=np.column_stack([np.ones(n),t,t*t]); return np.linalg.pinv(A)[1]
@njit(cache=True)
def _ss(x,n,ult):
    """Ehlers: SuperSmoother, UltimateSmoother"""
    a=np.exp(-1.414*np.pi/n); c2=2*a*np.cos(1.414*np.pi/n); c3=-a*a; c1=(1+c2-c3)/4 if ult else 1-c2-c3; y=x.copy()
    for i in range(3,len(x)): y[i]=(1-c1)*x[i]+(2*c1-c2)*x[i-1]-(c1+c3)*x[i-2]+c2*y[i-1]+c3*y[i-2] if ult else c1*(x[i]+x[i-1])/2+c2*y[i-1]+c3*y[i-2]
    return y
def wma(x,n): n=max(1,int(round(n))); w=np.arange(n,0,-1.); return conv(x-x[0],w/w.sum())+x[0]
BWFIT={}
def fams(k,d,which=None):
    j=DEP[d]; N=EM[d]; L=LEN[d]; c,r=k.c,k.ref; z0=NZ[k.tf][j]; e=unit(k); R={}; ok=lambda n:which is None or n in which
    def put(f,S,P={}): R[f]=(S,P)
    if ok('kalman'):
        S={};P={}
        for q in (.2,.4,.8): o=_kal(c,r,(N*q*1.5)**-4.); S[f'k{q}']=o[:,0]; S[f'u{q}']=o[:,1]
        o=_bank(c,r,np.array([(N*q)**-4. for q in (.2,.4,.8,1.6)]),1-1/L); S['bank']=o[:,0]; P['speed']=o[:,1]; put('kalman',S,P)
    if ok('hmm'):
        S={};P={}
        for a in (.6,1.2):
            for g in (1,3): m=2*a/np.sqrt(L); q=1/(L*g); o=_hmm(e,np.array([m,0,-m]),np.ones(3),np.array([[1-q,q*.7,q*.3],[q/2,1-q,q/2],[q*.3,q*.7,1-q]])); S[f'h{a}{g}']=o[:,0]-o[:,2]; P[f'n{a}{g}']=o[:,1]
        if k.tf not in BWFIT:
            u=load('a',k.tf); x=unit(u)[3000:123000 if k.tf=='M1' else None]; x=x[:100000]; q=.02; BWFIT[k.tf]=[_bw(x,np.array([m0,0,-m0]),np.array([1.,.7,1.]),np.array([[1-q,q/2,q/2],[q/2,1-q,q/2],[q/2,q/2,1-q]]),40) for m0 in (.15,)]
        M,V,A=BWFIT[k.tf][0]; o=_hmm(e,M,V,A); a,b=np.argmax(M),np.argmin(M); o2=_hmm(-e,M,V,A); S['bw']=(o[:,a]-o[:,b]-o2[:,a]+o2[:,b])/2; P['bwn']=o.max(1)+o2.max(1); put('hmm',S,P)
    if ok('quickest'):
        S={};P={}
        for a in (1.2,2.5,4.): m=a/np.sqrt(L); o=_quick(e,m,L); S[f'c{a}']=o[:,0]-o[:,1]; P[f'c{a}m']=np.maximum(o[:,0],o[:,1]); S[f's{a}']=np.clip(o[:,2],-5,30)-np.clip(o[:,3],-5,30)
        o=_glr(e,2*L); S['g']=o[:,0]; P['ga']=o[:,1]; put('quickest',S,P)
    if ok('bocpd'):
        S={};P={}
        for g,a in ((.5,3),(1,1.5),(3,2)): o=_bocpd(e,float(L*g),(a**2)/L,min(300,4*L)); S[f'm{g}{a}']=o[:,0]; S[f't{g}{a}']=o[:,1]; P[f'r{g}{a}']=o[:,2]; P[f'n{g}{a}']=o[:,3]
        put('bocpd',S,P)
    if ok('jump'):
        S={};P={}; F=np.column_stack([ema(e,max(1.5,L*q))*np.sqrt(L*q) for q in (.25,.6)]); F=np.ascontiguousarray(F)
        for a in (.8,1.4):
            for lam in (2.,8.): o=_jump(F,np.array([[a,a],[0,0],[-a,-a]]),lam); S[f'j{a}{lam}']=o[:,2]-o[:,0]; P[f'f{a}{lam}']=o[:,1]-np.minimum(o[:,0],o[:,2])
        put('jump',S,P)
    if ok('scan'):
        S={};P={}
        for u,Q in (('s',(.2,.3,.4,.5,.7,1)),('l',(.5,.7,1,1.4,2,2.8,4))): o=_scan(c,np.array(sorted({max(4,round(L*q)) for q in Q}))); S.update({f't{u}{x}':o[:,x] for x in range(4)}); P['w'+u]=o[:,4]
        put('scan',S,P)
    if ok('cta'):
        S={};P={}
        for q in (.25,.5,1,2,4):
            f=max(1.,N*q); w=(ema(c,f)-ema(c,4*f))/r/np.sqrt(f); S[f'w{q}']=w; S[f'q{q}']=w*np.exp(-w*w/4)
            if q<4: S[f'a{q}']=w-lag(w,max(1,round(f)))
            n=max(4,round(4*f)); H=rmax(k.h,n); B=-rmax(-k.l,n); S[f'b{q}']=ema((c-(H+B)/2)/np.maximum(H-B,1e-9),max(1.,f/2))
        S['blend']=np.mean([np.sign(c-lag(c,max(1,round(L*q)))) for q in (.25,.5,1,2,4)],0); put('cta',S,P)
    if ok('dc'):
        S={};P={}; V=0
        for q in (.35,.5,.7,1,1.4,2): o=_dc(k.h,k.l,c,YM[k.tf][j]*q*r); S[f'd{q}']=o[:,0]; S[f'o{q}']=o[:,1]; P[f't{q}']=np.log1p(o[:,2]/L); V=V+o[:,0]
        S['votes']=V; o=_dc(k.h,k.l,c,YM[k.tf][j]*.35*r); P['turns']=o[:,3]-lag(o[:,3],2*L); put('dc',S,P)
    if ok('l1'):
        S={};P={}
        for lam in (.35,.7,1.4): o=_l1(e,min(250,max(24,4*L)),lam*np.sqrt(L)); S[f'l{lam}']=o[:,0]*np.sqrt(L); S[f's{lam}']=o[:,0]*np.sqrt(np.maximum(o[:,1],1e-3)*min(250,max(24,4*L))); P[f'a{lam}']=o[:,1]
        put('l1',S,P)
    if ok('regime'):
        P={}; x=(c-lag(c,1))/r
        for w in (max(20,L),max(60,4*L)):
            v=np.maximum(roll(x*x,w)/w,1e-9)
            for q in (2,4,8): y=(c-lag(c,q))/r; P[f'vr{w}{q}']=roll(y*y,w)/w/q/v
            P[f'bp{w}']=np.pi/2*roll(np.abs(x*lag(x,1)),w)/w/v; P[f'pe{w}']=_perm(e,w); P[f'ch{w}']=np.log(np.maximum(roll(k.h-k.l,w)/np.maximum(rmax(k.h,w)+rmax(-k.l,w),1e-9),1))/np.log(w); P[f'gk{w}']=np.sqrt(roll(np.log(k.h/k.l)**2,w)/w)*c/r
        for q in (4,16,64): P[f'vv{q}']=ema(x*x,q)/np.maximum(ema(x*x,q*8),1e-9)
        put('regime',{},P)
    if ok('smooth'):
        S={}
        for q in (.5,1,2):
            n=max(4,round(L*q)); S[f'sg{q}']=conv(c-c[0],sg(n))/r*np.sqrt(n)
            for u in (0,1): y=_ss(c,max(3.,L*q),u); S[f'ss{q}{u}']=(y-lag(y,1))/r*np.sqrt(L*q)
            n=max(4,round(L*q)); y=wma(2*wma(c,n/2)-wma(c,n),np.sqrt(n)); S[f'hu{q}']=(y-lag(y,1))/r*np.sqrt(n)
            a=ema(c,N*q); b=ema(a,N*q); t=ema(b,N*q); y=3*a-3*b+t; S[f'te{q}']=(y-lag(y,1))/r*np.sqrt(N*q)
        put('smooth',S)
    if ok('signature'):
        S={};P={}
        for q in (.5,1,2):
            n=max(4,round(L*q)); u=1-np.arange(n)/n
            for p in range(4): S[f'm{q}{p}']=conv(e,u**p)/np.sqrt(n)
            S[f'c{q}']=roll(e**3,n)/n; S[f'x{q}']=roll(e*np.abs(e),n)/np.sqrt(n); P[f'v{q}']=roll(e*e,n)/n; g=(c-ema(c,n))/r/np.sqrt(n); P[f'i{q}']=roll(g*g,n)/n; S[f'a{q}']=roll(lag(g,1)*np.abs(e),n)/n
        put('signature',S,P)
    if ok('clock'):
        t=k.t/60000; P={}; S={}
        for nm,T in (('day',1440),('hour',60),('quarter',15),('week',10080)):
            if T*60000<MS[k.tf]: continue
            P[nm+'s']=np.sin(2*np.pi*t/T); P[nm+'c']=np.cos(2*np.pi*t/T)
        P['wd']=((t//1440+3)%7>=5).astype(float); n=1440*60000//MS[k.tf]; tr=k.h-k.l; P['usual']=np.mean([lag(ema(tr,5),n*x-5) for x in (1,2,3)],0)/r
        q=(t+0)%(60 if k.tf=='M15' else 15)==0; i=np.maximum.accumulate(np.where(q,np.arange(k.n),0)); S['open']=e[i]; put('clock',S,P)
    if ok('flow'):
        S={};P={}
        for nm,v,tb,nt in (('s',k.v,k.tb,k.nt),('f',k.fv,k.ftb,k.fnt)):
            im=2*tb-v
            for q in (.25,.5,1,3): n=max(1,round(L*q)); S[f'{nm}{q}']=roll(im,n)/np.maximum(roll(v,n),1e-9)
            P[nm+'v']=ema(v,max(2,L/4))/np.maximum(ema(v,300),1e-9); P[nm+'n']=ema(nt,max(2,L/4))/np.maximum(ema(nt,300),1e-9)
        S['basis']=((k.fc-c)-ema(k.fc-c,288))/r; put('flow',S,P)
    if ok('bigger'):
        S={};P={}
        for n in (90,180,360): x=ema(c,n); S[f'v{n}']=(x-lag(x,1))/r*np.sqrt(n); S[f'd{n}']=(c-x)/r/np.sqrt(n)
        for n in (200,400,800): H=rmax(k.h,n); B=-rmax(-k.l,n); S[f'p{n}']=(2*c-H-B)/np.maximum(H-B,1e-9); P[f'w{n}']=(H-B)/r/np.sqrt(n)
        for m in (1.8,3): o=zz(k.h,k.l,c,r,YM[k.tf][2]*m); S[f'z{m}']=o[:,0]; S[f'l{m}']=o[:,1]
        put('bigger',S,P)
    return R
NAMES=('kalman','hmm','quickest','bocpd','jump','scan','cta','dc','l1','regime','smooth','signature','clock','flow','bigger')
