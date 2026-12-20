'use strict';
// Shared, strict validation for the public Twitter button and its admin setting.
const RopyLinks=Object.freeze({
  twitter(value){
    const raw=String(value??'').trim();
    if(!raw)return '';
    try{
      const u=new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw)?raw:'https://'+raw);
      if(u.protocol!=='https:'||u.username||u.password||u.port||!['x.com','www.x.com','twitter.com','www.twitter.com','mobile.twitter.com'].includes(u.hostname.toLowerCase()))return '';
      return u.href;
    }catch{return ''}
  }
});
