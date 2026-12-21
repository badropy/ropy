'use strict';
// Shared folder manager, used by all three sections.
// Keep each admin panel's state in this page only; never write it to public settings.
const adminFolderStates=new Map();
function rememberAdminFolderState(){
  const panel=content.querySelector('details[data-admin-folder-manager]');
  if(panel)adminFolderStates.set(panel.dataset.adminFolderManager,panel.open);
}
function folderManager(tab){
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
