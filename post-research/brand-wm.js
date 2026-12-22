// 0.3.0 · Tự nhận diện watermark theo danh sách "Tên shop của tôi", xóa bằng AI (LaMa) rồi chèn chữ watermark của shop.
// Chỉ xóa tên người dùng đã khai là shop của mình. Tên lạ trông giống watermark chỉ được gợi ý, không bao giờ tự xóa.
// Chạy hoàn toàn trên máy: ONNX Runtime Web (WASM) + PP-OCRv4 (đọc chữ) + LaMa (vẽ lại nền).
const BW_BASE=new URL('ai/',self.location.href).href;// thư mục ai/ cạnh trang hoặc luồng nền đang chạy
const BW_LAMA_URL='https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx';
const BW_CACHE='desk-ai-v1';

// ---------- So khớp tên shop (không phụ thuộc trình duyệt, kiểm thử được riêng) ----------
const bwNorm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'D').toUpperCase().replace(/[^A-Z0-9]/g,'');
// Gộp các ký tự máy đọc chữ hay nhầm với nhau, áp dụng cho cả tên shop và chữ đọc được.
const bwLoose=s=>s.replace(/V/g,'U').replace(/0/g,'O').replace(/1/g,'I').replace(/5/g,'S').replace(/C/g,'G').replace(/Q/g,'O');
const bwDigits=s=>String(s||'').toUpperCase().replace(/O/g,'0').replace(/[IL]/g,'1').replace(/[^0-9]/g,'');
const BW_STOP=new Set(['BY','AND','THE','SHOP','STORE','OF','VA']);
function bwParseBrands(text){
 return String(text||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(line=>{
  const [name,...rest]=line.split('|');const key=bwLoose(bwNorm(name));
  const words=name.split(/\s+/).map(w=>bwLoose(bwNorm(w))).filter(w=>w.length>=4&&!BW_STOP.has(w));
  const phones=rest.map(bwDigits).filter(p=>p.length>=8);
  return {name:name.trim(),key,words,phones};
 }).filter(b=>b.key.length>=3);
}
function bwLev(a,b){const m=a.length,n=b.length;let p=Array.from({length:n+1},(_,j)=>j);for(let i=1;i<=m;i++){const c=[i];for(let j=1;j<=n;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c;}return p[n];}
// Chuỗi hay có `key` (cho phép sai ~20% ký tự với tên dài, phải đúng hẳn với tên ngắn).
function bwFuzzyHas(hay,key){
 if(hay.includes(key))return true;const L=key.length;if(L<6)return false;const tol=Math.floor(L*0.2);
 for(let len=L-tol;len<=L+tol;len++)for(let i=0;i+len<=hay.length;i++)if(bwLev(hay.substr(i,len),key)<=tol)return true;
 return false;
}
// Trả về tên shop khớp với dòng chữ, hoặc null. strong=false nghĩa là chỉ khớp một từ của tên (chỉ tính khi ảnh đã có khớp mạnh).
function bwMatch(text,brands){
 const n=bwLoose(bwNorm(text)),d=bwDigits(text);
 for(const b of brands){
  if(bwFuzzyHas(n,b.key))return {brand:b.name,strong:true};
  for(const p of b.phones)if(d.includes(p)||(d.length>=8&&p.includes(d))||(d.length>=8&&bwFuzzyHas(d,p)))return {brand:b.name,strong:true};
 }
 for(const b of brands)for(const w of b.words)if(bwFuzzyHas(n,w))return {brand:b.name,strong:false};
 return null;
}

// ---------- Mô hình ----------
let bwOrtReady=null,bwDet=null,bwRec=null,bwLama=null,bwKeys=null;
function bwOrt(){
 if(!bwOrtReady)bwOrtReady=(async()=>{
  if(!globalThis.ort&&typeof importScripts==='function')importScripts(BW_BASE+'ort.webgpu.min.js');
  if(!globalThis.ort)await new Promise((ok,no)=>{const s=document.createElement('script');s.src=BW_BASE+'ort.webgpu.min.js';s.onload=ok;s.onerror=()=>no(Error('Không tải được ONNX Runtime'));document.head.appendChild(s);});
  ort.env.wasm.wasmPaths=BW_BASE;ort.env.wasm.numThreads=globalThis.BW_THREADS??(globalThis.crossOriginIsolated?Math.min(4,navigator.hardwareConcurrency||1):1);ort.env.wasm.proxy=false;
 })();
 return bwOrtReady;
}
const bwSession=async(buf,gpu)=>{await bwOrt();return ort.InferenceSession.create(buf,{executionProviders:gpu&&globalThis.BW_GPU?['webgpu','wasm']:['wasm'],graphOptimizationLevel:'all'});};
async function bwOcrModels(){
 if(!bwDet){
  const get=async f=>new Uint8Array(await (await fetch(BW_BASE+f)).arrayBuffer());
  bwDet=await bwSession(await get('ch_PP-OCRv4_det_infer.onnx'));bwRec=await bwSession(await get('ch_PP-OCRv4_rec_infer.onnx'));
  bwKeys=(await (await fetch(BW_BASE+'ocr-keys.txt')).text()).split('\n');
 }
}
// LaMa (~208 MB) tải một lần từ Hugging Face, lưu trong bộ nhớ đệm của extension cho những lần sau.
async function bwLamaModel(progress){
 if(bwLama)return bwLama;
 const cache=await caches.open(BW_CACHE);let res=await cache.match(BW_LAMA_URL);
 if(!res){
  const r=await fetch(BW_LAMA_URL);if(!r.ok)throw Error('Không tải được mô hình xóa watermark ('+r.status+')');
  const total=+r.headers.get('content-length')||208e6,reader=r.body.getReader(),parts=[];let got=0;
  for(;;){const {done,value}=await reader.read();if(done)break;parts.push(value);got+=value.length;progress?.(`Đang tải mô hình xóa watermark lần đầu: ${Math.round(got/total*100)}%`);}
  const blob=new Blob(parts);await cache.put(BW_LAMA_URL,new Response(blob,{headers:{'content-type':'application/octet-stream'}}));res=new Response(blob);
 }
 bwLama=await bwSession(new Uint8Array(await res.arrayBuffer()),true);return bwLama;
}
const bwLamaCached=async()=>!!bwLama||!!(await (await caches.open(BW_CACHE)).match(BW_LAMA_URL));

// ---------- Đọc chữ (PP-OCRv4) ----------
async function bwDetect(src,W,H){
 const k=Math.min(1,1280/Math.max(W,H)),w=Math.max(32,Math.round(W*k/32)*32),h=Math.max(32,Math.round(H*k/32)*32);
 const c=new OffscreenCanvas(w,h),x=c.getContext('2d');x.drawImage(src,0,0,w,h);const px=x.getImageData(0,0,w,h).data,N=w*h;
 const t=new Float32Array(3*N);for(let i=0;i<N;i++){t[i]=(px[i*4+2]/255-.5)/.5;t[N+i]=(px[i*4+1]/255-.5)/.5;t[2*N+i]=(px[i*4]/255-.5)/.5;}// BGR như bản gốc
 const out=await bwDet.run({x:new ort.Tensor('float32',t,[1,3,h,w])}),prob=Object.values(out)[0].data;
 const seen=new Uint8Array(N),boxes=[],st=[];
 for(let s=0;s<N;s++){if(seen[s]||prob[s]<=0.3)continue;let x0=w,y0=h,x1=0,y1=0,sum=0,cnt=0;st.push(s);seen[s]=1;
  while(st.length){const i=st.pop(),yy=(i/w)|0,xx=i-yy*w;sum+=prob[i];cnt++;if(xx<x0)x0=xx;if(xx>x1)x1=xx;if(yy<y0)y0=yy;if(yy>y1)y1=yy;
   for(const j of [i-1,i+1,i-w,i+w]){if(j<0||j>=N||seen[j]||prob[j]<=0.3)continue;if((j===i-1&&xx===0)||(j===i+1&&xx===w-1))continue;seen[j]=1;st.push(j);}}
  const bw=x1-x0+1,bh=y1-y0+1;if(cnt<6||Math.min(bw,bh)<3||sum/cnt<0.4)continue;
  const d=bw*bh*1.8/(2*(bw+bh));boxes.push({x0:Math.max(0,(x0-d)/w*W),y0:Math.max(0,(y0-d)/h*H),x1:Math.min(W,(x1+1+d)/w*W),y1:Math.min(H,(y1+1+d)/h*H)});}
 return boxes;
}
async function bwRead(src,b){
 const bw=b.x1-b.x0,bh=b.y1-b.y0,ratio=Math.max(320/48,bw/bh),tw=Math.ceil(48*ratio),rw=Math.min(tw,Math.ceil(48*bw/bh));
 const c=new OffscreenCanvas(rw,48),x=c.getContext('2d');x.drawImage(src,b.x0,b.y0,bw,bh,0,0,rw,48);const px=x.getImageData(0,0,rw,48).data;
 const t=new Float32Array(3*48*tw),P=48*tw;for(let y=0;y<48;y++)for(let xx=0;xx<rw;xx++){const i=(y*rw+xx)*4,o=y*tw+xx;t[o]=(px[i+2]/255-.5)/.5;t[P+o]=(px[i+1]/255-.5)/.5;t[2*P+o]=(px[i]/255-.5)/.5;}
 const out=Object.values(await bwRec.run({x:new ort.Tensor('float32',t,[1,3,48,tw])}))[0],[,T,C]=out.dims,d=out.data;
 let s='',prev=0,conf=0,n=0;for(let i=0;i<T;i++){let m=0,mv=-1;for(let j=0;j<C;j++)if(d[i*C+j]>mv){mv=d[i*C+j];m=j;}
  if(m&&m!==prev){s+=m===C-1?' ':(bwKeys[m-1]||'');conf+=mv;n++;}prev=m;}
 return {text:s,conf:n?conf/n:0};
}

// ---------- Mặt nạ chữ: chữ sáng nổi trên nền (watermark) hoặc cả khung chữ in tối (tên in trên túi/thẻ) ----------
function bwBoxMask(img,W,b,printed){
 const x0=Math.floor(b.x0),y0=Math.floor(b.y0),w=Math.ceil(b.x1)-x0,h=Math.ceil(b.y1)-y0,g=new Float32Array(w*h),sat=new Float32Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=((y0+y)*W+x0+x)*4,r=img[i],gg=img[i+1],bb=img[i+2],mx=Math.max(r,gg,bb),mn=Math.min(r,gg,bb);g[y*w+x]=.299*r+.587*gg+.114*bb;sat[y*w+x]=mx?255*(mx-mn)/mx:0;}
 const R=Math.max(2,(h/3)|0),I=new Float64Array((w+1)*(h+1));for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){row+=g[y*w+x];I[(y+1)*(w+1)+x+1]=I[y*(w+1)+x+1]+row;}}
 const m=new Uint8Array(w*h);let bright=0,dark=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const ax=Math.max(0,x-R),ay=Math.max(0,y-R),bx=Math.min(w,x+R+1),by=Math.min(h,y+R+1);
  const bg=(I[by*(w+1)+bx]-I[ay*(w+1)+bx]-I[by*(w+1)+ax]+I[ay*(w+1)+ax])/((bx-ax)*(by-ay)),v=g[y*w+x];
  if(v-bg>8&&sat[y*w+x]<140){m[y*w+x]=1;bright++;}else if(bg-v>30)dark++;}
 const isPrinted=!bright||dark>bright*1.2;
 if(isPrinted){if(!printed)return null;m.fill(1);}
 return {x0,y0,w,h,m,isPrinted,bright};
}
function bwDilate(m,w,h,r){const t=new Uint8Array(w*h),o=new Uint8Array(w*h);
 for(let y=0;y<h;y++){let last=-1e9;for(let x=0;x<w;x++){if(m[y*w+x])last=x;if(x-last<=r)t[y*w+x]=1;}last=1e9;for(let x=w-1;x>=0;x--){if(m[y*w+x])last=x;if(last-x<=r)t[y*w+x]=1;}}
 for(let x=0;x<w;x++){let last=-1e9;for(let y=0;y<h;y++){if(t[y*w+x])last=y;if(y-last<=r)o[y*w+x]=1;}last=1e9;for(let y=h-1;y>=0;y--){if(t[y*w+x])last=y;if(last-y<=r)o[y*w+x]=1;}}
 return o;}

// ---------- Vẽ lại nền bằng LaMa trên một ô vuông quanh vùng cần xóa ----------
async function bwInpaint(ctx,W,H,mask,b){
 const bw=b.x1-b.x0,bh=b.y1-b.y0,side=Math.min(W,H,Math.round(Math.max(bw,bh)*1.6+32)),cx=(b.x0+b.x1)/2,cy=(b.y0+b.y1)/2;
 const X0=Math.round(Math.max(0,Math.min(W-side,cx-side/2))),Y0=Math.round(Math.max(0,Math.min(H-side,cy-side/2))),cw=Math.min(side,W-X0),ch=Math.min(side,H-Y0);
 let any=0;for(let y=0;y<ch&&!any;y++)for(let x=0;x<cw;x++)if(mask[(Y0+y)*W+X0+x]){any=1;break;}if(!any)return;
 const S=512,t=new OffscreenCanvas(S,S),tx=t.getContext('2d');tx.imageSmoothingQuality='high';tx.drawImage(ctx.canvas,X0,Y0,cw,ch,0,0,S,S);
 const px=tx.getImageData(0,0,S,S).data,N=S*S,a=new Float32Array(3*N),mm=new Float32Array(N);
 for(let i=0;i<N;i++){a[i]=px[i*4]/255;a[N+i]=px[i*4+1]/255;a[2*N+i]=px[i*4+2]/255;const yy=(i/S)|0,xx=i-yy*S;mm[i]=mask[(Y0+Math.min(ch-1,(yy*ch/S)|0))*W+X0+Math.min(cw-1,(xx*cw/S)|0)]?1:0;}
 const o=Object.values(await bwLama.run({image:new ort.Tensor('float32',a,[1,3,S,S]),mask:new ort.Tensor('float32',mm,[1,1,S,S])}))[0].data;
 let mx=0;for(let i=0;i<o.length;i+=97)if(o[i]>mx)mx=o[i];const k=mx<=1.5?255:1,od=tx.createImageData(S,S);
 for(let i=0;i<N;i++){od.data[i*4]=o[i]*k;od.data[i*4+1]=o[N+i]*k;od.data[i*4+2]=o[2*N+i]*k;od.data[i*4+3]=255;}
 tx.putImageData(od,0,0);const back=new OffscreenCanvas(cw,ch),bx=back.getContext('2d');bx.imageSmoothingQuality='high';bx.drawImage(t,0,0,cw,ch);
 const nb=bx.getImageData(0,0,cw,ch).data,cur=ctx.getImageData(X0,Y0,cw,ch),cd=cur.data;
 // Viền mềm 2px để chỗ vá không lộ đường cắt.
 const al=new Float32Array(cw*ch);for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){let s=0,n=0;for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){const yy=y+dy,xx=x+dx;if(yy<0||xx<0||yy>=ch||xx>=cw)continue;s+=mask[(Y0+yy)*W+X0+xx];n++;}al[y*cw+x]=s/n;}
 for(let i=0;i<cw*ch;i++){const q=al[i];if(!q)continue;for(let c=0;c<3;c++)cd[i*4+c]=cd[i*4+c]*(1-q)+nb[i*4+c]*q;}
 ctx.putImageData(cur,X0,Y0);
}

// ---------- Chèn chữ watermark của shop theo mẫu ----------
const BW_TEMPLATES={
 1:{name:'Thanh lịch',font:'italic 400 {px}px Georgia',size:.055,pos:'br',op:.55,shadow:1},
 2:{name:'Chữ ký',font:'700 {px}px "Segoe Script"',size:.065,pos:'bc',op:.6,shadow:1},
 3:{name:'Sang trọng',font:'700 {px}px "Palatino Linotype",Palatino,serif',size:.05,pos:'c',op:.38,upper:1,space:.35,lines:1},
 4:{name:'Hiện đại',font:'400 {px}px Bahnschrift,"Segoe UI",sans-serif',size:.04,pos:'bl',op:.9,pill:1},
 5:{name:'Lặp chéo',font:'700 {px}px Arial',size:.045,pos:'tile',op:.16},
 6:{name:'Mềm mại',font:'400 {px}px Gabriola,serif',size:.095,pos:'lc',op:.6,shadow:1},
};
function bwStamp(ctx,W,H,text,tplId){
 const t=BW_TEMPLATES[tplId]||BW_TEMPLATES[1];if(!text)return;const txt=t.upper?text.toUpperCase():text,ref=Math.min(W,H)*1.25,m=Math.round(Math.min(W,H)*.03);
 let px=Math.max(14,Math.round(ref*t.size));
 const make=()=>{const c=new OffscreenCanvas(8,8),x=c.getContext('2d');x.font=t.font.replace('{px}',px);x.letterSpacing=t.space?Math.round(px*t.space)+'px':'0px';
  const mt=x.measureText(txt),tw=Math.ceil(mt.width),th=Math.ceil(px*1.35),pad=Math.round(th*.45);
  const out=new OffscreenCanvas(tw+2*pad,th+2*pad),o=out.getContext('2d');o.font=x.font;o.letterSpacing=x.letterSpacing;o.textBaseline='middle';
  if(t.pill){o.fillStyle='rgba(0,0,0,.45)';o.beginPath();o.roundRect(0,pad/3,out.width,out.height-2*pad/3,th/2);o.fill();}
  if(t.shadow){o.shadowColor='rgba(0,0,0,.45)';o.shadowBlur=Math.max(2,th/12);o.shadowOffsetX=o.shadowOffsetY=Math.max(1,th/30);}
  o.globalAlpha=t.pill?1:1;o.fillStyle=`rgba(255,255,255,${t.op})`;o.fillText(txt,pad,out.height/2);o.shadowColor='transparent';
  if(t.lines){o.strokeStyle=`rgba(255,255,255,${t.op})`;o.lineWidth=Math.max(1,th/25);for(const y of [pad*.55,out.height-pad*.55]){o.beginPath();o.moveTo(pad,y);o.lineTo(out.width-pad,y);o.stroke();}}
  return out;};
 let s=make();
 if(t.pos==='tile'){ctx.save();ctx.translate(W/2,H/2);ctx.rotate(-Math.PI/6);const sx=s.width*1.15,sy=s.height*1.3,R=Math.hypot(W,H)/2+s.width;
  for(let j=0,y=-R;y<R;y+=sy,j++)for(let x=-R+(j%2)*sx/2;x<R;x+=sx)ctx.drawImage(s,x,y);ctx.restore();return;}
 if(s.width>W*.9){px=Math.floor(px*W*.9/s.width);if(px<6)return;/* 3.8.9: ảnh quá hẹp (icon, ảnh vài px): chữ co về 0px làm drawImage lỗi và dừng cả lượt, nên bỏ qua đóng dấu */s=make();}
 const x={br:W-s.width-m,bl:m,bc:(W-s.width)/2,c:(W-s.width)/2,lc:(W-s.width)/2}[t.pos],y={c:(H-s.height)/2,lc:H*.62}[t.pos]??H-s.height-m;
 ctx.drawImage(s,Math.round(x),Math.round(y));
}

// ---------- Xử lý một ảnh ----------
// Thống kê của lượt quét hiện tại: ảnh đã xóa, ảnh nghi còn sót, tên lạ trông giống watermark.
const bwStats={images:0,cleaned:0,leftover:0,unknown:new Map(),reset(){this.images=this.cleaned=this.leftover=0;this.unknown=new Map();}};
async function bwProcessCanvas(ctx,W,H,s,progress){
 const brands=bwParseBrands(s.brands),ignored=new Set((s.ignored||[]).map(bwNorm));
 bwStats.images++;
 if(brands.length){
  let t=performance.now();const tick=m=>{progress?.(m+` (${Math.round(performance.now()-t)}ms)`);t=performance.now();};
  await bwOcrModels();tick('Nạp mô hình đọc chữ');const src=ctx.canvas;const boxes=await bwDetect(src,W,H),lines=[];tick(`Tìm thấy ${boxes.length} vùng chữ`);
  for(const b of boxes){const r=await bwRead(src,b);lines.push({...b,...r,hit:bwMatch(r.text,brands)});}
  const strong=new Set(lines.filter(l=>l.hit?.strong).map(l=>l.hit.brand));
  const img0=ctx.getImageData(0,0,W,H).data;
  // Khớp một phần tên (máy đọc thiếu, vd "HUONG") chỉ tính khi chữ là chữ sáng nổi trên ảnh (kiểu watermark),
  // và nới khung sang hai bên cho đủ chỗ phần chữ bị đọc thiếu.
  for(const l of lines){if(!l.hit||l.hit.strong||strong.has(l.hit.brand))continue;const bm=bwBoxMask(img0,W,l,false);
   if(!bm||bm.bright<bm.w*bm.h*.04)continue;const b=brands.find(b=>b.name===l.hit.brand),n=bwNorm(l.text).length||1;
   const ext=(l.x1-l.x0)*Math.max(0,b.key.length/n-1);l.x0=Math.max(0,l.x0-ext);l.x1=Math.min(W,l.x1+ext);l.hit.strong=true;strong.add(l.hit.brand);}
  // Chữ ngắn đọc sai 1 ký tự (vd chữ ký "Wang" đọc thành "fang") của brand đã chắc chắn có trong ảnh, nếu là chữ sáng nổi trên ảnh.
  for(const l of lines){if(l.hit)continue;const n=bwLoose(bwNorm(l.text));if(n.length<3)continue;
   for(const b of brands){if(!strong.has(b.name))continue;const words=[...b.words,...b.name.split(/\s+/).map(w=>bwLoose(bwNorm(w))).filter(w=>w.length>=3&&!BW_STOP.has(w))];
    if(!words.some(w=>Math.abs(w.length-n.length)<=1&&bwLev(n,w)<=1))continue;const bm=bwBoxMask(img0,W,l,false);
    if(bm&&bm.bright>=bm.w*bm.h*.04){l.hit={brand:b.name,strong:true};break;}}}
  const targets=lines.filter(l=>l.hit&&(l.hit.strong||strong.has(l.hit.brand)));
  // Watermark thường lặp thành một dải ngang: đoạn chữ cùng hàng, cùng cỡ với dòng đã khớp cũng là watermark (kể cả khi đọc sai).
  for(const l of lines){if(targets.includes(l))continue;const lh=l.y1-l.y0;
   const row=targets.find(t=>{const th=t.y1-t.y0;return Math.abs(lh-th)<.4*th&&Math.min(l.y1,t.y1)-Math.max(l.y0,t.y0)>.6*Math.min(lh,th);});
   if(row){l.hit={brand:row.hit.brand,strong:false};targets.push(l);}}
  // Đoạn giữa hai dòng khớp cùng hàng (máy không đọc được vì chữ đè lên vải/tay) cũng thuộc dải watermark.
  {const sorted=[...targets].sort((a,b)=>a.x0-b.x0);
   for(let i=0;i<sorted.length;i++)for(let j=i+1;j<sorted.length;j++){const a=sorted[i],b=sorted[j],ah=a.y1-a.y0,bh=b.y1-b.y0;
    if(b.x0<=a.x1||Math.abs(ah-bh)>.4*ah||Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0)<.6*Math.min(ah,bh))continue;
    if(sorted.slice(i+1,j).some(m=>m.x0<b.x0&&m.x1>a.x1))continue;
    targets.push({x0:a.x1,x1:b.x0,y0:Math.min(a.y0,b.y0),y1:Math.max(a.y1,b.y1),text:'',conf:0,hit:{brand:a.hit.brand,strong:false},gap:true});break;}}
  const img=ctx.getImageData(0,0,W,H).data,mask=new Uint8Array(W*H);let masked=0;
  for(const l of targets){const pad=(l.y1-l.y0)*.25,b={x0:Math.max(0,l.x0-pad),y0:Math.max(0,l.y0-pad),x1:Math.min(W,l.x1+pad),y1:Math.min(H,l.y1+pad)};
   const bm=bwBoxMask(img,W,b,s.removePrinted!==false);if(!bm)continue;const d=bwDilate(bm.m,bm.w,bm.h,Math.max(2,Math.round(bm.h*.12)));
   for(let y=0;y<bm.h;y++)for(let x=0;x<bm.w;x++)if(d[y*bm.w+x]){mask[(bm.y0+y)*W+bm.x0+x]=1;masked++;}l.box=b;}
  // Tên lạ: chữ sáng nổi trên nền, đọc chắc chắn, chưa có trong danh sách và chưa bị bỏ qua.
  for(const l of lines){if(l.hit||l.conf<0.6)continue;const n=bwNorm(l.text);if(n.replace(/[0-9]/g,'').length<4||ignored.has(n))continue;
   const bm=bwBoxMask(img,W,l,false);if(bm&&bm.bright>bm.w*bm.h*.04){const u=bwStats.unknown.get(n)||{text:l.text.trim(),count:0};u.count++;bwStats.unknown.set(n,u);}}
  const found=[...new Set(targets.map(l=>l.hit.brand))];
  progress?.(`Đọc chữ: ${lines.length} dòng, khớp ${targets.length} (${found.join(', ')||'không có'})`);
  if(masked){await bwLamaModel(progress);
   // Gộp các dòng sát nhau trên cùng hàng để không chạy LaMa lặp lại trên cùng một chỗ.
   const groups=[];for(const b of targets.filter(l=>l.box).map(l=>({...l.box})).sort((a,b)=>a.y0-b.y0||a.x0-b.x0)){
    const g=groups.find(g=>Math.min(g.y1,b.y1)-Math.max(g.y0,b.y0)>.5*Math.min(g.y1-g.y0,b.y1-b.y0)&&b.x0-g.x1<(b.y1-b.y0)&&g.x0-b.x1<(b.y1-b.y0));
    if(g){g.x0=Math.min(g.x0,b.x0);g.y0=Math.min(g.y0,b.y0);g.x1=Math.max(g.x1,b.x1);g.y1=Math.max(g.y1,b.y1);}else groups.push(b);}
   let n=0;const segOf=b=>Math.max((b.y1-b.y0)*3,(Math.min(W,H)-32)/1.6),total=groups.reduce((a,b)=>a+Math.ceil((b.x1-b.x0)/segOf(b)),0);
   for(const b of groups){const seg=segOf(b);// mỗi lần LaMa xử lý một ô lớn nhất có thể để ít lượt chạy
    for(let x=b.x0;x<b.x1;x+=seg){const tile={x0:x,y0:b.y0,x1:Math.min(b.x1,x+seg),y1:b.y1};progress?.(`Xóa watermark: phần ${++n}/${total}`);
     await bwInpaint(ctx,W,H,mask,tile);
     for(let y=Math.floor(tile.y0);y<Math.ceil(tile.y1);y++)mask.fill(0,y*W+Math.floor(tile.x0),y*W+Math.ceil(tile.x1));}}
   bwStats.cleaned++;}
  else if(lines.some(l=>l.hit))bwStats.leftover++;
  if(s.markText)bwStamp(ctx,W,H,s.markText,s.markTpl||1);
  return {found,cleaned:!!masked,leftover:!masked&&lines.some(l=>l.hit),lines:lines.map(l=>({text:l.text,conf:+l.conf.toFixed(2),box:[l.x0,l.y0,l.x1,l.y1].map(Math.round),brand:l.hit?.brand||null,masked:!!l.box}))};
 }
 if(s.markText)bwStamp(ctx,W,H,s.markText,s.markTpl||1);
 return {found:[],cleaned:false,leftover:false};
}
const bwActive=s=>s.auto&&(bwParseBrands(s.brands).length||s.markText);
