from strict import *; f=DEF['not against (as before)']; KK=[];SS=[]
for i in range(1,7): b=barof(F[i-1],f); kk,pp=F[i]['k'],F[i]['p']; g=f(np.sign(pp),kk)&(np.abs(pp)>=b); KK.append(kk[g]); SS.append(np.sign(pp[g]))
a=np.concatenate(KK[:5]); s=np.concatenate(SS[:5]); g=T[a]>=ms('2025-10-01'); a,s=a[g],s[g]
for nm,q in (('with the trend (Main, or Main flat and H1)',lambda a,s:s==A[a]),('no trend yet (Main flat, H1 the other way)',lambda a,s:s!=A[a]),('with M15 Main',lambda a,s:s*main[a]>0),('Main flat',lambda a,s:main[a]==0)): show(nm,a[q(a,s)],s[q(a,s)],273); show('     July',KK[5][q(KK[5],SS[5])],SS[5][q(KK[5],SS[5])],13)
E=[F[5],F[6]]; both=dict(k=np.concatenate([z['k'] for z in E]),p=np.concatenate([z['p'] for z in E])); print('bar for the page, May - 13 July',barof(both,f)); print('with that bar, a day in each month:',[(F[i]['k'].size and round(float((f(np.sign(F[i]['p']),F[i]['k'])&(np.abs(F[i]['p'])>=barof(both,f))).sum()/len(np.unique(day[F[i]['k']]))),0)) for i in range(7)])
