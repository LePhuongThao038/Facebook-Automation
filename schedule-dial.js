// 3.8.8: bỏ đồng hồ xoay, hẹn giờ bằng ô nhập: giờ bắt đầu (để trống = ngay), khoảng cách (phút), lệch ngẫu nhiên.
// Giữ nguyên tên hàm/giá trị trả về để v2.js không phải đổi.
const MIN_GAP=1,MAX_GAP=24*60,MAX_AHEAD=14*24*60;
const pad=n=>String(n).padStart(2,'0');
const clock=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes());};
const dayLabel=t=>{const d=new Date(t),today=new Date();const a=new Date(d.getFullYear(),d.getMonth(),d.getDate()),b=new Date(today.getFullYear(),today.getMonth(),today.getDate());const diff=Math.round((a-b)/86400000);return diff===0?'hôm nay':diff===1?'ngày mai':pad(d.getDate())+'/'+pad(d.getMonth()+1);};
export function formatGap(minutes){const h=Math.floor(minutes/60),m=minutes%60;return h?(h+' giờ'+(m?' '+m+' phút':'')):m+' phút';}

// Thời điểm đăng dự kiến của n bài, dùng chung cho xem trước và kiểm thử.
export function previewTimes({startAt,minutes},count,now=Date.now()){
 const start=Math.max(now,startAt||now);return Array.from({length:Math.max(0,count)},(_,i)=>start+i*minutes*60000);
}

// 3.8.7: lệch ngẫu nhiên ±giây cho mỗi bài (tránh nhịp đăng cố định đúng N phút, giây :00). Tối đa = nửa khoảng cách − 30 giây.
export const maxJitterFor=minutes=>Math.max(0,Math.floor(minutes*30-30));
export function createScheduleDial(root,{minutes=3,jitterSeconds=45,onChange=()=>{},now=()=>Date.now()}={}){
 const state={gap:Math.min(MAX_GAP,Math.max(MIN_GAP,Math.round(minutes))),startAt:0,count:0,jitter:Math.max(0,Math.round(jitterSeconds))};
 const local=t=>{const d=new Date(t);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes());};
 const mk=(tag,props={})=>Object.assign(document.createElement(tag),props);
 root.classList.add('dial','dial-inputs');root.replaceChildren();
 const start=mk('input',{type:'datetime-local'});start.setAttribute('aria-label','Giờ đăng bài đầu tiên');
 const nowBtn=mk('button',{type:'button',className:'dial-reset',textContent:'Ngay bây giờ'});
 const gapInput=mk('input',{type:'number',min:String(MIN_GAP),max:String(MAX_GAP),step:'1',value:String(state.gap)});gapInput.setAttribute('aria-label','Khoảng cách giữa hai bài, phút');
 const jitterInput=mk('input',{type:'number',min:'0',step:'5',value:String(state.jitter)});jitterInput.setAttribute('aria-label','Lệch ngẫu nhiên mỗi bài, giây');
 const jitterNote=mk('small');const preview=mk('p',{className:'dial-preview'});preview.setAttribute('role','status');preview.setAttribute('aria-live','polite');
 const row=(text,...kids)=>{const l=mk('label');l.append(text,...kids);return l;};
 root.append(row('Giờ bắt đầu ',start,' ',nowBtn),row('Mỗi bài cách ',gapInput,' phút'),row('Lệch ngẫu nhiên mỗi bài ± ',jitterInput,' giây ',jitterNote),preview);
 start.addEventListener('change',()=>{const t=Date.parse(start.value);state.startAt=Number.isFinite(t)&&t>now()?t:0;if(!state.startAt)start.value='';render();});
 nowBtn.addEventListener('click',()=>{state.startAt=0;start.value='';render();});
 gapInput.addEventListener('input',()=>{const v=Math.round(Number(gapInput.value));if(v>=MIN_GAP){state.gap=Math.min(MAX_GAP,v);render();}});
 gapInput.addEventListener('change',()=>{gapInput.value=String(state.gap);});
 jitterInput.addEventListener('input',()=>{state.jitter=Math.max(0,Math.round(Number(jitterInput.value)||0));render();});
 function value(){const startAt=state.startAt>now()?state.startAt:0;return {minutes:state.gap,startAt,jitterSeconds:Math.min(state.jitter,maxJitterFor(state.gap))};}
 function render(){
  if(state.startAt&&state.startAt<=now()){state.startAt=0;start.value='';}
  start.min=local(now());nowBtn.hidden=!state.startAt;
  const max=maxJitterFor(state.gap),J=Math.min(state.jitter,max);jitterInput.max=String(max);
  jitterNote.textContent=max?(state.jitter>J?'(tối đa '+J+' giây với khoảng cách này)':'(tối đa '+max+' giây)'):'(cách 1 phút: không lệch được)';
  const v=value(),times=previewTimes(v,Math.min(state.count||3,4),now());
  preview.textContent=(state.count?state.count+' bài · ':'')+'Bắt đầu '+(v.startAt?dayLabel(times[0])+' '+clock(times[0]):'ngay')+', mỗi bài cách '+formatGap(state.gap)+' → '+times.map(clock).join(' · ')+(state.count>4?' …':'')+(J?' · mỗi bài lệch ngẫu nhiên ±'+J+' giây':'');
  onChange(v);
 }
 const ticker=setInterval(render,30000);
 render();
 return {
  value,
  setMinutes(v){if(Number.isFinite(Number(v))&&Number(v)>=MIN_GAP){state.gap=Math.min(MAX_GAP,Math.round(Number(v)));gapInput.value=String(state.gap);render();}},
  setCount(n){state.count=Math.max(0,Number(n)||0);render();},
  roll(delta){if(delta){state.gap=Math.min(MAX_GAP,Math.max(MIN_GAP,state.gap+delta));gapInput.value=String(state.gap);render();}},
  setMode(){},
  destroy(){clearInterval(ticker);}
 };
}
