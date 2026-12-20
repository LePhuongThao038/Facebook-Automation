// 0.3.0 · Giao diện "Tên shop của tôi" + chữ watermark theo mẫu, và cầu nối tới luồng nền bw-worker.js.
// Tên lạ trông giống watermark chỉ được gợi ý: người dùng bấm "Là shop của tôi" một lần thì lần sau tự xóa.
let bwWorker=null,bwSeq=0;
const bwRun={images:0,cleaned:0,leftover:0,unknown:new Map()};
function bwRunWorker(blob,settings){
 if(!bwWorker)bwWorker=new Worker('bw-worker.js');
 const id=++bwSeq,s={auto:true,brands:settings.brands,ignored:settings.ignored,removePrinted:settings.removePrinted,markText:settings.markText,markTpl:settings.markTpl};
 return new Promise((ok,no)=>{
  const h=({data})=>{if(data.id!==id)return;
   if(data.progress){const el=document.getElementById('bw-status');if(el)el.textContent=data.progress;return;}
   bwWorker.removeEventListener('message',h);if(data.error)return no(Error(data.error));
   bwRun.images++;if(data.result?.cleaned)bwRun.cleaned++;if(data.result?.leftover)bwRun.leftover++;
   for(const [k,u] of data.unknown||[]){const cur=bwRun.unknown.get(k)||{text:u.text,count:0};cur.count+=u.count;bwRun.unknown.set(k,cur);}
   bwPaintReport();ok({w:data.w,h:data.h,data:data.data});};
  bwWorker.addEventListener('message',h);bwWorker.postMessage({id,blob,settings:s});
 });
}
function bwPaintReport(){
 const $b=id=>document.getElementById(id),rep=$b('bw-report');if(!rep)return;
 rep.textContent=bwRun.images?`Từ lúc mở trang: ${bwRun.images} ảnh đã qua xử lý, ${bwRun.cleaned} ảnh đã xóa watermark${bwRun.leftover?`, ${bwRun.leftover} ảnh có tên shop nhưng chưa xóa được (cần xem lại)`:''}.`:'';
 const ignored=new Set((wmCache?.ignored||[]).map(bwNorm)),known=bwParseBrands(wmCache?.brands);
 const list=[...bwRun.unknown.entries()].filter(([k,u])=>u.count>=2&&!ignored.has(k)&&!bwMatch(u.text,known)).sort((a,b)=>b[1].count-a[1].count).slice(0,10);
 $b('bw-unknown').hidden=!list.length;const ul=$b('bw-unknown-list');ul.textContent='';
 for(const [k,u] of list){const li=document.createElement('li'),add=document.createElement('button'),skip=document.createElement('button');
  li.append(`"${u.text}" (${u.count} ảnh) `);add.type=skip.type='button';add.textContent='Là shop của tôi';skip.className='alt';skip.textContent='Bỏ qua';
  // Chữ đọc được thường bị cắt dở (vd "EUTHANH08.666.888.98L"): cho sửa lại tên cho đúng trước khi lưu.
  add.onclick=()=>{const inp=document.createElement('input'),ok=document.createElement('button');inp.value=u.text;inp.size=30;ok.type='button';ok.textContent='Lưu';
   li.textContent='Sửa lại cho đúng tên shop (số điện thoại thêm sau dấu |): ';li.append(inp,' ',ok);inp.focus();
   ok.onclick=async()=>{const name=inp.value.trim();if(!name)return;const brands=(String(wmCache.brands||'').trim()+'\n'+name).trim();await wmSave({brands});document.getElementById('bw-brands').value=brands;bwRun.unknown.delete(k);bwPaintReport();};};
  skip.onclick=async()=>{await wmSave({ignored:[...(wmCache.ignored||[]),u.text]});bwRun.unknown.delete(k);bwPaintReport();};
  li.append(add,' ',skip);ul.append(li);}
}
async function initBrandUI(){
 const $b=id=>document.getElementById(id);if(!$b('bw'))return;const s=await wmSettings();
 $b('bw-auto').checked=s.auto&&s.enabled;$b('bw-brands').value=s.brands||'';$b('bw-printed').checked=s.removePrinted!==false;$b('bw-text').value=s.markText||'';
 $b('bw-auto').onchange=async e=>{await wmSave({auto:e.target.checked,...(e.target.checked?{enabled:true}:{})});if(e.target.checked)$b('wm-on').checked=true;};
 $b('bw-brands').onchange=e=>wmSave({brands:e.target.value}).then(bwPaintReport);
 $b('bw-printed').onchange=e=>wmSave({removePrinted:e.target.checked});
 const tpls=$b('bw-tpls');
 const paintTpls=()=>{tpls.textContent='';const text=$b('bw-text').value.trim()||'Tên shop';
  for(const [id,t] of Object.entries(BW_TEMPLATES)){const btn=document.createElement('button');btn.type='button';btn.className='bw-tpl'+(String(wmCache.markTpl)===id?' on':'');btn.title=t.name;
   const c=document.createElement('canvas');c.width=240;c.height=150;const x=c.getContext('2d'),g=x.createLinearGradient(0,0,240,150);g.addColorStop(0,'#9aa3ad');g.addColorStop(1,'#59626b');x.fillStyle=g;x.fillRect(0,0,240,150);
   bwStamp(x,240,150,text,id);btn.append(c,document.createElement('br'),`${id}. ${t.name}`);
   btn.onclick=async()=>{await wmSave({markTpl:+id});paintTpls();};tpls.append(btn);}};
 $b('bw-text').oninput=paintTpls;$b('bw-text').onchange=e=>wmSave({markText:e.target.value.trim()});
 paintTpls();
 $b('bw-preview').onclick=async()=>{const f=$b('bw-sample').files[0];if(!f)return $b('bw-status').textContent='Chọn một ảnh mẫu trước.';
  $b('bw-preview').disabled=true;try{const out=await bwRunWorker(f,{...wmCache,brands:$b('bw-brands').value,markText:$b('bw-text').value.trim()});
   const img=$b('bw-out');img.src=URL.createObjectURL(new Blob([out.data],{type:'image/jpeg'}));img.hidden=false;$b('bw-status').textContent='Xong. Ảnh bên dưới là kết quả.';}
  catch(e){$b('bw-status').textContent='Lỗi: '+e.message;}finally{$b('bw-preview').disabled=false;}};
 bwPaintReport();
}
document.addEventListener('DOMContentLoaded',()=>initBrandUI().catch(e=>console.error(e)));
