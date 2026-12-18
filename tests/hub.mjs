// node --test tests/hub.mjs   (Hub giai đoạn 1: báo cáo, phân loại lỗi, trạng thái, nhận và tổng hợp)
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildReport} from '../hub-report.js';
import {classifyError,profileStatus,newer} from '../hub/status.js';
import {openDb,ingest,overview,validReport,createServer} from '../hub/server.mjs';

const now=Date.parse('2026-12-16T08:00:00Z');
const meta={installId:'abcdef12-3456',extensionId:'hlhoaopfnnnjcjlpgnekljefkfgjnoed',version:'3.8.8',postResearchVersion:'0.2.27'};
const store=(jobs,extra={})=>({deskV2:{posts:[{id:'p1',state:'success'},{id:'p2',state:'queued'}],stories:[{id:'s1'}],bot:{enabled:true,jobs}},deskLinkedActor:{name:'Mai Anh',url:'https://www.facebook.com/profile.php?id=61576804964489',uid:'61576804964489'},...extra});
const J=(id,state,o={})=>({id,postId:'p'+id,state,post:{title:'Bài '+id,text:'CAPTION BÍ MẬT',media:[{url:'x'}]},dueAt:'2026-12-16T07:00:00Z',startedAt:'2026-12-16T07:00:00Z',finishedAt:state==='queued'?null:'2026-12-16T07:03:00Z',...o});

test('buildReport: chỉ gửi trường cần thiết, không gửi caption/media', ()=>{
 const r=buildReport(store([J('1','success',{postUrl:'https://www.facebook.com/p/1'}),J('2','queued',{dueAt:'2026-12-16T09:00:00Z'})]),meta,now);
 assert.equal(r.schema,'desk.hub.report/1');assert.equal(r.actor.uid,'61576804964489');assert.equal(r.bot.nextDueAt,'2026-12-16T09:00:00.000Z');
 assert.equal(r.jobs.length,2);assert.ok(!JSON.stringify(r).includes('CAPTION BÍ MẬT'));assert.equal(r.posts.success,1);assert.ok(validReport(r));
});
test('buildReport: dữ liệu rỗng vẫn hợp lệ', ()=>{const r=buildReport({},meta,now);assert.ok(validReport(r));assert.equal(r.bot.nextDueAt,null);});
test('buildReport: bỏ lượt đã xong quá 7 ngày', ()=>{
 const r=buildReport(store([J('old','success',{dueAt:'2026-11-01T00:00:00Z',startedAt:'2026-11-01T00:00:00Z',finishedAt:'2026-11-01T00:03:00Z'}),J('n','queued')]),meta,now);
 assert.deepEqual(r.jobs.map(j=>j.id),['n']);
});
test('classifyError', ()=>{
 assert.equal(classifyError({state:'failed',error:'Facebook yêu cầu xác minh (checkpoint)'}),'checkpoint');
 assert.equal(classifyError({state:'failed',error:'Không thấy nút Đăng'}),'ui-changed');
 assert.equal(classifyError({state:'partial',error:'Bài đã đăng nhưng chưa đổi được ngày'}),'backdate');
 assert.equal(classifyError({state:'unknown',error:''}),'needs-check');
 assert.equal(classifyError({state:'success'}),'');
});
test('profileStatus: các trạng thái chính', ()=>{
 const base=buildReport(store([J('2','queued',{dueAt:'2026-12-16T09:00:00Z'})]),meta,now);
 assert.equal(profileStatus(base,now-30000,now).label,'Đang chờ');
 assert.equal(profileStatus(base,now-20*60000,now).tone,'off');
 assert.equal(profileStatus(base,now-5*60000,now).label,'Mất liên lạc');
 const cp=buildReport(store([],{deskRunControl:{enabled:false,reason:'Facebook yêu cầu xác minh tài khoản',at:now}}),meta,now);
 assert.equal(profileStatus(cp,now,now).label,'Checkpoint');
 const need=buildReport(store([J('3','unknown')]),meta,now);assert.equal(profileStatus(need,now,now).label,'Cần xác nhận 1');
 const idle=buildReport(store([J('1','success')]),meta,now);assert.equal(profileStatus(idle,now,now).label,'Rảnh');
 const three=buildReport(store(['a','b','c'].map((k,i)=>J(k,'failed',{error:'Không thấy nút Đăng',finishedAt:'2026-12-16T07:0'+i+':00Z'}))),meta,now);
 assert.ok(profileStatus(three,now,now).tasks.some(t=>t.includes('3 lượt gần nhất')));
});
test('newer', ()=>{assert.ok(newer('3.8.10','3.8.9'));assert.ok(!newer('3.8.8','3.8.8'));});
test('ingest + overview: trạng thái, sự kiện, bản cũ', ()=>{
 const db=openDb(':memory:');
 ingest(db,buildReport(store([J('1','running')]),meta,now),now);
 ingest(db,buildReport(store([J('1','success',{postUrl:'https://www.facebook.com/p/1'})]),meta,now),now+60000);
 ingest(db,buildReport(store([]),{...meta,installId:'zzzzzzzz-old',version:'3.8.7'},now),now);
 const ev=db.prepare('SELECT fromState,toState FROM job_events WHERE jobId=?').all('1');
 assert.deepEqual(ev.map(e=>e.toState),['running','success']);
 const o=overview(db,now+60000);assert.equal(o.profiles.length,2);assert.equal(o.today.posts,1);
 assert.ok(o.profiles.find(p=>p.version==='3.8.7').outdated);
});
test('server: chặn origin lạ, nhận origin extension', async()=>{
 const db=openDb(':memory:'),srv=createServer(db).listen(0,'127.0.0.1');await new Promise(r=>srv.once('listening',r));
 const url='http://127.0.0.1:'+srv.address().port+'/v1/report',body=JSON.stringify(buildReport(store([]),meta,now));
 const bad=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://evil.example'},body});assert.equal(bad.status,403);
 const ok=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Origin:'chrome-extension://hlhoaopfnnnjcjlpgnekljefkfgjnoed'},body});assert.equal(ok.status,204);
 const big=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Origin:'chrome-extension://hlhoaopfnnnjcjlpgnekljefkfgjnoed'},body:'x'.repeat(600*1024)}).catch(()=>({status:413}));assert.equal(big.status,413);
 srv.close();
});
