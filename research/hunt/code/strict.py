"""the honest count: the bar for a signal is set from the 30 days before; at most one signal in `cool` seconds; optionally only the trend's side. strict.py <hz> """
import sys,numpy as np,datetime as dt; hz=sys.argv[1]; o=np.load(f'd/pred-{hz}.npy'); T,p,y5,y60=o.T; S=''
app=np.fromfile(S+'f/T25.app').reshape(-1,20); r=((T-app[0,0]/1e3)//60).astype(int); ok=r<len(app); main=np.where(ok,app[np.minimum(r,len(app)-1),9],np.nan); card=np.where(ok,app[np.minimum(r,len(app)-1),19],np.nan); m5=np.where(ok,app[np.minimum(r,len(app)-1),6],np.nan)
sd=np.sign(p-.5); q=np.abs(p-.5); day=(T//86400).astype(int); D=np.unique(day)
def pick(per,mask,cool):
    out=[]; thr=None
    for d in D[30:]:
        h=(day<d)&(day>=d-30)&mask; k=np.flatnonzero((day==d)&mask); base=np.sort(q[h])[::-1]
        # the bar that would have given `per` spaced signals a day over the last 30 days
        lo,hi=0,len(base)-1
        if d==D[30] or d%5==0 or thr is None:
            hh=np.flatnonzero(h)
            for _ in range(12):
                mid=(lo+hi)//2; t=base[mid]; s=hh[q[hh]>=t]; n=0; last=-1e18
                for x in T[s]:
                    if x-last>=cool: n+=1; last=x
                if n<per*30: lo=mid
                else: hi=mid
            thr=base[hi]
        last=-1e18
        for x in k[q[k]>=thr]:
            if T[x]-last>=cool: out.append(x); last=T[x]
    return np.array(out)
def row(k,name):
    a=[]; 
    for y in (y5,y60): z=sd[k]*y[k]; z=z[np.isfinite(z)&(z!=0)]; a.append(100*(z>0).mean())
    nd=len(D)-30; mo=np.array([dt.datetime.fromtimestamp(x,dt.UTC).strftime('%y-%m') for x in T[k]]); z=sd[k]*y5[k]; by=' '.join(f"{100*(z[(mo==m)&(z!=0)]>0).mean():.0f}" for m in np.unique(mo)); run=mx=0
    for v in z:
        if v>0: run=0
        elif v<0: run+=1; mx=max(mx,run)
    print(f'{name:34s} {len(k)/nd:5.0f}/d  {a[0]:.1f} | {a[1]:.1f}   mean move {np.nanmean(z):+.2f} bps  months {by}  losses in a row {mx}',flush=True)

al=np.ones(len(T),bool); tr=(sd*main>=0)&(sd*card>=0); st=(sd*main>0)
for nm,mk in (('any side',al),('not against M15 Main or card',tr),('with M15 Main',st)):
    for cool in ((60,300) if nm!='with M15 Main' else (60,)):
        for per in ((5,20,75) if cool==60 else (75,)): row(pick(per,mk,cool),f'{nm}, {cool}s apart, {per}')
