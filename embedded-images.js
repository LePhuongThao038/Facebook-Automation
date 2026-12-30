// 3.8.9: ảnh nhúng "data:" (Docs xuất HTML) từng nằm thẳng trong deskV2, lặp ở bài, bản gốc, lịch đăng và bản sao lưu nguồn cũ.
// Trạng thái phình quá 64 MB thì Chrome từ chối gửi ("Message exceeded maximum allowed size of 64MiB").
// Cất ảnh vào IndexedDB dùng chung với file Word, bài chỉ giữ mã ảnh. Mã tính theo nội dung nên ảnh trùng chỉ lưu một lần
// và đọc lại cùng một Docs vẫn nhận ra ảnh không đổi.
import {DOCX_PREFIX} from './docx-source.js';
const embedded=v=>typeof v==='string'&&/^\s*data:image\//i.test(v);
function* holders(root){
 const stack=[root],seen=new Set();
 while(stack.length){const o=stack.pop();if(!o||typeof o!=='object'||seen.has(o))continue;seen.add(o);if(embedded(o.url))yield o;for(const v of Object.values(o))if(v&&typeof v==='object')stack.push(v);}
}
export function hasEmbeddedImages(root){for(const _ of holders(root))return true;return false;}
const parse=url=>{const m=url.trim().match(/^data:(image\/(?:jpeg|png|gif|webp));base64,([A-Za-z0-9+/]+={0,2})$/i);if(!m)return null;try{return {type:m[1].toLowerCase(),bytes:Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0))};}catch{return null;}};
// put(list) phải lưu XONG rồi mới đổi link: lỗi giữa chừng thì dữ liệu cũ còn nguyên.
export async function offloadEmbeddedImages(root,put){
 const list=[...holders(root)],ids=new Map();
 for(const o of list){
  if(ids.has(o.url))continue;const image=parse(o.url);if(!image)continue;
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',image.bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
  const id='nhung-'+hash;await put([{id,blob:new Blob([image.bytes],{type:image.type}),type:image.type,size:image.bytes.length,at:Date.now()}]);
  ids.set(o.url,id);
 }
 let moved=0;for(const o of list){const id=ids.get(o.url);if(id){o.url=DOCX_PREFIX+encodeURIComponent(id);moved++;}}
 return {moved,stored:ids.size};
}
