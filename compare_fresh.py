from pathlib import Path
import hashlib,json,sys
R=Path(__file__).resolve().parent
fresh=R/sys.argv[1]
rows=[]
for name in ['training.json','cases.json','summary.json','terminal.json','independent-validation.json']:
 a=R/'first-run'/name;b=fresh/name
 assert a.read_bytes()==b.read_bytes(),f'Fresh bytes differ: {name}; preserve this failure and inspect it'
 rows.append({'file':name,'byte_equal':True,'sha256':hashlib.sha256(b.read_bytes()).hexdigest()})
(fresh/'comparison.json').write_text(json.dumps({'passed':True,'files':rows},indent=2)+'\n')
print('Five fresh scientific/proof files byte-identical')
