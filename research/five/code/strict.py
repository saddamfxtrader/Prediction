from judge import *; h1=np.sign(np.asarray(X[names.index('H1 ema 9-21')],float))
A=np.where(main!=0,main,h1); DEF={'not against (as before)':lambda s,k:(s*main[k]>=0)&(s*card[k]>=0),'main, else H1':lambda s,k:(s==A[k])&(s*card[k]>=0),"H1's side, Main not against (DIP's)":lambda s,k:(s==h1[k])&(s*main[k]>=0)&(s*card[k]>=0),'Main and H1 both':lambda s,k:(s==h1[k])&(s*main[k]>0)&(s*card[k]>=0)}
def barof(z,f,per=76): k,p=z['k'],z['p']; g=f(np.sign(p),k); q=np.sort(np.abs(p[g]))[::-1]; return q[min(len(q)-1,int(per*len(np.unique(day[k]))))]
if __name__=='__main__':
    k=np.flatnonzero((T>=ms('2025-01-01'))&(T<ms('2025-09-01'))); p=np.load('dev-A.npy'); days=len(np.unique(day[k]))
    for nm,f in DEF.items(): g=f(np.sign(p),k); q=np.flatnonzero(g); o=q[np.argsort(-np.abs(p[q]))][:76*days]; print('choosing months |',nm,'| share of minutes',g.mean().round(2),'| 76/day',round(right(np.sign(p[o]),s5[k[o]]),1),round(right(np.sign(p[o]),s60[k[o]]),1))
    for nm,f in DEF.items():
        KK=[];SS=[];B=[]
        for i in range(1,7): b=barof(F[i-1],f); kk,pp=F[i]['k'],F[i]['p']; g=f(np.sign(pp),kk)&(np.abs(pp)>=b); KK.append(kk[g]); SS.append(np.sign(pp[g])); B.append(round(float(b),3))
        a=np.concatenate(KK[:5]); s=np.concatenate(SS[:5]); g=T[a]>=ms('2025-10-01'); print(nm,B); show('   Oct-Jun',a[g],s[g],273); show('   July',KK[5],SS[5],13)
