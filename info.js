'use strict';
/* Shared, allow-listed INFO content renderer. Never inject stored HTML directly. */
globalThis.RopyInfo=(()=>{
  const tags={B:'strong',STRONG:'strong',I:'em',EM:'em',U:'u',S:'s',STRIKE:'s',DEL:'s',BR:'br',P:'p',DIV:'div',SPAN:'span',FONT:'span',H2:'h2',H3:'h3',UL:'ul',OL:'ol',LI:'li',BLOCKQUOTE:'blockquote'};
  const discard=new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','TEMPLATE','NOSCRIPT','LINK','META','FORM','INPUT','BUTTON','VIDEO','AUDIO']);
  const align=v=>['left','center','right'].includes(v)?v:'left';
  const color=v=>{v=String(v||'').trim();if(/^#[\da-f]{3}([\da-f]{3})?$/i.test(v))return v;if(/^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/i.test(v)){const values=v.match(/\d+/g).map(Number);if(values.every(n=>n>=0&&n<=255))return '#'+values.map(n=>n.toString(16).padStart(2,'0')).join('')}return ''};
  function clean(input){
    const template=document.createElement('template');template.innerHTML=String(input||'');
    const fragment=document.createDocumentFragment();
    function visit(source,target,depth=0){
      if(depth>60)return;
      if(source.nodeType===3){target.append(document.createTextNode(source.textContent));return}
      if(source.nodeType!==1)return;
      const n=source.tagName.toUpperCase();
      if(discard.has(n))return;
      const tag=tags[n];
      if(!tag){for(const child of source.childNodes)visit(child,target,depth+1);return}
      const out=document.createElement(tag);
      const c=color(source.getAttribute('color')||source.style?.color);if(c)out.style.color=c;
      const weight=source.style?.fontWeight;if(weight==='bold'||Number(weight)>=600)out.style.fontWeight='700';
      if(source.style?.fontStyle==='italic')out.style.fontStyle='italic';
      const decoration=source.style?.textDecorationLine||source.style?.textDecoration||'';
      const decorations=['underline','line-through'].filter(d=>decoration.split(/\s+/).includes(d));if(decorations.length)out.style.textDecoration=decorations.join(' ');
      for(const child of source.childNodes)visit(child,out,depth+1);
      target.append(out);
    }
    for(const node of template.content.childNodes)visit(node,fragment);
    return fragment;
  }
  function safeHTML(raw){const box=document.createElement('div');box.append(clean(raw));return box.innerHTML}
  function plainHTML(raw){const box=document.createElement('div');box.textContent=String(raw??'');return box.innerHTML.replace(/\r\n|\r|\n/g,'<br>')}
  function imageURL(raw){const v=String(raw||'').trim();if(!v)return '';if(/^uploads\/[a-zA-Z0-9._-]+\.(?:png|jpe?g|webp|gif|avif)$/i.test(v)&&!v.includes('..'))return v;try{const url=new URL(v);return url.protocol==='https:'&&!url.username&&!url.password?url.href:''}catch{return ''}}
  function normalize(block){const b=block&&typeof block==='object'?block:{};const type=['text','image','toggle'].includes(b.type)?b.type:'text';const result={id:String(b.id||crypto.randomUUID()),type,align:align(b.align)};
    if(type!=='image')result.html=safeHTML(b.html);
    if(type==='toggle'){result.title=String(b.title||'접기 / 펼치기').slice(0,160);result.open=Boolean(b.open)}
    if(type!=='text'){result.url=imageURL(b.url);result.caption=String(b.caption||'').slice(0,500);result.alt=String(b.alt||'').slice(0,300)}
    return result
  }
  function initial(settings){if(Array.isArray(settings?.infoBlocks))return settings.infoBlocks.map(normalize);return settings?.about?[normalize({type:'text',html:plainHTML(settings.about)})]:[]}
  function figure(b){if(!b.url)return null;const fig=document.createElement('figure');fig.className='info-image';const img=document.createElement('img');img.src=b.url;img.alt=b.alt||b.caption||'소개 이미지';img.loading='lazy';img.referrerPolicy='no-referrer';fig.append(img);if(b.caption){const cap=document.createElement('figcaption');cap.textContent=b.caption;fig.append(cap)}return fig}
  function render(parent,blocks){parent.replaceChildren();if(!blocks.length){const p=document.createElement('p');p.className='prose';p.textContent='소개글은 준비 중이에요.';parent.append(p);return}
    for(const raw of blocks){const b=normalize(raw);const outer=document.createElement('div');outer.className='info-block info-align-'+b.align;
      if(b.type==='image'){const fig=figure(b);if(fig)outer.append(fig)}
      else if(b.type==='toggle'){const details=document.createElement('details');details.className='info-toggle';details.open=b.open;const summary=document.createElement('summary');summary.textContent=b.title;const body=document.createElement('div');body.className='info-toggle-body';const text=document.createElement('div');text.className='info-rich';text.append(clean(b.html));body.append(text);const fig=figure(b);if(fig)body.append(fig);details.append(summary,body);outer.append(details)}
      else{const text=document.createElement('div');text.className='info-rich';text.append(clean(b.html));outer.append(text)}
      parent.append(outer)
    }
  }
  return Object.freeze({initial,normalize,render,clean,safeHTML,plainHTML,imageURL,align});
})();
