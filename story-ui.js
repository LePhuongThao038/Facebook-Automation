// 3.8.7-story: giao diện vùng ĐĂNG STORY (tab 04). Tách khỏi danh sách bài viết; dữ liệu ở d.stories.
import {putStoryFile,deleteStoryFile} from './story-files.js';
import {storyFromLink} from './story-model.js';
import {mediaOrigins} from './media.js';
const $=id=>document.getElementById(id);
const rpc=async(type,values={})=>{const r=await chrome.runtime.sendMessage({type,...values});if(!r?.ok)throw Error(r?.error||'Không phản hồi.');return r.data;};
const say=(id,text)=>{const el=$(id);if(el)el.textContent=text;};
const LABEL={queued:'Chờ tới giờ',running:'Đang đăng',verifying:'Đang chờ Facebook nhận',success:'Đã đăng',failed:'Lỗi',unknown:'Cần xác nhận',partial:'Cần xác nhận',cancelled:'Đã hủy'};
const time=v=>{const t=Date.parse(v);return Number.isFinite(t)?new Date(t).toLocaleString('vi-VN',{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'}):'';};
let view={stories:[],jobs:[]};const picked=new Set();
const latestJob=id=>view.jobs.filter(j=>j.postId===id&&!j.dryRun).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))[0];
const latestDry=id=>view.jobs.filter(j=>j.postId===id&&j.dryRun).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt))[0];
const posted=id=>view.jobs.some(j=>j.postId===id&&!j.dryRun&&['success','verifying','unknown','partial'].includes(j.state));
const pending=id=>view.jobs.some(j=>j.postId===id&&['queued','running','verifying'].includes(j.state));
function cell(row,text){const td=document.createElement('td');td.textContent=text;row.append(td);return td;}
function button(td,text,fn,title=''){const b=document.createElement('button');b.type='button';b.textContent=text;if(title)b.title=title;b.onclick=()=>fn().then(refresh).catch(e=>say('st-status',e.message));td.append(b);return b;}
function render(){
 const body=$('st-list');body.replaceChildren();
 view.stories.forEach((s,i)=>{
  const tr=document.createElement('tr');const j=latestJob(s.id),dry=latestDry(s.id);
  const box=document.createElement('input');box.type='checkbox';box.checked=picked.has(s.id);box.disabled=posted(s.id)||pending(s.id);box.onchange=()=>{box.checked?picked.add(s.id):picked.delete(s.id);};
  const c0=document.createElement('td');c0.append(box);tr.append(c0);
  cell(tr,String(i+1));cell(tr,s.kind==='text'?'Chữ':s.kind==='video'?'Video':'Ảnh');
  cell(tr,s.kind==='text'?String(s.text).slice(0,80):(s.name||s.media?.[0]?.url||s.media?.[0]?.manifest?.sourceUrl||'')+(s.size?' · '+(s.size/1048576).toFixed(1)+' MB':''));
  let state=j?(LABEL[j.state]||j.state)+(j.state==='queued'?' · '+time(j.dueAt):j.finishedAt?' · '+time(j.finishedAt):''):'Chưa đăng';
  if(j?.error&&['failed','unknown','partial'].includes(j.state))state+=' · '+String(j.error).slice(0,160);
  if(dry&&(!j||Date.parse(dry.createdAt)>Date.parse(j.createdAt)))state+=' · Chạy thử: '+(dry.state==='cancelled'&&dry.verification?.dryRun?'đạt':(LABEL[dry.state]||dry.state)+(dry.error?' ('+String(dry.error).slice(0,120)+')':''));
  cell(tr,state);
  const act=document.createElement('td');tr.append(act);
  button(act,'↑',()=>rpc('story-move',{id:s.id,dir:-1}),'Lên trên');button(act,'↓',()=>rpc('story-move',{id:s.id,dir:1}),'Xuống dưới');

  if(j?.state==='queued')button(act,'Hủy lịch',()=>rpc('bot-cancel',{jobId:j.id}));
  if(j&&['unknown','partial'].includes(j.state))button(act,'Đã thấy tin trên Facebook',()=>rpc('bot-story-confirm',{jobId:j.id}),'Chỉ bấm khi đã mở Facebook và thấy tin này');
  if(dry?.uiSnapshot)button(act,'Tải cấu trúc',async()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(dry.uiSnapshot,null,1)],{type:'application/json'}));a.download='story-ui-'+s.id.slice(0,8)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);});
  if(!pending(s.id))button(act,'Xóa',()=>rpc('story-remove',{id:s.id}).then(()=>picked.delete(s.id)));
  body.append(tr);
 });
 if(!view.stories.length){const tr=document.createElement('tr');const td=cell(tr,'Chưa có tin. Thêm ảnh, video, link hoặc tin chữ ở trên.');td.colSpan=6;body.append(tr);}
}
async function refresh(){view=await rpc('story-list');for(const id of [...picked])if(!view.stories.some(s=>s.id===id)||posted(id)||pending(id))picked.delete(id);render();}
$('st-files').onchange=async e=>{
 const files=[...e.target.files];e.target.value='';if(!files.length)return;const ids=[];
 try{say('st-feedback','Đang lưu '+files.length+' tệp…');for(const f of files)ids.push((await putStoryFile(f)).id);
  const added=await rpc('story-add',{items:ids.map(fileId=>({fileId}))});say('st-feedback','Đã thêm '+added.length+' tin.');}
 catch(error){for(const id of ids)await deleteStoryFile(id).catch(()=>{});say('st-feedback',error.message);}
 refresh().catch(()=>{});
};
// 3.8.8: mỗi dòng một link hoặc một dòng JSON Tin nổi bật (JSON có thể chứa dấu cách nên tách theo dòng). Xin quyền đọc
// nguồn tệp (Drive) ngay trong lượt bấm, vì nền chỉ tải được media từ nguồn đã cấp quyền.
$('st-add-links').onclick=()=>{const links=$('st-links').value.split(/\r?\n/).flatMap(x=>x.trim().startsWith('{')?[x.trim()]:x.split(/\s+/)).map(x=>x.trim()).filter(Boolean);if(!links.length)return say('st-feedback','Dán ít nhất một link.');let origins=[];try{origins=mediaOrigins(links.map(l=>storyFromLink(l)).filter(s=>s.kind!=='video'||!s.media[0].manifest));}catch(e){return say('st-feedback',e.message);}(origins.length?chrome.permissions.request({origins}):Promise.resolve(true)).then(ok=>{if(!ok)throw Error('Cần quyền đọc tệp của tin (Google Drive) để đăng.');return rpc('story-add',{items:links.map(link=>({link}))});}).then(a=>{$('st-links').value='';say('st-feedback','Đã thêm '+a.length+' tin từ link.');return refresh();}).catch(e=>say('st-feedback',e.message));};
// 3.8.8: lấy tin từ một Google Docs (tab "Tin nổi bật" do Post Research ghi). Xin quyền Drive ngay trong lượt bấm
// (sau khi chờ tải Docs thì Chrome không cho hỏi quyền nữa), rồi đọc Docs qua nền và lấy mọi dòng JSON desk.story/1.
export function storyLinesFromHtml(html){const doc=new DOMParser().parseFromString(html,'text/html');const lines=[...doc.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6')].map(e=>e.textContent).join('\n').replace(/\u00a0/g,' ').replace(/[\u201c\u201d]/g,'"').split(/\n/);const out=[];for(const l of lines){if(!l.includes('desk.story/1'))continue;const a=l.indexOf('{'),b=l.lastIndexOf('}');if(a>=0&&b>a)out.push(l.slice(a,b+1));}return [...new Set(out)];}
$('st-add-doc').onclick=()=>{const docRe=/https:\/\/docs\.google\.com\/document\/d\/[^\s]+/;if(!$('st-doc').value.trim()){const m=$('st-links').value.match(docRe);if(m){$('st-doc').value=m[0];$('st-links').value=$('st-links').value.replace(m[0],'').trim();}}const url=$('st-doc').value.trim();if(!/^https:\/\/docs\.google\.com\/document\/d\//.test(url))return say('st-feedback','Dán link Google Docs (docs.google.com/document/d/…).');
 chrome.permissions.request({origins:['https://drive.google.com/*','https://drive.usercontent.google.com/*']}).then(ok=>{if(!ok)throw Error('Cần quyền đọc tệp của tin (Google Drive) để đăng.');say('st-feedback','Đang đọc Docs…');return rpc('fetch-doc',{url});})
 .then(({html})=>{const links=storyLinesFromHtml(html);if(!links.length)throw Error('Không thấy dòng tin nào (desk.story/1) trong Docs này. Nếu Docs có nhiều tab, dùng link có tab=… của tab "Tin nổi bật".');const bad=[];const good=links.filter(l=>{try{storyFromLink(l);return true;}catch{bad.push(l);return false;}});if(!good.length)throw Error('Các dòng tin trong Docs không hợp lệ.');/* 3.8.9: nền chỉ nhận 50 tin mỗi lần, Docs có thể nhiều hơn: gửi lần lượt từng nhóm 50. */const all=[];let chain=Promise.resolve();for(let i=0;i<good.length;i+=50){const part=good.slice(i,i+50);chain=chain.then(()=>rpc('story-add',{items:part.map(link=>({link}))})).then(a=>{all.push(...a);say('st-feedback','Đã thêm '+all.length+'/'+good.length+' tin…');});}return chain.then(()=>[all,bad]);})
 .then(([a,bad])=>{say('st-feedback','Đã thêm '+a.length+' tin từ Docs.'+(bad.length?' Bỏ qua '+bad.length+' dòng lỗi.':''));return refresh();}).catch(e=>say('st-feedback',e.message));};
$('st-add-text').onclick=()=>{const text=$('st-text').value.trim();if(!text)return say('st-feedback','Nhập nội dung tin chữ.');rpc('story-add',{items:[{kind:'text',text}]}).then(()=>{$('st-text').value='';say('st-feedback','Đã thêm tin chữ.');return refresh();}).catch(e=>say('st-feedback',e.message));};
$('st-all').onclick=()=>{for(const s of view.stories)if(!posted(s.id)&&!pending(s.id))picked.add(s.id);render();};
$('st-none').onclick=()=>{picked.clear();render();};
const chosen=()=>view.stories.filter(s=>picked.has(s.id)).map(s=>s.id);
const gap=()=>Number($('st-gap').value);
$('st-schedule').onclick=()=>{const ids=chosen();if(!ids.length)return say('st-status','Tick ít nhất một tin.');const v=$('st-start').value;if(!v)return say('st-status','Chọn giờ bắt đầu.');rpc('bot-story-schedule',{ids,mode:'schedule',startAt:new Date(v).toISOString(),intervalMinutes:gap(),jitterSeconds:Number($('st-jitter').value)||0}).then(j=>{picked.clear();say('st-status','Đã xếp lịch '+j.length+' tin, tin đầu lúc '+time(j[0].dueAt)+'.');return refresh();}).catch(e=>say('st-status',e.message));};
$('st-now').onclick=()=>{const ids=chosen();if(!ids.length)return say('st-status','Tick ít nhất một tin.');rpc('bot-story-schedule',{ids,mode:'now',intervalMinutes:gap(),jitterSeconds:Number($('st-jitter').value)||0}).then(j=>{picked.clear();say('st-status','Đã đưa '+j.length+' tin vào hàng chờ, bắt đầu ngay.');return refresh();}).catch(e=>say('st-status',e.message));};
$('tab-stories').addEventListener('click',()=>refresh().catch(e=>say('st-status',e.message)));
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.deskV2&&!$('stories').hidden)refresh().catch(()=>{});});
