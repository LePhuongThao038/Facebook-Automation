// 3.8.9-sheet: xuất bài đã lấy thành bảng content theo mẫu "FORM MỚI CONTENT" (tab LILY):
// STT | Content | Ảnh/Video (tên, có link) | Ảnh/Video (số lượng) | Phân loại | Comment seeding | Chia post | Tick,
// thêm cột Ngày đăng gốc. Mỗi lần lấy bài là một đợt, dòng đợt ghi thời gian và tổng số (không chia tuần/ngày). Ảnh nằm trong thư mục anh/bai-NN đi kèm file .zip.
const SX_MAX=32000;// giới hạn một ô Excel là 32.767 ký tự
const sxPad=n=>String(n).padStart(2,'0');
// "17/12/2026 23:49" theo giờ Việt Nam, rỗng khi không rõ thời gian.
const sxTime=v=>{const t=v?new Date(v).getTime():NaN;if(!Number.isFinite(t))return '';const d=new Date(t+7*3600000).toISOString();return d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4)+' '+d.slice(11,16);};
// Link riêng của từng video (cùng điều kiện với Media JSON trong researchLines).
function sxVideos(post){
 if(!post.video)return [];
 const own=(post.videoLinks||[]).filter(link=>{try{const u=new URL(link);return /\/(?:reels?|videos)\//.test(u.pathname)||(/^\/watch\/?$/.test(u.pathname)&&u.searchParams.has('v'));}catch{return false;}});
 return own.length?own:(post.pics||[]).length?[]:[post.url];
}
const sxCount=(photos,videos)=>[photos&&photos+' ảnh',videos&&videos+' reel'].filter(Boolean).join(', ');
const sxTotal=list=>[list.length+' cap',sxCount(list.reduce((n,x)=>n+x.photos,0),list.reduce((n,x)=>n+x.videos.length,0))].filter(Boolean).join(', ');
const sxCut=(s,what,warn)=>{s=String(s||'').trim();if(s.length<=SX_MAX)return s;warn(what+' quá dài cho một ô bảng tính, đã cắt bớt.');return s.slice(0,SX_MAX)+'…';};
// Bình luận của khách làm seeding: mỗi dòng một bình luận, phản hồi có dấu ↳; bỏ lời của chính tác giả.
const sxSeeding=post=>(post.comments||[]).filter(c=>!(c.isAuthor||c.name==='Tác giả')&&String(c.text||'').trim()).map(c=>(c.depth?'↳ ':'')+String(c.text).trim().replace(/\s*\n\s*/g,' ')).join('\n');

// Trả danh sách dòng của bảng cho một đợt {no,at}. Bài xếp từ cũ đến mới, bài không rõ ngày đăng nằm cuối.
function sheetRows(posts,batch,warn=()=>{}){
 const items=posts.map((post,i)=>({post,i,time:sxTime(post.postedAt),photos:(post.pics||[]).length,videos:sxVideos(post)}))
  .sort((a,b)=>!a.time-!b.time||(a.time?new Date(a.post.postedAt)-new Date(b.post.postedAt):0)||a.i-b.i);
 const author=posts.find(p=>p.author)?.author||'';
 const rows=[{kind:'title',text:('CONTENT '+author.toUpperCase()).trim()},{kind:'head'},{kind:'batch',text:`ĐỢT ${batch.no} (${sxTime(batch.at)}): `+sxTotal(items)}];
 for(const [n,x] of items.entries()){
  const label='Bài '+(n+1);x.folder='bai-'+sxPad(n+1);
  rows.push({kind:'post',n:n+1,content:sxCut(x.post.body,label+': caption',warn),media:x.photos?x.folder:x.videos.length?(/\/reels?\//.test(x.videos[0])?'reel':'video')+'-'+sxPad(n+1):'',
   link:x.photos?x.post.url:x.videos[0]||x.post.url,count:sxCount(x.photos,x.videos.length),seeding:sxCut(sxSeeding(x.post),label+': bình luận',warn),time:x.time});
 }
 return {rows,items};
}
// Số đợt đếm riêng theo từng trang cá nhân. Tải lại đúng các bài vừa lấy thì giữ nguyên số đợt và thời gian.
const SX_KEY='sheetBatches';
async function sxBatch(profile,posts){
 const all=(await chrome.storage.local.get(SX_KEY))[SX_KEY]||{},old=all[profile],sig=posts.map(p=>p.url).sort().join('\n');
 if(old?.sig===sig)return old;
 const next={no:(old?.no||0)+1,at:Date.now(),sig};all[profile]=next;await chrome.storage.local.set({[SX_KEY]:all});return next;
}

// Kiểu ô: 0 mặc định, 1 thanh xanh đậm giữa, 2 xanh đậm trái (đợt), 3 xanh nhạt (chưa dùng), 4 ô giữa, 5 ô chữ, 6 ô link, 7 ô Chia post/Tick/Ngày đăng gốc.
const SX_STYLES='<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="4"><font><sz val="10"/><color rgb="FF000000"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FF000000"/><name val="Arial"/></font><font><sz val="11"/><color rgb="FF000000"/><name val="Arial"/></font></fonts>'
 +'<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F4E78"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9E1F2"/></patternFill></fill></fills>'
 +'<borders count="3"><border/>'+['FF999999','FF000000'].map(c=>'<border>'+['left','right','top','bottom'].map(s=>`<${s} style="thin"><color rgb="${c}"/></${s}>`).join('')+'</border>').join('')+'</borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="8"><xf/>'
 +[[1,2,1,'center','center'],[1,2,1,'left','center'],[2,3,1,'left','center'],[3,0,1,'center','center'],[3,0,1,'left','top'],[3,0,1,'center','center'],[0,0,2,'center','center']].map(([f,l,b,h,v],i)=>`<xf fontId="${f}" fillId="${l}" borderId="${b}" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${h}" vertical="${v}"${i===4?' wrapText="1"':''}/></xf>`).join('')+'</cellXfs></styleSheet>';
function buildSheet(rows){
 const dec='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',o='http://schemas.openxmlformats.org/officeDocument/2006/relationships',rs='http://schemas.openxmlformats.org/package/2006/relationships';
 const cell=(ref,s,v)=>v===undefined||v===''?`<c r="${ref}" s="${s}"/>`:typeof v==='number'?`<c r="${ref}" s="${s}"><v>${v}</v></c>`:`<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${escapeXML(v)}</t></is></c>`;
 const merges=['G1:G3','H1:H3','I1:I3'],links=[],rels=[];let data='';
 rows.forEach((r,i)=>{
  const n=i+1,all='ABCDEFGHI'.split('');let c,h=19.5;
  if(r.kind==='post'){h=35.25;
   c=[[4,r.n],[5,r.content],[6,r.media],[4,r.count],[4,''],[5,r.seeding],[7,''],[7,''],[7,r.time]].map(([s,v],k)=>cell(all[k]+n,s,v));
   if(r.media&&/^https:\/\//.test(r.link)){const id='r'+(rels.length+1);rels.push(`<Relationship Id="${id}" Type="${o}/hyperlink" Target="${escapeXML(r.link)}" TargetMode="External"/>`);links.push(`<hyperlink ref="C${n}" r:id="${id}"/>`);}}
  else if(r.kind==='head')c=['STT','Content','Ảnh/Video','Ảnh/Video','Phân loại','Comment seeding cho bài'].map((v,k)=>cell(all[k]+n,1,v));
  else{const s=r.kind==='title'?1:2;merges.push('A'+n+':F'+n);c=all.slice(0,6).map((k,j)=>cell(k+n,s,j?'':r.text));}
  if(n<=3)['Chia post','Tick','Ngày đăng gốc'].forEach((v,k)=>c.push(cell(all[6+k]+n,7,n===1?v:'')));
  data+=`<row r="${n}" ht="${h}" customHeight="1">${c.join('')}</row>`;
 });
 const widths=[[1,1,9],[2,2,24.88],[3,4,26.38],[5,5,33.75],[6,6,46.88],[7,8,12.63],[9,9,17]];
 const sheet=dec+`<worksheet xmlns="${ns}" xmlns:r="${o}"><sheetViews><sheetView workbookViewId="0"/></sheetViews><cols>${widths.map(([a,b,w])=>`<col min="${a}" max="${b}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${data}</sheetData><mergeCells count="${merges.length}">${merges.map(m=>`<mergeCell ref="${m}"/>`).join('')}</mergeCells>${links.length?'<hyperlinks>'+links.join('')+'</hyperlinks>':''}</worksheet>`;
 return zip([
  ['[Content_Types].xml',dec+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
  ['_rels/.rels',dec+`<Relationships xmlns="${rs}"><Relationship Id="r1" Type="${o}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
  ['xl/workbook.xml',dec+`<workbook xmlns="${ns}" xmlns:r="${o}"><sheets><sheet name="CONTENT" sheetId="1" r:id="r1"/></sheets></workbook>`],
  ['xl/_rels/workbook.xml.rels',dec+`<Relationships xmlns="${rs}"><Relationship Id="r1" Type="${o}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Type="${o}/styles" Target="styles.xml"/></Relationships>`],
  ['xl/styles.xml',dec+SX_STYLES],['xl/worksheets/sheet1.xml',sheet],
  ['xl/worksheets/_rels/sheet1.xml.rels',dec+`<Relationships xmlns="${rs}">${rels.join('')}</Relationships>`]]);
}
async function buildContentPack(posts,batch,warn){
 const {rows,items}=sheetRows(posts,batch,warn),files=[['bang-content.xlsx',new Uint8Array(await buildSheet(rows).arrayBuffer())]];
 for(const x of items)(x.post.pics||[]).forEach((p,i)=>files.push(['anh/'+x.folder+'/'+sxPad(i+1)+'.jpg',p.data]));
 return new Blob([zip(files)],{type:'application/zip'});
}
document.addEventListener('DOMContentLoaded',()=>{const b=document.getElementById('sheet');if(!b)return;
 b.onclick=()=>run(async()=>{if(!posts.length)throw Error('Chưa có bài nào để xuất.');status('Đang tạo bảng content…');
  const batch=await sxBatch(takenProfile||posts.find(p=>p.author)?.author||'khác',posts),u=URL.createObjectURL(await buildContentPack(posts,batch,note)),a=document.createElement('a');a.href=u;a.download='Bảng content – Đợt '+batch.no+' – '+posts[0].title.replace(/[\\/:*?"<>|]/g,'')+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(u),60000);markTaken(posts);
  status('Đã tải bảng content đợt '+batch.no+': '+posts.length+' bài. Giải nén: mở bang-content.xlsx bằng Google Sheets, ảnh nằm trong thư mục anh.');});});
