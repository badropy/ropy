'use strict';
// Remove descriptive metadata locally, before any upload. Preserve compressed pixels,
// animation timing/looping, color profiles, transparency, and only the orientation value.
const RopyImage=(()=>{
  const LIMIT=6*1024*1024;
  const fail=()=>{throw Error('이미지 형식이 손상되었거나 지원되지 않아요. 원본은 업로드하지 않았습니다.')};
  const ascii=(b,p,n)=>String.fromCharCode(...b.subarray(p,p+n));
  const enc=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
  const concat=parts=>{const result=new Uint8Array(parts.reduce((n,b)=>n+b.length,0));let p=0;for(const b of parts){result.set(b,p);p+=b.length}return result};
  const u16=(b,p)=>b[p]*256+b[p+1];
  const u32=(b,p)=>new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(p);
  const le32=(b,p)=>new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(p,true);
  const u32bytes=(n,le=false)=>{const a=new Uint8Array(4);new DataView(a.buffer).setUint32(0,n,le);return a};
  const eq=(b,p,s)=>ascii(b,p,s.length)===s;
  function orientation(tiff){
    try{
      if(tiff.length<8)return 0;
      const h=ascii(tiff,0,2),little=h==='II';if(!little&&h!=='MM')return 0;
      const d=new DataView(tiff.buffer,tiff.byteOffset,tiff.byteLength);
      if(d.getUint16(2,little)!==42)return 0;
      const p=d.getUint32(4,little),num=d.getUint16(p,little);
      if(p+2+num*12+4>tiff.length)return 0;
      for(let i=0;i<num;i++){const n=p+2+i*12;if(d.getUint16(n,little)===0x112&&d.getUint16(n+2,little)===3&&d.getUint32(n+4,little)===1){const v=d.getUint16(n+8,little);return v>=2&&v<=8?v:0}}
    }catch{}return 0;
  }
  function tiffOrientation(v){return Uint8Array.from([73,73,42,0,8,0,0,0,1,0,0x12,1,3,0,1,0,0,0,v,0,0,0,0,0,0,0])}
  const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0});
  function pngChunk(name,data){const body=concat([enc(name),data]);let c=0xffffffff;for(const t of body)c=crcTable[(c^t)&255]^(c>>>8);return concat([u32bytes(data.length),body,u32bytes((c^0xffffffff)>>>0)])}
  function png(b){
    const signature=[137,80,78,71,13,10,26,10];if(b.length<20||!signature.every((v,i)=>b[i]===v))fail();
    const keep=new Set(['IHDR','PLTE','IDAT','IEND','tRNS','cHRM','gAMA','iCCP','sBIT','sRGB','bKGD','acTL','fcTL','fdAT','cICP','mDCv','cLLi']);
    const out=[b.subarray(0,8)];let p=8,ended=false,header=false,image=false,orient=0;
    while(p+12<=b.length){const len=u32(b,p),name=ascii(b,p+4,4),end=p+12+len;if(end>b.length||!(/^[a-zA-Z]{4}$/.test(name)))fail();if(!header&&name!=='IHDR')fail();if(name==='IHDR'){if(header||len!==13)fail();header=true}
      if(name==='IDAT')image=true;
      if(name==='eXIf'){const v=orientation(b.subarray(p+8,p+8+len));if(v&&!orient){orient=v;out.push(pngChunk('eXIf',tiffOrientation(v)))}}
      else if(keep.has(name))out.push(b.subarray(p,end));
      else if(name[0]===name[0].toUpperCase())fail(); // unknown critical chunk
      p=end;if(name==='IEND'){if(len!==0)fail();ended=true;break}
    }
    if(!header||!image||!ended)fail();return concat(out);
  }
  function jpegSegment(marker,data){const len=data.length+2;return concat([Uint8Array.from([255,marker,len>>8,len&255]),data])}
  function jpeg(b){
    if(b.length<4||b[0]!==255||b[1]!==216)fail();
    const out=[b.subarray(0,2)];let p=2,scan=false,ended=false,orient=0;
    const valid=new Set([0xc0,0xc1,0xc2,0xc3,0xc4,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcc,0xcd,0xce,0xcf,0xda,0xdb,0xdc,0xdd,0xde,0xdf]);
    while(p<b.length){const start=p;if(b[p]!==255)fail();while(p<b.length&&b[p]===255)p++;if(p>=b.length)fail();const marker=b[p++];
      if(marker===0xd9){out.push(Uint8Array.from([255,217]));ended=true;break}
      if(marker===0xd8||marker===0||marker>=0xd0&&marker<=0xd7||p+2>b.length)fail();
      const len=u16(b,p),end=p+len;if(len<2||end>b.length)fail();const payload=b.subarray(p+2,end);
      if(marker===0xe0&&eq(payload,0,'JFIF\0'))out.push(jpegSegment(0xe0,Uint8Array.from([74,70,73,70,0,1,1,0,0,1,0,1,0,0])));
      else if(marker===0xe1&&eq(payload,0,'Exif\0\0')){const v=orientation(payload.subarray(6));if(v&&!orient){orient=v;out.push(jpegSegment(0xe1,concat([enc('Exif\0\0'),tiffOrientation(v)])))}}
      else if(marker===0xe2&&payload.length>=14&&eq(payload,0,'ICC_PROFILE\0'))out.push(b.subarray(start,end));
      else if(marker===0xee&&payload.length>=12&&eq(payload,0,'Adobe'))out.push(jpegSegment(0xee,payload.subarray(0,12)));
      else if(marker>=0xe0&&marker<=0xef||marker===0xfe){} // metadata
      else if(valid.has(marker))out.push(b.subarray(start,end));
      else fail();
      p=end;
      if(marker===0xda){scan=true;const s=p;while(p<b.length){if(b[p++]!==255)continue;const mark=p-1;while(p<b.length&&b[p]===255)p++;if(p>=b.length)fail();const m=b[p];if(m===0||m>=0xd0&&m<=0xd7){p++;continue}p=mark;break}if(p===b.length)fail();out.push(b.subarray(s,p))}
    }
    if(!scan||!ended)fail();return concat(out);
  }
  function riffChunk(name,payload){return concat([enc(name),u32bytes(payload.length,true),payload,payload.length%2?new Uint8Array(1):new Uint8Array(0)])}
  function riffParts(b,start,end){
    const parts=[];let p=start;while(p<end){if(p+8>end)fail();const name=ascii(b,p,4),size=le32(b,p+4),next=p+8+size+(size%2);if(next>end)fail();parts.push({name,data:b.subarray(p+8,p+8+size)});p=next}return parts;
  }
  function webp(b){
    if(b.length<12||!eq(b,0,'RIFF')||!eq(b,8,'WEBP'))fail();const end=le32(b,4)+8;if(end>b.length||end<12)fail();
    const parts=riffParts(b,12,end);let orient=0,hasImage=false;for(const x of parts)if(x.name==='EXIF'){const raw=eq(x.data,0,'Exif\0\0')?x.data.subarray(6):x.data;orient=orient||orientation(raw)}
    const out=[];
    for(const x of parts){
      if(x.name==='VP8X'){if(x.data.length!==10)fail();const d=x.data.slice();d[0]=(d[0]&~0x0c)|(orient?0x08:0);out.push(riffChunk(x.name,d))}
      else if(x.name==='ANMF'){if(x.data.length<16)fail();const inner=riffParts(x.data,16,x.data.length).filter(c=>['ALPH','VP8 ','VP8L'].includes(c.name));if(!inner.some(c=>c.name==='VP8 '||c.name==='VP8L'))fail();hasImage=true;out.push(riffChunk('ANMF',concat([x.data.subarray(0,16),...inner.map(c=>riffChunk(c.name,c.data))])))}
      else if(['VP8 ','VP8L','ALPH','ANIM','ICCP'].includes(x.name)){if(x.name==='VP8 '||x.name==='VP8L')hasImage=true;out.push(riffChunk(x.name,x.data))}
    }
    if(!hasImage)fail();if(orient&&parts.some(x=>x.name==='VP8X'))out.push(riffChunk('EXIF',tiffOrientation(orient)));
    const payload=concat([enc('WEBP'),...out]);return concat([enc('RIFF'),u32bytes(payload.length,true),payload]);
  }
  function gif(b){
    if(b.length<14||!(eq(b,0,'GIF87a')||eq(b,0,'GIF89a')))fail();
    let p=13;if(b[10]&128)p+=3*(2<< (b[10]&7));if(p>b.length)fail();
    const out=[b.subarray(0,p)];let frames=0,ended=false;
    function blocks(start){let at=start;while(at<b.length){const n=b[at++];if(n===0)return at;if(at+n>b.length)fail();at+=n}fail()}
    while(p<b.length){const start=p,mark=b[p++];if(mark===0x3b){out.push(b.subarray(start,p));ended=true;break}
      if(mark===0x2c){if(p+9>b.length)fail();const packed=b[p+8];p+=9;if(packed&128)p+=3*(2<<(packed&7));if(p>=b.length)fail();p++;p=blocks(p);out.push(b.subarray(start,p));frames++;continue}
      if(mark!==0x21||p>=b.length)fail();const label=b[p++];
      if(label===0xf9){if(p+6>b.length||b[p]!==4||b[p+5]!==0)fail();p+=6;out.push(b.subarray(start,p));continue}
      const end=blocks(p);
      if(label===0xff&&end-p===17&&b[p]===11&&(eq(b,p+1,'NETSCAPE2.0')||eq(b,p+1,'ANIMEXTS1.0'))&&b[p+12]===3&&b[p+13]===1&&b[p+16]===0)out.push(b.subarray(start,end));
      else if(label===0x01)out.push(b.subarray(start,end)); // Plain Text extension draws visible text, not a comment.
      // comments, private applications and unknown extensions are removed.
      p=end;
    }
    if(!frames||!ended)fail();return concat(out);
  }
  async function avifToPng(b){
    if(b.length<20||!eq(b,4,'ftyp'))fail();const size=u32(b,0);if(size<16||size>b.length||size%4!==0)fail();
    const brands=[ascii(b,8,4)];for(let i=16;i+4<=size;i+=4)brands.push(ascii(b,i,4));
    if(!brands.includes('avif')&&!brands.includes('avis'))fail();
    if(brands.includes('avis'))throw Error('움직이는 AVIF는 데이터 손실을 막기 위해 업로드하지 않았어요. GIF 또는 WEBP로 선택해 주세요.');
    let bitmap;try{bitmap=await createImageBitmap(new Blob([b],{type:'image/avif'}));if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>40_000_000)throw Error();const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;const ctx=canvas.getContext('2d');if(!ctx)throw Error();ctx.drawImage(bitmap,0,0);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error();return png(new Uint8Array(await blob.arrayBuffer()))}catch{throw Error('AVIF의 메타데이터를 안전하게 제거하지 못했어요. PNG 또는 WEBP로 선택해 주세요.')}finally{bitmap?.close()}
  }

  // NovelAI and other generators can store prompts inside the low bits of pixels.
  // Decode and rewrite PNG scanlines directly so normal RGB samples remain identical.
  const stealthSigs={alpha:['stealth_pnginfo','stealth_pngcomp'],rgb:['stealth_rgbinfo','stealth_rgbcomp']};
  function pixelSignature(pixels,width,height,channels,indices,columnMajor){
    if(!indices.length||width*height*indices.length<120)return '';
    let s='',byte=0,bits=0;
    for(let i=0;i<width*height&&s.length<15;i++){
      const x=columnMajor?Math.floor(i/height):i%width,y=columnMajor?i%height:Math.floor(i/width),p=(y*width+x)*channels;
      for(const ch of indices){byte=(byte<<1)|(pixels[p+ch]&1);if(++bits===8){s+=String.fromCharCode(byte);byte=0;bits=0;if(s.length===15)break}}
    }
    return s;
  }
  function signatures(pixels,width,height,channels,alpha,rgb){
    return {alpha:alpha>=0&&[true,false].some(order=>stealthSigs.alpha.includes(pixelSignature(pixels,width,height,channels,[alpha],order))),
      rgb:[true,false].some(order=>stealthSigs.rgb.includes(pixelSignature(pixels,width,height,channels,rgb,order)))};
  }
  function eraseBits(pixels,width,height,channels,alpha,rgb,forceAlpha=false){
    const found=signatures(pixels,width,height,channels,alpha,rgb);let changed=false;
    const removeAlpha=alpha>=0&&(found.alpha||forceAlpha),removeRGB=found.rgb;
    for(let i=0;i<pixels.length;i+=channels){
      if(removeAlpha){const k=i+alpha,a=pixels[k],next=a>=254?255:a&254;if(a!==next){pixels[k]=next;changed=true}}
      if(removeRGB){for(const ch of rgb){const k=i+ch,next=pixels[k]&254;if(next!==pixels[k]){pixels[k]=next;changed=true}}}
    }
    // Confirm that no supported signature survived; a pathological alpha pattern can
    // otherwise form a magic header accidentally. Clearing all alpha low bits is safe.
    if(removeAlpha&&signatures(pixels,width,height,channels,alpha,rgb).alpha){for(let i=alpha;i<pixels.length;i+=channels){pixels[i]&=254}changed=true}
    const after=signatures(pixels,width,height,channels,alpha,rgb);
    if(after.alpha||after.rgb)throw Error('숨겨진 생성 정보를 안전하게 제거하지 못했어요. 원본은 업로드하지 않았습니다.');
    return {changed,found};
  }
  async function zlib(data,decode,max){
    const Ctor=decode?globalThis.DecompressionStream:globalThis.CompressionStream;
    if(!Ctor)throw Error('현재 브라우저는 PNG 생성 정보 제거를 지원하지 않아요. 최신 Chrome에서 다시 시도해 주세요.');
    const reader=new Blob([data]).stream().pipeThrough(new Ctor('deflate')).getReader(),parts=[];let size=0;
    try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw Error('이미지 처리 용량이 너무 커요. 원본은 업로드하지 않았습니다.')}parts.push(value)}}
    finally{reader.releaseLock()}
    return concat(parts);
  }
  function pngParts(b){
    const parts=[];let pos=8;
    while(pos+12<=b.length){const size=u32(b,pos),end=pos+12+size;if(end>b.length)fail();const name=ascii(b,pos+4,4);parts.push({name,data:b.subarray(pos+8,pos+8+size),raw:b.subarray(pos,end)});pos=end;if(name==='IEND')break}
    return parts;
  }
  const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c};
  const predictor=(type,a,b,c)=>type===0?0:type===1?a:type===2?b:type===3?(a+b)>>1:paeth(a,b,c);
  function passes(width,height,channels,interlace){
    if(interlace!==0&&interlace!==1)fail();
    const coords=interlace?[[0,0,8,8],[4,0,8,8],[0,4,4,8],[2,0,4,4],[0,2,2,4],[1,0,2,2],[0,1,1,2]]:[[0,0,1,1]];
    return coords.map(([x,y,dx,dy])=>({x,y,dx,dy,w:Math.max(0,Math.ceil((width-x)/dx)),h:Math.max(0,Math.ceil((height-y)/dy))})).filter(p=>p.w&&p.h).map(p=>({...p,stride:p.w*channels,filters:new Uint8Array(p.h)}));
  }
  function decodeScanlines(raw,width,height,channels,ps){
    let pos=0;const pixels=new Uint8Array(width*height*channels);
    for(const pass of ps){let prev=new Uint8Array(pass.stride),row=new Uint8Array(pass.stride);
      for(let y=0;y<pass.h;y++){const filter=raw[pos++];if(filter>4||filter===undefined)fail();pass.filters[y]=filter;
        for(let k=0;k<row.length;k++){const a=k>=channels?row[k-channels]:0,b=prev[k],c=k>=channels?prev[k-channels]:0;row[k]=(raw[pos++]+predictor(filter,a,b,c))&255}
        const py=pass.y+y*pass.dy;
        if(pass.dx===1&&pass.x===0)pixels.set(row,py*width*channels);
        else for(let x=0;x<pass.w;x++){const p=(py*width+pass.x+x*pass.dx)*channels;pixels.set(row.subarray(x*channels,(x+1)*channels),p)}
        [prev,row]=[row,prev];
      }
    }
    if(pos!==raw.length)fail();return pixels;
  }
  function encodeScanlines(pixels,width,channels,ps,total){
    const raw=new Uint8Array(total);let pos=0;
    for(const pass of ps){let prev=new Uint8Array(pass.stride),row=new Uint8Array(pass.stride);
      for(let y=0;y<pass.h;y++){
        const py=pass.y+y*pass.dy;
        if(pass.dx===1&&pass.x===0)row.set(pixels.subarray(py*width*channels,py*width*channels+row.length));
        else for(let x=0;x<pass.w;x++){const p=(py*width+pass.x+x*pass.dx)*channels;row.set(pixels.subarray(p,p+channels),x*channels)}
        // Retain the original row filter, avoiding unnecessary changes to compression.
        const f=pass.filters[y];raw[pos++]=f;
        for(let k=0;k<row.length;k++){const a=k>=channels?row[k-channels]:0,b=prev[k],c=k>=channels?prev[k-channels]:0;raw[pos++]=(row[k]-predictor(f,a,b,c))&255}
        [prev,row]=[row,prev];
      }
    }
    return raw;
  }
  async function pngStealth(b){
    const parts=pngParts(b),h=parts[0]?.data;if(!h||h.length!==13)fail();
    const width=u32(h,0),height=u32(h,4),depth=h[8],type=h[9],channels=({0:1,2:3,4:2,6:4})[type],animated=parts.some(p=>p.name==='acTL');
    if(!width||!height||width*height>20_000_000)throw Error('너무 큰 PNG는 안전하게 생성 정보를 제거할 수 없어요. 원본은 업로드하지 않았습니다.');
    if(depth!==8||!channels)return rasterStealth(b,'image/png',animated);
    const ps=passes(width,height,channels,h[12]),expected=ps.reduce((n,p)=>n+(p.stride+1)*p.h,0);
    if(expected>96*1024*1024)throw Error('이미지 처리 용량이 너무 커요.');
    const raw=await zlib(concat(parts.filter(p=>p.name==='IDAT').map(p=>p.data)),true,expected);
    if(raw.length!==expected)fail();
    const pixels=decodeScanlines(raw,width,height,channels,ps),alpha=type===6?3:type===4?1:-1,rgb=type===2||type===6?[0,1,2]:[0,0,0];
    if(animated){
      const found=signatures(pixels,width,height,channels,alpha,rgb);
      if(found.alpha||found.rgb)throw Error('움직이는 PNG에 숨겨진 생성 정보가 있어요. 애니메이션 손실을 막기 위해 업로드하지 않았습니다. 정지 PNG로 저장해 주세요.');
      return {bytes:b,mime:'image/png',ext:'png'};
    }
    const {changed}=eraseBits(pixels,width,height,channels,alpha,rgb,true);
    if(!changed)return {bytes:b,mime:'image/png',ext:'png'};
    const compressed=await zlib(encodeScanlines(pixels,width,channels,ps,expected),false,LIMIT);
    const out=[b.subarray(0,8)];let wrote=false;
    for(const p of parts){if(p.name==='IDAT'){if(!wrote){for(let i=0;i<compressed.length;i+=65536)out.push(pngChunk('IDAT',compressed.subarray(i,i+65536)));wrote=true}}else out.push(p.raw)}
    return {bytes:concat(out),mime:'image/png',ext:'png'};
  }
  async function rasterStealth(b,mime,animated=false){
    // A less common WebP/PNG layout may also retain the alpha signature. Decode
    // only to inspect; if no known signature exists, retain the cleaned original.
    let bitmap;
    try{
      bitmap=await createImageBitmap(new Blob([b],{type:mime}),{imageOrientation:'none',premultiplyAlpha:'none',colorSpaceConversion:'none'});
      if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>20_000_000)throw Error('이미지 크기가 너무 커요.');
      const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
      const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('이미지를 검사할 수 없어요.');
      ctx.drawImage(bitmap,0,0);const image=ctx.getImageData(0,0,canvas.width,canvas.height);
      const found=signatures(image.data,canvas.width,canvas.height,4,3,[0,1,2]);
      if(!found.alpha&&!found.rgb)return {bytes:b,mime,ext:mime==='image/webp'?'webp':'png'};
      if(animated)throw Error('움직이는 이미지에 숨겨진 생성 정보가 있어요. 원본은 업로드하지 않았습니다.');
      eraseBits(image.data,canvas.width,canvas.height,4,3,[0,1,2],true);
      ctx.putImageData(image,0,0);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('이미지를 저장할 수 없어요.');
      const cleaned=png(new Uint8Array(await blob.arrayBuffer()));
      return pngStealth(cleaned);
    }catch(err){throw Error(err?.message||'숨겨진 이미지 생성 정보를 검사할 수 없어 업로드하지 않았습니다.')}
    finally{bitmap?.close()}
  }

  async function strip(bytes,type){
    if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>LIMIT)throw Error('이미지는 6MB 이하로 선택해 주세요.');
    let result,mime=type,ext;
    if(type==='image/png'){const cleaned=await pngStealth(png(bytes));result=cleaned.bytes;mime=cleaned.mime;ext=cleaned.ext}
    else if(type==='image/jpeg'){result=jpeg(bytes);ext='jpg'}
    else if(type==='image/webp'){const cleaned=webp(bytes),animated=riffParts(cleaned,12,le32(cleaned,4)+8).some(p=>p.name==='ANMF');const checked=await rasterStealth(cleaned,'image/webp',animated);result=checked.bytes;mime=checked.mime;ext=checked.ext}
    else if(type==='image/gif'){result=gif(bytes);ext='gif'}
    else if(type==='image/avif'){const checked=await pngStealth(await avifToPng(bytes));result=checked.bytes;mime=checked.mime;ext=checked.ext}
    else throw Error('PNG, JPG, WEBP, GIF, AVIF 이미지를 선택해 주세요.');
    if(result.length>LIMIT)throw Error('메타데이터 제거 후 파일이 6MB를 초과해요. 이미지 크기를 줄여 주세요.');
    return {bytes:result,mime,ext};
  }
  async function prepare(file){
    if(!file||file.size>LIMIT)throw Error('이미지는 6MB 이하로 선택해 주세요.');
    const {bytes,mime,ext}=await strip(new Uint8Array(await file.arrayBuffer()),file.type);
    let chars='';for(let i=0;i<bytes.length;i+=16384)chars+=String.fromCharCode(...bytes.subarray(i,i+16384));
    const base64=btoa(chars);return {bytes:bytes.length,mime,ext,base64,dataURL:'data:'+mime+';base64,'+base64};
  }
  async function prepareDataURL(raw){
    const m=/^data:(image\/(?:png|jpeg|webp|gif|avif));base64,([a-z0-9+/]+=*)$/i.exec(raw);
    if(!m)throw Error('이미지 형식이 올바르지 않아요.');
    const bytes=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));return prepare(new Blob([bytes],{type:m[1].toLowerCase()}));
  }
  return Object.freeze({strip,prepare,prepareDataURL});
})();
