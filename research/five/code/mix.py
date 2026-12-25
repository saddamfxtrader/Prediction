from lib import *; k=np.flatnonzero((T>=ms('2025-01-01'))&(T<ms('2025-09-01'))); P={q:np.load(f'dev-{q}.npy') for q in 'ABCDEFG'}; P={q:p/p.std() for q,p in P.items()}
for c in ('AB','AD','BD','AG','BG','ABD','ABDG','DE','ADE','ABCDEG'): print(c,table(sum(P[q] for q in c),k))
# trend signals and what DIP / DON'T CHASE says at the same time is asked later
