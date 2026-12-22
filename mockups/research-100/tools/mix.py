"""the networks alone, together, and mixed with everything else, at the same share of right answers.  argv: nets (M5 + M15, six places) | rocket (nine places)"""
import sys,json,time,os
if sys.argv[1]=='nets': os.environ['NOM1']='1'
from bench import *
SIX=sys.argv[1]=='nets'; t0=time.time(); g=np.load(R+('goal6.npy' if SIX else 'goal.npy')); goal=dict(zip(PL,g)); b=np.load(R+('base6.npz' if SIX else 'base.npz')); U0={p:b[f'{p[0]}-{p[1]}'] for p in PL}
def put(name,U,mb):
    Z,m=judge(name,U,goal); row=dict(name=name,places=len(PL),loss=round(quality(U),4),develop={c:round(float(v),2) for c,v in zip(COL,m[:5].mean(0))},years=[[round(float(v),2) for v in x] for x in m],times=round(float(m[:5,0].mean()/mb[:5,0].mean()),3)); print('   log loss',row['loss'],'times',row['times'],'by year',(m[:,0]/mb[:,0]).round(3),round(time.time()-t0),flush=True); open(R+('results6.jsonl' if SIX else 'results.jsonl'),'a').write(json.dumps(row)+'\n')
lg=lambda u:np.log(np.clip(u,1e-4,1-1e-4)/(1-np.clip(u,1e-4,1-1e-4))); mean=lambda *V:{p:1/(1+np.exp(-np.mean([lg(v[p]) for v in V],0))) for p in PL}
Zb,mb=judge('PR 88 formula',U0,goal); print('log loss',round(quality(U0),4),flush=True)
ALL=['rel']+'kalman+hmm+quickest+bocpd+jump+scan+cta+dc+l1+regime+smooth+signature+clock+bigger'.split('+')
if SIX:
    N={}
    for kind in ('gru','tcn'):
        N[kind]={}
        for tf in ('M5','M15'):
            A=np.stack([np.load(R+f'net-{kind}-{tf}-{f}.npy') for f in range(6)]); assert ((~np.isnan(A[:,:,0])).sum(0)==1).all(); A=np.nansum(A,0)
            for d,q in zip(DEP,(0,2,4)): N[kind][(tf,d)]=A[:,q:q+2]
    put('gru',N['gru'],mb); put('tcn',N['tcn'],mb); put('gru + tcn, mean',mean(N['gru'],N['tcn']),mb); T,_,_=answers(ALL,BIG,90); put('everything + gru + tcn, mean',mean(T,T,N['gru'],N['tcn']),mb)
else:
    K={p:np.clip(np.load(R+f'rocket-{p[0]}-{p[1]}.npy'),1e-3,1-1e-3) for p in PL}; put('minirocket',K,mb); T,_,_=answers(ALL,BIG,90); np.savez(R+'all9.npz',**{f'{a}-{c}':x for (a,c),x in T.items()}); put('everything + minirocket, mean',mean(T,T,K),mb)
