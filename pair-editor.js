'use strict';
// Pair editing has independent pending files and ordered, optional profile blocks.
function pairEditor(item){
  const x=item||{},p=RopyPair.normalize(x),pairId=x.id||id(),editing=Boolean(item);
  const folders=RopyOrganize.folders(publicData.settings,publicData.pairs,'pairs'),theme=RopyPair.color(publicData.settings.theme)||'#787fb6';
  function colorControl(key,value){
    return '<div class="pair-color-control">'+field('위키 제목 색상',key,'color',value||theme)+'<label class="info-check"><input type="checkbox" name="'+key+'Default" '+(value?'':'checked')+'> 홈페이지 기본색 사용</label></div>';
  }
  function promptFields(suffix){
    return '<details class="pair-prompt-editor"><summary>Prompt copy 설정</summary><p class="pair-prompt-notice">입력한 프롬프트는 홈페이지에 공개돼요. 이미지에서 숨겨진 프롬프트를 가져오지 않습니다.</p>'+field('외관 (Character)','promptAppearance'+suffix,'textarea',p['promptAppearance'+suffix])+field('의상 (Costume)','promptCostume'+suffix,'textarea',p['promptCostume'+suffix])+'</details>';
  }
  content.innerHTML='<div class="admin-toolbar"><h2>페어 '+(editing?'수정':'등록')+'</h2><button id="pairBack" type="button">목록으로</button></div><form id="pairForm">'+
    field('페어 이름','name','text',p.name,true)+
    folderEditorFields(folders,RopyOrganize.selected(x,publicData.settings,folders,'pairs'),'pairs')+
    '<section class="pair-builder-section"><h3>공통 프로필</h3><div id="pairCommonRows"></div><div id="pairCoverFolds"></div></section>'+
    '<div class="pair-builder-characters"><section class="pair-builder-section"><h3>캐릭터 A</h3>'+field('한글 이름','charKoA','text',RopyPair.profileNames(p.charKoA,p.charA,p.rowsA).ko)+field('외국어 이름','charA','text',RopyPair.profileNames(p.charKoA,p.charA,p.rowsA).foreign)+colorControl('colorA',p.colorA)+'<div id="pairImageA"></div><div id="pairFoldsA"></div><div id="pairRowsA"></div>'+promptFields('A')+'</section>'+
    '<section class="pair-builder-section"><h3>캐릭터 B</h3>'+field('한글 이름','charKoB','text',RopyPair.profileNames(p.charKoB,p.charB,p.rowsB).ko)+field('외국어 이름','charB','text',RopyPair.profileNames(p.charKoB,p.charB,p.rowsB).foreign)+colorControl('colorB',p.colorB)+'<div id="pairImageB"></div><div id="pairFoldsB"></div><div id="pairRowsB"></div>'+promptFields('B')+'</section></div>'+
    field('기념일','anniversary','date',p.anniversary)+field('메모','relation','textarea',p.relation)+field('태그 (쉼표 구분)','tags','text',p.tags.join(', '))+
    '<div class="editor-actions"><button id="pairCancel" type="button">취소</button><button id="pairPreview" type="button">미리보기</button><button class="primary" type="submit">저장</button></div></form>'+
    '<section id="pairPreviewPanel" class="pair-preview-panel" hidden><div class="admin-toolbar"><h3>페어 미리보기</h3><button id="pairPreviewClose" type="button">닫기</button></div><div id="pairPreviewContent"></div></section>';
  const form=$('#pairForm'),panel=$('#pairPreviewPanel'),previewContent=$('#pairPreviewContent');
  const mediaMap=new Map();let previewTimer=0;
  bindFolderEditor(form,folders);
  bindTagPicker(form,'pairs');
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
      const record={file};pending=record;localPreview='';status.textContent='메타데이터 제거 중…';
      record.cleaned=RopyImage.prepare(file).then(cleaned=>{if(pending===record){localPreview=cleaned.dataURL;status.textContent='메타데이터 제거 완료 · 저장 시 업로드';changePreview()}return cleaned}).catch(err=>{record.error=err.message;if(pending===record){status.textContent=err.message;changePreview()}return null});
    });
    const control={root,value(preview=false){return preview&&localPreview?localPreview:address.input.value.trim()},
      validate(){if(pending?.error)throw Error(pending.error);if(!pending&&address.input.value.trim()&&!RopyPair.imageURL(address.input.value))throw Error(label+' 주소를 확인해 주세요. https:// 주소 또는 업로드된 파일 경로를 입력할 수 있어요.')},
      async upload(){
        if(!pending)return;
        const record=pending,cleaned=await record.cleaned;if(!cleaned)throw Error(record.error||'이미지 메타데이터를 제거하지 못했어요.');
        // Preserve the pending selection after a failed upload so save can be retried.
        const path=record.path||(record.path='uploads/'+id()+'.'+cleaned.ext);
        try{await putFile(pub,path,cleaned.base64,'','페어 이미지 업로드',true)}
        catch(err){
          // A failed request might still have uploaded the file; do not overwrite an existing path on retry.
          record.path='';throw err
        }
        address.input.value=path;pending=null;chooser.value='';status.textContent='메타데이터 제거 및 업로드 완료 · 페어 저장 대기';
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
  const imageA=mediaControl('A 이미지',p.imageA),imageB=mediaControl('B 이미지',p.imageB);
  $('#pairImageA').append(imageA.root);$('#pairImageB').append(imageB.root);
  const coverFolds=collection($('#pairCoverFolds'),'공통 접기 영역','＋ 접기 추가',p.coverToggles,foldBlock);
  const foldsA=collection($('#pairFoldsA'),'이미지 아래 접기 영역','＋ 접기 추가',p.togglesA,foldBlock);
  const foldsB=collection($('#pairFoldsB'),'이미지 아래 접기 영역','＋ 접기 추가',p.togglesB,foldBlock);
  const commonRows=collection($('#pairCommonRows'),'페어 공통 표','＋ 항목 추가',p.commonRows,profileBlock);
  const rowsA=collection($('#pairRowsA'),'프로필 표','＋ 항목 추가',p.rowsA,profileBlock);
  const rowsB=collection($('#pairRowsB'),'프로필 표','＋ 항목 추가',p.rowsB,profileBlock);
  function draft(preview=false){
    const v=name=>form.elements[name].value;
    return {id:pairId,name:v('name').trim(),charA:v('charA').trim(),charKoA:v('charKoA').trim(),charB:v('charB').trim(),charKoB:v('charKoB').trim(),cover:p.cover,imageA:imageA.value(preview),imageB:imageB.value(preview),
      commonRows:commonRows.read(preview).filter(r=>r.label||r.value.trim()),rowsA:rowsA.read(preview).filter(r=>r.label||r.value.trim()),rowsB:rowsB.read(preview).filter(r=>r.label||r.value.trim()),
      coverToggles:coverFolds.read(preview).filter(t=>t.body.trim()||t.image),togglesA:foldsA.read(preview).filter(t=>t.body.trim()||t.image),togglesB:foldsB.read(preview).filter(t=>t.body.trim()||t.image),
      promptAppearanceA:v('promptAppearanceA'),promptCostumeA:v('promptCostumeA'),promptAppearanceB:v('promptAppearanceB'),promptCostumeB:v('promptCostumeB'),
      folderId:v('folderId'),colorA:form.elements.colorADefault.checked?'':RopyPair.color(v('colorA')),colorB:form.elements.colorBDefault.checked?'':RopyPair.color(v('colorB')),anniversary:v('anniversary'),relation:v('relation'),tags:v('tags').split(',').map(s=>s.trim()).filter(Boolean)};
  }
  function renderPreview(){
    if(panel.hidden||!panel.isConnected)return;
    const previous=Array.from(previewContent.querySelectorAll('details')).map(d=>d.open);
    const row=draft(true);
    const group={id:row.folderId,name:folders.find(f=>f.id===row.folderId)?.name||'미분류',entries:[...RopyOrganize.assign(publicData.settings,publicData.pairs,folders,'pairs').filter(p=>p.id!==row.id&&(p.folderId||'')===row.folderId),row]};
    previewContent.innerHTML='<section class="pair-preview-page">'+RopyPair.worldList(group,publicData.settings,{currentId:row.id,preview:true})+RopyPair.render(row,{preview:true})+'</section>';
    RopyPair.applyColors(previewContent,theme);RopyPair.bindCopies(previewContent);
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
    const existing=RopyOrganize.assign(publicData.settings,publicData.pairs,RopyOrganize.folders(publicData.settings,publicData.pairs,'pairs'),'pairs');
    const next=editing?existing.map(v=>v.id===x.id?row:v):[...existing,row];
    await commitPublic({...publicData,settings:{...publicData.settings,pairFolders:folders},pairs:next},'페어 저장',()=>{show('pairs');msg('페어를 저장했습니다. 배포 완료 후 홈페이지에 표시됩니다.','good')});
  };
}

