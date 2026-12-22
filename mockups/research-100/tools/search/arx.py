import json,urllib.request,urllib.parse,time,xml.etree.ElementTree as E
Q=['all:"trend filtering" AND cat:q-fin*','abs:"trend following" AND cat:q-fin*','abs:"time series momentum"','abs:changepoint AND cat:q-fin*','abs:"change point" AND abs:trading','abs:Bitcoin AND abs:intraday','abs:cryptocurrency AND abs:"high-frequency"','abs:Bitcoin AND abs:predict AND cat:q-fin*','abs:"trend prediction" AND cat:q-fin*','abs:"regime" AND abs:"hidden Markov" AND cat:q-fin*','abs:"directional change" AND cat:q-fin*','abs:"order flow" AND abs:cryptocurrency','abs:"limit order book" AND abs:"deep learning"','abs:"meta-labeling" OR abs:"triple barrier"','abs:signature AND abs:"financial time series"','abs:Kalman AND abs:trend AND cat:q-fin*','abs:"technical indicators" AND abs:Bitcoin']
N='{http://www.w3.org/2005/Atom}'; out=[]
for q in Q:
    for k in range(3):
        try: r=urllib.request.urlopen('https://export.arxiv.org/api/query?'+urllib.parse.urlencode({'search_query':q,'max_results':40,'sortBy':'relevance'}),timeout=30).read(); break
        except Exception as e: r=None; time.sleep(4)
    n=0
    if r:
        for e in E.fromstring(r).iter(N+'entry'): n+=1; out.append(dict(q=q,title=' '.join(e.find(N+'title').text.split()),year=int(e.find(N+'published').text[:4]),type='preprint',cited=None,venue='arXiv',doi=e.find(N+'id').text,abstract=' '.join(e.find(N+'summary').text.split()),src='arxiv'))
    print(n,q,flush=True); time.sleep(3.1)
json.dump(out,open('arx.json','w')); print(len(out))
