from judge import *; k=np.concatenate(K[:5]); sd=np.concatenate(P[:5]); m=main[k]*sd; c=card[k]*sd
for a in (1,0):
    for b in (1,0): q=(m==a)&(c==b); print('M15 Main',('with','flat')[1-a],'| card',('with','waits')[1-b],end=' '); show('',k[q],sd[q],303) if q.sum() else print(0)
g=np.isfinite(main)&(T>=ms('2025-09-01')); print('minutes: Main flat',(main[g]==0).mean().round(3),'card waits',(card[g]==0).mean().round(3),'both',((main[g]==0)&(card[g]==0)).mean().round(3))
gap=np.diff(np.r_[0,T[k]])/6e4; print('runs (new after 5+ min):',((gap>5)).sum()/303,'a day; after 1+ min gap',(gap>1).sum()/303); h=np.bincount(((T[k]%864e5)//36e5).astype(int),minlength=24)/303; print('by UTC hour',h.round(1)); d=np.bincount(day[k]-day[k].min()); print('signals on a day: middle half',np.quantile(d,[.05,.25,.5,.75,.95]))
