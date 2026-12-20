'use strict';
// Folder and category metadata are independent of post contents and encryption.
const RopyOrganize=(()=>{
  const keys={pairs:'pairFolders',posts:'postFolders',images:'imageFolders'};
  const arr=x=>Array.isArray(x)?x:[];
  const str=x=>typeof x==='string'?x:'';
  const nameKey=x=>str(x).trim().normalize('NFKC').toLowerCase();
  function folders(settings={},entries=[],type='pairs'){
    if(type==='pairs')return RopyPair.folders(settings,entries);
    const seen=new Set();
    return arr(settings[keys[type]]).filter(f=>f&&str(f.id)&&str(f.name).trim()&&!seen.has(f.id)&&seen.add(f.id)).map(f=>({id:f.id,name:f.name.trim(),defaultOpen:f.defaultOpen!==false}));
  }
  function selected(item,settings={},list=[],type='pairs'){
    if(type==='pairs')return RopyPair.folderId(item,settings,list);
    return list.some(f=>f.id===item.folderId)?item.folderId:'';
  }
  function assign(settings,entries,list,type){
    if(type==='pairs'&&!Array.isArray(settings.pairFolders))return arr(entries).map(p=>({...p,folderId:selected(p,settings,list,type)}));
    return arr(entries);
  }
  function groups(settings,entries,type){
    const list=folders(settings,entries,type),groups=list.map(f=>({...f,entries:[]}));
    const byId=new Map(groups.map(f=>[f.id,f]));
    const other={id:'',name:'미분류',defaultOpen:settings?.unassignedFolderOpen?.[type]!==false,entries:[]};
    arr(entries).forEach(x=>(byId.get(selected(x,settings,list,type))||other).entries.push(x));
    if(other.entries.length)groups.push(other);
    return groups;
  }
  function nameError(name,list,except=''){
    if(!str(name).trim()||name.length>60)return '이름을 1~60자로 입력해 주세요.';
    const key=nameKey(name);
    if(key==='미분류'||list.some(f=>f.id!==except&&nameKey(f.name)===key))return '이미 사용 중인 이름이에요.';
    return '';
  }
  function categories(settings={},posts=[]){
    const source=Array.isArray(settings.postCategories)?settings.postCategories:['소설','로그','설정','기타'];
    // Also retain any preexisting category not in a saved list.
    const seen=new Set();
    return [...source,...arr(posts).map(p=>p.category)].filter(c=>str(c).trim()&&c!=='미분류'&&!seen.has(nameKey(c))&&seen.add(nameKey(c))).map(c=>c.trim());
  }
  function categoryError(name,list,except=''){return nameError(name,list.map(c=>({id:c,name:c})),except)}
  function folderLabel(item,settings,entries,type){const list=folders(settings,entries,type);return list.find(f=>f.id===selected(item,settings,list,type))?.name||'미분류'}
  return Object.freeze({keys,folders,selected,assign,groups,nameError,categories,categoryError,folderLabel});
})();
