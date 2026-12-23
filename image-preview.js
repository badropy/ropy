'use strict';
// Draw static, same-origin image previews at their physical display size.
// The underlying img stays on its original URL for the existing zoom viewer.
const RopyPreview=(()=>{
  let dispose=null;
  const maxHeader=512*1024;
  function pngHeader(bytes){
    if(bytes.length<8)return null;
    if(![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return false;
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    for(let p=8;p+8<=bytes.length;){
      const len=view.getUint32(p),name=String.fromCharCode(...bytes.subarray(p+4,p+8));
      // APNG must declare acTL before its first IDAT; leave animation to the native img.
      if(name==='acTL')return false;
      if(name==='IDAT')return true;
      if(name==='IEND'||len>maxHeader)return false;
      const end=p+len+12;if(end>bytes.length)return null;p=end;
    }
    return null;
  }
  async function staticImage(raw,signal){
    try{
      const url=new URL(raw,location.href);
      if(url.origin!==location.origin)return false;
      if(/\.jpe?g$/i.test(url.pathname))return true;
      if(!/\.png$/i.test(url.pathname))return false;
      const response=await fetch(url.href,{cache:'force-cache',signal});
      if(!response.ok||!response.body)return false;
      const reader=response.body.getReader();let bytes=new Uint8Array(0);
      try{
        while(bytes.length<maxHeader){
          const {done,value}=await reader.read();if(done)return false;
          const size=Math.min(value.length,maxHeader-bytes.length),next=new Uint8Array(bytes.length+size);
          next.set(bytes);next.set(value.subarray(0,size),bytes.length);bytes=next;
          const result=pngHeader(bytes);if(result!==null)return result;
        }
        return false;
      }finally{reader.cancel().catch(()=>{});}
    }catch{return false}
  }
  function coverRect(width,height,targetWidth,targetHeight){
    const ratio=targetWidth/targetHeight;
    const w=Math.min(width,height*ratio),h=Math.min(height,width/ratio);
    return {x:(width-w)/2,y:(height-h)/2,w,h};
  }
  function context(canvas){const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas unavailable');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';return ctx}
  function draw(img,canvas,width,height){
    let source=img,{x,y,w,h}=coverRect(img.naturalWidth,img.naturalHeight,width,height);
    const temps=[];
    try{
      // Repeated halving averages fine line art instead of dropping isolated pixels
      // when a large upload is reduced to a tiny avatar.
      while(w>width*2&&h>height*2){
        const temp=document.createElement('canvas');
        temp.width=Math.max(width,Math.ceil(w/2));temp.height=Math.max(height,Math.ceil(h/2));temps.push(temp);
        context(temp).drawImage(source,x,y,w,h,0,0,temp.width,temp.height);
        source=temp;x=y=0;w=temp.width;h=temp.height;
      }
      canvas.width=width;canvas.height=height;
      context(canvas).drawImage(source,x,y,w,h,0,0,width,height);
    }finally{temps.forEach(c=>{c.width=c.height=1})}
  }
  function close(){if(dispose){dispose();dispose=null}}
  function mount(root){
    close();
    const controller=new AbortController(),signal=controller.signal,types=new Map(),states=[];
    let frame=0;
    function queue(){
      if(!signal.aborted&&!frame)frame=requestAnimationFrame(()=>{frame=0;states.forEach(paint)});
    }
    function paint(state){
      const {img,canvas}=state;
      if(signal.aborted||!img.isConnected||!img.complete||!img.naturalWidth||!img.naturalHeight)return;
      const rect=img.getBoundingClientRect();if(!rect.width||!rect.height)return;
      if(state.static===undefined){
        state.static=null;const raw=img.currentSrc||img.src;
        if(!types.has(raw))types.set(raw,staticImage(raw,signal));
        types.get(raw).then(ok=>{state.static=ok;queue()});return;
      }
      if(state.static!==true)return;
      const scale=Math.min(window.devicePixelRatio||1,3,1200/rect.width,1600/rect.height);
      const width=Math.max(1,Math.round(rect.width*scale)),height=Math.max(1,Math.round(rect.height*scale));
      if(state.width===width&&state.height===height)return;
      try{
        draw(img,canvas,width,height);state.width=width;state.height=height;
        if(!canvas.isConnected)img.after(canvas);
        img.parentElement.classList.add('ropy-preview-ready');
      }catch{img.parentElement.classList.remove('ropy-preview-ready');canvas.remove()}
    }
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(queue):null;
    root.querySelectorAll('.ropsta-avatar>img,.ropsta-photo-grid button[data-gallery-photo]>img,.gallery-grid button[data-gallery-photo]>img').forEach(img=>{
      const canvas=document.createElement('canvas');canvas.className='ropy-smooth-preview';canvas.setAttribute('aria-hidden','true');
      states.push({img,canvas,static:undefined,width:0,height:0});
      img.addEventListener('load',queue,{signal});observer?.observe(img);
    });
    window.addEventListener('resize',queue,{signal});
    dispose=()=>{controller.abort();observer?.disconnect();if(frame)cancelAnimationFrame(frame);states.forEach(({img,canvas})=>{img.parentElement?.classList.remove('ropy-preview-ready');canvas.remove();canvas.width=canvas.height=1})};
    queue();
  }
  return Object.freeze({mount,close});
})();
