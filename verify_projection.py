"""Check every application projection against original scientific evidence."""
from pathlib import Path
from statistics import NormalDist
import hashlib,json,math
R=Path(__file__).resolve().parent
D=R/'site/data'
assert (R/'site/math.mjs').read_bytes()==(R/'site_math.mjs').read_bytes()
read=lambda p:json.loads(p.read_text())
hash_file=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
index=read(D/'index.json');source=read(R/'first-run/cases.json');training=read(R/'first-run/training.json')
source_hash=hash_file(R/'first-run/cases.json');protocol_hash=hash_file(R/'PROTOCOL.json')
assert len(index['cases'])==len(source)==1200
for entry,original in zip(index['cases'],source):
 path=D/'cases'/(entry['id']+'.json');actual=read(path)
 assert entry['id']==original['id'] and actual['case']==original
 assert entry['sha256']==hash_file(path)
 assert actual['training']==training[original['scenario_index']*100+original['replicate']]
 assert actual['source_cases_sha256']==index['source_cases_sha256']==source_hash
 assert actual['protocol_sha256']==index['protocol_sha256']==protocol_hash
 assert entry['selected']=={'simultaneous_hoeffding':original['selected']['simultaneous_hoeffding']}
 assert entry['summary']=={'pointwise_normal':{'selected_violation':original['summary']['pointwise_normal']['selected_violation']},'simultaneous_hoeffding':{'baseline_selected':original['summary']['simultaneous_hoeffding']['baseline_selected']}}
assert index['summary']==read(R/'first-run/summary.json')
assert index['scenarios']==read(R/'PROTOCOL.json')['scenarios']
for key,value in index['critical_values'].items():
 assert abs(value['pointwise_normal']-NormalDist().inv_cdf(.95)) <= 4*math.ulp(NormalDist().inv_cdf(.95))
 actual=NormalDist().inv_cdf(1-.05/int(key))
 if value['bonferroni_normal']!=actual:print(json.dumps({'critical_value_mismatch':key,'saved':value['bonferroni_normal'],'recomputed':actual,'difference':actual-value['bonferroni_normal']}),flush=True)
 assert abs(value['bonferroni_normal']-actual) <= 4*math.ulp(actual)
for seal,base in [('SCIENTIFIC_SEAL.json',R),('DATA_PROJECTION_SEAL.json',D)]:
 for name,digest in read(R/seal).items():assert hash_file(base/name)==digest,name
report={'passed':True,'all_cases':1200,'all_training_projections':1200,'original_scientific_seal_unchanged':True,'scope':'Data/provenance projection only; no rendered or hosted UI.'}
(R/'PROJECTION_CHECK.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))
