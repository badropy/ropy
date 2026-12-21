'use strict';
const app=document.querySelector('#app');
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const e=escapeHTML;
const icons={heart:'<path d="M20.8 8.4c0 4.5-8.8 9.6-8.8 9.6S3.2 12.9 3.2 8.4a4.7 4.7 0 0 1 8.8-2.2 4.7 4.7 0 0 1 8.8 2.2Z"/>',book:'<path d="M4 5h6a2 2 0 0 1 2 2v13a3 3 0 0 0-3-3H4zm16 0h-6a2 2 0 0 0-2 2v13a3 3 0 0 1 3-3h5z"/>',image:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="2"/><path d="m3 16 5-4 4 4 4-5 5 6"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 20c0-7 16-7 16 0"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',arrow:'<path d="m9 5 7 7-7 7"/>'};
const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[n]+'</svg>';
const routes={pairs:'PAIRWIKI',texts:'ROPYBOOKS',gallery:'ROPSTAGRAM',about:'INFO'};
const arr=x=>Array.isArray(x)?x:[];
let data={settings:{},pairs:[],posts:[],images:[]};
let dataSignature='',renderedSignature='',refreshing=false,loadedOnce=false,lastRefresh=0,archiveFilter='';
// In-memory only: a full page reload starts with the administrator's defaults.
const folderSessionState=new Map();
let worldNavOpen=false,selectedWorld=null;
function rememberFolderStates(){
  const worlds=app.querySelector('details[data-world-nav]');if(worlds)worldNavOpen=worlds.open;
  app.querySelectorAll('.pair-folders[data-folder-type]').forEach(group=>{
    const type=group.dataset.folderType;
    if(!folderSessionState.has(type))folderSessionState.set(type,new Map());
    const states=folderSessionState.get(type);
    group.querySelectorAll('details[data-folder-id]').forEach(folder=>states.set(folder.dataset.folderId,folder.open));
  });
}
function folderIsOpen(type,folder){
  return folderSessionState.get(type)?.get(folder.id)??(folder.defaultOpen!==false);
}
const safeURL=value=>{try{const u=new URL(value,location.href);return ['https:','http:','file:'].includes(u.protocol)&&!String(value).startsWith('//')?String(value):''}catch{return ''}};
const title=x=>e(x?.title||x?.name||'제목 없음');
const link=(route,id)=>'#'+route+'/'+encodeURIComponent(id);
const tags=x=>arr(x).map(t=>'<span class="tag">'+e(t)+'</span>').join('');
const pairName=id=>data.pairs.find(x=>x.id===id)?.name||'';
const formatDate=d=>e(d||'');
const empty=(message,kind='search')=>'<div class="empty">'+icon(kind)+'<strong>'+e(message)+'</strong><span>등록된 기록이 여기에 표시됩니다.</span></div>';
const header=(route,heading,sub='',search=false)=>'<div class="page-head"><div>'+(route?'<div class="eyebrow">'+e(route)+'</div>':'')+'<h1>'+e(heading)+'</h1><p class="sub">'+e(sub)+'</p></div>'+(search?'<div class="search-slot"></div>':'')+'</div>';
const cover=(p)=>{let u=RopyPair.freshUploadURL(safeURL(p.cover||''));return '<div class="pair-cover">'+(u?'<img src="'+e(u)+'" alt="'+title(p)+'">':'<span>✳</span>')+'</div>'};
const pairCard=p=>{const dday=RopyPair.dayCount(p.anniversary),pinned=arr(data.settings.pinnedPairIds).includes(p.id);return '<a class="pair-card" href="'+link('pair',p.id)+'">'+(pinned?'<span class="pair-pin" title="고정된 페어" role="img" aria-label="고정된 페어">'+RopyOrganize.pinIcon+'</span>':'')+cover({...p,cover:p.cover||p.imageA||p.imageB})+'<div class="pair-card-copy"><div class="pair-card-heading"><h3>'+title(p)+'</h3>'+(dday?'<span class="pair-card-dday">♡'+dday+'</span>':'')+'</div><p>'+e([p.charA||p.charKoA,p.charB||p.charKoB].filter(Boolean).join(' × ')||'')+'</p><div class="tag-list">'+tags(p.tags)+'</div></div></a>'};
const protectedPost=p=>RopyCrypto.isProtected(p);
const lockBadge=p=>protectedPost(p)?'<span class="lock-badge"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>보호글</span>':'';
const postRow=p=>'<a class="post-row" href="'+link('text',p.id)+'"><div><h3>'+title(p)+' '+lockBadge(p)+'</h3><div class="row-meta">'+[pairName(p.pairId),p.category,p.date].filter(Boolean).map(e).join(' · ')+'</div><div class="tag-list">'+tags(p.tags)+'</div></div><span style="color:var(--muted)">'+icon('arrow')+'</span></a>';
const photo=i=>{let u=RopyPair.freshUploadURL(safeURL(i.url||''));return u?'<button type="button" class="photo" data-gallery-photo aria-haspopup="dialog" aria-label="'+title(i)+' 이미지 열기"><img src="'+e(u)+'" alt="" loading="lazy"></button>':''};
function mountSearch(slot,query=''){const form=document.querySelector('#search-template').content.firstElementChild.cloneNode(true);form.q.value=query;form.addEventListener('submit',evt=>{evt.preventDefault();location.hash='search/'+encodeURIComponent(form.q.value.trim())});slot.append(form);return form}
function random(){const all=[...data.pairs.map(p=>link('pair',p.id)),...data.posts.map(p=>link('text',p.id))];location.hash=all.length?all[Math.floor(Math.random()*all.length)]:'#pairs'}
function home(){const twitter=RopyLinks.twitter(data.settings.twitterUrl);let n=data.settings.name||'ROPY';let logo=n.toUpperCase()==='ROPY'?'R<span class="logo-o">O</span>PY<span class="dot">.</span>':e(n)+'<span class="dot">.</span>';app.innerHTML='<section class="home"><h1 class="hero-logo">'+logo+'</h1><p class="hero-subtitle">'+e(data.settings.subtitle||'개인 창작 아카이브')+'</p><div class="home-search" style="width:100%;max-width:610px"></div><div class="home-actions">'+(twitter?'<a class="btn" id="twitter" href="'+e(twitter)+'" target="_blank" rel="noopener noreferrer">X (Twitter)</a>':'<button id="twitter" disabled title="트위터 링크가 아직 설정되지 않았어요.">X (Twitter)</button>')+'<button id="random">무작위 문서</button></div><div class="shortcut-list">'+[['about','user',routes.about],['pairs','heart',routes.pairs],['texts','book',routes.texts],['gallery','image',routes.gallery]].map(([r,i,t])=>'<a class="shortcut" href="#'+r+'"><span class="icon">'+icon(i)+'</span>'+t+'</a>').join('')+'</div></section>';mountSearch(app.querySelector('.home-search'));app.querySelector('#random').onclick=random}
function recordFolders(type,entries,filtered=false){
  let groups=RopyOrganize.groups(data.settings,entries,type);
  if(type==='pairs')groups=groups.map(f=>({...f,entries:RopyOrganize.orderPairs(data.settings,f.entries)}));
  if(filtered)groups=groups.filter(f=>f.entries.length);
  const names={pairs:'페어',posts:'글',images:'이미지'},icons={pairs:'heart',posts:'book',images:'image'},cards={pairs:pairCard,posts:postRow,images:photo},classes={pairs:'pair-grid folder-scroll-list',posts:'post-folder-list folder-scroll-list',images:'gallery-grid folder-scroll-list'};
  if(!groups.length)return empty(filtered?'선택한 카테고리의 글이 없어요.':'아직 등록된 '+names[type]+'이 없어요.',icons[type]);
  return '<div class="pair-folders" data-folder-type="'+e(type)+'">'+groups.map(f=>'<details class="pair-folder" data-folder-id="'+e(f.id)+'" data-default-open="'+(f.defaultOpen!==false?'true':'false')+'" '+(folderIsOpen(type,f)?'open':'')+'><summary><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg><span class="pair-folder-name">'+e(f.name)+'</span><span class="pair-folder-count">'+f.entries.length+'</span><span class="pair-folder-arrow" aria-hidden="true"></span></summary><div class="pair-folder-body">'+(f.entries.length?'<div class="'+classes[type]+'">'+f.entries.map(cards[type]).join('')+'</div>':'<p class="pair-folder-empty">아직 등록된 기록이 없어요.</p>')+'</div></details>').join('')+'</div>';
}
function worldGroups(){
  return RopyOrganize.groups(data.settings,data.pairs,'pairs');
}
function worldLink(id){
  return id===null?'#pairs':link('pairs','world:'+id);
}
function worldDirectory(groups,active){
  const choices=[{id:null,name:'전체 페어',entries:data.pairs},...groups];
  const current=choices.find(f=>f.id===active)||choices[0];
  return '<details class="wiki-world-nav" data-world-nav'+(worldNavOpen?' open':'')+'><summary><span class="wiki-world-title"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18"/></svg><strong>세계관 위키</strong></span><span class="wiki-world-current">'+e(current.name)+'</span><span class="wiki-world-toggle" aria-hidden="true"></span><span class="pair-folder-arrow" aria-hidden="true"></span></summary><nav class="wiki-world-links" aria-label="세계관 선택">'+choices.map(f=>'<a class="wiki-world-link'+(f.id===active?' is-active':'')+'" href="'+e(worldLink(f.id))+'"'+(f.id===active?' aria-current="true"':'')+'><span>'+e(f.name)+'</span><small>'+f.entries.length+'</small></a>').join('')+'</nav></details>';
}
function bindWorldDirectory(){
  const nav=app.querySelector('details[data-world-nav]');
  if(nav)nav.addEventListener('toggle',()=>{if(nav.isConnected)worldNavOpen=nav.open});
}
function pairList(id){
  const groups=worldGroups();
  selectedWorld=id.startsWith('world:')&&groups.some(f=>f.id===id.slice(6))?id.slice(6):null;
  const group=groups.find(f=>f.id===selectedWorld),entries=RopyOrganize.orderPairs(data.settings,group?group.entries:data.pairs);
  app.innerHTML='<section class="page pair-directory">'+header('',routes.pairs,String(entries.length)+'개의 기록',true)+worldDirectory(groups,selectedWorld)+'<section class="wiki-pair-list" data-wiki-pair-list><h2 class="pair-folder-name">'+e(group?.name||'전체 페어')+'</h2>'+(entries.length?'<div class="pair-grid folder-scroll-list">'+entries.map(pairCard).join('')+'</div>':empty('아직 등록된 페어가 없어요.','heart'))+'</section></section>';
  mountSearch(app.querySelector('.search-slot'));bindWorldDirectory();setupFolderScrollbars('pairs');
}
function list(route,id=''){

  rememberFolderStates();
  if(route==='pairs')return pairList(id);
  const type=({pairs:'pairs',texts:'posts',gallery:'images'})[route];let entries=data[type],filter='';
  if(type==='posts'){
    const categories=RopyOrganize.categories(data.settings,data.posts),values=[['','전체 카테고리'],...categories.map(c=>['category:'+c,c])];if(data.posts.some(p=>!p.category))values.push(['__uncategorized__','미분류']);
    if(!values.some(([v])=>v===archiveFilter))archiveFilter='';
    if(archiveFilter)entries=entries.filter(p=>archiveFilter==='__uncategorized__'?!p.category:String(p.category||'').trim().normalize('NFKC').toLowerCase()===archiveFilter.slice('category:'.length).normalize('NFKC').toLowerCase());
    entries=[...entries].reverse().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    if(data.posts.length)filter='<div class="archive-filter"><label for="archiveCategory">카테고리</label><select id="archiveCategory">'+values.map(([v,label])=>'<option value="'+e(v)+'" '+(v===archiveFilter?'selected':'')+'>'+e(label)+'</option>').join('')+'</select></div>';
  }
  if(type==='images')entries=[...entries].reverse();
  clearRecordScrollObservers();
  const body=recordFolders(type,entries,Boolean(type==='posts'&&archiveFilter));
  app.innerHTML='<section class="page">'+header('',routes[route],String(entries.length)+'개의 기록',true)+filter+body+'</section>';mountSearch(app.querySelector('.search-slot'));
  setupFolderScrollbars(type);
  const category=app.querySelector('#archiveCategory');if(category)category.onchange=()=>{archiveFilter=category.value;list(route)};
}
// Record panels stay compact while preserving independent folder layouts.
let relatedScrollObservers=[];
function clearRecordScrollObservers(){
  relatedScrollObservers.forEach(o=>o.disconnect());relatedScrollObservers=[];
}
function fitFolderScroll(scroller){
  const parent=scroller.closest('details');
  if(!scroller.isConnected||(parent&&!parent.open)||!scroller.clientWidth)return;
  const children=Array.from(scroller.children);
  const columns=(scroller.classList.contains('gallery-grid')||scroller.classList.contains('pair-grid'))?getComputedStyle(scroller).gridTemplateColumns.trim().split(/\s+/).length:0;
  const limit=columns?columns*2:5;
  const height=children.length>limit?Math.ceil(Math.max(...children.slice(0,limit).map(child=>child.getBoundingClientRect().bottom))-children[0].getBoundingClientRect().top):0;
  const maxHeight=height>0?height+'px':'';
  if(scroller.style.maxHeight!==maxHeight)scroller.style.maxHeight=maxHeight;
}
function setupFolderScrollbars(type){
  app.querySelectorAll('.folder-scroll-list').forEach((scroller,index)=>{
    const folder=scroller.closest('details');
    const name=(folder||scroller.closest('[data-wiki-pair-list]'))?.querySelector('.pair-folder-name')?.textContent||'페어';
    const label=name+({pairs:' 페어 목록',posts:' 글 목록',images:' 이미지 목록'}[type]);
    scroller.setAttribute('role','region');scroller.setAttribute('aria-label',label);scroller.tabIndex=0;
    const fit=()=>fitFolderScroll(scroller);
    fit();
    mountRelatedScrollbar(scroller,true,'folder-'+type+'-scroll-'+index,label+' 스크롤');
    if(typeof ResizeObserver==='function'){
      const observer=new ResizeObserver(fit);observer.observe(scroller);
      Array.from(scroller.children).forEach(child=>observer.observe(child));
      relatedScrollObservers.push(observer);
    }
    folder?.addEventListener('toggle',fit);
    document.fonts?.ready.then(fit);
  });
}
function mountRelatedScrollbar(scroller,vertical,id,label){
  if(!scroller)return;
  const shell=document.createElement('div'),track=document.createElement('div'),thumb=document.createElement('div');
  shell.className='pair-scroll-shell '+(vertical?'is-vertical':'is-horizontal');
  track.className='pair-scroll-track';thumb.className='pair-scroll-thumb';
  scroller.id=id||(vertical?'pair-related-post-scroll':'pair-related-image-scroll');
  track.setAttribute('role','scrollbar');track.setAttribute('aria-orientation',vertical?'vertical':'horizontal');
  track.setAttribute('aria-controls',scroller.id);track.setAttribute('aria-label',label||(vertical?'연관 글 스크롤':'연관 이미지 스크롤'));
  track.setAttribute('aria-valuemin','0');track.tabIndex=0;track.hidden=true;track.append(thumb);
  scroller.before(shell);shell.append(scroller,track);
  const getPosition=()=>vertical?scroller.scrollTop:scroller.scrollLeft;
  const setPosition=p=>{if(vertical)scroller.scrollTop=p;else scroller.scrollLeft=p};
  const viewport=()=>vertical?scroller.clientHeight:scroller.clientWidth;
  const extent=()=>vertical?scroller.scrollHeight:scroller.scrollWidth;
  const maxPosition=()=>Math.max(0,extent()-viewport());
  const metrics=()=>{
    const length=vertical?track.clientHeight:track.clientWidth,max=maxPosition();
    const size=Math.min(length,Math.max(22,length*viewport()/Math.max(extent(),1)));
    const travel=Math.max(0,length-size);
    return {length,size,travel,max,offset:max?travel*Math.max(0,Math.min(max,getPosition()))/max:0};
  };
  function update(){
    if(!shell.isConnected)return;
    const overflow=maxPosition()>1;
    shell.classList.toggle('has-scroll',overflow);track.hidden=!overflow;
    if(!overflow)return;
    const m=metrics();
    if(vertical){thumb.style.height=m.size+'px';thumb.style.transform='translateY('+m.offset+'px)'}
    else{thumb.style.width=m.size+'px';thumb.style.transform='translateX('+m.offset+'px)'}
    track.setAttribute('aria-valuemax',String(Math.round(m.max)));
    track.setAttribute('aria-valuenow',String(Math.round(Math.max(0,Math.min(m.max,getPosition())))));
  }
  let drag=null;
  const point=event=>{const rect=track.getBoundingClientRect();return vertical?event.clientY-rect.top:event.clientX-rect.left};
  function moveThumb(event){
    if(!drag||drag.id!==event.pointerId)return;
    const m=metrics();if(m.travel<=0)return;
    const offset=Math.max(0,Math.min(m.travel,point(event)-drag.grab));
    setPosition(offset/m.travel*m.max);update();
  }
  track.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0)return;
    const m=metrics();if(!m.max)return;
    const at=point(event),onThumb=thumb.contains(event.target);
    drag={id:event.pointerId,grab:onThumb?at-m.offset:m.size/2};
    shell.classList.add('is-dragging');track.focus({preventScroll:true});track.setPointerCapture(event.pointerId);
    event.preventDefault();moveThumb(event);
  });
  track.addEventListener('pointermove',moveThumb);
  function endDrag(event){
    if(!drag||drag.id!==event.pointerId)return;
    drag=null;shell.classList.remove('is-dragging');
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])track.addEventListener(event,endDrag);
  track.addEventListener('keydown',event=>{
    let target=getPosition(),step=40;
    if(event.key===(vertical?'ArrowUp':'ArrowLeft'))target-=step;
    else if(event.key===(vertical?'ArrowDown':'ArrowRight'))target+=step;
    else if(event.key==='PageUp')target-=viewport();
    else if(event.key==='PageDown')target+=viewport();
    else if(event.key==='Home')target=0;
    else if(event.key==='End')target=maxPosition();
    else return;
    event.preventDefault();setPosition(target);update();
  });
  track.addEventListener('wheel',event=>{
    if(event.ctrlKey)return;
    const delta=vertical?event.deltaY:(Math.abs(event.deltaX)>Math.abs(event.deltaY)?event.deltaX:event.deltaY);
    if(!delta||(delta<0&&getPosition()<=0)||(delta>0&&getPosition()>=maxPosition()-1))return;
    const factor=event.deltaMode===1?16:event.deltaMode===2?viewport():1;
    event.preventDefault();setPosition(getPosition()+delta*factor);update();
  },{passive:false});
  scroller.addEventListener('scroll',update,{passive:true});
  if(typeof ResizeObserver==='function'){
    const observer=new ResizeObserver(update);observer.observe(scroller);
    Array.from(scroller.children).forEach(child=>observer.observe(child));
    relatedScrollObservers.push(observer);
  }
  update();
}
function pair(id){
  const p=data.pairs.find(x=>x.id===id);if(!p)return notFound();
  const groups=worldGroups(),group=groups.find(f=>f.entries.some(x=>x.id===id));
  const active=group?.id??null;
  app.innerHTML='<section class="page pair-document"><a class="back" href="'+e(worldLink(active))+'">‹ '+routes.pairs+'</a>'+worldDirectory(groups,active)+RopyPair.render(p)+'</section>';
  bindWorldDirectory();RopyPair.applyColors(app,data.settings.theme);RopyPair.bindCopies(app);
}
function article(id){
  const p=data.posts.find(x=>x.id===id);if(!p)return notFound();
  const locked=protectedPost(p);
  app.innerHTML='<section class="page article"><a class="back" href="#texts">‹ '+routes.texts+'</a>'+header(p.category||'Text',p.title,[pairName(p.pairId),p.date].filter(Boolean).join(' · '))+'<div class="tag-list">'+tags(p.tags)+lockBadge(p)+'</div>'+(locked?'<div class="protected-panel"><div class="protected-symbol"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg></div><h2>비밀번호가 필요한 글입니다.</h2><p>비밀번호를 입력하면 본문을 열람할 수 있어요.</p><form id="unlock-form"><label class="screen-reader" for="post-password">글 비밀번호</label><input id="post-password" name="password" type="password" placeholder="비밀번호" required autocomplete="off"><button class="primary" type="submit">열람하기</button></form><p id="unlock-status" role="status"></p></div>':'<article id="postBody"></article>')+'</section>';
  if(!locked)RopyPost.render(app.querySelector('#postBody'),p.body,p.bodyFormat);
  if(locked){
    const form=app.querySelector('#unlock-form'),status=app.querySelector('#unlock-status'),panel=app.querySelector('.protected-panel');
    form.addEventListener('submit',async evt=>{evt.preventDefault();const input=form.elements.password,button=form.querySelector('button');let password=input.value;input.value='';button.disabled=true;status.textContent='확인 중…';
      try{const body=await RopyCrypto.decrypt(p.encrypted,password,p.id);if(!panel.isConnected)return;const article=document.createElement('article');RopyPost.render(article,body,p.bodyFormat,true);const relock=document.createElement('button');relock.className='relock-btn';relock.textContent='다시 잠그기';relock.onclick=()=>{article.textContent='';render()};panel.replaceWith(relock,article)}
      catch{status.textContent='비밀번호가 맞지 않거나 보호글 데이터가 손상되었습니다.';if(panel.isConnected)input.focus()}finally{password='';button.disabled=false}
    });
  }
}
function search(q,tab='all'){const needle=q.normalize('NFKC').toLowerCase().trim();const find=(x,fields)=>!needle||needle.split(/\s+/).every(word=>fields.map(k=>x[k]||'').flat().join(' ').normalize('NFKC').toLowerCase().includes(word));const fold=(x,type)=>RopyOrganize.folderLabel(x,data.settings,data[type],type);const pairs=data.pairs.filter(x=>find({...x,profileText:RopyPair.searchText(x),folderName:fold(x,'pairs')},['name','charA','charB','tags','profileText','folderName']));const posts=data.posts.filter(x=>find({...x,pairName:pairName(x.pairId),folderName:fold(x,'posts'),bodyText:protectedPost(x)?'':RopyPost.text(x)},(protectedPost(x)?['title','tags','category','pairName','folderName']:['title','bodyText','tags','category','pairName','folderName'])));const imgs=data.images.filter(x=>find({...x,pairName:pairName(x.pairId),folderName:fold(x,'images')},['title','tags','pairName','folderName']));let result='';if(tab==='all'||tab==='pairs')result+=pairs.map(p=>'<a class="search-result" href="'+link('pair',p.id)+'"><div class="result-type">'+routes.pairs+'</div><h3>'+title(p)+'</h3><p>'+e([p.charA||p.charKoA,p.charB||p.charKoB].filter(Boolean).join(' × '))+'</p>'+tags(p.tags)+'</a>').join('');if(tab==='all'||tab==='texts')result+=posts.map(p=>'<a class="search-result" href="'+link('text',p.id)+'"><div class="result-type">'+routes.texts+' · '+e(p.category)+'</div><h3>'+title(p)+' '+lockBadge(p)+'</h3><p>'+e(protectedPost(p)?'비밀번호가 필요한 글입니다.':RopyPost.text(p).slice(0,150))+'</p>'+tags(p.tags)+'</a>').join('');if(tab==='all'||tab==='gallery')result+=imgs.length?'<div class="gallery-grid">'+imgs.map(photo).join('')+'</div>':'';app.innerHTML='<section class="page">'+header('Search','검색 결과','',true)+'<div class="tabs">'+[['all','전체'],['pairs',routes.pairs],['texts',routes.texts],['gallery',routes.gallery]].map(([id,label])=>'<a class="'+(tab===id?'active':'')+'" href="#search/'+encodeURIComponent(q)+'/'+id+'">'+label+'</a>').join('')+'</div><div class="result-count">'+({all:pairs.length+posts.length+imgs.length,pairs:pairs.length,texts:posts.length,gallery:imgs.length})[tab]+'개의 검색 결과</div>'+(result||empty('검색 결과가 없어요.'))+'</section>';mountSearch(app.querySelector('.search-slot'),q)}
function about(){app.innerHTML='<section class="page article">'+header('INFO',data.settings.name||'ROPY','개인 아카이브')+'<div class="info-content" id="infoContent"></div></section>';RopyInfo.render(app.querySelector('#infoContent'),RopyInfo.initial(data.settings))}
function notFound(){app.innerHTML='<section class="page"><a class="back" href="#home">‹ 홈으로</a>'+empty('존재하지 않는 문서예요.')+'</section>'}
function render(){rememberFolderStates();clearRecordScrollObservers();RopyGallery.close();renderedSignature=dataSignature;RopyEffects.setColor(data.settings.cursorColor,data.settings.theme);document.documentElement.style.setProperty('--accent',/^#[0-9a-f]{6}$/i.test(data.settings.theme||'')?data.settings.theme:'#787fb6');const [route='home',raw='',tab='all']=(location.hash.slice(1)||'home').split('/');let id='';try{id=decodeURIComponent(raw)}catch{}document.querySelectorAll('.topbar nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+route));document.title=(route==='home'?'':(routes[route]||({pair:routes.pairs,text:routes.texts,search:'SEARCH'}[route])||'ROPY')+' · ')+(data.settings.name||'ROPY');if(route==='home')home();else if(['pairs','texts','gallery'].includes(route))list(route,id);else if(route==='pair')pair(id);else if(route==='text')article(id);else if(route==='search')search(id,['all','pairs','texts','gallery'].includes(tab)?tab:'all');else if(route==='about')about();else notFound();window.scrollTo(0,0)}
const currentRoute=()=>location.hash.slice(1).split('/')[0]||'home';
function applyPublishedData(){
  if(renderedSignature===dataSignature&&loadedOnce)return;
  if(loadedOnce&&(RopyGallery.isOpen()||app.querySelector('.relock-btn')||RopyFresh.editing()))return;
  const y=window.scrollY,query=app.querySelector('input[name="q"]')?.value;
  const pairListScroll=app.querySelector('[data-wiki-pair-list] .folder-scroll-list')?.scrollTop;
  const opened=Array.from(app.querySelectorAll('details:not([data-world-nav])')).map(d=>d.open);
  const folderScroll=new Map(Array.from(app.querySelectorAll('.pair-folders[data-folder-type] details[data-folder-id]'),d=>[JSON.stringify([d.closest('[data-folder-type]').dataset.folderType,d.dataset.folderId]),d.querySelector('.folder-scroll-list')?.scrollTop]));
  render();
  if(loadedOnce){if(query!==undefined){const input=app.querySelector('input[name="q"]');if(input)input.value=query}
    if(['about','pair'].includes(currentRoute()))app.querySelectorAll('details:not([data-world-nav])').forEach((d,i)=>{if(i<opened.length)d.open=opened[i]});
    if(['pairs','texts','gallery'].includes(currentRoute()))app.querySelectorAll('.pair-folders[data-folder-type] details[data-folder-id]').forEach(d=>{const old=folderScroll.get(JSON.stringify([d.closest('[data-folder-type]').dataset.folderType,d.dataset.folderId]));const scroller=d.querySelector('.folder-scroll-list');if(scroller&&d.open&&old!==undefined){fitFolderScroll(scroller);scroller.scrollTop=old}});
    const pairListNode=app.querySelector('[data-wiki-pair-list] .folder-scroll-list');if(pairListNode&&pairListScroll!==undefined)pairListNode.scrollTop=pairListScroll;
    window.scrollTo(0,y)}
  loadedOnce=true;
}
async function refreshPublished(force=false){
  if(refreshing||(!force&&(document.hidden||Date.now()-lastRefresh<3000)))return;
  refreshing=true;lastRefresh=Date.now();
  try{
    const value=await (await RopyFresh.get('data.json')).json();
    const next={settings:value.settings||{},pairs:arr(value.pairs),posts:arr(value.posts),images:arr(value.images)};
    dataSignature=JSON.stringify(next);data=next;applyPublishedData();
  }catch(error){if(!loadedOnce)app.innerHTML='<div class="loading">'+e(error.message)+'</div>'}
  finally{refreshing=false}
}
document.getElementById('year').textContent=new Date().getFullYear();
window.addEventListener('hashchange',()=>{if(loadedOnce){render();refreshPublished(true)}else refreshPublished(true)});
window.addEventListener('focus',()=>refreshPublished());
window.addEventListener('pageshow',()=>refreshPublished());
document.addEventListener('visibilitychange',()=>refreshPublished());
setInterval(()=>refreshPublished(),20000);
RopyEffects.init();
RopyGallery.mount(app);
refreshPublished(true);
RopyFresh.startVersionWatch('index.html',()=>!RopyGallery.isOpen()&&currentRoute()!=='text'&&!RopyFresh.editing());

