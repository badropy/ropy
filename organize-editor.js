'use strict';
// Shared folder manager, used by all three sections.
// Keep each admin panel's state in this page only; never write it to public settings.
const adminFolderStates=new Map();
const adminRecordFolderStates=new Map();
function rememberAdminFolderState(){
  const panel=content.querySelector('details[data-admin-folder-manager]');
  if(panel)adminFolderStates.set(panel.dataset.adminFolderManager,panel.open);
  for(const folder of content.querySelectorAll('details[data-admin-record-folder]')){
    const key=folder.dataset.adminRecordFolder,previous=adminRecordFolderStates.get(key)||{},list=folder.querySelector('.admin-record-scroll');
    adminRecordFolderStates.set(key,{open:folder.open,scrollTop:folder.open?(list?.scrollTop||0):(previous.scrollTop||0)});
  }
}
function bindAdminRecordFolders(){
  for(const folder of content.querySelectorAll('details[data-admin-record-folder]')){
    const key=folder.dataset.adminRecordFolder,list=folder.querySelector('.admin-record-scroll');
    const restore=()=>{if(folder.isConnected&&folder.open&&list)list.scrollTop=adminRecordFolderStates.get(key)?.scrollTop||0};
    const saveScroll=()=>{if(folder.isConnected&&folder.open&&list)adminRecordFolderStates.set(key,{open:true,scrollTop:list.scrollTop})};
    folder.addEventListener('toggle',()=>{
      if(!folder.isConnected)return;
      const previous=adminRecordFolderStates.get(key)||{};
      adminRecordFolderStates.set(key,{open:folder.open,scrollTop:previous.scrollTop||0});
      if(folder.open)restore();
    });
    list?.addEventListener('scroll',saveScroll,{passive:true});
    restore();
  }
}
function folderManager(tab){
  if(tab==='posts'||tab==='images')return postFolderManager(tab);
  const settings=publicData.settings,entries=getArray(tab),folders=RopyOrganize.folders(settings,entries,tab),assigned=RopyOrganize.assign(settings,entries,folders,tab),key=RopyOrganize.keys[tab];
  const panel=document.createElement('details');panel.className='folder-manager';panel.dataset.adminFolderManager=tab;panel.open=adminFolderStates.get(tab)===true;
  panel.addEventListener('toggle',()=>{if(panel.isConnected)adminFolderStates.set(tab,panel.open)});
  panel.innerHTML='<summary>폴더 관리</summary><div class="folder-manager-body"><form class="folder-editor-add" data-folder-add><input name="name" maxlength="60" required placeholder="새 폴더 이름" aria-label="새 폴더 이름"><select name="defaultOpen" aria-label="새 폴더 기본 상태"><option value="open">기본 펼침</option><option value="closed">기본 접힘</option></select><button class="primary" type="submit">＋ 추가</button></form>'+
    (folders.length?'<div class="folder-manager-list">'+folders.map(f=>'<div class="folder-manager-row" data-folder="'+e(f.id)+'"><input aria-label="폴더 이름" maxlength="60" value="'+e(f.name)+'"><select aria-label="기본 상태"><option value="open" '+(f.defaultOpen!==false?'selected':'')+'>기본 펼침</option><option value="closed" '+(f.defaultOpen===false?'selected':'')+'>기본 접힘</option></select><button data-action="rename">저장</button><button data-action="up" aria-label="폴더 위로 이동">↑</button><button data-action="down" aria-label="폴더 아래로 이동">↓</button><button data-action="delete" class="danger">삭제</button></div>').join('')+'</div>':'<p class="sub">원하는 폴더를 만들어 기록을 분류할 수 있어요.</p>')+
    '<div class="folder-unassigned"><label class="info-check"><input type="checkbox" data-unassigned '+(settings.unassignedFolderOpen?.[tab]!==false?'checked':'')+'> 미분류 폴더 기본으로 펼치기</label><button type="button" data-save-unassigned>저장</button></div></div>';
  if(tab==='pairs'){
    panel.querySelector('summary').textContent='세계관 관리';
    const add=panel.querySelector('[data-folder-add]');
    add.elements.name.placeholder='새 세계관 이름';add.elements.name.setAttribute('aria-label','새 세계관 이름');
    panel.querySelectorAll('[data-folder-add] select,.folder-manager-row select,.folder-unassigned').forEach(n=>n.hidden=true);
    panel.querySelectorAll('.folder-manager-row input').forEach(n=>n.setAttribute('aria-label','세계관 이름'));
    panel.querySelectorAll('.folder-manager-row button[aria-label]').forEach(n=>n.setAttribute('aria-label',n.getAttribute('aria-label').replace('폴더','세계관')));
    panel.classList.add('world-manager');
    const hint=panel.querySelector('.sub');if(hint)hint.textContent='세계관을 추가하고 페어를 분류할 수 있어요.';
  }
  content.querySelector('.admin-list').before(panel);
  function save(next,rows=assigned,extra={},message='폴더 설정 수정'){
    return commitPublic({...publicData,settings:{...publicData.settings,[key]:next,...extra},[tab]:rows},message,()=>{show(tab);msg('폴더 설정을 저장했습니다.','good')});
  }
  panel.querySelector('[data-folder-add]').onsubmit=ev=>{
    ev.preventDefault();if(busy)return;const name=ev.target.elements.name.value.trim(),error=RopyOrganize.nameError(name,folders);
    if(error)return msg(error,'error');
    save([...folders,{id:id(),name,defaultOpen:ev.target.elements.defaultOpen.value!=='closed'}]);
  };
  panel.querySelector('[data-save-unassigned]').onclick=()=>{if(!busy)save(folders,assigned,{unassignedFolderOpen:{...settings.unassignedFolderOpen,[tab]:panel.querySelector('[data-unassigned]').checked}})};
  panel.querySelectorAll('button[data-action]').forEach(b=>b.onclick=()=>{
    if(busy)return;const row=b.closest('[data-folder]'),fid=row.dataset.folder,i=folders.findIndex(f=>f.id===fid),action=b.dataset.action;
    if(i<0)return;
    if(action==='rename'){
      const name=row.querySelector('input').value.trim(),error=RopyOrganize.nameError(name,folders,fid);
      if(error)return msg(error,'error');
      return save(folders.map(f=>f.id===fid?{...f,name,defaultOpen:row.querySelector('select').value!=='closed'}:f));
    }
    if(action==='delete'){
      if(!confirm((tab==='pairs'?'세계관을':'폴더를')+' 삭제할까요? 기록은 삭제되지 않고 미분류로 이동합니다.'))return;
      return save(folders.filter(f=>f.id!==fid),assigned.map(p=>p.folderId===fid?{...p,folderId:''}:p));
    }
    const j=i+(action==='up'?-1:1);if(j<0||j>=folders.length)return;
    const next=[...folders];[next[i],next[j]]=[next[j],next[i]];save(next);
  });
}
// ROPSTYPE channel icons are public, independently of any protected post bodies.
function postFolderManager(tab='posts'){
  const isGallery=tab==='images',settings=publicData.settings,entries=getArray(tab),folders=RopyOrganize.folders(settings,entries,tab);
  const panel=document.createElement('details');panel.className='folder-manager feed-folder-manager'+(isGallery?' ropsta-admin-folders':'');panel.dataset.adminFolderManager=tab;panel.open=adminFolderStates.get(tab)===true;
  panel.addEventListener('toggle',()=>{if(panel.isConnected)adminFolderStates.set(tab,panel.open)});
  const imageFields=(f={})=>(isGallery?'<label class="field"><span>전환 아이콘 이름 (선택)</span><input name="switchName" type="text" maxlength="16" value="'+e(f.switchName||'')+'" placeholder="예: S&S"><small>동그란 프로필 아이콘 아래에 표시할 짧은 이름입니다. 비워 두면 기존 페어명을 사용합니다.</small></label>':'')+'<label class="field"><span>'+(isGallery?'프로필 이미지 주소':'페어 아이콘 이미지 주소')+' (선택)</span><input name="iconUrl" type="text" value="'+e(f.iconUrl||'')+'" placeholder="HTTPS 이미지 주소 또는 업로드 경로"></label><label class="field"><span>'+(isGallery?'프로필 이미지 파일':'아이콘 이미지 파일')+' (선택)</span><input name="iconFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif"></label>'+(isGallery?'<div class="ropsta-admin-stats"><label class="field"><span>팔로워</span><input name="followers" type="number" min="0" max="999999999" step="1" value="'+e(f.followers??0)+'" required></label><label class="field"><span>팔로잉</span><input name="following" type="number" min="0" max="999999999" step="1" value="'+e(f.following??0)+'" required></label></div><label class="field"><span>바이오 (소개글)</span><textarea name="bio" rows="4" maxlength="2000" placeholder="프로필 소개글">'+e(f.bio||'')+'</textarea></label>':'');
  const thumb=f=>{const url=RopyPost.imageURL(f.iconUrl);return '<span class="feed-admin-thumb">'+(url?'<img src="'+e(RopyPair.freshUploadURL(url))+'" alt="" referrerpolicy="no-referrer">':e(Array.from(f.name||'글')[0]))+'</span>'};
  panel.innerHTML='<summary>'+(isGallery?'프로필 / 폴더 관리':'페어 아이콘 / 폴더 관리')+'</summary><div class="folder-manager-body"><p class="sub">'+(isGallery?'페어 계정의 프로필 이미지, 팔로워·팔로잉 숫자와 바이오를 설정하세요. 게시물 수는 사진 개수로 자동 계산됩니다.':'페어 이름과 정사각형 아이콘을 등록하세요.')+' 파일은 메타데이터 제거 후 저장하며, 이미지 주소를 비우면 기본 아이콘으로 표시됩니다.</p><form class="feed-folder-form" data-feed-add><label class="field"><span>새 페어명 (폴더 이름)</span><input name="name" maxlength="60" required placeholder="새 페어 이름"></label>'+imageFields()+'<button type="submit" class="primary">＋ 추가</button></form><div class="folder-manager-list">'+folders.map(f=>'<form class="feed-folder-form" data-feed-folder="'+e(f.id)+'"><div class="feed-folder-name-row">'+thumb(f)+'<label class="field"><span>페어명</span><input name="name" maxlength="60" value="'+e(f.name)+'" required></label></div>'+imageFields(f)+'<div class="feed-folder-actions"><button class="primary" type="submit">저장</button><button type="button" data-move="up" aria-label="폴더 위로 이동">↑</button><button type="button" data-move="down" aria-label="폴더 아래로 이동">↓</button><button type="button" data-delete-folder class="danger">삭제</button></div></form>').join('')+'</div></div>';
  content.querySelector('.admin-list').before(panel);
  function save(next,records=entries){return commitPublic({...publicData,settings:{...publicData.settings,[RopyOrganize.keys[tab]]:next},[tab]:records},isGallery?'ROPSTAGRAM 프로필 설정':'ROPSTYPE 페어 아이콘 설정',()=>{show(tab);msg(isGallery?'프로필과 폴더를 저장했습니다.':'페어 아이콘과 폴더를 저장했습니다.','good')})}
  async function submit(form,old){
    if(busy)return;const name=form.elements.name.value.trim(),error=RopyOrganize.nameError(name,folders,old?.id||'');
    if(error)return msg(error,'error');
    let url=form.elements.iconUrl.value.trim();const file=form.elements.iconFile.files[0];
    if(url&&!file&&!RopyPost.imageURL(url))return msg('올바른 HTTPS 이미지 주소 또는 업로드 경로를 입력해 주세요.','error');
    const details=isGallery?{followers:Number(form.elements.followers.value),following:Number(form.elements.following.value),bio:form.elements.bio.value.slice(0,2000),switchName:form.elements.switchName.value.trim().slice(0,16)}:{};
    if(isGallery&&['followers','following'].some(key=>!Number.isSafeInteger(details[key])||details[key]<0||details[key]>999999999))return msg('팔로워와 팔로잉은 0 이상의 정수로 입력해 주세요.','error');
    setBusy(true);
    try{if(file)url=await savePublicImage(file,isGallery?'갤러리 프로필 이미지 업로드':'글 폴더 아이콘 업로드');else url=RopyPost.imageURL(url);form.elements.iconUrl.value=url;form.elements.iconFile.value=''}
    catch(err){msg(err.message||'이미지를 저장하지 못했습니다.','error');return}finally{setBusy(false)}
    const updated={...old,id:old?.id||id(),name,defaultOpen:old?.defaultOpen!==false,iconUrl:url,...details};
    return save(old?folders.map(f=>f.id===old.id?updated:f):[...folders,updated]);
  }
  panel.querySelector('[data-feed-add]').onsubmit=ev=>{ev.preventDefault();submit(ev.target,null)};
  panel.querySelectorAll('[data-feed-folder]').forEach(form=>{
    const i=folders.findIndex(f=>f.id===form.dataset.feedFolder),old=folders[i];
    form.onsubmit=ev=>{ev.preventDefault();submit(form,old)};
    form.querySelector('[data-delete-folder]').onclick=()=>{if(busy||!confirm('폴더를 삭제할까요? '+(isGallery?'이미지는':'글은')+' 삭제되지 않고 미분류로 이동합니다.'))return;save(folders.filter(f=>f.id!==old.id),entries.map(p=>p.folderId===old.id?{...p,folderId:''}:p))};
    form.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{if(busy)return;const j=i+(b.dataset.move==='up'?-1:1);if(j<0||j>=folders.length)return;const next=[...folders];[next[i],next[j]]=[next[j],next[i]];save(next)});
  });
}
function categoryManager(){
  const list=RopyOrganize.categories(publicData.settings,publicData.posts);
  const panel=document.createElement('details');panel.className='folder-manager';
  panel.innerHTML='<summary>카테고리 관리</summary><div class="folder-manager-body"><form class="folder-editor-add" data-category-add><input name="name" maxlength="60" required placeholder="새 카테고리 이름" aria-label="새 카테고리 이름"><button class="primary" type="submit">＋ 추가</button></form><div class="folder-manager-list">'+list.map((name,i)=>'<div class="folder-manager-row" data-category-index="'+i+'"><input aria-label="카테고리 이름" maxlength="60" value="'+e(name)+'"><button data-action="rename">이름 저장</button><button data-action="up" aria-label="카테고리 위로 이동">↑</button><button data-action="down" aria-label="카테고리 아래로 이동">↓</button><button data-action="delete" class="danger">삭제</button></div>').join('')+'</div></div>';
  content.querySelector('.admin-list').before(panel);
  function save(next,posts=publicData.posts){return commitPublic({...publicData,settings:{...publicData.settings,postCategories:next},posts},'글 카테고리 관리',()=>{show('posts');const node=content.querySelectorAll('.folder-manager')[1];if(node)node.open=true;msg('카테고리를 저장했습니다.','good')});}
  panel.querySelector('[data-category-add]').onsubmit=ev=>{ev.preventDefault();if(busy)return;const name=ev.target.elements.name.value.trim(),error=RopyOrganize.categoryError(name,list);if(error)return msg(error,'error');save([...list,name])};
  panel.querySelectorAll('button[data-action]').forEach(b=>b.onclick=()=>{
    if(busy)return;const row=b.closest('[data-category-index]'),i=Number(row.dataset.categoryIndex),old=list[i],action=b.dataset.action;if(old===undefined)return;
    const same=p=>String(p.category||'').trim().normalize('NFKC').toLowerCase()===old.normalize('NFKC').toLowerCase();
    if(action==='rename'){
      const name=row.querySelector('input').value.trim(),error=RopyOrganize.categoryError(name,list,old);if(error)return msg(error,'error');
      return save(list.map((v,j)=>j===i?name:v),publicData.posts.map(p=>same(p)?{...p,category:name}:p));
    }
    if(action==='delete'){if(!confirm('카테고리를 삭제할까요? 기존 글은 삭제되지 않고 카테고리만 미분류로 변경됩니다.'))return;return save(list.filter((v,j)=>j!==i),publicData.posts.map(p=>same(p)?{...p,category:''}:p))}
    const j=i+(action==='up'?-1:1);if(j<0||j>=list.length)return;const next=[...list];[next[i],next[j]]=[next[j],next[i]];save(next);
  });
}
function folderEditorFields(folders,selected,type=''){
  const label=type==='pairs'?'세계관':'폴더';
  return options(label,'folderId',[['','미분류'],...folders.map(f=>[f.id,f.name])],selected)+
    '<div class="folder-editor-add"><input data-new-folder type="text" maxlength="60" placeholder="새 '+label+' 이름" aria-label="새 '+label+' 이름"><button data-add-folder type="button">＋ '+label+' 추가</button></div><small class="folder-help">새 '+label+'은 기록을 저장할 때 함께 추가됩니다.</small>';
}
function bindFolderEditor(form,folders){
  const input=form.querySelector('[data-new-folder]'),add=form.querySelector('[data-add-folder]');
  add.onclick=()=>{
    const name=input.value.trim(),error=RopyOrganize.nameError(name,folders);if(error)return msg(error,'error');
    const folder={id:id(),name,defaultOpen:true};folders.push(folder);
    const option=document.createElement('option');option.value=folder.id;option.textContent=folder.name;
    form.elements.folderId.append(option);form.elements.folderId.value=folder.id;input.value='';msg();
  };
  input.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();add.click()}});
}
