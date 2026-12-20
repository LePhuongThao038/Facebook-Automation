// Post Research 0.2.26.9: caption có nút "Xem thêm" / "Ẩn bớt" bên trong phải đọc được từ bài gốc.
// Lỗi cũ: khối caption bị loại vì có nút bên trong, nên Post Research dùng bản xem trước bị cắt ở dòng thời gian (kết thúc "…"),
// và mọi bài đó bị FB Desk chặn "caption rút gọn". Chạy THẬT caption.js + scan.js (Chrome + Playwright).
// Chạy: node tests/caption-expander-0226.mjs
import assert from 'node:assert/strict';
import {splitPosts} from '../scenario.js';
import {facebookBot} from '../facebook-bot.js';
import {createJob} from '../automation-model.js';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
let require=createRequire(import.meta.url);
try{require.resolve('playwright');}catch{require=createRequire(process.env.USERPROFILE+'/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/package.json');}
const {chromium}=require('playwright');
const dir=process.env.RESEARCH_DIR?new URL(process.env.RESEARCH_DIR):new URL('../post-research/',import.meta.url);
const caption=readFileSync(new URL('caption.js',dir),'utf8'),scan=readFileSync(new URL('scan.js',dir),'utf8');
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const results=[];
const FULL='TUYỂN SINH LỚP TOEIC FOUNDATION 23/12 KHAI GIẢNG\n- Sĩ số: 10-12 người\n- Hình thức: onl qua Zoom\nChúc mọi người cuối tuần mưa mát lạnh vui vẻ';
const SHORT='TUYỂN SINH LỚP TOEIC FOUNDATION 23/12 KHAI GIẢNG…';
// Khối caption như Facebook: bản thu gọn + nút "Xem thêm"; bấm thì thành bản đầy đủ + nút "Ẩn bớt".
const captionBlock=`<div dir="auto" id="cap"><span id="capText">${SHORT}</span> <div role="button" tabindex="0" id="more">Xem thêm</div></div>
<script>document.getElementById('more').onclick=function(){document.getElementById('capText').innerText=${JSON.stringify(FULL)};this.innerText='Ẩn bớt';};</script>`;
const comment=`<div role="article" aria-label="Bình luận dưới tên Thư Nguyễn"><a href="https://www.facebook.com/thu">Thư Nguyễn</a><div dir="auto">cô cho em đăng kí ạ</div><div role="button">Thích</div><div role="button">Xem thêm</div></div>`;
async function page(url,html){
 const ctx=await browser.newContext();const p=await ctx.newPage();
 await p.route('**/*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><html lang="vi"><head><meta charset="utf-8"></head><body>'+html+'</body></html>'}));
 await p.goto(url);await p.addScriptTag({content:caption});await p.addScriptTag({content:scan});return {p,ctx};
}
// 1) Trang video/Reel (không có khối "message"): đọc caption sau khi mở "Xem thêm".
{
 const {p,ctx}=await page('https://www.facebook.com/yenzo22501/videos/623384932561556/','<div role="main"><h2><a href="https://www.facebook.com/yenzo22501">Nguyễn Yến</a></h2>'+captionBlock+'<div dir="auto"><div role="button">Thích</div><div role="button">Bình luận</div></div>'+comment+'</div>');
 const before=await p.evaluate(()=>researchCaption.read(document.querySelector('[role=main]')));
 assert.equal(before.partial,true);assert.match(before.text,/KHAI GIẢNG…$/);
 await p.click('#more');
 const after=await p.evaluate(()=>researchCaption.read(document.querySelector('[role=main]')));
 assert.equal(after.text,FULL);assert.equal(after.partial,false);assert.ok(!/Ẩn bớt|…/.test(after.text));
 await ctx.close();
 results.push('Trang video/Reel: caption có nút "Xem thêm"/"Ẩn bớt" đọc được đủ, không còn "…", không lẫn chữ nút');
}
// 2) Trang ảnh: researchScan('post') bấm "Xem thêm" trong khung bên phải rồi đọc caption đầy đủ.
{
 const {p,ctx}=await page('https://www.facebook.com/photo/?fbid=3188903534641189','<div role="main"><img src="https://scontent.xx.fbcdn.net/a.jpg" width="600" height="600"></div>'+
  '<div role="complementary"><h2><a href="https://www.facebook.com/yenzo22501">Nguyễn Yến</a></h2><div dir="auto">8 Tháng 11 lúc 02:40, xem bài viết</div>'+captionBlock+comment+'</div>');
 const r=await p.evaluate(()=>globalThis.researchScan('post'));
 assert.equal(r.body,FULL);assert.equal(r.captionPartial,false);assert.equal(r.captionMethod,'photo-panel');
 await ctx.close();
 results.push('Trang ảnh: khung bên phải đọc đủ caption (bài 2 Docs "yến 5": 49 ký tự kèm "…" → đủ)');
}
// 3) Khối chứa nút THẬT (Thích, Bình luận) vẫn bị loại, không bị nhận nhầm là caption.
{
 const {p,ctx}=await page('https://www.facebook.com/yenzo22501/videos/1/','<div role="main"><div dir="auto">Bài không caption <div role="button">Thích</div></div></div>');
 const r=await p.evaluate(()=>researchCaption.read(document.querySelector('[role=main]')));
 assert.equal(r.text,'');
 await ctx.close();
 results.push('Khối có nút thật (Thích/Bình luận) vẫn không được nhận là caption');
}
{
 const tagged='<div role="article" aria-label="Bình luận dưới tên Nguyễn Yến"><a href="/yenzo22501">Nguyễn Yến</a><div dir="auto"><span dir="auto"><a href="/profile.php?id=123">Tên được tag</a></span> Cảm ơn <span aria-label="Của tác giả">của tác giả</span><img alt="❤️"> <a href="https://example.com">example.com</a></div></div>';
 const {p,ctx}=await page('https://www.facebook.com/yenzo22501/posts/123456789',
  '<div role="main"><h2><a href="/yenzo22501">Nguyễn Yến</a></h2>'+captionBlock+tagged+'</div>');
 try{
  // The control can be represented as a link on Facebook.
  await p.evaluate(()=>document.querySelector('#more').setAttribute('role','link'));
  const result=await p.evaluate(()=>globalThis.researchScan('post',1));
  assert.equal(result.body,FULL);
  assert.equal(result.captionPartial,false);
  assert.equal(result.comments.length,1);
  assert.equal(result.comments[0].name,'Tác giả');
  assert.equal(result.comments[0].originalName,'Nguyễn Yến');
  assert.match(result.comments[0].text,/^Cảm ơn\s*❤️ example\.com$/);
  assert.doesNotMatch(result.comments[0].text,/Tên được tag|của tác giả/i);
 }finally{await ctx.close();}
 results.push('Tự mở caption có nút dạng link, bỏ tag và nhãn giao diện, giữ emoji, link và vai người viết');
}
{
 const reply='<div role="article" aria-label="Bình luận dưới tên Thu Thuỷ"><a href="/thuthuy">Thu Thuỷ</a><span aria-label="Của tác giả">❤️ của tác giả</span><div dir="auto" id="reply-text">Cô giáo vừa xinh… <span role="link" id="reply-more">Xem thêm</span></div></div>';
 const {p,ctx}=await page('https://www.facebook.com/yenzo22501/posts/123456789',
  '<div role="main"><h2><a href="/yenzo22501">Nguyễn Yến</a></h2><div data-ad-preview="message">Caption</div>'+reply+'</div>');
 try{
  await p.evaluate(()=>document.querySelector('#reply-more').onclick=()=>{
   document.querySelector('#reply-text').textContent='Cô giáo vừa xinh vừa có tâm. Ai đang mất gốc có thể học lại từ đầu.';
  });
  const result=await p.evaluate(()=>globalThis.researchScan('post',1));
  assert.equal(result.comments[0].name,'Thu Thuỷ');
  assert.equal(result.comments[0].originalName,'Thu Thuỷ');
  assert.equal(result.comments[0].text,'Cô giáo vừa xinh vừa có tâm. Ai đang mất gốc có thể học lại từ đầu.');
  assert.equal(result.unexpandedComments,0);
  await p.evaluate(()=>{document.querySelector('#reply-text').innerHTML='Cô giáo vừa xinh… <span role="link">Xem thêm</span>';});
  const blocked=await p.evaluate(()=>globalThis.researchScan('post',1));
  assert.equal(blocked.comments.length,0);
  assert.equal(blocked.unexpandedComments,1);
 }finally{await ctx.close();}
 results.push('Mở hết bình luận Thu Thuỷ, nhãn tim không đổi vai; bỏ bình luận nếu không mở được');
}
{
 const cdn='https://scontent.xx.fbcdn.net/';
 const input='<div role="main"><h2><a href="/owner">Chủ bài</a></h2><div data-ad-preview="message">Caption</div>'+
  '<div role="article" aria-label="Bình luận dưới tên Thu Thuỷ"><a href="/thu">Thu Thuỷ</a>'+
  '<img width="32" height="32" src="'+cdn+'avatar.jpg"><div dir="auto">Hay ❤️</div>'+
  '<a href="/photo/?fbid=123"><img width="120" height="100" alt="Ảnh chụp" src="'+cdn+'attachment.jpg"></a>'+
  '<div role="article" aria-label="Phản hồi bình luận của Thu Thuỷ dưới tên Minh"><a href="/minh">Minh</a>'+
  '<img width="100" height="100" alt="GIF" src="'+cdn+'reply.gif">'+
  '<img width="100" height="100" alt="Sticker" src="'+cdn+'sticker.png">'+
  '<a href="/videos/123456789"><video width="150" height="100" poster="'+cdn+'video.jpg"></video></a></div></div></div>';
 const {p,ctx}=await page('https://www.facebook.com/owner/posts/123456789',input);
 try{
  await p.addScriptTag({content:readFileSync(new URL('groups.js',dir),'utf8')});
  const {result,lines}=await p.evaluate(async()=>{
   const result=await globalThis.researchScan('post',1);
   return {result,lines:researchLines([{...result,url:location.href}],'original')};
  });
  assert.equal(result.comments[0].text,'Hay ❤️');
  assert.deepEqual(result.comments[0].attachments.map(x=>x.kind),['image']);
  assert.equal(result.comments[1].depth,1);
  assert.deepEqual(result.comments[1].attachments.map(x=>x.kind),['gif','sticker','video']);
  const [post]=splitPosts(lines.map(line=>({runs:[{text:line.t}],depth:line.depth||0})),{key:'media-test',url:'https://www.facebook.com/owner/posts/123456789'});
  assert.equal(post.comments.length,2);
  assert.deepEqual(post.commentMedia[1].map(x=>x.kind),['gif','sticker','video']);
  assert.equal(post.media.length,0);
 }finally{await ctx.close();}
 results.push('Ảnh, GIF, sticker và video theo đúng bình luận; avatar bị loại; metadata đi qua định dạng Docs');
}
{
 const wrapper='https://www.facebook.com/yenzo22501/posts/123456789';
 const original='https://www.facebook.com/fujimartvietnam/videos/567847585167439/';
 const html='<main role="main"><article role="article"><h2><a href="/yenzo22501">Nguyễn Yến</a></h2><a href="'+wrapper+'">10 Tháng 10</a>'+
  '<div data-ad-preview="message">Caption của lượt chia sẻ</div>'+
  '<section><h3><a href="/fujimartvietnam">Siêu thị FujiMart</a></h3><div data-ad-preview="message">Caption của FujiMart</div>'+
  '<a href="'+original+'"><video width="150" height="100"></video></a><article role="article" aria-label="Bình luận dưới tên Bình"><a href="/binh">Bình</a><div dir="auto">Bình luận của bài gốc</div></article></section>'+
  '<article role="article" aria-label="Bình luận dưới tên Bình"><a href="/binh">Bình</a><a href="'+original+'?comment_id=91">Một phút</a><div dir="auto">Bình luận gốc nằm ngoài thẻ ảnh</div></article>'+
  '<article role="article" aria-label="Bình luận dưới tên Thu Thuỷ"><a href="/thu">Thu Thuỷ</a><a href="/permalink.php?story_fbid=123456789&id=17&comment_id=92">Một phút</a><div dir="auto">Bình luận trên lượt chia sẻ</div></article></article></main>';
 const {p,ctx}=await page(wrapper,html);
 try{
  await p.addScriptTag({content:readFileSync(new URL('groups.js',dir),'utf8')});
  const {profile,result,lines}=await p.evaluate(async()=>{
   const profile=await globalThis.researchScan('profileStep',1);
   const result=await globalThis.researchScan('post',1);
   return {profile,result,lines:researchLines([{...result,url:location.href}],'original')};
  });
  assert.equal(profile.rows[0].url,wrapper);
  assert.equal(profile.rows[0].sharedOriginalUrl,original);
  assert.equal(result.sourceKind,'share');
  assert.equal(result.commentSourceUrl,wrapper);
  assert.equal(result.body,'Caption của lượt chia sẻ');
  assert.equal(result.video,false);
  assert.deepEqual(result.comments.map(c=>c.text),['Bình luận trên lượt chia sẻ']);
  const [post]=splitPosts(lines.map(line=>({runs:[{text:line.t}],depth:line.depth||0})),{key:'share-test',url:wrapper});
  assert.equal(post.sharedOriginalUrl,original);
  assert.equal(post.sourcePostUrl,wrapper);
  assert.equal(post.sourceKind,'share');
  assert.equal(post.media.length,0);
 }finally{await ctx.close();}
 results.push('Bài chia sẻ giữ hai permalink, caption và bình luận của lượt chia sẻ');
}
{
 const cards=Array.from({length:12},(_,i)=>'<article role="article"><h2><a href="/owner">Chủ bài</a></h2>'+
  '<a href="/owner/posts/'+(123456780+i)+'">Ngày đăng</a><div data-ad-preview="message">Bài '+i+'</div></article>').join('');
 const {p,ctx}=await page('https://www.facebook.com/owner','<main role="main">'+cards+'</main>');
 try{
  const {first,next}=await p.evaluate(async()=>{
   const first=await globalThis.researchScan('profileStep',5);
   const next=await globalThis.researchScan('profileStep',5,first.rows.map(row=>row.url));
   return {first,next};
  });
  assert.equal(first.rows.length,5);
  assert.equal(next.rows.length,5);
  assert.equal(new Set([...first.rows,...next.rows].map(row=>row.url)).size,10);
 }finally{await ctx.close();}
 results.push('Lượt đầu và lượt Quét thêm đều trả đúng 5 bài, không trùng');
}
{
 const wrapper='https://www.facebook.com/owner/posts/123456789';
 const html='<main role="main"><article><h2><a href="/owner">Chủ bài</a></h2><a href="'+wrapper+'">Ngày đăng</a>'+
  '<div data-ad-preview="message">Caption còn đọc được</div><aside><div>This content isn’t available right now</div></aside>'+
  '<article role="article" aria-label="Bình luận dưới tên Thu Thuỷ"><a href="/thu">Thu Thuỷ</a><div dir="auto">Bình luận trên lượt chia sẻ</div></article></article></main>';
 const {p,ctx}=await page(wrapper,html);
 try{
  await p.addScriptTag({content:readFileSync(new URL('groups.js',dir),'utf8')});
  const {result,lines}=await p.evaluate(async()=>{
   const result=await globalThis.researchScan('post',1);
   return {result,lines:researchLines([{...result,url:location.href}],'original')};
  });
  assert.equal(result.sourceKind,'share');
  assert.equal(result.sharedOriginalUnavailable,true);
  assert.equal(result.sharedOriginalUrl,'');
  assert.equal(result.body,'Caption còn đọc được');
  assert.equal(result.comments[0].text,'Bình luận trên lượt chia sẻ');
  const [post]=splitPosts(lines.map(line=>({runs:[{text:line.t}],depth:line.depth||0})),{key:'unavailable-share',url:wrapper});
  assert.equal(post.sourceKind,'share');
  assert.equal(post.sharedOriginalUnavailable,true);
  assert.equal(post.media.length,0);
 }finally{await ctx.close();}
 results.push('Bài gốc không khả dụng: giữ caption và bình luận của lượt chia sẻ, đi qua định dạng Docs');
}
{
 const source='https://www.facebook.com/fujimartvietnam/videos/567847585167439';
 const captionText='Caption trên tường #FujiMart';
 const actor={name:'Test',uid:'1234567',url:'https://www.facebook.com/profile.php?id=1234567'};
 const job=createJob({id:'share-draft',state:'draft',sourceKind:'share',sharedOriginalUrl:source,
  text:captionText,captionState:'present',media:[]},{},actor,[]);
 assert.deepEqual(job.expectedMedia,[]);
 const {p,ctx}=await page(source,'<button id="share">Chia sẻ bài viết</button>');
 try{
  await p.evaluate(({source})=>{
   document.cookie='c_user=1234567; path=/';
   globalThis.testMessages=[];
   globalThis.chrome.runtime={sendMessage:async msg=>{testMessages.push(msg);return {ok:true,data:true};}};
   document.querySelector('#share').onclick=()=>{
    document.querySelector('#share').remove();
    document.body.insertAdjacentHTML('beforeend','<div role="menu"><button role="menuitem">Chia sẻ lên bảng feed</button></div>');
    document.querySelector('[role=menuitem]').onclick=()=>{
     document.querySelector('[role=menu]').remove();
     document.body.insertAdjacentHTML('beforeend','<div role="dialog" aria-label="Chia sẻ"><a href="'+source+'">FujiMart</a><div contenteditable="true" role="textbox"></div><button id="submit">Chia sẻ ngay</button></div>');
     document.querySelector('#submit').onclick=()=>{
      document.querySelector('[role=dialog]').remove();
      document.body.insertAdjacentHTML('beforeend','<p role="alert">Đã chia sẻ bài viết. <a href="/owner/posts/123456789">Xem bài viết</a></p>');
     };
    };
   };
  },{source});
  const run=action=>p.evaluate(({fn,action,payload})=>(0,eval)('('+fn+')')(action,payload),
   {fn:facebookBot.toString(),action,payload:{jobId:job.id,token:job.token,actor,text:captionText,sourceUrl:source}});
  const opened=await run('share-open');assert.equal(opened.ok,true,opened.error);
  assert.equal(await p.locator('[contenteditable]').innerText(),captionText);
  assert.equal(await p.evaluate(()=>testMessages.length),0);
  const committed=await run('share-commit');assert.equal(committed.ok,true,committed.error);
  const done=await run('share-published');assert.equal(done.url,'https://www.facebook.com/owner/posts/123456789');
  assert.deepEqual(await p.evaluate(()=>testMessages.map(m=>m.type)),['bot-permit','bot-clicked']);
 }finally{await ctx.close();}
 results.push('FB Desk mở Chia sẻ lên bảng feed, giữ hashtag, xin phép một lần và đọc xác nhận');
}
await browser.close();
console.log('PASS caption-expander-0226');for(const x of results)console.log(' ✓',x);
