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
  // Standalone visual HTML. The stored marker is inert; only the sandboxed
  // renderer receives its markup. No scripts, links, forms or external media.
  const designTags=new Set('div span p br hr b strong i em u s strike del ins small big mark sub sup font h1 h2 h3 h4 h5 h6 ul ol li dl dt dd blockquote pre code kbd samp var section article main header footer aside nav figure figcaption table caption colgroup col thead tbody tfoot tr td th details summary time address center a style wbr ruby rt rp'.split(' '));
  const designDiscard=new Set('script iframe object embed svg math template noscript link meta base form input button textarea select option video audio source track img picture canvas title'.split(' '));
  const designAttrs=new Set('class id style title lang dir align valign bgcolor color face size colspan rowspan span width height start reversed type datetime open role aria-label aria-hidden'.split(' '));
  const maxDesignLength=220000;
  function designCSS(value){
    // Local CSS is retained, but external and embedded images are not imported.
    return String(value||'').replace(/@import\b[^;]*(?:;|$)/gi,'').replace(/url\s*\(\s*(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^)]*)\s*\)/gi,'none');
  }
  function designAttributes(source,target){
    for(const {name,value} of source.attributes){
      if(!designAttrs.has(name)&&!/^data-[a-z0-9_-]+$/i.test(name))continue;
      if(name.startsWith('data-ropy-'))continue;
      target.setAttribute(name,name==='style'?designCSS(value):value);
    }
  }
  function designRoot(raw,tag,target){
    // HTML fragment parsing safely ignores document wrappers. Recover only the
    // presentation attributes of explicit html/body wrappers when supplied.
    const opening=new RegExp('<'+tag+'\\b((?:[^"\\x27<>]|"[^"]*"|\\x27[^\\x27]*\\x27)*)>','i').exec(raw);
    if(!opening)return;
    const t=document.createElement('template');t.innerHTML='<div'+opening[1]+'></div>';
    if(t.content.firstElementChild)designAttributes(t.content.firstElementChild,target);
  }
  function sanitizeDesign(raw){
    raw=String(raw??'').trim();
    if(!raw||raw.length>maxDesignLength)return '';
    // Accept source supplied with a Markdown HTML fence as well.
    raw=raw.replace(/^```(?:html)?\s*\n([\s\S]*?)\n```\s*$/i,'$1');
    const parsed=document.createElement('template');parsed.innerHTML=raw;
    const html=document.createElement('html'),head=document.createElement('head'),body=document.createElement('body');
    designRoot(raw,'html',html);designRoot(raw,'body',body);html.append(head,body);
    function visit(source,target,depth=0){
      if(depth>80)return;
      if(source.nodeType===3){target.append(document.createTextNode(source.textContent));return}
      if(source.nodeType!==1||source.namespaceURI!=='http://www.w3.org/1999/xhtml')return;
      const tag=source.localName;
      if(designDiscard.has(tag))return;
      if(!designTags.has(tag)){for(const child of source.childNodes)visit(child,target,depth+1);return}
      const out=document.createElement(tag);
      designAttributes(source,out);
      if(tag==='style'){out.textContent=designCSS(source.textContent).replace(/<\/style/gi,'\\3c /style');head.append(out);return}
      for(const child of source.childNodes)visit(child,out,depth+1);
      target.append(out);
    }
    for(const node of parsed.content.childNodes)visit(node,body);
    if(!body.textContent.trim()&&!body.firstElementChild)return '';
    const result='<!doctype html>'+html.outerHTML;
    // Reject residual inline image payloads rather than inadvertently saving
    // original image metadata as part of a public or protected post.
    if(/data\s*:\s*image\//i.test(result)||result.length>maxDesignLength)return '';
    return result;
  }
  function designBlock(raw){
    const safe=sanitizeDesign(raw);if(!safe)return null;
    const block=document.createElement('div');block.className='post-design-block';block.setAttribute('data-ropy-design',safe);return block;
  }
  function designText(raw){
    const template=document.createElement('template');template.innerHTML=String(raw||'');
    for(const node of template.content.querySelectorAll('style,script,template,noscript'))node.remove();
    for(const node of template.content.querySelectorAll('br,hr,div,p,li,td,th,section,article,header,footer'))node.append(document.createTextNode(' '));
    return template.content.textContent;
  }
  function mountDesignBlocks(root,{editing=false,onEdit,onRemove}={}){
    for(const block of root.querySelectorAll('div[data-ropy-design]')){
      if(block.querySelector(':scope > iframe.post-design-frame'))continue;
      const source=sanitizeDesign(block.getAttribute('data-ropy-design'));if(!source){block.remove();continue}
      block.setAttribute('data-ropy-design',source);block.replaceChildren();
      if(editing){
        block.contentEditable='false';
        const controls=document.createElement('div');controls.className='post-design-controls';
        for(const [label,click] of [['HTML 수정',()=>onEdit?.(block,source)],['삭제',()=>onRemove?.(block)]]){
          const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('mousedown',ev=>ev.preventDefault());b.addEventListener('click',click);controls.append(b);
        }
        block.append(controls);
      }
      const frame=document.createElement('iframe');
      frame.className='post-design-frame';frame.title='HTML 디자인';frame.setAttribute('sandbox','allow-same-origin');frame.referrerPolicy='no-referrer';frame.height='1';
      // srcdoc never executes scripts. The additional CSP forbids all network
      // resources even if a local stylesheet attempts to load them.
      const start='<head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \x27none\x27; style-src \x27unsafe-inline\x27; img-src \x27none\x27; font-src \x27none\x27; connect-src \x27none\x27; media-src \x27none\x27; object-src \x27none\x27; frame-src \x27none\x27; base-uri \x27none\x27; form-action \x27none\x27"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:0}body{display:flow-root;font-family:system-ui,sans-serif;overflow-wrap:anywhere}</style>';
      let observer,lastWidth=0;
      const resize=()=>{
        if(!frame.isConnected){observer?.disconnect();return}
        try{
          const doc=frame.contentDocument;if(!doc?.body)return;
          frame.height='1';
          const height=Math.max(doc.body.scrollHeight,doc.body.getBoundingClientRect().bottom,doc.documentElement.scrollHeight,1);
          frame.height=String(Math.min(16000,Math.ceil(height)));
        }catch{frame.height='300'}
      };
      frame.addEventListener('load',()=>{
        observer?.disconnect();
        resize();lastWidth=frame.clientWidth;
        if(typeof ResizeObserver==='function'){
          observer=new ResizeObserver(()=>{if(!frame.isConnected){observer.disconnect();return}if(frame.clientWidth!==lastWidth){lastWidth=frame.clientWidth;resize()}});
          observer.observe(frame);
        }
        frame.contentDocument?.addEventListener('toggle',()=>requestAnimationFrame(resize),true);
      });
      frame.srcdoc=source.replace('<head>',start);block.append(frame);
    }
  }
  function clean(raw,{allowData=false,editing=false,allowRemoteImages=true}={}){
    const template=document.createElement('template');template.innerHTML=String(raw??'');
    const fragment=document.createDocumentFragment();
    function visit(source,target,depth=0){
      if(depth>60)return;
      if(source.nodeType===3){target.append(document.createTextNode(source.textContent));return}
      if(source.nodeType!==1)return;
      const n=source.tagName.toUpperCase();if(discard.has(n))return;
      if(n==='DIV'&&source.hasAttribute('data-ropy-design')){const block=designBlock(source.getAttribute('data-ropy-design'));if(block)target.append(block);return}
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
  function plainText(raw){const template=document.createElement('template');template.innerHTML=String(raw??'');for(const block of template.content.querySelectorAll('div[data-ropy-design]'))block.replaceWith(document.createTextNode(designText(block.getAttribute('data-ropy-design'))+' '));for(const node of template.content.querySelectorAll('script,style,iframe,object,embed,svg,math,template,noscript'))node.remove();for(const node of template.content.querySelectorAll('br,hr'))node.replaceWith(document.createTextNode(' '));for(const node of template.content.querySelectorAll('div,p,h1,h2,h3,h4,li,blockquote,td,th,dt,dd,figcaption'))node.append(document.createTextNode(' '));return template.content.textContent.replace(/\s+/g,' ').trim()}
  function text(post){return post.bodyFormat==='html'?plainText(post.body):String(post.body||'')}
  function render(root,body,format,protectedBody=false){root.className=format==='html'?'post-rich':'prose';root.replaceChildren();if(format==='html'){root.append(clean(body,{allowData:protectedBody}));mountDesignBlocks(root)}else root.textContent=String(body??'')}
  function nonempty(html){const template=document.createElement('template');template.innerHTML=html;return Boolean(template.content.textContent.trim()||template.content.querySelector('img,div[data-ropy-design]'))}
  return Object.freeze({clean,safeHTML,plainHTML,plainText,text,render,nonempty,webURL,imageURL,dataImage,fontSize,fontPresets,designBlock,mountDesignBlocks});
})();
