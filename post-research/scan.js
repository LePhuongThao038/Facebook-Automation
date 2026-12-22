// Injected into the Facebook tab. No writes to Facebook.
globalThis.researchScan=async function(mode,limit=30,known=[],scanId=null){
const pause=ms=>new Promise(r=>setTimeout(r,ms)), all=(s,r=document)=>[...r.querySelectorAll(s)],vis=e=>!!e?.getClientRects().length, txt=e=>e?.innerText?.trim()||'',msg='[data-ad-preview="message"],[data-ad-comet-preview="message"]', article='[role=article][aria-label]',buttons='[role=button],button';
const url=h=>{try{let u=new URL(h,location.href);if(!/(^|\.)facebook\.com$/.test(u.hostname))return '';u.hostname='www.facebook.com';for(const k of [...u.searchParams.keys()])if(!['fbid','story_fbid','id','v'].includes(k))u.searchParams.delete(k);u.hash='';return u.href}catch{return ''}};
const isPost=h=>/\/(?:posts|reels?|videos|share\/[rv])\/[^/?]+|\/watch\/?\?[^#]*\bv=|\/(?:photo(?:\.php|\/)?\?fbid|permalink\.php\?)/.test(h);
const headings='h2,h3,h4,[role=heading]';
function sharedAttachment(card){
 const byline=all(headings,card).filter(e=>e.querySelector('a[href]')&&!globalThis.researchCaption.isComment(e));
 const unavailable=all('div,span,p,[role="heading"]',card).find(e=>e.childElementCount===0&&vis(e)&&
  !e.closest(msg)&&!globalThis.researchCaption.isComment(e)&&
  /^(?:this content (?:isn['’]t|is not) available(?: right now)?|nội dung này (?:hiện )?không (?:còn )?hiển thị|trang này không còn được hiển thị|nội dung này hiện không có sẵn)[.!]?$/i.test(txt(e)));
 if(unavailable&&byline.length>=1){
  const wrapper=all('a[href]',card).find(a=>!globalThis.researchCaption.isComment(a)&&
   (a.compareDocumentPosition(unavailable)&Node.DOCUMENT_POSITION_FOLLOWING)&&
   /\/posts\/|\/permalink\.php\?/.test(url(a.href)));
  return {originalUrl:'',wrapperUrl:wrapper?url(wrapper.href):'',embedded:unavailable,card,
   attachment:unavailable,originalUnavailable:true};
 }
 if(byline.length<2)return null;
 const owner=byline[0];
 const embedded=byline.slice(1).find(heading=>url(heading.querySelector('a[href]').href)!==url(owner.querySelector('a[href]').href));
 if(!embedded)return null;
 const account=e=>url(e.querySelector('a[href]').href);
 if(!account(owner)||!account(embedded)||account(owner)===account(embedded))return null;
 const after=(a,b)=>Boolean(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING);
 const links=all('a[href]',card).filter(a=>!globalThis.researchCaption.isComment(a));
 const original=links.find(a=>after(embedded,a)&&isPost(url(a.href)));
 if(!original)return null;
 const wrapper=links.find(a=>after(owner,a)&&after(a,embedded)&&/\/posts\/|\/permalink\.php\?/.test(url(a.href)));
 return {originalUrl:url(original.href),wrapperUrl:wrapper?url(wrapper.href):'',embedded,card,attachment:(()=>{
  let container=embedded.parentElement;
  while(container&&container!==card&&!container.contains(original))container=container.parentElement;
  return container&&container!==card&&!container.contains(owner)?container:null;
 })()};
}
const postIdentity=href=>{
 try{
  const u=new URL(href,location.href);
  if(!/(^|\.)facebook\.com$/.test(u.hostname))return '';
  return u.searchParams.get('story_fbid')||u.searchParams.get('v')||u.searchParams.get('fbid')
   ||u.pathname.match(/\/(?:posts|reels?|videos)\/(?:pcb\.\d+\/)?([^/]+)\/?$/)?.[1]||'';
 }catch{return '';}
};
const outerCaption=(card,share,expand=false)=>{
 if(!share)return globalThis.researchCaption.read(card,expand);
 const messages=all(msg,share.card).filter(e=>!globalThis.researchCaption.isComment(e)&&
  (e.compareDocumentPosition(share.embedded)&Node.DOCUMENT_POSITION_FOLLOWING)&&!e.contains(share.embedded));
 const element=messages[0];
 if(!element)return {text:'',partial:false,method:'share-wrapper'};
 const partial=globalThis.researchCaption.truncated(element);
 if(partial&&expand)globalThis.researchCaption.expanders(element)[0]?.click();
 return {text:globalThis.researchCaption.text(element),partial,method:'share-wrapper'};
};
const roots=()=>all('[role=dialog]').filter(vis).reverse(),root=()=>roots().find(e=>e.querySelector(msg)||/bài viết|post by|của |reel/i.test(e.ariaLabel||''))||document.querySelector('[role=main]')||document.body;
const step=mode==='profileStep';
// 3.8.9: mã nhận dạng ổn định của một bài. Mã pfbid trong link bài đổi giữa các lần mở trang, còn mã số của album (pcb),
// ảnh, video/reel thì không. Bài chỉ có chữ dùng caption. Bỏ link trong caption, bình luận và bài gốc được chia sẻ.
const captionKey=text=>{const t=globalThis.researchCaption.normalize(text).toLowerCase().replace(/(?:…|\.{3})$/,'').slice(0,80).trim();if(t.length<15)return '';let h=5381;for(const c of t)h=(h*33^c.codePointAt(0))>>>0;return 'c:'+h.toString(36)+':'+t.length;};
function stableKeys(card,share,text){
 const ids=new Set(),albums=new Set();
 for(const a of all('a[href]',card)){
  if(a.closest(msg)||globalThis.researchCaption.isComment(a)||share&&(share.attachment?.contains(a)||share.embedded.contains(a)||(share.embedded.compareDocumentPosition(a)&Node.DOCUMENT_POSITION_FOLLOWING)))continue;
  let u;try{u=new URL(a.href,location.href)}catch{continue}
  if(!/(^|\.)facebook\.com$/.test(u.hostname))continue;
  const album=(u.searchParams.get('set')||'').match(/^pcb\.(\d{3,})$/)?.[1]||u.pathname.match(/\/pcb\.(\d{3,})\//)?.[1];if(album)albums.add('m:'+album);
  const id=(/^\/photo(?:\.php|\/)?$/.test(u.pathname)&&u.searchParams.get('fbid'))||(/^\/watch\/?$/.test(u.pathname)&&u.searchParams.get('v'))
   ||u.pathname.match(/\/(?:reels?|videos|posts)\/(?:pcb\.\d+\/)?(\d+)\/?$/)?.[1]||(/\/(?:permalink|story)\.php$/.test(u.pathname)&&u.searchParams.get('story_fbid'));
  if(/^\d{3,}$/.test(id||''))ids.add('m:'+id);
 }
 const keys=[...albums,...ids].slice(0,8);
 if(keys.length)return keys;
 // Còn ảnh lớn hoặc video mà chưa có link: chưa đủ căn cứ, không dùng caption (nhiều bài bán hàng trùng caption).
 if(!share&&all('img,video',card).some(e=>!globalThis.researchCaption.isComment(e)&&e.clientWidth>=200))return [];
 const c=captionKey(share?text+' '+share.originalUrl.replace(/pfbid\w+/g,''):text);return c?[c]:[];
}
if(!globalThis.__researchCaptionSnapshots)globalThis.__researchCaptionSnapshots=new Map();
const previewRows=entries=>entries.map(([url,title])=>({url,title,body:globalThis.__researchCaptionSnapshots.get(url)?.text||'',captionPartial:globalThis.__researchCaptionSnapshots.get(url)?.partial||false, sharedOriginalUrl:globalThis.__researchCaptionSnapshots.get(url)?.sharedOriginalUrl||'', sharedOriginalUnavailable:Boolean(globalThis.__researchCaptionSnapshots.get(url)?.sharedOriginalUnavailable),keys:globalThis.__researchKeys?.get(url)||[]}));
let lastStoryDate='';
if(step||mode==='profile'){const quota=limit;let sent=0;if(!known.length||!globalThis.__researchAliases){globalThis.__researchAliases=new Map();globalThis.__researchKeys=new Map();globalThis.__researchSeen={ids:new Set(),count:0};}
const seen=globalThis.__researchSeen,skippedNow=[],see=ids=>{const fresh=!ids.some(id=>seen.ids.has(id));for(const id of ids)seen.ids.add(id);if(fresh)seen.count++;return fresh;};
let map=new Map((known.length?globalThis.__researchCarry:[])||[]),skip=new Set(known),idle=0,prev='',ended=false,total=null;for(let i=0;i<(step?1:150);i++){// Facebook hydrates some timestamps on hover. The visible comment date also
// carries the parent post URL. Resolve one permalink per story, never per photo.
const stories = new Set();
for(const card of all('article,[role=article]',root())){
  if(/^(?:bình luận|phản hồi|đáp lại|comment|reply)|\s(?:đáp lại phản hồi của|replied to)\s/i.test(card.getAttribute('aria-label')||''))continue;
  if(card.querySelector('h2 a,h3 a,h4 a,[role=heading] a')&&all('a[href]',card).some(a=>isPost(a.href)))stories.add(card);
}
for (const marker of all(msg+', [aria-label*="Hành động đối với bài viết"], [aria-label*="Actions for this post"]', root())) {
  let card = marker;
  while (card && !card.matches('[role=feed],[role=main],body')) {
    const hasBody = card.querySelector(msg) || card.querySelector('[aria-label*="Bình luận về bài viết"],[aria-label*="Comment on"]');
    if (card.matches('[role=article]') || (hasBody && card.querySelector('h2 a,h3 a,h4 a,[role=heading] a'))) {
      if (card.querySelectorAll(msg).length <= 1) stories.add(card);
      break;
    }
    card = card.parentElement;
  }
}
const matchesPost=h=>/\/posts\/|permalink\.php\?/.test(h);
const deferred=[],pass2=new Set();
for(let pass=0;pass<2;pass++){
const list=pass?deferred.splice(0):[...stories];
if(pass){if(!list.length)break;for(const c of list)pass2.add(c);await pause(700);}
for (const card of list) {
  const heading=card.querySelector('h2,h3,h4,[role=heading]');
  const links=all('a[href]',card);
  const stamp=links.find(a=>a.hasAttribute('aria-describedby') && !a.closest('[role=article][aria-label*="luận"]') && (a.hash.startsWith('#?')||isPost(a.href)));
  const description=stamp && document.getElementById(stamp.getAttribute('aria-describedby'))?.textContent;
  const date=description?.match(/(\d{1,2})\s+Tháng\s+(\d{1,2}),?\s+(\d{4})/i);
  if(date)lastStoryDate=[date[3],date[2].padStart(2,'0'),date[1].padStart(2,'0')].join('-');
  const time=links.find(a=>a.hash.startsWith('#?') && (!heading || heading.compareDocumentPosition(a)&Node.DOCUMENT_POSITION_FOLLOWING));
  if (time) {
    time.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}));
    time.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
    time.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
  }
  // 3.8.8: ở Page/fanpage, link thời gian của bài chỉ là "#?" tới khi được rê chuột; Facebook điền link /posts/ SAU
  // một nhịp. Bản cũ đọc link ngay, nên lấy link ảnh đầu (/photo/?fbid=) làm link bài: chỉ ra 1 ảnh, caption là chữ
  // giao diện "This photo is from a post". Profile cá nhân có sẵn link /posts/ nên không bị. Nay hoãn các bài chỉ có
  // link ảnh, chờ link thời gian được điền rồi đọc lại; hết chờ mới dùng link ảnh (recovery.js tìm bài gốc từ trang ảnh).
  if(!pass2.has(card)&&time&&!sharedAttachment(card)&&!all('a[href]',card).map(a=>url(a.href)).some(matchesPost)){deferred.push(card);continue;}
  const linksNow=all('a[href]',card).map(a=>url(a.href));
  const direct=linksNow.find(matchesPost);
  const share=sharedAttachment(card);
  // Never fall back to the embedded media URL for a share wrapper.
  const ownerHref=heading?.querySelector('a[href]')?.href;
  const ownerPath=ownerHref?new URL(ownerHref).pathname.replace(/\/$/,''):'';
  const localMedia=linksNow.find(link=>{
   if(!isPost(link))return false;
   const path=new URL(link).pathname;
   const named=path.match(/^\/([^/]+)\/(?:posts|videos|reels?)\//)?.[1];
   return !named||!ownerPath||ownerPath==='/profile.php'||ownerPath==='/'+named;
  });
  const h=share?share.wrapperUrl:direct||localMedia;
  if (!h) continue;
  const captured=outerCaption(card,share);
  // 3.8.9: bỏ qua bài đã lấy theo mã ổn định, kể cả khi link pfbid đã đổi.
  const keys=stableKeys(card,share,captured.text),ids=[...keys,h];
  // Ảnh chưa có link: đọc lại sau một nhịp để kịp có mã ổn định.
  if(!keys.length&&!share&&!skip.has(h)&&!pass2.has(card)&&all('img,video',card).some(e=>!globalThis.researchCaption.isComment(e)&&e.clientWidth>=200)){deferred.push(card);continue;}
  if (ids.some(id=>skip.has(id))) {if(see(ids))skippedNow.push(ids[0]);continue;}
  const twin=keys.length&&[...map.keys()].find(u=>u!==h&&globalThis.__researchKeys.get(u)?.some(k=>keys.includes(k)));
  if(twin)continue;
  if(share)globalThis.__researchCaptionSnapshots.set(h,{...captured,sharedOriginalUrl:share.originalUrl,sharedOriginalUnavailable:Boolean(share.originalUnavailable)});
  else if(captured.text)globalThis.__researchCaptionSnapshots.set(h,globalThis.researchCaption.choose(captured,globalThis.__researchCaptionSnapshots.get(h)));
  const preview=captured.text||txt(heading).slice(0,130)||h.split('/').pop();
  // A fallback media URL may later acquire its real timestamp URL.
  const media=!share&&linksNow.find(x=>isPost(x)&&!matchesPost(x));
  const alias=media && globalThis.__researchAliases.get(media);
  if(alias && alias!==h && (map.has(alias)||skip.has(alias))) continue;
  if(media) globalThis.__researchAliases.set(media,h);
  see(ids);globalThis.__researchKeys.set(h,[...new Set([...(globalThis.__researchKeys.get(h)||[]),...keys])]);
  map.set(h,preview);
}
}
let feed=root().querySelector('[role=feed]')||root();let end=all('[role=status],p,span',feed).some(e=>vis(e)&&!e.closest('[role=article]')&&!e.children.length&&/^(?:no more posts(?: to show)?|you.ve reached the end|không còn bài viết(?: nào)?|đã hiển thị hết bài viết)[.!]?$/i.test(txt(e)));let meta=all('h1,h2,h3,[role=heading],span',root()).find(e=>!e.children.length&&!e.closest('[role=article],[role=feed]')&&/^\d+(?:[., ]\d{3})* (?:bài viết|posts)$/i.test(txt(e)));if(meta)total=Number(txt(meta).replace(/\D/g,''));const count=Math.min(quota,map.size);
if(scanId && count>sent && globalThis.chrome?.runtime?.sendMessage){
  const rows=previewRows([...map].slice(sent,count));
  sent=count;
  chrome.runtime.sendMessage({type:'profileProgress',scanId,rows,count,total}).catch(()=>{});
}
if(map.size>=quota||end||(total!==null&&seen.count>=total)){ended=end||seen.count>=total;break}let sc=feed;
while(sc!==document.body && sc.parentElement && !(sc.scrollHeight>sc.clientHeight+10 && /auto|scroll|overlay/.test(getComputedStyle(sc).overflowY))) sc=sc.parentElement;
if(sc===document.body || !sc.parentElement) sc=document.scrollingElement||document.documentElement;

let sig=[map.size,sc.scrollTop,sc.scrollHeight].join(':');idle=sig===prev?idle+1:0;prev=sig;if(idle>=16)break;
if(step){
  const atEnd=sc.scrollTop+sc.clientHeight>=sc.scrollHeight-4;
  const now=Date.now();
  if(atEnd && now-(globalThis.__researchNudge||0)>3500){
    globalThis.__researchNudge=now;
    sc.scrollBy(0,-Math.max(520,sc.clientHeight));
  }else sc.scrollBy(0,Math.max(500,sc.clientHeight*.9));
}
else if(idle===6||idle===12) sc.scrollBy(0,-180);
else sc.scrollBy(0,Math.max(500,Math.round(sc.clientHeight*.85)));
if(!step)await pause(700)}let rows=previewRows([...map].slice(0,quota));globalThis.__researchCarry=[...map].slice(quota);return {rows,lastStoryDate,skipped:skippedNow,total:total!==null&&total>=seen.count?total:null,ended:ended&&map.size===rows.length}}
// 0.2.28: trang ảnh riêng (/photo/?fbid=…) có bản lớn (vd 1536×2048); ảnh trong bài chỉ là ảnh thu nhỏ (vd 443×590).
if(mode==='photo-image'){for(let i=0;i<30;i++){let im=all('img[data-visualcompletion="media-vc-image"],[role=main] img').filter(e=>vis(e)&&e.naturalWidth>200&&e.complete).sort((a,b)=>b.naturalWidth*b.naturalHeight-a.naturalWidth*a.naturalHeight)[0];if(im&&/^\/photo/.test(location.pathname))return im.src;await pause(300)}return ''}
if(mode==='gallery'){let seen=new Set,images=[],album=new URL(location.href).searchParams.get('set');if(!album?.startsWith('pcb.'))return [];for(let i=0;i<50;i++){let im=all('img[data-visualcompletion="media-vc-image"],[role=main] img').filter(e=>vis(e)&&e.naturalWidth>200).sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];if(!im||seen.has(im.src)||new URL(location.href).searchParams.get("set")!==album)break;seen.add(im.src);images.push(im.src);let next=all(buttons+',a[aria-label]').find(x=>vis(x)&&/^(ảnh tiếp theo|next photo)$/i.test(x.ariaLabel||''));if(!next)break;next.click();for(let j=0;j<15&&im.isConnected&&seen.has(im.src);j++)await pause(150);await pause(320)}return images}
let r=root();let reel=/\/(?:reels?|share\/r)\//.test(location.pathname),photo=/^\/photo/.test(location.pathname);const videoPage=reel||/\/(?:videos|share\/v)\//.test(location.pathname)||(/^\/watch\/?$/.test(location.pathname)&&new URL(location.href).searchParams.has('v'));
const wrapperAtOpen=url(location.href);
const sharedRoot=scope=>[scope,...all('article,[role=article]',scope)]
 .filter(e=>!globalThis.researchCaption.isComment(e))
  .map(sharedAttachment).find(candidate=>candidate&&postIdentity(wrapperAtOpen)&&
  postIdentity(candidate.wrapperUrl)===postIdentity(wrapperAtOpen));
let share=videoPage||photo?null:sharedRoot(r);
if(share&&!r.contains(share.embedded))share=null;
const inShareDiscussion=node=>!share||share.card.contains(node)&&!share.attachment?.contains(node);
function belongsToShare(comment,own){
 if(!share)return true;
 if(!inShareDiscussion(comment))return false;
 const wrapperId=postIdentity(share.wrapperUrl);
 const linkedPosts=own('a[href*="comment_id="],a[href*="reply_comment_id="]').map(a=>postIdentity(a.href)).filter(Boolean);
 if(linkedPosts.length)return linkedPosts.every(id=>id===wrapperId);
 return Boolean(share.attachment&&(share.attachment.compareDocumentPosition(comment)&Node.DOCUMENT_POSITION_FOLLOWING));
}
let initialCaption=outerCaption(r,share,true);
if(initialCaption.partial){
 await pause(650);
 r=root();
 initialCaption=globalThis.researchCaption.choose(outerCaption(r,share),initialCaption);
}
if(reel){const b=all(buttons,r).find(x=>vis(x)&&/^(bình luận|comment)/i.test(x.ariaLabel||''));if(b){b.click();await pause(800)}}
// 0.2.23: khóa của chủ bài (profile.php?id= hoặc đường dẫn tên) để nhận vai Tác giả cả ở trang ảnh, nơi không có hộp thoại "Bài viết của …".
const ownerKey=(()=>{try{const u=new URL(location.href);const id=u.searchParams.get('id');if(id&&/^\d+$/.test(id))return id;const h=[...document.querySelectorAll('h2 a[href],h3 a[href],h4 a[href],[role=heading] a[href]')].find(a=>!a.closest('[role=article][aria-label]'));if(!h)return '';const v=new URL(h.href);return v.pathname==='/profile.php'?v.searchParams.get('id')||'':v.pathname.replace(/\/$/,'')||'';}catch{return '';}})();
// Cây bình luận: mỗi lượt đọc DỰNG LẠI cả cây theo đúng thứ tự trên trang (bản cũ nối phản hồi vào cuối danh sách
// và bỏ qua comment cha đã đọc, nên phản hồi mất cấp hoặc nằm sai chỗ). Giới hạn tính theo số comment GỐC; mọi
// phản hồi của các comment gốc được lấy đều được mở ("Xem N câu trả lời", "Xem 1 phản hồi").
let comments=[],rootCount=0,cutoff=null,unexpandedComments=0;
function commentAttachments(own){
 const items=[],seen=new Set();
 const urlOf=raw=>{try{
  const u=new URL(raw,location.href);
  if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/(^|\.)(facebook\.com|fbcdn\.net|fbsbx\.com|giphy\.com|tenor\.com)$/.test(u.hostname)){
   u.hash='';
   if(/(^|\.)facebook\.com$/.test(u.hostname))for(const key of [...u.searchParams.keys()])if(key.startsWith('__'))u.searchParams.delete(key);
   return u.href;
  }
 }catch{}return '';};
 const add=(kind,raw,preview='')=>{
  const url=urlOf(raw);
  if(!url||seen.has(url))return;
  seen.add(url);
  const image=urlOf(preview);
  items.push({kind,url,...(image&&{preview:image})});
 };
 const mediaLink=e=>e.closest('a[href]')?.href||'';
 const videoLink=url=>/\/(?:videos|reels?)\/|\/watch\/?\?v=/.test(url);
 const gifLink=url=>/\.gif(?:[?#]|$)|giphy\.com|tenor\.com/i.test(url);
 for(const node of own('img,video,iframe')){
  if(!vis(node)||node.closest('[role="toolbar"],[aria-label*="Ảnh đại diện"],[aria-label*="Profile picture"]'))continue;
  const href=mediaLink(node);
  const src=node.currentSrc||node.src||node.querySelector('source[src]')?.src||'';
  const label=[node.alt,node.title,node.getAttribute('aria-label'),node.closest('[aria-label]')?.getAttribute('aria-label')].filter(Boolean).join(' ');
  const gif=/\bgif\b/i.test(label)||gifLink(src)||gifLink(href);
  const sticker=/sticker|nhãn dán/i.test(label);
  if(node.tagName==='VIDEO'){add(gif?'gif':'video',gifLink(href)||videoLink(href)?href:src,node.poster);continue;}
  if(node.tagName==='IFRAME'){if(gif)add('gif',src);continue;}
  if(gif){add('gif',gifLink(href)?href:src,src);continue;}
  if(sticker){add('sticker',src,src);continue;}
  if(videoLink(href)){add('video',href,src);continue;}
  if(/\/photo(?:\.php)?(?:[/?]|$)/.test(href)||node.matches('[data-visualcompletion="media-vc-image"]')&&node.clientWidth>=48&&node.clientHeight>=48){
   add('image',src,src);
  }
 }
 for(const link of own('a[href]')){
  if(!vis(link)||!link.querySelector('img,video')&&!/^(?:video player|phát video|play video)$/i.test(link.getAttribute('aria-label')||''))continue;
  if(videoLink(link.href))add('video',link.href);
 }
 return items;
}
const readComments=r=>{let author=(r.ariaLabel||'').match(/^(?:bài viết của |post by |post from )(.+)/i)?.[1]||txt(r.querySelector('h2 a,h3 a,h4 a,[role=heading] a'));
const list=[],hist=[],seen=new Set();let roots=0;cutoff=null;unexpandedComments=0;
for(const c of all(article,share?.card||((reel||photo)?document:r))){if(!inShareDiscussion(c))continue;let label=c.ariaLabel||'';if(!/bình luận|phản hồi|đáp lại|comment|repl/i.test(label))continue;let own=s=>all(s,c).filter(e=>e.closest(article)===c);
if(!belongsToShare(c,own))continue;
let nm=own('a[role=link],a[href],strong').map(txt).find(t=>t&&t.length<100);if(!nm)continue;
let parent=label.match(/(?:đáp lại phản hồi của |phản hồi bình luận của |reply to (?:a comment by )?)(.+?)(?: dưới tên | vào | by | on |$)/i)?.[1];let d=0;if(parent||/reply|replied|phản hồi|đáp lại/i.test(label))d=1+(hist.findLast(x=>x.n===parent)?.d||0);else {let p=c.parentElement.closest(article);while(p && p!==r && /bình luận|phản hồi|đáp lại|comment|repl/i.test(p.ariaLabel||'')){d++;p=p.parentElement.closest(article)}}
if(!d){roots++;if(Number.isFinite(limit)&&roots>limit){cutoff=c;roots--;break}hist.length=0}hist.push({n:nm,d});
if(globalThis.researchCaption.expanders(c,true).some(e=>e.closest(article)===c)){unexpandedComments++;continue;}
const textBlocks=own('[dir=auto]').filter(e=>!e.closest('a,button,[role=button]')&&!e.querySelector(article));
let pieces=textBlocks.filter(e=>!textBlocks.some(parent=>parent!==e&&parent.contains(e))).map(e=>globalThis.researchCaption.text(e,true)).filter(t=>t&&t!==nm&&!/^(tác giả|của tác giả|author|top fan|fan cứng|người theo dõi|follower|like|thích|reply|phản hồi)$/i.test(t));
const attachments=share?[]:commentAttachments(own);
const content=pieces.join('\n').replace(/^@(?:nêu bật|highlight)(?=\s|$)\s*/iu,'');
if(!content&&!attachments.length)continue;
// Khóa chống trùng PHẢI riêng cho từng bình luận. Bản cũ lấy comment_id số ở link cuối của mục, mà link đó của một
// câu trả lời trỏ về bình luận CHA, nên mọi câu trả lời trùng khóa với cha và bị bỏ (Post Research chưa từng xuất được
// câu trả lời). Nay dùng reply_comment_id nếu có, nếu không thì mã comment_id đầu tiên của chính mục đó (mỗi mục một mã),
// kèm nhãn, tên và nội dung.
const ids=own('a[href*="comment_id="]').map(a=>{try{const u=new URL(a.href);return u.searchParams.get('reply_comment_id')||u.searchParams.get('comment_id')||''}catch{return ''}}).filter(Boolean);
let key=[ids[0]||'',label,nm,content,...attachments.map(item=>item.url)].join('|');if(seen.has(key))continue;seen.add(key);
const profileLink=own("a[href]").find(a=>txt(a)===nm);let personKey;if(profileLink){const u=new URL(profileLink.href);personKey=u.pathname==="/profile.php"?u.searchParams.get("id"):u.pathname.replace(/\/$/,"")||undefined}list.push({personKey,originalName:nm,name:(ownerKey&&personKey?personKey===ownerKey:nm===author)?'Tác giả':nm,text:content,depth:d,attachments})}
comments=list;rootCount=roots;
};
const commentLabel=/bình luận dưới tên|phản hồi bình luận|đáp lại phản hồi|comment by|reply by|reply to/i;
let stoppedEarly=false,last='',idle=0;
const filter=all(buttons,share?.card||root()).find(e=>inShareDiscussion(e)&&/^(phù hợp nhất|most relevant|mới nhất|newest)$/i.test(txt(e)));
if(filter){filter.click();await pause(350);let opt=all('[role=menuitem],[role=menuitemradio],[role=option],'+buttons).find(e=>vis(e)&&/^(tất cả bình luận|all comments)(?:\n|$)/i.test(txt(e)));if(opt)opt.click();else filter.click();await pause(350)}
const expander=/^(xem thêm|see more|(?:xem|view|see|show) (?:thêm |more |previous |all |tất cả )?(?:\d+ )?(?:bình luận|phản hồi|câu trả lời|replies|comments)(?: khác| trước| nữa| more)?|\d+ (?:phản hồi|câu trả lời|replies))$/i;
const moreRoots=/(?:bình luận|comments)/i;
for(let k=0;;k++){r=root();readComments(r);const full=Number.isFinite(limit)&&rootCount>=limit;
const commentScope=share?.card||((reel||photo)?document:r);
const canExpandComment=e=>{
 if(!inShareDiscussion(e))return false;
 const comment=e.closest(article);
 return !share||!comment||belongsToShare(comment,selector=>all(selector,comment).filter(link=>link.closest(article)===comment));
};
const textExpanders=globalThis.researchCaption.expanders(commentScope,true).filter(e=>canExpandComment(e)&&globalThis.researchCaption.isComment(e));
let clicks=[...new Set([...all(buttons,share?.card||r).filter(e=>canExpandComment(e)&&vis(e)&&expander.test(txt(e))),...textExpanders])];
// Đủ số comment gốc: không tải thêm comment gốc, nhưng vẫn mở phản hồi/"Xem thêm" của các comment đã lấy (nằm trước comment gốc bị cắt).
if(full)clicks=clicks.filter(e=>!moreRoots.test(txt(e))&&(!cutoff||(e.compareDocumentPosition(cutoff)&Node.DOCUMENT_POSITION_FOLLOWING)));
let sig=comments.length+'|'+clicks.map(txt).join('|');idle=sig===last?idle+1:0;last=sig;if(idle>=3){stoppedEarly=!!clicks.length;break}
if(!clicks.length){if(full)break;let lastComment=all(article,r).at(-1);lastComment?.scrollIntoView({block:'end'});await pause(600);if(k>40)break;continue}
clicks.slice(0,8).forEach(e=>e.click());await pause(650);if(share&&postIdentity(location.href)!==postIdentity(wrapperAtOpen))throw Error('Facebook đã chuyển khỏi lượt chia sẻ.');}
// Trang ảnh (/photo/?fbid=): caption nằm ở khung bên phải [role=complementary], NGOÀI [role=main], nên bản cũ không thấy
// caption và dùng bản xem trước đã bị cắt ở dòng thời gian ("…"). Đọc khối chữ đầu tiên của khung, bỏ dòng ngày đăng
// (Facebook chèn ký tự ẩn U+034F), số đếm ảnh "6/29" và bình luận; bấm "Xem thêm" trước nếu có.
const photoCaption=async()=>{const side=all('[role=complementary]').find(vis);if(!side)return null;
for(const b of globalThis.researchCaption.expanders(side).slice(0,2)){b.click();await pause(500)}
const blocks=all('div[dir="auto"],span[dir="auto"]',side).filter(e=>vis(e)&&!globalThis.researchCaption.isComment(e)&&!e.closest('a,time,button,[role=button],h1,h2,h3,h4,[role=heading]')&&!e.querySelector('h1,h2,h3,h4,[role=heading]')&&globalThis.researchCaption.expanderOnly(e));
const outer=blocks.filter(e=>!blocks.some(o=>o!==e&&o.contains(e)));
const el=outer.find(e=>{const t=txt(e);return t&&!/\u034f/.test(t)&&!/xem bài viết|view post|see post|^\d+\s*\/\s*\d+$|^\d{1,2} tháng \d/i.test(t)&&!globalThis.researchCaption.isNotice(t)});
return el?{text:globalThis.researchCaption.text(el),partial:globalThis.researchCaption.truncated(el),method:'photo-panel'}:null};
r=root();let capturedCaption=globalThis.researchCaption.choose(outerCaption(r,share),initialCaption);if(photo){const pc=await photoCaption();if(pc?.text)capturedCaption={...pc,fallback:false};}let body=capturedCaption.text;let head=r.querySelector('h2,h3,h4,[role=heading]');let author=(r.ariaLabel||'').replace(/^(bài viết của |post by |post from )/i,'');if(!author||author===r.ariaLabel)author=txt(head?.querySelector('a'))||txt(head);
let locationText=txt(head).match(/(?:đang ở|is at|đang tại)\s+(.+?)(?:[.\n]|$)/i)?.[1]||'';
let images=[],photoLinks=[],gallery='',more=false;if(!share)for(const a of all('a[href*="/photo"]',r)){if(globalThis.researchCaption.isComment(a))continue;let im=a.querySelector('img');if(im?.src&&!images.includes(im.src)){images.push(im.src);photoLinks.push(a.href);}if(!gallery&&/set=pcb[.%]/i.test(a.href))gallery=a.href;if(/\+\s*\d+/.test(txt(a)))more=true}
if(photo){let im=all('img[data-visualcompletion="media-vc-image"],[role=main] img').filter(e=>vis(e)&&e.naturalWidth>200).sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];if(im)images=[im.src]}
// 0.2.26.7: <video> trong bình luận (GIF, video người bình luận gửi) không phải media của bài. Bản cũ tính cả nó,
// nên bài ảnh có bình luận dạng GIF bị coi là bài video (Docs "yến 5": bài 13, 18).
const inComment=e=>globalThis.researchCaption.isComment(e)||Boolean(e.closest('[role=article][aria-label*="luận"],[role=article][aria-label*="comment"],[role=article][aria-label*="reply"]'));
const vs=(share?[]:all('video',r)).filter(e=>!inComment(e));const v=vs.find(vis)||vs[0]||(videoPage?all('video').find(vis):null);readComments(r);
if(!body&&!images.length&&!v&&!videoPage&&!share)throw Error('Không thấy nội dung. Kiểm tra bài trong tab Facebook (đăng nhập, quyền xem hoặc giao diện mới).');
// A permalink can expose the original file in its Open Graph metadata
// even when its HTML player uses a MediaSource blob.
const current = new URL(location.href);
const canonical = document.querySelector('meta[property="og:url"]')?.content;
const videoKey=u=>u.pathname.replace(/\/$/,'')+'|'+(u.searchParams.get('v')||u.searchParams.get('fbid')||u.searchParams.get('story_fbid')||'');
let ogVideo='',captionMeta=false;
// 0.2.22: Reel/video thường không có khối message như bài thường; bản cũ lấy nhầm chữ "Facebook" của giao diện.
// Khi DOM không có caption, dùng og:description của đúng trang này (og:url phải trùng link đang mở).
if(!body&&(reel||videoPage)&&canonical)try{if(videoKey(new URL(canonical))===videoKey(current)){const meta=String(document.querySelector('meta[property="og:description"]')?.content||document.querySelector('meta[name="description"]')?.content||'').trim();if(meta&&!/(?:on|trên) facebook|log ?in|đăng nhập|^(?:reels?|facebook|video)$/i.test(meta)){body=meta;captionMeta=true;}}}catch{}
if(canonical && (v||reel))try{
  if(videoKey(new URL(canonical))===videoKey(current)){
    ogVideo=all('meta[property="og:video:secure_url"],meta[property="og:video:url"],meta[property="og:video"]').map(m=>m.content).find(h=>{
      try{const u=new URL(h);return u.protocol==='https:'&&/(^|\.)(fbcdn\.net|fbsbx\.com|facebook\.com)$/.test(u.hostname)&&/\.mp4(?:$|\?)/i.test(u.href)}catch{return false}
    })||'';
  }
}catch{}
// Link riêng của TỪNG video trong vùng media của bài (không lấy trong bình luận). Ô video trong album có dạng
// /<uid>/videos/pcb.<album>/<mã video>; link bài viết (/posts/…) thì yt-dlp không đọc được khi chưa đăng nhập.
const videoLinks=[],videoIds=new Set();
const addVideo=h=>{try{
 const u=new URL(h,location.href);
 if(u.protocol!=='https:'||!/(^|\.)facebook\.com$/.test(u.hostname)||u.username||u.password||u.port)return;
 const id=(/^\/watch\/?$/.test(u.pathname)?u.searchParams.get('v'):null)
  ||u.pathname.match(/\/(?:videos|reels?)\/(?:pcb\.\d+\/)?(\d{6,})\/?$/)?.[1];
 if(!/^\d{6,}$/.test(id||'')||videoIds.has(id))return;
 videoIds.add(id);
 u.hash='';
 for(const k of [...u.searchParams.keys()])if(k!=='v')u.searchParams.delete(k);
 u.hostname='www.facebook.com';
 videoLinks.push(u.href);
}catch{}};
if(videoPage){
 addVideo(location.href);
}else{
 // Only accept album links tied to this post, or a unique link in the actual player.
 const albumId=current.searchParams.get('story_fbid')||current.pathname.match(/\/posts\/([^/]+)\/?$/)?.[1];
 const anchors=all('a[href]',r).filter(a=>!inComment(a));
 if(/^\d+$/.test(albumId||''))for(const a of anchors){
  if(new URL(a.href,location.href).pathname.includes('/videos/pcb.'+albumId+'/'))addVideo(a.href);
 }
 for(const player of vs){
  const direct=player.closest('a[href]');
  if(direct&&r.contains(direct)&&!inComment(direct)){addVideo(direct.href);continue;}
  const container=player.closest('[aria-label="Video player"],[data-video-id]');
  if(!container||!r.contains(container))continue;
  const links=anchors.filter(a=>container.contains(a)&&/\/(?:videos|reels?)\/|\/watch\/?\?v=/.test(a.getAttribute('href')||''));
  if(links.length===1)addVideo(links[0].href);
 }
}
// Caption lấy theo cách dự phòng (text-block) mà mở đầu bằng tên một người bình luận trong chính bài: nghi là lời trả lời
// bình luận (vd. "Duy Nguyễn tks bro"). Chỉ đánh dấu để người vận hành kiểm tra; caption đọc từ khối message giữ nguyên.
const lowerVi=v=>String(v||'').normalize('NFC').toLocaleLowerCase('vi').trim();
const captionSuspect=Boolean(body)&&!captionMeta&&capturedCaption.method==='text-block'&&comments.some(c=>c.originalName&&lowerVi(body).startsWith(lowerVi(c.originalName)+' '));
let authorURL=head?.querySelector('a[href]')?.href;try{let u=new URL(authorURL);if(!/(^|\.)facebook\.com$/.test(u.hostname)||!/^\/(?:profile\.php|people\/[^/]+\/\d+|[\w.-]+)\/?$/.test(u.pathname)||/^(?:\/(?:groups|reel|watch|photo.php|stories))$/.test(u.pathname))authorURL=null}catch{authorURL=null}
// 0.2.26.6: og:type="video.other" không phải bằng chứng bài là video. Bài ảnh phải có ít nhất
// một phần tử <video>, og:video hoặc URL Reel/video/watch thật mới được đánh dấu video.
const confirmedVideo=!share&&Boolean(v||ogVideo||videoPage);
// 0.2.27: giờ đăng gốc của bài, đọc từ dữ liệu Facebook nhúng trong trang (creation_time, hoặc backdated_time nếu bài đã lùi ngày).
// Chọn mốc nằm cạnh mã bài (pfbid / id trong link) hoặc UID chủ bài, để không lấy nhầm giờ của bình luận hay bài gợi ý.
const postedAt=(()=>{try{const s=[...document.scripts].map(e=>e.textContent).join('\n');const keys=new Map();const add=(v,w)=>{v=String(v||'');if(v.length>5&&!keys.has(v))keys.set(v,w)};
for(const h of [location.href,typeof canonical==='string'?canonical:'']){try{const u=new URL(h,location.origin);add(u.pathname.match(/pfbid\w+/)?.[0],3);for(const k of ['story_fbid','fbid','v'])add(u.searchParams.get(k),3);for(const m of u.pathname.matchAll(/\/(\d{8,})/g))add(m[1],3);}catch{}}
try{const a=new URL(authorURL,location.origin);add(a.searchParams.get('id'),1);}catch{}
let best=null;for(const m of s.matchAll(/"(creation_time|backdated_time)":(?:\{"time":)?(\d{9,11})/g)){const ctx=s.slice(Math.max(0,m.index-1500),m.index+300);let score=0;for(const [k,w] of keys)if(ctx.includes(k))score+=w;if(!score)continue;if(m[1]==='backdated_time')score+=0.5;if(!best||score>best.score)best={score,t:Number(m[2]),kind:m[1]};}
return best?{at:new Date(best.t*1000).toISOString(),kind:best.kind}:null}catch{return null}})();
return {postedAt:postedAt?.at||'',postedAtKind:postedAt?.kind||'',stoppedEarly:stoppedEarly||unexpandedComments>0,unexpandedComments,commentSourceUrl:share?.wrapperUrl||'',sharedOriginalUnavailable:Boolean(share?.originalUnavailable),sharedOriginalUrl:share?.originalUrl||'',body,captionEmptyCandidate:!body&&Boolean(images.length||confirmedVideo||share)&&Boolean(author)&&(capturedCaption.method==='missing'||capturedCaption.method==='share-wrapper')&&!document.querySelector('[role="progressbar"],[aria-busy="true"],input[name="pass"]')&&!(/login|checkpoint/.test(location.pathname)),captionPartial:captionMeta?false:(capturedCaption.partial||captionSuspect),captionMethod:captionMeta?'meta':captionSuspect?'nghi-tra-loi-binh-luan':capturedCaption.method,author,authorURL,location:locationText,images:share?[]:images,photoLinks:share?[]:photoLinks,comments,gallery:share?'':gallery,more:!share&&more,video:confirmedVideo,videoLinks:confirmedVideo?videoLinks:[],sourceKind:share?'share':reel||/\/reels?\//.test(canonical||'')?'reel':confirmedVideo?'video':'post',videoURL:share?'':[v?.currentSrc,v?.src,v?.querySelector('source')?.src,ogVideo].find(s=>/^https:/.test(s||''))||''}
}






