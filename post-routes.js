'use strict';
// Stable article addresses. Counters are never decremented, even after deletion.
const RopyPostRoutes=(()=>{
  const pattern=/^ropstype(\d{6})-([1-9]\d*)$/;
  const valid=slug=>typeof slug==='string'&&pattern.test(slug)&&Number.isSafeInteger(Number(slug.split('-')[1]));
  function today(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
  function dateCode(value){
    const date=typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)?value:today();
    return date.slice(2).replace(/-/g,'');
  }
  function allocate(settings,posts,value){
    const day=dateCode(value);
    let n=Number(settings?.postSlugCounters?.[day]);
    if(!Number.isSafeInteger(n)||n<0)n=0;
    for(const p of posts||[]){if(valid(p.slug)&&p.slug.startsWith('ropstype'+day+'-'))n=Math.max(n,Number(p.slug.split('-')[1]))}
    if(n>=Number.MAX_SAFE_INTEGER)throw Error('글 주소 번호를 더 만들 수 없습니다.');
    return 'ropstype'+day+'-'+(n+1);
  }
  function counters(settings,slug){
    if(!valid(slug))throw Error('글 주소 형식이 올바르지 않습니다.');
    const [,day,raw]=slug.match(pattern),old=settings?.postSlugCounters||{},n=Number(old[day]);
    return {...old,[day]:Math.max(Number.isSafeInteger(n)&&n>=0?n:0,Number(raw))};
  }
  function pathSlug(path){const last=String(path||'').replace(/\/$/,'').split('/').pop();return valid(last)?last:''}
  function basePath(path){const p=String(path||'/');if(pathSlug(p))return p.replace(/ropstype\d{6}-[1-9]\d*\/?$/,'');if(p.endsWith('/index.html'))return p.slice(0,-10);return p.endsWith('/')?p:p.slice(0,p.lastIndexOf('/')+1)}
  function requestedSlug(loc){const query=new URLSearchParams(loc.search).get('post');return pathSlug(loc.pathname)||(valid(query)?query:'')}
  function shareURL(loc,post){const base=new URL(basePath(loc.pathname),loc.origin);if(valid(post?.slug))return new URL(post.slug,base).href;base.hash='text/'+encodeURIComponent(post.id);return base.href}
  function stub(slug,legacy=false){
    if(!valid(slug))throw Error('글 주소 형식이 올바르지 않습니다.');
    const target='../?post='+slug;
    return '<!doctype html>\n<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>ROPY · ROPSTYPE</title><meta http-equiv="refresh" content="0; url='+target+'"></head><body>'+(legacy?'<a href="'+target+'">글 열기</a>':'')+'</body></html>\n';
  }
  return Object.freeze({valid,allocate,counters,pathSlug,basePath,requestedSlug,shareURL,stub});
})();
