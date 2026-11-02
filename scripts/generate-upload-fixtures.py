"""Only synthetic fixtures in this candidate, max 76 MiB of PDF data."""
from pathlib import Path
import zipfile, hashlib, json
root=Path(__file__).resolve().parents[1]/'qa/synthetic'
root.mkdir(exist_ok=True)
files=[]
for mib in (1,5,20,50):
    size=mib*1024*1024
    prefix=b'%PDF-1.4\n%NOOR SYNTHETIC ONLY\n'
    offsets=[0]
    for obj in [b'<< /Type /Catalog /Pages 2 0 R >>',b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>',b'<< /Length 0 >>\nstream\n\nendstream']:
        offsets.append(len(prefix));prefix+=str(len(offsets)-1).encode()+b' 0 obj\n'+obj+b'\nendobj\n'
    xref=b'xref\n0 5\n0000000000 65535 f \n'+b''.join(f'{n:010d} 00000 n \n'.encode() for n in offsets[1:])+b'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n'
    # Ten-digit startxref is permitted and fixes the tail length.
    tail_size=len(xref)+10+len(b'\n%%EOF\n');xref_at=size-tail_size
    p=root/f'NOOR-SYNTHETIC-{mib}MiB.pdf'
    with p.open('wb') as f:
        f.write(prefix);remain=xref_at-len(prefix)
        while remain:
            n=min(65536,remain);f.write(b'%'+b' '*(n-2)+b'\n' if n>=2 else b'\n');remain-=n
        f.write(xref+f'{xref_at:010d}'.encode()+b'\n%%EOF\n')
    h=hashlib.file_digest(p.open('rb'),'sha256').hexdigest();files.append({'name':p.name,'bytes':p.stat().st_size,'sha256':h})
for ext,part,ctype,body in [('docx','word/document.xml','application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>NOOR synthetic document</w:t></w:r></w:p></w:body></w:document>'),('pptx','ppt/presentation.xml','application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml','<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldIdLst/><p:sldSz cx="9144000" cy="6858000"/></p:presentation>')]:
    p=root/f'NOOR-SYNTHETIC.{ext}'
    with zipfile.ZipFile(p,'w',compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml',f'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/{part}" ContentType="{ctype}"/></Types>')
        z.writestr('_rels/.rels',f'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="{part}"/></Relationships>')
        z.writestr(part,body)
    files.append({'name':p.name,'bytes':p.stat().st_size,'sha256':hashlib.file_digest(p.open('rb'),'sha256').hexdigest()})
(root.parent/'synthetic-manifest.json').write_text(json.dumps(files,indent=2))
print(json.dumps({'files':len(files),'total_bytes':sum(f['bytes'] for f in files)}))
