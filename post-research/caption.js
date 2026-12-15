// Keep original source text separate from labels generated for the selection list.
globalThis.researchCaption = (()=>{
 const normalize=s=>String(s||'').normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/\s+/g,' ').trim();
 const clean=s=>String(s||'').replace(/(?:\s|\u00a0)*(?:xem thêm|see more)\s*$/i,'').trim();
 // 0.2.26.9: khối caption của Facebook LUÔN chứa nút "Xem thêm" (khi thu gọn) hoặc "Ẩn bớt" (khi đã mở). Bản cũ loại mọi
 // khối có nút bên trong, nên loại luôn chính caption, rồi phải dùng bản xem trước bị cắt ở dòng thời gian (kết thúc "…").
 // Đó là lý do mọi bài "caption rút gọn" đều có dấu "…". Nay chỉ loại khối có nút THẬT (Thích, Bình luận…); text() đã bỏ chữ của nút.
 const expanderOnly=e=>[...e.querySelectorAll('button,[role="button"]')].every(b=>/^(?:xem thêm|see more|ẩn bớt|see less|thu gọn|show less)$/i.test(normalize(b.innerText||b.textContent)));
 const comment=e=>{for(let p=e;p;p=p.parentElement){if(p.matches?.('[data-commentid],[data-comment-id]'))return true;if(p.matches?.('article,[role="article"]')&&/^(?:bình luận(?:\s|$)|phản hồi|đáp lại|comment(?:\s|$)|reply|replied)|\s(?:đáp lại phản hồi của|replied to)\s/i.test(p.getAttribute('aria-label')||''))return true;}return false;};
 const expandLabel=/^(?:xem thêm|see more|show more)(?:\s+(?:nội dung|bài viết|of (?:the |this )?post))?$/i;
 const expanders=(e,includeComments=false)=>[...e.querySelectorAll('button,[role="button"],[role="link"],a')].filter(node=>
  expandLabel.test(normalize(node.getAttribute('aria-label')||node.innerText||node.textContent))&&
  (includeComments||!comment(node))&&node.getClientRects().length);
 const truncated=e=>expanders(e).length>0||/(?:…|\.{3})\s*(?:xem thêm|see more|show more)\s*$/i.test(e.innerText||'');
 const commentBadge=/^(?:tác giả|của tác giả|author|by the author|top fan|fan cứng|người theo dõi|follower)$/i;
 function profileMention(link){
  if(link.matches('[data-mention],[data-lexical-mention],a[rel~="mention"]'))return true;
  try{
   const u=new URL(link.getAttribute('href'),location.href);
   return /(^|\.)facebook\.com$/i.test(u.hostname)&&(
    (u.pathname==='/profile.php'&&u.searchParams.has('id'))||
    /^\/(?:people\/[^/]+\/\d+|user\/\d+|[\w.-]+)\/?$/.test(u.pathname)&&
    !/^\/(?:watch|reels?|photo(?:\.php)?|groups|share|stories|events|marketplace|l\.php|profile\.php)\/?$/i.test(u.pathname));
  }catch{return false;}
 }
 function text(element,commentBody=false){
  if(!element)return '';const clone=element.cloneNode(true);
  for(const e of clone.querySelectorAll('button,[role="button"],[role="menu"],[contenteditable="true"],script,style'))e.remove();
  for(const link of clone.querySelectorAll('a,[role="link"]')){
   const label=normalize(link.getAttribute('aria-label')||link.textContent);
   if(expandLabel.test(label)||/^(?:ẩn bớt|thu gọn|see less|show less)$/i.test(label)||(commentBody&&profileMention(link)))link.remove();
  }
  if(commentBody)for(const badge of clone.querySelectorAll('[aria-label],span,div')){
   if(commentBadge.test(normalize(badge.getAttribute('aria-label')||(!badge.children.length&&badge.textContent)||'')))badge.remove();
  }
  for(const image of clone.querySelectorAll('img'))image.replaceWith(!commentBody||/^\p{Extended_Pictographic}[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f]*$/u.test(image.alt)?image.alt||'':'');
  const walk=node=>{if(node.nodeType===3)return node.nodeValue;if(node.nodeType!==1)return '';if(node.tagName==='BR')return '\n';const value=[...node.childNodes].map(walk).join('');return /^(DIV|P|LI)$/.test(node.tagName)?value+'\n':value;};
  return clean(walk(clone).replace(/\n{3,}/g,'\n\n'));
 }
 function read(scope,expand=false){
  const postKey=raw=>{try{const u=new URL(raw,location.href);const id=u.searchParams.get('story_fbid')||u.searchParams.get('v')||u.searchParams.get('fbid')||u.pathname.match(/\/(?:posts|reels?|videos)\/([^/]+)/)?.[1];return id?'post:'+id:u.origin+u.pathname.replace(/\/$/,'');}catch{return '';}};
  const articles=[...scope.querySelectorAll('article,[role="article"]')].filter(e=>!comment(e));
  const matching=articles.filter(e=>[...e.querySelectorAll('a[href]')].some(a=>postKey(a.href)===postKey(location.href)));
  if(matching.length===1)scope=matching[0];else if(articles.length===1)scope=articles[0];
  const ambiguous=articles.length>1&&matching.length!==1;
  const visible=e=>!!e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
  const blocked=e=>comment(e)||!!e.closest('button,[role="button"],h1,h2,h3,h4,h5,h6,[role="heading"],[role="navigation"],[role="menu"],[contenteditable="true"]');
  const explicit=[...scope.querySelectorAll('[data-ad-preview="message"],[data-ad-comet-preview="message"],[data-ad-rendering-role="story_message"],[data-testid="post_message"]')].filter(e=>visible(e)&&!blocked(e)&&(!ambiguous||!e.closest('article,[role="article"]')));
  const capture=(e,method)=>({text:text(e),partial:truncated(e),method,element:e});
  const finish=({element,...value})=>{
   if(expand&&value.partial){
    const buttons=expanders(element);
    if(buttons.length===1)buttons[0].click();
   }
   return value;
  };
  const candidates=explicit.map(e=>capture(e,'message')).filter(c=>c.text);
  if(candidates.length){const longest=candidates.sort((a,b)=>b.text.length-a.text.length)[0];return finish(longest);}
  if(ambiguous)return {text:'',partial:false,method:'ambiguous'};
  // A real post may be an article. Exclude comment articles, not every article.
  const author=[...scope.querySelectorAll('h2 a,h3 a,h4 a,[role="heading"] a')].map(e=>normalize(e.innerText));
  // 0.2.22: chữ giao diện Facebook (logo, nhãn Reel, nhãn tác giả của bình luận) không phải caption.
  const controls=/^(?:facebook|reels?|thước phim|videos?|watch|của tác giả|ảnh của tác giả|âm thanh gốc|original audio|xem thêm|see more|like|thích|comment|bình luận|share|chia sẻ|reply|phản hồi|send|gửi|follow|theo dõi|following|đang theo dõi|tác giả|author|see translation|xem bản dịch|most relevant|phù hợp nhất|all comments|tất cả bình luận|\d+(?:[.,]\d+)?\s*(?:bình luận|comments?|shares?|lượt chia sẻ|reactions?|lượt thích|giờ|phút|ngày|hours?|minutes?|days?|h|m|d)|public|công khai|friends|bạn bè)$/i;
  const fallback=[...scope.querySelectorAll('div[dir="auto"],span[dir="auto"]')].filter(e=>visible(e)&&!blocked(e)&&!e.closest('a,time')&&!e.querySelector('h1,h2,h3,h4,[role="heading"],[contenteditable="true"]')&&expanderOnly(e));
  const outer=fallback.filter(e=>!fallback.some(other=>other!==e&&other.contains(e)));
  const values=outer.map(e=>capture(e,'text-block')).filter(c=>c.text&&!controls.test(normalize(c.text))&&!author.includes(normalize(c.text)));
  // The first non-control text block precedes reactions/comments, including short captions/emoji.
  return values.length?finish(values[0]):{text:'',partial:false,method:'missing'};
 }
 // 3.8.8: chữ giao diện của trang ảnh ("Ảnh này nằm trong/thuộc một bài viết", "This photo is from a post"...) KHÔNG phải caption.
 const uiNotice=/^(?:ảnh này|this photo)\s(?:is\s|was\s)?(?:from|in|part of|nằm trong|thuộc|có trong)\s(?:một|a|the)\s(?:bài viết|post)[.!]?$/i;
 const isNotice=s=>uiNotice.test(normalize(s));
 function choose(detail,preview){
  if(typeof detail==='string'?isNotice(detail):isNotice(detail?.text))detail=null;
  if(typeof preview==='string'?isNotice(preview):isNotice(preview?.text))preview=null;
  const a=typeof detail==='string'?{text:clean(detail),partial:false}:detail||{text:''};
  const b=typeof preview==='string'?{text:clean(preview),partial:false}:preview||{text:''};
  if(!a.text)return {...b,fallback:Boolean(b.text)};if(!b.text)return {...a,fallback:false};
  const x=normalize(a.text),y=normalize(b.text);
  if(x===y)return {...(a.partial&&!b.partial?b:a),fallback:false};
  if(y.startsWith(x.replace(/(?:…|\.{3})\s*$/,''))&&y.length>x.length&&(!b.partial||a.partial))return {...b,fallback:true};
  return {...a,fallback:false}; // Never concatenate two differing candidates or AI-generated titles.
 }
 return {text,read,choose,isNotice,normalize,clean,isComment:comment,expanderOnly,truncated,expanders};
})();
