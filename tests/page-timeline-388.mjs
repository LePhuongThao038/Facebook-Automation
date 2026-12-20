// 3.8.8: dòng thời gian Page/fanpage. Link thời gian là "#?" tới khi rê chuột, Facebook điền /posts/ sau ~300 ms.
// Bản cũ lấy link ảnh đầu (/photo/?fbid=) → chỉ ra 1 ảnh, caption "This photo is from a post". Chạy: node tests/page-timeline-388.mjs
// Không cần Playwright: mở Chrome headless qua DevTools Protocol.
import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
const repo=new URL('..',import.meta.url),dir=mkdtempSync(join(tmpdir(),'fbdesk-')),pageFile=join(dir,'page.html');
writeFileSync(pageFile,`
<!doctype html><html><head><meta charset="utf-8"></head><body><div role="main"><div role="feed">
<div class="card" id="c1"><h2><a href="https://www.facebook.com/23dotatv">23 Dota TV</a></h2>
 <a id="t1" href="#?abc" aria-describedby="d1">2 giờ</a><span id="d1">Thứ Hai, 8 Tháng 12, 2026</span>
 <div data-ad-preview="message"><div dir="auto">Album 3 ảnh của Page</div></div>
 <a href="https://www.facebook.com/photo/?fbid=111&set=pcb.999"><img src="a.jpg"></a><a href="https://www.facebook.com/photo/?fbid=112&set=pcb.999"><img src="b.jpg"></a><a href="https://www.facebook.com/photo/?fbid=113&set=pcb.999"><img src="c.jpg"></a>
 <div aria-label="Hành động đối với bài viết này" role="button">...</div></div>
<div class="card" id="c2"><h2><a href="https://www.facebook.com/23dotatv">23 Dota TV</a></h2>
 <a id="t2" href="#?def">5 giờ</a>
 <div data-ad-preview="message"><div dir="auto">Clip highlight</div></div><a href="https://www.facebook.com/23dotatv/videos/5555555555/"><video></video></a>
 <div aria-label="Hành động đối với bài viết này" role="button">...</div></div>
<div class="card" id="c3"><h2><a href="https://www.facebook.com/yenzo22501">Nguyễn Yến</a></h2>
 <a href="https://www.facebook.com/yenzo22501/posts/pfbidPROFILE">1 ngày</a>
 <div data-ad-preview="message"><div dir="auto">Bài profile</div></div>
 <a href="https://www.facebook.com/photo/?fbid=301"><img src="p.jpg"></a>
 <div aria-label="Hành động đối với bài viết này" role="button">...</div></div>
</div></div>
<script>
for(const [id,url] of [['t1','https://www.facebook.com/23dotatv/posts/pfbidPAGEALBUM?__cft__=x'],['t2','https://www.facebook.com/23dotatv/posts/pfbidPAGEVIDEO']])
 document.getElementById(id).addEventListener('mouseover',e=>setTimeout(()=>e.target.href=url,300),{once:true});
</script></body></html>
`);
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=9333','--user-data-dir='+join(dir,'prof'),'about:blank']);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let tabs;for(let i=0;i<40;i++){try{tabs=await (await fetch('http://127.0.0.1:9333/json')).json();if(tabs.find(t=>t.type==='page'))break}catch{}await sleep(250)}
const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
let id=0;const pend={};ws.onmessage=m=>{const d=JSON.parse(m.data);pend[d.id]?.(d)};
const send=(method,params)=>new Promise(r=>{pend[++id]=r;ws.send(JSON.stringify({id,method,params}))});
const ev=async expr=>{const r=await send('Runtime.evaluate',{expression:expr,awaitPromise:true,returnByValue:true});if(r.result.exceptionDetails)throw Error(JSON.stringify(r.result.exceptionDetails).slice(0,600));return r.result.result.value};
await send('Page.enable');await send('Page.navigate',{url:'file:///'+pageFile.replace(/\\/g,'/')});await sleep(1200);
// fake facebook location so url() keeps links: links are absolute already
await ev(readFileSync(new URL('post-research/caption.js',repo),'utf8')+';0');
await ev(readFileSync(new URL('post-research/scan.js',repo),'utf8')+';0');
const out=await ev("researchScan('profileStep',10).then(r=>r.rows.map(x=>x.url+' | '+x.body))");
ws.close();chrome.kill();
assert.deepEqual(out.map(x=>x.split(' | ')[0]).sort(),['https://www.facebook.com/23dotatv/posts/pfbidPAGEALBUM','https://www.facebook.com/23dotatv/posts/pfbidPAGEVIDEO','https://www.facebook.com/yenzo22501/posts/pfbidPROFILE']);
assert.ok(!out.some(x=>/\/photo\//.test(x)),'còn link ảnh');
console.log('PASS page-timeline-388\n ✓ Page: bài album/video lấy link /posts/ (chờ link thời gian), không lấy link ảnh đầu\n ✓ Profile cá nhân: giữ nguyên');
