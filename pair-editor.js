'use strict';
// Pair editing has independent pending files and ordered, optional profile blocks.
function pairEditor(item){
  const x=item||{},p=RopyPair.normalize(x),pairId=x.id||id(),editing=Boolean(item);
  const folders=RopyPair.folders(publicData.settings,publicData.pairs),theme=RopyPair.color(publicData.settings.theme)||'#787fb6';
  function colorControl(key,value){
    return '<div class="pair-color-control">'+field('위키 제목 색상',key,'color',value||theme)+'<label class="info-check"><input type="checkbox" name="'+key+'Default" '+(value?'':'checked')+'> 홈페이지 기본색 사용</label></div>';
  }
  content.innerHTML='<div class="admin-toolbar"><h2>페어 '+(editing?'수정':'등록')+'</h2><button id="pairBack" type="button">목록으로</button></div><form id="pairForm">'+
    field('페어 이름','name','text',p.name,true)+
    options('폴더','folderId',[['','미분류'],...folders.map(f=>[f.id,f.name])],RopyPair.folderId(x,publicData.settings,folders))+
    '<div class="folder-editor-add"><input id="newPairFolder" type="text" maxlength="60" placeholder="새 폴더 이름" aria-label="새 폴더 이름"><button id="addPairFolder" type="button">＋ 폴더 추가</button></div><small class="folder-help">새 폴더는 페어를 저장할 때 함께 추가됩니다.</small>'+
    '<section class="pair-builder-section"><h3>대표 이미지</h3><div id="pairCoverControl"></div><div id="pairCoverFolds"></div><div id="pairCommonRows"></div></section>'+
    '<div class="pair-builder-characters"><section class="pair-builder-section"><h3>캐릭터 A</h3>'+field('이름','charA','text',p.charA)+colorControl('colorA',p.colorA)+'<div id="pairImageA"></div><div id="pairFoldsA"></div><div id="pairRowsA"></div></section>'+
    '<section class="pair-builder-section"><h3>캐릭터 B</h3>'+field('이름','charB','text',p.charB)+colorControl('colorB',p.colorB)+'<div id="pairImageB"></div><div id="pairFoldsB"></div><div id="pairRowsB"></div></section></div>'+
    field('기념일','anniversary','date',p.anniversary)+field('관계성','relation','textarea',p.relation)+field('태그 (쉼표 구분)','tags','text',p.tags.join(', '))+
    '<div class="editor-actions"><button id="pairCancel" type="button">취소</button><button id="pairPreview" type="button">미리보기</button><button class="primary" type="submit">저장</button></div></form>'+
    '<section id="pairPreviewPanel" class="pair-preview-panel" hidden><div class="admin-toolbar"><h3>페어 미리보기</h3><button id="pairPreviewClose" type="button">닫기</button></div><div id="pairPreviewContent"></div></section>';
  const form=$('#pairForm'),panel=$('#pairPreviewPanel'),previewContent=$('#pairPreviewContent');
  const mediaMap=new Map();let previewTimer=0;
  $('#addPairFolder').onclick=()=>{
    const input=$('#newPairFolder'),name=input.value.trim(),error=pairFolderNameError(name,folders);
    if(error)return msg(error,'error');
    const folder={id:id(),name};folders.push(folder);
    const option=document.createElement('option');option.value=folder.id;option.textContent=folder.name;
    form.elements.folderId.append(option);form.elements.folderId.value=folder.id;input.value='';msg();
  };
  $('#newPairFolder').addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();$('#addPairFolder').click()}});
  for(const key of ['colorA','colorB']){
    const picker=form.elements[key],fallback=form.elements[key+'Default'];
    picker.addEventListener('input',()=>{fallback.checked=false;changePreview()});
    fallback.addEventListener('change',()=>{if(fallback.checked)picker.value=theme;changePreview()});
  }
  const el=(tag,cls)=>{const node=document.createElement(tag);if(cls)node.className=cls;return node};
  const button=(label,handler,title='')=>{const b=el('button');b.type='button';b.textContent=label;if(title)b.setAttribute('aria-label',title);b.addEventListener('click',handler);return b};
  function fieldNode(label,value='',multiline=false,placeholder=''){
    const wrap=el('label','field'),caption=el('span'),input=el(multiline?'textarea':'input');caption.textContent=label;if(!multiline)input.type='text';input.value=value;input.placeholder=placeholder;wrap.append(caption,input);return {wrap,input};
  }
  function changePreview(){if(panel.hidden)return;clearTimeout(previewTimer);previewTimer=setTimeout(renderPreview,90)}
  const fileTypes={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif','image/avif':'avif'};
  function mediaControl(label,value=''){
    const root=el('div','pair-media-control'),address=fieldNode(label+' URL',value,false,'https:// 또는 업로드 경로');
    const uploadRow=el('div','upload-row'),chooser=el('input'),status=el('small','pair-media-status');
    chooser.type='file';chooser.accept=Object.keys(fileTypes).join(',');chooser.setAttribute('aria-label',label+' 파일 선택');
    let pending=null,localPreview='';
    const reset=()=>{pending=null;localPreview='';chooser.value='';status.textContent='';};
    const remove=button('이미지 비우기',()=>{reset();address.input.value='';changePreview()});
    uploadRow.append(chooser,remove);root.append(address.wrap,uploadRow,status);
    address.input.addEventListener('input',()=>{reset();changePreview()});
    chooser.addEventListener('change',()=>{
      const file=chooser.files[0];if(!file){reset();changePreview();return}
      if(!fileTypes[file.type]||file.size>6*1024*1024){reset();status.textContent='PNG, JPG, WEBP, GIF, AVIF 이미지(6MB 이하)를 선택해 주세요.';changePreview();return}
      const record={file};pending=record;localPreview='';status.textContent=file.name+' · 저장 시 업로드';
      const reader=new FileReader();
      reader.onload=()=>{if(pending!==record)return;localPreview=String(reader.result||'');changePreview()};
      reader.onerror=()=>{if(pending!==record)return;reset();status.textContent='이미지를 읽지 못했어요.';changePreview()};
      reader.readAsDataURL(file);
    });
    const control={root,value(preview=false){return preview&&localPreview?localPreview:address.input.value.trim()},
      validate(){if(!pending&&address.input.value.trim()&&!RopyPair.imageURL(address.input.value))throw Error(label+' 주소를 확인해 주세요. https:// 주소 또는 업로드된 파일 경로를 입력할 수 있어요.')},
      async upload(){
        if(!pending)return;
        const record=pending,file=record.file;
        const bytes=new Uint8Array(await file.arrayBuffer());let chars='';for(let i=0;i<bytes.length;i+=16384)chars+=String.fromCharCode(...bytes.subarray(i,i+16384));
        // Preserve the pending selection after a failed upload so save can be retried.
        const path=record.path||(record.path='uploads/'+id()+'.'+fileTypes[file.type]);
        try{await putFile(pub,path,btoa(chars),'','페어 이미지 업로드',true)}
        catch(err){
          // A failed request might still have uploaded the file; do not overwrite an existing path on retry.
          record.path='';throw err
        }
        address.input.value=path;pending=null;chooser.value='';status.textContent='업로드 완료 · 페어 저장 대기';
      }};
    mediaMap.set(root,control);return control;
  }
  // List reordering follows the actual DOM order, including multiple independent fold sections.
  function collection(target,title,addLabel,initial,makeBlock){
    const root=el('div','pair-builder-collection'),head=el('div','pair-builder-list-head'),heading=el('h4');heading.textContent=title;
    const list=el('div','pair-builder-list'),readers=new Map();
    const add=button(addLabel,()=>{append({});changePreview()});
    head.append(heading,add);root.append(head,list);target.append(root);
    function append(value){
      const block=makeBlock(value),actions=el('div','pair-block-actions');
      actions.append(
        button('↑',()=>{if(block.root.previousElementSibling)list.insertBefore(block.root,block.root.previousElementSibling);changePreview()},'위로 이동'),
        button('↓',()=>{if(block.root.nextElementSibling)list.insertBefore(block.root.nextElementSibling,block.root);changePreview()},'아래로 이동'),
        button('삭제',()=>{readers.delete(block.root);block.root.remove();changePreview()},'이 항목 삭제')
      );
      block.root.append(actions);readers.set(block.root,block.read);list.append(block.root);
    }
    initial.forEach(append);
    return {read(preview=false){return Array.from(list.children).map(block=>readers.get(block)(preview))}};
  }
  function profileBlock(value){
    const root=el('div','pair-builder-row'),inputs=el('div','pair-row-inputs'),
      label=fieldNode('항목명',value.label||'',false,'예: 본명'),val=fieldNode('내용',value.value||'',true,'예: 24세');
    inputs.append(label.wrap,val.wrap);root.append(inputs);
    return {root,read:()=>({label:label.input.value.trim(),value:val.input.value})};
  }
  function foldBlock(value){
    const root=el('div','pair-builder-fold'),title=fieldNode('접기 제목',value.title||'',false,'예: 다른 모습'),body=fieldNode('내용 (선택)',value.body||'',true,'텍스트를 입력하거나 아래에 이미지를 추가할 수 있어요.');
    const image=mediaControl('접기 영역 이미지 (선택)',value.image||'');
    const openLabel=el('label','info-check'),open=el('input');open.type='checkbox';open.checked=Boolean(value.open);openLabel.append(open,document.createTextNode(' 기본으로 펼쳐 두기'));
    root.append(title.wrap,body.wrap,image.root,openLabel);
    return {root,read:preview=>({title:title.input.value.trim()||'더 보기',body:body.input.value,image:image.value(preview),open:open.checked})};
  }
  const cover=mediaControl('대표 이미지',p.cover),imageA=mediaControl('A 이미지',p.imageA),imageB=mediaControl('B 이미지',p.imageB);
  $('#pairCoverControl').append(cover.root);$('#pairImageA').append(imageA.root);$('#pairImageB').append(imageB.root);
  const coverFolds=collection($('#pairCoverFolds'),'대표 이미지 아래 접기 영역','＋ 접기 추가',p.coverToggles,foldBlock);
  const foldsA=collection($('#pairFoldsA'),'이미지 아래 접기 영역','＋ 접기 추가',p.togglesA,foldBlock);
  const foldsB=collection($('#pairFoldsB'),'이미지 아래 접기 영역','＋ 접기 추가',p.togglesB,foldBlock);
  const commonRows=collection($('#pairCommonRows'),'페어 공통 표','＋ 항목 추가',p.commonRows,profileBlock);
  const rowsA=collection($('#pairRowsA'),'프로필 표','＋ 항목 추가',p.rowsA,profileBlock);
  const rowsB=collection($('#pairRowsB'),'프로필 표','＋ 항목 추가',p.rowsB,profileBlock);
  function draft(preview=false){
    const v=name=>form.elements[name].value;
    return {id:pairId,name:v('name').trim(),charA:v('charA').trim(),charB:v('charB').trim(),cover:cover.value(preview),imageA:imageA.value(preview),imageB:imageB.value(preview),
      commonRows:commonRows.read(preview).filter(r=>r.label||r.value.trim()),rowsA:rowsA.read(preview).filter(r=>r.label||r.value.trim()),rowsB:rowsB.read(preview).filter(r=>r.label||r.value.trim()),
      coverToggles:coverFolds.read(preview).filter(t=>t.body.trim()||t.image),togglesA:foldsA.read(preview).filter(t=>t.body.trim()||t.image),togglesB:foldsB.read(preview).filter(t=>t.body.trim()||t.image),
      folderId:v('folderId'),colorA:form.elements.colorADefault.checked?'':RopyPair.color(v('colorA')),colorB:form.elements.colorBDefault.checked?'':RopyPair.color(v('colorB')),anniversary:v('anniversary'),relation:v('relation'),tags:v('tags').split(',').map(s=>s.trim()).filter(Boolean)};
  }
  function renderPreview(){
    if(panel.hidden||!panel.isConnected)return;
    const previous=Array.from(previewContent.querySelectorAll('details')).map(d=>d.open);
    const row=draft(true);
    previewContent.innerHTML='<section class="pair-preview-page"><div class="page-head"><div><div class="eyebrow">Pair Wiki</div><h1>'+e(row.name||'페어 이름')+'</h1><p class="sub">'+e([row.charA,row.charB].filter(Boolean).join(' × '))+'</p></div></div>'+RopyPair.render(row,{preview:true})+'</section>';
    RopyPair.applyColors(previewContent,theme);
    previewContent.querySelectorAll('details').forEach((d,i)=>{if(i<previous.length)d.open=previous[i]});
  }
  form.addEventListener('input',changePreview);form.addEventListener('change',changePreview);
  $('#pairPreview').onclick=()=>{panel.hidden=false;renderPreview();panel.scrollIntoView({block:'start',behavior:'smooth'})};
  $('#pairPreviewClose').onclick=()=>{panel.hidden=true};
  const close=()=>{if(busy)return;if(confirm('현재 편집을 종료할까요? 저장하지 않은 변경 사항은 사라집니다.'))show('pairs')};
  $('#pairBack').onclick=close;$('#pairCancel').onclick=close;
  form.onsubmit=async ev=>{
    ev.preventDefault();if(busy)return;
    const active=Array.from(form.querySelectorAll('.pair-media-control')).map(n=>mediaMap.get(n));
    try{
      const initial=draft(false);if(!initial.name)throw Error('페어 이름을 입력해 주세요.');
      if([...initial.commonRows,...initial.rowsA,...initial.rowsB].some(r=>!r.label))throw Error('내용이 있는 프로필 칸의 항목명을 입력해 주세요.');
      active.forEach(m=>m.validate());
    }catch(err){msg(err.message,'error');return}
    const inputs=Array.from(form.querySelectorAll('input,textarea,select'));
    setBusy(true);inputs.forEach(n=>n.disabled=true);msg('선택한 이미지를 저장하는 중…');
    try{for(const m of active)await m.upload()}
    catch(err){msg('이미지 저장 실패: '+err.message,'error');return}
    finally{inputs.forEach(n=>n.disabled=false);setBusy(false)}
    const row={...x,...draft(false)};
    const existing=pairFolderAssignedPairs(RopyPair.folders(publicData.settings,publicData.pairs));
    const next=editing?existing.map(v=>v.id===x.id?row:v):[...existing,row];
    await commitPublic({...publicData,settings:{...publicData.settings,pairFolders:folders},pairs:next},'페어 저장',()=>{show('pairs');msg('페어를 저장했습니다. 배포 완료 후 홈페이지에 표시됩니다.','good')});
  };
}

function pairFolderNameError(name,folders,except=''){
  if(!name||name.length>60)return '폴더 이름을 1~60자로 입력해 주세요.';
  const key=name.normalize('NFKC').toLowerCase();
  if(key==='미분류'||folders.some(f=>f.id!==except&&f.name.normalize('NFKC').toLowerCase()===key))return '이미 사용 중인 폴더 이름이에요.';
  return '';
}
function pairFolderLabel(p){
  const folders=RopyPair.folders(publicData.settings,publicData.pairs);
  return folders.find(f=>f.id===RopyPair.folderId(p,publicData.settings,folders))?.name||'미분류';
}
function pairFolderAssignedPairs(folders){
  if(Array.isArray(publicData.settings.pairFolders))return publicData.pairs;
  return publicData.pairs.map(p=>({...p,folderId:RopyPair.folderId(p,publicData.settings,folders)}));
}
function pairFolderManager(){
  const folders=RopyPair.folders(publicData.settings,publicData.pairs),assigned=pairFolderAssignedPairs(folders);
  const panel=document.createElement('details');panel.className='folder-manager';panel.open=true;
  panel.innerHTML='<summary>폴더 관리</summary><div class="folder-manager-body"><form id="folderAddForm" class="folder-editor-add"><input name="name" maxlength="60" required placeholder="새 폴더 이름 (예: FRONTLINE)" aria-label="새 폴더 이름"><button class="primary" type="submit">＋ 추가</button></form>'+
    (folders.length?'<div class="folder-manager-list">'+folders.map(f=>'<div class="folder-manager-row" data-folder="'+e(f.id)+'"><input aria-label="폴더 이름" maxlength="60" value="'+e(f.name)+'"><button data-action="rename">이름 저장</button><button data-action="up" aria-label="폴더 위로 이동">↑</button><button data-action="down" aria-label="폴더 아래로 이동">↓</button><button data-action="delete" class="danger">삭제</button></div>').join('')+'</div>':'<p class="sub">원하는 폴더를 만들어 페어를 분류할 수 있어요.</p>')+'</div>';
  content.querySelector('.admin-list').before(panel);
  async function save(next,pairs=assigned,message='폴더 수정'){
    await commitPublic({...publicData,settings:{...publicData.settings,pairFolders:next},pairs},message,()=>{show('pairs');msg('폴더를 저장했습니다.','good')});
  }
  panel.querySelector('#folderAddForm').onsubmit=ev=>{
    ev.preventDefault();if(busy)return;
    const name=ev.target.elements.name.value.trim(),error=pairFolderNameError(name,folders);
    if(error)return msg(error,'error');
    save([...folders,{id:id(),name}] ,assigned,'페어 폴더 추가');
  };
  panel.querySelectorAll('button[data-action]').forEach(b=>b.onclick=()=>{
    if(busy)return;const row=b.closest('[data-folder]'),key=row.dataset.folder,i=folders.findIndex(f=>f.id===key),action=b.dataset.action;
    if(i<0)return;
    if(action==='rename'){
      const name=row.querySelector('input').value.trim(),error=pairFolderNameError(name,folders,key);
      if(error)return msg(error,'error');if(name===folders[i].name)return;
      return save(folders.map(f=>f.id===key?{...f,name}:f) ,assigned,'페어 폴더 이름 수정');
    }
    if(action==='delete'){
      if(!confirm('폴더를 삭제할까요? 페어는 삭제되지 않고 미분류로 이동합니다.'))return;
      return save(folders.filter(f=>f.id!==key),assigned.map(p=>p.folderId===key?{...p,folderId:''}:p),'페어 폴더 삭제');
    }
    const j=i+(action==='up'?-1:1);if(j<0||j>=folders.length)return;
    const next=[...folders];[next[i],next[j]]=[next[j],next[i]];save(next ,assigned,'페어 폴더 순서 수정');
  });
}
