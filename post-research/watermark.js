// 0.2.28 · Watermark của shop: xóa vùng watermark cũ (người dùng khoanh trên ảnh mẫu) và/hoặc đóng logo shop mới.
// Chỉ dùng cho watermark của chính shop người dùng. Cài đặt lưu trong chrome.storage.local (deskWatermark).
const WM_KEY='deskWatermark';
// 0.3.0: thêm tự nhận diện brand (auto, brands, ignored, removePrinted) và chữ watermark theo mẫu (markText, markTpl). Xem brand-ui.js.
const wmDefaults={enabled:false,remove:false,rect:null,add:false,logo:'',pos:'same',size:22,opacity:85,margin:3,auto:false,brands:'',ignored:[],removePrinted:true,markText:'',markTpl:1};
let wmCache=null;
async function wmSettings(){if(!wmCache)wmCache={...wmDefaults,...((await chrome.storage.local.get(WM_KEY))[WM_KEY]||{})};return wmCache;}
async function wmSave(next){wmCache={...await wmSettings(),...next};await chrome.storage.local.set({[WM_KEY]:wmCache});return wmCache;}
const wmAutoOn=s=>s.auto&&!!(String(s.brands||'').trim()||String(s.markText||'').trim());
const wmActive=s=>s.enabled&&((s.remove&&s.rect)||(s.add&&s.logo)||wmAutoOn(s));

// Lấp vùng chữ nhật bằng màu lan từ viền vào (khuếch tán nhiều tầng). Hợp với nền trơn hoặc chuyển màu;
// nền nhiều chi tiết sẽ hơi nhòe, nên mặc định đóng logo mới đè lên đúng chỗ đó.
function wmInpaint(ctx,W,H,r){
 const pad=Math.max(4,Math.round(Math.min(r.w,r.h)*0.15));
 const x0=Math.max(0,r.x-pad),y0=Math.max(0,r.y-pad),x1=Math.min(W,r.x+r.w+pad),y1=Math.min(H,r.y+r.h+pad);
 const w=x1-x0,h=y1-y0;if(w<3||h<3)return;
 const img=ctx.getImageData(x0,y0,w,h),px=img.data;
 const hole=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const gx=x+x0,gy=y+y0;if(gx>=r.x&&gx<r.x+r.w&&gy>=r.y&&gy<r.y+r.h)hole[y*w+x]=1;}
 // Tầng thô → mịn: lấp ở độ phân giải thấp trước để màu lan đủ xa, rồi tinh chỉnh ở độ phân giải gốc.
 const solve=(src,mask,ww,hh,iters)=>{const out=Float32Array.from(src);for(let it=0;it<iters;it++)for(let y=0;y<hh;y++)for(let x=0;x<ww;x++){const i=y*ww+x;if(!mask[i])continue;for(let c=0;c<3;c++){let s=0,n=0;if(x>0){s+=out[(i-1)*3+c];n++}if(x<ww-1){s+=out[(i+1)*3+c];n++}if(y>0){s+=out[(i-ww)*3+c];n++}if(y<hh-1){s+=out[(i+ww)*3+c];n++}out[i*3+c]=s/n;}}return out;};
 const rgb=new Float32Array(w*h*3);for(let i=0;i<w*h;i++){rgb[i*3]=px[i*4];rgb[i*3+1]=px[i*4+1];rgb[i*3+2]=px[i*4+2];}
 const levels=[];let cw=w,ch=h,cur=rgb,cm=hole;
 while(cw>24&&ch>24){const nw=Math.ceil(cw/2),nh=Math.ceil(ch/2),nr=new Float32Array(nw*nh*3),nm=new Uint8Array(nw*nh);
  for(let y=0;y<nh;y++)for(let x=0;x<nw;x++){let s=[0,0,0],n=0,any=0;for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){const sx=x*2+dx,sy=y*2+dy;if(sx>=cw||sy>=ch)continue;const i=sy*cw+sx;if(cm[i]){any++;continue}s[0]+=cur[i*3];s[1]+=cur[i*3+1];s[2]+=cur[i*3+2];n++;}
   const j=y*nw+x;if(n){nr[j*3]=s[0]/n;nr[j*3+1]=s[1]/n;nr[j*3+2]=s[2]/n;}else nm[j]=1;}
  levels.push({w:cw,h:ch,rgb:cur,mask:cm});cur=nr;cm=nm;cw=nw;ch=nh;}
 let filled=solve(cur,cm,cw,ch,200);
 for(let k=levels.length-1;k>=0;k--){const L=levels[k],up=Float32Array.from(L.rgb);
  for(let y=0;y<L.h;y++)for(let x=0;x<L.w;x++){const i=y*L.w+x;if(!L.mask[i])continue;const j=Math.min(ch-1,y>>1)*cw+Math.min(cw-1,x>>1);up[i*3]=filled[j*3];up[i*3+1]=filled[j*3+1];up[i*3+2]=filled[j*3+2];}
  filled=solve(up,L.mask,L.w,L.h,30);cw=L.w;ch=L.h;}
 for(let i=0;i<w*h;i++)if(hole[i]){px[i*4]=filled[i*3];px[i*4+1]=filled[i*3+1];px[i*4+2]=filled[i*3+2];}
 ctx.putImageData(img,x0,y0);
}
let wmLogoBitmap=null,wmLogoSrc='';
async function wmLogo(s){if(wmLogoSrc!==s.logo){wmLogoSrc=s.logo;wmLogoBitmap=s.logo?await createImageBitmap(await (await fetch(s.logo)).blob()):null;}return wmLogoBitmap;}
function wmPlace(s,W,H,lw,lh,r){
 if(s.pos==='same'&&r)return {x:r.x+(r.w-lw)/2,y:r.y+(r.h-lh)/2};
 const m=Math.round(Math.min(W,H)*s.margin/100),p=s.pos==='same'?'br':s.pos;
 const x=p.endsWith('l')?m:p.endsWith('r')?W-lw-m:(W-lw)/2,y=p.startsWith('t')?m:p.startsWith('b')?H-lh-m:(H-lh)/2;return {x,y};
}
// Nhận Blob ảnh, trả {w,h,data} JPEG. Không bật watermark thì trả null để giữ nguyên byte gốc.
async function wmProcess(blob){
 const s=await wmSettings();if(!wmActive(s))return null;
 // 0.3.0: tự nhận diện brand chạy trước (luồng nền), rồi mới tới vùng khoanh tay / logo cũ nếu còn bật.
 if(wmAutoOn(s)){const out=await bwRunWorker(blob,s);if(!((s.remove&&s.rect)||(s.add&&s.logo)))return out;blob=new Blob([out.data],{type:'image/jpeg'});}
 const b=await createImageBitmap(blob),W=b.width,H=b.height,c=new OffscreenCanvas(W,H),ctx=c.getContext('2d');ctx.drawImage(b,0,0);b.close();
 const r=s.rect?{x:Math.round(s.rect.x*W),y:Math.round(s.rect.y*H),w:Math.round(s.rect.w*W),h:Math.round(s.rect.h*H)}:null;
 if(s.remove&&r)wmInpaint(ctx,W,H,r);
 if(s.add&&s.logo){const L=await wmLogo(s);if(L){let lw=Math.round(W*s.size/100),lh=Math.round(lw*L.height/L.width);
  if(s.pos==='same'&&r){const k=Math.min(r.w/L.width,r.h/L.height)*1.1;lw=Math.round(L.width*k);lh=Math.round(L.height*k);}
  const {x,y}=wmPlace(s,W,H,lw,lh,r);ctx.globalAlpha=s.opacity/100;ctx.drawImage(L,Math.round(x),Math.round(y),lw,lh);ctx.globalAlpha=1;}}
 return {w:W,h:H,data:new Uint8Array(await (await c.convertToBlob({type:'image/jpeg',quality:0.95})).arrayBuffer())};
}

// Giao diện: ảnh mẫu để khoanh vùng watermark cũ, logo mới, vị trí, cỡ, độ đậm, và xem thử.
async function initWatermarkUI(){
 const $w=id=>document.getElementById(id),s=await wmSettings();
 const box=$w('wm');if(!box)return;
 $w('wm-on').checked=s.enabled;$w('wm-remove').checked=s.remove;$w('wm-add').checked=s.add;$w('wm-pos').value=s.pos;$w('wm-size').value=s.size;$w('wm-opacity').value=s.opacity;
 const canvas=$w('wm-canvas'),cx=canvas.getContext('2d');let sample=null,drag=null;
 const status=t=>$w('wm-status').textContent=t;
 const paintRect=()=>{if(!sample)return;cx.drawImage(sample,0,0,canvas.width,canvas.height);const r=wmCache.rect;if(r){cx.strokeStyle='#e0245e';cx.lineWidth=2;cx.setLineDash([6,4]);cx.strokeRect(r.x*canvas.width,r.y*canvas.height,r.w*canvas.width,r.h*canvas.height);cx.setLineDash([]);}};
 const show=async b=>{sample=await createImageBitmap(b);const k=Math.min(1,520/sample.width);canvas.width=Math.round(sample.width*k);canvas.height=Math.round(sample.height*k);canvas.hidden=false;paintRect();};
 $w('wm-sample').onchange=async e=>{const f=e.target.files[0];if(f){await show(f);status('Kéo chuột trên ảnh để khoanh vùng watermark cũ.');}};
 const at=e=>{const b=canvas.getBoundingClientRect();return {x:Math.min(1,Math.max(0,(e.clientX-b.left)/b.width)),y:Math.min(1,Math.max(0,(e.clientY-b.top)/b.height))};};
 canvas.onpointerdown=e=>{drag=at(e);canvas.setPointerCapture(e.pointerId);};
 canvas.onpointermove=e=>{if(!drag)return;const p=at(e);wmCache.rect={x:Math.min(drag.x,p.x),y:Math.min(drag.y,p.y),w:Math.abs(p.x-drag.x),h:Math.abs(p.y-drag.y)};paintRect();};
 canvas.onpointerup=async()=>{if(!drag)return;drag=null;if(wmCache.rect&&wmCache.rect.w>0.01&&wmCache.rect.h>0.01){await wmSave({rect:wmCache.rect,remove:true});$w('wm-remove').checked=true;status('Đã lưu vùng watermark cũ. Bấm "Xem thử" để kiểm tra.');}};
 $w('wm-logo').onchange=e=>{const f=e.target.files[0];if(!f)return;if(f.size>2e6)return status('Logo tối đa 2 MB.');const rd=new FileReader();rd.onload=async()=>{await wmSave({logo:rd.result,add:true});$w('wm-add').checked=true;status('Đã lưu logo shop mới.');};rd.readAsDataURL(f);};
 for(const [id,key,num] of [['wm-on','enabled'],['wm-remove','remove'],['wm-add','add'],['wm-pos','pos'],['wm-size','size',1],['wm-opacity','opacity',1]])$w(id).onchange=e=>wmSave({[key]:e.target.type==='checkbox'?e.target.checked:num?Number(e.target.value):e.target.value});
 $w('wm-preview').onclick=async()=>{const f=$w('wm-sample').files[0];if(!f)return status('Chọn ảnh mẫu trước.');const was=wmCache.enabled;wmCache.enabled=true;try{const out=await wmProcess(f);if(!out)return status('Chưa bật "Xóa watermark cũ" (có vùng) hoặc "Đóng logo mới" (có logo).');await show(new Blob([out.data],{type:'image/jpeg'}));cx.strokeStyle='transparent';status('Ảnh xem thử đã xử lý. Chọn lại ảnh mẫu để khoanh lại.');}finally{wmCache.enabled=was;}};
 $w('wm-clear').onclick=async()=>{await wmSave({rect:null,remove:false});$w('wm-remove').checked=false;paintRect();status('Đã xóa vùng khoanh.');};
}
document.addEventListener('DOMContentLoaded',()=>initWatermarkUI().catch(e=>console.error(e)));
