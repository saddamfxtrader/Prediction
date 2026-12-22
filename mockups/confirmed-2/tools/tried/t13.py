from t11 import *
P=[np.load('f-a-M5-main.npy').astype(float),np.load('f-b-M5-main.npy').astype(float)]
for nm in ('card has a side: chance of that side','card waits: chance of the likelier side'):
    print(nm)
    for lo in (.0,.3,.4,.5,.6,.7,.8,.9):
        hi={.0:.3}.get(lo,lo+.1); o=[]
        for j,(k,u,s,(a,b)) in enumerate(R):
            c=CA[j][0][a:b]; p=P[s][a:b]; d=np.where(p[:,0]>=p[:,1],1,-1); w=c!=0
            if 'waits' in nm: w=~w; x=d
            else: x=c
            q=np.where(x>0,p[:,0],p[:,1]); m=w&(q>=lo)&(q<hi); A,B=R[j][0].A[2][a:b],R[j][0].B[2][a:b]
            o.append(f'{100*m.sum()/w.sum():4.1f}% said {100*q[m].mean():.0f} was {50*((A[m]==x[m]).mean()+(B[m]==x[m]).mean()):.0f} opp {50*((A[m]==-x[m]).mean()+(B[m]==-x[m]).mean()):.0f}' if m.sum()>50 else '   -   ')
        print(f'  {lo:.1f}-{hi:.1f}',' | '.join(o))
# how early each limit is seen: the share of the trend's way gone, counting WAIT too
for t in (.5,.6,.7,.8): pr(f'chance {t} (anywhere)',ev(lambda j:hold(P[R[j][2]][:,0],P[R[j][2]][:,1],t,t)))
pr('card side',ev(lambda j:CA[j][0]))
