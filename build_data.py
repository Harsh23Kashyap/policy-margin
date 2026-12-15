"""Project the sealed authored study into lazy-loaded application cases."""
from pathlib import Path
from statistics import NormalDist
import hashlib,json
R=Path(__file__).resolve().parent

def digest(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def write(path,value):path.write_text(json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False)+'\n')
for name,expected in json.loads((R/'SCIENTIFIC_SEAL.json').read_text()).items():assert digest(R/name)==expected
out=R/'site/data';(out/'cases').mkdir(parents=True,exist_ok=True)
protocol_hash=digest(R/'PROTOCOL.json');source_hash=digest(R/'first-run/cases.json')
protocol=json.loads((R/'PROTOCOL.json').read_text());cases=json.loads((R/'first-run/cases.json').read_text());training=json.loads((R/'first-run/training.json').read_text());rows=[]
for case in cases:
 path=out/'cases'/(case['id']+'.json');write(path,{'case':case,'training':training[case['scenario_index']*100+case['replicate']],'protocol_sha256':protocol_hash,'source_cases_sha256':source_hash})
 rows.append({'id':case['id'],'scenario':case['scenario'],'replicate':case['replicate'],'n':case['evaluation_n'],'sha256':digest(path),'selected':{'simultaneous_hoeffding':case['selected']['simultaneous_hoeffding']},'summary':{'pointwise_normal':{'selected_violation':case['summary']['pointwise_normal']['selected_violation']},'simultaneous_hoeffding':{'baseline_selected':case['summary']['simultaneous_hoeffding']['baseline_selected']}}})
max_m=max(c['nonzero_family_size'] for c in cases);z={str(m):{'pointwise_normal':NormalDist().inv_cdf(.95),'bonferroni_normal':NormalDist().inv_cdf(1-.05/m)} for m in range(1,max_m+1)}
write(out/'index.json',{'label':'Authored repeated-randomization simulation, not original advertising records','cases':rows,'summary':json.loads((R/'first-run/summary.json').read_text()),'scenarios':protocol['scenarios'],'critical_values':z,'protocol_sha256':protocol_hash,'source_cases_sha256':source_hash,'primary_n':4096,'floor':-.05,'alpha':.05})
write(R/'DATA_PROJECTION_SEAL.json',{str(p.relative_to(out)):digest(p) for p in sorted(out.rglob('*')) if p.is_file()})
print('Projected',len(rows),'cases; original science seals unchanged')
