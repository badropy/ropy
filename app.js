'use strict';
const app=document.querySelector('#app');
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const e=escapeHTML;
const icons={heart:'<path d="M20.8 8.4c0 4.5-8.8 9.6-8.8 9.6S3.2 12.9 3.2 8.4a4.7 4.7 0 0 1 8.8-2.2 4.7 4.7 0 0 1 8.8 2.2Z"/>',book:'<path d="M4 5h6a2 2 0 0 1 2 2v13a3 3 0 0 0-3-3H4zm16 0h-6a2 2 0 0 0-2 2v13a3 3 0 0 1 3-3h5z"/>',image:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="2"/><path d="m3 16 5-4 4 4 4-5 5 6"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 20c0-7 16-7 16 0"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',arrow:'<path d="m9 5 7 7-7 7"/>'};
const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[n]+'</svg>';
const routes={pairs:'PAIRWIKI',texts:'ROPSTYPE',gallery:'ROPSTAGRAM',about:'INFO',links:'ROPYLINK',arcade:'ROPCADE'};
const arr=x=>Array.isArray(x)?x:[];
let data={settings:{},pairs:[],posts:[],images:[]};
let dataSignature='',renderedSignature='',refreshing=false,loadedOnce=false,lastRefresh=0,archiveFilter='',lastFeedFolder=null,feedChannelScrollLeft=0,galleryChannelScrollLeft=0,feedChannelObserver=null;
// In-memory only: a full page reload starts with the administrator's defaults.
const folderSessionState=new Map();
const worldNavState={list:true,detail:false};
function rememberFolderStates(){
  const channels=app.querySelector('.feed-channels');if(channels){if(channels.classList.contains('ropsta-switch-channels'))galleryChannelScrollLeft=channels.scrollLeft;else feedChannelScrollLeft=channels.scrollLeft;}
  if(feedChannelObserver){feedChannelObserver.disconnect();feedChannelObserver=null;}
  const worlds=app.querySelector('details[data-world-nav]');if(worlds)worldNavState[worlds.dataset.worldNav]=worlds.open;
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
const pairCard=p=>RopyPair.listEntry(p,data.settings);
const protectedPost=p=>RopyCrypto.isProtected(p);
const lockBadge=p=>protectedPost(p)?'<span class="lock-badge"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>보호글</span>':'';
const postRow=p=>'<a class="post-row" href="'+link('text',p.id)+'"><div><h3>'+title(p)+' '+lockBadge(p)+'</h3><div class="row-meta">'+[pairName(p.pairId),p.category,p.date].filter(Boolean).map(e).join(' · ')+'</div><div class="tag-list">'+tags(p.tags)+'</div></div><span style="color:var(--muted)">'+icon('arrow')+'</span></a>';
const photo=i=>{let u=RopyPair.freshUploadURL(safeURL(i.url||''));return u?'<button type="button" class="photo" data-gallery-photo aria-haspopup="dialog" aria-label="'+title(i)+' 이미지 열기"><img src="'+e(u)+'" alt="" loading="lazy"></button>':''};
function mountSearch(slot,query=''){const form=document.querySelector('#search-template').content.firstElementChild.cloneNode(true);form.q.value=query;form.addEventListener('submit',evt=>{evt.preventDefault();location.hash='search/'+encodeURIComponent(form.q.value.trim())});if(slot.classList.contains('home-search'))form.querySelector('button[type="submit"]').insertAdjacentHTML('beforebegin','<a class="home-bookmark" href="#links" aria-label="즐겨찾기 ROPYLINK" title="즐겨찾기">'+RopyBanner.star+'</a>');slot.append(form);return form}
function random(){const all=[...data.pairs.map(p=>link('pair',p.id)),...data.posts.map(p=>link('text',p.id))];location.hash=all.length?all[Math.floor(Math.random()*all.length)]:'#pairs'}
function home(){const twitter=RopyLinks.twitter(data.settings.twitterUrl);let n=data.settings.name||'ROPY';let logo=n.toUpperCase()==='ROPY'?'R<span class="logo-o">O</span>PY<span class="dot">.</span>':e(n)+'<span class="dot">.</span>';app.innerHTML='<section class="home"><h1 class="hero-logo">'+logo+'</h1><p class="hero-subtitle">'+e(data.settings.subtitle||'개인 창작 아카이브')+'</p><div class="home-search" style="width:100%;max-width:610px"></div><div class="home-actions">'+(twitter?'<a class="btn" id="twitter" href="'+e(twitter)+'" target="_blank" rel="noopener noreferrer">X (Twitter)</a>':'<button id="twitter" disabled title="트위터 링크가 아직 설정되지 않았어요.">X (Twitter)</button>')+'<button id="random">무작위 문서</button></div><div class="shortcut-list">'+[['about','user',routes.about],['pairs','heart',routes.pairs],['texts','book',routes.texts],['gallery','image',routes.gallery]].map(([r,i,t])=>'<a class="shortcut" href="#'+r+'"><span class="icon">'+icon(i)+'</span>'+t+'</a>').join('')+'</div><a class="ropcade-entry" href="#arcade"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10a4 4 0 0 1 4 4l1 4a3 3 0 0 1-5 3l-2-2H9l-2 2a3 3 0 0 1-5-3l1-4a4 4 0 0 1 4-4ZM7 10v6m-3-3h6m7-2h.01m2 3h.01"/></svg>ROPCADE</a></section>';mountSearch(app.querySelector('.home-search'));app.querySelector('#random').onclick=random}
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
function worldDirectory(groups,active,scope='list'){
  return '<section class="wiki-world-block"><h2 class="wiki-world-heading">세계관</h2><details class="wiki-world-nav" data-world-nav="'+scope+'"'+(worldNavState[scope]?' open':'')+'><summary aria-label="세계관 목록 펼치기 또는 접기"><span class="wiki-world-toggle" aria-hidden="true"></span><span class="pair-folder-arrow" aria-hidden="true"></span></summary>'+(groups.length?'<nav class="wiki-world-links" aria-label="세계관 선택">'+groups.map(f=>'<a class="wiki-world-link'+(f.id===active?' is-active':'')+'" href="'+e(worldLink(f.id))+'"'+(f.id===active?' aria-current="true"':'')+'><span>'+e(f.name)+'</span><small>'+f.entries.length+'</small></a>').join('')+'</nav>':'<p class="wiki-pair-list-empty">등록된 세계관이 없어요.</p>')+'</details></section>';
}
function bindWorldDirectory(){
  const nav=app.querySelector('details[data-world-nav]');
  if(nav)nav.addEventListener('toggle',()=>{if(nav.isConnected)worldNavState[nav.dataset.worldNav]=nav.open});
}
const pairWikiHeader=detail=>"<div class=\"feed-header pairwiki-header\"><h1 class=\"pairwiki-wordmark\" aria-label=\"PAIRWIKI\"><span class=\"pairwiki-mark\" aria-hidden=\"true\"><svg viewBox=\"0 0 44 44\" aria-hidden=\"true\"><path d=\"M10 32 36 21M17 29 11 13M23 26 20 17M23 26 26 34\" stroke=\"currentColor\" stroke-width=\"3.2\" stroke-linecap=\"round\" fill=\"none\"/><g fill=\"var(--paper)\" stroke=\"currentColor\" stroke-width=\"3.2\"><circle cx=\"10\" cy=\"32\" r=\"4.1\"/><circle cx=\"11\" cy=\"13\" r=\"4.1\"/><circle cx=\"20\" cy=\"17\" r=\"4.1\"/><circle cx=\"36\" cy=\"21\" r=\"4.1\"/></g></svg></span><span class=\"pairwiki-signature\">pairwiki<span class=\"pairwiki-dot\">.</span></span></h1><div class=\"search-slot\"></div></div>".replace(detail?/<h1\b|<\/h1>/g:/$^/g,m=>m==='<h1'?'<div':'</div>');
const ropstypeHeader=detail=>"<div class=\"feed-header\"><h1 class=\"feed-wordmark\" aria-label=\"ROPSTYPE\">R<span>O</span>PSTYPE<span class=\"feed-dot\">.</span></h1><div class=\"search-slot\"></div></div>".replace(detail?/<h1\b|<\/h1>/g:/$^/g,m=>m==='<h1'?'<div':'</div>');
// Always reserve the same strip below the PAIRWIKI header, including the unselected index.
function pairWikiMeta(group,detail=false){
  return '<div class="pairwiki-meta">'+(detail?'<a class="back" href="'+e(worldLink(group.id))+'">‹ '+routes.pairs+'</a>':group?'<p class="sub pairwiki-count">'+group.entries.length+'개의 기록</p>':'')+'</div>';
}
function pairList(id){
  const groups=worldGroups();
  const active=id.startsWith('world:')&&groups.some(f=>f.id===id.slice(6))?id.slice(6):null;
  const group=groups.find(f=>f.id===active);
  const body=group?'<div class="wiki-world-rosters">'+RopyPair.worldList(group,data.settings)+'</div>':!groups.length?empty('아직 등록된 세계관이 없어요.','heart'):'';
  app.innerHTML='<section class="page pair-directory">'+pairWikiHeader(false)+pairWikiMeta(group)+worldDirectory(groups,active)+body+'</section>';
  mountSearch(app.querySelector('.search-slot'));bindWorldDirectory();setupFolderScrollbars('pairs');
}
// ROPSTYPE: a folder is a channel, and a channel must be selected before showing posts.
function feedGroups(){return RopyOrganize.groups(data.settings,data.posts,'posts')}
const FEED_PAGE_SIZE=5;
function feedLink(id,page=1){return id===null?'#texts':link('texts','folder:'+id)+(page>1?'/'+page:'')}
function feedEntries(group,filter=''){
  let entries=group?[...group.entries].reverse().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))):[];
  if(filter)entries=entries.filter(p=>filter==='__uncategorized__'?!p.category:String(p.category||'').trim().normalize('NFKC').toLowerCase()===filter.slice(9).normalize('NFKC').toLowerCase());
  return entries;
}
function feedPageForPost(p,group){
  if(!group)return 1;
  const filter=lastFeedFolder===group.id?archiveFilter:'',index=feedEntries(group,filter).findIndex(x=>x.id===p.id);
  return index<0?1:Math.floor(index/FEED_PAGE_SIZE)+1;
}
function feedPageWindow(page,total){
  if(total<=7)return Array.from({length:total},(_,i)=>i+1);
  if(page<=4)return [1,2,3,4,5,'…',total];
  if(page>=total-3)return [1,'…',total-4,total-3,total-2,total-1,total];
  return [1,'…',page-1,page,page+1,'…',total];
}
function feedPagination(id,page,total){
  if(total<=1)return '';
  const control=(label,target,aria,disabled)=>disabled?'<span class="feed-page-control is-disabled" aria-disabled="true" aria-label="'+aria+'">'+label+'</span>':'<a class="feed-page-control" href="'+e(feedLink(id,target))+'" aria-label="'+aria+'">'+label+'</a>';
  const numbers=feedPageWindow(page,total).map(n=>n==='…'?'<span class="feed-page-ellipsis" aria-hidden="true">…</span>':n===page?'<span class="feed-page-number is-current" aria-current="page">'+n+'</span>':'<a class="feed-page-number" href="'+e(feedLink(id,n))+'" aria-label="'+n+' 페이지">'+n+'</a>').join('');
  return '<nav class="feed-pagination" aria-label="글 목록 페이지">'+control('«',1,'첫 페이지',page===1)+control('‹',page-1,'이전 페이지',page===1)+numbers+control('›',page+1,'다음 페이지',page===total)+control('»',total,'마지막 페이지',page===total)+'</nav>';
}
function feedImage(raw){const url=RopyPost.imageURL(raw);return url?RopyPair.freshUploadURL(url):''}
function feedAvatar(group,extra=''){
  const url=feedImage(group.iconUrl);
  return '<span class="feed-avatar '+extra+'">'+(url?'<img src="'+e(url)+'" alt="" loading="lazy" referrerpolicy="no-referrer">':'<span aria-hidden="true">'+e(Array.from(group.name||'글').slice(0,1).join(''))+'</span>')+'</span>';
}
function feedCard(p,group){
  const locked=protectedPost(p),preview=locked?'비밀번호를 입력하세요.':RopyPost.text(p).replace(/\s+/g,' ').trim().slice(0,500);
  const cover=feedImage(p.feedCover);
  return '<article class="feed-card"><a class="feed-card-link" href="'+link('text',p.id)+'"><div class="feed-byline">'+feedAvatar(group,'feed-avatar-small')+'<div><strong>'+e(group.name)+'</strong><small>'+[p.date,p.category].filter(Boolean).map(e).join(' · ')+'</small></div></div><h2>'+title(p)+' '+lockBadge(p)+'</h2>'+(preview?'<p class="feed-preview'+(locked?' is-locked':'')+'">'+e(preview)+'</p>':'')+(arr(p.tags).length?'<div class="tag-list">'+tags(p.tags)+'</div>':'')+(cover?'<img class="feed-cover" src="'+e(cover)+'" alt="" loading="lazy" referrerpolicy="no-referrer">':'')+'</a></article>';
}
function feedList(id='',requestedPage=1){
  rememberFolderStates();
  const groups=feedGroups(),active=id.startsWith('folder:')&&groups.some(f=>f.id===id.slice(7))?id.slice(7):null;
  if(lastFeedFolder!==active){archiveFilter='';lastFeedFolder=active}
  const group=groups.find(f=>f.id===active);
  const categories=RopyOrganize.categories(data.settings,data.posts),values=[['','전체 카테고리'],...categories.map(c=>['category:'+c,c])];
  if(data.posts.some(p=>!p.category))values.push(['__uncategorized__','미분류']);
  if(!values.some(([v])=>v===archiveFilter))archiveFilter='';
  const entries=feedEntries(group,archiveFilter),total=Math.max(1,Math.ceil(entries.length/FEED_PAGE_SIZE));
  const page=Math.max(1,Math.min(total,/^\d+$/.test(String(requestedPage))?Number(requestedPage):1));
  const pageEntries=entries.slice((page-1)*FEED_PAGE_SIZE,page*FEED_PAGE_SIZE);
  const directory=groups.length?'<div class="feed-channel-strip"><nav class="feed-channels" aria-label="페어별 글 폴더" tabindex="0">'+groups.map(f=>'<a class="feed-channel'+(active===f.id?' is-active':active!==null?' is-muted':'')+'" href="'+e(feedLink(f.id===active?null:f.id))+'"'+(active===f.id?' aria-current="true"':'')+'>'+feedAvatar(f)+'<span class="feed-channel-name">'+e(f.name)+'</span></a>').join('')+'</nav></div>':'<p class="feed-empty">아직 등록된 폴더가 없어요.</p>';
  const filter=group&&group.entries.length&&values.length>1?'<div class="feed-filter"><label for="archiveCategory">카테고리</label><select id="archiveCategory">'+values.map(([v,label])=>'<option value="'+e(v)+'" '+(v===archiveFilter?'selected':'')+'>'+e(label)+'</option>').join('')+'</select></div>':'';
  const body=group?filter+'<div class="feed-stream">'+(pageEntries.length?pageEntries.map(p=>feedCard(p,group)).join(''):'<p class="feed-empty">등록된 글이 없어요.</p>')+'</div>'+feedPagination(group.id,page,total):'';
  app.innerHTML='<section class="page ropstype-page">'+ropstypeHeader(false)+directory+body+'</section>';
  mountSearch(app.querySelector('.search-slot'));
  bindFeedChannels();
  const selector=app.querySelector('#archiveCategory');if(selector)selector.onchange=()=>{archiveFilter=selector.value;const first=feedLink(active);if(location.hash!==first)location.hash=first;else feedList(id,1)};
}
function bindFeedChannels(gallery=false){
  const nav=app.querySelector(gallery?'.ropsta-switch-channels':'.feed-channels:not(.ropsta-switch-channels)'),strip=nav?.parentElement;if(!nav||!strip)return;
  nav.scrollLeft=gallery?galleryChannelScrollLeft:feedChannelScrollLeft;
  // Keep the freshly selected channel visible, without moving the page itself.
  const current=nav.querySelector('.is-active');
  if(current){
    const outer=nav.getBoundingClientRect(),inner=current.getBoundingClientRect();
    const max=Math.max(0,nav.scrollWidth-nav.clientWidth);
    const fade=parseFloat(getComputedStyle(strip).getPropertyValue('--channel-edge-fade'))||32;
    const edge=outer.right-(nav.scrollLeft<max-1?fade:0);
    const leftEdge=outer.left+(nav.scrollLeft>1?fade:0);
    if(inner.left<leftEdge+4)nav.scrollLeft-=leftEdge+4-inner.left;
    else if(inner.right>edge)nav.scrollLeft+=inner.right-edge+4;
  }
  function update(){
    if(!nav.isConnected)return;
    const max=Math.max(0,nav.scrollWidth-nav.clientWidth),left=Math.min(max,Math.max(0,nav.scrollLeft));
    if(gallery)galleryChannelScrollLeft=left;else feedChannelScrollLeft=left;
    strip.classList.toggle('has-more-left',max>2&&left>2);
    strip.classList.toggle('has-more-right',max-left>2);
  }
  nav.addEventListener('scroll',update,{passive:true});
  // Mouse wheels scroll sideways only while there is more rail in that direction.
  // Trackpad horizontal gestures and touch swipes use the normal browser scrolling.
  nav.addEventListener('wheel',event=>{
    if(event.ctrlKey||event.shiftKey||Math.abs(event.deltaX)>=Math.abs(event.deltaY))return;
    const max=nav.scrollWidth-nav.clientWidth,delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?nav.clientWidth:1);
    if(max<=1||!delta||(delta<0&&nav.scrollLeft<=1)||(delta>0&&nav.scrollLeft>=max-1))return;
    event.preventDefault();nav.scrollLeft+=delta;update();
  },{passive:false});
  nav.addEventListener('keydown',event=>{
    if(event.target!==nav||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();
    if(event.key==='Home')nav.scrollLeft=0;
    else if(event.key==='End')nav.scrollLeft=nav.scrollWidth;
    else nav.scrollLeft+=(event.key==='ArrowRight'?1:-1)*100;
    update();
  });
  if(typeof ResizeObserver==='function'){
    feedChannelObserver=new ResizeObserver(update);feedChannelObserver.observe(nav);
  }
  document.fonts?.ready.then(update);
  update();
}
const galleryLink=id=>id===null?'#gallery':link('gallery','folder:'+id);
const newestImages=()=>[...data.images].reverse();
function galleryGroups(){return RopyOrganize.groups(data.settings,newestImages(),'images')}
const gallerySilhouette='<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="24" r="12" fill="currentColor" stroke="none"/><path d="M8 64v-3c0-14 11-22 24-22s24 8 24 22v3z" fill="currentColor" stroke="none"/></svg>';
function galleryAvatar(group={},extra=''){
  const url=feedImage(group.iconUrl);
  return '<span class="ropsta-avatar '+extra+'">'+(url?'<img src="'+e(url)+'" alt="" loading="lazy" referrerpolicy="no-referrer">':gallerySilhouette)+'</span>';
}
const galleryCount=n=>(Number.isSafeInteger(n)&&n>=0?n:0).toLocaleString('ko-KR');
function galleryDirectory(groups){
  return '<div class="ropsta-directory"><div class="ropsta-guest">'+galleryAvatar({},'ropsta-guest-avatar')+'<strong>GUEST</strong></div><h2>회원님의 추천</h2><div class="ropsta-recommendations">'+(groups.length?groups.map(f=>'<a class="ropsta-recommendation" href="'+e(galleryLink(f.id))+'">'+galleryAvatar(f)+'<strong>'+e(f.name)+'</strong><span class="ropsta-profile-link">프로필 보기 '+icon('arrow')+'</span></a>').join(''):'<p class="feed-empty">아직 등록된 페어가 없어요.</p>')+'</div></div>';
}
function galleryProfile(group,groups){
  const photos=group.entries.map(photo).filter(Boolean);
  const stats=[['게시물',group.entries.length],['팔로워',group.followers],['팔로잉',group.following]];
  const tabs=[['grid','<rect x="3" y="3" width="5" height="5" rx="1"/><rect x="10" y="3" width="5" height="5" rx="1"/><rect x="17" y="3" width="4" height="5" rx="1"/><rect x="3" y="10" width="5" height="5" rx="1"/><rect x="10" y="10" width="5" height="5" rx="1"/><rect x="17" y="10" width="4" height="5" rx="1"/><rect x="3" y="17" width="5" height="4" rx="1"/><rect x="10" y="17" width="5" height="4" rx="1"/><rect x="17" y="17" width="4" height="4" rx="1"/>'],['video','<rect x="4" y="4" width="16" height="16" rx="5"/><path d="m10 8 6 4-6 4z"/>'],['repeat','<path d="M4 10V8c0-2 2-4 4-4h10m-4-4 4 4-4 4M20 14v2c0 2-2 4-4 4H6m4 4-4-4 4-4"/>'],['profile','<rect x="4" y="5" width="16" height="15" rx="3"/><circle cx="12" cy="10" r="3"/><path d="M7 19c0-6 10-6 10 0"/>']];
  const switches='<div class="feed-channel-strip ropsta-switch-strip"><nav class="feed-channels ropsta-switch-channels" aria-label="다른 페어 프로필" tabindex="0">'+groups.map(f=>'<a class="feed-channel ropsta-switch-channel'+(f.id===group.id?' is-active':'')+'" href="'+e(galleryLink(f.id))+'"'+(f.id===group.id?' aria-current="page"':'')+' aria-label="'+e(f.name)+' 프로필" title="'+e(f.name)+'">'+galleryAvatar(f)+'<span class="feed-channel-name">'+e(f.switchName||f.name)+'</span></a>').join('')+'</nav></div>';
  return '<div class="ropsta-account"><a class="ropsta-back" href="#gallery">‹ ROPSTAGRAM</a><section class="ropsta-profile"><div class="ropsta-profile-top">'+galleryAvatar(group,'ropsta-profile-avatar')+'<div class="ropsta-profile-info"><h2>'+e(group.name)+'</h2><div class="ropsta-stats">'+stats.map(([label,n])=>'<div><strong>'+galleryCount(n)+'</strong><span>'+label+'</span></div>').join('')+'</div></div></div>'+(group.bio?'<div class="ropsta-bio">'+e(group.bio)+'</div>':'')+'<div class="ropsta-profile-actions" aria-hidden="true"><span class="ropsta-follow">팔로우</span><span>메시지</span><span class="ropsta-add-person"><svg viewBox="0 0 24 24"><circle cx="15" cy="8" r="3"/><path d="M9 20c0-6 12-6 12 0M5 7v8M1 11h8"/></svg></span></div></section>'+switches+'<div class="ropsta-decor-tabs" aria-hidden="true">'+tabs.map(([name,body],i)=>'<span class="'+(i===0?'is-current':'')+'"><svg viewBox="0 0 24 24">'+body+'</svg></span>').join('')+'</div>'+(photos.length?'<div class="ropsta-photo-grid">'+photos.join('')+'</div>':'<p class="feed-empty">등록된 이미지가 없어요.</p>')+'</div>';
}
function galleryList(id=''){
  const groups=galleryGroups(),group=id.startsWith('folder:')?groups.find(f=>f.id===id.slice(7)):null;
  app.innerHTML='<section class="page ropsta-page"><div class="feed-header ropsta-header"><h1 class="ropsta-wordmark" aria-label="ROPSTAGRAM"><span class="ropsta-mark" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5.3"/><circle cx="12" cy="12" r="4.15"/><circle cx="17.35" cy="6.65" r="1.2" fill="currentColor" stroke="none"/></svg></span><span class="ropsta-signature">Ropstagram<span class="ropsta-dot">.</span></span></h1><div class="search-slot"></div></div>'+(group?galleryProfile(group,groups):galleryDirectory(groups))+'</section>';
  mountSearch(app.querySelector('.search-slot'));if(group)bindFeedChannels(true);
}
function list(route,id='',page=1){
  rememberFolderStates();
  if(route==='pairs')return pairList(id);
  if(route==='texts')return feedList(id,page);
  clearRecordScrollObservers();return galleryList(id);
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
    scroller.setAttribute('role','region');scroller.setAttribute('aria-label',label);
    // PairWiki rosters display every row without an internal scrollbar.
    if(scroller.closest('[data-wiki-pair-list]')){
      scroller.style.maxHeight='none';scroller.style.overflow='visible';return;
    }
    scroller.tabIndex=0;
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
  const groups=worldGroups(),group=groups.find(f=>f.entries.some(x=>x.id===id))||{id:'',name:'미분류',entries:[p]};
  // Each newly entered detail starts closed; refreshes of that document retain the toggle.
  if(app.querySelector('.pair-document')?.dataset.pairId!==id)worldNavState.detail=false;
  app.innerHTML='<section class="page pair-document" data-pair-id="'+e(id)+'">'+pairWikiHeader(true)+pairWikiMeta(group,true)+worldDirectory(groups,group.id,'detail')+RopyPair.worldList(group,data.settings,{currentId:id})+RopyPair.render(p)+'</section>';
  mountSearch(app.querySelector('.search-slot'));bindWorldDirectory();setupFolderScrollbars('pairs');RopyPair.applyColors(app,data.settings.theme);RopyPair.bindCopies(app);
}
function bindPostShare(button,status,post){
  const url=new URL(RopyPostRoutes.shareURL(location,post));
  let timer;
  button.addEventListener('click',async()=>{
    let copied=false;
    try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url.href);copied=true}}catch{}
    if(!copied){
      const field=document.createElement('textarea'),previous=document.activeElement;
      field.value=url.href;field.readOnly=true;field.style.cssText='position:fixed;left:-9999px;top:0';document.body.append(field);
      try{field.select();field.setSelectionRange(0,field.value.length);copied=document.execCommand('copy')}catch{}finally{field.remove();previous?.focus?.()}
    }
    if(!button.isConnected)return;
    if(!copied){window.prompt('글 링크를 복사해 주세요.',url.href);return}
    clearTimeout(timer);button.classList.add('is-copied');status.textContent='글 링크를 복사했습니다.';
    timer=setTimeout(()=>{button.classList.remove('is-copied');status.textContent=''},1600);
  });
}
function appendPostTopButton(body){
  const button=document.createElement('button');
  button.type='button';button.className='post-top-button';button.setAttribute('aria-label','맨 위로 이동');
  button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5m-6 6 6-6 6 6"/></svg>';
  button.addEventListener('click',()=>window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}));
  body.after(button);
}
function article(id){
  const p=data.posts.find(x=>x.id===id);if(!p)return notFound();
  const locked=protectedPost(p);
  const group=feedGroups().find(g=>g.entries.some(x=>x.id===p.id));
  app.innerHTML='<section class="page ropstype-page ropstype-article-page">'+ropstypeHeader(true)+'<div class="article ropstype-article-body"><a class="back" href="'+e(feedLink(group?group.id:null,feedPageForPost(p,group)))+'">‹ '+routes.texts+'</a>'+header(p.category||'Text',p.title,[pairName(p.pairId),p.date].filter(Boolean).join(' · '))+'<div class="post-detail-actions"><div class="tag-list">'+tags(p.tags)+lockBadge(p)+'</div><button type="button" class="post-share" aria-label="글 링크 복사" title="글 링크 복사"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.7 1.7M14 11a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.7-1.7"/></svg></button><span class="screen-reader post-share-status" role="status"></span></div>'+(locked?'<div class="protected-panel"><div class="protected-symbol"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg></div><h2>비밀번호가 필요한 글입니다.</h2><p>비밀번호를 입력하면 본문을 열람할 수 있어요.</p><form id="unlock-form"><label class="screen-reader" for="post-password">글 비밀번호</label><input id="post-password" name="password" type="password" placeholder="비밀번호" required autocomplete="off"><button class="primary" type="submit">열람하기</button></form><p id="unlock-status" role="status"></p></div>':'<article id="postBody"></article>')+'</div></section>';
  mountSearch(app.querySelector('.search-slot'));
  bindPostShare(app.querySelector('.post-share'),app.querySelector('.post-share-status'),p);
  if(!locked){const body=app.querySelector('#postBody');RopyPost.render(body,p.body,p.bodyFormat);appendPostTopButton(body)}
  if(locked){
    const form=app.querySelector('#unlock-form'),status=app.querySelector('#unlock-status'),panel=app.querySelector('.protected-panel');
    form.addEventListener('submit',async evt=>{evt.preventDefault();const input=form.elements.password,button=form.querySelector('button');let password=input.value;input.value='';button.disabled=true;status.textContent='확인 중…';
      try{const body=await RopyCrypto.decrypt(p.encrypted,password,p.id);if(!panel.isConnected)return;const article=document.createElement('article');RopyPost.render(article,body,p.bodyFormat,true);const relock=document.createElement('button');relock.className='relock-btn';relock.textContent='다시 잠그기';relock.onclick=()=>{article.textContent='';render()};panel.replaceWith(relock,article);appendPostTopButton(article)}
      catch{status.textContent='비밀번호가 맞지 않거나 보호글 데이터가 손상되었습니다.';if(panel.isConnected)input.focus()}finally{password='';button.disabled=false}
    });
  }
}
function search(q,tab='all'){const needle=q.normalize('NFKC').toLowerCase().trim();const find=(x,fields)=>!needle||needle.split(/\s+/).every(word=>fields.map(k=>x[k]||'').flat().join(' ').normalize('NFKC').toLowerCase().includes(word));const fold=(x,type)=>RopyOrganize.folderLabel(x,data.settings,data[type],type);const pairs=data.pairs.filter(x=>find({...x,profileText:RopyPair.searchText(x),folderName:fold(x,'pairs')},['name','charA','charB','tags','profileText','folderName']));const posts=data.posts.filter(x=>find({...x,pairName:pairName(x.pairId),folderName:fold(x,'posts'),bodyText:protectedPost(x)?'':RopyPost.text(x)},(protectedPost(x)?['title','tags','category','pairName','folderName']:['title','bodyText','tags','category','pairName','folderName'])));const imgs=newestImages().filter(x=>find({...x,pairName:pairName(x.pairId),folderName:fold(x,'images')},['title','tags','pairName','folderName']));let result='';if(tab==='all'||tab==='pairs')result+=pairs.map(p=>'<a class="search-result" href="'+link('pair',p.id)+'"><div class="result-type">'+routes.pairs+'</div><h3>'+title(p)+'</h3><p>'+e([String(p.charKoA??'').trim(),String(p.charKoB??'').trim()].filter(Boolean).join(' × '))+'</p>'+tags(p.tags)+'</a>').join('');if(tab==='all'||tab==='texts')result+=posts.map(p=>'<a class="search-result" href="'+link('text',p.id)+'"><div class="result-type">'+routes.texts+' · '+e(p.category)+'</div><h3>'+title(p)+' '+lockBadge(p)+'</h3><p>'+e(protectedPost(p)?'비밀번호가 필요한 글입니다.':RopyPost.text(p).slice(0,150))+'</p>'+tags(p.tags)+'</a>').join('');if(tab==='all'||tab==='gallery')result+=imgs.length?'<div class="gallery-grid">'+imgs.map(photo).join('')+'</div>':'';app.innerHTML='<section class="page">'+header('Search','검색 결과','',true)+'<div class="tabs">'+[['all','전체'],['pairs',routes.pairs],['texts',routes.texts],['gallery',routes.gallery]].map(([id,label])=>'<a class="'+(tab===id?'active':'')+'" href="#search/'+encodeURIComponent(q)+'/'+id+'">'+label+'</a>').join('')+'</div><div class="result-count">'+({all:pairs.length+posts.length+imgs.length,pairs:pairs.length,texts:posts.length,gallery:imgs.length})[tab]+'개의 검색 결과</div>'+(result||empty('검색 결과가 없어요.'))+'</section>';mountSearch(app.querySelector('.search-slot'),q)}
function about(){app.innerHTML='<section class="page article">'+header('INFO',data.settings.name||'ROPY','개인 아카이브')+'<div class="info-content" id="infoContent"></div></section>';RopyInfo.render(app.querySelector('#infoContent'),RopyInfo.initial(data.settings))}
function notFound(){app.innerHTML='<section class="page"><a class="back" href="#home">‹ 홈으로</a>'+empty('존재하지 않는 문서예요.')+'</section>'}
// This is a visitor-screen lock only. Published assets/data remain publicly retrievable.
const siteLockId='ropy-site-lock',siteLockMarker='ROPY site lock verified';
let siteUnlockedKey='',renderedSiteLockKey='',gateKey='';
const siteLockKey=()=>data.settings.siteLock?.enabled===true?JSON.stringify(data.settings.siteLock):'';
function renderSiteLock(key){
  document.title='ROPY';
  document.body.classList.add('is-site-locked');document.body.classList.remove('is-home');
  if(gateKey===key&&app.querySelector('#siteUnlockForm'))return;
  gateKey=key;
  app.innerHTML='<section class="site-lock-page"><div class="site-lock-card"><div class="site-lock-brand" aria-label="ROPY">R<span>O</span>PY<sup>.</sup></div><svg class="site-lock-symbol" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v2"/></svg><h1>비밀번호를 입력하세요.</h1><form id="siteUnlockForm"><label class="screen-reader" for="sitePassword">홈페이지 비밀번호</label><input type="password" id="sitePassword" name="password" placeholder="비밀번호" autocomplete="current-password" required><button class="primary" type="submit">열람하기</button></form><p class="site-lock-status" role="status"></p><a class="site-lock-admin" href="admin.html" title="관리자 페이지" aria-label="관리자 페이지"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0"/></svg></a></div></section>';
  const form=app.querySelector('#siteUnlockForm'),input=form.elements.password,button=form.querySelector('button'),status=app.querySelector('.site-lock-status'),verifier=data.settings.siteLock.verifier;
  form.addEventListener('submit',async ev=>{ev.preventDefault();if(button.disabled)return;let password=input.value;input.value='';button.disabled=true;status.textContent='확인 중…';try{
    if(await RopyCrypto.decrypt(verifier,password,siteLockId)!==siteLockMarker)throw Error('Invalid password');
    if(!form.isConnected||siteLockKey()!==key)return;
    siteUnlockedKey=key;render();
  }catch{if(form.isConnected){status.textContent='비밀번호를 다시 확인해 주세요.';input.focus()}}finally{password='';button.disabled=false}});
  window.scrollTo(0,0);
}
let lastNavigationURL='';
function requestedRoute(){
  const hash=location.hash.slice(1);
  if(hash)return hash.split('/');
  const slug=RopyPostRoutes.requestedSlug(location);
  if(slug){const post=data.posts.find(p=>p.slug===slug);return ['text',post?encodeURIComponent(post.id):'']}
  return ['home'];
}
function normalizePublicURL(route,id){
  const url=new URL(location.href),base=RopyPostRoutes.basePath(url.pathname),slug=RopyPostRoutes.requestedSlug(location);
  const post=route==='text'?data.posts.find(p=>p.id===id):null;
  if(post&&RopyPostRoutes.valid(post.slug)){
    url.pathname=base+post.slug;url.hash='';url.searchParams.delete('post');
  }else if(slug){
    url.searchParams.delete('post');
    url.pathname=route==='text'&&!location.hash&&!id?base+slug:base;
  }
  if(url.href!==location.href)try{history.replaceState(history.state,'',url.href)}catch{}
  lastNavigationURL=location.href;
}
function render(){RopyPreview.close();Ropcade.close();rememberFolderStates();clearRecordScrollObservers();RopyGallery.close();renderedSignature=dataSignature;RopyEffects.setColor(data.settings.cursorColor,data.settings.theme);document.documentElement.dataset.ropyFont=['gowun','arita','neo'].includes(data.settings.font)?data.settings.font:'gowun';document.documentElement.style.setProperty('--accent',/^#[0-9a-f]{6}$/i.test(data.settings.theme||'')?data.settings.theme:'#787fb6');const [route='home',raw='',tab='all']=requestedRoute();let id='';try{id=decodeURIComponent(raw)}catch{}normalizePublicURL(route,id);const lockKey=siteLockKey();renderedSiteLockKey=lockKey;if(!lockKey)siteUnlockedKey='';if(lockKey&&siteUnlockedKey!==lockKey){siteUnlockedKey='';renderSiteLock(lockKey);return}gateKey='';document.body.classList.remove('is-site-locked');document.body.classList.toggle('is-home',route==='home');document.querySelectorAll('.topbar nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+route));document.title=(route==='home'?'':(routes[route]||({pair:routes.pairs,text:routes.texts,search:'SEARCH'}[route])||'ROPY')+' · ')+(data.settings.name||'ROPY');if(route==='home')home();else if(['pairs','texts','gallery'].includes(route))list(route,id,tab);else if(route==='pair')pair(id);else if(route==='text')article(id);else if(route==='search')search(id,['all','pairs','texts','gallery'].includes(tab)?tab:'all');else if(route==='about')about();else if(route==='links')RopyBanner.render(app,data.settings);else if(route==='arcade')Ropcade.render(app);else notFound();if(route==='gallery'||route==='search')RopyPreview.mount(app);window.scrollTo(0,0)}
const currentRoute=()=>requestedRoute()[0]||'home';
function applyPublishedData(){
  if(renderedSignature===dataSignature&&loadedOnce)return;
  if(loadedOnce&&renderedSiteLockKey===siteLockKey()&&(RopyGallery.isOpen()||app.querySelector('.relock-btn')||app.querySelector('.ropcade-page')||RopyFresh.editing()))return;
  const y=window.scrollY,query=app.querySelector('input[name="q"]')?.value;
  const pairListScroll=new Map(Array.from(app.querySelectorAll('[data-wiki-pair-list]'),node=>[node.dataset.wikiPairList,node.querySelector('.folder-scroll-list')?.scrollTop]));
  const opened=Array.from(app.querySelectorAll('details:not([data-world-nav])')).map(d=>d.open);
  const folderScroll=new Map(Array.from(app.querySelectorAll('.pair-folders[data-folder-type] details[data-folder-id]'),d=>[JSON.stringify([d.closest('[data-folder-type]').dataset.folderType,d.dataset.folderId]),d.querySelector('.folder-scroll-list')?.scrollTop]));
  render();
  if(document.body.classList.contains('is-site-locked')){loadedOnce=true;return}
  if(loadedOnce){if(query!==undefined){const input=app.querySelector('input[name="q"]');if(input)input.value=query}
    if(['about','pair'].includes(currentRoute()))app.querySelectorAll('details:not([data-world-nav])').forEach((d,i)=>{if(i<opened.length)d.open=opened[i]});
    if(['pairs','texts','gallery'].includes(currentRoute()))app.querySelectorAll('.pair-folders[data-folder-type] details[data-folder-id]').forEach(d=>{const old=folderScroll.get(JSON.stringify([d.closest('[data-folder-type]').dataset.folderType,d.dataset.folderId]));const scroller=d.querySelector('.folder-scroll-list');if(scroller&&d.open&&old!==undefined){fitFolderScroll(scroller);scroller.scrollTop=old}});
    app.querySelectorAll('[data-wiki-pair-list]').forEach(node=>{const scroller=node.querySelector('.folder-scroll-list'),old=pairListScroll.get(node.dataset.wikiPairList);if(scroller&&old!==undefined)scroller.scrollTop=old});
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
function onPublicNavigation(){if(loadedOnce){if(location.href===lastNavigationURL)return;render();refreshPublished(true)}else refreshPublished(true)}
window.addEventListener('hashchange',onPublicNavigation);
window.addEventListener('popstate',onPublicNavigation);
window.addEventListener('focus',()=>refreshPublished());
window.addEventListener('pageshow',()=>refreshPublished());
document.addEventListener('visibilitychange',()=>refreshPublished());
setInterval(()=>refreshPublished(),20000);
RopyEffects.init();
RopyGallery.mount(app);
refreshPublished(true);
RopyFresh.startVersionWatch('index.html',()=>!RopyGallery.isOpen()&&!['text','arcade'].includes(currentRoute())&&!RopyFresh.editing());

