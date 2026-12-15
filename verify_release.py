"""Check exact release inventory and preserved scientific bytes."""
from pathlib import Path
import hashlib,json
R=Path(__file__).resolve().parent
manifest=json.loads((R/'WEBSITE_RELEASE.json').read_text())
assert set(manifest)=={str(p.relative_to(R)) for p in (R/'site').rglob('*') if p.is_file()}
for name,digest in manifest.items():assert hashlib.sha256((R/name).read_bytes()).hexdigest()==digest,name
seal=json.loads((R/'SCIENTIFIC_SEAL.json').read_text())
for name,digest in seal.items():assert hashlib.sha256((R/name).read_bytes()).hexdigest()==digest,name
print(json.dumps({'passed':True,'runtime_files':len(manifest),'preserved_scientific_files':len(seal)}))
