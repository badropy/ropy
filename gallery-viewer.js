'use strict';
// Gallery photographs are viewed in a same-page native modal, using only the cards in view.
const RopyGallery=(()=>{
  let dialog=null,root=null,items=[],index=0,zoom=1,opener=null,gesture=null,ignoreClickUntil=0;
  let stage,canvas,img,status,caption,count,previous,next,closeButton,zoomOut,zoomIn,reset;
  const query=selector=>dialog.querySelector(selector);
  const isOpen=()=>Boolean(dialog?.open);
  const close=()=>{if(isOpen())dialog.close()};
  function build(){
    dialog=document.createElement('dialog');dialog.className='gallery-viewer';dialog.setAttribute('aria-label','이미지 뷰어');
    dialog.innerHTML='<div class="gallery-viewer-shell"><header class="gallery-viewer-top"><div class="gallery-viewer-title" aria-live="polite"></div><button type="button" class="gallery-viewer-close" aria-label="이미지 닫기" title="닫기 (Esc)">×</button></header><div class="gallery-viewer-area"><button type="button" class="gallery-viewer-prev" aria-label="이전 이미지" title="이전 이미지 (←)">‹</button><div class="gallery-viewer-stage"><div class="gallery-viewer-canvas"><img class="gallery-viewer-image" alt="" draggable="false" hidden><span class="gallery-viewer-loading" role="status">불러오는 중…</span></div></div><button type="button" class="gallery-viewer-next" aria-label="다음 이미지" title="다음 이미지 (→)">›</button></div><footer class="gallery-viewer-bottom"><span class="gallery-viewer-count" aria-live="polite"></span><div class="gallery-viewer-zoom"><button type="button" data-zoom="out" aria-label="축소" title="축소 (−)">−</button><span class="gallery-viewer-scale" aria-live="polite">100%</span><button type="button" data-zoom="in" aria-label="확대" title="확대 (+)">＋</button><button type="button" data-zoom="reset" aria-label="화면에 맞추기" title="화면에 맞추기 (0)">맞춤</button></div></footer></div>';
    document.body.append(dialog);
    stage=query('.gallery-viewer-stage');canvas=query('.gallery-viewer-canvas');img=query('.gallery-viewer-image');status=query('.gallery-viewer-loading');caption=query('.gallery-viewer-title');count=query('.gallery-viewer-count');previous=query('.gallery-viewer-prev');next=query('.gallery-viewer-next');closeButton=query('.gallery-viewer-close');zoomOut=query('[data-zoom=out]');zoomIn=query('[data-zoom=in]');reset=query('[data-zoom=reset]');
    closeButton.onclick=close;previous.onclick=()=>move(-1);next.onclick=()=>move(1);
    zoomOut.onclick=()=>setZoom(zoom-.25);zoomIn.onclick=()=>setZoom(zoom+.25);reset.onclick=()=>setZoom(1);
    img.onload=()=>{if(!isOpen())return;img.hidden=false;status.hidden=true;fit(false)};
    img.onerror=()=>{if(!isOpen())return;img.hidden=true;status.hidden=false;status.textContent='이미지를 불러오지 못했어요.'};
    dialog.addEventListener('close',()=>{
      document.documentElement.classList.remove('gallery-viewer-open');
      img.removeAttribute('src');img.hidden=true;items=[];gesture=null;ignoreClickUntil=0;
      const back=opener;opener=null;if(back?.isConnected)back.focus({preventScroll:true});
    });
    dialog.addEventListener('click',event=>{
      if(Date.now()<ignoreClickUntil)return;
      if(event.target===dialog||event.target===query('.gallery-viewer-shell')||event.target===query('.gallery-viewer-area')||event.target===stage||event.target===canvas)close();
    });
    dialog.addEventListener('keydown',event=>{
      if(event.key==='ArrowLeft'){event.preventDefault();move(-1)}
      else if(event.key==='ArrowRight'){event.preventDefault();move(1)}
      else if(event.key==='+'||event.key==='='){event.preventDefault();setZoom(zoom+.25)}
      else if(event.key==='-'){event.preventDefault();setZoom(zoom-.25)}
      else if(event.key==='0'){event.preventDefault();setZoom(1)}
    });
    stage.addEventListener('pointerdown',event=>{
      if(event.pointerType==='touch'&&zoom<=1){
        gesture={id:event.pointerId,x:event.clientX,y:event.clientY,touch:true};return;
      }
      if(event.pointerType==='mouse'&&event.button===0&&zoom>1&&event.target===img){
        gesture={id:event.pointerId,x:event.clientX,y:event.clientY,left:stage.scrollLeft,top:stage.scrollTop,touch:false,dragged:false};
        stage.setPointerCapture(event.pointerId);stage.classList.add('dragging');event.preventDefault();
      }
    });
    stage.addEventListener('pointermove',event=>{
      if(!gesture||gesture.touch||gesture.id!==event.pointerId)return;
      const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
      if(Math.abs(dx)+Math.abs(dy)>4)gesture.dragged=true;
      stage.scrollLeft=gesture.left-dx;stage.scrollTop=gesture.top-dy;
    });
    function endGesture(event){
      if(!gesture||gesture.id!==event.pointerId)return;
      const g=gesture;gesture=null;stage.classList.remove('dragging');
      if(event.type==='pointercancel')return;
      if(g.touch){
        const dx=event.clientX-g.x,dy=event.clientY-g.y;
        if(Math.abs(dx)>55&&Math.abs(dx)>1.3*Math.abs(dy)){ignoreClickUntil=Date.now()+350;move(dx<0?1:-1)}
      }else if(g.dragged){ignoreClickUntil=Date.now()+350}
    }
    stage.addEventListener('pointerup',endGesture);stage.addEventListener('pointercancel',endGesture);
    window.addEventListener('resize',()=>{if(isOpen())fit(true)});
  }
  function fit(preserveCenter){
    if(!isOpen()||img.hidden||!img.naturalWidth||!stage.clientWidth||!stage.clientHeight)return;
    const oldW=stage.scrollWidth,oldH=stage.scrollHeight;
    const cx=oldW?(stage.scrollLeft+stage.clientWidth/2)/oldW:.5,cy=oldH?(stage.scrollTop+stage.clientHeight/2)/oldH:.5;
    const scale=Math.min(stage.clientWidth/img.naturalWidth,stage.clientHeight/img.naturalHeight,1)*zoom;
    img.style.width=Math.max(1,Math.floor(img.naturalWidth*scale))+'px';
    img.style.height=Math.max(1,Math.floor(img.naturalHeight*scale))+'px';
    stage.scrollLeft=(preserveCenter?cx:.5)*stage.scrollWidth-stage.clientWidth/2;
    stage.scrollTop=(preserveCenter?cy:.5)*stage.scrollHeight-stage.clientHeight/2;
  }
  function setZoom(value){
    zoom=Math.max(.5,Math.min(4,value));query('.gallery-viewer-scale').textContent=Math.round(zoom*100)+'%';
    zoomOut.disabled=zoom<=.5;zoomIn.disabled=zoom>=4;reset.disabled=zoom===1;
    stage.classList.toggle('zoomed',zoom>1);fit(true);
  }
  function show(){
    const item=items[index];if(!item)return;
    caption.textContent=item.caption;count.textContent=(index+1)+' / '+items.length;
    previous.disabled=index===0;next.disabled=index>=items.length-1;
    img.hidden=true;status.hidden=false;status.textContent='불러오는 중…';
    img.alt=item.alt;img.style.width='';img.style.height='';stage.scrollLeft=0;stage.scrollTop=0;setZoom(1);
    img.src=item.src;
    if(img.complete&&img.naturalWidth){img.hidden=false;status.hidden=true;fit(false)}
  }
  function move(delta){
    const target=index+delta;if(target<0||target>=items.length)return;
    index=target;show();
  }
  function open(card){
    if(isOpen())return;
    const visible=Array.from(root.querySelectorAll('button[data-gallery-photo]')).filter(node=>!node.closest('details:not([open])'));
    index=visible.indexOf(card);if(index<0)return;
    items=visible.map(node=>{const image=node.querySelector('img');return {src:image.getAttribute('src'),alt:image.alt,caption:node.querySelector('.photo-caption')?.textContent.trim()||image.alt}});
    if(!dialog)build();opener=card;dialog.showModal();document.documentElement.classList.add('gallery-viewer-open');show();closeButton.focus({preventScroll:true});
  }
  function mount(container){
    root=container;root.addEventListener('click',event=>{
      const card=event.target.closest?.('button[data-gallery-photo]');if(card&&root.contains(card)){event.preventDefault();open(card)}
    });
  }
  return Object.freeze({mount,close,isOpen});
})();
