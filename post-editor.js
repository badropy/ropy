'use strict';
// Editing is local until Save. In protected mode local images stay inside the encrypted body.
function postRichEditor(root,body,format,mode){
  const el=(tag,cls,text)=>{let n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const toolbar=el('div','info-format-toolbar post-toolbar'),edit=el('div','info-editable post-rich-edit');
  toolbar.setAttribute('role','toolbar');toolbar.setAttribute('aria-label','본문 편집 도구');
  edit.contentEditable='true';edit.spellcheck=false;edit.setAttribute('role','textbox');edit.setAttribute('aria-label','본문');edit.setAttribute('aria-multiline','true');edit.dataset.placeholder='내용을 입력하세요…';
  edit.append(RopyPost.clean(format==='html'?body:RopyPost.plainHTML(body),{allowData:true,editing:true}));
  let saved=null,reading=false,activeFontSize='';
  const remember=()=>{const s=window.getSelection();if(s?.rangeCount&&edit.contains(s.getRangeAt(0).commonAncestorContainer))saved=s.getRangeAt(0).cloneRange()};
  const restore=()=>{edit.focus();const s=window.getSelection();if(saved&&edit.contains(saved.commonAncestorContainer)){s.removeAllRanges();s.addRange(saved)}else if(s){const range=document.createRange();range.selectNodeContents(edit);range.collapse(false);s.removeAllRanges();s.addRange(range)}};
  const changed=()=>{remember();edit.dispatchEvent(new Event('input',{bubbles:true}))};
  const cmd=(action,value=null)=>{if(busy)return;restore();document.execCommand(action,false,value);changed()};
  function button(label,action,aria=label){const b=el('button','',label);b.type='button';b.title=aria;b.setAttribute('aria-label',aria);b.addEventListener('mousedown',ev=>{remember();ev.preventDefault()});b.addEventListener('click',action);return b}
  function select(label,values,action){const s=el('select');s.setAttribute('aria-label',label);s.title=label;const placeholder=el('option','',label);placeholder.value='';s.append(placeholder);for(const [value,text] of values){const o=el('option','',text);o.value=value;s.append(o)}s.addEventListener('pointerdown',remember);s.addEventListener('change',()=>{if(s.value)cmd(action,s.value);s.value=''});return s}
  function colorPicker(label,action,value){const wrap=el('label','info-color-label',label),picker=el('input');picker.type='color';picker.value=value;picker.setAttribute('aria-label',label);picker.addEventListener('pointerdown',remember);picker.addEventListener('change',()=>cmd(action,picker.value));wrap.append(picker);return wrap}
  // The native editing command maintains the selected range, including multiple paragraphs.
  // Convert its temporary largest-size marker into the exact requested pixel size.
  function convertFontMarkers(){
    if(!activeFontSize)return;
    for(const node of edit.querySelectorAll('font[size="7"]')){
      node.style.fontSize=activeFontSize;node.removeAttribute('size');
    }
    for(const node of edit.querySelectorAll('[style]')){
      if(['xxx-large','-webkit-xxx-large'].includes(node.style.fontSize))node.style.fontSize=activeFontSize;
    }
  }
  function applyFontSize(raw){
    if(busy)return;
    const size=RopyPost.fontSize(String(raw).trim()+'px');
    if(!size){msg('글자 크기는 6~200 사이의 숫자로 입력해 주세요.','error');return}
    activeFontSize=size;restore();
    document.execCommand('styleWithCSS',false,false);
    document.execCommand('fontSize',false,'7');
    convertFontMarkers();changed();
    return size;
  }
  function fontSizeControl(){
    const group=el('div','post-font-control'),preset=el('select'),input=el('input');
    preset.title='글자 크기 선택';preset.setAttribute('aria-label','글자 크기 선택');
    const placeholder=el('option','','글자 크기');placeholder.value='';preset.append(placeholder);
    for(const n of RopyPost.fontPresets){const o=el('option','',String(n));o.value=String(n);preset.append(o)}
    input.type='number';input.min='6';input.max='200';input.step='any';input.inputMode='decimal';input.placeholder='px';input.title='글자 크기 직접 입력 (px)';input.setAttribute('aria-label','글자 크기 직접 입력 (px)');
    for(const control of [preset,input])control.addEventListener('pointerdown',remember);
    const apply=()=>{const size=applyFontSize(input.value);if(size){input.value=Number.parseFloat(size);preset.value=RopyPost.fontPresets.includes(Number(input.value))?input.value:''}};
    preset.addEventListener('change',()=>{if(preset.value){input.value=preset.value;apply()}});
    input.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();apply()}});
    group.append(preset,input,button('적용',apply,'글자 크기 적용'));return group;
  }
  toolbar.append(select('문단',[['p','본문'],['h2','제목 1'],['h3','제목 2'],['h4','제목 3'],['blockquote','인용'],['pre','코드']],'formatBlock'),fontSizeControl());
  for(const [text,action,aria] of [['B','bold','굵게'],['I','italic','기울임'],['U','underline','밑줄'],['S','strikeThrough','취소선']]){const b=button(text,()=>cmd(action),aria);b.className='format-'+action;toolbar.append(b)}
  toolbar.append(colorPicker('글자색','foreColor','#787fb6'),colorPicker('배경색','hiliteColor','#fff0a8'));
  toolbar.append((()=>{const s=el('select');s.title='정렬';s.setAttribute('aria-label','정렬');for(const [value,label] of [['','정렬'],['justifyLeft','왼쪽'],['justifyCenter','가운데'],['justifyRight','오른쪽'],['justifyFull','양쪽']]){const o=el('option','',label);o.value=value;s.append(o)}s.addEventListener('pointerdown',remember);s.addEventListener('change',()=>{if(s.value)cmd(s.value);s.value=''});return s})());
  toolbar.append(button('• 목록',()=>cmd('insertUnorderedList'),'번호 없는 목록'),button('1. 목록',()=>cmd('insertOrderedList'),'번호 목록'),button('구분선',()=>cmd('insertHorizontalRule')));
  function insertNode(node){restore();const s=window.getSelection();if(!s?.rangeCount)return;const range=s.getRangeAt(0);range.deleteContents();range.insertNode(node);range.setStartAfter(node);range.collapse(true);s.removeAllRanges();s.addRange(range);changed()}
  function insertImage(url,alt='본문 이미지'){const image=el('img');image.setAttribute('src',url);image.alt=alt;image.referrerPolicy='no-referrer';insertNode(image)}
  toolbar.append(button('링크',()=>{if(busy)return;const raw=prompt('연결할 주소를 입력하세요. (https://…)');if(raw===null)return;const url=RopyPost.webURL(raw);if(!url)return msg('올바른 링크 주소를 입력해 주세요.','error');restore();const sel=window.getSelection();if(sel?.toString())cmd('createLink',url);else{const a=el('a','',url);a.href=url;insertNode(a)}},'링크 삽입'));
  const file=el('input');file.type='file';file.accept='image/png,image/jpeg,image/webp,image/gif,image/avif';file.hidden=true;
  toolbar.append(button('이미지 업로드',()=>{if(!busy)file.click()},'파일에서 이미지 삽입'),button('이미지 주소',()=>{if(busy)return;const raw=prompt('이미지 HTTPS 주소를 입력하세요. 보호글의 외부 이미지는 주소를 아는 사람도 확인할 수 있어요.');if(raw===null)return;const u=RopyPost.imageURL(raw);if(!u)return msg('올바른 HTTPS 이미지 주소를 입력해 주세요.','error');insertImage(u)},'이미지 URL 삽입'));
  toolbar.append(button('↶',()=>cmd('undo'),'실행 취소'),button('↷',()=>cmd('redo'),'다시 실행'),button('서식 지우기',()=>cmd('removeFormat')));
  const save=button('저장',()=>{if(!busy)root.closest('form').requestSubmit()},'글 저장');save.className='primary post-toolbar-save';
  const toolbarStatus=el('div','post-toolbar-status admin-status');toolbarStatus.id='postToolbarStatus';toolbarStatus.hidden=true;toolbarStatus.setAttribute('role','status');
  toolbar.append(save,toolbarStatus);
  file.addEventListener('change',async()=>{
    const chosen=file.files[0];file.value='';if(!chosen||reading||busy)return;
    if(!['image/png','image/jpeg','image/webp','image/gif','image/avif'].includes(chosen.type))return msg('지원되는 이미지 파일을 선택해 주세요.','error');
    if(chosen.size>6*1024*1024)return msg('이미지는 6MB 이하로 선택해 주세요.','error');
    reading=true;msg('이미지 메타데이터 제거 중…');
    try{const cleaned=await RopyImage.prepare(chosen);if(mode()!=='public'&&cleaned.bytes>250*1024)throw Error('보호글에 직접 삽입할 이미지는 250KB 이하로 줄여 주세요.');if(edit.isConnected){insertImage(cleaned.dataURL,'본문 이미지');msg('이미지 메타데이터 제거 완료.','good')}}catch(err){if(edit.isConnected)msg(err.message||'이미지 파일을 처리하지 못했어요.','error')}finally{reading=false}
  });
  edit.addEventListener('input',convertFontMarkers);
  for(const evt of ['mouseup','keyup','focusout','input'])edit.addEventListener(evt,remember);
  edit.addEventListener('paste',ev=>{ev.preventDefault();if(!busy){document.execCommand('insertText',false,ev.clipboardData.getData('text/plain'));changed()}});
  edit.addEventListener('drop',ev=>ev.preventDefault());
  const help=el('small','post-editor-help');root.append(toolbar,edit,file,help);
  function updateMode(){help.textContent=mode()==='public'?'파일의 메타데이터를 제거한 뒤 글 저장 시 공개 저장소에 업로드됩니다.':'파일은 메타데이터 제거 후 본문과 함께 암호화됩니다 (총 250KB 이하). 외부 이미지 주소는 원래 공개 범위를 따릅니다.'}
  updateMode();
  const uploaded=new Map(),cleanedImages=new Map();let publicUploadAttempted=false;
  function draft(){return RopyPost.safeHTML(edit.innerHTML,true)}
  async function prepare(protectedBody){
    if(reading)throw Error('이미지를 읽는 중입니다. 잠시 후 다시 저장해 주세요.');
    const html=draft();if(!RopyPost.nonempty(html))throw Error('본문을 입력해 주세요.');
    const template=document.createElement('template');template.innerHTML=html;const images=Array.from(template.content.querySelectorAll('img[src]')),embedded=[];
    if(protectedBody&&publicUploadAttempted)throw Error('이 편집에서 공개 이미지 업로드를 시도했어요. 이미지가 공개 저장소에 남아 있을 수 있으므로 새 보호글에서 다시 작성해 주세요.');
    for(const img of images){
      const raw=img.getAttribute('src');if(!RopyPost.dataImage(raw))continue;
      let cleaned=cleanedImages.get(raw);if(!cleaned){cleaned=await RopyImage.prepareDataURL(raw);cleanedImages.set(raw,cleaned)}
      embedded.push({img,raw,cleaned});
    }
    if(protectedBody){
      if(embedded.reduce((total,x)=>total+x.cleaned.bytes,0)>250*1024)throw Error('보호글에 삽입한 이미지 파일은 총 250KB 이하로 줄여 주세요.');
      for(const x of embedded)x.img.setAttribute('src',x.cleaned.dataURL);
      return RopyPost.safeHTML(template.innerHTML,true);
    }
    for(const {img,raw,cleaned} of embedded){
      let path=uploaded.get(raw);if(!path){path='uploads/'+id()+'.'+cleaned.ext;publicUploadAttempted=true;await putFile(pub,path,cleaned.base64,'','글 본문 이미지 업로드',true);uploaded.set(raw,path)}
      img.setAttribute('src',path);
    }
    return RopyPost.safeHTML(template.innerHTML,false);
  }
  return {draft,prepare,updateMode,lock(value){edit.contentEditable=value?'false':'true'},preview(target){RopyPost.render(target,draft(),'html',true)}};
}
