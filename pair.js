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
  function normalize(p={}){
    return {name:str(p.name),cover:str(p.cover),charA:str(p.charA),charB:str(p.charB),imageA:str(p.imageA),imageB:str(p.imageB),
      commonRows:rows(p.commonRows),rowsA:rows(p.rowsA,p.profileA),rowsB:rows(p.rowsB,p.profileB),coverToggles:toggles(p.coverToggles),togglesA:toggles(p.togglesA),togglesB:toggles(p.togglesB),
      folderId:str(p.folderId),colorA:color(p.colorA),colorB:color(p.colorB),anniversary:str(p.anniversary),relation:str(p.relation),tags:arr(p.tags).filter(t=>typeof t==='string')};
  }
  function picture(value,label,preview){
    const url=imageURL(value,preview);
    return url?'<img class="pair-wiki-image" src="'+esc(url)+'" alt="'+esc(label)+'" loading="lazy">':'';
  }
  function foldMarkup(list,preview){
    return list.map(t=>'<details class="pair-wiki-fold"'+(t.open?' open':'')+'><summary>'+esc(t.title)+'<span class="pair-fold-arrow" aria-hidden="true"></span></summary><div class="pair-wiki-fold-body">'+picture(t.image,t.title+' 이미지',preview)+(t.body.trim()?'<div class="pair-wiki-copy">'+esc(t.body)+'</div>':'')+'</div></details>').join('');
  }
  function table(list){
    return list.length?'<table class="pair-wiki-table"><tbody>'+list.map(r=>'<tr><th scope="row">'+esc(r.label||'항목')+'</th><td>'+esc(r.value)+'</td></tr>').join('')+'</tbody></table>':'';
  }
  function character(name,image,fields,folds,fallback,preview,headerColor){
    if(!name.trim()&&!image.trim()&&!fields.length&&!folds.length)return '';
    const label=name.trim()||fallback;
    return '<article class="pair-wiki-card"><h3 class="pair-wiki-card-title" data-pair-header-color="'+esc(headerColor)+'">'+esc(label)+'</h3>'+picture(image,label+' 이미지',preview)+foldMarkup(folds,preview)+table(fields)+'</article>';
  }
  function render(raw,options={}){
    const p=normalize(raw),preview=Boolean(options.preview);
    const a=character(p.charA,p.imageA,p.rowsA,p.togglesA,'캐릭터 A',preview,p.colorA),b=character(p.charB,p.imageB,p.rowsB,p.togglesB,'캐릭터 B',preview,p.colorB);
    const mainImage=picture(p.cover,p.name+' 대표 이미지',preview),mainFolds=foldMarkup(p.coverToggles,preview);
    const commonTable=table(p.commonRows);
    const mainCard=mainImage||mainFolds||commonTable?'<aside class="pair-wiki-card pair-wiki-main-image">'+mainImage+mainFolds+commonTable+'</aside>':'';
    let anniversary='';
    if(p.anniversary){
      const start=new Date(p.anniversary+'T00:00:00'),today=new Date();today.setHours(0,0,0,0);
      const diff=Math.round((today-start)/86400000);
      if(Number.isFinite(diff))anniversary='<div class="pair-anniversary"><span class="pair-meta-label">기념일</span><span class="tag">'+(diff>=0?'D+':'D')+diff+'</span></div>';
    }
    const tagMarkup=p.tags.length?'<div class="pair-meta-tags"><span class="pair-meta-label">태그</span><div class="tag-list">'+p.tags.map(t=>'<span class="tag">'+esc(t)+'</span>').join('')+'</div></div>':'';
    const summary=anniversary+tagMarkup+(p.relation.trim()?'<h2>관계성</h2><div class="pair-wiki-copy">'+esc(p.relation)+'</div>':'');
    return '<div class="pair-wiki-document">'+((mainCard||summary)?'<div class="pair-wiki-overview'+(mainCard&&summary?' has-both':'')+'">'+mainCard+(summary?'<div class="pair-wiki-summary">'+summary+'</div>':'')+'</div>':'')+((a||b)?'<div class="pair-character-grid'+(a&&b?'':' single')+'">'+a+b+'</div>':'')+'</div>';
  }
  function searchText(raw){
    const p=normalize(raw);
    return [p.charA,p.charB,p.relation,...p.commonRows.flatMap(r=>[r.label,r.value]),...p.rowsA.flatMap(r=>[r.label,r.value]),...p.rowsB.flatMap(r=>[r.label,r.value]),...p.coverToggles.flatMap(t=>[t.title,t.body]),...p.togglesA.flatMap(t=>[t.title,t.body]),...p.togglesB.flatMap(t=>[t.title,t.body])].join(' ');
  }
  return Object.freeze({normalize,render,imageURL,searchText,folders,folderId,groups,color,applyColors});
})();
