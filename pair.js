'use strict';
// Shared by public pair documents and the admin preview.
const RopyPair=(()=>{
  const str=v=>typeof v==='string'?v:'';
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const arr=v=>Array.isArray(v)?v:[];
  function imageURL(value,preview=false){
    const raw=str(value).trim();if(!raw)return '';
    if(preview&&/^data:image\/(?:png|jpeg|webp|gif|avif);base64,[a-z0-9+/=]+$/i.test(raw))return raw;
    if(raw.startsWith('//')||/^[a-z][a-z0-9+.-]*:/i.test(raw)&&!/^https?:\/\//i.test(raw))return '';
    try{const u=new URL(raw,location.href);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?raw:''}catch{return ''}
  }
  const rows=(value,legacy)=>Array.isArray(value)?value.map(r=>({label:str(r?.label).trim(),value:str(r?.value)})).filter(r=>r.label||r.value.trim()):(str(legacy).trim()?[{label:'프로필',value:legacy}]:[]);
  const toggles=value=>arr(value).map(t=>({title:str(t?.title).trim()||'더 보기',body:str(t?.body),image:str(t?.image),open:Boolean(t?.open)})).filter(t=>t.body.trim()||t.image.trim());
  const color=v=>/^#[0-9a-f]{6}$/i.test(str(v))?v.toLowerCase():'';
  const firstTag=p=>arr(p.tags).map(t=>str(t).trim()).find(t=>t&&t.length<=60&&t!=='미분류')||'';
  const tagKey=name=>name.normalize('NFKC').toLowerCase();
  function folders(settings={},pairs=[]){
    const seen=new Set();
    if(!Array.isArray(settings.pairFolders)){
      const result=[];
      for(const p of arr(pairs)){
        const name=firstTag(p),key=tagKey(name);
        if(name&&!seen.has(key)){seen.add(key);result.push({id:'legacy-folder-'+key,name,defaultOpen:true});}
      }
      return result;
    }
    return arr(settings.pairFolders).filter(f=>f&&str(f.id)&&str(f.name).trim()&&!seen.has(f.id)&&seen.add(f.id)).map(f=>({id:f.id,name:f.name.trim(),defaultOpen:f.defaultOpen!==false}));
  }
  function folderId(p,settings={},list=[]){
    if(Array.isArray(settings.pairFolders)||typeof p.folderId==='string')return list.some(f=>f.id===p.folderId)?p.folderId:'';
    const name=firstTag(p);
    return name&&list.find(f=>tagKey(f.name)===tagKey(name))?.id||'';
  }
  function groups(settings,pairs){
    const result=folders(settings,pairs).map(f=>({...f,pairs:[]}));
    const byId=new Map(result.map(f=>[f.id,f]));
    const other={id:'',name:'미분류',defaultOpen:settings?.unassignedFolderOpen?.pairs!==false,pairs:[]};
    arr(pairs).forEach(p=>(byId.get(folderId(p,settings,result))||other).pairs.push(p));
    if(other.pairs.length)result.push(other);
    return result;
  }
  function applyColors(root,theme){
    root.querySelectorAll('[data-pair-header-color]').forEach(node=>{
      const custom=color(node.dataset.pairHeaderColor),c=custom||color(theme);
      if(!c)return;
      const rgb=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
      const lum=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
      node.style.setProperty('--pair-header-color',c);
      node.style.setProperty('--pair-header-text',custom&&lum>.179?'#15151c':'#ffffff');
    });
  }
  const legacyKo=fields=>fields.find(r=>['이름','본명','한글 이름'].includes(r.label.trim())&&/[가-힣]/.test(r.value))?.value.trim()||'';
  function profileNames(ko,foreign,fields){
    const original=str(foreign).trim(),korean=str(ko).trim()||legacyKo(fields);
    return {ko:korean||(!original||/[가-힣]/.test(original)?original:''),foreign:korean!==original&&(!/[가-힣]/.test(original)||Boolean(korean))?original:''};
  }
  function normalize(p={}){
    return {name:str(p.name),cover:str(p.cover),charA:str(p.charA),charB:str(p.charB),charKoA:str(p.charKoA),charKoB:str(p.charKoB),imageA:str(p.imageA),imageB:str(p.imageB),
      commonRows:rows(p.commonRows),rowsA:rows(p.rowsA,p.profileA),rowsB:rows(p.rowsB,p.profileB),coverToggles:toggles(p.coverToggles),togglesA:toggles(p.togglesA),togglesB:toggles(p.togglesB),
      promptAppearanceA:str(p.promptAppearanceA),promptCostumeA:str(p.promptCostumeA),promptAppearanceB:str(p.promptAppearanceB),promptCostumeB:str(p.promptCostumeB),
      folderId:str(p.folderId),colorA:color(p.colorA),colorB:color(p.colorB),anniversary:str(p.anniversary),relation:str(p.relation),tags:arr(p.tags).filter(t=>typeof t==='string')};
  }
  // A fresh URL avoids serving the old cached version of an in-place cleaned upload.
  function freshUploadURL(raw){
    if(!raw||raw.startsWith('data:'))return raw;
    try{
      const u=new URL(raw,location.href),base=new URL('uploads/',location.href);
      if(u.origin===base.origin&&u.pathname.startsWith(base.pathname)){u.searchParams.set('clean','20261221');return u.href}
    }catch{}
    return raw;
  }
  function picture(value,label,preview){
    const url=freshUploadURL(imageURL(value,preview));
    return url?'<img class="pair-wiki-image" src="'+esc(url)+'" alt="'+esc(label)+'" loading="lazy">':'';
  }
  function foldMarkup(list,preview){
    return list.map(t=>'<details class="pair-wiki-fold"'+(t.open?' open':'')+'><summary>'+esc(t.title)+'<span class="pair-fold-arrow" aria-hidden="true"></span></summary><div class="pair-wiki-fold-body">'+picture(t.image,t.title+' 이미지',preview)+(t.body.trim()?'<div class="pair-wiki-copy">'+esc(t.body)+'</div>':'')+'</div></details>').join('');
  }
  function table(list){
    return list.length?'<table class="pair-wiki-table"><tbody>'+list.map(r=>'<tr><th scope="row">'+esc(r.label||'항목')+'</th><td>'+esc(r.value)+'</td></tr>').join('')+'</tbody></table>':'';
  }
  function promptPanel(appearance,costume){
    function part(key,label,value){
      return '<div class="pair-prompt-part"><div class="pair-prompt-head"><span>'+label+'</span><button type="button" data-prompt-copy="'+key+'" aria-label="'+label+' prompt copy"'+(value.trim()?'':' disabled')+'>COPY</button></div><div class="pair-prompt-text" data-prompt-part="'+key+'">'+esc(value.trim()?value:'')+'</div></div>';
    }
    return '<div class="pair-prompt-panel"><button class="pair-prompt-toggle" type="button" aria-expanded="false">Prompt copy<span class="pair-fold-arrow" aria-hidden="true"></span></button><div class="pair-prompt-body" hidden>'+part('appearance','Character',appearance)+part('costume','Costume',costume)+'<button type="button" class="pair-prompt-all" data-prompt-copy="all"'+(appearance.trim()||costume.trim()?'':' disabled')+'>All copy</button><span class="pair-prompt-status" role="status" aria-live="polite"></span></div></div>';
  }
  function combinePrompts(appearance,costume){
    const a=appearance.trim(),b=costume.trim();
    return a&&b?a.replace(/,\s*$/,'')+', '+b.replace(/^,\s*/,''):a||b;
  }
  async function copyText(text){
    if(navigator.clipboard?.writeText){try{await navigator.clipboard.writeText(text);return true}catch{}}
    const input=document.createElement('textarea');input.value=text;input.style.cssText='position:fixed;left:-9999px;top:0';input.setAttribute('readonly','');const active=document.activeElement;document.body.append(input);input.select();try{return document.execCommand('copy')}catch{return false}finally{input.remove();active?.focus?.()}
  }
  function bindCopies(root){
    root.querySelectorAll('.pair-prompt-panel').forEach(panel=>{
      const toggle=panel.querySelector('.pair-prompt-toggle'),body=panel.querySelector('.pair-prompt-body');
      if(toggle&&body){
        toggle.onclick=()=>{
          const willOpen=toggle.getAttribute('aria-expanded')!=='true';
          toggle.setAttribute('aria-expanded',String(willOpen));
          body.hidden=!willOpen;
        };
      }
      const value=key=>panel.querySelector('[data-prompt-part="'+key+'"]')?.textContent||'';
      const status=panel.querySelector('.pair-prompt-status');let timer;
      panel.querySelectorAll('[data-prompt-copy]').forEach(btn=>{
        btn.onclick=async()=>{
          const key=btn.dataset.promptCopy;
          const prompt=key==='all'?combinePrompts(value('appearance'),value('costume')):value(key);
          if(!prompt.trim())return;
          const ok=await copyText(prompt);
          status.textContent=ok?'':'복사하지 못했어요. 텍스트를 직접 선택해 복사해 주세요.';
          clearTimeout(timer);timer=setTimeout(()=>{status.textContent=''},2400);
        };
      });
    });
  }
  function character(ko,name,image,fields,folds,fallback,preview,headerColor,appearance,costume){
    if(!ko.trim()&&!name.trim()&&!image.trim()&&!fields.length&&!folds.length&&!appearance.trim()&&!costume.trim())return '';
    const names=profileNames(ko,name,fields),label=names.ko||names.foreign||fallback;
    const title='<span class="pair-name-primary">'+esc(label)+'</span>'+(names.ko&&names.foreign&&names.ko!==names.foreign?'<span class="pair-name-foreign">'+esc(names.foreign)+'</span>':'');
    return '<div class="pair-character-column"><article class="pair-wiki-card"><h3 class="pair-wiki-card-title" data-pair-header-color="'+esc(headerColor)+'">'+title+'</h3>'+picture(image,label+' 이미지',preview)+foldMarkup(folds,preview)+table(fields)+'</article>'+promptPanel(appearance,costume)+'</div>';
  }
  function dayCount(value,now=new Date()){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(str(value)))return '';
    const start=new Date(value+'T00:00:00'),today=new Date(now);
    today.setHours(0,0,0,0);
    const diff=Math.round((today-start)/86400000);
    return Number.isFinite(diff)?(diff>=0?'D+'+(diff+1):'D'+diff):'';
  }
  // The same compact world roster is used on the directory, detail page, and admin preview.
  function listEntry(raw,settings={},currentId='',preview=false,compact=false){
    const pinned=arr(settings.pinnedPairIds).includes(raw.id),dday=dayCount(raw.anniversary),current=raw.id===currentId;
    const tag=preview?'div':'a',attrs=preview?'':' href="#pair/'+encodeURIComponent(raw.id)+'"'+(current?' aria-current="page"':'');
    const pin=pinned?'<span class="pair-pin" title="고정된 페어" role="img" aria-label="고정된 페어">'+RopyOrganize.pinIcon+'</span>':'';
    const name='<h3>'+esc(raw.name||'페어 이름')+'</h3>';
    const heading=compact?pin+name:name+(dday?'<span class="pair-card-dday">♡'+dday+'</span>':'');
    return '<'+tag+' class="pair-card wiki-pair-entry'+(current?' is-current':'')+'"'+attrs+'>'+(compact?'':pin)+'<div class="pair-card-copy"><div class="pair-card-heading">'+heading+'</div>'+(compact?'':'<p>'+esc([str(raw.charKoA).trim(),str(raw.charKoB).trim()].filter(Boolean).join(' × '))+'</p>')+'</div></'+tag+'>';
  }
  function worldList(group,settings={},options={}){
    const entries=RopyOrganize.orderPairs(settings,arr(group.entries)),preview=Boolean(options.preview),compact=Boolean(options.currentId);
    return '<section class="wiki-pair-list'+(compact?' wiki-pair-list-compact':'')+'" data-wiki-pair-list="'+esc(group.id||'')+'"><h2 class="pair-folder-name">'+esc(group.name||'미분류')+'</h2>'+(entries.length?'<div class="pair-grid'+(preview?'':' folder-scroll-list')+'">'+entries.map(p=>listEntry(p,settings,options.currentId,preview,compact)).join('')+'</div>':'<p class="wiki-pair-list-empty">아직 등록된 페어가 없어요.</p>')+'</section>';
  }
  function render(raw,options={}){
    const p=normalize(raw),preview=Boolean(options.preview);
    const a=character(p.charKoA,p.charA,p.imageA,p.rowsA,p.togglesA,'캐릭터 A',preview,p.colorA,p.promptAppearanceA,p.promptCostumeA),b=character(p.charKoB,p.charB,p.imageB,p.rowsB,p.togglesB,'캐릭터 B',preview,p.colorB,p.promptAppearanceB,p.promptCostumeB);
    const mainFolds=foldMarkup(p.coverToggles,preview);
    const commonTable=table(p.commonRows);
    const commonCard=mainFolds||commonTable?'<aside class="pair-wiki-card pair-wiki-common">'+commonTable+mainFolds+'</aside>':'';
    const dday=dayCount(p.anniversary);
    const anniversary=dday?'<tr><th scope="row">기념일</th><td><span class="pair-meta-day">'+esc(dday)+'</span></td></tr>':'';
    const tagMarkup=p.tags.length?'<tr><th scope="row">태그</th><td><div class="tag-list">'+p.tags.map(t=>'<span class="tag">'+esc(t)+'</span>').join('')+'</div></td></tr>':'';
    const summary=anniversary+tagMarkup;
    const memo=p.relation.trim()?'<section class="pair-memo"><h2>메모</h2><div class="pair-wiki-copy">'+esc(p.relation)+'</div></section>':'';
    return '<div class="pair-wiki-document" aria-label="'+esc(p.name.trim()||'페어')+'">'+(summary?'<table class="pair-meta-table" aria-label="기념일과 태그"><tbody>'+summary+'</tbody></table>':'')+commonCard+((a||b)?'<div class="pair-character-grid'+(a&&b?'':' single')+'">'+a+b+'</div>':'')+memo+'</div>';
  }
  function searchText(raw){
    const p=normalize(raw);
    return [p.charKoA,p.charKoB,p.charA,p.charB,p.relation,...p.commonRows.flatMap(r=>[r.label,r.value]),...p.rowsA.flatMap(r=>[r.label,r.value]),...p.rowsB.flatMap(r=>[r.label,r.value]),...p.coverToggles.flatMap(t=>[t.title,t.body]),...p.togglesA.flatMap(t=>[t.title,t.body]),...p.togglesB.flatMap(t=>[t.title,t.body])].join(' ');
  }
  return Object.freeze({normalize,render,imageURL,searchText,folders,folderId,groups,color,applyColors,bindCopies,freshUploadURL,dayCount,profileNames,listEntry,worldList});
})();
