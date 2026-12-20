'use strict';
// Always request a fresh published response; the CDN can still be waiting for a deployment.
const RopyFresh=Object.freeze({
  async get(path){const url=new URL(path,location.href);url.searchParams.set('_fresh',Date.now()+'-'+Math.random().toString(36).slice(2));const response=await fetch(url.href,{cache:'no-store'});if(!response.ok)throw Error('공개 홈페이지 데이터를 불러오지 못했어요.');return response},
  editing(){return Boolean(document.activeElement?.matches('input,textarea,select,[contenteditable="true"]'))},
  startVersionWatch(path,canReload){
    const signature=doc=>Array.from(doc.querySelectorAll('link[rel="stylesheet"][href],script[src]')).map(n=>n.getAttribute(n.tagName==='SCRIPT'?'src':'href')).join('|');
    const loaded=signature(document);let lastCheck=0,checking=false;
    async function check(){
      if(document.hidden||checking||!canReload()||Date.now()-lastCheck<10000)return;
      checking=true;lastCheck=Date.now();
      try{
        const html=await (await RopyFresh.get(path)).text();
        const latest=signature(new DOMParser().parseFromString(html,'text/html'));
        if(!latest||latest===loaded||!canReload())return;
        // Avoid repeated reloads if the CDN is temporarily serving different releases.
        const url=new URL(location.href),previous=Number(url.searchParams.get('_update')||0);
        if(Date.now()-previous<120000)return;
        url.searchParams.set('_update',String(Date.now()));location.replace(url.href);
      }catch{/* A temporary network error must not interrupt reading or editing. */}
      finally{checking=false}
    }
    check();window.addEventListener('focus',check);window.addEventListener('pageshow',check);
    document.addEventListener('visibilitychange',check);setInterval(check,45000);
  }
});
