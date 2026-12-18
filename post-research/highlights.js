// 3.8.8 · Tin nổi bật (Story highlights) → tệp trên Drive + tab Docs riêng "Tin nổi bật".
// Soi trang thật 15/12/2026 (/stories/<bucket>/?source=profile_highlight):
// - Trình xem phải bấm "Nhấp để xem tin" mới tải media.
// - Video phát bằng link MP4 thật trên *.fbcdn.net (không phải blob:), tải được không cần cookie, có cả tiếng.
// - Link có chữ ký hết hạn sau ~1–2 ngày (tham số oe), nên tải ngay lúc quét và lưu lên Drive; JSON trỏ tới Drive.
// - Số tin trong mục: nhãn "Thẻ tin i/n"; chuyển tin: nút "Tin tiếp theo".
// Chỉ đọc và tải media; không thích, không bình luận, không gửi tin nhắn.
const HIGHLIGHT_TAB='Tin nổi bật';
const HIGHLIGHT_MAX=20, CARD_MAX=50;

// Chạy trong tab Facebook. Trả về tin đang hiển thị: vị trí i/n, link video hoặc ảnh trên fbcdn.
async function readStoryCard(prev=''){
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 const vis=e=>!!e?.getClientRects().length;
 const cdn=s=>{try{const u=new URL(s);return u.protocol==='https:'&&/(^|\.)fbcdn\.net$/.test(u.hostname)?u.href:''}catch{return ''}};
 const gate=()=>[...document.querySelectorAll('div,span')].find(e=>!e.children.length&&vis(e)&&/^(?:nhấp để xem tin|click to view story|tap to view story)$/i.test((e.textContent||'').trim()));
 for(let i=0;i<40;i++){
  const g=gate();if(g){g.click();await pause(600);continue;}
  const label=[...document.querySelectorAll('[aria-label]')].map(e=>e.getAttribute('aria-label')).find(l=>/^(?:thẻ tin|story card|card)\s+\d+\s*(?:\/|of|trên)\s*\d+$/i.test(l||''));
  const pos=label?.match(/(\d+)\s*(?:\/|of|trên)\s*(\d+)/);
  let video=[...document.querySelectorAll('video')].find(v=>vis(v)&&cdn(v.currentSrc||v.src)&&cdn(v.currentSrc||v.src)!==prev);
  // 0.2.27: nhiều trang phát Tin nổi bật theo luồng (thẻ video không có link). Khi đó lấy link MP4 (có tiếng) từ dữ liệu trang
  // ("playable_url") và chọn link có cùng độ dài, cùng kích thước với video đang phát. Đã soi trên trang thật 16/12/2026.
  const stream=!video&&[...document.querySelectorAll('video')].find(v=>vis(v)&&!(v.currentSrc||v.src)&&v.readyState>=1&&v.duration>0);
  if(stream){
   const text=[...document.scripts].map(e=>e.textContent).join('\n');
   const urls=[...new Set([...text.matchAll(/"playable_url":"([^"]+)"/g)].map(m=>{try{return cdn(JSON.parse('"'+m[1]+'"'))}catch{return ''}}).filter(Boolean))].filter(u=>u!==prev&&!(globalThis.__deskUsedStory||[]).includes(u));
   const probe=u=>new Promise(res=>{const v=document.createElement('video');v.preload='metadata';v.muted=true;const done=r=>{v.removeAttribute('src');v.load();res(r)};v.onloadedmetadata=()=>done({u,d:v.duration,w:v.videoWidth,h:v.videoHeight});v.onerror=()=>done(null);setTimeout(()=>done(null),8000);v.src=u;});
   const found=(await Promise.all(urls.slice(0,60).map(probe))).filter(Boolean).map(c=>({...c,score:Math.abs(c.d-stream.duration)+(c.w*stream.videoHeight===c.h*stream.videoWidth?0:5)})).sort((x,y)=>x.score-y.score)[0];
   if(found&&found.score<1){(globalThis.__deskUsedStory??=[]).push(found.u);document.querySelector('[aria-label="Tạm dừng"],[aria-label="Pause"]')?.click();return {index:pos?+pos[1]:1,total:pos?+pos[2]:1,kind:'video',src:found.u,bucket:location.pathname.match(/\/stories\/(\d+)/)?.[1]||''};}
  }
  if(video){
   document.querySelector('[aria-label="Tạm dừng"],[aria-label="Pause"]')?.click();
   return {index:pos?+pos[1]:1,total:pos?+pos[2]:1,kind:'video',src:cdn(video.currentSrc||video.src),bucket:location.pathname.match(/\/stories\/(\d+)/)?.[1]||''};
  }
  const image=[...document.querySelectorAll('img')].filter(im=>vis(im)&&cdn(im.currentSrc||im.src)&&cdn(im.currentSrc||im.src)!==prev&&im.naturalWidth>=300&&im.naturalHeight>=300&&!im.closest('[role=banner],[role=navigation],a[href*="/profile.php"]'))
   .sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
  if(image&&pos&&i>=4&&(i>=30||![...document.querySelectorAll('video')].some(vis))){
   document.querySelector('[aria-label="Tạm dừng"],[aria-label="Pause"]')?.click();
   return {index:+pos[1],total:+pos[2],kind:'image',src:cdn(image.currentSrc||image.src),bucket:location.pathname.match(/\/stories\/(\d+)/)?.[1]||''};
  }
  await pause(400);
 }
 return null;
}
// 0.2.27: đọc riêng mục "Tin nổi bật" ở cột trái trang cá nhân (cuộn tới, bấm mũi tên để thấy hết). Không đọc giới thiệu, ảnh đại diện, ảnh bìa.
async function readHighlightList(){
 let name=[...document.querySelectorAll('[role=main] h1')].find(e=>e.getClientRects().length)?.innerText.split('\n')[0].trim()||'';
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 const vis=e=>!!e?.getClientRects().length;
 const found=new Map();
 const grab=root=>{for(const a of root.querySelectorAll('a[href*="/stories/"]')){try{const u=new URL(a.href);if(u.searchParams.get('source')!=='profile_highlight'&&!/\/stories\/highlights\//.test(u.pathname))continue;const m=u.pathname.match(/^\/stories\/(?:highlights\/)?(\d+)/);if(m&&!found.has(m[1]))found.set(m[1],{url:u.origin+'/stories/'+m[1]+'/?source=profile_highlight',title:(a.closest('[role=listitem],li')||a).innerText.split('\n').map(s=>s.trim()).filter(s=>s&&!/^\+\s*\d+$/.test(s))[0]?.slice(0,80)||''})}catch{}}};
 // 0.2.29: tin hiện tại (đăng trong 24 giờ, chưa ghim) — vòng tin quanh ảnh đại diện, link /stories/<id>/… không có source=profile_highlight.
 // Đọc trước khi cuộn (ảnh đại diện nằm ở đầu trang). Thứ tự trả về: tin hiện tại trước, rồi các mục Tin nổi bật.
 // Trên trang thật (19/12/2026) vòng tin là link /stories/<id>/… có nhãn "<Tên>, xem tin" ở ảnh đại diện trong bài của chủ trang.
 // Lấy tên xuất hiện nhiều nhất (chủ trang); bài chia sẻ của người khác cũng có vòng tin nhưng ít hơn.
 const ring=new Map();for(const a of document.querySelectorAll('[role=main] a[href*="/stories/"]')){try{const u=new URL(a.href);if(u.searchParams.get('source')==='profile_highlight'||/\/stories\/(?:highlights|create)/.test(u.pathname))continue;const who=(a.getAttribute('aria-label')||'').match(/^(.+?),\s*(?:xem tin|view story)/i)?.[1];const m=u.pathname.match(/^\/stories\/(\d+)/);if(!who||!m)continue;const r=ring.get(who)||{n:0,ids:new Set()};r.n++;r.ids.add(m[1]);ring.set(who,r);}catch{}}
 const owner=[...ring.entries()].sort((a,b)=>b[1].n-a[1].n)[0];
 if(!name&&owner)name=owner[0];
 const live=owner?[...owner[1].ids].map(id=>({id,url:'https://www.facebook.com/stories/'+id+'/',title:'Tin hiện tại (24 giờ)'})):[];
 const heading=()=>[...document.querySelectorAll('h2,h3,span')].find(e=>vis(e)&&/^(Tin nổi bật|Featured|Highlights)$/i.test((e.textContent||'').trim()));
 // Mục Tin nổi bật nằm ở cột trái, phía dưới; Facebook chỉ dựng khi cuộn tới.
 let h=null;for(let i=0;i<20&&!(h=heading());i++){window.scrollBy(0,700);await pause(500);}
 if(!h)return {list:live.map(({url,title})=>({url,title})),name};
 h.scrollIntoView({block:'center'});await pause(1200);
 let box=h;for(let i=0;i<8&&box.parentElement;i++){box=box.parentElement;if(box.querySelector('a[href*="/stories/"]'))break;}
 for(let k=0;k<15;k++){grab(box);const next=[...box.querySelectorAll('[role=button][aria-label]')].find(b=>vis(b)&&/tiếp|next|sau/i.test(b.getAttribute('aria-label')));const before=found.size;if(!next)break;next.click();await pause(900);grab(box);if(found.size===before)break;}
 grab(document);
 return {list:[...live.filter(x=>!found.has(x.id)).map(({url,title})=>({url,title})),...found.values()],name};
}
// Chạy trong tab Facebook: sang tin kế tiếp trong cùng mục.
function nextStoryCard(){
 const b=document.querySelector('[aria-label="Thẻ tiếp theo"],[aria-label="Next card"]')||document.querySelector('[aria-label="Tin tiếp theo"],[aria-label="Next story"]');
 if(!b)return false;b.click();return true;
}

const storyExt=(kind,type)=>kind==='image'?(/png/.test(type)?'.png':/webp/.test(type)?'.webp':'.jpg'):'.mp4';
async function collectHighlights(t,folder){
 const list=(character?.highlights||[]).slice(0,HIGHLIGHT_MAX),entries=[];
 for(const [h,item] of list.entries()){
  status('Đang lấy Tin nổi bật '+(h+1)+'/'+list.length+(item.title?' · '+item.title:'')+'…');
  let bucket='';
  try{
   await openFB(item.url);
   bucket=new URL(item.url).pathname.match(/\/stories\/(\d+)/)?.[1]||'';
   let last=0,prev='';
   for(let c=0;c<CARD_MAX;c++){
    const [r]=await chrome.scripting.executeScript({target:{tabId},func:readStoryCard,args:[prev]}).catch(()=>[]);
    const card=r?.result;
    // Sang mục khác (Facebook tự chuyển sau tin cuối) hoặc không đọc được: dừng mục này.
    if(!card||(bucket&&card.bucket&&card.bucket!==bucket)||card.index<=last)break;
    last=card.index;prev=card.src;
    // Link fbcdn tải được không cần cookie (đã thử trên trang thật); kèm cookie thì Facebook chặn CORS.
    const res=await fetch(card.src,{credentials:'omit',signal:AbortSignal.timeout(120000)});if(!res.ok)throw Error('Tin '+card.index+': HTTP '+res.status);
    const blob=await res.blob();
    if(!blob.size||!blob.type.startsWith(card.kind+'/'))throw Error('Tin '+card.index+' không trả về tệp '+card.kind+'.');
    // 0.2.27: không có Drive (t rỗng) thì giữ link fbcdn gốc; link này hết hạn sau ~1–2 ngày, nên phải đăng sớm.
    let fileUrl=card.src;if(t){const name='Tin nổi bật – '+(item.title||bucket)+' – '+card.index+'-'+card.total+storyExt(card.kind,blob.type);
    const file=await upload(t,{name,parents:[folder]},blob);
    await api('drive/v3/files/'+file.id+'/permissions?supportsAllDrives=true',t,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role:'reader',type:'anyone',allowFileDiscovery:false})});fileUrl='https://drive.google.com/file/d/'+file.id+'/view';}
    entries.push({schema:'desk.story/1',kind:card.kind,url:fileUrl,highlight:item.title||'',card:card.index+'/'+card.total,source:'https://www.facebook.com/stories/'+(card.bucket||bucket)+'/'});
    if(card.index>=card.total)break;
    const [n]=await chrome.scripting.executeScript({target:{tabId},func:nextStoryCard}).catch(()=>[]);
    if(!n?.result)break;
    await sleep(900);
   }
  }catch(error){note('Tin nổi bật '+(item.title||bucket||h+1)+': '+error.message)}
 }
 return entries;
}

const highlightLines=entries=>['Tin nổi bật – JSON để đăng Story bằng FB Desk','Mỗi dòng là một tin. Chép các dòng JSON, dán vào FB Desk › ĐĂNG STORY › ô link, rồi bấm Thêm. Tệp nằm trên Drive (ai có link đều xem được), không hết hạn như link Facebook.','',...entries.map(e=>JSON.stringify(e))];
// Ghi vào tab "Tin nổi bật" của tài liệu (tạo tab nếu chưa có). Docs API không tạo được tab thì tạo một tài liệu riêng.
async function writeHighlightTab(t,docId,folder,entries){
 const text=highlightLines(entries).join('\n')+'\n';
 try{
  const data=await docsCall(docId,t,'?includeTabsContent=true'),tabs=[];
  (function walk(xs){for(const x of xs||[]){tabs.push(x);walk(x.childTabs)}})(data.tabs);
  let tab=tabs.find(x=>x.tabProperties?.title===HIGHLIGHT_TAB),tabId=tab?.tabProperties?.tabId;
  if(!tabId){
   const made=await docsCall(docId,t,':batchUpdate',{method:'POST',body:JSON.stringify({requests:[{addDocumentTab:{tabProperties:{title:HIGHLIGHT_TAB}}}]})});
   tabId=made.replies?.[0]?.addDocumentTab?.tabProperties?.tabId;
   if(!tabId)throw Error('Docs không trả về tab mới.');
   await docsCall(docId,t,':batchUpdate',{method:'POST',body:JSON.stringify({requests:[{insertText:{location:{index:1,tabId},text}}]})});
  }else{
   const end=tab.documentTab.body.content.at(-1).endIndex-1;
   await docsCall(docId,t,':batchUpdate',{method:'POST',body:JSON.stringify({requests:[{insertText:{location:{index:end,tabId},text:'\n'+entries.map(e=>JSON.stringify(e)).join('\n')+'\n'}}]})});
  }
  return {docId,tabId};
 }catch(error){
  const f=await upload(t,{parents:[folder],name:'Tin nổi bật – '+(character?.out?.['Tên']||'nhân vật'),mimeType:'application/vnd.google-apps.document'},new Blob([text],{type:'text/plain'}));
  note('Chưa tạo được tab "'+HIGHLIGHT_TAB+'" trong tài liệu ('+error.message+'). Đã ghi JSON Tin nổi bật vào tài liệu riêng.');
  return {docId:f.id,tabId:null};
 }
}
