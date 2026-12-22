"""data/results.json → the two tables of README.md (between the marks)"""
import json,os,re
here=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); D=json.load(open(here+'/data/results.json')); bn=lambda x:str(x).translate(str.maketrans('0123456789','০১২৩৪৫৬৭৮৯')); T={}
for x in D['ninePlaces']['trials']: T.setdefault(x['name'],x)
N=dict(kalman='Kalman filter (কয়েক গতি, নিজে গতি বাছা)',hmm='Hidden Markov: তিন অবস্থা',quickest='CUSUM, Shiryaev–Roberts, GLR',bocpd='Bayesian change point',jump='Statistical jump model',scan='Trend scanning (López de Prado)',cta='EWMAC, breakout: ফান্ডদের নিয়ম',dc='Directional change',l1='L1 trend filter',regime='Variance ratio, entropy, choppiness',smooth='Ehlers, Hull, TEMA, Savitzky–Golay',signature='Path signature',clock='দিনের ও ঘণ্টার সময়',flow='Taker ও futures চাপ',bigger='আরো বড় ট্রেন্ড')
f=lambda v,d=2:bn(f'{v:.{d}f}'); row=lambda n,x,a='':f"| {n} | ×{f(x['times'])} | {f(x['develop']['opp'],1)} | {f(x['develop']['gone'],1)} | {a} |"; b=D['ninePlaces']['base']['develop']
def alone(k):
    x=T.get(k); return '' if not x else '×'+f(x['times'])+(f"† ({f(x['develop']['right'],0)}% ঠিক)" if x['develop']['right']<88.9 else '')
R=sorted(N,key=lambda k:-T['eight+'+k]['times']); allk=[x for x in D['ninePlaces']['trials'] if x['name'].startswith('rel+kalman')]
t=['| এখনকার সূত্রের সাথে যোগ করলে | আলো | উল্টো % | পথের কত % শেষ | একা |','| --- | --- | --- | --- | --- |',f"| **এখনকার সূত্র (PR 88)** | ×{bn('1.00')} | {f(b['opp'],1)} | {f(b['gone'],1)} | |"]+[row(N[k],T['eight+'+k],alone(k)) for k in R]+[row('একই আট মাপ, বড় টেবিল',T['eight']),row(f'আগের কাজের {bn(52)} মাপ',T['rel']),row(f'**সব একসাথে, {bn(246)} মাপ**',allk[0])]
if len(allk)>1: t.append(row(f'সব + taker ও futures, {bn(259)} মাপ',allk[1]))
m=D['secondJudge'][-1]; t.append(f"| দ্বিতীয় বিচারক (meta-labeling) | ×{f(m['times'])} | {f(m['opp'],1)} | {f(m['gone'],1)} | |")
u=['**একেবারে অন্য রকম সূত্র: কাঁচা ক্যান্ডেল পড়া মডেল**','','| পদ্ধতি | জায়গা | আলো | উল্টো % | পথের কত % শেষ |','| --- | --- | --- | --- | --- |']; B={x['name']:x for x in D['sixPlaces']['trials']}; r2=lambda n,p,x:f"| {n} | {p} | ×{f(x['times'])} | {f(x['develop']['opp'],1)} | {f(x['develop']['gone'],1)} |"; b6=D['sixPlaces']['base']['develop']
u.append(f"| **এখনকার সূত্র** | M5, M15 | ×{bn('1.00')} | {f(b6['opp'],1)} | {f(b6['gone'],1)} |")
for k,n in (('gru','GRU (স্মৃতিওয়ালা নেটওয়ার্ক)'),('tcn','TCN (convolution নেটওয়ার্ক)'),('gru + tcn, mean','দুই নেটওয়ার্কের গড়'),('everything + gru + tcn, mean','সব মাপ + দুই নেটওয়ার্ক')):
    if k in B: u.append(r2(n,'M5, M15',B[k]))
for k,n in (('minirocket','MiniRocket, একা'),('everything + minirocket, mean','সব মাপ + MiniRocket')):
    if k in T: u.append(r2(n,'নয়টি',T[k]))
s=open(here+'/README.md').read()
for k,v in (('TABLE',t),('NETS',u)): s=re.sub(rf'(<!-- {k} -->\n).*?(<!-- /{k} -->)',lambda m:m[1]+'\n'.join(v)+'\n'+m[2],s,flags=re.S)
open(here+'/README.md','w').write(s); print('\n'.join(t+u))
