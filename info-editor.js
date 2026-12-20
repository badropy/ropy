'use strict';
function infoEditor(){
  let blocks=RopyInfo.initial(publicData.settings);
  const types={text:'텍스트',image:'이미지',toggle:'접기 / 펼치기'};
  content.innerHTML='<div class="admin-toolbar"><h2>INFO 편집</h2><a class="btn" href="index.html#about" target="_blank" rel="noopener noreferrer">INFO 페이지 보기</a></div><p class="sub">원하는 블록을 추가하고 순서를 바꾸어 소개글을 꾸며 보세요.</p><div id="infoBlocks" class="info-editor-list"></div><div class="info-add"><button type="button" data-add="text">＋ 텍스트</button><button type="button" data-add="image">＋ 이미지</button><button type="button" data-add="toggle">＋ 접기 / 펼치기</button></div><div class="editor-actions"><button id="infoPreview" type="button">미리보기</button><button id="infoSave" class="primary" type="button">INFO 저장</button></div><section id="infoPreviewPanel" class="info-preview-panel" hidden><h3>미리보기</h3><div class="info-content" id="infoPreviewContent"></div></section>';
  const list=$('#infoBlocks'),preview=$('#infoPreviewPanel');
  const element=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
  function button(text,callback,label){const b=element('button','',text);b.type='button';if(label)b.setAttribute('aria-label',label);b.addEventListener('click',callback);return b}
  function label(text,input){const box=element('label','field');box.append(element('span','',text),input);return box}
  function input(name,value,placeholder='',type='text'){const x=element('input');x.type=type;x.name=name;x.value=value??'';x.placeholder=placeholder;return x}
  function update(){const cards=list.querySelectorAll('.info-editor-block');blocks=Array.from(cards,(card,i)=>{const old=blocks[i];const find=n=>card.querySelector('[name="'+n+'"]');const b={...old,align:find('align').value};const editor=card.querySelector('.info-editable');if(editor)b.html=RopyInfo.safeHTML(editor.innerHTML);
    if(old.type==='toggle'){b.title=find('title').value||'접기 / 펼치기';b.open=find('open').checked}
    if(old.type!=='text'){b.url=find('url').value.trim();b.caption=find('caption').value;b.alt=find('alt').value}
    return b})}
  function editRich(block){
    const region=element('div','info-editor-rich'), toolbar=element('div','info-format-toolbar'), edit=element('div','info-editable');
    edit.contentEditable='true';edit.spellcheck=false;edit.setAttribute('role','textbox');edit.setAttribute('aria-multiline','true');edit.setAttribute('aria-label',block.type==='toggle'?'접기 영역 내용':'텍스트 내용');edit.dataset.placeholder='내용을 입력하세요…';edit.append(RopyInfo.clean(block.html));
    let saved=null;
    const remember=()=>{const s=window.getSelection();if(s&&s.rangeCount&&edit.contains(s.getRangeAt(0).commonAncestorContainer))saved=s.getRangeAt(0).cloneRange()};
    const restore=()=>{edit.focus();const s=window.getSelection();if(saved&&edit.contains(saved.commonAncestorContainer)){s.removeAllRanges();s.addRange(saved)}};
    const cmd=(name,value=null)=>{restore();document.execCommand(name,false,value);remember();edit.dispatchEvent(new Event('input',{bubbles:true}))};
    for(const [text,action,aria] of [['B','bold','굵게'],['I','italic','기울임'],['U','underline','밑줄'],['S','strikeThrough','취소선']]){const b=button(text,()=>cmd(action),aria);b.title=aria;b.className='format-'+action;b.addEventListener('mousedown',ev=>{remember();ev.preventDefault()});toolbar.append(b)}
    const colorLabel=element('label','info-color-label','글자색');const picker=input('richColor','#787fb6','','color');picker.setAttribute('aria-label','글자색');picker.addEventListener('pointerdown',remember);picker.addEventListener('change',()=>cmd('foreColor',picker.value));colorLabel.append(picker);toolbar.append(colorLabel);
    const style=element('select');style.setAttribute('aria-label','문단 서식');for(const [key,name] of [['p','본문'],['h2','큰 제목'],['h3','작은 제목'],['blockquote','인용']]){const o=element('option','',name);o.value=key;style.append(o)}style.addEventListener('pointerdown',remember);style.addEventListener('change',()=>cmd('formatBlock',style.value));toolbar.append(style);
    const cleanButton=button('서식 지우기',()=>cmd('removeFormat'));cleanButton.addEventListener('mousedown',ev=>{remember();ev.preventDefault()});toolbar.append(cleanButton);
    edit.addEventListener('mouseup',remember);edit.addEventListener('keyup',remember);edit.addEventListener('focusout',remember);
    edit.addEventListener('paste',ev=>{ev.preventDefault();document.execCommand('insertText',false,ev.clipboardData.getData('text/plain'));remember()});edit.addEventListener('drop',ev=>{ev.preventDefault()});
    region.append(toolbar,edit);return region
  }
  function imgFields(block,card){
    const region=element('div','info-image-fields');
    const url=input('url',block.url,'https://… 또는 이미지 업로드');const previewImg=element('div','info-upload-preview');let localPreview='',localPath='';function updatePreview(){previewImg.replaceChildren();const src=url.value===localPath&&localPreview?localPreview:RopyInfo.imageURL(url.value);if(src){const im=element('img');im.src=src;im.alt='이미지 미리보기';im.referrerPolicy='no-referrer';previewImg.append(im)}}url.addEventListener('change',updatePreview);updatePreview();
    const file=input('imageFile','','','file');file.accept='image/png,image/jpeg,image/webp,image/gif,image/avif';const uploadBtn=button('이미지 업로드',async()=>{if(busy)return;const chosen=file.files[0],ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif','image/avif':'avif'}[chosen?.type];if(!chosen||!ext)return msg('PNG, JPG, WEBP, GIF, AVIF 이미지를 선택하세요.','error');if(chosen.size>6*1024*1024)return msg('이미지는 6MB 이하로 선택해 주세요.','error');setBusy(true);msg('이미지 업로드 중…');try{const bytes=new Uint8Array(await chosen.arrayBuffer());let chars='';for(let i=0;i<bytes.length;i+=16384)chars+=String.fromCharCode(...bytes.subarray(i,i+16384));const path='uploads/'+id()+'.'+ext;await putFile(pub,path,btoa(chars),'','INFO 이미지 업로드',true);localPath=path;localPreview='data:'+chosen.type+';base64,'+btoa(chars);url.value=path;updatePreview();file.value='';msg('업로드 완료. INFO 저장을 눌러 글에 반영하세요.','good')}catch(err){msg('업로드 실패: '+err.message,'error')}finally{setBusy(false)}});
    const uploadRow=element('div','upload-row');uploadRow.append(file,uploadBtn);region.append(label(block.type==='toggle'?'접기 영역 이미지 (선택)':'이미지 주소',url),uploadRow,previewImg,label('이미지 설명',input('caption',block.caption,'보여 줄 설명 (선택)')),label('대체 텍스트',input('alt',block.alt,'이미지에 대한 설명 (선택)')));return region
  }
  function render(){
    list.replaceChildren();
    if(!blocks.length){const empty=element('div','info-empty','아래 버튼을 눌러 첫 블록을 추가해 주세요.');list.append(empty);return}
    blocks.forEach((b,i)=>{
      const card=element('section','info-editor-block');const head=element('div','info-block-head');head.append(element('strong','',types[b.type]));
      const move=(to)=>{if(to<0||to>=blocks.length)return;update();const [x]=blocks.splice(i,1);blocks.splice(to,0,x);render()};
      const up=button('↑',()=>move(i-1),'블록 위로');up.disabled=i===0;const down=button('↓',()=>move(i+1),'블록 아래로');down.disabled=i===blocks.length-1;const removeBtn=button('삭제',()=>{if(!confirm('이 블록을 삭제할까요? 저장 전에는 홈페이지에 반영되지 않습니다.'))return;update();blocks.splice(i,1);render()},'블록 삭제');removeBtn.className='danger';
      const actions=element('div','info-block-actions');actions.append(up,down,removeBtn);head.append(actions);card.append(head);
      if(b.type==='toggle'){const title=input('title',b.title,'접기 영역 제목');const open=input('open','','','checkbox');open.checked=b.open;const check=element('label','info-check');check.append(open,document.createTextNode('처음부터 펼쳐 두기'));card.append(label('접기 영역 제목',title),check)}
      const align=element('select');align.name='align';for(const [key,text] of [['left','왼쪽'],['center','가운데'],['right','오른쪽']]){const o=element('option','',text);o.value=key;align.append(o)}align.value=b.align||'left';card.append(label('정렬',align));
      if(b.type!=='image')card.append(editRich(b));if(b.type!=='text')card.append(imgFields(b,card));list.append(card)
    });
  }
  content.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{update();const type=b.dataset.add;blocks.push(RopyInfo.normalize({id:id(),type,html:'',title:'접기 / 펼치기'}));render();list.lastElementChild?.scrollIntoView({block:'nearest',behavior:'smooth'})});
  $('#infoPreview').onclick=()=>{update();preview.hidden=false;RopyInfo.render($('#infoPreviewContent'),blocks);preview.scrollIntoView({block:'nearest',behavior:'smooth'})};
  $('#infoSave').onclick=async()=>{if(busy)return;update();for(const b of blocks){if(b.type==='image'&&!RopyInfo.imageURL(b.url))return msg('이미지 블록의 주소를 입력하거나 이미지 파일을 업로드하세요.','error');if(b.type==='toggle'&&b.url&&!RopyInfo.imageURL(b.url))return msg('접기 영역 이미지 주소를 확인해 주세요.','error')}
    const clean=blocks.map(RopyInfo.normalize);await commitPublic({...publicData,settings:{...publicData.settings,infoBlocks:clean}},'INFO 소개글 수정',()=>{show('info');msg('INFO가 저장되었습니다. 홈페이지 재배포 후 반영됩니다.','good')})};
  render()
}
