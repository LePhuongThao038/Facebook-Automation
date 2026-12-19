// 0.3.0 · Luồng nền xử lý watermark: đọc chữ + xóa bằng LaMa + chèn chữ shop, để giao diện không bị treo.
importScripts('brand-wm.js');const q=new URL(location.href).searchParams;self.BW_GPU=q.get('gpu')!=='0'&&!!self.navigator?.gpu;// card đồ họa (WebGPU) nhanh hơn CPU khoảng 2 lần; không có thì tự dùng CPU
// Nhiều luồng CPU đang làm treo ONNX Runtime trong luồng nền nên mặc định 1 luồng.
self.BW_THREADS=1;if(q.get('threads'))self.BW_THREADS=+q.get('threads');
onmessage=async({data:{id,blob,settings}})=>{
 try{
  const t0=performance.now(),b=await createImageBitmap(blob),W=b.width,H=b.height,c=new OffscreenCanvas(W,H),ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(b,0,0);b.close();
  const before={...bwStats,unknown:undefined};bwStats.unknown=new Map();
  const result=await bwProcessCanvas(ctx,W,H,settings,msg=>postMessage({id,progress:msg}));
  const out=new Uint8Array(await (await c.convertToBlob({type:'image/jpeg',quality:.95})).arrayBuffer());
  postMessage({id,w:W,h:H,data:out,result,unknown:[...bwStats.unknown.entries()],ms:Math.round(performance.now()-t0)},[out.buffer]);
 }catch(e){postMessage({id,error:String(e?.stack||e)});}
};
