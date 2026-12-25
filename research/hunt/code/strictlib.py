import numpy as np
def app(T):
    a=np.concatenate([np.fromfile(f'f/{n}.app').reshape(-1,20) for n in ('C24','D24','T25')]); a=a[np.unique(a[:,0],return_index=True)[1]]; mn=(T//60)*60000; i=np.minimum(np.searchsorted(a[:,0],mn),len(a)-1); ok=a[i,0]==mn; g=lambda c:np.where(ok,a[i,c],np.nan)
    return dict(main=g(9),card=g(19),m5=g(6),m1=g(3))
def pick(T,q,per,mask,cool):
    """the bar for a signal comes from the 30 days before, renewed every 5 days; signals at least `cool` seconds apart"""
    day=(T//86400).astype(int); D=np.unique(day); out=[]; thr=None
    for n_,d in enumerate(D[30:]):
        if n_%5==0:
            hh=np.flatnonzero((day<d)&(day>=d-30)&mask); base=np.sort(q[hh])[::-1]; lo,hi=0,len(base)-1
            for _ in range(14):
                mid=(lo+hi)//2; s=hh[q[hh]>=base[mid]]; n=0; last=-1e18
                for x in T[s]:
                    if x-last>=cool: n+=1; last=x
                if n<per*30: lo=mid
                else: hi=mid
            thr=base[hi]
        last=-1e18
        for x in np.flatnonzero((day==d)&mask&(q>=thr)):
            if T[x]-last>=cool: out.append(x); last=T[x]
    return np.array(out)
