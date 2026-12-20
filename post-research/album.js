// 0.3.1-album: lấy album Facebook (tên, mô tả, ảnh cỡ gốc theo đúng thứ tự), xử lý watermark như bài viết,
// rồi đưa sang FB Desk thành bản nháp album (FB Desk tạo album Công khai trên nick đích).
// Trang album thật (kiểm tra 19/12/2026, facebook.com/media/set/?set=a.…): tên album là chữ lớn ngay trên dòng
// "N bài viết · N mục · … · Đã chia sẻ với …"; ô ảnh là link /photo/?fbid=…&set=a.<mã album>.
function albumReadPage(set){
 const main=document.querySelector('[role="main"]')||document.body;
 // Khối đầu album: dòng 1 là tên, (mô tả nếu có), rồi dòng "N bài viết · N mục · …". Chọn khối sâu nhất có dòng đầu KHÔNG phải dòng thống kê.
 const statRe=/\d[\d.,]*\s*(?:mục|items?)\b/i;
 const box=[...main.querySelectorAll('div')].filter(e=>{const t=e.innerText||'';if(!statRe.test(t)||t.length>2000)return false;const first=t.split('\n')[0].trim();return first&&!statRe.test(first)&&!/bài viết|posts?\b/i.test(first);}).pop();
 const lines=(box?.innerText||'').split('\n').map(s=>s.trim()).filter(Boolean);
 const statsAt=lines.findIndex(l=>statRe.test(l));
 const title=lines[0]||'';
 const description=statsAt>1?lines.slice(1,statsAt).join('\n'):'';
 const ids=[];for(const a of main.querySelectorAll('a[href*="/photo"]')){try{const u=new URL(a.href);if(u.searchParams.get('set')===set){const id=u.searchParams.get('fbid');if(id&&!ids.includes(id))ids.push(id);}}catch{}}
 const total=Number((lines[statsAt]||'').match(/([\d.,]+)\s*(?:mục|items?)/i)?.[1]?.replace(/[.,]/g,'')||0);
 return {title,description,ids,total};
}
// 0.3.1-album: chỉ lấy ẢNH CHÍNH của trình xem (img data-visualcompletion="media-vc-image"). Bản đầu lấy "ảnh lớn nhất trên
// trang": trên GPM (tab nền) trình xem chưa vẽ ảnh nên bắt nhầm logo/ảnh đại diện của trang, mọi ảnh album thành cùng 1 ảnh.
function albumPhotoSrc(prev){
 const imgs=[...document.querySelectorAll('img[data-visualcompletion="media-vc-image"]')].filter(i=>/fbcdn|scontent/.test(i.currentSrc||i.src)&&i.complete&&i.naturalWidth>=300);
 imgs.sort((a,b)=>b.naturalWidth*b.naturalHeight-a.naturalWidth*a.naturalHeight);
 const im=imgs[0];if(!im)return null;const src=im.currentSrc||im.src;if(prev&&src===prev)return null;
 return {src,w:im.naturalWidth,h:im.naturalHeight};
}
function albumSet(link){try{const u=new URL(link);return u.searchParams.get('set')?.match(/^a\.\d+$/)?.[0]||'';}catch{return '';}}
// Trang danh sách album (…/photos_albums hoặc ?sk=photos_albums): đọc mọi album, bỏ album hệ thống (ảnh đại diện, ảnh bìa…).
function albumListPage(){
 const sys=/^(?:ảnh đại diện|ảnh bìa|ảnh trên dòng thời gian|ảnh tải lên từ di động|tạo album|profile pictures|cover photos|timeline photos|mobile uploads|create album)\b/i;
 const out=[];for(const a of document.querySelectorAll('[role="main"] a[href*="/media/set/"]')){try{const set=new URL(a.href).searchParams.get('set');const name=(a.innerText||'').replace(/\s+/g,' ').trim();if(!/^a\.\d+$/.test(set||'')||sys.test(name)||out.some(x=>x.set===set))continue;out.push({set,name});}catch{}}
 return out;
}
const albumIsList=link=>{try{const u=new URL(link);return /\/photos_albums\/?$/.test(u.pathname)||u.searchParams.get('sk')==='photos_albums';}catch{return false;}};
async function albumExpand(links,say){
 const out=[];
 for(const link of links){
  if(!albumIsList(link)){out.push(link);continue;}
  say('Đang đọc danh sách album…');const tab=await chrome.tabs.create({url:link,active:false});
  try{
   const exec=async(func)=>(await chrome.scripting.executeScript({target:{tabId:tab.id},func}))[0]?.result;
   let list=[];for(let i=0,still=0;i<40&&still<4;i++){await new Promise(r=>setTimeout(r,i?1800:4000));const next=await exec(albumListPage).catch(()=>[])||[];still=next.length>list.length?0:still+1;list=next;await exec(()=>window.scrollTo(0,document.body.scrollHeight)).catch(()=>{});}
   if(!list.length)throw Error('Không thấy album nào trên trang danh sách album (riêng tư hoặc Facebook chưa tải).');
   say('Thấy '+list.length+' album: '+list.map(x=>x.name).join(' · '));
   for(const x of list)out.push('https://www.facebook.com/media/set/?set='+x.set);
  }finally{chrome.tabs.remove(tab.id).catch(()=>{});}
 }
 return [...new Set(out)];
}
let albumBusy=false;
async function albumRun(link,say){
 if(albumBusy)return;const set=albumSet(link);if(!set)throw Error('Dán link album dạng facebook.com/media/set/?set=a.…');
 albumBusy=true;let tab;
 try{
  tab=await chrome.tabs.create({url:'https://www.facebook.com/media/set/?set='+set,active:false});
  const exec=async(func,args=[])=>(await chrome.scripting.executeScript({target:{tabId:tab.id},func,args}))[0]?.result;
  const until=async(fn,ms)=>{const end=Date.now()+ms;while(Date.now()<end){const v=await fn().catch(()=>null);if(v)return v;await new Promise(r=>setTimeout(r,700));}return null;};
  say('Đang mở album…');
  let info=await until(async()=>{const r=await exec(albumReadPage,[set]);return r?.title&&r.ids.length?r:null;},30000);
  if(!info)throw Error('Không đọc được album (album riêng tư hoặc Facebook chưa tải).');
  // Kéo xuống tới khi đủ số mục hoặc không thêm ảnh mới.
  for(let still=0;still<4&&(!info.total||info.ids.length<info.total);){say(`Đang cuộn album: ${info.ids.length}${info.total?'/'+info.total:''} ảnh…`);await exec(()=>window.scrollTo(0,document.body.scrollHeight));await new Promise(r=>setTimeout(r,1800));const next=await exec(albumReadPage,[set]);still=next.ids.length>info.ids.length?0:still+1;info={...next,title:info.title,description:info.description||next.description};}
  const s=await wmSettings(),wmOn=wmActive(s),pics=[];let lastSrc='';
  for(const [i,id] of info.ids.entries()){
   say(`Ảnh ${i+1}/${info.ids.length}: đang lấy cỡ gốc…`);
   await chrome.tabs.update(tab.id,{url:`https://www.facebook.com/photo/?fbid=${id}&set=${set}`});
   const ph=await until(()=>exec(albumPhotoSrc,[lastSrc]),30000);if(!ph)throw Error('Không lấy được ảnh '+(i+1)+' (fbid '+id+'): trình xem ảnh chưa hiện ảnh chính.');lastSrc=ph.src;
   let blob=await (await fetch(ph.src)).blob();
   if(wmOn){say(`Ảnh ${i+1}/${info.ids.length}: đang xử lý watermark…`);const out=await wmProcess(blob);blob=new Blob([out.data],{type:'image/jpeg'});}
   pics.push(blob);
  }
  return {title:info.title,description:info.description,pics,url:'https://www.facebook.com/media/set/?set='+set};
 }finally{albumBusy=false;if(tab)chrome.tabs.remove(tab.id).catch(()=>{});}
}
(function(){
 const go=document.getElementById('al-go');if(!go)return;
 const say=t=>document.getElementById('al-status').textContent=t;
 if(window.parent===window){go.disabled=true;say('Mở Post Research bên trong FB Desk để đưa album sang.');return;}
 // Post Research chạy trong FB Desk (cùng extension): cất ảnh thẳng vào kho ảnh gốc của FB Desk (desk-docx-media),
 // bài chỉ mang link https://desk-docx.invalid/<mã> — không đẩy hàng trăm MB base64 qua postMessage/chrome.storage.
 const store=async(set,pics)=>{const db=await new Promise((ok,bad)=>{const r=indexedDB.open('desk-docx-media',1);r.onupgradeneeded=()=>r.result.createObjectStore('files',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error);});
  try{const ids=pics.map((p,i)=>'album-'+set+'/'+Date.now()+'-'+(i+1)+'.jpg');await new Promise((ok,bad)=>{const t=db.transaction('files','readwrite');pics.forEach((p,i)=>t.objectStore('files').put({id:ids[i],blob:p,type:'image/jpeg',size:p.size,at:Date.now()}));t.oncomplete=ok;t.onerror=t.onabort=()=>bad(t.error);});return ids.map(id=>'https://desk-docx.invalid/'+encodeURIComponent(id));}finally{db.close();}};
 go.addEventListener('click',async()=>{
  const raw=document.getElementById('al-links').value.split(/\s+/).filter(Boolean);if(!raw.length)return say('Dán ít nhất 1 link album hoặc link trang danh sách album.');
  go.disabled=true;
  try{const links=await albumExpand(raw,say);for(const [k,link] of links.entries()){
   const a=await albumRun(link,t=>say(`Album ${k+1}/${links.length} · `+t));
   say(`Album ${k+1}/${links.length} · đang chuyển ${a.pics.length} ảnh sang FB Desk…`);
   const blocks=[{runs:[{text:'Bài 1'}]},...(a.description?[{runs:[{text:a.description}]}]:[]),...(await store(albumSet(link),a.pics)).map(src=>({runs:[{image:src}]}))];
   const done=new Promise((ok,bad)=>{const h=e=>{if(e.source!==window.parent||e.data?.type!=='research-import-result')return;removeEventListener('message',h);e.data.ok?ok(e.data.result):bad(Error(e.data.error));};addEventListener('message',h);});
   window.parent.postMessage({type:'research-import',articles:[{url:a.url,blocks,album:{title:a.title,description:a.description}}]},location.origin);
   await done;say(`Đã đưa album "${a.title}" (${a.pics.length} ảnh) sang FB Desk.`);
  }}catch(e){say('Lỗi: '+e.message);}finally{go.disabled=false;}
 });
})();
