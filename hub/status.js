// FB Desk Hub: phân loại lỗi và tính trạng thái hiển thị của một nick. Hàm thuần, kiểm thử bằng tests/hub.mjs.
const RULES=[
 ['checkpoint',/checkpoint|tạm khóa|bị khóa|xác minh|hạn chế|restricted|kiểm tra tài khoản/i],
 ['ui-changed',/không thấy nút|không tìm thấy|không tìm được|selector|giao diện/i],
 ['media',/media|ảnh|video|tệp|dung lượng|MB|Media Bridge|tải lên/i],
 ['network',/timeout|timed out|HTTP \d|mạng|network|fetch|kết nối/i],
 ['interrupted',/gián đoạn|mất liên lạc|reload/i]
];
export const CLASS_LABEL={checkpoint:'Checkpoint / hạn chế','ui-changed':'Facebook đổi giao diện',media:'Lỗi ảnh/video',network:'Lỗi mạng',interrupted:'Bị gián đoạn',backdate:'Chưa đổi được ngày','needs-check':'Cần xác nhận',other:'Lỗi khác'};
export function classifyError(job){
 if(!job||['success','queued','running','cancelled'].includes(job.state))return '';
 if(job.state==='partial'&&/ngày|date/i.test(job.error||''))return 'backdate';
 for(const [k,re] of RULES)if(re.test(job.error||''))return k;
 if(['unknown','partial','verifying'].includes(job.state))return 'needs-check';
 return job.state==='failed'?'other':'';
}
const hhmm=iso=>{const t=new Date(iso);return Number.isFinite(t.getTime())?t.toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'}):'';};
// tone: ok | warn | danger | off. Trả về những gì màn hình chính cần, không hơn.
export function profileStatus(report,lastSeen,now=Date.now()){
 const age=now-lastSeen,jobs=report?.jobs||[],bot=report?.bot||{},run=report?.run||{};
 const needs=jobs.filter(j=>['unknown','partial'].includes(j.state)).length;
 const queued=jobs.filter(j=>j.state==='queued').length;
 const tasks=[];
 if(age>15*60000)return {tone:'off',label:'Profile đóng',next:'Tắt lúc '+hhmm(new Date(lastSeen).toISOString()),tasks:queued?[queued+' lượt chờ sẽ chạy khi mở lại profile.']:[]};
 const blocked=run.enabled===false&&run.reason&&!/theo yêu cầu/i.test(run.reason);
 if(blocked){tasks.push('Facebook chặn hoặc yêu cầu xác minh: '+run.reason+'. Mở profile, xử lý, rồi bấm Tiếp tục.');return {tone:'danger',label:'Checkpoint',next:'Đã tự dừng',tasks};}
 if(age>3*60000&&(bot.enabled||queued))tasks.push('Không nhận được tin từ profile '+Math.round(age/60000)+' phút. Profile có thể đã treo hoặc bị đóng.');
 if(needs)tasks.push(needs+' lượt đã bấm Đăng nhưng chưa rõ kết quả. Mở bài để xem rồi bấm Xác nhận.');
 const fails=jobs.filter(j=>j.finishedAt).sort((a,b)=>Date.parse(b.finishedAt)-Date.parse(a.finishedAt)).slice(0,3);
 if(fails.length===3&&fails.every(j=>j.state==='failed')&&new Set(fails.map(classifyError)).size===1)tasks.push('3 lượt gần nhất cùng lỗi: '+CLASS_LABEL[classifyError(fails[0])]+' ('+String(fails[0].error||'').slice(0,120)+').');
 const next=bot.running?'Đang đăng: '+(bot.running.title||'…'):bot.nextDueAt?'Lượt kế lúc '+hhmm(bot.nextDueAt):queued?'':'Hết bài';
 if(age>3*60000&&(bot.enabled||queued))return {tone:'warn',label:'Mất liên lạc',next,tasks};
 if(needs)return {tone:'warn',label:'Cần xác nhận '+needs,next,tasks};
 if(!bot.enabled&&queued)return {tone:'warn',label:'Đang dừng',next:bot.pauseReason||'Bot bài viết đang dừng',tasks:[...tasks,'Có '+queued+' lượt đang chờ nhưng bot bài viết đang dừng.']};
 if(tasks.length)return {tone:'warn',label:'Cần xem',next,tasks};
 if(bot.running)return {tone:'ok',label:'Đang chạy',next,tasks};
 if(queued)return {tone:'ok',label:'Đang chờ',next,tasks};
 return {tone:'ok',label:'Rảnh',next,tasks};
}
// So sánh phiên bản dạng 3.8.8 / 3.8.10.
export function newer(a,b){const x=String(a).split('.').map(Number),y=String(b).split('.').map(Number);for(let i=0;i<Math.max(x.length,y.length);i++){const d=(x[i]||0)-(y[i]||0);if(d)return d>0;}return false;}
