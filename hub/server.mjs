// FB Desk Hub (giai đoạn 1, chỉ quan sát). Chạy: node hub/server.mjs  (hoặc Start-Hub.cmd)
// Chỉ nghe 127.0.0.1. Nhận báo cáo từ extension FB Desk, lưu SQLite, phục vụ màn hình tổng.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {classifyError,profileStatus,newer,CLASS_LABEL} from './status.js';

export const PORT=Number(process.env.DESK_HUB_PORT||47840);
const here=path.dirname(fileURLToPath(import.meta.url));
const MAX_BODY=512*1024;

export function openDb(file){
 if(file!==':memory:')fs.mkdirSync(path.dirname(file),{recursive:true});
 const db=new DatabaseSync(file);
 db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS profiles(installId TEXT PRIMARY KEY,extensionId TEXT,label TEXT,actorName TEXT,actorUid TEXT,version TEXT,firstSeen INTEGER,lastSeen INTEGER,latest TEXT);
 CREATE TABLE IF NOT EXISTS reports(installId TEXT,receivedAt INTEGER,json TEXT);
 CREATE INDEX IF NOT EXISTS reports_at ON reports(receivedAt);
 CREATE TABLE IF NOT EXISTS jobs(installId TEXT,jobId TEXT,kind TEXT,title TEXT,state TEXT,dueAt TEXT,startedAt TEXT,finishedAt TEXT,url TEXT,error TEXT,errorClass TEXT,updatedAt INTEGER,PRIMARY KEY(installId,jobId));
 CREATE TABLE IF NOT EXISTS job_events(installId TEXT,jobId TEXT,fromState TEXT,toState TEXT,at INTEGER);`);
 return db;
}

export function validReport(r){
 return r&&r.schema==='desk.hub.report/1'&&/^[\w-]{8,64}$/.test(r.installId||'')&&typeof r.version==='string'&&Array.isArray(r.jobs)&&r.jobs.length<=300;
}

export function ingest(db,r,now=Date.now()){
 const old=db.prepare('SELECT installId FROM profiles WHERE installId=?').get(r.installId);
 if(old)db.prepare('UPDATE profiles SET extensionId=?,actorName=?,actorUid=?,version=?,lastSeen=?,latest=? WHERE installId=?').run(r.extensionId,r.actor?.name||'',r.actor?.uid||'',r.version,now,JSON.stringify(r),r.installId);
 else db.prepare('INSERT INTO profiles(installId,extensionId,label,actorName,actorUid,version,firstSeen,lastSeen,latest) VALUES(?,?,?,?,?,?,?,?,?)').run(r.installId,r.extensionId,'',r.actor?.name||'',r.actor?.uid||'',r.version,now,now,JSON.stringify(r));
 db.prepare('INSERT INTO reports(installId,receivedAt,json) VALUES(?,?,?)').run(r.installId,now,JSON.stringify(r));
 const get=db.prepare('SELECT state FROM jobs WHERE installId=? AND jobId=?');
 const up=db.prepare(`INSERT INTO jobs(installId,jobId,kind,title,state,dueAt,startedAt,finishedAt,url,error,errorClass,updatedAt) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
  ON CONFLICT(installId,jobId) DO UPDATE SET kind=excluded.kind,title=excluded.title,state=excluded.state,dueAt=excluded.dueAt,startedAt=excluded.startedAt,finishedAt=excluded.finishedAt,url=excluded.url,error=excluded.error,errorClass=excluded.errorClass,updatedAt=excluded.updatedAt`);
 const ev=db.prepare('INSERT INTO job_events(installId,jobId,fromState,toState,at) VALUES(?,?,?,?,?)');
 for(const j of r.jobs){
  if(!j?.id||j.dryRun)continue;
  const prev=get.get(r.installId,j.id)?.state||null;
  up.run(r.installId,j.id,j.kind||'post',j.title||'',j.state||'',j.dueAt,j.startedAt,j.finishedAt,j.url||'',j.error||'',classifyError(j),now);
  if(prev!==j.state)ev.run(r.installId,j.id,prev,j.state,now);
 }
 db.prepare('DELETE FROM reports WHERE receivedAt<?').run(now-14*86400000);
}

const dayStart=now=>{const d=new Date(now+7*3600000);d.setUTCHours(0,0,0,0);return d.getTime()-7*3600000;};
export function overview(db,now=Date.now()){
 const rows=db.prepare('SELECT * FROM profiles ORDER BY COALESCE(NULLIF(label,\'\'),actorName)').all();
 let newest='0';for(const p of rows)if(newer(p.version,newest))newest=p.version;
 const since=new Date(dayStart(now)).toISOString();
 const today=db.prepare("SELECT installId,kind,state,count(*) n FROM jobs WHERE finishedAt>=? GROUP BY installId,kind,state").all(since);
 const sum=(id,kind,state)=>today.filter(t=>(!id||t.installId===id)&&(!kind||t.kind===kind)&&t.state===state).reduce((a,t)=>a+t.n,0);
 const profiles=rows.map(p=>{
  const r=JSON.parse(p.latest||'{}'),st=profileStatus(r,p.lastSeen,now);
  const tasks=[...st.tasks];if(newer(newest,p.version))tasks.push('Đang chạy FB Desk '+p.version+', bản mới nhất trên máy là '+newest+'. Tải lại extension.');
  return {installId:p.installId,name:p.actorName||'Chưa liên kết nick',label:p.label||'',version:p.version,outdated:newer(newest,p.version),tone:st.tone,status:st.label,next:st.next,tasks,
   today:{posts:sum(p.installId,'post','success'),stories:sum(p.installId,'story','success'),failed:sum(p.installId,null,'failed')},
   recent:db.prepare('SELECT kind,title,state,finishedAt,url,error,errorClass FROM jobs WHERE installId=? AND finishedAt IS NOT NULL ORDER BY finishedAt DESC LIMIT 5').all(p.installId).map(j=>({...j,errorLabel:CLASS_LABEL[j.errorClass]||''}))};
 });
 const alerts=profiles.filter(p=>p.tone==='danger'||p.tone==='warn').map(p=>({name:p.label||p.name,text:p.status}));
 return {now,newest,profiles,alerts,today:{posts:sum(null,'post','success'),stories:sum(null,'story','success'),failed:sum(null,null,'failed')}};
}

export function metrics(db,days=14,now=Date.now()){
 const since=new Date(dayStart(now)-(days-1)*86400000).toISOString();
 const rows=db.prepare(`SELECT substr(datetime(finishedAt,'+7 hours'),1,10) day,kind,state,errorClass,count(*) n,
   avg((julianday(finishedAt)-julianday(startedAt))*86400) secs FROM jobs WHERE finishedAt>=? AND state IN('success','failed','partial','unknown') GROUP BY day,kind,state,errorClass ORDER BY day`).all(since);
 return {since,rows};
}

function send(res,code,body,type='application/json; charset=utf-8'){res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(typeof body==='string'||Buffer.isBuffer(body)?body:JSON.stringify(body));}
function readBody(req){return new Promise((ok,bad)=>{let n=0;const parts=[];req.on('data',c=>{n+=c.length;if(n>MAX_BODY){bad(Object.assign(Error('too large'),{code:413}));req.destroy();}else parts.push(c);});req.on('end',()=>ok(Buffer.concat(parts).toString('utf8')));req.on('error',bad);});}

export function createServer(db){
 const self='http://127.0.0.1:'+PORT;
 return http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,self),origin=req.headers.origin||'';
   if(req.method==='POST'&&url.pathname==='/v1/report'){
    if(!/^chrome-extension:\/\/[a-p]{32}$/.test(origin))return send(res,403,{error:'origin'});
    const r=JSON.parse(await readBody(req));if(!validReport(r))return send(res,400,{error:'schema'});
    ingest(db,r);return send(res,204,'');
   }
   if(req.method==='GET'&&url.pathname==='/v1/overview')return send(res,200,overview(db));
   if(req.method==='GET'&&url.pathname==='/v1/metrics')return send(res,200,metrics(db,Math.min(90,Number(url.searchParams.get('days'))||14)));
   if(req.method==='PUT'&&/^\/v1\/profile\/[\w-]+\/label$/.test(url.pathname)){
    if(origin&&origin!==self)return send(res,403,{error:'origin'});
    const {label}=JSON.parse(await readBody(req));db.prepare('UPDATE profiles SET label=? WHERE installId=?').run(String(label||'').slice(0,60),url.pathname.split('/')[3]);return send(res,204,'');
   }
   if(req.method==='GET'&&(url.pathname==='/'||url.pathname==='/index.html'))return send(res,200,fs.readFileSync(path.join(here,'ui','index.html')),'text/html; charset=utf-8');
   if(req.method==='GET'&&url.pathname==='/status.js')return send(res,200,fs.readFileSync(path.join(here,'status.js')),'text/javascript; charset=utf-8');
   send(res,404,{error:'not found'});
  }catch(e){send(res,e.code===413?413:400,{error:String(e.message||e).slice(0,200)});}
 });
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
 const file=process.env.DESK_HUB_DB||path.join(process.env.LOCALAPPDATA||here,'FacebookDesk','Hub','hub.db');
 const db=openDb(file);
 createServer(db).listen(PORT,'127.0.0.1',()=>console.log('FB Desk Hub: http://127.0.0.1:'+PORT+'  ·  dữ liệu: '+file));
}
