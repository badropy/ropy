'use strict';
const $=s=>document.querySelector(s), e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaults={settings:{name:'ROPY',subtitle:'우리의 이야기, 기록과 기억.',theme:'#787fb6',font:'gowun',cursorColor:'',about:'',twitterUrl:''},pairs:[],posts:[],images:[]};
const currentSharedId='ropy-shared-password', sharedMarker='ROPY shared password verified';
const siteLockId='ropy-site-lock', siteLockMarker='ROPY site lock verified';
let token='',pub=null,publicData=structuredClone(defaults),publicSHA='',current='pairs',busy=false,sharedSecret='';
const content=$('#content');
let deploymentGeneration=0;
function deploymentMessage(message,kind=''){const node=$('#deployStatus');node.hidden=!message;node.textContent=message;node.className='admin-status '+kind}
async function trackPublished(next){
  const generation=++deploymentGeneration,expected=JSON.stringify(next),deadline=Date.now()+180000;
  deploymentMessage('GitHub 저장 완료 · 공개 홈페이지 반영 확인 중…');
  while(generation===deploymentGeneration&&Date.now()<deadline){
    try{const published=await (await RopyFresh.get('data.json')).json();if(generation!==deploymentGeneration)return;if(JSON.stringify(published)===expected){deploymentMessage('공개 홈페이지 반영 완료!','good');return}}catch{/* Retry a temporary deployment or network delay. */}
    await new Promise(resolve=>setTimeout(resolve,5000));
  }
  if(generation===deploymentGeneration)deploymentMessage('GitHub 저장 완료 · 공개 반영 확인이 지연되고 있어요. 잠시 후 홈페이지를 다시 확인해 주세요.');
}
const validRepo=s=>/^[\w.-]+\/[\w.-]+$/.test(s)&&!s.includes('..');
const utf8ToB64=value=>{const bytes=new TextEncoder().encode(value);let chars='';for(let i=0;i<bytes.length;i+=16384)chars+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(chars)};
const b64ToUtf8=value=>new TextDecoder().decode(Uint8Array.from(atob(value.replace(/\s/g,'')),x=>x.charCodeAt(0)));
const date=()=>new Date().toLocaleDateString('sv-SE');
const id=()=>crypto.randomUUID();
const isProtected=p=>RopyCrypto.isProtected(p);
function msg(text='',kind='',target='#status'){const node=$(target);node.textContent=text;node.className='admin-status '+kind;if(target==='#status'){const sticky=$('#postToolbarStatus');if(sticky){sticky.textContent=text;sticky.className='post-toolbar-status admin-status '+kind;sticky.hidden=!text}}}
function setBusy(value){busy=value;document.querySelectorAll('button').forEach(b=>{if(b.id!=='logout')b.disabled=value})}
async function api(path,opts={}){const {allow404=false,...config}=opts;const response=await fetch('https://api.github.com'+path,{...config,headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28',...(config.headers||{})},cache:'no-store'});if(allow404&&response.status===404)return null;let body;try{body=await response.json()}catch{body={}}if(!response.ok){throw Error(response.status+' — '+(body.message||'GitHub 요청에 실패했습니다.'))}return body}
async function repo(name){if(!validRepo(name))throw Error('저장소 주소는 사용자명/저장소명 형태로 입력해 주세요.');const r=await api('/repos/'+name);return {name:r.full_name,branch:r.default_branch}}
// Avoid publishing a personal account name in the login form or source.
async function siteRepository(){
  const host=location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i);
  if(host)return host[1]+'/ropy';
  // On a custom domain, derive the owner from the token after authentication.
  const account=await api('/user');
  const name=String(account?.login||'')+'/ropy';
  if(!validRepo(name))throw Error('연결할 홈페이지 저장소를 확인하지 못했어요.');
  return name;
}
const filePath=(r,path)=>'/repos/'+r.name+'/contents/'+path.split('/').map(encodeURIComponent).join('/');
async function readFile(r,path,initial){const f=await api(filePath(r,path)+'?ref='+encodeURIComponent(r.branch),{allow404:true});if(!f)return {data:structuredClone(initial),sha:''};if(f.type!=='file'||!f.content)throw Error(path+' 파일을 읽을 수 없어요.');return {data:JSON.parse(b64ToUtf8(f.content)),sha:f.sha}}
async function putFile(r,path,value,sha,message,encoded=false){const body={message,content:encoded?value:utf8ToB64(JSON.stringify(value,null,2)+'\n'),branch:r.branch};if(sha)body.sha=sha;return api(filePath(r,path),{method:'PUT',body:JSON.stringify(body)})}
async function refresh(){const a=await readFile(pub,'data.json',defaults);publicData={settings:{...defaults.settings,...a.data.settings},pairs:Array.isArray(a.data.pairs)?a.data.pairs:[],posts:Array.isArray(a.data.posts)?a.data.posts:[],images:Array.isArray(a.data.images)?a.data.images:[]};publicSHA=a.sha;sharedSecret=''}
$('#loginForm').addEventListener('submit',async ev=>{ev.preventDefault();if(busy)return;const fd=new FormData(ev.target);token=String(fd.get('token')).trim();ev.target.elements.token.value='';setBusy(true);msg('GitHub 저장소 확인 중…','','#loginStatus');try{pub=await repo(await siteRepository());await refresh();$('#login').hidden=true;$('#dashboard').hidden=false;$('#logout').hidden=false;show('posts');msg('연결 완료. 변경 사항을 저장하면 GitHub에 반영됩니다.','good')}catch(error){token='';pub=null;msg('연결 실패: '+error.message+'\n토큰의 유효기간과 저장소 권한을 확인해 주세요.','error','#loginStatus')}finally{setBusy(false)}});
$('#logout').onclick=()=>{if(busy){alert('저장 중입니다. 잠시만 기다려 주세요.');return}++deploymentGeneration;deploymentMessage('');token='';sharedSecret='';pub=null;publicData=structuredClone(defaults);publicSHA='';rememberAdminFolderState();content.replaceChildren();$('#dashboard').hidden=true;$('#login').hidden=false;$('#logout').hidden=true;msg('로그아웃했습니다.','','#loginStatus')};
$('#side').addEventListener('click',ev=>{const b=ev.target.closest('button[data-tab]');if(b&&!busy)show(b.dataset.tab)});

// Reuse tags from saved records without changing the comma-separated storage format.
function tagChoiceKey(value){return String(value??'').trim().normalize('NFKC').toLocaleLowerCase()}
function previousTags(data,section){
  const groups=[section,...['posts','pairs','images'].filter(name=>name!==section)];
  const unique=new Map();
  for(const name of groups)for(const row of [...(Array.isArray(data[name])?data[name]:[])].reverse()){
    for(const value of Array.isArray(row.tags)?row.tags:[]){
      if(typeof value!=='string')continue;
      const tag=value.trim(),key=tagChoiceKey(tag);
      if(key&&!tag.includes(',')&&!unique.has(key))unique.set(key,tag);
    }
  }
  return [...unique.values()];
}
function tagChoices(known,value,search){
  const pieces=String(value??'').split(',');const query=search?tagChoiceKey(pieces.pop()):'';
  const selected=new Set(pieces.map(tagChoiceKey).filter(Boolean));
  return known.filter(tag=>!selected.has(tagChoiceKey(tag))&&(!query||tagChoiceKey(tag).includes(query)));
}
function addPreviousTag(value,tag,search){
  const parts=String(value??'').split(',').map(s=>s.trim());
  if(search)parts.pop();
  const selected=parts.filter(Boolean);
  if(!selected.some(s=>tagChoiceKey(s)===tagChoiceKey(tag)))selected.push(tag);
  return selected.join(', ');
}
function bindTagPicker(form,section){
  const input=form.elements.tags,label=input?.closest('label.field'),known=previousTags(publicData,section);
  if(!label||!known.length)return;
  input.autocomplete='off';
  const wrapper=document.createElement('div');wrapper.className='tag-picker-field';
  label.replaceWith(wrapper);wrapper.append(label);
  const toggle=document.createElement('button');toggle.type='button';toggle.className='tag-picker-toggle';toggle.textContent='기존 태그';toggle.setAttribute('aria-expanded','false');
  const panel=document.createElement('div');panel.className='tag-picker-panel';panel.id=form.id+'-previous-tags';panel.hidden=true;panel.setAttribute('role','group');panel.setAttribute('aria-label','이전에 사용한 태그');
  toggle.setAttribute('aria-controls',panel.id);wrapper.append(toggle,panel);
  let open=false,search=false,applying=false;
  function close(){open=false;panel.hidden=true;toggle.setAttribute('aria-expanded','false')}
  function draw(){
    if(!open)return;
    const choices=tagChoices(known,input.value,search);
    panel.replaceChildren();
    if(!choices.length){
      const empty=document.createElement('span');empty.className='tag-picker-empty';empty.textContent='추가할 기존 태그가 없어요.';panel.append(empty);
    }else for(const tag of choices){
      const chip=document.createElement('button');chip.type='button';chip.className='tag-picker-choice';chip.textContent=tag;chip.disabled=busy;
      chip.addEventListener('click',()=>{
        if(busy||input.disabled)return;
        input.value=addPreviousTag(input.value,tag,search);
        search=false;applying=true;input.dispatchEvent(new Event('input',{bubbles:true}));applying=false;
        draw();
      });
      panel.append(chip);
    }
    panel.hidden=false;toggle.setAttribute('aria-expanded','true');
  }
  toggle.addEventListener('click',()=>{if(busy)return;if(open)return close();search=false;open=true;draw()});
  function typed(){
    if(applying||busy)return;
    const last=input.value.split(',').pop().trim();
    if(last&&tagChoices(known,input.value,true).length){search=true;open=true;draw()}
    else if(open&&!search){draw()}
    else close();
  }
  input.addEventListener('input',event=>{if(!event.isComposing)typed()});
  input.addEventListener('compositionend',typed);
  wrapper.addEventListener('keydown',event=>{if(event.key==='Escape'&&open){event.preventDefault();close();toggle.focus()}});
}

function field(label,name,type='text',value='',required=false,extra=''){return '<label class="field"><span>'+e(label)+'</span>'+(type==='textarea'?'<textarea name="'+name+'" '+(required?'required':'')+'>'+e(value)+'</textarea>':'<input name="'+name+'" type="'+type+'" value="'+e(value)+'" '+(required?'required':'')+(type==='password'?' autocomplete="off"':'')+'>')+extra+'</label>'}
function options(label,name,values,value=''){return '<label class="field"><span>'+e(label)+'</span><select name="'+name+'">'+values.map(([key,label])=>'<option value="'+e(key)+'" '+(String(key)===String(value)?'selected':'')+'>'+e(label)+'</option>').join('')+'</select></label>'}
const pairOptions=()=>[['','연결 안 함'],...publicData.pairs.map(p=>[p.id,p.name])];
const typeName={pairs:'페어',posts:'글',images:'이미지'};
const sectionName={pairs:'PAIRWIKI',posts:'ROPSTYPE',images:'ROPSTAGRAM'};
const getArray=tab=>publicData[tab];
function pinButton(item,pins){
  const index=pins.indexOf(item.id),pinned=index!==-1;
  return '<button type="button" class="admin-pin'+(pinned?' is-pinned':'')+'" data-pin="'+e(item.id)+'" aria-pressed="'+pinned+'" title="'+(pinned?'고정 해제':'페어 고정')+'">'+RopyOrganize.pinIcon+(pinned?'고정 '+(index+1)+' · 해제':'고정')+'</button>';
}
async function togglePairPin(entryId){
  if(busy||!publicData.pairs.some(p=>p.id===entryId))return;
  const ids=RopyOrganize.togglePairPin(publicData.settings,publicData.pairs,entryId),pinned=ids.includes(entryId);
  await commitPublic({...publicData,settings:{...publicData.settings,pinnedPairIds:ids}},pinned?'페어 고정':'페어 고정 해제',()=>{show('pairs');msg(pinned?'페어를 고정했어요.':'페어 고정을 해제했어요.','good')});
}
function adminEntryRow(tab,x,entries,pins,grouped=false){
  const title=x.title||x.name||'제목 없음',details=[...(grouped?[]:[RopyOrganize.folderLabel(x,publicData.settings,entries,tab)]),x.category,x.date].filter(Boolean).join(' · ');
  const badge=tab==='posts'?'<span class="privacy-pill">'+(isProtected(x)?(x.passwordMode==='shared'?'공통 보호글':'개별 보호글'):'공개')+'</span>':'';
  const meta=grouped?((badge||details)?'<small class="admin-entry-meta">'+badge+(details?'<span class="admin-entry-description" title="'+e(details)+'">'+e(details)+'</span>':'')+'</small>':''):'<small>'+e(details)+'</small>';
  return '<div class="admin-item"><div class="admin-entry-text"><strong title="'+e(title)+'">'+e(title)+'</strong>'+meta+'</div>'+(!grouped?badge:'')+(tab==='pairs'?pinButton(x,pins):'')+'<button data-edit="'+e(x.id)+'">수정</button><button class="danger" data-delete="'+e(x.id)+'">삭제</button></div>';
}
function adminGroupedEntries(tab,entries){
  // Same folder order as the public view. Newer records appear first.
  let ordered=entries.slice().reverse();
  if(tab==='posts')ordered.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
  const groups=RopyOrganize.groups(publicData.settings,ordered,tab);
  if(!groups.length)return '<p class="sub">아직 등록된 항목이 없어요.</p>';
  const icon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
  return groups.map(group=>{
    const key=JSON.stringify([tab,group.id]),state=adminRecordFolderStates.get(key),many=group.entries.length>5;
    return '<details class="admin-record-folder" data-admin-record-folder="'+e(key)+'"'+(state?.open?' open':'')+'><summary>'+icon+'<span class="admin-record-folder-name">'+e(group.name)+'</span><span class="admin-record-count">'+group.entries.length+'</span><span class="admin-record-chevron" aria-hidden="true"></span></summary>'+
      (group.entries.length?'<div class="admin-record-scroll'+(many?' has-more':'')+'"'+(many?' tabindex="0" role="region" aria-label="'+e(group.name+' 목록 스크롤')+'"':'')+'>'+group.entries.map(x=>adminEntryRow(tab,x,entries,[],true)).join('')+'</div>':'<p class="admin-record-empty">아직 등록된 항목이 없어요.</p>')+'</details>';
  }).join('');
}
function show(tab){
  rememberAdminFolderState();current=tab;document.documentElement.style.setProperty('--accent',RopyPair.color(publicData.settings.theme)||'#787fb6');
  document.querySelectorAll('#side button').forEach(b=>b.classList.toggle('selected',b.dataset.tab===tab));msg();
  if(tab==='settings')return settings();if(tab==='info')return infoEditor();if(tab==='banners')return RopyBanner.manage();if(tab==='arcade')return arcadeAdmin();
  const entries=getArray(tab),pins=tab==='pairs'?RopyOrganize.pinnedPairIds(publicData.settings,entries):[],grouped=tab==='posts'||tab==='images';
  const rows=grouped?adminGroupedEntries(tab,entries):(entries.length?RopyOrganize.orderPairs(publicData.settings,entries).map(x=>adminEntryRow(tab,x,entries,pins)).join(''):'<p class="sub">아직 등록된 항목이 없어요.</p>');
  content.innerHTML='<div class="admin-toolbar"><h2>'+sectionName[tab]+' 관리</h2><button class="primary" id="newItem">＋ 새 '+typeName[tab]+'</button><button id="reload">새로 불러오기</button></div>'+(tab==='posts'?'<p class="callout">공개 글과 보호글을 같은 보관함에 등록할 수 있습니다. 보호글은 제목·태그 등 목록 정보만 공개되고 본문은 비밀번호로 암호화됩니다.</p>':'')+'<div class="admin-list'+(grouped?' admin-list-grouped':'')+'">'+rows+'</div>';
  if(grouped)bindAdminRecordFolders();
  $('#newItem').onclick=()=>editor(tab);$('#reload').onclick=async()=>{setBusy(true);try{await refresh();show(tab);msg('새로 불러왔습니다.','good')}catch(err){msg(err.message,'error')}finally{setBusy(false)}};content.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const x=entries.find(x=>x.id===b.dataset.edit);if(tab==='posts'&&isProtected(x))unlockEditor(x);else editor(tab,x)});content.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>togglePairPin(b.dataset.pin));content.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>remove(tab,b.dataset.delete));folderManager(tab);if(tab==='posts')categoryManager()}

async function verifyShared(password,settings=publicData.settings){if(!settings.sharedPassword)throw Error('홈 설정에서 공통 비밀번호를 먼저 등록해 주세요.');try{if(await RopyCrypto.decrypt(settings.sharedPassword,password,currentSharedId)!==sharedMarker)throw Error('invalid')}catch{throw Error('공통 비밀번호가 올바르지 않습니다.')}return true}
async function rotateShared(data,oldPassword,newPassword){
  if(data.settings.sharedPassword)await verifyShared(oldPassword,data.settings);
  else if(data.posts.some(p=>isProtected(p)&&p.passwordMode==='shared'))throw Error('공통 비밀번호 설정이 손상되었습니다. 저장하지 않았습니다.');
  const posts=[];
  for(const p of data.posts){if(isProtected(p)&&p.passwordMode==='shared'){const body=await RopyCrypto.decrypt(p.encrypted,oldPassword,p.id);posts.push({...p,encrypted:await RopyCrypto.encrypt(body,newPassword,p.id)})}else posts.push(p)}
  const sharedPassword=await RopyCrypto.encrypt(sharedMarker,newPassword,currentSharedId);
  return {...data,posts,settings:{...data.settings,sharedPassword}};
}
async function buildSiteLock(previous,enabled,password,confirmation){
  if(password!==confirmation)throw Error('홈 잠금 비밀번호가 서로 일치하지 않습니다.');
  let verifier=previous?.verifier||null;
  if(password)verifier=await RopyCrypto.encrypt(siteLockMarker,password,siteLockId);
  if(enabled&&!RopyCrypto.valid(verifier))throw Error('홈 잠금을 처음 켤 때 비밀번호를 설정해 주세요.');
  if(!password&&Boolean(previous?.enabled)===enabled)return previous||{enabled:false,verifier:null,revision:id()};
  return {enabled,verifier,revision:id()};
}
function siteLockFields(s){
  const lock=s.siteLock,configured=RopyCrypto.valid(lock?.verifier);
  return '<hr class="admin-rule"><h2>홈페이지 잠금</h2><form id="siteLockForm"><label class="info-check"><input type="checkbox" name="enabled" '+(lock?.enabled?'checked':'')+'> 홈 잠금 ON — 비밀번호를 아는 방문자만 열람</label>'+field(configured?'새 홈 비밀번호 (선택)':'홈 비밀번호','newPassword','password','',false,'<small>4자 이상. '+(configured?'비워 두면 기존 홈 비밀번호를 유지합니다.':'처음 잠금을 켤 때 설정하세요.')+'</small>')+field('비밀번호 확인','confirmPassword','password','')+'<p class="callout">홈 화면에만 적용되는 간단한 가림 기능입니다. 공개 저장소의 원본 파일·이미지·Git 기록에는 접근할 수 있습니다. 글별 보호 비밀번호는 별도로 유지되며 관리자 페이지는 잠금 중에도 이용할 수 있습니다.</p><div class="editor-actions"><button type="submit" class="primary">홈 잠금 설정 저장</button></div></form>';
}
function bindSiteLockForm(){
  $('#siteLockForm').onsubmit=async ev=>{ev.preventDefault();if(busy)return;const form=ev.target,enabled=form.elements.enabled.checked,password=form.elements.newPassword.value,confirmation=form.elements.confirmPassword.value;setBusy(true);msg('홈 잠금 설정 확인 중…');let lock;try{lock=await buildSiteLock(publicData.settings.siteLock,enabled,password,confirmation)}catch(err){msg(err.message,'error');setBusy(false);return}setBusy(false);await commitPublic({...publicData,settings:{...publicData.settings,siteLock:lock}},'홈페이지 잠금 설정 수정',()=>{show('settings');msg(enabled?'홈 잠금을 켰습니다.':'홈 잠금을 껐습니다.','good')})};
}
const siteFonts={"gowun":"고운돋움 (기본)","arita":"아리따 돋움","neo":"네오둥근모"};
const normalizeSiteFont=value=>Object.prototype.hasOwnProperty.call(siteFonts,value)?value:'gowun';
function settings(){const s=publicData.settings,configured=Boolean(s.sharedPassword),selectedFont=normalizeSiteFont(s.font);
  content.innerHTML='<h2>홈페이지 설정</h2><form id="settingsForm">'+field('홈페이지 이름','name','text',s.name,true)+field('검색창 위 소개 문구','subtitle','text',s.subtitle)+'<label class="field"><span>홈페이지 글꼴</span><select name="font">'+Object.entries(siteFonts).map(([key,label])=>'<option value="'+key+'"'+(key===selectedFont?' selected':'')+'>'+label+'</option>').join('')+'</select></label><div id="siteFontPreview" class="site-font-preview" data-font-preview="'+selectedFont+'">우리의 이야기, 기록과 기억. <span>ROPY 123</span></div>'+field('강조 색상','theme','color',s.theme)+field('마우스 색상','cursorColor','color',RopyEffects.color(s.cursorColor,s.theme),false,'<span class="cursor-color-preview"><img id="cursorColorPreview" width="32" height="32" alt="일반 커서 미리보기"><img id="cursorLinkPreview" width="32" height="32" alt="링크 커서 미리보기"><small>일반 / 링크 커서와 클릭 반짝이 색상</small></span>')+field('트위터 링크','twitterUrl','text',s.twitterUrl,false,'<small>트위터(X) 프로필 주소를 입력하세요. 예: https://x.com/아이디. 비워 두면 메인 버튼이 비활성화됩니다.</small>')+'<p class="sub">소개글은 INFO 관리 메뉴에서 편집할 수 있습니다.</p>'+'<div class="editor-actions"><button class="primary" type="submit">설정 저장</button></div></form><hr class="admin-rule"><h2>공통 보호글 비밀번호</h2><p class="sub">'+(configured?'공통 비밀번호가 설정되어 있습니다.':'아직 공통 비밀번호를 설정하지 않았습니다.')+'</p><form id="sharedForm">'+(configured?field('현재 공통 비밀번호','oldPassword','password','',true):'')+field(configured?'새 공통 비밀번호':'공통 비밀번호','newPassword','password','',true,'<small>4자 이상. 짧은 비밀번호는 단순 가림용이며 추측하기 쉽습니다.</small>')+field('비밀번호 확인','confirmPassword','password','',true)+'<p class="callout">공통 비밀번호를 변경하면 기존 공통 보호글도 새 비밀번호로 다시 암호화합니다. 이전 Git 기록에 남은 암호문은 기존 비밀번호로 열 수 있습니다. 비밀번호 분실 시 복구할 수 없습니다.</p><div class="editor-actions"><button class="primary" type="submit">'+(configured?'공통 비밀번호 변경':'공통 비밀번호 등록')+'</button></div></form>'+siteLockFields(s);bindSiteLockForm();
  const fontInput=$('#settingsForm').elements.font,fontPreview=$('#siteFontPreview');fontInput.addEventListener('change',()=>{fontPreview.dataset.fontPreview=normalizeSiteFont(fontInput.value)});
  const cursorInput=$('#settingsForm').elements.cursorColor,preview=$('#cursorColorPreview'),linkPreview=$('#cursorLinkPreview');const updateCursorPreview=()=>{preview.src=RopyEffects.image(cursorInput.value);linkPreview.src=RopyEffects.image(cursorInput.value,true)};cursorInput.addEventListener('input',updateCursorPreview);updateCursorPreview();
  $('#settingsForm').onsubmit=async ev=>{ev.preventDefault();const f=Object.fromEntries(new FormData(ev.target));f.font=normalizeSiteFont(f.font);f.cursorColor=RopyEffects.color(f.cursorColor,f.theme);const raw=String(f.twitterUrl??'').trim();f.twitterUrl=RopyLinks.twitter(raw);if(raw&&!f.twitterUrl)return msg('올바른 트위터(X) 주소를 입력해 주세요. (https://x.com/아이디 또는 https://twitter.com/아이디)','error');await commitPublic({...publicData,settings:{...publicData.settings,...f}},'홈페이지 설정 수정',()=>{show('settings');msg('설정이 저장되었습니다.','good')})};
  $('#sharedForm').onsubmit=async ev=>{ev.preventDefault();if(busy)return;const f=Object.fromEntries(new FormData(ev.target));if(f.newPassword!==f.confirmPassword)return msg('새 비밀번호가 서로 일치하지 않습니다.','error');if(Array.from(f.newPassword).length<RopyCrypto.MIN_LENGTH)return msg('공통 비밀번호는 4자 이상이어야 합니다.','error');setBusy(true);msg('공통 보호글 암호화 중…');let next;try{next=await rotateShared(publicData,f.oldPassword||'',f.newPassword)}catch(err){msg(err.message||'비밀번호를 변경할 수 없습니다.','error');setBusy(false);return}setBusy(false);await commitPublic(next,'공통 보호글 설정 수정',()=>{sharedSecret=f.newPassword;show('settings');msg('공통 비밀번호가 저장되었습니다.','good')})};
}
async function savePublicImage(file,message){
  if(!file||!['image/png','image/jpeg','image/webp','image/gif','image/avif'].includes(file.type))throw Error('PNG, JPG, WEBP, GIF, AVIF 파일을 선택하세요.');
  if(file.size>6*1024*1024)throw Error('이미지는 6MB 이하로 선택해 주세요.');
  msg('이미지 메타데이터 제거 및 업로드 중…');
  const cleaned=await RopyImage.prepare(file),path='uploads/'+id()+'.'+cleaned.ext;
  await putFile(pub,path,cleaned.base64,'',message,true);return path;
}
function feedCoverFields(x){
  return '<div class="feed-cover-editor">'+field('글 대표 이미지 주소 (선택)','feedCover','text',x.feedCover||'',false,'<small>3:2 가로 이미지로 표시됩니다. 비워 두면 이미지가 표시되지 않습니다.</small>')+'<label class="field"><span>대표 이미지 파일 (선택)</span><input name="feedCoverFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif"></label><button type="button" data-clear-feed-cover>대표 이미지 제거</button><p class="callout">대표 이미지는 목록에 공개됩니다. 보호글의 본문 이미지와는 별개이므로 가려야 할 이미지는 등록하지 마세요.</p></div>';
}
function imageField(name,label,value){return field(label,name,'text',value,false,'<small>https:// 주소 또는 업로드된 이미지 경로를 사용할 수 있습니다.</small>')+'<div class="upload-row"><input type="file" id="uploadFile" accept="image/png,image/jpeg,image/webp,image/gif,image/avif"><button type="button" id="uploadButton">이미지 업로드</button></div>'}
function unlockEditor(item){rememberAdminFolderState();content.innerHTML='<div class="admin-toolbar"><h2>보호글 수정</h2><button id="backList">목록으로</button></div><p class="callout">본문을 수정하려면 기존 '+(item.passwordMode==='shared'?'공통':'개별')+' 비밀번호로 먼저 열어 주세요.</p><form id="editUnlock">'+field('현재 글 비밀번호','password','password','',true)+'<button class="primary" type="submit">잠금 해제</button></form>';$('#backList').onclick=()=>show('posts');$('#editUnlock').onsubmit=async ev=>{ev.preventDefault();if(busy)return;let pass=ev.target.elements.password.value;ev.target.elements.password.value='';setBusy(true);msg('비밀번호 확인 중…');try{const body=await RopyCrypto.decrypt(item.encrypted,pass,item.id);if(item.passwordMode==='shared')sharedSecret=pass;editor('posts',item,{body,password:pass});msg()}catch{msg('비밀번호가 맞지 않거나 보호글 데이터가 손상되었습니다.','error')}finally{pass='';setBusy(false)}}}
async function buildPost(f,item,unlocked,settings=publicData.settings){
  const mode=f.visibility, previousMode=item?(isProtected(item)?item.passwordMode||'individual':'public'):'public';
  if(item&&isProtected(item)&&!unlocked?.password)throw Error('먼저 기존 글 비밀번호로 잠금을 해제해 주세요.');
  const row={id:item?.id||id(),slug:RopyPostRoutes.valid(item?.slug)?item.slug:RopyPostRoutes.allocate(settings,publicData.posts,f.date||date()),title:f.title,pairId:item?.pairId||'',date:f.date,category:f.category||'',folderId:f.folderId||'',bodyFormat:'html',tags:String(f.tags||'').split(',').map(s=>s.trim()).filter(Boolean)};
  if(f.feedCover)row.feedCover=RopyPost.imageURL(f.feedCover);if(mode==='public')return {...row,visibility:'public',body:f.body};
  if(!['individual','shared'].includes(mode))throw Error('공개 범위를 다시 선택해 주세요.');
  let password='';
  if(mode==='shared'){password=f.sharedInput||sharedSecret||(previousMode==='shared'?unlocked?.password:'')||'';await verifyShared(password,settings)}
  else{if(f.newPassword||f.confirmPassword){if(f.newPassword!==f.confirmPassword)throw Error('비밀번호가 서로 일치하지 않습니다.');password=f.newPassword}else if(previousMode==='individual'&&unlocked?.password)password=unlocked.password;else throw Error('개별 비밀번호를 입력하세요.')}
  const encrypted=await RopyCrypto.encrypt(f.body,password,row.id);
  if(mode==='shared')sharedSecret=password;
  return {...row,visibility:'protected',passwordMode:mode,encrypted};
}
function editor(tab,item,unlocked=null){rememberAdminFolderState();if(tab==='pairs')return pairEditor(item);const x=item||{},editing=Boolean(item);let fields='';const folders=RopyOrganize.folders(publicData.settings,getArray(tab),tab),folderFields=folderEditorFields(folders,RopyOrganize.selected(x,publicData.settings,folders,tab));const categories=RopyOrganize.categories(publicData.settings,publicData.posts);const categoryValue=editing?(categories.find(c=>c.normalize('NFKC').toLowerCase()===String(x.category||'').trim().normalize('NFKC').toLowerCase())||''):(categories[0]||'');
  if(tab==='posts'){
    const mode=editing?(isProtected(x)?x.passwordMode||'individual':'public'):'public';
    const privacy=options('공개 범위','visibility',[['public','공개'],['shared','보호글 — 공통 비밀번호'],['individual','보호글 — 개별 비밀번호']],mode)+(editing?'<p id="visibilityNotice" class="callout" hidden></p>':'');
    fields=privacy+'<div id="individualFields" '+(mode==='individual'?'':'hidden')+'>'+field(mode==='individual'?'새 개별 비밀번호 (선택)':'개별 비밀번호','newPassword','password','',false,'<small>4자 이상. 분실 시 복구할 수 없습니다.'+(mode==='individual'?' 비워 두면 기존 비밀번호를 유지합니다.':'')+'</small>')+field('비밀번호 확인','confirmPassword','password','')+'</div><div id="sharedFields" '+(mode==='shared'?'':'hidden')+'>'+(publicData.settings.sharedPassword?(sharedSecret?'<p class="callout">이 세션에서 공통 비밀번호를 확인했습니다.</p>':field('공통 비밀번호','sharedInput','password','',false)):'<p class="callout">먼저 홈 설정에서 공통 비밀번호를 등록해 주세요.</p>')+'</div>'+field('제목','title','text',x.title,true)+'<div class="form-grid">'+field('작성일','date','date',x.date||date())+options('카테고리','category',[['','미분류'],...categories.map(c=>[c,c])],categoryValue)+field('태그 (쉼표 구분)','tags','text',(x.tags||[]).join(', '))+'</div>'+folderFields+feedCoverFields(x)+'<div class="post-body-field"><div class="post-body-label">본문</div><div class="info-editor-rich" id="richPostEditor"></div></div><button type="button" id="preview">미리보기</button><section class="pair-preview-panel" id="previewBox" hidden><div class="post-preview-heading"></div><article id="postPreviewBody"></article></section>';
  }else fields=field('이미지 제목','title','text',x.title,true)+imageField('url','이미지 URL',x.url)+field('태그 (쉼표 구분)','tags','text',(x.tags||[]).join(', '))+folderFields;
  content.innerHTML='<div class="admin-toolbar"><h2>'+typeName[tab]+' '+(editing?'수정':'등록')+'</h2><button id="backList">목록으로</button></div><form id="entryForm">'+fields+'<div class="editor-actions"><button type="button" id="cancel">취소</button><button class="primary" type="submit">저장</button></div></form>';const form=$('#entryForm');bindFolderEditor(form,folders);bindTagPicker(form,tab);const originalMode=editing&&isProtected(x)?x.passwordMode||'individual':'public';const mode=()=>form.elements.visibility?.value||'public';const rich=tab==='posts'?postRichEditor($('#richPostEditor'),unlocked?.body??(isProtected(x)?'':x.body),x.bodyFormat,mode):null;
  if(tab==='posts')form.querySelector('[data-clear-feed-cover]').onclick=()=>{form.elements.feedCover.value='';form.elements.feedCoverFile.value='';msg('대표 이미지를 제거했습니다. 글을 저장하면 반영됩니다.')};
  const close=()=>{if(confirm('현재 편집을 종료할까요? 저장하지 않은 변경 사항은 사라집니다.'))show(tab)};$('#backList').onclick=close;$('#cancel').onclick=close;
  if(tab==='posts'){const change=()=>{const selected=mode();$('#individualFields').hidden=selected!=='individual';$('#sharedFields').hidden=selected!=='shared';form.elements.newPassword.required=selected==='individual'&&originalMode!=='individual';form.elements.confirmPassword.required=selected==='individual'&&originalMode!=='individual';if(form.elements.sharedInput)form.elements.sharedInput.required=selected==='shared';const notice=$('#visibilityNotice');if(notice){notice.hidden=selected===originalMode;notice.textContent=selected==='public'?'공개로 전환하면 본문과 본문 이미지가 공개됩니다.':'보호글로 전환하면 현재 본문은 암호화되지만 이전 공개 Git 기록, 이미 공개된 이미지 및 외부 이미지 주소는 숨겨지지 않습니다.'}rich.updateMode()};form.elements.visibility.onchange=change;change()}
  if($('#preview'))$('#preview').onclick=()=>{const panel=$('#previewBox');panel.hidden=!panel.hidden;if(!panel.hidden){panel.querySelector('.post-preview-heading').textContent=form.elements.title.value||'제목 없음';rich.preview($('#postPreviewBody'));panel.scrollIntoView({block:'nearest',behavior:'smooth'})}};if(rich){let timer=0;const refresh=()=>{const panel=$('#previewBox');if(!panel||panel.hidden||!form.isConnected)return;clearTimeout(timer);timer=setTimeout(()=>{if(!form.isConnected||panel.hidden)return;panel.querySelector('.post-preview-heading').textContent=form.elements.title.value||'제목 없음';rich.preview($('#postPreviewBody'))},100)};form.addEventListener('input',refresh)}if($('#uploadButton'))$('#uploadButton').onclick=()=>upload(form,'url');
  form.onsubmit=async ev=>{ev.preventDefault();if(busy)return;const f=Object.fromEntries(new FormData(form));if(tab==='images'&&!f.url)return msg('이미지를 먼저 업로드하거나 주소를 넣어 주세요.','error');let row;
    if(tab==='posts'){if(editing&&originalMode!=='public'&&f.visibility==='public'&&!confirm('이 글을 공개할까요? 본문과 이미지를 누구나 볼 수 있고 공개 기록이 남을 수 있습니다.'))return;const chosen=form.elements.feedCoverFile.files[0],rawCover=String(f.feedCover||'').trim();if(rawCover&&!chosen&&!RopyPost.imageURL(rawCover))return msg('대표 이미지 주소를 확인해 주세요.','error');f.feedCover=chosen?'':RopyPost.imageURL(rawCover);const inputs=Array.from(form.querySelectorAll('input,select,textarea'));setBusy(true);rich.lock(true);inputs.forEach(n=>n.disabled=true);msg('글 저장 준비 중…');try{f.body=await rich.prepare(mode()!=='public');row=await buildPost(f,item,unlocked);if(chosen){row.feedCover=await savePublicImage(chosen,'글 대표 이미지 업로드');form.elements.feedCover.value=row.feedCover;form.elements.feedCoverFile.value=''}}catch(err){msg(err.message||'글을 저장하지 못했습니다.','error');return}finally{inputs.forEach(n=>n.disabled=false);rich.lock(false);setBusy(false)}}
    else{if(f.tags!==undefined)f.tags=f.tags.split(',').map(s=>s.trim()).filter(Boolean);row={...f,...(x.pairId?{pairId:x.pairId}:{}),id:x.id||id()}}
    const old=RopyOrganize.assign(publicData.settings,getArray(tab),RopyOrganize.folders(publicData.settings,getArray(tab),tab),tab),next=editing?old.map(v=>v.id===x.id?row:v):[...old,row];const updated={...publicData,settings:{...publicData.settings,[RopyOrganize.keys[tab]]:folders,...(tab==='posts'?{postSlugCounters:RopyPostRoutes.counters(publicData.settings,row.slug)}:{})},[tab]:next};if(tab==='posts'&&new TextEncoder().encode(JSON.stringify(updated,null,2)).length>950*1024)return msg('전체 글 저장 용량이 너무 커졌어요. 이미지 파일을 줄이거나 글을 나누어 주세요.','error');await commitPublic(updated,typeName[tab]+' 저장',()=>{if(unlocked){unlocked.body='';unlocked.password=''}show(tab);msg('저장했습니다. 배포가 완료된 후 홈페이지에 표시됩니다.','good')});
  };
}
function validateStorage(next){
  const slugs=new Set();for(const p of next.posts)if(p.slug!==undefined){if(!RopyPostRoutes.valid(p.slug)||slugs.has(p.slug))throw Error('글 주소가 올바르지 않거나 중복됩니다.');slugs.add(p.slug)}
  for(const p of next.posts){if(isProtected(p)){if(!RopyCrypto.valid(p.encrypted)||'body' in p||'password' in p||'newPassword' in p||'sharedInput' in p)throw Error('보호글 본문이 암호화되지 않았습니다. 저장하지 않았습니다.');const allowed=new Set(['id','slug','title','pairId','date','category','folderId','bodyFormat','tags','visibility','passwordMode','encrypted','feedCover']);if((p.feedCover!==undefined&&!RopyPost.imageURL(p.feedCover))||(p.bodyFormat!==undefined&&p.bodyFormat!=='html')||(p.folderId!==undefined&&typeof p.folderId!=='string')||Object.keys(p).some(k=>!allowed.has(k)))throw Error('보호글에 예상하지 못한 데이터가 있습니다. 저장하지 않았습니다.')}else if('password' in p||'newPassword' in p||'sharedInput' in p)throw Error('비밀번호를 저장할 수 없습니다.')}
  if(next.settings.sharedPassword&&!RopyCrypto.valid(next.settings.sharedPassword))throw Error('공통 비밀번호 설정 형식이 올바르지 않습니다.');
  const lock=next.settings.siteLock;if(lock!==undefined&&(!lock||typeof lock.enabled!=='boolean'||typeof lock.revision!=='string'||(lock.verifier!==null&&!RopyCrypto.valid(lock.verifier))||(lock.enabled&&!RopyCrypto.valid(lock.verifier))||Object.keys(lock).some(k=>!['enabled','verifier','revision'].includes(k))))throw Error('홈 잠금 설정 형식이 올바르지 않습니다.');
}
// Materialize a tiny public entry page; no title, body or password is written to it.
async function ensurePostRoute(slug){
  const path=slug+'/index.html',stub=RopyPostRoutes.stub(slug);
  const existing=await api(filePath(pub,path)+'?ref='+encodeURIComponent(pub.branch),{allow404:true});
  if(existing){if(existing.type!=='file')throw Error('글 주소 파일이 이미 사용 중입니다.');const previous=b64ToUtf8(existing.content||'');if(previous===stub)return;if(previous!==RopyPostRoutes.stub(slug,true))throw Error('글 주소 파일이 이미 사용 중입니다.');await putFile(pub,path,utf8ToB64(stub),existing.sha,'글 공유 주소 화면 정리',true);return}
  await putFile(pub,path,utf8ToB64(stub),'','글 공유 주소 생성',true);
}
async function commitPublic(next,message,done){if(busy)return;setBusy(true);msg('GitHub에 저장 중…');try{validateStorage(next);const existingSlugs=new Set(publicData.posts.map(p=>p.slug));for(const p of next.posts)if(RopyPostRoutes.valid(p.slug)&&!existingSlugs.has(p.slug)){await ensurePostRoute(p.slug)}const r=await putFile(pub,'data.json',next,publicSHA,message);publicSHA=r.content.sha;publicData=next;done();trackPublished(next);}catch(err){msg('저장 실패: '+err.message+'\n다른 곳에서 수정했다면 목록을 다시 불러온 후 재시도하세요.','error')}finally{setBusy(false)}}
async function remove(tab,entryId){if(!confirm('이 항목을 삭제할까요? 삭제 후에도 Git 기록에는 이전 내용이 남을 수 있습니다.'))return;const next=getArray(tab).filter(x=>x.id!==entryId);const settings=tab==='pairs'?{...publicData.settings,pinnedPairIds:RopyOrganize.pinnedPairIds(publicData.settings,next)}:publicData.settings;await commitPublic({...publicData,settings,[tab]:next},typeName[tab]+' 삭제',()=>{show(tab);msg('삭제되었습니다.','good')})}
async function upload(form,fieldName){if(busy)return;const file=$('#uploadFile').files[0],ext={'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif','image/avif':'avif'}[file?.type];if(!file||!ext)return msg('PNG, JPG, WEBP, GIF, AVIF 이미지를 선택하세요.','error');if(file.size>6*1024*1024)return msg('먼저 6MB 이하로 이미지를 줄여 주세요.','error');setBusy(true);msg('이미지 메타데이터 제거 및 업로드 중…');try{const cleaned=await RopyImage.prepare(file);const path='uploads/'+id()+'.'+cleaned.ext;await putFile(pub,path,cleaned.base64,'','공개 이미지 업로드',true);form.elements[fieldName].value=path;msg('메타데이터 제거 및 업로드 완료. 항목을 저장하면 홈페이지에 연결됩니다.','good')}catch(err){msg(err.message,'error')}finally{setBusy(false)}}
window.addEventListener('beforeunload',ev=>{if(busy){ev.preventDefault();ev.returnValue=''}});

RopyFresh.startVersionWatch('admin.html',()=>!$('#login').hidden&&!$('#loginForm').elements.token.value&&!busy&&!RopyFresh.editing());

// Ranking reset is a separate server-authorized action; the GitHub token is never sent to Supabase.
function arcadeAdmin(){
  content.innerHTML='<div class="admin-toolbar"><h2>ROPCADE 관리</h2></div><h2>게임 랭킹</h2><p class="sub">등록된 모든 방문자 점수를 삭제합니다. 삭제된 기록은 복구할 수 없습니다.</p><form id="arcadeResetForm"><label class="field"><span>랭킹 초기화 전용 키</span><input name="resetKey" type="password" required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="rop_reset_…"><small>Supabase에서 발급한 초기화 전용 키를 입력하세요.</small></label><div class="editor-actions"><button type="submit" class="danger">전체 랭킹 초기화</button></div></form><p class="sub">처음 한 번만 <a class="back" href="ropcade-reset.sql" target="_blank" rel="noopener noreferrer">초기화용 SQL</a>을 Supabase SQL Editor에서 실행해 전용 키를 발급받으세요.</p>';
  const form=$('#arcadeResetForm');
  form.addEventListener('submit',async ev=>{
    ev.preventDefault();if(busy||!pub||!token)return;
    const cfg=typeof RopcadeConfig==='object'?RopcadeConfig:null;
    if(!cfg||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(cfg.url)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(cfg.key)){msg('랭킹 서버가 아직 연결되지 않았어요.','error');return}
    let resetKey=form.elements.resetKey.value.trim();
    if(!/^rop_reset_(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}){2}$/.test(resetKey)){msg('발급받은 초기화 전용 키 전체를 입력해 주세요.','error');return}
    if(!confirm('모든 방문자의 ROPCADE 랭킹을 초기화할까요? 삭제된 점수는 복구할 수 없습니다.'))return;
    form.elements.resetKey.value='';setBusy(true);msg('랭킹 초기화 중…');
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),15000);
    try{
      const response=await fetch(cfg.url+'/rest/v1/rpc/ropcade_reset_scores',{method:'POST',headers:{apikey:cfg.key,'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({p_reset_key:resetKey}),credentials:'omit',cache:'no-store',signal:controller.signal});
      if(response.status===404){msg('Supabase에서 초기화용 SQL을 먼저 실행해 주세요.','error');return}
      if(response.status===401||response.status===403){msg('초기화 전용 키가 올바르지 않거나 권한이 없어요.','error');return}
      if(!response.ok){const error=await response.json().catch(()=>null);const code=typeof error?.code==='string'&&/^[A-Z0-9]{5,10}$/.test(error.code)?' / '+error.code:'';msg('초기화 요청이 실패했어요. (HTTP '+response.status+code+') 랭킹을 새로고침해 확인해 주세요.','error');return}
      const count=await response.json();
      if(!Number.isInteger(count)||count<0)throw Error('Unexpected result');
      try{localStorage.removeItem('ropy.ropcade.scores.v1')}catch{}
      msg('랭킹 초기화 완료! '+count.toLocaleString('ko-KR')+'개의 기록을 삭제했습니다.','good');
    }catch{msg('초기화 결과를 확인하지 못했어요. 연결 상태와 랭킹을 확인해 주세요.','error')}
    finally{resetKey='';clearTimeout(timeout);setBusy(false)}
  });
}
