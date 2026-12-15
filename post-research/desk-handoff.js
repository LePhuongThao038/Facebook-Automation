if(window.parent!==window){
 const send=document.getElementById('send-desk');
 let sending=false;
 send.hidden=false;
 send.addEventListener('click',()=>{
  if(sending||!posts.length)return;
  const articles=posts.map(post=>({
   url:post.url,
   blocks:researchLines([{
    ...post,
    pics:(post.images||[]).map(src=>({src}))
   }],document.getElementById('commentMode').value).filter(line=>!line.commentImage&&!line.t.startsWith('Kiểm tra media:')).map(line=>({
    depth:line.depth||0,
    runs:[line.im?{image:line.im.src}:{text:line.t}]
   }))
  }));
  sending=true;
  send.disabled=true;
  status('Đang chuyển bài sang bản nháp FB Desk…');
  window.parent.postMessage({type:'research-import',articles},location.origin);
 });
 window.addEventListener('message',event=>{
  if(event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='research-import-result')return;
  sending=false;
  send.disabled=false;
  const {ok,result,error}=event.data;
  status(ok?'Đã thêm '+result.added+' bản nháp · '+result.skipped+' bài đã có.':'Chưa chuyển được bài: '+error);
 });
}
