export function attachmentKind(file){
 if(/\.(docx|pptx|xlsx)$/i.test(file.name))return 'office';
 if(/\.pdf$/i.test(file.name)||file.mime==='application/pdf')return 'pdf';
 if(/\.md$/i.test(file.name))return 'markdown';
 if(/\.txt$/i.test(file.name))return 'text';
 if(['image/jpeg','image/webp','image/png'].includes(file.mime))return 'image';
 if(file.mime==='video/mp4')return 'video';
 if(file.mime==='text/plain')return 'text';
 return 'other';
}

export const attachmentUrl=file=>file?.fileId?'/api/noor/files/'+encodeURIComponent(file.fileId):'';
export const officePreviewOrigin=origin=>origin==='https://business.ethansilas.com'||origin==='https://ethansilas.com';

export async function signedAttachmentUrl(doc,file,request){
 const cloud=attachmentUrl(file);
 if(!cloud||!officePreviewOrigin(doc.location.origin))throw Error('preview unavailable');
 const grant=await request(cloud+'/office-preview',{method:'POST',body:'{}'});
 const source=new URL(grant.url);
 if(source.origin!==doc.location.origin||!source.pathname.startsWith('/api/noor/letter-preview/office/'))throw Error('invalid link');
 return source.href;
}

export async function officeAttachmentFrame(doc,file,request){
 const source=await signedAttachmentUrl(doc,file,request);
 const viewer=new URL('https://view.officeapps.live.com/op/embed.aspx');viewer.searchParams.set('src',source);
 const frame=doc.createElement('iframe');frame.title=file.name;frame.referrerPolicy='no-referrer';
 frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-presentation');
 frame.src=viewer.href;
 return frame;
}
