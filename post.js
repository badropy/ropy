'use strict';
// Posts use an allow-listed rich format. Legacy plain bodies remain plain.
const RopyPost=(()=>{
  const tags={B:'strong',STRONG:'strong',I:'em',EM:'em',U:'u',S:'s',STRIKE:'s',DEL:'s',BR:'br',P:'p',DIV:'div',SPAN:'span',FONT:'span',H1:'h2',H2:'h2',H3:'h3',H4:'h4',H5:'h4',H6:'h4',UL:'ul',OL:'ol',LI:'li',BLOCKQUOTE:'blockquote',PRE:'pre',CODE:'code',HR:'hr',A:'a',IMG:'img'};
  const discard=new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','TEMPLATE','NOSCRIPT','LINK','META','FORM','INPUT','BUTTON','VIDEO','AUDIO','TEXTAREA','SELECT']);
  const sizes=['12px','14px','16px','18px','22px','28px','36px'];
  const fontPresets=Object.freeze([8,9,10,11,12,13,14,15,16,17,18,20,22,24,26,28,30,32,36,40,48,56,64,72,96]);
  const namedSizes={'xx-small':'12px','x-small':'12px','small':'14px','medium':'16px','large':'18px','x-large':'22px','xx-large':'28px','xxx-large':'36px','-webkit-xxx-large':'36px'};
  function fontSize(value){
    const v=String(value||'').trim().toLowerCase();
    if(Object.hasOwn(namedSizes,v))return namedSizes[v];
    if(!/^\d{1,3}(?:\.\d{1,2})?px$/.test(v))return '';
    const n=Number.parseFloat(v);
    return n>=6&&n<=200?n+'px':'';
  }
  function color(value){
    const v=String(value||'').trim();
    if(/^#[\da-f]{3}([\da-f]{3})?$/i.test(v))return v;
    if(/^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i.test(v)){const vals=v.match(/\d+/g).map(Number);if(vals.every(n=>n>=0&&n<=255))return '#'+vals.map(n=>n.toString(16).padStart(2,'0')).join('')}
    return '';
  }
  function webURL(raw){
    const v=String(raw||'').trim();
    try{const u=new URL(v);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}
  }
  function dataImage(raw){const v=String(raw||'').trim();const match=/^data:image\/(png|jpeg|webp|gif|avif);base64,([a-z0-9+/]+={0,2})$/i.exec(v);return match&&match[2].length<=8*1024*1024&&match[2].length%4===0?{ext:match[1].toLowerCase()==='jpeg'?'jpg':match[1].toLowerCase(),base64:match[2],bytes:Math.floor(match[2].length*3/4)-(match[2].endsWith('==')?2:match[2].endsWith('=')?1:0)}:null}
  function imageURL(raw,allowData=false){
    const v=String(raw||'').trim();
    if(allowData&&dataImage(v))return v;
    if(/^uploads\/[a-zA-Z0-9_-]+\.(png|jpg|jpeg|webp|gif|avif)$/i.test(v))return v;
    const url=webURL(v);return url.startsWith('https:')?url:'';
  }
  function clean(raw,{allowData=false,editing=false}={}){
    const template=document.createElement('template');template.innerHTML=String(raw??'');
    const fragment=document.createDocumentFragment();
    function visit(source,target,depth=0){
      if(depth>60)return;
      if(source.nodeType===3){target.append(document.createTextNode(source.textContent));return}
      if(source.nodeType!==1)return;
      const n=source.tagName.toUpperCase();if(discard.has(n))return;
      const tag=tags[n];if(!tag){for(const child of source.childNodes)visit(child,target,depth+1);return}
      const out=document.createElement(tag);
      if(tag==='img'){
        const src=imageURL(source.getAttribute('src'),allowData);if(!src)return;
        out.setAttribute('src',src);out.setAttribute('alt',String(source.getAttribute('alt')||'본문 이미지').slice(0,300));
        out.referrerPolicy='no-referrer';if(!editing)out.loading='lazy';target.append(out);return;
      }
      if(tag==='a'){
        const href=webURL(source.getAttribute('href'));
        if(!href){for(const child of source.childNodes)visit(child,target,depth+1);return}
        out.href=href;out.rel='noopener noreferrer';out.target='_blank';
      }
      const c=color(source.getAttribute('color')||source.style?.color);if(c)out.style.color=c;
      const bg=color(source.style?.backgroundColor);if(bg)out.style.backgroundColor=bg;
      const weight=source.style?.fontWeight;if(weight==='bold'||Number(weight)>=600)out.style.fontWeight='700';
      if(source.style?.fontStyle==='italic')out.style.fontStyle='italic';
      const dec=source.style?.textDecorationLine||source.style?.textDecoration||'';const d=['underline','line-through'].filter(x=>dec.split(/\s+/).includes(x));if(d.length)out.style.textDecoration=d.join(' ');
      const alignment=source.style?.textAlign||source.getAttribute('align');if(['left','center','right','justify'].includes(alignment))out.style.textAlign=alignment;
      const rawSize=source.getAttribute('size'),size=rawSize&&/^[1-7]$/.test(rawSize)?sizes[Number(rawSize)-1]:source.style?.fontSize;
      const safeSize=fontSize(size);if(safeSize)out.style.fontSize=safeSize;
      for(const child of source.childNodes)visit(child,out,depth+1);
      target.append(out);
    }
    for(const node of template.content.childNodes)visit(node,fragment);
    return fragment;
  }
  function safeHTML(raw,allowData=false){const box=document.createElement('div');box.append(clean(raw,{allowData}));return box.innerHTML}
  function plainHTML(raw){const box=document.createElement('div');box.textContent=String(raw??'');return box.innerHTML.replace(/\r\n|\r|\n/g,'<br>')}
  function plainText(raw){const template=document.createElement('template');template.innerHTML=String(raw??'');for(const node of template.content.querySelectorAll('script,style,iframe,object,embed,svg,math,template,noscript'))node.remove();for(const node of template.content.querySelectorAll('br,hr'))node.replaceWith(document.createTextNode(' '));for(const node of template.content.querySelectorAll('div,p,h1,h2,h3,h4,li,blockquote'))node.append(document.createTextNode(' '));return template.content.textContent.replace(/\s+/g,' ').trim()}
  function text(post){return post.bodyFormat==='html'?plainText(post.body):String(post.body||'')}
  function render(root,body,format,protectedBody=false){root.className=format==='html'?'post-rich':'prose';root.replaceChildren();if(format==='html')root.append(clean(body,{allowData:protectedBody}));else root.textContent=String(body??'')}
  function nonempty(html){const template=document.createElement('template');template.innerHTML=html;return Boolean(template.content.textContent.trim()||template.content.querySelector('img'))}
  return Object.freeze({clean,safeHTML,plainHTML,plainText,text,render,nonempty,webURL,imageURL,dataImage,fontSize,fontPresets});
})();
