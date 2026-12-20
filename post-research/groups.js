function commentGroup(name, messages, post) {
  const words = name.normalize('NFC').toLowerCase().split(/[^\p{L}]+/u);
  const text = messages.join('\n').normalize('NFC').toLowerCase();
  const sales = /dịch vụ|sản phẩm|bán|đặt hàng|chốt đơn|tư vấn|workshop|khóa học|khoá học|báo giá|mở đơn|tuyển sinh/i.test(post);
  if (sales && /giá (?:bao nhiêu|sao|thế nào)|bao tiền|báo giá|xin giá|đặt (?:mua|hàng)|chốt (?:đơn|cho)|xin (?:thông tin|tư vấn)|còn hàng|đăng ký|bên (?:anh|chị|mình) có|mua ở đâu|xin mua/i.test(text)) return 'Khách hàng';
  if (/^(?:mẹ|bố|ba|ông nội|bà nội|ông ngoại|bà ngoại)\s/u.test(words.join(' ')) || /(?:mẹ|bố|ba) (?:hiểu|dặn|nhớ|tự hào về) con|con (?:trai|gái) của (?:mẹ|bố|ba)/u.test(text)) return 'Người thân bậc trên';
  if (/^(?:thầy|sư phụ|cô giáo)\s/u.test(words.join(' ')) || /(?:thầy|sư phụ) (?:dặn|khuyên|mong) (?:em|con|trò)/u.test(text)) return 'Sư phụ';
  const femaleNames = /^(?:thị|thuỳ|thùy|thuý|thúy|huyền|trang|hương|lan|mai|ngọc|thảo|nhung|linh|yến|quỳnh|my|nhi|dung|hạnh|liên|loan|oanh|nga|ngân|diễm|tuyết|chi|trâm|phượng|hồng|diệu|trinh)$/u;
  const female = words[0] === 'chị' || words[0] === 'cô' || (words[0] !== 'anh' && (words.includes('thị') || femaleNames.test(words.at(-1)) || words.some(w => /^(?:huyền|quỳnh|diễm|thùy|thuỳ|thúy|thuý)$/.test(w))));
  if (/^(?:chị|cô)\s/u.test(name.toLowerCase()) || /(?:cho chị|chị (?:chúc|mừng|thấy|nhớ|hỏi))/.test(text)) return 'Đàn chị';
  if (/^anh\s/u.test(name.toLowerCase()) || /(?:cho anh|anh (?:chúc|mừng|nhớ)) (?:em|chú)/.test(text)) return 'Đàn anh';
  if (/(?:giỏi|đẹp|tuyệt|chúc mừng|nhé|nhỉ|cố lên) (?:quá )?(?:em|chú)(?:[\s!.?,]|$)|(?:ông em|em zai)/.test(text)) return female ? 'Đàn chị' : 'Đàn anh';
  if (/(?:^|\s)(?:em|e) (?:thấy|xin|chúc|muốn|hỏi|theo|cảm ơn)|(?:^|\s)(?:anh|chị|thầy|sư phụ)(?:[\s,!.?]|$)| ạ(?:[\s!.?,]|$)/.test(text)) return female ? 'Đàn em nữ' : 'Đàn em nam';
  return female ? 'Bạn nữ' : 'Bạn nam';
}

function groupedComments(post) {
  const comments = post.comments || [];
  const people = new Map(), groups = new Map();
  const identity = c => c.personKey || (c.originalName || c.name).trim().normalize('NFC').toLowerCase();
  const author = c => c.isAuthor || c.name === 'Tác giả';
  for (const c of comments) {
    if (author(c)) continue;
    const key = identity(c);
    if (!people.has(key)) people.set(key, {name:c.name, messages:[]});
    people.get(key).messages.push(c.text);
  }
  for (const person of people.values()) {
    const group = commentGroup(person.name, person.messages, post.body || '');
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(person);
  }
  for (const [group, members] of groups) {
    members.forEach((person, i) => person.label = members.length === 1 ? group : group + ' ' + (i+1));
  }
  return comments.map(c => ({...c, name:author(c) ? 'Tác giả' : people.get(identity(c)).label}));
}

function* researchSections(posts, mode = document.getElementById('commentMode').value) {
  yield {title:'Phần 1 – Bài viết',kind:'posts',items:posts};
  yield {title:'Phần 2 – Bình luận',kind:'comments',items:posts.map(post=>{
    const grouped=groupedComments(post);
    return {...post,comments:(post.comments||[]).map((c,i)=>{
      const original=c.isAuthor||c.name==='Tác giả'?'Tác giả':c.originalName||c.name;
      return {...c,name:mode==='group'?grouped[i].name:mode==='original'?original:grouped[i].name===original?original:grouped[i].name+' ('+original+')'};
    })};
  })};
}
// One shared output contract for Word, clipboard and native Google Docs.
function researchLines(posts,mode,offset=0){
 const lines=[];
 for(const section of researchSections(posts,mode)){
  lines.push({t:section.title,h:true});
  section.items.forEach((post,i)=>{
   const number=offset+i+1;
   if(section.kind==='posts'){
    lines.push({t:'Bài '+number,h:true},{t:'Mã nguồn: '+post.url});
    if(post.sourceKind==='share'||post.sharedOriginalUrl){
     lines.push({t:'Loại bài: share'});
     if(post.sharedOriginalUrl)lines.push({t:'Link gốc được chia sẻ: '+post.sharedOriginalUrl,url:post.sharedOriginalUrl});
     if(post.sharedOriginalUnavailable)lines.push({t:'Trạng thái bài gốc: không khả dụng'});
    }
    // 0.2.27: ngày giờ đăng gốc (giờ Việt Nam). FB Desk dùng dòng này để đổi ngày bài sau khi đăng lại.
    if(post.postedAt){const t=new Date(new Date(post.postedAt).getTime()+7*3600000).toISOString();lines.push({t:'Ngày đăng gốc: '+t.slice(8,10)+'/'+t.slice(5,7)+'/'+t.slice(0,4)+' '+t.slice(11,16)+' (GMT+7)'});}
    if(post.location)lines.push({t:'Địa điểm: '+post.location});
    lines.push({t:'Trạng thái caption: '+(post.body?.trim()?'present':post.captionState==='no_caption'?'no_caption':'unreadable')},{t:'Kiểm tra caption: '+JSON.stringify({partial:Boolean(post.captionPartial),evidence:post.captionEvidence||'source-text'})});
    lines.push({t:'Nội dung bài:'},{t:post.body||''});
    for(const im of post.pics||[])lines.push({t:'',im});
    // Mỗi video một dòng Media JSON, sourceUrl là link riêng của video. Chỉ khi không tìm được link nào mới dùng link bài
    // (FB Desk sẽ thử tìm mã video bằng phiên đăng nhập, không được thì dừng trước khi dựng MP4).
    // 0.2.26.3: không được chuyển link /posts/ thành Media JSON. Link đó chưa xác nhận là nguồn video
    // và yt-dlp/FB Desk không thể dựng MP4 từ nó. Ghi cờ để người vận hành quét lại thủ công.
    // 0.2.26.5: bài chỉ có ảnh không được coi là video chỉ vì Facebook đánh dấu og:type=video.other.
    if(post.video){const kind=post.sourceKind==='reel'||/\/reels?\//i.test(post.url)?'reel':'video';const links=(post.videoLinks||[]).filter(link=>{try{const u=new URL(link);return /\/(?:reels?|videos)\//.test(u.pathname)||(/^\/watch\/?$/.test(u.pathname)&&u.searchParams.has('v'));}catch{return false}});const imageOnly=(post.pics||[]).length>0&&!links.length;if(imageOnly){lines.push({t:'Loại bài: post'});lines.push({t:'Kiểm tra media: bài có ảnh, chưa xác nhận video; không xuất Media JSON.'});}else{lines.push({t:'Loại bài: '+kind});if(!links.length&&/\/(?:posts|permalink\.php|story\.php|share\/p)\//.test(post.url))lines.push({t:'Kiểm tra media: chưa xác nhận link video riêng; chưa xuất Media JSON để tránh dựng từ link bài viết.'});for(const link of links)lines.push({t:'Media JSON: '+JSON.stringify({schema:'desk.media/1',kind:/\/reels?\//i.test(link)||(kind==='reel'&&links.length===1)?'reel':'video',sourceUrl:link})});}}
   }else{
    lines.push({t:'Bình luận bài '+number,h:true});
    for(const c of post.comments||[]){
     const depth=c.depth||0;
     lines.push({t:c.name+': '+c.text,depth});
     for(const {kind,url,preview,pic} of c.attachments||[]){
      lines.push({t:'Media bình luận JSON: '+JSON.stringify({kind,url,...(preview&&{preview})}),url,depth:depth+1});
      if(pic)lines.push({t:'',im:pic,commentImage:true,depth:depth+1});
     }
    }
   }
  });
 }
 return lines;
}
