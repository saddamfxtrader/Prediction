import json,re
R=json.load(open('oa.json'))+json.load(open('arx.json')); U={}
for w in R:
    k=re.sub(r'\W+','',w['title'].lower())[:80]
    if not k or w.get('retracted'): continue
    if k in U:
        u=U[k]; u['hits']+=1
        if len(w['abstract'])>len(u['abstract']): u['abstract']=w['abstract']
        if u['cited'] is None: u['cited']=w['cited']
        if u['venue'] in('','arXiv') and w['venue']: u['venue']=w['venue']
    else: U[k]=dict(w,hits=1)
A={'bitcoin':3,'cryptocurrenc':3,'crypto':1,'intraday':3,'high-frequency':2,'high frequency':2,'minute':2,'trend':3,'momentum':2.5,'reversal':1.5,'change point':3,'changepoint':3,'change-point':3,'drift':1.5,'regime':2.5,'markov':1.5,'kalman':2.5,'filter':1,'moving average':2.5,'technical':1.5,'direction':1.5,'out-of-sample':2,'predictab':2,'lag':1,'real-time':1.5,'real time':1.5,'online':1,'trading':1.5,'boosting':1.5,'calibrat':1.5,'label':1.5,'order flow':2,'bull':1.5,'bear':1,'sideways':3,'turning point':2.5,'detection':1,'false alarm':2,'delay':1.5,'wavelet':1.5,'hurst':1.5,'deep learning':1,'overfitting':1.5,'efficien':1}
B=['patient','clinical','climate','rainfall','temperature','hydrolog','protein','cancer','covid','wind power','fault','sensor','speech','satellite','streamflow','ecg','eeg','traffic','tourism','electric','student','soil','groundwater','seismic','genom','vaccine','vegetation','drought','tweets about','robot','aircraft','disease','crop','machinery','power grid']
F=['financ','stock','price','market','trading','asset','return','exchange','portfolio','bitcoin','crypto']
def sc(w):
    t,a=w['title'].lower(),w['abstract'].lower(); s=sum(v*(2*(k in t)+(k in a)) for k,v in A.items()); s-=6*sum(b in t or b in a[:600] for b in B); s+=min(4,1.5*(w['hits']-1)); c=w['cited'] or 0; s+=min(6,2*len(str(c))-2)
    if not any(f in t or f in a for f in F): s-=8
    return s
L=sorted((w for w in U.values() if len(w['abstract'])>200 and (w['type'] or '')not in('dataset','paratext')),key=sc,reverse=True)
json.dump(L,open('ranked.json','w')); print('distinct',len(U),'usable',len(L))
for i,w in enumerate(L[:330]): print(i,w['year'],w['cited'] if w['cited'] is not None else '-',w['title'][:95],'|',w['venue'][:22])
