"""final numbers of a locked model. final.py <tag> -> prints; the bar for signals is always set from the 30 days before"""
import sys,glob,numpy as np; from strictlib import *; from money import report
tag=sys.argv[1]; o=np.concatenate([np.load(f) for f in sorted(glob.glob(f'd/p3-{tag}-?.npy'))]) if tag!='first' else np.load('d/pred-5c.npy'); o=o[np.argsort(o[:,0])]; T,p,y5,y60=o.T; sd=np.sign(p); A=app(T); tr=(sd*A['main']>=0)&(sd*A['card']>=0); al=np.ones(len(T),bool); mn=T%60==0; days=len(np.unique(T//86400))-30; print(tag,'measured days',days)
full=[('trend side',tr,75,60),('any side',al,75,60),('trend side',tr,20,60),('any side',al,20,60),('trend side, whole minutes',tr&mn,75,60),('trend side, 5 min apart',tr,75,300),('trend side',tr,5,60),('any side',al,5,60),('trend side',tr,300,60),('any side',al,300,60)]
for i,(nm,mk,per,cool) in enumerate(full):
    k=pick(T,np.abs(p),per,mk,cool)
    for lb,y in (('5 s late',y5),('60 s late',y60)): report(T[k],np.sign(np.nan_to_num(sd[k]*y[k])),f'{nm} [{per}] {lb}',days)
