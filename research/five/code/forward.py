"""the locked model walked forward; forward.py <fold numbers> : fold 0 learns to 2025-07 and measures 2025-07, 08 (for the first bar), 1.. the test"""
import sys; from lib import *; E=['2025-07-01','2025-09-01','2025-11-01','2026-01-01','2026-03-01','2026-05-01','2026-07-01','2026-07-14']
for f in map(int,sys.argv[1:]):
    t=time.time(); m=M('2023-01-01',E[f]); k=np.flatnonzero((T>=ms(E[f]))&(T<ms(E[f+1]))); p=m(k); np.savez(f'fw-{f}.npz',k=k,p=p); m.g.save_model(f'fw-{f}.txt'); print(f,'learned to',E[f],table(p,k),round(time.time()-t),'s',flush=True)
    if f==1: k=np.flatnonzero((T>=ms(E[f]))&(T<ms(E[-2]))); np.savez('fw-old.npz',k=k,p=m(k))
