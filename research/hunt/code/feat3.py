"""signed measures (+ is up) and plain ones at each M5 close, from finished candles only. feat2(file, from_ms, to_ms) -> T, signed{name}, plain{name}, outcomes"""
import numpy as np
from numba import njit
@njit(cache=True)
def ema(x,n):
    k=2/(n+1); o=np.empty(len(x)); e=x[0]
    for i in range(len(x)): e+=k*(x[i]-e); o[i]=e
    return o
@njit(cache=True)
def wil(x,n):
    o=np.empty(len(x)); e=x[0]
    for i in range(len(x)): e+=(x[i]-e)/min(n,i+1); o[i]=e
    return o
@njit(cache=True)
def rmax(x,n):
    o=np.empty(len(x)); q=np.empty(len(x),np.int64); a=b=0
    for i in range(len(x)):
        while b>a and x[q[b-1]]<=x[i]: b-=1
        q[b]=i; b+=1
        if q[a]<=i-n: a+=1
        o[i]=x[q[a]]
    return o
def rmin(x,n): return -rmax(-x,n)
@njit(cache=True)
def rsum(x,n):
    o=np.empty(len(x)); s=0.0
    for i in range(len(x)):
        s+=x[i]
        if i>=n: s-=x[i-n]
        if i%5000==0:
            s=0.0
            for j in range(max(0,i-n+1),i+1): s+=x[j]
        o[i]=s
    return o
def rsi(c,n): d=np.diff(c,prepend=c[0]); u=wil(np.maximum(d,0),n); w=wil(np.maximum(-d,0),n); return 100*u/np.maximum(u+w,1e-12)-50
@njit(cache=True)
def runs(o,c):
    r=np.zeros(len(c)); 
    for i in range(1,len(c)):
        s=np.sign(c[i]-o[i]); r[i]=s if s==0 or np.sign(r[i-1])!=s else r[i-1]+s
    return r
@njit(cache=True)
def supert(h,l,c,a,m):
    n=len(c); o=np.zeros(n); up=c[0]; dn=c[0]; s=1
    for i in range(1,n):
        mid=(h[i]+l[i])/2; u=mid-m*a[i]; d=mid+m*a[i]
        up=max(u,up) if c[i-1]>up else u
        dn=min(d,dn) if c[i-1]<dn else d
        if s>0 and c[i]<up: s=-1
        elif s<0 and c[i]>dn: s=1
        o[i]=(c[i]-(up if s>0 else dn))/max(a[i],1e-9)
    return o
@njit(cache=True)
def struct(o,h,l,c,a,k):
    """swings of k candles each side, known k candles later; breaks by a close. columns: side, age, turn, place, from level, swept, order block, retest"""
    n=len(c); R=np.zeros((9,n)); hi=np.nan; lo=np.nan; bh=bl=True; side=0; age=9999; turn=0; lvl=np.nan; sw=0; sa=99
    ub=ut=np.nan; db=dt=np.nan; oa=0; oba=0
    for i in range(n):
        j=i-k
        if j>=k:
            H=L=True
            for d in range(1,k+1):
                if not (h[j]>h[j-d] and h[j]>=h[j+d]): H=False
                if not (l[j]<l[j-d] and l[j]<=l[j+d]): L=False
            if H: hi=h[j]; bh=False
            if L: lo=l[j]; bl=False
        age+=1; sa+=1
        if not bl and l[i]<lo and c[i]>lo: sw=1; sa=0
        if not bh and h[i]>hi and c[i]<hi: sw=-1; sa=0
        if not bh and c[i]>hi:
            bh=True; turn=1 if side<0 else 0; side=1; age=0; lvl=hi
            for q in range(i-1,max(-1,i-25),-1):
                if c[q]<o[q]: ub=l[q]; ut=h[q]; break
        if not bl and c[i]<lo:
            bl=True; turn=-1 if side>0 else 0; side=-1; age=0; lvl=lo
            for q in range(i-1,max(-1,i-25),-1):
                if c[q]>o[q]: db=l[q]; dt=h[q]; break
        if c[i]<ub: ub=ut=np.nan
        if c[i]>dt: db=dt=np.nan
        A=max(a[i],1e-9); R[0,i]=side; R[1,i]=min(age,500); R[2,i]=turn
        R[3,i]=(2*(c[i]-lo)/(hi-lo)-1) if hi>lo else 0
        R[4,i]=(c[i]-lvl)/A if lvl==lvl else 0
        R[5,i]=sw if sa<=2 else 0
        R[6,i]=(1 if (l[i]<=ut and c[i]>=ub) else 0)-(1 if (h[i]>=db and c[i]<=dt) else 0)
        R[7,i]=side if (age>2 and age<40 and abs(c[i]-lvl)<.3*A) else 0
        R[8,i]=(c[i]-lo)/A if side>0 and lo==lo else (c[i]-hi)/A if hi==hi else 0
    return R
@njit(cache=True)
def gaps(h,l,c,a):
    n=len(c); inn=np.zeros(n); new=np.zeros(n); ub=ut=db=dt=np.nan; ua=da=0
    for i in range(2,n):
        ua+=1; da+=1
        if ub==ub and ua>1 and l[i]<=ut and c[i]>=ub: inn[i]+=1
        if db==db and da>1 and h[i]>=db and c[i]<=dt: inn[i]-=1
        if c[i]<ub or ua>100: ub=ut=np.nan
        if c[i]>dt or da>100: db=dt=np.nan
        if l[i]>h[i-2]+.1*a[i]: ub=h[i-2]; ut=l[i]; ua=0; new[i]=1
        if h[i]<l[i-2]-.1*a[i]: db=h[i]; dt=l[i-2]; da=0; new[i]=-1
    return inn,new
MS={'M1':1,'M5':5,'M15':15,'H1':60,'H4':240}
def grid(file,t_from,t_to):
    a=np.fromfile(file,np.float64).reshape(-1,7); a=a[(a[:,0]>=t_from)&(a[:,0]<t_to)]; t0=int(a[0,0]); t0+=(-t0)%14400000; a=a[a[:,0]>=t0]
    n=int((a[-1,0]-t0)//60000)+1; ix=((a[:,0]-t0)//60000).astype(int); g=np.full((7,n),np.nan); g[:,ix]=a.T; real=~np.isnan(g[4])
    f=np.where(real,np.arange(n),0); np.maximum.accumulate(f,out=f); c=g[4][f]; o=np.where(real,g[1],c); h=np.where(real,g[2],c); l=np.where(real,g[3],c); v=np.where(real,g[5],0); b=np.where(real,g[6],0); return t0,real,o,h,l,c,v,b
def feat2(file,frm,to,warm=40):
    t0,real,o,h,l,c,v,b=grid(file,frm-warm*86400000,to); n=len(c); T=np.arange(max(frm,t0+(warm-5)*86400000 if False else frm),to,60000); i=((T-t0)//60000).astype(int); ok=(i-5>=0)&(i<=n); T,i=T[ok],i[ok]; ok=np.array([real[max(0,x-5):x].all() for x in i]); T,i=T[ok],i[ok]
    S,P={}, {}; bars={}
    for tf,k in MS.items():
        m=n//k; q=lambda x:x[:m*k].reshape(m,k); O,H,L,C,V,B=q(o)[:,0].copy(),q(h).max(1),q(l).min(1),q(c)[:,-1].copy(),q(v).sum(1),q(b).sum(1); j=i//k-1; pc=np.r_[C[0],C[:-1]]
        tr=np.maximum(H,pc)-np.minimum(L,pc); A=np.maximum(wil(tr,14),1e-9); bars[tf]=(O,H,L,C,V,B,A,j); s=lambda nm,x:S.__setitem__(f'{tf} {nm}',np.nan_to_num(x)[j].astype(np.float32)); p=lambda nm,x:P.__setitem__(f'{tf} {nm}',np.nan_to_num(x)[j].astype(np.float32))
        for w in (2,3,5,7,14): s(f'rsi{w}',rsi(C,w))
        for w in (10,20,50):
            mu=rsum(C,w)/w; sd=np.sqrt(np.maximum(rsum((C-mu)**2,w)/w,1e-9)); s(f'boll{w}',(C-mu)/sd)
            if w==20: p('band width',sd/A)
        for w in ((5,14,30,60,120,240) if tf=='M1' else (5,14,48)): hh,ll=rmax(H,w),rmin(L,w); s(f'stoch{w}',2*(C-ll)/np.maximum(hh-ll,1e-9)-1)
        for w in (5,9,21,50,100,200): e=ema(C,w); s(f'from ema{w}',(C-e)/A); s(f'slope ema{w}',np.r_[0,np.diff(e)]/A)
        s('ema 9-21',(ema(C,9)-ema(C,21))/A); s('ema 20-50',(ema(C,20)-ema(C,50))/A)
        md=ema(C,12)-ema(C,26); hs=md-ema(md,9); s('macd',md/A); s('macd hist',hs/A); s('macd hist step',np.r_[0,np.diff(hs)]/A)
        up=np.r_[0,np.diff(H)]; dn=-np.r_[0,np.diff(L)]; pdm=wil(np.where((up>dn)&(up>0),up,0),14); ndm=wil(np.where((dn>up)&(dn>0),dn,0),14); di=(pdm-ndm)/np.maximum(pdm+ndm,1e-9); s('di',di); p('adx',wil(np.abs(di),14))
        tp=(H+L+C)/3; mt=rsum(tp,20)/20; s('cci',(tp-mt)/np.maximum(rsum(np.abs(tp-mt),20)/20,1e-9))
        s('body',(C-O)/A); s('close in bar',(2*C-H-L)/np.maximum(H-L,1e-9)); s('wicks',((np.minimum(O,C)-L)-(H-np.maximum(O,C)))/A); s('run',runs(O,C)); s('supertrend',supert(H,L,C,wil(tr,10),3.0)); p('range',(H-L)/A)
        for w in ((2,3,5,8,10,15,20,30,60,120,240) if tf=="M1" else (2,3,6,12,24)): s(f'move{w}',(C-np.r_[np.full(w,C[0]),C[:-w]])/A/np.sqrt(w))
        dl=2*B-V; s('takers1',dl/np.maximum(V,1e-9)); s('takers3',rsum(dl,3)/np.maximum(rsum(V,3),1e-9)); s('takers12',rsum(dl,12)/np.maximum(rsum(V,12),1e-9)); p('volume',np.log(np.maximum(V,1e-3)/np.maximum(rsum(V,50)/50,1e-3))); p('volume3',np.log(np.maximum(rsum(V,3)/3,1e-3)/np.maximum(rsum(V,50)/50,1e-3)))
        mf=tp*V*np.sign(np.r_[0,np.diff(tp)]); s('mfi',rsum(mf,14)/np.maximum(rsum(np.abs(mf),14),1e-9)); p('atr ratio',wil(tr,5)/np.maximum(wil(tr,50),1e-9)); p('atr share',A/C*1e4)
        s('push x volume',(C-O)/A*np.log1p(V/np.maximum(rsum(V,50)/50,1e-9)))
        if tf!='H4':
            for nm,k2 in (('I',2),('M',5),('E',10)):
                R=struct(O,H,L,C,A,k2); s(f'{nm} side',R[0]); p(f'{nm} age',R[1]); s(f'{nm} turn',R[2]); s(f'{nm} place',np.clip(R[3],-4,4)); s(f'{nm} from level',np.clip(R[4],-15,15)); s(f'{nm} sweep',R[5]); s(f'{nm} block',R[6]); s(f'{nm} retest',R[7]); s(f'{nm} from guard',np.clip(R[8],-15,15))
            a1,a2=gaps(H,L,C,A); s('gap in',a1); s('gap new',a2)
    A5=bars['M5'][6][bars['M5'][7]]; x=c[i-1]
    for nm,w in (('4h',240),('24h',1440),('7d',10080)): hh,ll=rmax(h,w)[i-1],rmin(l,w)[i-1]; S[f'place in {nm}']=(2*(x-ll)/np.maximum(hh-ll,1e-9)-1).astype(np.float32)
    day=(t0//60000+np.arange(n))//1440; first=np.r_[0,np.flatnonzero(np.diff(day))+1]; idx=np.searchsorted(first,i-1,side='right')-1; dh=np.maximum.reduceat(h,first); dlw=np.minimum.reduceat(l,first); pi=np.maximum(idx-1,0)
    S['from day open']=((x-o[first[idx]])/A5).astype(np.float32); S['from prev high']=np.clip((x-dh[pi])/A5,-60,60).astype(np.float32); S['from prev low']=np.clip((x-dlw[pi])/A5,-60,60).astype(np.float32)
    cp=np.cumsum(((h+l+c)/3)*v); cv=np.cumsum(v); st=first[idx]; z=lambda a,e,s0:a[e]-np.where(s0>0,a[np.maximum(s0-1,0)],0)
    S['from day vwap']=((x-z(cp,i-1,st)/np.maximum(z(cv,i-1,st),1e-9))/A5).astype(np.float32)
    for nm,w in (('1h',60),('4h',240),('24h',1440)): s0=np.maximum(i-w,0); S[f'from vwap {nm}']=((x-z(cp,i-1,s0)/np.maximum(z(cv,i-1,s0),1e-9))/A5).astype(np.float32)
    lo30=rmin(l,30)[i-1]; hi30=rmax(h,30)[i-1]; S['day sweep']=((lo30<dlw[pi])&(x>dlw[pi])).astype(np.float32)-((hi30>dh[pi])&(x<dh[pi])).astype(np.float32)
    step=10**np.floor(np.log10(np.median(x)))/10; S['round']=(2*((x/step)%1)-1).astype(np.float32)
    hr=(T//3600000)%24; P['hour']=hr.astype(np.float32); P['minute']=((T//60000)%60).astype(np.float32); P['weekday']=((T//86400000+3)%7).astype(np.float32)
    def mv(L,E=5):
        a=i+L; e=a+E-1; y=np.full(len(i),np.nan); k=e<n; k[k]&=real[a[k]]&real[e[k]]; y[k]=np.sign(c[e[k]]-o[a[k]]); return y
    return T,S,P,mv(0),mv(1),A5
