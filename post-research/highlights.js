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
  const video=[...document.querySelectorAll('video')].find(v=>vis(v)&&cdn(v.currentSrc||v.src)&&cdn(v.currentSrc||v.src)!==prev);
  if(video){
   document.querySelector('[aria-label="Tạm dừng"],[aria-label="Pause"]')?.click();
   return {index:pos?+pos[1]:1,total:pos?+pos[2]:1,kind:'video',src:cdn(video.currentSrc||video.src),bucket:location.pathname.match(/\/stories\/(\d+)/)?.[1]||''};
  }
  const image=[...document.querySelectorAll('img')].filter(im=>vis(im)&&cdn(im.currentSrc||im.src)&&cdn(im.currentSrc||im.src)!==prev&&im.naturalWidth>=300&&im.naturalHeight>=300&&!im.closest('[role=banner],[role=navigation],a[href*="/profile.php"]'))
   .sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
  if(image&&pos&&i>=4){
   document.querySelector('[aria-label="Tạm dừng"],[aria-label="Pause"]')?.click();
   return {index:+pos[1],total:+pos[2],kind:'image',src:cdn(image.currentSrc||image.src),bucket:location.pathname.match(/\/stories\/(\d+)/)?.[1]||''};
  }
  await pause(400);
 }
 return null;
}
// Chạy trong tab Facebook: sang tin kế tiếp trong cùng mục.
function nextStoryCard(){
 const b=document.querySelector('[aria-label="Tin tiếp theo"],[aria-label="Next card"],[aria-label="Next story"]');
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
    const name='Tin nổi bật – '+(item.title||bucket)+' – '+card.index+'-'+card.total+storyExt(card.kind,blob.type);
    const file=await upload(t,{name,parents:[folder]},blob);
    await api('drive/v3/files/'+file.id+'/permissions?supportsAllDrives=true',t,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role:'reader',type:'anyone',allowFileDiscovery:false})});
    entries.push({schema:'desk.story/1',kind:card.kind,url:'https://drive.google.com/file/d/'+file.id+'/view',highlight:item.title||'',card:card.index+'/'+card.total,source:'https://www.facebook.com/stories/'+(card.bucket||bucket)+'/'});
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
