// 3.8.9-docx: đọc nguồn bài từ file Word (.docx) — file chọn trên máy hoặc file .docx trên Drive mở bằng Google Docs.
// Bản xuất HTML của Docs nhúng ảnh dạng data: và vượt giới hạn 10 MB khi ảnh để cỡ gốc; đọc thẳng .docx thì giữ ảnh gốc.
// Ảnh được cất vào IndexedDB riêng (desk-docx-media), bài chỉ giữ mã ảnh; background lấy ra khi tới lượt đăng.
const DB='desk-docx-media';
const open=()=>new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
async function tx(mode,fn){const db=await open();try{return await new Promise((resolve,reject)=>{const t=db.transaction('files',mode),store=t.objectStore('files');let value;t.oncomplete=()=>resolve(value);t.onerror=t.onabort=()=>reject(t.error||Error('Không lưu được ảnh của file Word.'));fn(store,v=>value=v);});}finally{db.close();}}
export async function getDocxImage(id){return tx('readonly',(store,set)=>{const r=store.get(String(id||''));r.onsuccess=()=>set(r.result||null);});}
// 3.8.9: ảnh nhúng từ Docs cũng cất vào đây (embedded-images.js).
export async function putDocxImages(list){return tx('readwrite',store=>{for(const it of list)store.put(it);});}
// Ảnh trong bài mang link giả https://desk-docx.invalid/<mã> (qua được kiểm tra HTTPS của bài), background đổi sang ảnh trong IndexedDB.
export const DOCX_PREFIX='https://desk-docx.invalid/';
export const docxImageId=url=>{try{const u=new URL(url);return u.hostname==='desk-docx.invalid'?decodeURIComponent(u.pathname.slice(1)):'';}catch{return '';}};

export async function unzip(buf){
 const u=new Uint8Array(buf),dv=new DataView(buf),out=new Map();let e=u.length-22;while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw Error('File Word bị hỏng (không phải .docx).');
 let p=dv.getUint32(e+16,true);const n=dv.getUint16(e+10,true),dec=new TextDecoder();
 for(let i=0;i<n;i++){const method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true),name=dec.decode(u.subarray(p+46,p+46+nl));
  const start=lo+30+dv.getUint16(lo+26,true)+dv.getUint16(lo+28,true),raw=u.subarray(start,start+csize);
  out.set(name,method===0?raw.slice():new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()));
  p+=46+nl+xl+cl;}
 return out;
}
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const TYPES={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp'};

// Trả HTML theo đúng dạng htmlBlocks() đọc: <p style="margin-left:Npt">, <b>/<i>/<u>, <a href>, <img src="desk-docx:…">.
export async function docxToHtml(buf,key,progress=()=>{}){
 const files=await unzip(buf),dec=new TextDecoder(),xml=files.get('word/document.xml');if(!xml)throw Error('File Word không có nội dung (word/document.xml).');
 const parse=s=>new DOMParser().parseFromString(s,'application/xml');
 const rels=new Map();const relXml=files.get('word/_rels/document.xml.rels');
 if(relXml)for(const r of parse(dec.decode(relXml)).getElementsByTagName('Relationship'))rels.set(r.getAttribute('Id'),{target:r.getAttribute('Target'),external:r.getAttribute('TargetMode')==='External'});
 const doc=parse(dec.decode(xml)),W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const kids=(el,name)=>[...el.children].filter(c=>c.localName===name);
 const on=(rPr,name)=>{const e=rPr&&kids(rPr,name)[0];if(!e)return false;const v=e.getAttributeNS(W,'val');return v!=='0'&&v!=='false'&&v!=='none';};
 const stored=new Map(),pending=[];let total=0;
 const image=rid=>{const rel=rels.get(rid);if(!rel||rel.external)return '';const path='word/'+rel.target.replace(/^\/?word\//,'').replace(/^\.\//,'');const bytes=files.get(path);const ext=path.split('.').pop().toLowerCase();if(!bytes||!TYPES[ext])return '';
  if(!stored.has(path)){const id=key+'/'+path;stored.set(path,id);pending.push({id,blob:new Blob([bytes],{type:TYPES[ext]}),type:TYPES[ext],size:bytes.length,at:Date.now()});}total++;return DOCX_PREFIX+encodeURIComponent(stored.get(path));};
 const run=r=>{const rPr=kids(r,'rPr')[0];let out='';
  for(const c of r.children){if(c.localName==='t')out+=esc(c.textContent);else if(c.localName==='tab')out+='\t';else if(c.localName==='br'||c.localName==='cr')out+='<br>';
   else if(c.localName==='drawing'||c.localName==='pict')for(const b of [...c.getElementsByTagName('*')].filter(x=>x.localName==='blip'||x.localName==='imagedata')){const src=image(b.getAttributeNS(R,'embed')||b.getAttributeNS(R,'id'));if(src)out+=`<img src="${src}" width="600">`;}}
  if(!out)return '';if(on(rPr,'b'))out='<b>'+out+'</b>';if(on(rPr,'i'))out='<i>'+out+'</i>';if(on(rPr,'u'))out='<u>'+out+'</u>';return out;};
 const inline=el=>[...el.children].map(c=>c.localName==='r'?run(c):c.localName==='hyperlink'?(()=>{const rel=rels.get(c.getAttributeNS(R,'id'));const body=inline(c);return rel?.external?`<a href="${esc(rel.target)}">${body}</a>`:body;})():['ins','smartTag','fldSimple','sdt','sdtContent'].includes(c.localName)?inline(c):'').join('');
 const paras=[...doc.getElementsByTagNameNS(W,'p')];let html='<html><body>';
 for(const [i,p] of paras.entries()){
  const ind=kids(kids(p,'pPr')[0]||p,'ind')[0];const twips=Number(ind?.getAttributeNS(W,'left')||ind?.getAttributeNS(W,'start')||0);
  html+=`<p style="margin-left:${Math.max(0,twips/20)}pt">${inline(p)}</p>`;if(i%500===0)progress(`Đang đọc đoạn ${i+1}/${paras.length}…`);
 }
 html+='</body></html>';
 // 3.8.9: đếm chỗ ảnh hỏng (ảnh 1x1 px Google Docs để thay ảnh chưa tải được) để báo ngay khi đọc nguồn.
 let blank=0;for(const it of pending){if(it.size>4096)continue;try{const b=await createImageBitmap(it.blob);if(b.width<10||b.height<10)blank+=html.split(DOCX_PREFIX+encodeURIComponent(it.id)+'"').length-1;b.close();}catch{}}
 for(let i=0;i<pending.length;i+=20){progress(`Đang lưu ảnh gốc ${Math.min(i+20,pending.length)}/${pending.length}…`);const batch=pending.slice(i,i+20);await tx('readwrite',store=>{for(const it of batch)store.put(it);});}
 return {html,images:total,blank};
}
export function docsId(url){try{return new URL(url).pathname.match(/\/document\/d\/([\w-]{20,})/)?.[1]||'';}catch{return '';}}
// File .docx trên Drive mở bằng Docs, hoặc Docs thường: Google đều xuất được bản .docx với ảnh gốc.
export async function fetchDocx(url){
 const id=docsId(url);if(!id)throw Error('Link Google Docs không hợp lệ.');
 const r=await fetch(`https://docs.google.com/document/d/${id}/export?format=docx`,{credentials:'include'});
 if(!r.ok)throw Error('Không tải được bản Word của Docs (HTTP '+r.status+'). Mở tài liệu trong Profile này và kiểm tra quyền xem.');
 const buf=await r.arrayBuffer();if(new Uint8Array(buf,0,2).join()!=='80,75')throw Error('Google yêu cầu đăng nhập hoặc quyền xem.');return {buf,id};
}
