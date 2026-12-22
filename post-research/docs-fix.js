// 0.3.0 (bổ sung) · "Xử lý Docs có sẵn": sao chép một Google Docs, xóa watermark shop + chèn chữ watermark cho từng ảnh,
// rồi thay ảnh trong BẢN SAO (tài liệu gốc giữ nguyên). Làm theo đợt, lưu tiến độ để mở lại vẫn chạy tiếp.
const DF_KEY='deskDocFix',DF_BATCH=20;
const dfId=u=>String(u||'').match(/\/document\/d\/([\w-]{20,})/)?.[1]||(/^[\w-]{20,}$/.test(String(u||'').trim())?String(u).trim():null);
// Mọi ảnh trong tài liệu theo đúng thứ tự (kể cả trong bảng và trong các thẻ).
function dfImages(data){
 const out=[],tabs=[];(function walk(xs){for(const x of xs||[]){tabs.push(x);walk(x.childTabs)}})(data.tabs);
 for(const tab of tabs){const dt=tab.documentTab,tabId=tab.tabProperties.tabId,objs=dt?.inlineObjects||{};
  (function walk(content){for(const el of content||[]){
   for(const e of el.paragraph?.elements||[]){const id=e.inlineObjectElement?.inlineObjectId;if(!id)continue;const emb=objs[id]?.inlineObjectProperties?.embeddedObject;
    if(emb?.imageProperties?.contentUri)out.push({id,tabId,uri:emb.imageProperties.contentUri});}
   for(const row of el.table?.tableRows||[])for(const cell of row.tableCells||[])walk(cell.content);
  }})(dt?.body?.content);}
 return out;
}
// Tài liệu Word nhỏ chỉ chứa các ảnh đã xử lý, để Google tự chuyển ảnh vào Drive và cho link dùng trong replaceImage.
function dfStageDocx(ims){
 const dec='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main',rs='http://schemas.openxmlformats.org/package/2006/relationships',o='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 let body='',rels='';const files=[];
 ims.forEach((im,i)=>{const n=i+1;files.push(['word/media/i'+n+'.jpg',im.data]);rels+='<Relationship Id="r'+n+'" Type="'+o+'/image" Target="media/i'+n+'.jpg"/>';
  const k=Math.min(1,590/im.w,760/im.h),x=Math.round(im.w*k*9525),y=Math.round(im.h*k*9525);
  body+='<w:p><w:r><w:drawing><wp:inline><wp:extent cx="'+x+'" cy="'+y+'"/><wp:docPr id="'+n+'" name="i'+n+'"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="i"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="r'+n+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+x+'" cy="'+y+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';});
 return zip([...files,
  ['[Content_Types].xml',dec+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
  ['_rels/.rels',dec+'<Relationships xmlns="'+rs+'"><Relationship Id="main" Type="'+o+'/officeDocument" Target="word/document.xml"/></Relationships>'],
  ['word/_rels/document.xml.rels',dec+'<Relationships xmlns="'+rs+'">'+rels+'</Relationships>'],
  ['word/document.xml',dec+'<w:document xmlns:w="'+ns+'" xmlns:r="'+o+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+body+'<w:sectPr/></w:body></w:document>']]);
}
let dfRunning=false;
// 3.8.9: chỗ ảnh Google Docs chưa tải được chỉ là ảnh 1x1 px. Trước đây vẫn xử lý tiếp và ra ô đen khi đăng.
async function dfBlank(blob){try{const b=await createImageBitmap(blob),x=b.width<10||b.height<10;b.close();return x;}catch{return false;}}
const DF_BLANK_HELP='Mở Docs xem ảnh ở các bài này: nếu đang hiện dần thì chờ hiện đủ rồi chạy lại; nếu trống hẳn thì dùng Post Research lấy lại bài và bấm đưa sang FB Desk (không qua Docs), hoặc xóa ô ảnh trống đó.';
function dfBlankPosts(files,bad){
 const dec=new TextDecoder(),parse=n=>new DOMParser().parseFromString(dec.decode(files.get(n)),'application/xml'),R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const ids=new Set([...parse('word/_rels/document.xml.rels').getElementsByTagName('Relationship')].filter(r=>bad.has('word/'+r.getAttribute('Target').replace(/^\/?word\//,''))).map(r=>r.getAttribute('Id')));
 let cur='Đầu tài liệu',count=0,total=0;const by=new Map();
 for(const e of parse('word/document.xml').getElementsByTagName('*')){
  if(e.localName==='p'){const t=[...e.getElementsByTagName('*')].filter(x=>x.localName==='t').map(x=>x.textContent).join('').trim(),m=t.match(/^Bài \d+/);if(m)cur=m[0];}
  else if(e.localName==='blip'){total++;if(ids.has(e.getAttributeNS(R,'embed'))){count++;by.set(cur,(by.get(cur)||0)+1);}}}
 return {count,total,by};
}
async function dfRun(link,status){
 if(dfRunning)return;dfRunning=true;const say=t=>status(t);
 try{
  const src=dfId(link);if(!src)throw Error('Link Google Docs không hợp lệ.');
  const s=await wmSettings();if(!wmAutoOn(s))throw Error('Hãy nhập "Tên shop của tôi" hoặc chữ watermark, và tích "Tự tìm và xóa…" ở trên trước.');
  const t=await token();let st=(await chrome.storage.local.get(DF_KEY))[DF_KEY];
  if(!st||st.src!==src){// Bản sao mới; tài liệu gốc không bị sửa.
   const meta=await api('drive/v3/files/'+src+'?supportsAllDrives=true&fields=name',t);
   const copy=await api('drive/v3/files/'+src+'/copy?supportsAllDrives=true&fields=id,name,webViewLink',t,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:meta.name+' – đã xử lý watermark'})});
   st={src,copy:copy.id,link:copy.webViewLink,done:0,cleaned:0,leftover:0};await chrome.storage.local.set({[DF_KEY]:st});}
  say('Bản sao: '+st.link);
  for(;;){
   const data=await docsCall(st.copy,t,'?includeTabsContent=true'),all=dfImages(data);// đọc lại mỗi đợt vì link ảnh của Google chỉ sống 30 phút
   if(st.done>=all.length)break;
   const batch=all.slice(st.done,st.done+DF_BATCH),outs=[];
   for(const [i,im] of batch.entries()){
    say(`Ảnh ${st.done+i+1}/${all.length}: đang xử lý…`);
    const blob=await (await fetch(im.uri)).blob();if(await dfBlank(blob))throw Error(`Ảnh ${st.done+i+1} trong Docs chưa tải được (chỉ là ô trống 1x1 px). `+DF_BLANK_HELP);const r=await bwRunWorker(blob,s);outs.push(r);}
   say(`Đang thay ${batch.length} ảnh vào bản sao (ảnh ${st.done+1}–${st.done+batch.length}/${all.length})…`);
   let temp;try{
    temp=(await upload(t,{name:'Ảnh tạm – xử lý watermark',mimeType:dm},dfStageDocx(outs))).id;
    const staged=dfImages(await docsCall(temp,t,'?includeTabsContent=true'));
    if(staged.length!==batch.length)throw Error('Google Docs chưa chuyển đủ ảnh tạm. Bấm lại để chạy tiếp.');
    await docsCall(st.copy,t,':batchUpdate',{method:'POST',body:JSON.stringify({requests:batch.map((im,i)=>({replaceImage:{imageObjectId:im.id,tabId:im.tabId,uri:staged[i].uri,imageReplaceMethod:'CENTER_CROP'}}))})});
   }finally{if(temp)try{await api('drive/v3/files/'+temp+'?supportsAllDrives=true',t,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({trashed:true})})}catch{}}
   st.done+=batch.length;await chrome.storage.local.set({[DF_KEY]:st});
  }
  say(`Xong: ${st.done} ảnh đã xử lý. Mở bản sao: ${st.link}`);
  await chrome.storage.local.remove(DF_KEY);return st;
 }catch(e){say('Dừng: '+e.message+' (bấm lại để chạy tiếp từ chỗ dừng)');throw e;}
 finally{dfRunning=false;}
}
async function initDocsFixUI(){
 const $d=id=>document.getElementById(id);if(!$d('df'))return;
 const st=(await chrome.storage.local.get(DF_KEY))[DF_KEY],status=t=>{const el=$d('df-status');el.textContent='';
  const m=String(t).match(/https:\/\/\S+/);if(m){const [a,b]=String(t).split(m[0]);const l=document.createElement('a');l.href=m[0];l.target='_blank';l.rel='noopener';l.textContent=m[0];el.append(a,l,b||'');}else el.textContent=t;};
 if(st){$d('df-link').value='https://docs.google.com/document/d/'+st.src+'/edit';status(`Đang dở: ${st.done} ảnh đã xử lý. Bấm "Bắt đầu" để chạy tiếp. Bản sao: ${st.link}`);}
 $d('df-go').onclick=async()=>{$d('df-go').disabled=true;try{await (configured()?dfRun:dfRunWord)($d('df-link').value,status);}catch{}finally{$d('df-go').disabled=false;}};
 $d('df-reset').onclick=async()=>{await chrome.storage.local.remove(DF_KEY);status('Đã bỏ tiến độ cũ. Lần chạy sau sẽ tạo bản sao mới.');};
}
document.addEventListener('DOMContentLoaded',()=>initDocsFixUI().catch(e=>console.error(e)));

// ---------- Cách không cần kết nối Google Drive: tải Docs dạng Word bằng phiên Google đang đăng nhập, xử lý ảnh, trả file Word ----------
// Đọc file zip (docx). Trả Map tên → Uint8Array.
async function dfUnzip(buf){
 const u=new Uint8Array(buf),dv=new DataView(buf),out=new Map();let e=u.length-22;while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw Error('File Word tải về bị hỏng.');
 let p=dv.getUint32(e+16,true);const n=dv.getUint16(e+10,true),dec=new TextDecoder();
 for(let i=0;i<n;i++){const method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true),name=dec.decode(u.subarray(p+46,p+46+nl));
  const start=lo+30+dv.getUint16(lo+26,true)+dv.getUint16(lo+28,true),raw=u.subarray(start,start+csize);
  out.set(name,method===0?raw.slice():new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()));
  p+=46+nl+xl+cl;}
 return out;
}
async function dfRunWord(link,status){
 if(dfRunning)return;dfRunning=true;const say=t=>status(t);
 try{
  const src=dfId(link);if(!src)throw Error('Link Google Docs không hợp lệ.');
  const s=await wmSettings();if(!wmAutoOn(s))throw Error('Hãy nhập "Tên shop của tôi" hoặc chữ watermark, và tích "Tự tìm và xóa…" ở trên trước.');
  say('Đang tải tài liệu về dạng Word…');
  const r=await fetch('https://docs.google.com/document/d/'+src+'/export?format=docx',{credentials:'include'});
  const ct=r.headers.get('content-type')||'';if(!r.ok||ct.includes('text/html'))throw Error('Không tải được tài liệu. Hãy đăng nhập Google trong profile này bằng tài khoản xem được tài liệu.');
  const files=await dfUnzip(await r.arrayBuffer()),media=[...files.keys()].filter(k=>/^word\/media\/.+\.(jpe?g|png|webp|gif|bmp)$/i.test(k));
  const bad=new Set();for(const k of media)if(files.get(k).length<=4096&&await dfBlank(new Blob([files.get(k)])))bad.add(k);
  if(bad.size){const {count,total,by}=dfBlankPosts(files,bad);if(count)throw Error(`${count}/${total} chỗ ảnh trong Docs bị trống, đăng lên sẽ thành ô đen: ${[...by].map(([b,n])=>b+' ('+n+')').join(', ')}. `+DF_BLANK_HELP);for(const k of bad)media.splice(media.indexOf(k),1);}
  // Ảnh đã xử lý được giữ trong bộ nhớ đệm theo tài liệu + tên ảnh: chạy lại thì bỏ qua ảnh đã xong.
  const cache=await caches.open('desk-docfix-v1'),key=k=>'https://desk.local/docfix/'+src+'/'+encodeURIComponent(k);let done=0;
  for(const [i,k] of media.entries()){
   const hit=await cache.match(key(k));
   if(hit){files.set(k,new Uint8Array(await hit.arrayBuffer()));done++;continue;}
   say(`Ảnh ${i+1}/${media.length}: đang xử lý…`);
   const type=/png$/i.test(k)?'image/png':'image/jpeg',out=await bwRunWorker(new Blob([files.get(k)],{type}),s);
   const name=k.replace(/\.[^.]+$/,'.jpg');files.delete(k);files.set(name,out.data);
   if(name!==k)for(const f of [...files.keys()].filter(f=>f.endsWith('.rels')))files.set(f,new TextEncoder().encode(new TextDecoder().decode(files.get(f)).replaceAll(k.replace('word/',''),name.replace('word/',''))));
   await cache.put(key(k),new Response(out.data));done++;}
  // Bảo đảm kiểu .jpg có trong [Content_Types].xml.
  const ctx=new TextDecoder().decode(files.get('[Content_Types].xml'));if(!/Extension="jpg"/i.test(ctx))files.set('[Content_Types].xml',new TextEncoder().encode(ctx.replace('<Types ','<Types ').replace(/(<Types[^>]*>)/,'$1<Default Extension="jpg" ContentType="image/jpeg"/>')));
  const blob=zip([...files.entries()]),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Docs đã xử lý watermark.docx';a.click();
  say(`Xong: ${media.length} ảnh. Đã tải file "Docs đã xử lý watermark.docx". Đưa vào Docs: Drive → kéo file vào → chuột phải → Mở bằng Google Tài liệu.`);
  for(const k of media)await cache.delete(key(k));
 }catch(e){say('Dừng: '+e.message+' (bấm lại để chạy tiếp, ảnh đã xử lý được giữ lại)');throw e;}
 finally{dfRunning=false;}
}
