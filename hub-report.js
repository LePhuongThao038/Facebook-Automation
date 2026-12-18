// 3.8.8-hub: gửi trạng thái của profile này về FB Desk Hub trên cùng máy (chỉ quan sát).
// Không gửi cookie, token, API key, proxy, caption hay media. Hub hỏng hoặc không chạy thì bỏ qua, không ảnh hưởng việc đăng.
export const HUB_URL='http://127.0.0.1:47840/v1/report';
export const HUB_SCHEMA='desk.hub.report/1';
const WATCH=['deskV2','deskLinkedActor','deskRestrictionHistory','deskAutosaveStatus','deskLinksStatus','deskRunControl'];
const DAY=86400000;
const cut=(v,n)=>String(v??'').slice(0,n);
const iso=v=>{const t=Date.parse(v||'');return Number.isFinite(t)?new Date(t).toISOString():null;};

// Hàm thuần: dựng báo cáo từ dữ liệu trong chrome.storage.local. Kiểm thử bằng Node (tests/hub-report.mjs).
export function buildReport(store,meta,now=Date.now()){
 const d=store.deskV2||{},b=d.bot||{},jobs=b.jobs||[],posts=d.posts||[],stories=d.stories||[];
 const count=(xs,key)=>xs.reduce((m,x)=>{const k=String(x[key]||'unknown');m[k]=(m[k]||0)+1;return m;},{});
 const recent=jobs.filter(j=>{const t=Math.max(...['dueAt','startedAt','finishedAt','createdAt'].map(k=>Date.parse(j[k]||'')).filter(Number.isFinite),0);return t>=now-7*DAY||!['success','failed','cancelled'].includes(j.state);});
 const queued=jobs.filter(j=>j.state==='queued').map(j=>Date.parse(j.dueAt)).filter(Number.isFinite);
 const running=jobs.find(j=>['running','verifying'].includes(j.state));
 const run=store.deskRunControl||{};
 const actor=store.deskLinkedActor||b.actor||{};
 const save=store.deskAutosaveStatus||{},links=store.deskLinksStatus||{};
 return {
  schema:HUB_SCHEMA,
  installId:cut(meta.installId,64),extensionId:cut(meta.extensionId,64),version:cut(meta.version,20),postResearchVersion:cut(meta.postResearchVersion,20),
  sentAt:new Date(now).toISOString(),
  actor:{name:cut(actor.name,90),uid:cut(actor.uid||(()=>{try{return new URL(actor.url).searchParams.get('id')}catch{return ''}})(),25)},
  run:{enabled:run.enabled!==false,reason:cut(run.reason,300),at:run.at?new Date(run.at).toISOString():null},
  bot:{enabled:Boolean(b.enabled),storiesPaused:Boolean(b.storiesPaused),pauseReason:cut(b.pauseReason,300),
   nextDueAt:queued.length?new Date(Math.min(...queued)).toISOString():null,
   running:running?{id:cut(running.id,64),title:cut(running.post?.title,80),kind:running.kind==='story'?'story':'post',stage:cut(running.stage,80)}:null},
  posts:count(posts,'state'),
  stories:{total:stories.length},
  jobs:recent.slice(-300).map(j=>({id:cut(j.id,64),postId:cut(j.postId,64),kind:j.kind==='story'?'story':'post',title:cut(j.post?.title,80),state:cut(j.state,20),stage:cut(j.stage,80),
   dueAt:iso(j.dueAt),startedAt:iso(j.startedAt),finishedAt:iso(j.finishedAt),url:cut(j.postUrl,300),error:cut(j.error,300),backdate:Boolean(j.backdate),dryRun:Boolean(j.dryRun)})),
  restrictions:(store.deskRestrictionHistory||[]).slice(0,10).map(r=>({at:r.at?new Date(r.at).toISOString():null,reason:cut(r.reason,300)})),
  autosave:{ok:save.ok!==false&&!save.error,at:save.at?new Date(save.at).toISOString():null,error:cut(save.error,200),linksOk:links.ok!==false&&!links.error,linksError:cut(links.error,200)}
 };
}

let timer=null,postResearchVersion='';
async function meta(){
 let {deskHubInstallId:installId}=await chrome.storage.local.get('deskHubInstallId');
 if(!installId){installId=crypto.randomUUID();await chrome.storage.local.set({deskHubInstallId:installId});}
 if(!postResearchVersion)postResearchVersion=await fetch(chrome.runtime.getURL('post-research/manifest.json')).then(r=>r.json()).then(m=>m.version).catch(()=>'-');
 return {installId,extensionId:chrome.runtime.id,version:chrome.runtime.getManifest().version,postResearchVersion};
}
export async function sendReport(){
 try{
  const store=await chrome.storage.local.get([...WATCH,'deskHubOff']);
  if(store.deskHubOff)return {ok:false,off:true};
  const body=JSON.stringify(buildReport(store,await meta()));
  const res=await fetch(HUB_URL,{method:'POST',headers:{'Content-Type':'application/json'},body,signal:AbortSignal.timeout(2000)});
  const ok=res.ok;await chrome.storage.session.set({deskHubSeen:{ok,at:Date.now()}}).catch(()=>{});return {ok};
 }catch{await chrome.storage.session.set({deskHubSeen:{ok:false,at:Date.now()}}).catch(()=>{});return {ok:false};}
}
const soon=()=>{clearTimeout(timer);timer=setTimeout(()=>{sendReport();},5000);};
export function initHubReport(){
 chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&WATCH.some(k=>k in changes))soon();});
 chrome.alarms.create('desk-hub',{periodInMinutes:1});
 chrome.alarms.onAlarm.addListener(a=>{if(a.name==='desk-hub')sendReport();});
 soon();
}
