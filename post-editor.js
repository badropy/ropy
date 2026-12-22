'use strict';
// Editing is local until Save. In protected mode local images stay inside the encrypted body.
// Safari touch scrolling can paint a sticky editable toolbar without updating its
// hit-test region. Use a real fixed layer on phones, with a measured in-flow slot.
function mountPostToolbar(root,slot,toolbar,edit,remember){
  const controller=new AbortController(),signal=controller.signal;
  const mobile=window.matchMedia('(pointer:coarse)');
  const viewport=window.visualViewport;
  const tools=toolbar.querySelector('.post-toolbar-tools'),controls=toolbar.querySelector('.post-toolbar-controls');
  function updateFades(){
    if(!tools||!controls)return;
    const left=controls.scrollLeft,max=controls.scrollWidth-controls.clientWidth;
    tools.classList.toggle('can-scroll-left',mobile.matches&&left>2);
    tools.classList.toggle('can-scroll-right',mobile.matches&&max-left>2);
  }
  let frame=0,fixed=false,closed=false,resizeObserver,removalObserver;
  function clearFixed(){
    if(!fixed)return;
    fixed=false;toolbar.classList.remove('is-touch-fixed');
    for(const prop of ['top','left','width','max-height'])toolbar.style.removeProperty(prop);
    slot.style.removeProperty('height');
  }
  function close(){
    if(closed)return;closed=true;
    controller.abort();resizeObserver?.disconnect();removalObserver?.disconnect();
    if(frame)cancelAnimationFrame(frame);clearFixed();
  }
  function layout(){
    frame=0;if(!root.isConnected){close();return}
    if(!mobile.matches){clearFixed();updateFades();return}
    const rect=slot.getBoundingClientRect(),bounds=root.getBoundingClientRect();
    const top=Math.max(0,viewport?.offsetTop||0);
    if(rect.top>=top||bounds.bottom<=top||rect.width<=0){clearFixed();updateFades();return}
    // Clamp against the visible viewport, including a mobile onscreen keyboard.
    const maxHeight=Math.max(56,Math.min(150,Math.floor((viewport?.height||window.innerHeight)*.5)));
    if(!fixed){
      slot.style.height=toolbar.getBoundingClientRect().height+'px';
      toolbar.classList.add('is-touch-fixed');fixed=true;
    }
    toolbar.style.left=rect.left+'px';toolbar.style.width=rect.width+'px';
    toolbar.style.maxHeight=maxHeight+'px';
    const height=toolbar.getBoundingClientRect().height;
    toolbar.style.top=Math.min(top,bounds.bottom-height)+'px';updateFades();
  }
  function schedule(){if(!closed&&!frame)frame=requestAnimationFrame(layout)}
  controls?.addEventListener('scroll',updateFades,{passive:true,signal});
  window.addEventListener('scroll',schedule,{passive:true,signal});
  window.addEventListener('resize',schedule,{passive:true,signal});
  viewport?.addEventListener('scroll',schedule,{passive:true,signal});
  viewport?.addEventListener('resize',schedule,{passive:true,signal});
  document.addEventListener('selectionchange',()=>{
    // Selections formed with iOS handles may not dispatch mouseup or keyup.
    if(document.activeElement===edit||edit.contains(document.activeElement))remember();
  },{signal});
  if(typeof ResizeObserver==='function'){resizeObserver=new ResizeObserver(schedule);resizeObserver.observe(toolbar);resizeObserver.observe(slot);resizeObserver.observe(root);if(controls)resizeObserver.observe(controls)}
  if(typeof MutationObserver==='function'){
    removalObserver=new MutationObserver(()=>{if(!root.isConnected)close()});
    removalObserver.observe(document.body,{childList:true,subtree:true});
  }
  schedule();
}
function postRichEditor(root,body,format,mode){
  const el=(tag,cls,text)=>{let n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  const toolbar=el('div','info-format-toolbar post-toolbar'),edit=el('div','info-editable post-rich-edit');
  toolbar.setAttribute('role','toolbar');toolbar.setAttribute('aria-label','본문 편집 도구');
  edit.contentEditable='true';edit.spellcheck=false;edit.setAttribute('role','textbox');edit.setAttribute('aria-label','본문');edit.setAttribute('aria-multiline','true');edit.dataset.placeholder='내용을 입력하세요…';
  edit.append(RopyPost.clean(format==='html'?body:RopyPost.plainHTML(body),{allowData:true,editing:true}));
  let saved=null,reading=false,activeFontSize='';
  const remember=()=>{const s=window.getSelection();if(s?.rangeCount&&edit.contains(s.getRangeAt(0).commonAncestorContainer))saved=s.getRangeAt(0).cloneRange()};
  const restore=()=>{const range=saved&&edit.contains(saved.commonAncestorContainer)?saved.cloneRange():null;try{edit.focus({preventScroll:true})}catch{edit.focus()}const s=window.getSelection();if(!s)return;if(range){s.removeAllRanges();s.addRange(range)}else{const tail=document.createRange();tail.selectNodeContents(edit);tail.collapse(false);s.removeAllRanges();s.addRange(tail)}};
  const changed=()=>{remember();edit.dispatchEvent(new Event('input',{bubbles:true}))};
  const cmd=(action,value=null)=>{if(busy)return;restore();document.execCommand(action,false,value);changed()};
  function button(label,action,aria=label){const b=el('button','',label);b.type='button';b.title=aria;b.setAttribute('aria-label',aria);b.addEventListener('pointerdown',remember);b.addEventListener('mousedown',ev=>ev.preventDefault());b.addEventListener('click',action);return b}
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
  // Regular rich paste stays editable; explicit HTML creates an isolated visual block.
  const htmlPanel=el('div','post-html-panel'),htmlSource=el('textarea','post-html-source');
  htmlPanel.hidden=true;htmlSource.rows=7;htmlSource.placeholder='HTML 코드 전체를 붙여넣으세요. <style>도 함께 넣을 수 있어요.';htmlSource.spellcheck=false;htmlSource.setAttribute('aria-label','삽입할 HTML 코드');
  const importHelp=el('small','post-html-help','말풍선, 배경, 배치 등 HTML과 CSS 디자인을 그대로 표시해요. 스크립트와 외부 리소스·이미지는 제외됩니다. 사진은 이미지 업로드를 사용해 주세요.');
  function importHTML(raw){
    if(!raw||String(raw).length>12*1024*1024){msg('HTML 내용이 없거나 너무 커요.','error');return false}
    const box=el('div');box.append(RopyPost.clean(raw,{allowData:true,editing:true,allowRemoteImages:false}));
    if(!RopyPost.nonempty(box.innerHTML))return false;
    restore();
    if(!document.execCommand('insertHTML',false,box.innerHTML)){
      const selection=window.getSelection();if(!selection?.rangeCount)return false;
      const range=selection.getRangeAt(0),fragment=document.createDocumentFragment();
      while(box.firstChild)fragment.append(box.firstChild);
      const last=fragment.lastChild;range.deleteContents();range.insertNode(fragment);range.setStartAfter(last);range.collapse(true);selection.removeAllRanges();selection.addRange(range);
    }
    changed();return true;
  }
  let designTarget=null;
  function showSource(block=null,source=''){
    designTarget=block;htmlSource.value=source;htmlPanel.hidden=false;htmlToggle.setAttribute('aria-expanded','true');
    htmlApply.textContent=block?'디자인 블록 수정':'디자인 블록 삽입';htmlPlain.hidden=Boolean(block);
    htmlPanel.scrollIntoView({block:'nearest'});htmlSource.focus();
  }
  function closeSource(){designTarget=null;htmlSource.value='';htmlPanel.hidden=true;htmlToggle.setAttribute('aria-expanded','false');restore()}
  function hydrate(){RopyPost.mountDesignBlocks(edit,{editing:true,onEdit:(block,source)=>{if(!busy){remember();showSource(block,source)}},onRemove:block=>{if(busy)return;if(designTarget===block)closeSource();block.remove();changed()}})}
  const htmlToggle=button('HTML',()=>{if(busy)return;if(!htmlPanel.hidden){htmlPanel.hidden=true;htmlToggle.setAttribute('aria-expanded','false');restore()}else{showSource(designTarget,htmlSource.value)}},'HTML 코드 삽입');
  htmlToggle.setAttribute('aria-expanded','false');htmlToggle.setAttribute('aria-controls','postHtmlPanel');htmlPanel.id='postHtmlPanel';
  const htmlApply=el('button','primary','디자인 블록 삽입');htmlApply.type='button';
  const htmlPlain=el('button','','본문 서식으로 삽입');htmlPlain.type='button';
  const htmlCancel=el('button','','취소');htmlCancel.type='button';
  const htmlActions=el('div','post-html-actions');htmlActions.append(htmlApply,htmlPlain,htmlCancel);
  htmlPanel.append(htmlSource,importHelp,htmlActions);
  htmlSource.addEventListener('paste',event=>{
    const plain=event.clipboardData?.getData('text/plain')||'',html=event.clipboardData?.getData('text/html')||'';
    if(!/^\s*(?:<|```)/.test(plain)&&html){event.preventDefault();htmlSource.setRangeText(html,htmlSource.selectionStart,htmlSource.selectionEnd,'end');htmlSource.dispatchEvent(new Event('input',{bubbles:true}))}
  });
  htmlApply.addEventListener('click',()=>{
    if(busy)return;
    const block=RopyPost.designBlock(htmlSource.value);
    if(!block)return msg('표시할 HTML 디자인이 없거나 너무 커요. 이미지가 포함된 코드는 이미지 업로드와 나누어 넣어 주세요.','error');
    if(designTarget?.isConnected){designTarget.replaceWith(block);saved=null}
    else{
      insertNode(block);
      // Give the caret a normal editable line immediately after the block.
      const tail=el('div');tail.append(el('br'));block.after(tail);
      const range=document.createRange();range.setStart(tail,0);range.collapse(true);
      const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);saved=range.cloneRange();
    }
    hydrate();closeSource();changed();msg('HTML 디자인 블록을 적용했어요.','good');
  });
  htmlPlain.addEventListener('click',()=>{if(busy||designTarget)return;if(!importHTML(htmlSource.value))return msg('삽입할 수 있는 HTML 본문이 없어요.','error');closeSource();hydrate();msg('HTML 서식을 본문에 삽입했어요.','good')});
  htmlCancel.addEventListener('click',closeSource);
  toolbar.append(htmlToggle);
  toolbar.append(button('↶',()=>cmd('undo'),'실행 취소'),button('↷',()=>cmd('redo'),'다시 실행'),button('서식 지우기',()=>cmd('removeFormat')));
  const save=button('저장',()=>{if(!busy)root.closest('form').requestSubmit()},'글 저장');save.className='primary post-toolbar-save';
  const toolbarStatus=el('div','post-toolbar-status admin-status');toolbarStatus.id='postToolbarStatus';toolbarStatus.hidden=true;toolbarStatus.setAttribute('role','status');
  // A single swipeable strip on touch screens; display:contents preserves the
  // existing wrapping desktop toolbar.
  const toolStrip=el('div','post-toolbar-tools'),controls=el('div','post-toolbar-controls');
  while(toolbar.firstChild)controls.append(toolbar.firstChild);
  toolStrip.append(controls);toolbar.append(toolStrip,save,toolbarStatus);
  file.addEventListener('change',async()=>{
    const chosen=file.files[0];file.value='';if(!chosen||reading||busy)return;
    if(!['image/png','image/jpeg','image/webp','image/gif','image/avif'].includes(chosen.type))return msg('지원되는 이미지 파일을 선택해 주세요.','error');
    if(chosen.size>6*1024*1024)return msg('이미지는 6MB 이하로 선택해 주세요.','error');
    reading=true;msg('이미지 메타데이터 제거 중…');
    try{const cleaned=await RopyImage.prepare(chosen);if(mode()!=='public'&&cleaned.bytes>250*1024)throw Error('보호글에 직접 삽입할 이미지는 250KB 이하로 줄여 주세요.');if(edit.isConnected){insertImage(cleaned.dataURL,'본문 이미지');msg('이미지 메타데이터 제거 완료.','good')}}catch(err){if(edit.isConnected)msg(err.message||'이미지 파일을 처리하지 못했어요.','error')}finally{reading=false}
  });
  edit.addEventListener('input',()=>{convertFontMarkers();hydrate()});
  for(const evt of ['mouseup','keyup','focusout','input'])edit.addEventListener(evt,remember);
  edit.addEventListener('paste',ev=>{
    ev.preventDefault();if(busy||!ev.clipboardData)return;
    remember();const html=ev.clipboardData.getData('text/html'),plain=ev.clipboardData.getData('text/plain');
    if(html&&importHTML(html))return;
    if(plain){restore();document.execCommand('insertText',false,plain);changed()}
  });
  edit.addEventListener('drop',ev=>ev.preventDefault());
  const help=el('small','post-editor-help'),slot=el('div','post-toolbar-slot');slot.append(toolbar);root.append(slot,htmlPanel,edit,file,help);hydrate();mountPostToolbar(root,slot,toolbar,edit,remember);
  function updateMode(){help.textContent=mode()==='public'?'파일의 메타데이터를 제거한 뒤 글 저장 시 공개 저장소에 업로드됩니다.':'파일은 메타데이터 제거 후 본문과 함께 암호화됩니다 (총 250KB 이하). 외부 이미지 주소는 원래 공개 범위를 따릅니다.'}
  updateMode();
  const uploaded=new Map(),cleanedImages=new Map();let publicUploadAttempted=false;
  function draft(){return RopyPost.safeHTML(edit.innerHTML,true)}
  async function prepare(protectedBody){
    if(reading)throw Error('이미지를 읽는 중입니다. 잠시 후 다시 저장해 주세요.');
    if(htmlSource.value.trim())throw Error('입력한 HTML 코드를 먼저 적용하거나 취소해 주세요.');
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
