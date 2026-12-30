// 3.8.10: mốc thời gian dạng href="?__cft__..." của nick bật chế độ chuyên nghiệp. Trang mô phỏng, không kết nối Facebook thật.
// Tự điều khiển Chrome ẩn qua CDP nên không cần Playwright.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectPost} from '../published-link.js';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const dir=mkdtempSync(join(tmpdir(),'desk-3810-'));
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+dir,'--no-first-run','about:blank'],{stdio:'ignore'});
const PAGE='https://www.facebook.com/maianh.test',NAME='Mai Anh Test',TEXT='Có người tột đỉnh vinh hoa, có người chỉ cần bình yên 😊';
const actor={url:PAGE,name:NAME},results=[];
let ws;
try{
 const portFile=join(dir,'DevToolsActivePort');for(let i=0;i<60&&!existsSync(portFile);i++)await wait(250);
 const port=readFileSync(portFile,'utf8').split('\n')[0];
 const target=(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t=>t.type==='page');
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((ok,bad)=>{ws.onopen=ok;ws.onerror=bad;});
 let id=0;const waiting=new Map();
 const send=(method,params={})=>new Promise((ok,bad)=>{const n=++id;waiting.set(n,{ok,bad});ws.send(JSON.stringify({id:n,method,params}));});
 ws.onmessage=e=>{const m=JSON.parse(e.data);
  if(m.method==='Fetch.requestPaused')send('Fetch.fulfillRequest',{requestId:m.params.requestId,responseCode:200,responseHeaders:[{name:'content-type',value:'text/html; charset=utf-8'}],body:Buffer.from('<!doctype html><body><div role="main"></div></body>').toString('base64')});
  const w=waiting.get(m.id);if(w){waiting.delete(m.id);m.error?w.bad(Error(m.error.message)):w.ok(m.result);}};
 const js=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||'JS');return r.result.value;};
 await send('Page.enable');await send('Fetch.enable',{patterns:[{urlPattern:'*'}]});
 const timeline=async o=>{
  await send('Page.navigate',{url:PAGE});for(let i=0;i<40&&!(await js("location.pathname==='/maianh.test'&&!!document.querySelector('[role=main]')"));i++)await wait(100);
  await js(`((o,PAGE,NAME,TEXT)=>{const feed=document.querySelector('[role=main]');feed.innerHTML='';
   const post=(text,id)=>{const card=document.createElement('div');
    card.innerHTML='<div><h2><strong><a href="'+PAGE+'?__cft__[0]=a">'+NAME+'</a></strong></h2><span><a class="ts" href="'+o.href+'">'+o.label+'</a></span><div aria-label="Actions for this post by '+NAME+'" role="button">…</div></div><div data-ad-rendering-role="story_message"><div dir="auto">'+text+' <a href="?tag=1">#tag</a></div></div>';
    const ts=card.querySelector('.ts'),fill=()=>{ts.href=PAGE+'/posts/pfbid0'+id+'?__cft__[0]=x';};if(o.hover!==false)ts.addEventListener('mouseover',fill);if(o.ready)fill();feed.append(card);};
   post('Bài cũ hôm qua không liên quan gì cả','old');post(TEXT,'new');})(${[o,PAGE,NAME,TEXT].map(x=>JSON.stringify(x)).join(',')})`);
  let r;for(let i=0;i<8;i++){r=await js(`(${inspectPost})(${JSON.stringify({actor:o.actor||actor,text:TEXT,open:false})})`);if(r.url)break;}return r;};
 const scrambled='r͏ S͏ t͏ e͏ n͏ o͏ 9͏ 0͏ :͏ 5';let r;
 r=await timeline({href:'?__cft__[0]=AZi',label:scrambled});assert.match(r.url||'',/pfbid0new/,JSON.stringify(r));results.push('nick chuyên nghiệp, mốc "?__cft__" chữ xáo trộn: lấy được link');
 r=await timeline({href:'?__cft__[0]=AZi',label:scrambled,hover:false});assert.equal(r.url,undefined);assert.equal(r.diag.stamps,1);results.push('mốc "?__cft__" không bao giờ có link: không đoán bừa');
 r=await timeline({href:'?__cft__[0]=AZi',label:scrambled,actor:{url:'https://www.facebook.com/nguoi.khac',name:'Người Khác'}});assert.equal(r.url,undefined);results.push('bài của người khác: không nhận');
 r=await timeline({href:'#?abc',label:scrambled});assert.match(r.url||'',/pfbid0new/);results.push('nick thường, mốc "#?...": vẫn lấy được link');
 r=await timeline({href:'#',label:'5 phút'});assert.match(r.url||'',/pfbid0new/);results.push('nick thường, mốc "#": vẫn lấy được link');
 r=await timeline({href:'#',label:'5 phút',ready:true});assert.match(r.url||'',/pfbid0new/);results.push('mốc có sẵn link: vẫn lấy được link');
 console.log('PASS pro-timestamp-3810');for(const x of results)console.log(' ✓',x);
}finally{try{ws?.close();}catch{}const gone=new Promise(r=>chrome.once('exit',r));chrome.kill();await Promise.race([gone,wait(3000)]);await wait(500);try{rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:300});}catch{}}
