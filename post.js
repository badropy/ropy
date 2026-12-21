'use strict';
// Posts use an allow-listed rich format. Legacy plain bodies remain plain.
const RopyPost=(()=>{
  const tags={B:'strong',STRONG:'strong',I:'em',EM:'em',U:'u',S:'s',STRIKE:'s',DEL:'s',BR:'br',P:'p',DIV:'div',SPAN:'span',FONT:'span',H1:'h2',H2:'h2',H3:'h3',H4:'h4',H5:'h4',H6:'h4',UL:'ul',OL:'ol',LI:'li',BLOCKQUOTE:'blockquote',PRE:'pre',CODE:'code',HR:'hr',A:'a',IMG:'img',SECTION:'div',ARTICLE:'div',ASIDE:'div',HEADER:'div',FOOTER:'div',MAIN:'div',FIGURE:'figure',FIGCAPTION:'figcaption',DL:'dl',DT:'dt',DD:'dd',TABLE:'table',CAPTION:'caption',THEAD:'thead',TBODY:'tbody',TFOOT:'tfoot',TR:'tr',TH:'th',TD:'td',SUB:'sub',SUP:'sup',MARK:'mark'};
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
    const rgba=/^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(0(?:\.\d+)?|1(?:\.0+)?|\.\d+)\s*\)$/i.exec(v);
    if(rgba&&rgba.slice(1,4).every(n=>Number(n)<=255)&&Number(rgba[4])<=1)return v;
    if(/^[a-z]+$/i.test(v)&&!['inherit','initial','unset','revert','currentcolor'].includes(v.toLowerCase())&&globalThis.CSS?.supports('color',v))return v;
    return '';
  }
  // Only bounded, non-positioning inline layout styles are retained. No CSS URLs,
  // custom properties, animations, external stylesheets, or active HTML attributes.
  function spacing(value,maxPx=96,maxRelative=6){
    const v=String(value||'').trim().toLowerCase();
    if(v==='0')return '0px';
    const m=/^(\d{1,3}(?:\.\d{1,3})?)(px|em|rem)$/.exec(v);
    return m&&Number(m[1])<=(m[2]==='px'?maxPx:maxRelative)?v:'';
  }
  function inlineLayout(source,out){
    const s=source.style;if(!s)return;
    for(const edge of ['Top','Right','Bottom','Left']){
      for(const type of ['margin','padding']){const k=type+edge,v=spacing(s[k]);if(v)out.style[k]=v}
      const style=s['border'+edge+'Style'],width=spacing(s['border'+edge+'Width'],12,1),c=color(s['border'+edge+'Color']);
      if(['solid','dashed','dotted','double','none'].includes(style))out.style['border'+edge+'Style']=style;
      if(width)out.style['border'+edge+'Width']=width;if(c)out.style['border'+edge+'Color']=c;
    }
    for(const corner of ['TopLeft','TopRight','BottomLeft','BottomRight']){const k='border'+corner+'Radius',v=spacing(s[k],64,4);if(v)out.style[k]=v}
    const line=String(s.lineHeight||'').trim(),n=Number(line);
    if(line&&Number.isFinite(n)&&n>=.8&&n<=4)out.style.lineHeight=line;
    else{const len=spacing(line,100,5);if(len)out.style.lineHeight=len}
    if(['normal','pre','pre-line','pre-wrap','break-spaces'].includes(s.whiteSpace))out.style.whiteSpace=s.whiteSpace;
    if(['normal','uppercase','lowercase','capitalize'].includes(s.textTransform))out.style.textTransform=s.textTransform;
    const family=String(s.fontFamily||'').trim();
    if(family.length<=180&&/^[\p{L}\p{N} ,'".-]+$/u.test(family))out.style.fontFamily=family;
    for(const k of ['width','maxWidth']){
      const v=String(s[k]||'').trim(),pct=/^(\d{1,3}(?:\.\d+)?)%$/.exec(v);
      if(pct&&Number(pct[1])<=100)out.style[k]=v;
      else if(k==='width'){const len=spacing(v,1000,60);if(len)out.style[k]=len}
    }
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
  function clean(raw,{allowData=false,editing=false,allowRemoteImages=true}={}){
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
        const src=imageURL(source.getAttribute('src'),allowData);if(!src||(!allowRemoteImages&&/^https?:/i.test(src)))return;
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
      else{const rel=/^(\d+(?:\.\d+)?)\s*(em|rem|%)$/.exec(String(size||'').trim());if(rel&&Number(rel[1])>=(rel[2]==='%'?50:.4)&&Number(rel[1])<=(rel[2]==='%'?300:4))out.style.fontSize=rel[1]+rel[2]}
      inlineLayout(source,out);
      if(tag==='td'||tag==='th')for(const k of ['colspan','rowspan']){const n=Number(source.getAttribute(k));if(Number.isInteger(n)&&n>=1&&n<=20)out.setAttribute(k,String(n))}
      for(const child of source.childNodes)visit(child,out,depth+1);
      target.append(out);
    }
    for(const node of template.content.childNodes)visit(node,fragment);
    return fragment;
  }
  function safeHTML(raw,allowData=false){const box=document.createElement('div');box.append(clean(raw,{allowData}));return box.innerHTML}
  function plainHTML(raw){const box=document.createElement('div');box.textContent=String(raw??'');return box.innerHTML.replace(/\r\n|\r|\n/g,'<br>')}
  function plainText(raw){const template=document.createElement('template');template.innerHTML=String(raw??'');for(const node of template.content.querySelectorAll('script,style,iframe,object,embed,svg,math,template,noscript'))node.remove();for(const node of template.content.querySelectorAll('br,hr'))node.replaceWith(document.createTextNode(' '));for(const node of template.content.querySelectorAll('div,p,h1,h2,h3,h4,li,blockquote,td,th,dt,dd,figcaption'))node.append(document.createTextNode(' '));return template.content.textContent.replace(/\s+/g,' ').trim()}
  function text(post){return post.bodyFormat==='html'?plainText(post.body):String(post.body||'')}
  function render(root,body,format,protectedBody=false){root.className=format==='html'?'post-rich':'prose';root.replaceChildren();if(format==='html')root.append(clean(body,{allowData:protectedBody}));else root.textContent=String(body??'')}
  function nonempty(html){const template=document.createElement('template');template.innerHTML=html;return Boolean(template.content.textContent.trim()||template.content.querySelector('img'))}
  return Object.freeze({clean,safeHTML,plainHTML,plainText,text,render,nonempty,webURL,imageURL,dataImage,fontSize,fontPresets});
})();
