import sys
from one import *
def sig9(k,p,j,a,b,side=True):
    s=hold(p[:,0].astype(float),p[:,1].astype(float),a,b)
    if side: s=np.where(s==k.st[:,j,1],s,0).astype(np.int8)
    return s
if __name__=='__main__':
    TH=[(.78,.72),(.80,.74),(.82,.76),(.82,.82),(.84,.78),(.86,.80)]; tot={t:[] for t in ['now']+TH}
    for tf in (sys.argv[1:] or ('M5','M15','M1')):
        sp,_=spans(tf)
        for d,j in DEP.items():
            P=[np.load(f'f-{s}-{tf}-{d}.npy') for s in 'ab']; k0,k=sp[0][0],sp[1][0]; L=sp[1][2]; v=sp[1][3]
            Rg=[(k,P[1],L[1]),(k,P[1],v)] if tf=='M1' else [(k0,P[0],sp[0][2][0]),(k,P[1],L[0]),(k,P[1],L[1]),(k,P[1],v)]
            av=lambda a:sum(a)/2; m_=lambda q,g:f'{np.mean([g(x) for x in q[:-1]]):5.1f}|{g(q[-1]):5.1f}'
            G=dict(lit=lambda x:x['lit'],right=lambda x:av(x['right']),opp=lambda x:av(x['opp']),quiet=lambda x:av(x['quiet']),stay=lambda x:x['stay'],day=lambda x:x['day'],reach=lambda x:av(x['reach']),late=lambda x:av(x['late']),gone=lambda x:av(x['gone']))
            for t in tot:
                q=[tell((np.where(k_.st[:,j,4]>=2,k_.st[:,j,1],0).astype(np.int8) if t=='now' else sig9(k_,p,j,*t)),k_,d,r,show=False,H=(12,)) for k_,p,r in Rg]
                tot[t].append([[np.mean([g(x) for x in q[:-1]]),g(q[-1])] for g in G.values()]); print(f'{tf:3s} {d:6s} {str(t):12s}',' '.join(f'{n} {m_(q,g)}' for n,g in G.items()),flush=True)
    print('mean of the places'); 
    for t,x in tot.items(): x=np.mean(x,0); print(f'{str(t):12s}',' '.join(f'{n} {a:5.1f}|{b:5.1f}' for n,(a,b) in zip(G,x)))
