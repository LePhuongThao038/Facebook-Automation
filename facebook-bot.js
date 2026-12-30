// Runs only in the selected Facebook tab. No Facebook private APIs, tokens or cookies.
export async function facebookBot(action,payload={}){
 const botClick=el=>{
  const guard=globalThis.__deskTabGesture;
  if(guard&&payload.jobId)guard.actionAt=Date.now();
  el.click();
 };
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 // 3.8.7: Facebook vẽ emoji thành <img alt>, nên innerText của bài đã đăng thiếu emoji. So khớp sau khi bỏ emoji và khoảng trắng ở cả hai phía.
 const flat=s=>String(s||'').normalize('NFKC').replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{1F1E6}-\u{1F1FF}\u200d\u20e3]/gu,'').replace(/[\s\u200b-\u200f\u034f\ufe0e\ufe0f]/gu,'').toLowerCase();
 const norm=s=>String(s||'').normalize('NFKC').replace(/[\u200b-\u200f\u034f]/g,'').replace(/\s+/g,' ').trim().toLowerCase();
 // 3.8.6: không loại phần tử theo opacity. Tab nền/cửa sổ bị che làm Chrome dừng animation,
 // hộp soạn có thể kẹt ở opacity 0 dù đã dựng xong và thao tác được.
 const visible=e=>!!(e&&e.isConnected&&!e.closest('[hidden],[inert],[aria-hidden="true"]')&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden');
 const label=e=>{
  const ids=(e.getAttribute('aria-labelledby')||'').trim().split(/\s+/).filter(Boolean);
  const linked=ids.map(id=>document.getElementById(id)?.textContent||'').join(' ').trim();
  return String(e.getAttribute('aria-label')||linked||e.getAttribute('title')||e.innerText||e.value||'').normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\u034f]/g,'').replace(/\s+/g,' ').trim();
 };
 const all=(sel,root=document)=>[...root.querySelectorAll(sel)].filter(visible);
 const buttons=(root=document)=>all('button,[role="button"],input[type="submit"],input[type="button"]',root);
 const find=(patterns,root=document)=>{const matches=buttons(root).filter(e=>patterns.some(p=>p.test(label(e))));if(matches.length!==1)throw Error('Không xác định duy nhất nút: '+patterns.map(String).join(' / '));return matches[0];};
 const wait=async(fn,timeout=15000)=>{const start=Date.now();while(Date.now()-start<timeout){const r=fn();if(r)return r;await sleep(150);}throw Error('Facebook phản hồi quá chậm hoặc giao diện không khớp.');};
 const inputValue=(e,value)=>{e.focus();if(e.isContentEditable){const range=document.createRange();range.selectNodeContents(e);const s=getSelection();s.removeAllRanges();s.addRange(range);if(!document.execCommand('insertText',false,value))throw Error('Không điền được nội dung.');}else{const proto=e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}};
 const draftEditors=root=>{
  const editable=all('[contenteditable="true"]',root).filter(e=>!e.closest('[role="combobox"],[role="search"]'));
  const named=editable.filter(e=>e.matches('[role="textbox"],[data-lexical-editor="true"]'));
  return named.length?named:editable;
 };
 const composerCandidates=()=>{
  const found=all('[role="dialog"],dialog').filter(e=>/create (?:a )?post|tạo bài viết|tạo bài đăng|创建帖子|创建贴文|建立貼文|发帖|發帖/i.test(label(e)+' '+e.innerText)&&draftEditors(e).length===1);
  return found.filter(e=>!found.some(other=>other!==e&&e.contains(other)));
 };
 const composer=()=>{const finalReview=globalThis.__deskReviewComposer;if(finalReview?.reelUploadProofId&&finalReview.jobId===payload.jobId&&finalReview.token===payload.token&&hasReelUploadProof()&&finalReview.reelUploadProofId===globalThis.__deskMediaProof.id&&visible(finalReview.root)&&isReelSettings(finalReview.root))return finalReview.root;const found=composerCandidates();if(found.length===1)return found[0];if(found.length)return null;const review=globalThis.__deskReviewComposer;return review?.jobId===payload.jobId&&review.token===payload.token&&visible(review.root)?review.root:null;};
 // 3.8.7: recognize the Vietnamese Reel review controls within the verified composer.
 const reelFinalName=e=>/^(?:share reel|share|chia sẻ thước phim|chia sẻ reel|chia sẻ|分享短视频|分享快拍|分享|发表|發佈)$/i.test(label(e));
 const publishName=e=>/^(?:post|publish|post now|publish now|publish reel|post reel|发布快拍|发布短视频|发布\s*Reels?|发布帖子|公开发布|发布贴文|發佈貼文|發表貼文|发布|發布|發佈|发表|發表|发帖|發帖|đăng reel|đăng thước phim|đăng|đăng bài|đăng bài viết|đăng ngay|đăng bây giờ)$/i.test(label(e));
 const disabled=e=>!!(e.disabled||e.matches(':disabled')||e.closest('[aria-disabled="true"],[inert],[aria-busy="true"]')||e.closest('fieldset[disabled]')||getComputedStyle(e).pointerEvents==='none');
 // 3.8.6: "bị che" chỉ được kết luận bằng hit-test ngay tại nút Đăng. Bản cũ coi mọi hộp
 // thoại khác giao với vùng soạn (chat Messenger, popover nằm dưới lớp phủ) là đang che,
 // nên báo blocking-dialog ở hầu hết lượt chạy dù nút bấm được.
 const coveredBy=b=>{
  let r=b.getBoundingClientRect();
  if(!r.width||!r.height)return 'nút không có kích thước';
  if(r.top<0||r.left<0||r.bottom>innerHeight||r.right>innerWidth){b.scrollIntoView({block:'center',inline:'nearest'});r=b.getBoundingClientRect();}
  const x=Math.min(Math.max(r.left+r.width/2,0),innerWidth-1),y=Math.min(Math.max(r.top+r.height/2,0),innerHeight-1);
  const hit=document.elementFromPoint(x,y);
  if(!hit)return 'nút nằm ngoài khung nhìn';
  if(hit===b||b.contains(hit)||hit.contains(b))return '';
  const layer=hit.closest('[role="dialog"],dialog,[role="menu"],[role="listbox"],[role="tooltip"]');
  return (layer?(layer.getAttribute('role')||layer.tagName)+': '+(label(layer)||layer.innerText||'').slice(0,60):hit.tagName+(hit.getAttribute('aria-label')?' '+hit.getAttribute('aria-label').slice(0,40):'')).replace(/\s+/g,' ');
 };
 const publishSnapshot=root=>{
  if(!root)return {status:composerCandidates().length>1?'ambiguous-composer':'missing-composer',candidates:[]};
  const matches=publishControls(root,globalThis.__deskReviewComposer?.root===root);
  const unique=matches.filter(e=>!matches.some(other=>other!==e&&e.contains(other)));
  const enabled=unique.filter(e=>!disabled(e));
  let cover='';if(enabled.length===1)cover=coveredBy(enabled[0]);
  const status=enabled.length>1?'ambiguous-button':enabled.length===1?(cover?'blocking-dialog':'ready'):unique.length?'disabled-button':'missing-button';
  return {status,button:status==='ready'?enabled[0]:null,candidates:unique.map(e=>({label:label(e).slice(0,100),tag:e.tagName,disabled:disabled(e)})),blockingDialogs:cover?1:0,cover};
 };
 const publishDiagnostic=()=>{try{const root=composer(),snapshot=publishSnapshot(root);return {stage:action,status:snapshot.status,cover:snapshot.cover||'',visibility:document.visibilityState,language:document.documentElement.lang||'',platform:navigator.platform,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},composerCount:composerCandidates().length,candidates:snapshot.candidates,visibleButtons:root?buttons(root).map(e=>label(e).slice(0,100)).filter(Boolean).slice(0,20):[],blockingDialogs:snapshot.blockingDialogs||0};}catch{return {stage:action,status:'diagnostic-unavailable',visibility:document.visibilityState};}};

 const audienceLabels=e=>[label(e),e.getAttribute('title')||'',e.innerText||''].map(norm).filter(Boolean);
 const audienceButtons=root=>root?buttons(root).filter(e=>e.closest('[role="dialog"],dialog')===root&&!e.closest('[contenteditable="true"]')&&audienceLabels(e).some(value=>!/(?:tag|gắn thẻ|bình luận|comment|story|tin của bạn)/i.test(value)&&(/^(?:public|friends(?: except.*)?|only me|specific friends|custom|công khai|bạn bè(?: ngoại trừ.*)?|chỉ mình tôi|bạn bè cụ thể|tùy chỉnh)$/i.test(value)||/^(?:select |edit |change |chọn |chỉnh sửa )?(?:post audience|audience|privacy|đối tượng|quyền riêng tư)/i.test(value)))):[];
 const audienceValue=value=>value
  .replace(/^(?:edit privacy\.\s*sharing with|chỉnh sửa quyền riêng tư\.\s*đang chia sẻ với)\s+/i,'')
  .replace(/\.$/,'').trim();
 const audienceState=()=>{
  const root=composer();if(!root)return {mode:'unknown',label:'Không thấy hộp soạn'};
  const controls=audienceButtons(root);if(controls.length!==1)return {mode:'unknown',label:'Có '+controls.length+' nút đối tượng phù hợp'};
  const names=audienceLabels(controls[0]).map(audienceValue);const publicLabel=names.find(value=>/^(?:public|công khai|公开)$|^(?:post audience|audience|đối tượng(?: của bài viết)?|quyền riêng tư)\s*[:：·-]?\s*(?:public|công khai|公开)$/i.test(value));
  const nonPublic=names.some(value=>/^(?:(?:your )?friends(?: except.*)?|only me|specific friends|custom|bạn bè(?: của bạn| ngoại trừ.*)?|chỉ mình tôi|bạn bè cụ thể|tùy chỉnh)$/i.test(value));
  return {mode:publicLabel&&!nonPublic?'public':'other',label:label(controls[0]),button:controls[0]};
 };
 const checkAudiencePolicy=()=>{
  if(payload.audience==='default')return {jobId:payload.jobId,token:payload.token,mode:'default'};
  const state=audienceState(),proof=globalThis.__deskPublicAudience;
  if(state.mode!=='public'||proof?.jobId!==payload.jobId||proof?.token!==payload.token)throw Error('Chưa xác nhận Công khai/Public cho đúng bài. Đối tượng hiện tại: '+state.label);
  return {jobId:payload.jobId,token:payload.token,mode:'public',label:state.label};
 };
 const ensurePublicAudience=async()=>{
  cancel();const current=audienceState();
  if(current.mode!=='public'){
   delete globalThis.__deskPublicAudience;
   throw Error('Chưa xác nhận Công khai/Public: '+current.label+'. Hãy tự đặt đối tượng bài viết thành Công khai rồi chạy lại. FB Desk không tự đổi quyền riêng tư.');
  }
  globalThis.__deskPublicAudience={jobId:payload.jobId,token:payload.token,mode:'public'};
  return {ok:true,audience:'public',label:current.label};
 };
 const publishError=snapshot=>({ 'missing-composer':'Chưa xác định được hộp soạn đang hoạt động.', 'ambiguous-composer':'Có nhiều hộp soạn đang mở; chưa xác định được đúng bài.', 'missing-button':'Chưa thấy nút Post/Đăng trong đúng hộp soạn.', 'ambiguous-button':'Có nhiều nút Post/Đăng đang hoạt động trong hộp soạn.', 'disabled-button':'Đã tìm thấy nút Post/Đăng nhưng Facebook còn khóa nút.', 'blocking-dialog':'Có hộp thoại khác đang che bước đăng.' }[snapshot.status]||'Nút đăng chưa sẵn sàng.');
 const waitPublish=async(timeout=20000)=>{const start=Date.now();let snapshot;do{cancel();snapshot=publishSnapshot(composer());if(snapshot.status==='ready')return snapshot.button;if(snapshot.status==='ambiguous-button'||snapshot.status==='ambiguous-composer')break;await sleep(300);}while(Date.now()-start<timeout);throw Error(publishError(snapshot)+(snapshot.cover?' Lớp che: '+snapshot.cover+'.':'')+' Nhãn thấy: '+(snapshot.candidates.map(e=>e.label+(e.disabled?' [khóa]':'')).join(' / ')||'không có'));};
 const captionMatches=()=>{const root=composer();if(!root)return false;const edits=draftEditors(root);if(edits.length===1)return matches(edits[0],payload.text);const review=globalThis.__deskReviewComposer,proof=globalThis.__deskMediaProof;return review?.root===root&&review.text===norm(payload.text)&&(!norm(payload.text)||norm(root.innerText).includes(norm(payload.text))||(isReelSettings(root)&&review.reelUploadProofId===proof?.id&&proof?.captionVerified===norm(payload.text)));};
 const isReelSettings=dialog=>{
  if(!dialog)return false;
  const headings=norm(dialog.innerText);
  const scheduling=/scheduling options|tùy chọn lên lịch|定时发布选项|排程選項|排期选项|安排发布时间|定时发布|发布选项/.test(headings);
  const story=/share to story|chia sẻ lên tin|分享到快拍|分享到限时动态|分享到动态|分享到限時動態|分享到限時動態中/.test(headings);
  const collaboration=/tag and collaborate|gắn thẻ và cộng tác|标记和协作|标记与协作|标记并协作|标记和合作|標註與協作|標註和協作/.test(headings);
  const title=/^(?:reel details|reel settings|new reel|chi tiết thước phim|cài đặt thước phim|thước phim mới|chi tiết reel|cài đặt reel|reel mới|短视频详情|短视频设置|短片設定|短影片設定|快拍详情)$/i;
  const reelTitle=title.test(label(dialog))||
   all('h1,h2,[role="heading"]',dialog).some(heading=>title.test(norm(heading.textContent)));
  const save=buttons(dialog).some(button=>/^(?:save|lưu|保存|儲存)$/i.test(label(button)));
  return (scheduling&&story&&collaboration)||(save&&scheduling&&(story||collaboration))||
   (reelTitle&&save&&(story||collaboration||/your reel is safe to publish/.test(headings)));
 };
 const hasReelUploadProof=()=>{
  const proof=globalThis.__deskMediaProof;
  return payload.expectedMedia?.length===1&&payload.expectedMedia[0]==='video'&&
   proof?.jobId===payload.jobId&&proof?.token===payload.token&&
   proof?.expected?.length===1&&proof.expected[0]==='video';
 };
 const publishControls=(root,reelTransition)=>{
  if(!reelTransition||!hasReelUploadProof()||!isReelSettings(root))return buttons(root).filter(publishName);
  return all('button,[role="button"],input[type="submit"],input[type="button"],[tabindex="0"],[role="link"]',root)
   .filter(e=>e.closest('[role="dialog"],dialog')===root&&!e.closest('[contenteditable="true"]')&&
    (publishName(e)||reelFinalName(e)||/^(?:post|publish|post reel|publish reel|发布|發佈|發帖|đăng|đăng reel)$/i.test(norm(e.innerText))));
 };
 const isReelEdit=dialog=>{
  const title=/^(?:edit reel|编辑短视频|編輯短片|編輯短影片|编辑快拍|编辑\s*Reels?|編輯\s*Reels?|chỉnh sửa thước phim|chỉnh sửa reel)$/i;
  if(title.test(label(dialog))||all('h1,h2,[role="heading"]',dialog).some(heading=>title.test(heading.textContent.trim())))return true;
  const body=norm(dialog.innerText);
  return /\bedit reel\b/.test(body)&&/trim video/.test(body)&&/closed captions/.test(body);
 };
 const advanceEditReel=async()=>{
  const expected=payload.expectedMedia;
  const proof=globalThis.__deskMediaProof;
  if(expected?.length!==1||expected[0]!=='video'||!proof||proof.jobId!==payload.jobId||
     proof.token!==payload.token||JSON.stringify(proof.expected)!==JSON.stringify(expected))return;
  const edits=all('[role="dialog"],dialog').filter(isReelEdit);
  if(edits.length!==1)return;
  const edit=edits[0];
  cancel();await checkActor();cancel();
  const next=await wait(()=>{
   cancel();
   if(!visible(edit)||!isReelEdit(edit))throw Error('Màn Edit reel đã thay đổi trước khi bấm Next.');
   const buttonsNext=buttons(edit).filter(b=>/^(?:next|下一步|继续|繼續|tiếp|tiếp theo|tiếp tục)$/i.test(label(b))&&!disabled(b));
   const unique=buttonsNext.filter(b=>!buttonsNext.some(other=>other!==b&&b.contains(other)));
   if(unique.length===1&&!coveredBy(unique[0]))return unique[0];
  },15000);
  botClick(next);
  await wait(()=>{
   cancel();
   const roots=all('[role="dialog"],dialog').filter(dialog=>!isReelEdit(dialog)&&
    (/(?:reel details|reel settings|publish reel|share reel|new reel|短视频详情|快拍详情|Reels?\s*详情|短视频设置|Reels?\s*设置|创建短视频|发布短视频|创建帖子|帖子设置|create (?:a )?post|post settings|review post|thước phim|tạo bài viết)/i.test(label(dialog))||isReelSettings(dialog))&&
    publishControls(dialog,true).length>0);
   const unique=roots.filter(dialog=>!roots.some(other=>other!==dialog&&dialog.contains(other)));
   if(unique.length!==1)return false;
   globalThis.__deskReviewComposer={jobId:payload.jobId,token:payload.token,text:norm(payload.text),root:unique[0],reelUploadProofId:proof.id};
   return true;
  },20000);
 };
 const advancePublish=async()=>{
  const root=composer();if(!root)throw Error(publishError(publishSnapshot(root)));
  if(publishSnapshot(root).candidates.length)return;
  const next=buttons(root).filter(e=>/^(?:next|下一步|继续|繼續|tiếp|tiếp theo|tiếp tục)$/i.test(label(e))&&!disabled(e));
  if(next.length!==1)return;
  assertMedia();if(!captionMatches())throw Error('Nội dung chưa khớp trước bước Tiếp theo.');cancel();await checkActor();cancel();
  const session={jobId:payload.jobId,token:payload.token,text:norm(payload.text)};
  const reelProof=payload.expectedMedia?.length===1&&payload.expectedMedia[0]==="video"?globalThis.__deskMediaProof:null;
  globalThis.__deskReviewComposer=null;botClick(next[0]);
  const outcome=await wait(()=>{
   cancel();
   if(payload.expectedMedia?.length===1&&payload.expectedMedia[0]==='video'&&
      all('[role="dialog"],dialog').some(isReelEdit))return 'edit-reel';
   const roots=all('[role="dialog"],dialog').filter(e=>{
    if(reelProof&&isReelSettings(e))return publishControls(e,true).length>0;
    return /post settings|review post|cài đặt bài viết|xem lại bài viết|create (?:a )?post|tạo bài viết|创建帖子|帖子设置|贴文设置|貼文設定|预览帖子|预览贴文|貼文預覽/i.test(label(e)+' '+e.innerText)&&
     buttons(e).some(publishName)&&(!session.text||norm(e.innerText).includes(session.text.slice(0,80)));
   });
   const unique=roots.filter(e=>!roots.some(other=>other!==e&&e.contains(other)));if(unique.length!==1)return;
   globalThis.__deskReviewComposer={...session,root:unique[0],reelUploadProofId:isReelSettings(unique[0])?reelProof?.id:null};return 'review';
  },20000);
  if(outcome==='edit-reel')await advanceEditReel();
  // Màn Tiếp theo vẫn phải còn đủ media (đếm lại, không so URL ảnh).
  assertMedia();
 };
 // 3.8.6: đếm media bằng ảnh/video xem trước MỚI xuất hiện trong hộp soạn (+N của album),
 // không bắt nút xóa phải khớp từng ảnh và không so URL ảnh (Facebook đổi blob: -> CDN sau khi tải).
 const mediaState=expected=>{
  const root=composer();if(!root)return {ready:false,count:0,images:0,videos:0,reason:'Hộp soạn đã đóng.'};
  const before=new Set(globalThis.__deskUploadBaseline||[]);
  const previews=all('img,video',root).filter(e=>{
   const src=e.currentSrc||e.src||e.poster||'';if(e.closest('[contenteditable="true"]'))return false;
   if(e.tagName==='IMG'&&(!src||before.has(src)))return false;
   if(e.tagName==='IMG'&&(e.complete===false||e.naturalWidth<32))return false;
   const r=e.getBoundingClientRect();return r.width>=48&&r.height>=48;
  });
  const videos=previews.filter(e=>e.tagName==='VIDEO').length;
  // Ảnh bìa của video (img nằm cùng khung với thẻ video) không tính thêm.
  // 3.8.6.3: Facebook vẽ 1 ảnh 2 lần (nền mờ + ảnh chính, cùng src) nên đếm theo src khác nhau.
  const imageEls=previews.filter(e=>e.tagName==='IMG'&&!previews.some(v=>v.tagName==='VIDEO'&&v.parentElement&&v.parentElement.parentElement?.contains(e)));
  const images=new Set(imageEls.map(e=>e.currentSrc||e.src)).size;
  // "+N" chỉ tính khi nhãn nằm đè lên một ảnh xem trước (tránh "+4" ở chỗ khác trong hộp soạn).
  const overlaps=(a,b)=>{const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return x.width>0&&x.left<y.right&&x.right>y.left&&x.top<y.bottom&&x.bottom>y.top;};
  let extra=0;for(const e of all('span,div',root))if(!e.children.length){const m=(e.innerText||'').trim().match(/^\+\s?(\d{1,3})$/);if(m&&imageEls.some(img=>overlaps(e,img)))extra=Math.max(extra,Number(m[1]));}
  const albumLabel=Math.max(0,...[...[root,...all('[aria-label]',root)].map(e=>e.getAttribute('aria-label')||''),...buttons(root).map(label)].map(text=>{const m=String(text).match(/(?:^|\s)(\d{1,3})\s*(?:photos|images|ảnh)(?:\s|$)|(?:ảnh\/video|photo\/video|photos\/videos)[,:]?\s*(?:đã thêm|added)\s*(\d{1,3})|^(?:edit all|chỉnh sửa tất cả|sửa tất cả)\s*\(?(\d{1,3})\)?/i);return m?Number(m[1]||m[2]||m[3]):0;}));
  // Ô cuối mang nhãn "+N" đã nằm trong N (log thật: 5 ô + "+2" = 6 ảnh, 5 ô + "+6" = 10 ảnh).
  const total=Math.max(images+videos+(extra?extra-1:0),albumLabel);
  const loading=Boolean(all('[role="progressbar"]',root).length||/uploading|đang tải lên|processing video|đang xử lý video|正在上传|正在处理视频/i.test(root.innerText));
  const error=all('[role="alert"]',root).some(e=>/failed|error|không thể|lỗi|失败|出错|无法/i.test(e.innerText));
  const wantedImages=expected.filter(t=>t==='image').length,wantedVideos=expected.filter(t=>t==='video').length;
  // Chỉ tải lên đúng số tệp của bài, nên thấy NHIỀU hơn là do Facebook vẽ trùng; thấy ÍT hơn mới là thiếu.
  const review=globalThis.__deskReviewComposer,proof=globalThis.__deskMediaProof;
  const reelSettingsWithoutPreview=total===0&&expected.length===1&&wantedVideos===1&&
   review?.root===root&&review.jobId===payload.jobId&&review.token===payload.token&&
   Boolean(review.reelUploadProofId)&&review.reelUploadProofId===proof?.id&&isReelSettings(root);
  const ready=!loading&&!error&&!/remove (?:the )?video|video removed|đã gỡ video/i.test(
   all('[role="alert"],[role="status"]',root).map(e=>e.innerText).join(' '))&&
   (reelSettingsWithoutPreview||total>=expected.length&&(expected.length>0||total===0));
  return {ready,count:ready?expected.length:total,images:ready?wantedImages:images,videos:ready?wantedVideos:videos,total,reason:`cần ${wantedImages} ảnh/${wantedVideos} video; thấy ${images} ảnh/${videos} video${extra?' +'+extra:''}${albumLabel?'; nhãn album '+albumLabel:''}; đang tải=${loading}; lỗi=${error}`};
 };
 const assertMedia=()=>{
  if(!Array.isArray(payload.expectedMedia)||payload.expectedMedia.some(t=>!['image','video'].includes(t)))throw Error('Dừng an toàn: thiếu khai báo media của bài.');
  const expected=payload.expectedMedia,proof=globalThis.__deskMediaProof;
  if(expected.length&&(!proof||proof.jobId!==payload.jobId||proof.token!==payload.token||JSON.stringify(proof.expected)!==JSON.stringify(expected)))throw Error('Dừng an toàn: chưa có bằng chứng tải đủ media của lượt này.');
  const live=mediaState(expected);
  if(!live.ready)throw Error('Dừng an toàn: media chưa đủ hoặc đang tải trước khi đăng ['+live.reason+']. Không đăng riêng caption.');
  return {jobId:payload.jobId,token:payload.token,count:live.count,images:live.images,videos:live.videos,proofId:expected.length?proof.id:''};
 };
 const editor=()=>{const root=composer();if(!root)throw Error('Không thấy hộp tạo bài.');const es=draftEditors(root);if(es.length!==1)throw Error('Có nhiều ô soạn, cần kiểm tra.');return es[0];};
 const editorText=el=>{
  const read=node=>{
   if(node.nodeType===3)return node.nodeValue;
   if(node.tagName==='IMG')return node.alt||'';
   if(node.tagName==='BR')return '\n';
   const value=Array.from(node.childNodes,read).join('');
   return ['P','DIV','LI'].includes(node.tagName)?value+'\n':value;
  };
  return read(el).trimEnd();
 };
 const matches=(el,text)=>[editorText(el),el.innerText].some(value=>norm(value)===norm(text));
 const fillText=async(el,text)=>{
  el.focus();
  const dt=new DataTransfer();dt.setData('text/plain',text);
  const ev=new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true});
  el.dispatchEvent(ev);
  if(!matches(el,text))await sleep(350);
  if(!matches(el,text)){
   if(!el.isConnected)throw Error('Ô soạn đã thay đổi. Mở lại bài.');
   const range=document.createRange();range.selectNodeContents(el);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);document.execCommand('delete');el.focus();
   for(const [i,line] of text.replace(/\r\n?/g,'\n').split('\n').entries()){
    if(i)document.execCommand('insertParagraph');
    if(line)document.execCommand('insertText',false,line);
   }
  }
  await wait(()=>matches(el,text),4500).catch(()=>{throw Error('Nội dung trong ô soạn chưa khớp sau khi điền ('+editorText(el).length+'/'+text.length+' ký tự).');});
 };
 const canonical=value=>{try{const u=new URL(value,location.origin);if(u.hostname!=='www.facebook.com')return '';if(u.searchParams.get('story_fbid')&&u.searchParams.get('id'))return `${u.origin}/permalink.php?story_fbid=${u.searchParams.get('story_fbid')}&id=${u.searchParams.get('id')}`;if(/\/(posts|videos|reel)\/[\w.-]+/.test(u.pathname))return u.origin+u.pathname.replace(/\/+$/,'');if(/^\/(photo.php|photo\/?|permalink.php)$/.test(u.pathname)&&u.searchParams.get('fbid'))return u.origin+'/photo.php?fbid='+u.searchParams.get('fbid');return '';}catch{return '';}};
 const profile=value=>{try{const u=new URL(value,location.origin);return u.pathname==='/profile.php'&&u.searchParams.get('id')?'id:'+u.searchParams.get('id'):u.pathname.replace(/\/+$/,'').toLowerCase();}catch{return '';}};
 const aiIndex=async(kind,options)=>{
  const answer=await chrome.runtime.sendMessage({type:'bot-ui-choice',jobId:payload.jobId,token:payload.token,kind,options});
  if(!answer?.ok||!Number.isInteger(answer.data)||answer.data<0||answer.data>=options.length)throw Error(answer?.error||'Gemini chưa chọn được mục.');
  return answer.data;
 };
 function readProfileHeader(trustedRedirect,diag={}){
  const u=new URL(location.href),path=u.pathname.replace(/\/+$/,'');
  if(u.origin!=='https://www.facebook.com')return null;
  const people=path.match(/^\/people\/[^/]+\/(\d+)$/i);
  const id=people?.[1]||(path==='/profile.php'?u.searchParams.get('id'):'');
  const slug=/^\/[a-z0-9.]+$/i.test(path)&&!/^\/(?:me|home|groups|watch|marketplace|friends|settings|help|notifications|messages|reel|gaming|pages|events|stories|accounts|privacy|consent|login|checkpoint|recover|search|photos|videos|.*\.php)$/i.test(path);
  if(!/^\d+$/.test(id||'')&&!slug)return null;
  const url=id?u.origin+'/profile.php?id='+id:u.origin+path;
  const ignore='article,[role="article"],[role="dialog"],[role="navigation"],nav,[role="feed"]';
  const clean=v=>String(v||'').normalize('NFKC').replace(/[\u200b-\u200f]/g,'').replace(/\s+/g,' ').trim();
  const usable=v=>v&&v.length<=160&&!/^(facebook|home|trang chủ|notifications?|thông báo|profile|trang cá nhân)$/i.test(v);
  const edit=all('button,[role="button"],a[href],span[tabindex],div[tabindex],span').find(e=>!e.closest(ignore)&&[label(e),e.innerText].some(v=>/^(chỉnh sửa trang cá nhân|edit profile|编辑个人主页|编辑个人资料)$/i.test(clean(v))));
  diag.reason=edit?'Đã thấy nút sửa, chưa đọc được tên.':'Không đọc được nút sửa trên tab này.';
  if(!edit&&!trustedRedirect)return null;
  const meta=clean(document.querySelector('meta[property="og:title"]')?.content||document.title).replace(/^\(\d+\)\s*/,'').replace(/\s*[|·–-]\s*Facebook$/i,'').trim();
  const headings=all('h1,h2,[role="heading"]').filter(e=>!e.closest(ignore));
  if(usable(meta)&&headings.some(e=>clean(e.innerText)===meta))return {name:meta,url};
  if(edit&&usable(meta)&&all('span,strong').some(e=>!e.closest(ignore)&&clean(e.innerText)===meta))return {name:meta,url};
  // Start at the edit control to exclude suggested friends elsewhere on the page.
  for(let root=edit?.parentElement;root&&root!==document.body;root=root.parentElement){
   const names=[...new Set(headings.filter(e=>root.contains(e)&&e.matches('h1,[aria-level="1"]')).map(e=>clean(e.innerText)).filter(usable))];
   if(names.length===1)return {name:names[0],url};
   if(names.length>1)break;
  }

  const primary=headings.filter(e=>e.matches('h1,[aria-level="1"]')).map(e=>clean(e.innerText)).filter(usable);
  return trustedRedirect&&new Set(primary).size===1?{name:primary[0],url}:null;
 }
 // Chủ trang: địa chỉ trang đang mở trùng nick đã liên kết VÀ có nút sửa trang (chỉ chủ trang mới thấy). Không cần đọc tên.
 const ownerByUid=diag=>{
  if(!payload.actor?.url)return null;
  const here=profile(location.href),want=profile(payload.actor.url);
  if(!want||here!==want||(!/^id:\d+$/.test(want)&&!/^\/[a-z0-9.]+$/i.test(want))){diag.uid='Trang đang mở không trùng nick đã liên kết.';return null;}
  const skip='article,[role="article"],[role="dialog"],[role="navigation"],nav,[role="feed"]';
  const edit=all('button,[role="button"],a[href],span[tabindex],div[tabindex],span').find(e=>!e.closest(skip)&&[label(e),e.innerText].some(v=>/^(chỉnh sửa trang cá nhân|edit profile|编辑个人主页|编辑个人资料)$/.test(norm(v))));
  if(!edit){diag.uid='Đúng địa chỉ nick nhưng không thấy nút sửa trang: có thể đang đăng nhập nick khác.';return null;}
  return {name:payload.actor.name,url:new URL(payload.actor.url,location.origin).href,byUid:true};
 };
 const isComposerOpener=b=>!b.closest('[role=article],article,[role=dialog]')&&/^(what.s on your mind|(?:.*?ơi,?\s*)?bạn đang nghĩ gì|create (?:a )?post$|tạo bài viết(?: mới)?$|分享新鲜事|分享新鮮事|你在想什么|创建帖子$|发帖$)/i.test(label(b));
 const identity=async()=>{
  const diag={};
  if(payload.verifiedSelfUrl&&location.href===payload.verifiedSelfUrl&&location.href===payload.actor?.url&&/^https:\/\/www\.facebook\.com\/profile\.php\?id=\d+$/.test(location.href))return payload.actor;
  const owner=readProfileHeader(false,diag);if(owner)return owner;
  const viaUid=ownerByUid(diag);if(viaUid)return viaUid;
  const regions=all('[role="region"],section').filter(e=>!e.querySelector('article,[role="article"]')&&/create (?:a )?post|tạo bài viết|创建帖子|帖子设置|贴文设置|貼文設定|预览帖子|预览贴文|貼文預覽/i.test((e.getAttribute('aria-label')||'')+' '+e.innerText));
  let links=regions.flatMap(e=>all('a[href]',e)).filter(e=>/profile.php\?id=|facebook.com\/[^/?]+\/?$/.test(e.href)&&!e.href.includes('/stories/'));
  if(!links.length){const navs=all('[role="navigation"],nav').filter(e=>/facebook menu|menu facebook/i.test(e.innerText));links=navs.flatMap(e=>all('a[href]',e)).filter(e=>e.href.includes('/profile.php?id=')||/timeline|dòng thời gian/i.test(label(e)));}
  // The layout can omit the named region. Use links next to the composer opener.
  const opener=buttons().find(isComposerOpener);
  if(opener){
   for(let root=opener.parentElement,depth=0;root&&depth<6;root=root.parentElement,depth++){
    if(root.querySelector('[role="article"],article')||root===document.body)break;
    const self=all('a[href]',root).filter(a=>{const u=new URL(a.href);return u.origin===location.origin&&(/timeline|dòng thời gian/i.test(label(a))||(u.pathname==='/profile.php'&&/^\d+$/.test(u.searchParams.get('id')||'')&&a.querySelector('img[alt]')));});
    if(self.length){links=self;break;}
   }
  }
  const mapped=links.map(e=>({url:e.href,name:(label(e)||e.querySelector('img[alt]')?.alt||'').replace(/'s timeline$|,?\s*dòng thời gian.*$/i,'').trim()})).filter(x=>x.name);
  const unique=[...new Map(mapped.map(x=>[profile(x.url),x])).values()];let chosen=unique.length===1?unique[0]:null;
  if(!chosen && payload.jobId && unique.length && unique.length<=30){
   const idx=await aiIndex('actor',unique.map(x=>x.name+' | '+x.url.split('&')[0]));
   chosen=unique[idx];
   if(profile(chosen.url)!==profile(payload.actor.url))throw Error('Tài khoản được nhận diện khác nick của bài.');
  }
  if(!chosen)throw Error('Chưa nhận diện được nick từ khu vực soạn bài Facebook. [trang='+location.pathname.slice(0,40)+'; vùng soạn='+regions.length+'; nút soạn='+(opener?1:0)+'; link nick='+unique.length+'; '+(diag.reason||'')+(diag.uid?' '+diag.uid:'')+']');
  const u=new URL(chosen.url);for(const k of [...u.searchParams.keys()])if(k!=='id')u.searchParams.delete(k);u.hash='';return {name:chosen.name,url:u.href};
 };
 // 3.8.6: nhận diện nick không phụ thuộc giao diện. c_user là UID của phiên đăng nhập hiện tại
 // (chỉ đọc để so với UID đã liên kết, không gửi đi đâu). Nick dạng slug dùng kết quả chuyển
 // hướng /me/ mà runner đã xác minh. Khi hộp soạn mở, Facebook đặt aria-hidden cho trang nền
 // nên cách đọc nút "Chỉnh sửa trang cá nhân" cũ thất bại giữa chừng.
 const sessionUid=()=>{try{return (document.cookie.match(/(?:^|;\s*)c_user=(\d+)/)||[])[1]||'';}catch{return '';}};
 const actorUid=()=>{try{const u=new URL(payload.actor?.url||'',location.origin);return u.searchParams.get('id')||(u.pathname.match(/^\/people\/[^/]+\/(\d+)/)||[])[1]||String(payload.actor?.uid||'');}catch{return '';}};
 const quickActor=()=>{
  const want=actorUid(),me=sessionUid();
  if(want&&me)return want===me?'match':'mismatch';
  const ok=globalThis.__deskActorOk;
  if(ok&&ok.jobId===payload.jobId&&ok.token===payload.token&&(!me||ok.me===me))return 'match';
  if(payload.verifiedSelfUrl&&payload.actor?.url&&profile(payload.verifiedSelfUrl)===profile(payload.actor.url)&&profile(location.href)===profile(payload.actor.url))return 'match';
  return 'unknown';
 };
 const rememberActor=()=>{if(payload.jobId)globalThis.__deskActorOk={jobId:payload.jobId,token:payload.token,me:sessionUid()};};
 const checkActor=async()=>{
  const quick=quickActor();
  if(quick==='mismatch')throw Error('Tài khoản Facebook đang đăng nhập (UID '+sessionUid()+') khác nick đã liên kết.');
  if(quick==='match'){rememberActor();return;}
  const preview=all('[aria-label="Post preview"],[aria-label="Xem trước bài viết"]')[0];
  if(preview&&all('span,div',preview).some(e=>!e.children.length&&norm(e.innerText)===norm(payload.actor.name))){rememberActor();return;}
  const id=await identity();if(profile(id.url)!==profile(payload.actor.url)||norm(id.name)!==norm(payload.actor.name))throw Error('Tài khoản Facebook hiện tại khác tài khoản đã liên kết.');
  rememberActor();
 };
 const cancel=()=>{if(document.documentElement.dataset.facebookDeskJob!==payload.jobId||(payload.token&&document.documentElement.dataset.facebookDeskToken!==payload.token))throw Error('Phiên bot không khớp, đã dừng hoặc trang đã tải lại.');};
 const fail=e=>({ok:false,error:e.message,action,...(['check','commit','upload','upload-check','audience'].includes(action)?{uiDiagnostic:publishDiagnostic()}:{} )});
 try{
  if(/checkpoint|login/.test(location.pathname)||document.querySelector('input[name="pass"]'))throw Error('Facebook yêu cầu đăng nhập hoặc kiểm tra tài khoản.');
  if(action.startsWith('share-')){
   const source=canonical(payload.sourceUrl);
   const dialogForSource=()=>all('[role="dialog"],dialog').find(dialog=>
    /^(?:share|share post|share to (?:your )?feed|chia sẻ|chia sẻ bài viết|chia sẻ lên (?:bảng feed|bảng tin|trang cá nhân))$/i.test(dialog.getAttribute('aria-label')||dialog.querySelector('h1,h2,[role=heading]')?.textContent?.trim()||'')&&all('a[href]',dialog).some(link=>canonical(link.href)===source)&&draftEditors(dialog).length===1);
   const composerReady=()=>{
    const dialog=dialogForSource();
    if(!dialog)return null;
    const submit=buttons(dialog).filter(b=>/^(share|share now|share to feed|chia sẻ|chia sẻ ngay|chia sẻ lên bảng feed)$/i.test(label(b))&&!disabled(b));
    return submit.length===1?{dialog,box:draftEditors(dialog)[0],button:submit[0]}:null;
   };
   const receipt=()=>all('[role="alert"],[role="status"],[aria-live="polite"],[aria-live="assertive"]')
    .find(e=>/^(?:your post was shared|post shared|shared to your (?:feed|profile)|đã chia sẻ bài viết|bài viết của bạn đã được chia sẻ|đã chia sẻ lên trang cá nhân)(?:[.!]|$)/i.test(String(e.innerText||'').trim()));
   if(action==='share-published'){
    const notice=await wait(receipt,45000);
    const link=all('a[href]',notice).map(a=>canonical(a.href)).find(url=>url&&url!==source);
    return {ok:true,url:link||''};
   }
   if(!source||canonical(location.href)!==source)throw Error('Không mở đúng bài gốc cần chia sẻ.');
   if(action==='share-open'){
    await checkActor();
    if(all('[role="dialog"],dialog').some(d=>draftEditors(d).length))throw Error('Facebook đang mở một bản nháp khác.');
    const shareButton=await wait(()=>{
     const candidates=buttons().filter(b=>/^(?:share|chia sẻ)(?: (?:post|bài viết)(?:\s|$)|$)/i.test(label(b))
      &&!b.closest('[role="menu"],[role="dialog"]')&&!disabled(b));
     return candidates.length===1&&candidates[0];
    });
    botClick(shareButton);
    const selection=await wait(()=>{
     const ready=composerReady();
     if(ready)return {ready};
     const options=all('button,[role="button"],[role="menuitem"]').filter(e=>
      /^(?:share to (?:your )?feed|chia sẻ lên (?:bảng feed|bảng tin|trang cá nhân))$/i.test(label(e))&&!disabled(e));
     return options.length===1&&{menu:options[0]};
    },12000);
    if(selection.menu)botClick(selection.menu);
    const ready=selection.ready||await wait(composerReady,12000);
    if(editorText(ready.box).trim())throw Error('Hộp chia sẻ đã có caption từ trước.');
    if(payload.text)await fillText(ready.box,payload.text);
    document.documentElement.dataset.facebookDeskJob=payload.jobId;
    document.documentElement.dataset.facebookDeskToken=payload.token;
    return {ok:true};
   }
   if(action==='share-commit'){
    const check=()=>{
     cancel();
     if(globalThis.deskRestriction?.())throw Error(globalThis.deskRestriction());
     const current=composerReady();
     if(!current||editorText(current.box).replace(/\r/g,'').trim()!==String(payload.text||'').replace(/\r/g,'').trim()||receipt())throw Error('Không xác minh được bài gốc hoặc caption trong hộp chia sẻ.');
     return current;
    };
    if(globalThis.__deskSubmitAttempt?.jobId===payload.jobId)throw Error('Lượt chia sẻ đã gửi thao tác.');
    const deadline=Date.now()+300000;
    while(Date.now()<deadline){
     check();await checkActor();
     const ids={jobId:payload.jobId,token:payload.token};
     const permit=await chrome.runtime.sendMessage({type:'bot-permit',...ids,
      mediaProof:{...ids,count:0,images:0,videos:0},audienceProof:{...ids,mode:'default'}});
     if(!permit?.ok)throw Error(permit?.error||'Chưa được cấp quyền chia sẻ.');
     if(permit.data?.waitMs){await sleep(Math.min(1000,permit.data.waitMs));continue;}
     let ready;
     try{ready=check();}
     catch(error){await chrome.runtime.sendMessage({type:'bot-abort-before-click',...ids,reason:error.message}).catch(()=>{});throw error;}
     globalThis.__deskSubmitAttempt=ids;
     botClick(ready.button);
     void chrome.runtime.sendMessage({type:'bot-clicked',...ids}).catch(()=>{});
     return {ok:true};
    }
    throw Error('Chưa tới lượt chia sẻ.');
   }
   throw Error('Không rõ bước chia sẻ.');
  }
  if(action==='edit-existing-text'){
   if(!canonical(location.href)||canonical(location.href)!==canonical(payload.url))throw Error('Sai liên kết bài đã đăng.');
   const roots=all('[role="article"],article,[role="dialog"]').filter(e=>norm(e.innerText).includes(norm(payload.before).slice(0,60))&&all('a[href]',e).some(a=>profile(a.href)===profile(payload.actor.url)&&norm(a.innerText)===norm(payload.actor.name)));
   const menus=[...new Set(roots.flatMap(root=>buttons(root).filter(b=>/actions for this post|hành động đối với bài viết này/i.test(label(b)))))];
   if(menus.length!==1)throw Error('Chưa xác định được menu của bài cũ. Mở bài để chỉnh sửa trực tiếp.');
   botClick(menus[0]);
   const edit=await wait(()=>{const items=all('[role="menuitem"]').filter(e=>/^(edit post|chỉnh sửa bài viết)$/i.test(label(e)));return items.length===1&&items[0]});
   botClick(edit);
   const dialog=await wait(()=>all('[role="dialog"]').find(e=>/edit post|chỉnh sửa bài viết/i.test(e.innerText)&&draftEditors(e).length===1));
   const el=all('[contenteditable="true"][role="textbox"]',dialog)[0];
   if(!matches(el,payload.before))throw Error('Bài trên Facebook đã thay đổi. Kiểm tra trước khi lưu.');
   const range=document.createRange();range.selectNodeContents(el);el.focus();const selection=getSelection();selection.removeAllRanges();selection.addRange(range);document.execCommand('delete');
   await fillText(el,payload.text);
   const save=find([/^(save|lưu)$/i],dialog);if(save.disabled||save.getAttribute('aria-disabled')==='true')throw Error('Chưa thể lưu bài.');botClick(save);
   await wait(()=>!visible(dialog)&&all('[role="article"],article,[role="dialog"]').some(e=>norm(e.innerText).includes(norm(payload.text))));
   return {ok:true};
  }
  if(action==='recover-open'){
   if(!composer() || document.documentElement.dataset.facebookDeskJob!==payload.jobId || editor().innerText.trim())return {ok:false,error:'Không có ô soạn trống của lượt này.'};
   await checkActor();return {ok:true,prior:[...new Set(all('a[href]').map(a=>canonical(a.href)).filter(Boolean))]};
  }
  if(action==='verify-profile'){
   try{return {ok:true,actor:await wait(()=>readProfileHeader(false),8000)};}
   catch{throw Error('Không xác minh được chủ trang. Hãy dùng link trang của bạn có nút Chỉnh sửa trang cá nhân.');}
  }
  if(action==='profile-tab'||action==='own-profile'){
   const trustedRedirect=action==='own-profile';
   if(!trustedRedirect){
    const diag={},actor=readProfileHeader(false,diag);
    if(!actor)throw Error(diag.reason||'Địa chỉ không phải trang cá nhân.');
    return {ok:true,actor};
   }
   try{return {ok:true,actor:await wait(()=>readProfileHeader(true),8000)};}
   catch{throw Error('Facebook chưa hiển thị tên trên trang cá nhân. Mở trang của bạn rồi bấm Liên kết tài khoản.');}
  }
  if(action==='identity')return {ok:true,actor:await identity()};
  // 3.8.7: liên kết nick tự động. UID lấy từ phiên đăng nhập (cookie c_user, chỉ đọc tại máy), không cần
  // người dùng dán link hay tra UID của trang dùng tên rút gọn (vd. facebook.com/hoang.quang.anh.591271).
  // Tên lấy từ nhãn ảnh đại diện lớn ở đầu trang (Facebook đã bỏ thẻ h1; tiêu đề tab có lúc chỉ là "Facebook").
  if(action==='self-uid'){
   const uid=sessionUid();if(!uid)throw Error('Chrome Profile này chưa đăng nhập Facebook. Đăng nhập rồi bấm Liên kết lại.');
   const here=new URL(location.href),pageId=here.pathname==='/profile.php'?here.searchParams.get('id'):'';
   if(pageId&&pageId!==uid)throw Error('Trang đang mở (UID '+pageId+') không phải nick đang đăng nhập (UID '+uid+').');
   const clean=v=>String(v||'').normalize('NFKC').replace(/^\(\d+\)\s*/,'').replace(/\s*[|·–-]\s*Facebook\s*$/i,'').replace(/\s+/g,' ').trim();
   const root=document.querySelector('[role=main]')||document.body;
   const avatar=[...root.querySelectorAll('svg[aria-label]')].filter(s=>s.querySelector('image')&&!s.closest('[role=article],article,[role=feed],[role=banner],nav')&&s.getBoundingClientRect().width>=100&&/\/photo/.test(s.closest('a[href]')?.getAttribute('href')||'')).sort((a,b)=>b.getBoundingClientRect().width-a.getBoundingClientRect().width)[0];
   // Trang của chính mình: ảnh đại diện mang nhãn "Hành động với ảnh đại diện", nên lấy thêm dòng tên chữ lớn ở đầu trang.
   const bigName=[...root.querySelectorAll('h1,h2,span')].find(e=>{const t=(e.innerText||'').trim(),r=e.getBoundingClientRect();return t&&t.length<80&&!t.includes('\n')&&r.top<900&&parseFloat(getComputedStyle(e).fontSize)>=24;})?.innerText;
   const avatarLabel=avatar?.getAttribute('aria-label');
   const name=[/^(hành động|actions?)\b/i.test(avatarLabel||'')?'':avatarLabel,bigName,document.querySelector('meta[property="og:title"]')?.content,document.title].map(clean).find(v=>v&&!/^facebook$/i.test(v)&&v.length<100)||'';
   const handle=pageId?'':here.pathname.replace(/^\/|\/$/g,'');
   return {ok:true,uid,name,handle,url:location.href};
  }
  // 3.8.7-story: ĐĂNG STORY trên trang facebook.com/stories/create. Vùng riêng, KHÔNG dùng hộp soạn bài viết.
  // Không bao giờ bấm thẻ "Tạo tin dạng ảnh" (mở hộp chọn tệp của Windows, bot không điều khiển được): tệp được
  // đặt thẳng vào ô input[type=file] có sẵn của trang. Chỉ bấm "Chia sẻ lên tin" sau khi bộ điều khiển cấp quyền.
  if(action.startsWith('story-')){
   const storyPage=()=>/^\/stories\/create\/?$/.test(location.pathname);
   const shareName=/^(?:chia sẻ lên tin|chia sẻ vào tin|chia sẻ tin|chia sẻ lên tin của bạn|share to story|share story|share to your story)$/i;
   const discardName=/^(?:bỏ|bỏ tin|hủy|discard|discard story|cancel)$/i;
   const textCardName=/^(?:tạo tin dạng văn bản|create a text story)$/i;
   const photoCardName=/^(?:tạo tin dạng ảnh|create a photo story)$/i;
   const failure=/không thể chia sẻ|không thể đăng|không đăng được|chưa thể chia sẻ|couldn.t (?:share|post|upload)|can.t (?:share|post|upload)|something went wrong|đã xảy ra lỗi|có lỗi xảy ra|không được hỗ trợ|not supported|định dạng không/i;
   const busyText=/đang chia sẻ|đang đăng|đang tải lên|đang xử lý|sharing|posting|uploading|processing/i;
   const cards=re=>all('[role="button"],button,[tabindex="0"]').filter(e=>re.test(label(e))&&String(e.innerText||'').length<80);
   const shares=()=>{const m=buttons().filter(e=>shareName.test(label(e)));return m.filter(e=>!m.some(o=>o!==e&&e.contains(o)));};
   const busy=()=>all('[role="progressbar"]').length>0||all('[role="status"],[role="alert"],[aria-live],[role="dialog"]').some(e=>busyText.test(e.innerText||''));
   const alertBox=()=>all('[role="alert"],[role="alertdialog"],[role="dialog"]').find(e=>failure.test(e.innerText||''));
   const textField=()=>{const f=all('textarea,[contenteditable="true"]').filter(e=>!e.closest('[role="combobox"],[role="search"],[role="banner"],nav'));const named=f.filter(e=>/bắt đầu nhập|start typing|nhập nội dung|type something/i.test(label(e)+' '+(e.getAttribute('placeholder')||'')+' '+(e.getAttribute('aria-placeholder')||'')));return named.length===1?named[0]:f.length===1?f[0]:null;};
   const fieldText=e=>e?(e.tagName==='TEXTAREA'||e.tagName==='INPUT'?e.value:editorText(e)):'';
   const previews=()=>all('img,video,canvas',document.querySelector('[role="main"]')||document.body).filter(e=>{const r=e.getBoundingClientRect();return r.width>=120&&r.height>=120&&!e.closest('[role="navigation"],[role="banner"],nav');}).length;
   const ready=()=>{const s=shares(),enabled=s.filter(e=>!disabled(e)),a=alertBox();const status=a?'error':s.length>1?'ambiguous-button':!s.length?'missing-button':!enabled.length?'disabled-button':busy()?'busy':'ready';return {status,button:status==='ready'?enabled[0]:null,candidates:s.map(e=>({label:label(e).slice(0,80),disabled:disabled(e)})),error:a?String(a.innerText||'').replace(/\s+/g,' ').slice(0,160):''};};
   const diag=()=>{try{const r=ready();return {stage:action,status:r.status,page:location.pathname,visibility:document.visibilityState,language:document.documentElement.lang||'',viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},candidates:r.candidates,previews:previews(),fileInputs:[...document.querySelectorAll('input[type="file"]')].map(i=>i.accept||'*').slice(0,6),visibleButtons:buttons().map(e=>label(e).slice(0,60)).filter(Boolean).slice(0,25)};}catch{return {stage:action,status:'diagnostic-unavailable'};}};
   const storyActor=()=>{const want=actorUid(),me=sessionUid();if(!want)throw Error('Nick liên kết chưa có UID. Bấm "Liên kết tài khoản" lại (tự lấy UID) rồi xếp Story.');if(!me)throw Error('Chrome Profile này chưa đăng nhập Facebook.');if(want!==me)throw Error('Sai tài khoản đăng: Facebook đang đăng nhập UID '+me+', khác nick đã liên kết (UID '+want+').');rememberActor();};
   const expected=Array.isArray(payload.expectedMedia)?payload.expectedMedia:[];
   const proofOf=()=>{if(!expected.length)return {jobId:payload.jobId,token:payload.token,count:0,images:0,videos:0,proofId:''};const p=globalThis.__deskMediaProof;if(!p||p.jobId!==payload.jobId||p.token!==payload.token||JSON.stringify(p.expected)!==JSON.stringify(expected))throw Error('Dừng an toàn: chưa có bằng chứng tải tệp Story của lượt này.');return {jobId:payload.jobId,token:payload.token,count:expected.length,images:expected.filter(t=>t==='image').length,videos:expected.filter(t=>t==='video').length,proofId:p.id};};
   const textOk=()=>payload.storyKind!=='text'||norm(fieldText(textField()))===norm(payload.text);
   try{
    if(action==='story-open'){
     if(!storyPage())throw Error('Không ở trang tạo tin (facebook.com/stories/create).');
     storyActor();
     await wait(()=>cards(textCardName).length||cards(photoCardName).length||document.querySelector('input[type="file"]')||shares().length,20000).catch(()=>{throw Error('Trang tạo tin chưa hiện lựa chọn "Tạo tin dạng ảnh / văn bản".');});
     if(shares().length)throw Error('Trang tạo tin đang có bản nháp khác. Bot không ghi đè; bỏ bản nháp đó trước.');
     document.documentElement.dataset.facebookDeskJob=payload.jobId;document.documentElement.dataset.facebookDeskToken=payload.token;
     if(payload.storyKind==='text'){
      const card=cards(textCardName);if(card.length!==1)throw Error('Không xác định duy nhất thẻ "Tạo tin dạng văn bản".');
      botClick(card[0]);await wait(()=>textField(),15000).catch(()=>{throw Error('Đã mở tin dạng văn bản nhưng chưa thấy ô nhập chữ.');});
     }
     return {ok:true,uiDiagnostic:diag()};
    }
    cancel();storyActor();
    if(action==='story-text'){
     const f=textField();if(!f)throw Error('Không thấy ô nhập chữ của tin.');if(fieldText(f).trim())throw Error('Ô nhập chữ của tin đã có nội dung.');
     if(f.isContentEditable)await fillText(f,payload.text);else inputValue(f,payload.text);
     await wait(textOk,5000).catch(()=>{throw Error('Chữ trong tin chưa khớp sau khi điền.');});
     return {ok:true};
    }
    if(action==='story-upload'){
     if(payload.files?.length!==1)throw Error('Mỗi tin chỉ tải đúng 1 tệp.');
     const f=payload.files[0];let file;
     if(f.transferId){const record=globalThis.__deskStagedFiles?.get(f.transferId);if(!record||record.next!==f.chunks||record.size!==f.size)throw Error('Chưa chuyển đủ tệp '+f.name);file=new File(record.parts,f.name,{type:f.type});}
     else file=new File([Uint8Array.from(atob(f.base64),c=>c.charCodeAt(0))],f.name,{type:f.type});
     const accepts=input=>!input.accept||input.accept.split(',').some(v=>{v=v.trim().toLowerCase();return v===file.type||v===file.type.split('/')[0]+'/*'||(v.startsWith('.')&&file.name.toLowerCase().endsWith(v));});
     const inputs=[...document.querySelectorAll('input[type="file"]')].filter(i=>!i.disabled&&!i.closest('[role="dialog"]')&&accepts(i));
     if(!inputs.length){const any=[...document.querySelectorAll('input[type="file"]')].map(i=>i.accept||'*');throw Error(file.type.startsWith('video/')?'Trang tạo tin của Facebook trên máy này không nhận video (ô chọn tệp chỉ nhận: '+(any.join(' | ')||'không có')+'). Chưa đăng.':'Không thấy ô chọn ảnh của trang tạo tin. Chưa đăng.');}
     const dt=new DataTransfer();dt.items.add(file);inputs[0].files=dt.files;inputs[0].dispatchEvent(new Event('input',{bubbles:true}));inputs[0].dispatchEvent(new Event('change',{bubbles:true}));
     const video=file.type.startsWith('video/');
     await wait(()=>{const a=alertBox();if(a)throw Error('Facebook báo lỗi khi nhận tệp: '+String(a.innerText||'').replace(/\s+/g,' ').slice(0,160));return shares().length>0;},video?120000:45000).catch(e=>{throw Error(/báo lỗi/.test(e.message)?e.message:'Facebook chưa mở trình chỉnh sửa tin sau khi nhận tệp. Chưa đăng.');});
     for(const x of payload.files)if(x.transferId)globalThis.__deskStagedFiles?.delete(x.transferId);
     let stable=0;const start=Date.now();
     while(Date.now()-start<(video?900000:120000)){await sleep(1000);cancel();const r=ready();if(r.status==='error')throw Error('Facebook báo lỗi khi xử lý tệp: '+r.error);stable=r.status==='ready'?stable+1:0;
      if(stable>=2){const proof={id:crypto.randomUUID(),jobId:payload.jobId,token:payload.token,expected,count:expected.length};globalThis.__deskMediaProof=proof;return {ok:true,count:expected.length,proofId:proof.id,uiDiagnostic:diag()};}}
     throw Error('Tệp chưa xử lý xong trên trang tạo tin ['+ready().status+']. Chưa đăng.');
    }
    if(action==='story-check'){
     if(!textOk())throw Error('Chữ trong tin đã thay đổi trước khi đăng.');proofOf();
     const r=await wait(()=>{const x=ready();return x.status==='ready'||x.status==='error'?x:null;},20000).catch(()=>ready());
     if(r.status!=='ready')throw Error('Nút "Chia sẻ lên tin" chưa bấm được ['+r.status+(r.error?': '+r.error:'')+'].');
     return {ok:true,uiDiagnostic:diag()};
    }
    if(action==='story-commit'){
     if(globalThis.__deskSubmitAttempt?.jobId===payload.jobId&&globalThis.__deskSubmitAttempt.token===payload.token)throw Error('Lượt này đã bấm Chia sẻ; không bấm lần hai.');
     let permission;const permitStart=Date.now();
     do{
      if(Date.now()-permitStart>300000)throw Error('Chờ quyền bấm Chia sẻ quá 5 phút (giãn cách thao tác chưa mở). Chưa bấm.');
      cancel();const restriction=globalThis.deskRestriction?.();if(restriction)throw Error(restriction);
      storyActor();if(!textOk())throw Error('Chữ trong tin đã thay đổi trong lúc chờ.');
      const r=ready();if(r.status!=='ready')throw Error('Dừng an toàn: nút "Chia sẻ lên tin" chưa sẵn sàng ['+r.status+'].');
      permission=await chrome.runtime.sendMessage({type:'bot-permit',jobId:payload.jobId,token:payload.token,mediaProof:proofOf(),audienceProof:{jobId:payload.jobId,token:payload.token,mode:'default'}});
      if(permission?.data?.waitMs){let left=Math.min(120000,permission.data.waitMs);while(left>0){const part=Math.min(250,left);await sleep(part);left-=part;cancel();}}
     }while(permission?.data?.waitMs);
     if(!permission?.ok)throw Error(permission?.error||'Bot đã dừng hoặc lượt đăng đã được sử dụng.');
     let b;
     try{cancel();storyActor();if(!textOk())throw Error('Dừng an toàn: chữ trong tin đã thay đổi.');proofOf();const r=ready();b=r.button;if(!b)throw Error('Dừng an toàn: nút "Chia sẻ lên tin" đã thay đổi ['+r.status+'].');const cover=coveredBy(b);if(cover)throw Error('Dừng an toàn: nút "Chia sẻ lên tin" đang bị che ('+cover+').');}
     catch(error){await chrome.runtime.sendMessage({type:'bot-abort-before-click',jobId:payload.jobId,token:payload.token,reason:error.message}).catch(()=>{});throw error;}
     globalThis.__deskSubmitAttempt={jobId:payload.jobId,token:payload.token,at:Date.now()};
     b.scrollIntoView({block:'center',inline:'nearest'});botClick(b);void chrome.runtime.sendMessage({type:'bot-clicked',jobId:payload.jobId,token:payload.token}).catch(()=>{});
     return {ok:true,clicked:true,uiDiagnostic:diag()};
    }
    // Sau khi bấm: Facebook rời trang tạo tin (hoặc bỏ nút Chia sẻ) khi đã nhận tin. Có báo lỗi thì dừng, không bấm lại.
    if(action==='story-published'){
     const start=Date.now(),limit=Math.max(15000,Math.min(900000,Number(payload.timeoutMs)||180000));let gone=0;
     while(Date.now()-start<limit){
      const restriction=globalThis.deskRestriction?.();if(restriction)throw Error(restriction);
      const a=alertBox();if(a)throw Error('Facebook báo lỗi sau khi bấm Chia sẻ: '+String(a.innerText||'').replace(/\s+/g,' ').slice(0,160));
      const open=busy()||(storyPage()&&shares().length>0);gone=open?0:gone+1;
      if(gone>=4)return {ok:true,published:true,waitedMs:Date.now()-start,page:location.pathname};
      await sleep(500);
     }
     return {ok:true,published:false,waitedMs:Date.now()-start};
    }
    // CHẠY THỬ: không bao giờ bấm Chia sẻ. Chụp cấu trúc (ẩn chữ của tin, tên nick, dãy số dài) rồi bỏ bản nháp.
    if(action==='story-snapshot'){
     const secret=[payload.actor?.name,payload.text].map(norm).filter(v=>v&&v.length>=3);
     const scrub=v=>{let t=String(v||'').replace(/\s+/g,' ').trim();if(!t)return '';if(secret.some(x=>norm(t).includes(x)))return '[nội dung tin]';return t.replace(/\d{6,}/g,'[số]').slice(0,90);};
     const kind=src=>/^blob:/.test(src)?'blob':/^data:/.test(src)?'data':/fbcdn|scontent/.test(src)?'fbcdn':src?'khác':'';
     const outline=[];const walk=(el,depth)=>{if(outline.length>=700||depth>40)return;const r=el.getBoundingClientRect();const item={d:depth,t:el.tagName.toLowerCase()};const role=el.getAttribute('role');if(role)item.role=role;const aria=el.getAttribute('aria-label');if(aria)item.aria=scrub(aria);
      if(el.matches('img,video,canvas')){item.w=Math.round(r.width);item.h=Math.round(r.height);item.src=kind(el.currentSrc||el.src||el.poster||'');}
      if(el.matches('input[type=file]'))item.accept=el.accept||'';if(el.matches('textarea'))item.placeholder=scrub(el.placeholder);
      if(el.isContentEditable&&el.getAttribute('contenteditable')==='true'){item.editor=true;outline.push(item);return;}
      if(!el.children.length){const text=(el.textContent||'').trim();if(text)item.text=scrub(text);}
      if(el.matches('button,[role=button]'))item.label=scrub(label(el));if(el.closest('[aria-disabled="true"]')===el)item.disabled=true;
      outline.push(item);for(const c of el.children)if(visible(c)||c.matches('input[type=file]'))walk(c,depth+1);};
     walk(document.querySelector('[role="main"]')||document.body,0);
     return {ok:true,snapshot:{schema:'desk.ui-snapshot/1',kind:'story',at:new Date().toISOString(),...diag(),nodes:outline.length,outline}};
    }
    if(action==='story-discard'){
     if(!shares().length)return {ok:true,discarded:true};
     const own=buttons().filter(e=>discardName.test(label(e))&&!e.closest('[role="dialog"],[role="alertdialog"]'));
     if(!own.length)throw Error('Không thấy nút "Bỏ" của trình tạo tin để bỏ bản nháp chạy thử.');
     botClick(own[0]);const deadline=Date.now()+15000;
     while(Date.now()<deadline){await sleep(400);const confirm=all('[role="dialog"],[role="alertdialog"]').flatMap(d=>buttons(d)).find(e=>/^(?:bỏ|bỏ tin|discard|discard story|xác nhận|confirm)$/i.test(label(e))&&!disabled(e));if(confirm){botClick(confirm);await sleep(600);}if(!shares().length)return {ok:true,discarded:true};}
     throw Error('Chưa bỏ được bản nháp tin chạy thử. Hãy tự bấm Bỏ trên trang tạo tin.');
    }
    throw Error('Thao tác Story không hợp lệ.');
   }catch(error){return {ok:false,error:error.message,action,uiDiagnostic:diag()};}
  }
  // 3.8.9-album: TẠO ALBUM (facebook.com/media/set/create/, kiểm tra 19/12/2026): ô "Tên album", ô chọn tệp nhận nhiều ảnh,
  // sau khi có ảnh hiện ô "Mô tả (không bắt buộc)"; nút quyền riêng tư "Chỉnh sửa quyền riêng tư…" mở hộp "Chọn đối tượng"
  // (Công khai / Bạn bè / … / Xong); nút "Đăng". Dùng chung giãn cách bấm (bot-permit) và kiểm tra UID với bài viết.
  if(action.startsWith('album-')){
   const albumPage=()=>/^\/media\/set\/create\/?$/.test(location.pathname);
   const main=()=>document.querySelector('[role="main"]')||document.body;
   const field=re=>all('input[type="text"],textarea').find(e=>visible(e)&&re.test((e.closest('label')?.innerText||'')+' '+label(e)+' '+(e.placeholder||'')));
   const nameField=()=>field(/tên album|album name/i),descField=()=>field(/mô tả|description/i);
   const postBtn=()=>buttons().filter(e=>/^(?:đăng|post)$/i.test(label(e))&&visible(e));
   const thumbs=()=>buttons().filter(e=>/^(?:lựa chọn khác cho ảnh|more options for photo)/i.test(label(e))).length;
   const failure=/không thể|không tải được|couldn.t|can.t upload|something went wrong|đã xảy ra lỗi|có lỗi xảy ra/i;
   const alertBox=()=>all('[role="alert"],[role="alertdialog"]').find(e=>failure.test(e.innerText||''));
   const busy=()=>all('[role="progressbar"]',main()).length>0;
   const actor=()=>{const want=actorUid(),me=sessionUid();if(!want)throw Error('Nick liên kết chưa có UID. Bấm "Liên kết tài khoản" lại rồi xếp album.');if(!me)throw Error('Chrome Profile này chưa đăng nhập Facebook.');if(want!==me)throw Error('Sai tài khoản đăng: Facebook đang đăng nhập UID '+me+', khác nick đã liên kết (UID '+want+').');rememberActor();};
   const diag=()=>({stage:action,page:location.pathname,thumbs:thumbs(),post:postBtn().map(e=>({disabled:disabled(e)})),fileInputs:[...document.querySelectorAll('input[type="file"]')].length,visibleButtons:buttons().map(e=>label(e).slice(0,60)).filter(Boolean).slice(0,25)});
   const want=payload.files?.length||payload.expectedMedia?.length||0;
   const formOk=()=>(nameField()?.value||'')===payload.album.title&&(!payload.album.description||(descField()?.value||'')===payload.album.description);
   try{
    if(!albumPage())throw Error('Không ở trang tạo album (facebook.com/media/set/create).');
    if(action==='album-open'){actor();await wait(()=>nameField()&&document.querySelector('input[type="file"]'),20000).catch(()=>{throw Error('Trang tạo album chưa hiện ô "Tên album" và ô chọn ảnh.');});if(thumbs())throw Error('Trang tạo album đang có ảnh của bản nháp khác. Bot không ghi đè.');document.documentElement.dataset.facebookDeskJob=payload.jobId;document.documentElement.dataset.facebookDeskToken=payload.token;return {ok:true,uiDiagnostic:diag()};}
    cancel();actor();
    if(action==='album-upload'){
     const files=[];for(const f of payload.files){if(f.transferId){const record=globalThis.__deskStagedFiles?.get(f.transferId);if(!record||record.next!==f.chunks||record.size!==f.size)throw Error('Chưa chuyển đủ tệp '+f.name);files.push(new File(record.parts,f.name,{type:f.type}));}else files.push(new File([Uint8Array.from(atob(f.base64),c=>c.charCodeAt(0))],f.name,{type:f.type}));}
     const input=[...document.querySelectorAll('input[type="file"]')].find(i=>!i.disabled&&i.multiple);if(!input)throw Error('Không thấy ô chọn nhiều ảnh của trang tạo album.');
     const dt=new DataTransfer();for(const f of files)dt.items.add(f);input.files=dt.files;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
     for(const x of payload.files)if(x.transferId)globalThis.__deskStagedFiles?.delete(x.transferId);
     const start=Date.now();let stable=0;
     while(Date.now()-start<Math.max(120000,want*15000)){await sleep(1000);cancel();const a=alertBox();if(a)throw Error('Facebook báo lỗi khi nhận ảnh: '+String(a.innerText).replace(/\s+/g,' ').slice(0,160));stable=thumbs()===want&&!busy()?stable+1:0;
      if(stable>=3){const proof={id:crypto.randomUUID(),jobId:payload.jobId,token:payload.token,expected:payload.expectedMedia,count:want};globalThis.__deskMediaProof=proof;return {ok:true,count:want,proofId:proof.id,uiDiagnostic:diag()};}}
     throw Error('Album mới nhận '+thumbs()+'/'+want+' ảnh sau thời gian chờ. Chưa đăng.');
    }
    if(action==='album-fill'){
     const n=nameField();if(!n)throw Error('Không thấy ô "Tên album".');inputValue(n,payload.album.title);
     if(payload.album.description){const d=await wait(()=>descField(),10000).catch(()=>null);if(!d)throw Error('Không thấy ô "Mô tả" của album.');inputValue(d,payload.album.description);}
     await wait(formOk,5000).catch(()=>{throw Error('Tên/mô tả album chưa khớp sau khi điền.');});return {ok:true};
    }
    if(action==='album-public'){
     const priv=buttons().find(e=>/chỉnh sửa quyền riêng tư|edit privacy/i.test(label(e)));if(!priv)throw Error('Không thấy nút quyền riêng tư của album.');
     if(/công khai|public/i.test(label(priv)))return {ok:true,audience:'public'};
     botClick(priv);const dlg=await wait(()=>all('[role="dialog"]').find(d=>/chọn đối tượng|select audience|ai có thể xem/i.test(d.innerText||'')),10000);
     const opt=[...dlg.querySelectorAll('[role="radio"],input[type="radio"],label,[tabindex]')].find(e=>/^(?:công khai|public)\b/i.test(String(e.innerText||e.closest('label')?.innerText||label(e)).trim()));if(!opt)throw Error('Không thấy lựa chọn "Công khai".');botClick(opt);await sleep(500);
     const done=buttons(dlg).find(e=>/^(?:xong|done|lưu|save)$/i.test(label(e)));if(done)botClick(done);
     await wait(()=>buttons().some(e=>/chỉnh sửa quyền riêng tư|edit privacy/i.test(label(e))&&/công khai|public/i.test(label(e))),10000).catch(()=>{throw Error('Chưa đổi được quyền xem album sang Công khai.');});
     return {ok:true,audience:'public'};
    }
    if(action==='album-commit'){
     if(globalThis.__deskSubmitAttempt?.jobId===payload.jobId&&globalThis.__deskSubmitAttempt.token===payload.token)throw Error('Lượt này đã bấm Đăng album; không bấm lần hai.');
     const proofOf=()=>{const p=globalThis.__deskMediaProof;if(!p||p.jobId!==payload.jobId||p.token!==payload.token)throw Error('Dừng an toàn: chưa có bằng chứng tải ảnh album của lượt này.');if(thumbs()!==want)throw Error('Số ảnh trong album đã thay đổi ('+thumbs()+'/'+want+').');return {jobId:payload.jobId,token:payload.token,count:want,images:want,videos:0,proofId:p.id};};
     let permission;const permitStart=Date.now();
     do{
      if(Date.now()-permitStart>300000)throw Error('Chờ quyền bấm Đăng quá 5 phút. Chưa bấm.');
      cancel();const restriction=globalThis.deskRestriction?.();if(restriction)throw Error(restriction);actor();if(!formOk())throw Error('Tên/mô tả album đã thay đổi.');
      permission=await chrome.runtime.sendMessage({type:'bot-permit',jobId:payload.jobId,token:payload.token,mediaProof:proofOf(),audienceProof:{jobId:payload.jobId,token:payload.token,mode:'default'}});
      if(permission?.data?.waitMs){let left=Math.min(120000,permission.data.waitMs);while(left>0){const part=Math.min(250,left);await sleep(part);left-=part;cancel();}}
     }while(permission?.data?.waitMs);
     if(!permission?.ok)throw Error(permission?.error||'Bot đã dừng hoặc lượt đăng đã được sử dụng.');
     let b;try{proofOf();if(!formOk())throw Error('Dừng an toàn: tên/mô tả album đã thay đổi.');const list=postBtn();if(list.length!==1||disabled(list[0]))throw Error('Dừng an toàn: nút Đăng album chưa sẵn sàng.');b=list[0];}
     catch(error){await chrome.runtime.sendMessage({type:'bot-abort-before-click',jobId:payload.jobId,token:payload.token,reason:error.message}).catch(()=>{});throw error;}
     globalThis.__deskSubmitAttempt={jobId:payload.jobId,token:payload.token,at:Date.now()};b.scrollIntoView({block:'center'});botClick(b);void chrome.runtime.sendMessage({type:'bot-clicked',jobId:payload.jobId,token:payload.token}).catch(()=>{});
     return {ok:true,clicked:true,uiDiagnostic:diag()};
    }
    throw Error('Thao tác album không hợp lệ.');
   }catch(error){return {ok:false,error:error.message,action,uiDiagnostic:diag()};}
  }
  if(action==='open'||action==='resume-open'){
   let actor;const quick=quickActor();
   if(quick==='mismatch')throw Error('Sai tài khoản đăng: Facebook đang đăng nhập UID '+sessionUid()+'.');
   if(quick==='match'){actor=payload.actor;rememberActor();}
   const deadline=Date.now()+20000;
   while(!actor){
    try{actor=await identity();}
    catch(error){if(!error.message.startsWith('Chưa nhận diện được nick')||Date.now()>=deadline)throw error;await sleep(500);}
   }if(profile(actor.url)!==profile(payload.actor.url))throw Error('Sai tài khoản đăng.');
   rememberActor();
   if(composer()){
    if(action!=='resume-open'||!matches(editor(),payload.resumeDraftText||''))throw Error('Hộp soạn đã có nội dung khác. Không tự ghi đè; kiểm tra bản nháp trước.');
    const textReady=matches(editor(),payload.text);if(!textReady)await fillText(editor(),'');
    document.documentElement.dataset.facebookDeskJob=payload.jobId;document.documentElement.dataset.facebookDeskToken=payload.token;
    return {ok:true,prior:payload.resumePrior||[],actor,textReady,resumeMedia:globalThis.__deskUploadJob===payload.jobId};
   }
   const prior=[...new Set(all('a[href]').map(a=>canonical(a.href)).filter(Boolean))];
   const fallbackOpeners=()=>buttons().filter(b=>/what.s on your mind|đang nghĩ gì|^create (a )?post$|^tạo bài viết( mới)?$|^write a post|^viết bài|^分享新鲜事|^你在想什么|^创建帖子$|^发帖$/i.test(label(b))&&!b.closest('[role=article],article,[role=dialog]')).slice(0,20);
   let opener;
   try{opener=await wait(()=>{
    const choices=buttons().filter(isComposerOpener);
    if(choices.length===1)return choices[0];
    if(choices.length)return null;
    const fallback=fallbackOpeners();
    return fallback.length===1?fallback[0]:null;
   },12000);}
   catch{
    const choices=fallbackOpeners();
    if(!choices.length)throw Error('Chưa thấy nút mở ô soạn.');
    const descriptions=choices.map(b=>label(b).slice(0,300));
    const index=choices.length===1?0:await aiIndex('composer',descriptions);
    opener=choices[index];
    if(!opener?.isConnected||label(opener).slice(0,300)!==descriptions[index])throw Error('Nút mở ô soạn vừa thay đổi.');
   }
   opener.scrollIntoView({block:'center'});botClick(opener);try{await wait(composer,25000);}catch{const dialogs=all('[role="dialog"],dialog');throw Error('Đã bấm mở bài nhưng chưa nhận diện được ô nhập. Hộp thoại hiện: '+dialogs.length+'; số ô nhập theo hộp: '+dialogs.map(d=>draftEditors(d).length).join(','));}if(editor().innerText.trim())throw Error('Facebook phục hồi bản nháp có sẵn. Bot không ghi đè.');
   document.documentElement.dataset.facebookDeskJob=payload.jobId;document.documentElement.dataset.facebookDeskToken=payload.token;await checkActor();return {ok:true,prior,actor};
  }
  if(['text','upload','upload-check','pick','check','commit','audience','snapshot'].includes(action)){cancel();await checkActor();}
  if(action==='audience')return await ensurePublicAudience();
  if(action==='text'){if(editor().innerText.trim())throw Error('Ô soạn đã có chữ.');await fillText(editor(),payload.text);return {ok:true};}
  if(action==='upload'||action==='upload-check'){
   let before=new Set(globalThis.__deskUploadBaseline||[]);
   if(action==='upload'){
   // 3.8.6: chọn ô tải trong hộp soạn, phát cả input+change; nếu Facebook không nhận trong
   // 10 giây thì thả tệp (drop) vào hộp soạn như kéo-thả. Không ném lỗi khi có nhiều ô tải.
   const root0=composer();if(!root0)throw Error('Không thấy hộp tạo bài khi tải media.');
   globalThis.__deskUploadCaption=captionMatches()?{jobId:payload.jobId,token:payload.token,text:norm(payload.text)}:null;
   const accepts=(input,file)=>!input.accept||input.accept.split(',').some(v=>{v=v.trim().toLowerCase();return v===file.type||v===file.type.split('/')[0]+'/*'||(v.startsWith('.')&&file.name.toLowerCase().endsWith(v));});
   const fileInputs=scope=>[...scope.querySelectorAll('input[type="file"]')].filter(input=>!input.disabled&&(!input.accept||/image|video|\.(?:jpe?g|png|gif|webp|mp4|mov)/i.test(input.accept)));
   const usable=list=>list.filter(input=>(payload.files.length===1||input.multiple)&&payload.files.every(f=>accepts(input,f)));
   let inputs=usable(fileInputs(root0));
   if(!inputs.length){
    const opener=buttons(root0).find(e=>/^(?:photo\/video|ảnh\/video|add photos?(?:\/| or )videos?|thêm ảnh(?:\/| hoặc )video|照片\s*[/／]\s*(?:视频|影片)|添加照片或视频|新增相片或影片|相片\s*[/／]\s*影片)/i.test(label(e)));
    if(opener){botClick(opener);await wait(()=>usable(fileInputs(composer()||root0)).length,6000).catch(()=>{});}
    inputs=usable(fileInputs(composer()||root0));if(!inputs.length)inputs=usable(fileInputs(document));
   }
   const kinds=[...new Set(payload.files.map(f=>f.type.split('/')[0]))];
   inputs.sort((a,b)=>Number(b.multiple)-Number(a.multiple)||Number(kinds.length===1&&(kinds[0]==='image'?!/video/i.test(b.accept):!/image/i.test(b.accept)))-Number(kinds.length===1&&(kinds[0]==='image'?!/video/i.test(a.accept):!/image/i.test(a.accept))));
   before=new Set(all('img,video',composer()).map(e=>e.currentSrc||e.src).filter(Boolean));globalThis.__deskUploadBaseline=[...before];globalThis.__deskUploadJob=payload.jobId;
   const files=[];for(const f of payload.files){if(f.transferId){const record=globalThis.__deskStagedFiles?.get(f.transferId);if(!record||record.next!==f.chunks||record.size!==f.size)throw Error('Chưa chuyển đủ tệp '+f.name);files.push(new File(record.parts,f.name,{type:f.type}));}else files.push(new File([Uint8Array.from(atob(f.base64),c=>c.charCodeAt(0))],f.name,{type:f.type}));}
   const transfer=()=>{const dt=new DataTransfer();for(const file of files)dt.items.add(file);return dt;};
   // Video: Facebook có thể chỉ hiện thanh tiến trình / "%" / thẻ video chưa có kích thước lúc đầu.
   const started=()=>{const s=mediaState(payload.files.map(f=>f.type.split('/')[0]));const root=composer();if(root&&[...root.querySelectorAll('img,video')].some(e=>!e.closest('[contenteditable="true"]')&&(e.tagName==='VIDEO'||((e.currentSrc||e.src)&&!before.has(e.currentSrc||e.src)&&e.getBoundingClientRect().width>=48))))return true;if(root&&/\b\d{1,3}\s?%/.test(root.innerText))return true;return s.total>0||/uploading|đang tải lên|processing video|đang xử lý video|正在上传|正在处理视频/i.test(composer()?.innerText||'')||all('[role="progressbar"]',composer()||document).length>0;};
   if(inputs.length){const input=inputs[0];input.files=transfer().files;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));}
   const firstWait=payload.files.some(f=>f.type.startsWith('video/'))?25000:12000;
   let took=inputs.length>0&&await wait(started,firstWait).then(()=>true,()=>false);
   if(!took){
    const target=(()=>{try{return editor();}catch{return composer()||root0;}})();
    const dt=transfer();for(const type of ['dragenter','dragover','drop'])target.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer:dt}));
    took=await wait(started,10000).then(()=>true,()=>false);
   }
   if(!took)throw Error('Facebook không nhận tệp media (đã thử ô tải '+inputs.length+' và kéo-thả). Bot chưa đăng.');
   for(const f of payload.files)if(f.transferId)globalThis.__deskStagedFiles?.delete(f.transferId);
   }
   // Once the previews are ready, check and commit revalidate them before clicking Post.
   const videoUpload=payload.files.some(f=>f.type.startsWith('video/'));
   let diagnostic='';const start=Date.now();while(Date.now()-start<(videoUpload?900000:120000)){cancel();const root=composer();if(!root)throw Error('Hộp soạn bị đóng khi tải media.');
    if(all('[role="alert"]',root).some(e=>/failed|error|không thể|lỗi|失败|出错|无法/i.test(e.innerText)))throw Error('Facebook báo lỗi tải media.');
    const expected=payload.files.map(f=>f.type.split('/')[0]),snapshot=mediaState(expected);
    diagnostic=snapshot.reason;
    if(snapshot.ready){
     const proof={id:crypto.randomUUID(),jobId:payload.jobId,token:payload.token,expected,count:snapshot.count};const checked=globalThis.__deskUploadCaption;if(checked?.jobId===payload.jobId&&checked.token===payload.token)proof.captionVerified=checked.text;globalThis.__deskMediaProof=proof;
     document.documentElement.dataset.facebookDeskMedia=JSON.stringify({jobId:payload.jobId,count:snapshot.count});return {ok:true,count:snapshot.count,proofId:proof.id};
    }
    await sleep(videoUpload?750:250);
   }throw Error('Chưa xác minh đủ media tải xong ['+diagnostic+']. Bot chưa đăng; kiểm tra tab Facebook.');
  }
  if(action==='pick'){
   const type=payload.field;const patterns=type==='location'?[/^(location|check in|địa điểm|check-in)$/i]:type==='feeling'?[/^(feeling\/activity|cảm xúc\/hoạt động|cảm xúc)$/i]:[/^(people|tag people|tag friends|gắn thẻ người khác|gắn thẻ bạn bè|với ai)$/i];
   let query=payload.value;const english=(document.documentElement.lang||'').startsWith('en');
   if(english&&type==='feeling'){const aliases={'vui vẻ':'happy','hạnh phúc':'happy','biết ơn':'thankful','hào hứng':'excited','buồn':'sad','tự hào':'proud','thư giãn':'relaxed','mệt mỏi':'tired','may mắn':'lucky','bình yên':'peaceful'};query=aliases[norm(query)]||query;}
   if(english&&type==='location')query=query.replace(/Hàn Quốc/gi,'South Korea').replace(/Nhật Bản/gi,'Japan').replace(/Việt Nam/gi,'Vietnam');
   if(type==='location'&&payload.repair==='city')query=query.split(',')[0].trim();
   if(type==='location'&&payload.repair==='translated')query=query.replace(/Hàn Quốc/gi,'South Korea').replace(/Nhật Bản/gi,'Japan').replace(/Việt Nam/gi,'Vietnam');
   let personUrl='';if(type==='people'&&query.includes('|')){const parts=query.split('|').map(x=>x.trim());query=parts[0];personUrl=parts[1]||'';}
   botClick(find(patterns,composer()));const searches=()=>all('input,[contenteditable="true"]',document).filter(e=>/search feelings|search for friends|where are you|tìm.*cảm xúc|tìm.*bạn|bạn đang ở đâu|tìm kiếm địa điểm/i.test(label(e)+' '+(e.getAttribute('placeholder')||'')));
   const field=await wait(()=>searches().length===1&&searches()[0]);inputValue(field,query);await sleep(1200);
   const options=()=>all('[role="option"]');await wait(()=>options().length);
   const values=options().map(e=>({label:label(e),name:(e.innerText||'').split('\n')[0].trim(),id:e.id||'',url:e.querySelector('a[href]')?.href||''}));
   const wanted=norm(query);let matches=options().filter(e=>norm((e.innerText||'').split('\n')[0])===wanted||norm(label(e).replace(/^(Tag|Gắn thẻ)\s+/i,'').split(', Profile')[0])===wanted);
   if(personUrl)matches=matches.filter(e=>all('a[href]',e).some(a=>profile(a.href)===profile(personUrl))||e.id===new URL(personUrl).searchParams.get('id'));
   if(payload.choiceId)matches=options().filter(e=>e.id===payload.choiceId);
   if(type==='location'&&(matches.length!==1||payload.repair==='city')){
    const nodes=options().slice(0,30);
    const describe=e=>[label(e),e.innerText].filter(Boolean).join(' | ').slice(0,400);
    const descriptions=nodes.map(describe);
    let selected;
    try{selected=nodes[await aiIndex('location',descriptions)];}
    catch(err){
     // Equivalent localized city labels are also usable if Gemini is unavailable.
     const compact=s=>norm(s).replace(/[,\s]+/g,'');
     selected=nodes.find(e=>compact((e.innerText||label(e)).split('\n')[0])===compact(payload.repair==='city'?payload.value:query));
     if(!selected)throw err;
    }
    if(!options().includes(selected)||describe(selected)!==descriptions[nodes.indexOf(selected)])throw Error('Facebook vừa đổi danh sách địa điểm. Thử lại bài này.');
    matches=[selected];
   }
   if(matches.length!==1)return {ok:false,needsChoice:true,error:'Không tìm thấy một lựa chọn duy nhất cho '+payload.value,options:values,field:type};
   const chosen=matches[0],chosenLabel=(chosen.innerText||label(chosen)).split('\n')[0].trim();botClick(chosen);await sleep(400);
   if(type==='people'){const done=buttons().filter(e=>/^(done|xong)$/i.test(label(e)));if(done.length===1)botClick(done[0]);}
   await wait(()=>!all('input').some(e=>visible(e)&&e===field));
   // Must see selected value outside the result list/search input.
   const root=composer();if(!root||!norm(root.innerText).includes(norm(chosenLabel))){const previews=all('[aria-label="Post preview"],[aria-label="Xem trước bài viết"]');if(!previews.some(e=>norm(e.innerText).includes(norm(chosenLabel))))throw Error('Chưa xác nhận Facebook áp dụng '+chosenLabel);}
   return {ok:true,selected:chosenLabel,id:chosen.id||'',field:type};
  }
  if(action==='check'){
   await advanceEditReel();
   // Tab vừa được đưa lên lại có thể cần vài giây để Facebook vẽ lại ảnh xem trước.
   if((payload.expectedMedia||[]).length)await wait(()=>mediaState(payload.expectedMedia).ready,20000).catch(()=>{});
   assertMedia();checkAudiencePolicy();
   if(!captionMatches())throw Error('Nội dung thay đổi trước khi đăng.');
   await advancePublish();checkAudiencePolicy();await waitPublish();
   const root=composer();for(const entry of payload.applied||[])if(!norm(root.innerText).includes(norm(entry.selected)))throw Error('Thông số bị mất trước khi đăng: '+entry.selected);
   return {ok:true,uiDiagnostic:publishDiagnostic()};
  }
  if(action==='commit'){
   assertMedia();checkAudiencePolicy();
   if(!captionMatches())throw Error('Nội dung đã thay đổi; dừng trước khi đăng.');
   let root=composer();for(const entry of payload.applied||[])if(!norm(root.innerText).includes(norm(entry.selected)))throw Error('Thông số chưa được áp dụng: '+entry.selected);
   let b;
   if(globalThis.__deskSubmitAttempt?.jobId===payload.jobId&&globalThis.__deskSubmitAttempt.token===payload.token)throw Error('Lượt này đã gửi thao tác bấm Đăng; không bấm lần hai.');
   let permission;const permitStart=Date.now();
   do{
    // 3.8.6.3: log thật có lượt kẹt ~2 giờ ở bước này. Quá 5 phút thì dừng TRƯỚC khi bấm (an toàn, tự thử lại).
    if(Date.now()-permitStart>300000)throw Error('Chờ quyền bấm Đăng quá 5 phút (giãn cách thao tác chưa mở). Chưa bấm Đăng.');
    cancel();const restriction=globalThis.deskRestriction?.();if(restriction)throw Error(restriction);
    if(!captionMatches())throw Error('Ô soạn đã thay đổi trong thời gian chờ.');assertMedia();root=composer();
    b=await waitPublish();
    await checkActor();
    const mediaProof=assertMedia(),audienceProof=checkAudiencePolicy();permission=await chrome.runtime.sendMessage({type:'bot-permit',jobId:payload.jobId,token:payload.token,mediaProof,audienceProof});if(permission?.data?.waitMs){let left=Math.min(120000,permission.data.waitMs);while(left>0){const part=Math.min(250,left);await sleep(part);left-=part;cancel();}}
   }while(permission?.data?.waitMs);
   if(!permission?.ok)throw Error(permission?.error||'Bot đã dừng hoặc lượt đăng đã được sử dụng.');
   const noticeLinks=()=>Array.from(document.querySelectorAll('[role="alert"] a[href],[role="status"] a[href],[aria-live="polite"] a[href],[aria-live="assertive"] a[href]'))
    .filter(a=>!a.closest('article,[role="article"]')&&/^(view|view post|see post|view your post|查看帖子|查看你的帖子|xem|xem bài viết|xem bài viết của bạn)$/i.test(label(a)))
    .map(a=>canonical(a.href)).filter(url=>url.startsWith('https://')&&!url.includes('/photo.php?'));
   const before=new Set(noticeLinks());
   const receipt={jobId:payload.jobId,links:new Set()};
   const collect=()=>{
    const previous=receipt.links.size;
    for(const link of noticeLinks())if(!before.has(link))receipt.links.add(link);
    if(receipt.links.size!==previous)void chrome.runtime.sendMessage({type:'bot-receipt',jobId:payload.jobId,token:payload.token,links:[...receipt.links]}).catch(()=>{});
   };
   const observer=new MutationObserver(collect);
   observer.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['href','role','aria-label']});
   globalThis.__deskPostReceipt=receipt;
   setTimeout(()=>observer.disconnect(),20000);
   try{cancel();assertMedia();checkAudiencePolicy();root=composer();const snapshot=publishSnapshot(root);b=snapshot.button;if(!b||!root.contains(b)||!visible(b)||!b.isConnected||disabled(b)||!captionMatches())throw Error('Dừng an toàn: nút Đăng hoặc hộp soạn đã thay đổi.');for(const entry of payload.applied||[])if(!norm(root.innerText).includes(norm(entry.selected)))throw Error('Dừng an toàn: thông số biến mất trước khi bấm Đăng: '+entry.selected);}
   catch(error){observer.disconnect();await chrome.runtime.sendMessage({type:'bot-abort-before-click',jobId:payload.jobId,token:payload.token,reason:error.message}).catch(()=>{});throw error;}
   const publicProof=checkAudiencePolicy();globalThis.__deskSubmitAttempt={jobId:payload.jobId,token:payload.token,at:Date.now()};
   b.scrollIntoView({block:'center',inline:'nearest'});botClick(b);collect();void chrome.runtime.sendMessage({type:'bot-clicked',jobId:payload.jobId,token:payload.token}).catch(()=>{});return {ok:true,clicked:true,audienceProof:publicProof,uiDiagnostic:publishDiagnostic()};
  }
  // 3.8.7: CHẠY THỬ. Chụp cấu trúc hộp soạn (đã ẩn dữ liệu cá nhân) để dựng bộ test giống Facebook thật,
  // rồi bỏ bản nháp. Không bao giờ bấm Đăng trong hai thao tác này.
  if(action==='snapshot'){
   cancel();const root=composer();if(!root)throw Error('Không thấy hộp soạn để chụp cấu trúc.');
   const secret=[payload.actor?.name,payload.text,...String(payload.text||'').split(/\n+/)].map(norm).filter(v=>v&&v.length>=3);
   const scrub=v=>{let t=String(v||'').replace(/\s+/g,' ').trim();if(!t)return '';if(secret.some(x=>norm(t).includes(x)||x.includes(norm(t))&&norm(t).length>=6))return '[nội dung bài]';return t.replace(/\d{6,}/g,'[số]').slice(0,90);};
   const kind=src=>/^blob:/.test(src)?'blob':/^data:/.test(src)?'data':/fbcdn|scontent/.test(src)?'fbcdn':src?'khác':'';
   const outline=[];const walk=(el,depth)=>{if(outline.length>=700||depth>40)return;const r=el.getBoundingClientRect();const item={d:depth,t:el.tagName.toLowerCase()};
    const role=el.getAttribute('role');if(role)item.role=role;const aria=el.getAttribute('aria-label');if(aria)item.aria=scrub(aria);
    if(el.matches('img,video')){item.w=Math.round(r.width);item.h=Math.round(r.height);item.src=kind(el.currentSrc||el.src||el.poster||'');if(el.tagName==='IMG')item.nat=el.naturalWidth;}
    if(el.isContentEditable&&el.getAttribute('contenteditable')==='true'){item.editor=true;item.chars=(el.innerText||'').length;outline.push(item);return;}
    if(el.matches('input[type=file]'))item.accept=el.accept||'';
    if(!el.children.length){const text=(el.textContent||'').trim();if(text)item.text=scrub(text);}
    if(el.matches('button,[role=button]'))item.label=scrub(label(el));if(el.closest('[aria-disabled="true"]')===el)item.disabled=true;
    outline.push(item);for(const c of el.children)if(visible(c)||c.matches('input[type=file]'))walk(c,depth+1);};
   walk(root,0);
   const expected=payload.expectedMedia||[];
   return {ok:true,snapshot:{schema:'desk.ui-snapshot/1',at:new Date().toISOString(),language:document.documentElement.lang||'',viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},visibility:document.visibilityState,expected,media:mediaState(expected),publish:(({status,candidates,cover})=>({status,candidates,cover}))(publishSnapshot(root)),buttons:buttons(root).map(e=>scrub(label(e))).filter(Boolean),nodes:outline.length,outline}};
  }
  if(action==='discard'){
   cancel();let root=composer();if(!root)return {ok:true,discarded:true};
   const close=buttons(root).filter(e=>/^(?:đóng|close|đóng hộp thoại.*|close (?:the )?(?:composer|dialog).*)$/i.test(label(e)));
   if(!close.length)throw Error('Không thấy nút Đóng của hộp soạn để bỏ bản nháp.');
   botClick(close[0]);
   const leave=/^(?:bỏ|bỏ qua|loại bỏ|discard|leave|rời khỏi|bỏ bài viết|discard post|không lưu|don.t save|放弃|放弃帖子|不保存)$/i;
   const deadline=Date.now()+15000;
   while(Date.now()<deadline){
    await sleep(400);
    const confirm=all('[role="dialog"],[role="alertdialog"]').flatMap(d=>buttons(d)).find(e=>leave.test(label(e))&&!disabled(e));
    if(confirm){botClick(confirm);await sleep(600);}
    if(!composerCandidates().length&&!(globalThis.__deskReviewComposer?.root&&visible(globalThis.__deskReviewComposer.root)))return {ok:true,discarded:true};
   }
   throw Error('Chưa bỏ được bản nháp chạy thử; hộp soạn vẫn mở. Hãy tự đóng và chọn Bỏ.');
  }
  // 3.8.7: sau khi bấm Đăng, Facebook giữ hộp soạn ("Đang đăng…") tới khi gửi xong album/video rồi mới đóng.
  // Hộp soạn đóng mà không có báo lỗi = Facebook đã nhận bài. Runner chỉ được rời trang sau bước này:
  // bản cũ chuyển tab sang trang cá nhân để tìm link sau 12 giây, cắt ngang album/video còn đang gửi.
  if(action==='published'){
   cancel();const start=Date.now(),limit=Math.max(15000,Math.min(900000,Number(payload.timeoutMs)||120000));let closed=0;
   const failure=/không thể đăng|chưa thể đăng|không đăng được|couldn.t (?:be )?(?:post|share)|can.t (?:post|share)|something went wrong|đã xảy ra lỗi|có lỗi xảy ra|无法发布|发布失败|发送失败|出了点问题/i;
   while(Date.now()-start<limit){
    const restriction=globalThis.deskRestriction?.();if(restriction)throw Error(restriction);
    const alert=all('[role="alert"],[role="alertdialog"],[role="dialog"]').find(e=>failure.test(e.innerText||''));
    if(alert)throw Error('Facebook báo lỗi sau khi bấm Đăng: '+String(alert.innerText||'').replace(/\s+/g,' ').slice(0,160));
    const review=globalThis.__deskReviewComposer;// 3.8.9: Diễm 1 (19/12): bài đã lên ("Just now") mà bot vẫn chờ hộp soạn 3 phút. Chỉ tính phần tử ĐANG HIỆN, và hộp
    // "Post settings" đã nhớ chỉ còn mở khi vẫn còn ô soạn hoặc nút Đăng; vùng aria-live ẩn hay khung rỗng còn trong DOM không tính.
    const busy=all('[role="dialog"],[role="status"],[role="alert"],[aria-live]').filter(visible).some(e=>/đang đăng|đang tải lên|đang xử lý video|posting|uploading|processing video|(?:your )?reel is being processed|正在发布|正在上传|正在处理视频/i.test(e.innerText||'')||(e.matches('[role="dialog"]')&&e.querySelector('[role="progressbar"]')));const open=busy||composerCandidates().length>0||Boolean(review?.root&&visible(review.root)&&(draftEditors(review.root).length||buttons(review.root).some(e=>visible(e)&&publishName(e))));
    closed=open?0:closed+1;
    if(closed>=4)return {ok:true,published:true,waitedMs:Date.now()-start};
    await sleep(500);
   }
   return {ok:true,published:false,waitedMs:Date.now()-start};
  }
  if(action==='verify'){
   const wanted=flat(payload.text);const has=(el,part)=>flat(el?.innerText).includes(part);
   const prior=new Set(payload.prior||[]),clicked=new WeakSet();
   const start=Date.now();while(Date.now()-start<12000){
    const receipt=globalThis.__deskPostReceipt;
    if(receipt?.jobId===payload.jobId){
     const actorId=new URL(payload.actor.url).searchParams.get('id');
     const fresh=[...receipt.links].filter(url=>{
      const owner=new URL(url).searchParams.get('id');
      return !prior.has(url)&&(!owner||!actorId||owner===actorId);
     });
     if(fresh.length===1)return {ok:true,url:fresh[0],textMatch:true,authorMatch:true,source:'Thông báo Xem bài viết'};
    }
    if(wanted.length<12){await sleep(200);continue;}
    // Facebook can materialize timestamp hrefs on hover. Expand only a matching author's post.
    const roots=new Set(all('[role="article"],article'));for(const heading of all('h2,h3,h4,[role="heading"]')){let p=heading.parentElement;for(;p&&p!==document.body;p=p.parentElement){if(buttons(p).filter(e=>/actions for this post|hành động.*bài viết/i.test(label(e))).length>1)break;if(has(p,wanted.slice(0,80))&&buttons(p).some(e=>/actions for this post|hành động.*bài viết/i.test(label(e)))){roots.add(p);break;}}}
    for(const root of roots){if(!has(root,wanted.slice(0,80)))continue;const author=all('a[href]',root).find(a=>norm(a.innerText)&&/\/profile.php|facebook.com\/[^/?]+\/?(?:\?|$)/.test(a.href)&&profile(a.href)===profile(payload.actor.url));if(!author)continue;
     if(!has(root,wanted)){const more=buttons(root).find(e=>/^(see more|xem thêm)$/i.test(label(e)));if(more)botClick(more);}
     for(const a of all('a[href]',root)){
      if(a.hash.startsWith('#?')&&has(root,wanted)&&!clicked.has(a)&&
        !a.closest('p,[data-ad-preview="message"]')&&
        (author.compareDocumentPosition(a)&Node.DOCUMENT_POSITION_FOLLOWING)&&
        all('a[href]',root).filter(link=>link.hash.startsWith('#?')).length===1){
       clicked.add(a);a.target='_self';botClick(a);
      }
      // 3.8.10: nick chuyên nghiệp để mốc thời gian là href="?__cft__...".
      if(a.hash.startsWith('#?')||/^\?/.test(a.getAttribute('href')||'')||a.href.includes('story_fbid=')){
       a.dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}));
       a.focus({preventScroll:true});
      }
      a.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));a.dispatchEvent(new MouseEvent('mouseenter',{bubbles:true}));}
    }
    const candidates=[];for(const a of all('a[href]')){const url=canonical(a.href);if(!url||prior.has(url))continue;let root=a.closest('[role="article"],article');if(!root){let parent=a.parentElement;for(;parent&&parent!==document.body;parent=parent.parentElement){if(buttons(parent).filter(e=>/actions for this post|hành động.*bài viết/i.test(label(e))).length>1)break;if(has(parent,wanted)&&buttons(parent).some(e=>/actions for this post|hành động.*bài viết|chỉnh sửa/i.test(label(e)))){root=parent;break;}}}
     if(!root||!has(root,wanted))continue;
     const authorLinks=all('a[href]',root).filter(l=>norm(l.innerText)&&(/\/profile.php|facebook.com\/[^/?]+\/?(?:\?|$)/.test(l.href)));const firstAuthor=authorLinks[0];const author=firstAuthor&&profile(firstAuthor.href)===profile(payload.actor.url);if(!author)continue;
     const header=firstAuthor.closest('h2,h3,h4,[role="heading"]');
     if(!header||!(header.compareDocumentPosition(a)&Node.DOCUMENT_POSITION_FOLLOWING)||a.closest('p,[data-ad-preview="message"],[data-ad-rendering-role="story_message"]'))continue;
     const menu=buttons(root).find(b=>/actions for this post|hành động.*bài viết|tùy chọn.*bài viết/i.test(label(b)));
     const inHeader=menu&&(a.compareDocumentPosition(menu)&Node.DOCUMENT_POSITION_FOLLOWING);
     if(!inHeader&&!a.querySelector('time,abbr')&&!/just now|vừa xong|vừa đăng|phút|giờ|ago/i.test(label(a)))continue;
     candidates.push({url,textMatch:true,authorMatch:true,source:'Thời gian dưới tên nick'});
    }
    let unique=[...new Map(candidates.map(x=>[x.url,x])).values()];const postLinks=unique.filter(x=>/\/posts\/|story_fbid=/.test(x.url));unique=postLinks.length?postLinks:unique.filter(x=>/\/(videos|reel)\//.test(x.url));if(unique.length===1)return {ok:true,...unique[0]};if(unique.length>1)throw Error('Có nhiều link phù hợp. Không tự chọn link chưa chắc chắn.');await sleep(200);
   }return {ok:false,error:'Đã bấm Đăng nhưng chưa tìm được permalink khớp tác giả và nội dung. Không tự đăng lại.',uncertain:true};
  }
  // 3.8.8: hộp "Edit date" thật (kiểm tra 15/12/2026 trên bài thật): ô Date mở lịch (gõ chữ KHÔNG được nhận), ô Time là danh sách
  // mốc 15 phút, nút Done. Kết quả xác nhận bằng phản hồi lưu của Facebook (backdated_time) mà runner bắt ở trang, vì ngày hiển thị
  // trên bài cập nhật chậm vài phút.
  if(action==='backdate'){
   if(!payload.url||canonical(location.href)!==canonical(payload.url))throw Error('Chưa mở đúng bài để đổi ngày.');
   const wanted=norm(payload.text),articles=all('[role="article"],article');let root=articles.find(e=>norm(e.innerText).includes(wanted));if(!root)root=document.querySelector('[role="dialog"]')||document.querySelector('[role="main"]')||document.body;
   const menu=buttons(root).filter(e=>/actions for this post|hành động.*bài viết|tùy chọn.*bài viết/i.test(label(e)));if(!menu.length)throw Error('Không tìm thấy menu của bài để đổi ngày.');botClick(menu[0]);
   const edit=await wait(()=>all('[role="menuitem"]').find(e=>/^(edit date|change date|chỉnh sửa ngày|thay đổi ngày)/i.test(norm(e.innerText||label(e)))));botClick(edit);
   const isDialog=e=>/edit date|change date|chỉnh sửa ngày|thay đổi ngày/i.test(e.innerText||'');const dialog=await wait(()=>all('[role="dialog"]').find(isDialog));
   const d=new Date(payload.requestedTime);if(!Number.isFinite(d.getTime())||d.getTime()>Date.now())throw Error('Ngày cần đổi không hợp lệ.');
   const inputs=all('input',dialog);if(inputs.length<2)throw Error('Hộp Edit date không có đủ ô Date/Time.');
   // Lịch: bấm ô Date, lùi/tiến tháng tới đúng tháng, bấm ô ngày.
   const MONTHS=['january','february','march','april','may','june','july','august','september','october','november','december'];
   const calendar=()=>all('[role="dialog"]').find(e=>e.querySelector('[role="gridcell"]'));
   const header=()=>{const t=norm(calendar()?.innerText||'').toLowerCase();let m=t.match(new RegExp('('+MONTHS.join('|')+')\\s+(\\d{4})'));if(m)return Number(m[2])*12+MONTHS.indexOf(m[1]);m=t.match(/tháng\s*(\d{1,2})\D{0,8}(\d{4})/);return m?Number(m[2])*12+Number(m[1])-1:null;};
   botClick(inputs[0]);await wait(()=>calendar()&&header()!==null);
   const goal=d.getFullYear()*12+d.getMonth();
   for(let i=0;i<400&&header()!==goal;i++){const now=header();const dir=now>goal?/previous|prev|trước/i:/next|sau|tiếp/i;const nav=buttons(calendar()).find(e=>dir.test(label(e)));if(!nav)throw Error('Không tìm thấy nút chuyển tháng trên lịch.');botClick(nav);await wait(()=>header()!==now,5000);}
   if(header()!==goal)throw Error('Không chuyển lịch tới đúng tháng.');
   const cells=all('[role="gridcell"]',calendar());const num=c=>{const leaves=[...c.querySelectorAll('*')].filter(e=>!e.children.length&&/^\d{1,2}$/.test(e.textContent.trim()));return Number((leaves.pop()||c).textContent.trim().match(/\d{1,2}$/)?.[0]);};
   const nums=cells.map(num),start=nums.indexOf(1),cell=cells[start+d.getDate()-1];
   if(start<0||!cell||num(cell)!==d.getDate()||cell.getAttribute('aria-disabled')==='true')throw Error('Không chọn được ngày '+d.getDate()+' trên lịch.');
   botClick(cell.querySelector('[role="button"]')||cell);await sleep(600);
   // Giờ: mốc gần nhất trong danh sách (Facebook chỉ có bước 15 phút).
   // 3.8.9: giao diện tiếng Anh ghi giờ kiểu 12 giờ ("1:15 PM"), tiếng Việt có thể kèm "SA/CH"; bản cũ chỉ nhận "13:15"
   // nên không tìm thấy mốc giờ nào và dừng ở bước chỉnh giờ (lỗi "Facebook phản hồi quá chậm…").
   const clock=t=>{const m=norm(t).toLowerCase().replace(/\./g,'').match(/^(\d{1,2}):(\d{2})\s*(am|pm|sa|ch)?$/);if(!m)return null;let h=Number(m[1])%(m[3]?12:24);if(m[3]==='pm'||m[3]==='ch')h+=12;return h*60+Number(m[2]);};
   const time=all('input',dialog)[1];botClick(time);const options=await wait(()=>{const o=all('[role="option"],[role="menuitemradio"],[role="menuitem"],[role="listbox"] [role="button"]').filter(e=>clock(e.innerText||label(e))!==null);return o.length?o:null;});
   const mins=d.getHours()*60+d.getMinutes();const pick=options.map(o=>({o,diff:Math.abs(clock(o.innerText||label(o))-mins)})).sort((x,y)=>x.diff-y.diff)[0];
   pick.o.scrollIntoView({block:'center'});await sleep(300);botClick(pick.o);await sleep(600);
   document.documentElement.removeAttribute('data-desk-backdate');
   botClick(find([/^(done|xong|save|lưu)$/i],dialog));await wait(()=>!all('[role="dialog"]').some(isDialog),20000);
   let saved=null;for(let i=0;i<30&&!saved;i++){try{saved=JSON.parse(document.documentElement.getAttribute('data-desk-backdate')||'null');}catch{}if(!saved)await sleep(500);}
   const savedMs=Number(saved?.time)*1000;
   if(!Number.isFinite(savedMs))return {ok:false,partial:true,error:'Đã bấm Done nhưng chưa thấy Facebook xác nhận ngày mới. Kiểm tra bài theo link.'};
   if(Math.abs(savedMs-d.getTime())>15*60000)return {ok:false,partial:true,error:'Facebook lưu ngày '+new Date(savedMs).toISOString()+' khác ngày cần đổi.'};
   return {ok:true,dateVerified:true,savedTime:new Date(savedMs).toISOString()};
  }
  throw Error('Thao tác bot không hợp lệ.');
 }catch(e){return fail(e);}
}
