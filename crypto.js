'use strict';
// Each protected entry uses a distinct random salt & nonce. No password is stored.
globalThis.RopyCrypto=(()=>{
  const VERSION='ropy-aes-gcm-v1', ITERATIONS=600000, MIN_LENGTH=12;
  const encoder=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true});
  const b64=bytes=>{let chars='';for(let i=0;i<bytes.length;i+=16384)chars+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(chars)};
  const bytes=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
  const isProtected=post=>post?.visibility==='protected'||Boolean(post?.encrypted);
  function valid(encrypted){return encrypted?.version===VERSION&&encrypted?.iterations===ITERATIONS&&typeof encrypted.salt==='string'&&typeof encrypted.iv==='string'&&typeof encrypted.ciphertext==='string';}
  async function key(password,salt){const keyMaterial=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:ITERATIONS},keyMaterial,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
  const aad=id=>encoder.encode(VERSION+':'+id);
  async function encrypt(body,password,id){if(typeof password!=='string'||Array.from(password).length<MIN_LENGTH)throw Error('비밀번호는 12자 이상으로 설정해 주세요.');if(typeof body!=='string'||!id)throw Error('본문 또는 글 ID가 올바르지 않습니다.');const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));const k=await key(password,salt);const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(id),tagLength:128},k,encoder.encode(body));return {version:VERSION,iterations:ITERATIONS,salt:b64(salt),iv:b64(iv),ciphertext:b64(new Uint8Array(ciphertext))}}
  async function decrypt(encrypted,password,id){if(!valid(encrypted)||typeof password!=='string'||!id)throw Error('보호글 형식이 올바르지 않습니다.');const salt=bytes(encrypted.salt),iv=bytes(encrypted.iv),ciphertext=bytes(encrypted.ciphertext);if(salt.length!==16||iv.length!==12||ciphertext.length<16)throw Error('보호글 데이터가 올바르지 않습니다.');const k=await key(password,salt);const result=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad(id),tagLength:128},k,ciphertext);return decoder.decode(result)}
  return Object.freeze({encrypt,decrypt,isProtected,valid,MIN_LENGTH});
})();
