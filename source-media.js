// Refresh source media without erasing local caption edits or reopening published posts.
export function refreshSourceMedia(d,old,next){
 const jobs=(d.bot?.jobs||[]).filter(j=>j.postId===old.id);
 if(old.state==='success'||jobs.some(j=>j.state==='success'))return 'published';
 if(next.sourceKind==='share'){
  if(jobs.some(j=>['running','verifying','unknown','partial'].includes(j.state))){
   old.mediaRefreshPending=true;
   return 'pending';
  }
  const snapshot=structuredClone(next);
  const edited=old.sourceKind==='share'&&old.captionEdited;
  const caption=edited?{text:old.text,blocks:old.blocks,captionEdited:true,captionState:old.captionState,captionPartial:old.captionPartial}:{captionEdited:false};
  Object.assign(old,snapshot,caption,{state:'draft',original:structuredClone(next),mediaRefreshPending:false});
  for(const job of jobs.filter(job=>job.state==='queued')){
   job.state='cancelled';
   job.stage='source-media-refreshed';
  }
  return 'refreshed';
 }
 // 0.2.26.3: bài ảnh không được giữ media video dư thừa từ lần quét cũ.
 if(next.sourceKind==='post'&&!next.missingVideo){
  const hadVideo=(old.media||[]).some(m=>m.type==='video');
  const nextMedia=(next.media||[]).filter(m=>m.type!=='video');
  if(hadVideo){old.media=structuredClone(nextMedia);old.missingVideo=false;old.sourceKind='post';old.original={...(old.original||next),media:structuredClone(nextMedia),sourceImageCount:next.sourceImageCount??nextMedia.filter(m=>m.type==='image').length};for(const j of jobs.filter(j=>j.state==='queued'))j.state='cancelled';return 'refreshed';}
 }
 const incoming=(next.media||[]).filter(m=>m.type==='image').length,previous=(old.media||[]).filter(m=>m.type==='image').length;
 const expected=Math.max(next.sourceImageCount??incoming,(old.original?.media||[]).filter(m=>m.type==='image').length,old.mediaReadError?old.sourceImageCount||0:0);
 if(jobs.some(j=>['running','verifying','unknown','partial'].includes(j.state))){old.mediaRefreshPending=true;return 'pending';}
 if(next.mediaReadError||incoming<expected||incoming<previous){
  old.mediaReadError=true;old.mediaAudit={expectedImages:Math.max(expected,previous),parsedImages:incoming,storedImages:previous,reason:'Không tự xóa ảnh cũ khi lần đọc mới thiếu ảnh.'};
  if(d.bot){d.bot.enabled=false;d.bot.pauseReason='Đọc Docs thiếu ảnh. Đã giữ ảnh cũ và dừng hàng chờ.';}
  for(const j of jobs.filter(j=>j.state==='queued'))j.state='cancelled';
  old.state='error';return 'blocked';
 }
 const changed=JSON.stringify(old.media||[])!==JSON.stringify(next.media||[]);
 if(!changed){old.sourceImageCount=expected;old.mediaReadError=false;old.mediaRefreshPending=false;old.missingVideo=next.missingVideo;old.sourceKind=next.sourceKind;old.mediaAudit={expectedImages:expected,parsedImages:incoming,storedImages:incoming};return 'unchanged';}
 old.media=structuredClone(next.media);old.sourceImageCount=expected;old.mediaReadError=false;old.mediaRefreshPending=false;old.missingVideo=next.missingVideo;old.sourceKind=next.sourceKind;
 old.original={...(old.original||next),media:structuredClone(next.media),sourceImageCount:expected};
 old.mediaAudit={expectedImages:expected,parsedImages:incoming,storedImages:incoming};
 for(const j of jobs.filter(j=>j.state==='queued')){j.state='cancelled';j.stage='source-media-refreshed';}
 if(jobs.some(j=>j.stage==='source-media-refreshed')){old.state='draft';d.bot.enabled=false;d.bot.plan=null;d.bot.pauseReason='Ảnh nguồn đã cập nhật. Xếp lịch lại phần chưa đăng để dùng đúng tệp mới.';}
 return previous===0&&incoming>0?'recovered':'refreshed';
}
