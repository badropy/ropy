'use strict';
// ROPYLINK: public bookmarks and the owner's banner, stored in settings only.
const RopyBanner=(()=>{
  const str=value=>String(value??'').trim();
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const star='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.9 6.5.9-4.7 4.6 1.1 6.5-5.7-3.1-5.7 3.1 1.1-6.5L2.7 9.8l6.5-.9L12 3z"/></svg>';
  function website(value){
    const raw=str(value);
    if(!raw||raw.startsWith('//'))return '';
    try{
      const u=new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw)?raw:'https://'+raw);
      return ['https:','http:'].includes(u.protocol)&&u.hostname&&!u.username&&!u.password?u.href:'';
    }catch{return ''}
  }
  function image(value){
    const raw=str(value);
    if(/^(?:uploads|assets)\/[a-z0-9_-]+\.(?:png|jpe?g|webp|gif|avif)$/i.test(raw))return raw;
    if(!/^https:\/\//i.test(raw))return '';
    const safe=website(raw);return safe&&safe.startsWith('https://')?safe:'';
  }
  function normalize(settings){
    const raw=settings?.ropyLink||{};
    const friends=(Array.isArray(raw.friends)?raw.friends:[]).map(entry=>({
      id:str(entry?.id),title:str(entry?.title),url:website(entry?.url),image:image(entry?.image)
    })).filter(entry=>entry.id&&entry.title&&entry.url&&entry.image);
    return {ownImage:image(raw.ownImage),friends};
  }
  function img(url,label){
    return '<img class="ropylink-banner-image" src="'+esc(url)+'" alt="'+esc(label)+'" referrerpolicy="no-referrer" loading="lazy">';
  }
  function ownHTML(url,name,base){
    const src=image(url);
    if(!src)return '';
    try{
      const page=new URL('./',base).href,absolute=new URL(src,base).href;
      return '<a href="'+esc(page)+'" target="_blank" rel="noopener noreferrer"><img src="'+esc(absolute)+'" alt="'+esc(name||'ROPY')+'" width="200" height="50" style="object-fit:cover;object-position:center"></a>';
    }catch{return ''}
  }
  async function copy(value){
    if(navigator.clipboard?.writeText){try{await navigator.clipboard.writeText(value);return true}catch{}}
    const field=document.createElement('textarea'),previous=document.activeElement;
    field.value=value;field.setAttribute('readonly','');field.style.cssText='position:fixed;left:-9999px;top:0';document.body.append(field);field.select();
    try{return document.execCommand('copy')}catch{return false}finally{field.remove();previous?.focus?.()}
  }
  function render(root,settings){
    const {ownImage,friends}=normalize(settings),name=str(settings?.name)||'ROPY';
    root.innerHTML='<section class="page ropylink-page"><div class="ropylink-header"><h1 class="ropylink-wordmark">'+star+'<span>ROPY<span class="ropylink-accent">LINK</span><span class="ropylink-dot">.</span></span></h1></div>'+
      '<section class="ropylink-bookmark-panel" aria-labelledby="my-banner-heading"><h2 id="my-banner-heading">내 배너</h2>'+
      (ownImage?'<div class="ropylink-own"><div class="ropylink-image-frame">'+img(ownImage,name+' 배너')+'</div><div class="ropylink-copy-area"><div class="ropylink-copy-buttons"><button type="button" class="ropylink-copy" data-banner-copy="image">이미지 주소 복사</button><button type="button" class="ropylink-copy" data-banner-copy="home">홈 주소 복사</button></div><span class="ropylink-copy-status" role="status"></span></div></div>':'<p class="ropylink-empty">아직 등록된 배너가 없어요.</p>')+'</section>'+
      '<section class="ropylink-friends" aria-labelledby="friends-heading"><div class="ropylink-section-title"><h2 id="friends-heading">즐겨찾기</h2><span>'+friends.length+'</span></div>'+
      (friends.length?'<div class="ropylink-grid">'+friends.map(friend=>'<a class="ropylink-friend" href="'+esc(friend.url)+'" target="_blank" rel="noopener noreferrer"><div class="ropylink-image-frame">'+img(friend.image,friend.title+' 배너')+'</div><span class="ropylink-friend-name">'+esc(friend.title)+'</span></a>').join('')+'</div>':'<p class="ropylink-empty">아직 등록된 친구 배너가 없어요.</p>')+'</section></section>';
    const buttons=Array.from(root.querySelectorAll('[data-banner-copy]')),status=root.querySelector('.ropylink-copy-status');let timer,attempt=0;
    buttons.forEach(button=>button.onclick=async()=>{
      const current=++attempt;clearTimeout(timer);status.textContent='';buttons.forEach(b=>b.classList.remove('is-copied'));
      let value='';try{value=new URL(button.dataset.bannerCopy==='image'?ownImage:'./',location.href).href}catch{}
      const ok=value&&await copy(value);if(current!==attempt)return;
      if(ok){button.classList.add('is-copied');timer=setTimeout(()=>button.classList.remove('is-copied'),850)}
      else{status.textContent='복사하지 못했어요.';timer=setTimeout(()=>{status.textContent=''},2200)}
    });
  }
  // Admin functions are called only by admin.js, after its authenticated data is loaded.
  function manage(){
    const {ownImage,friends}=normalize(publicData.settings);
    content.innerHTML='<div class="admin-toolbar"><h2>ROPYLINK 관리</h2><button id="bannerReload" type="button">새로 불러오기</button></div>'+
      '<section class="ropylink-admin-section"><h3>내 배너</h3>'+
      (ownImage?'<div class="ropylink-admin-preview">'+img(ownImage,'내 배너')+'</div>':'')+
      '<form id="ownBannerForm">'+field('배너 이미지 주소 (선택)','image','text',ownImage,false,'<small>업로드하거나 HTTPS 이미지 주소를 입력해 주세요. 배너는 200×50 (4:1) 비율로 표시됩니다.</small>')+
      '<label class="field"><span>배너 이미지 파일</span><input name="bannerFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif"></label><div class="editor-actions"><button id="clearOwnBanner" type="button">이미지 비우기</button><button class="primary" type="submit">내 배너 저장</button></div></form></section>'+
      '<hr class="admin-rule"><div class="admin-toolbar"><h3>친구 배너</h3><button class="primary" id="newBanner" type="button">＋ 배너 추가</button></div>'+
      '<div class="admin-list">'+(friends.length?friends.map(friend=>'<div class="admin-item ropylink-admin-item"><div class="ropylink-admin-thumb">'+img(friend.image,friend.title+' 배너')+'</div><div class="admin-entry-text"><strong>'+esc(friend.title)+'</strong><small>'+esc(friend.url)+'</small></div><button type="button" data-banner-edit="'+esc(friend.id)+'">수정</button><button type="button" class="danger" data-banner-delete="'+esc(friend.id)+'">삭제</button></div>').join(''):'<p class="sub">아직 등록된 친구 배너가 없어요.</p>')+'</div>';
    const form=$('#ownBannerForm');
    $('#clearOwnBanner').onclick=()=>{form.elements.image.value='';form.elements.bannerFile.value='';};
    form.onsubmit=async ev=>{
      ev.preventDefault();if(busy)return;
      const raw=str(form.elements.image.value),file=form.elements.bannerFile.files[0];let nextImage=image(raw);
      if(raw&&!nextImage&&!file)return msg('올바른 HTTPS 이미지 주소를 입력해 주세요.','error');
      if(file){setBusy(true);try{nextImage=await savePublicImage(file,'ROPYLINK 내 배너 업로드');form.elements.image.value=nextImage;form.elements.bannerFile.value=''}catch(err){msg(err.message,'error');return}finally{setBusy(false)}}
      if(nextImage===''&&ownImage&&!confirm('내 배너를 목록에서 제거할까요?'))return;
      await save({ownImage:nextImage,friends},'ROPYLINK 내 배너 저장');
    };
    $('#newBanner').onclick=()=>edit(null);
    $('#bannerReload').onclick=async()=>{if(busy)return;setBusy(true);try{await refresh();show('banners');msg('새로 불러왔습니다.','good')}catch(err){msg(err.message,'error')}finally{setBusy(false)}};
    content.querySelectorAll('[data-banner-edit]').forEach(button=>button.onclick=()=>edit(friends.find(friend=>friend.id===button.dataset.bannerEdit)));
    content.querySelectorAll('[data-banner-delete]').forEach(button=>button.onclick=async()=>{
      if(busy||!confirm('이 친구 배너를 목록에서 삭제할까요? 원본 이미지와 이전 기록은 남아 있을 수 있습니다.'))return;
      await save({ownImage,friends:friends.filter(friend=>friend.id!==button.dataset.bannerDelete)},'ROPYLINK 친구 배너 삭제');
    });
  }
  async function save(value,message){
    await commitPublic({...publicData,settings:{...publicData.settings,ropyLink:value}},message,()=>{
      show('banners');msg('저장했습니다. 배포가 완료된 후 홈페이지에 표시됩니다.','good');
    });
  }
  function edit(item){
    const old=item||{},current=normalize(publicData.settings);
    content.innerHTML='<div class="admin-toolbar"><h2>'+(item?'친구 배너 수정':'친구 배너 추가')+'</h2><button type="button" id="bannerBack">목록으로</button></div>'+
      (old.image?'<div class="ropylink-admin-preview">'+img(old.image,old.title+' 배너')+'</div>':'')+
      '<form id="friendBannerForm">'+field('친구 닉네임 / 홈페이지 이름','title','text',old.title||'',true)+field('홈페이지 주소','url','text',old.url||'',true,'<small>예: https://example.com</small>')+
      field('배너 이미지 주소 (선택)','image','text',old.image||'',false,'<small>HTTPS 이미지 주소 또는 아래에서 파일을 업로드해 주세요. 주소로 연결한 외부 이미지는 메타데이터를 제거하지 않습니다.</small>')+
      '<label class="field"><span>배너 이미지 파일</span><input name="bannerFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif"><small>모든 배너는 200×50 (4:1) 비율로 표시되며, 다른 비율의 이미지는 중앙을 기준으로 잘려 보입니다. 파일 업로드는 기존 메타데이터 제거 기능을 사용합니다.</small></label><div class="editor-actions"><button class="primary" type="submit">배너 저장</button></div></form>';
    $('#bannerBack').onclick=()=>show('banners');
    const form=$('#friendBannerForm');form.onsubmit=async ev=>{
      ev.preventDefault();if(busy)return;
      const title=str(form.elements.title.value),url=website(form.elements.url.value),raw=str(form.elements.image.value),file=form.elements.bannerFile.files[0];let nextImage=image(raw);
      if(!title||!url)return msg('이름과 올바른 홈페이지 주소를 입력해 주세요.','error');
      if(!file&&!nextImage)return msg('배너 이미지 주소를 입력하거나 파일을 선택해 주세요.','error');
      if(file){setBusy(true);try{nextImage=await savePublicImage(file,'ROPYLINK 친구 배너 업로드');form.elements.image.value=nextImage;form.elements.bannerFile.value=''}catch(err){msg(err.message,'error');return}finally{setBusy(false)}}
      const entry={id:old.id||id(),title,url,image:nextImage},friends=item?current.friends.map(friend=>friend.id===old.id?entry:friend):[...current.friends,entry];
      await save({ownImage:current.ownImage,friends},'ROPYLINK 친구 배너 저장');
    };
  }
  return Object.freeze({star,website,image,normalize,ownHTML,render,manage});
})();
