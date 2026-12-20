if(window.parent!==window){
 const send=document.getElementById('send-desk');
 let sending=false;
 send.hidden=false;
 send.addEventListener('click',async()=>{
  if(sending)return;
  const usePosts=typeof wantPosts!=='function'||wantPosts(),useStories=typeof wantStories==='function'&&wantStories();
  let stories=[];
  if(useStories){try{status('Đang lấy story (24 giờ + Tin nổi bật)…');stories=(window.storyEntries||await grabStories()).map(e=>JSON.stringify(e));}catch(e){status('Chưa lấy được story: '+e.message+(usePosts&&posts.length?' Vẫn đưa bài viết.':''));if(!usePosts||!posts.length)return;}}
  const list=usePosts?posts:[];
  if(!list.length&&!stories.length)return status('Chưa có bài hay story nào để đưa sang. Bấm Quét link trước.');
  // 0.2.31: bật watermark shop thì gửi ảnh đã xử lý (nhúng JPEG) thay cho link ảnh Facebook.
  const wmOn=typeof wmSettings==='function'&&wmActive(await wmSettings());
  const b64=u8=>{let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s);};
  const picsOf=post=>wmOn&&post.pics?.length?post.pics.map(p=>({src:'data:image/jpeg;base64,'+b64(p.data)})):(post.images||[]).map(src=>({src}));
  const articles=list.map(post=>({
   url:post.url,
   blocks:researchLines([{
    ...post,
    pics:picsOf(post)
   }],document.getElementById('commentMode').value).filter(line=>!line.commentImage&&!line.t.startsWith('Kiểm tra media:')).map(line=>({
    depth:line.depth||0,
    runs:[line.im?{image:line.im.src}:{text:line.t}]
   }))
  }));
  sending=true;
  send.disabled=true;
  status('Đang chuyển bài sang bản nháp FB Desk…');
  window.parent.postMessage({type:'research-import',articles,stories},location.origin);
 });
 window.addEventListener('message',event=>{
  if(event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='research-import-result')return;
  sending=false;
  send.disabled=false;
  const {ok,result,error}=event.data;
  if(ok&&typeof markTaken==='function')markTaken(posts);status(ok?'Đã thêm '+result.added+' bản nháp · '+result.skipped+' bài đã có'+(result.stories!=null?' · '+result.stories+' story':'')+'.':'Chưa chuyển được: '+error);
 });
}
