'use strict';
// The cursor uses only a validated color and an original vector shape.
const RopyEffects=(()=>{
  const defaultColor='#787fb6';
  const valid=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
  const color=(value,theme)=>valid(value)?value.toLowerCase():valid(theme)?theme.toLowerCase():defaultColor;
  const image=(value,active=false)=>{
    const c=color(value);
    const arrow='<path d="M5.1 5.4 Q4.9 3.6 6.5 4.6 L22.9 16.9 Q24.3 18 22.4 18.4 L15.9 18.7 L18.2 24.6 Q18.7 25.8 17.5 26.3 L15.4 27.2 Q14.1 27.8 13.6 26.5 L11.3 20.5 L7.1 24.5 Q5.9 25.6 5.8 23.9 Z" fill="'+c+'" stroke="#fff" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"/>';
    const hand='<path d="M9.5 16.7 V5.7 C9.5 4.0 10.6 3 12.0 3 C13.4 3 14.5 4 14.5 5.7 V12.8 C15 11.7 15.9 11.2 17 11.3 C18.3 11.4 19.2 12.4 19.2 13.8 C19.8 12.8 20.6 12.4 21.6 12.5 C22.9 12.6 23.6 13.7 23.6 15 C24.4 14.3 25.3 14.2 26.1 14.7 C27.1 15.3 27.4 16.5 27.4 18 V21.3 C27.4 25.3 25 28.1 21 28.1 H14.7 C12.1 28.1 10.4 26.5 9.1 24.7 L4.9 19.1 C3.7 17.5 4.2 16.1 5.4 15.5 C6.6 14.9 7.8 15.6 9.5 16.7Z" fill="'+c+'" stroke="#fff" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"/><path d="M14.5 12.8v3.3M19.2 13.8v2.7M23.6 15v2.1" fill="none" stroke="#fff" stroke-opacity=".84" stroke-width="1.05" stroke-linecap="round"/>';
    const star='<path d="M24 2.5 Q24.6 6 28 6.6 Q24.6 7.2 24 10.7 Q23.4 7.2 20 6.6 Q23.4 6 24 2.5Z" fill="'+c+'" stroke="#fff" stroke-width=".75" stroke-linejoin="round"/>';
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">'+(active?hand:arrow)+star+'</svg>';
    return 'data:image/svg+xml,'+encodeURIComponent(svg);
  };
  let currentColor='',initialized=false,audio=null,clickBuffer=null,soundOn=true;
  function setColor(value,theme){
    const c=color(value,theme);if(c===currentColor)return;currentColor=c;
    const root=document.documentElement;
    root.style.setProperty('--ropy-pointer-color',c);
    root.style.setProperty('--ropy-cursor','url("'+image(c)+'") 5 5');
    root.style.setProperty('--ropy-cursor-active','url("'+image(c,true)+'") 12 3');
  }
  function soundIcon(){
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/>'+(soundOn?'<path d="M15 9a5 5 0 0 1 0 6M18 6a9 9 0 0 1 0 12"/>':'<path d="m15 9 6 6m0-6-6 6"/>')+'</svg>';
  }
  function updateToggle(button){button.innerHTML=soundIcon();button.setAttribute('aria-pressed',String(soundOn));button.title=soundOn?'클릭 효과음 끄기':'클릭 효과음 켜기'}
  // A dry mechanical click: two closely spaced noise transients, no musical pitch.
  function makeClick(context){
    const rate=context.sampleRate,buffer=context.createBuffer(1,Math.ceil(rate*.055),rate),samples=buffer.getChannelData(0);
    const burst=(t,decay)=>t<0?0:Math.min(1,t/.00065)*Math.exp(-t/decay);
    let last=0,body=0;
    for(let i=0;i<samples.length;i++){
      const t=i/rate,noise=Math.random()*2-1;
      body=body*.72+noise*.28;
      const snap=.56*(noise-last)+.44*body;last=noise;
      samples[i]=snap*(burst(t,.0036)+.48*burst(t-.018,.0024))*.72;
    }
    return buffer;
  }
  function play(){
    if(!soundOn)return;
    try{
      const Context=window.AudioContext||window.webkitAudioContext;if(!Context)return;
      audio=audio||new Context();
      const click=()=>{
        if(!soundOn||audio.state!=='running')return;
        if(!clickBuffer)clickBuffer=makeClick(audio);
        const source=audio.createBufferSource(),gain=audio.createGain();
        source.buffer=clickBuffer;gain.gain.value=.34;
        source.connect(gain);gain.connect(audio.destination);
        source.onended=()=>{source.disconnect();gain.disconnect()};source.start();
      };
      if(audio.state==='suspended')audio.resume().then(click).catch(()=>{});else click();
    }catch{/* Unsupported audio must never interrupt navigation. */}
  }
  function sparkle(event){
    if(event.detail===0||event.pointerType==='touch'||!window.matchMedia('(any-hover: hover) and (any-pointer: fine)').matches||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const glint=document.createElement('span');glint.className='ropy-click-glint';glint.setAttribute('aria-hidden','true');
    glint.style.left=event.clientX+'px';glint.style.top=event.clientY+'px';document.body.append(glint);
    glint.addEventListener('animationend',()=>glint.remove(),{once:true});setTimeout(()=>glint.remove(),650);
  }
  function init(){
    if(initialized)return;initialized=true;
    document.documentElement.classList.add('ropy-pointer');setColor();
    try{soundOn=localStorage.getItem('ropy-click-sound')!=='off'}catch{}
    const button=document.querySelector('#clickSoundToggle');
    if(button){updateToggle(button);button.addEventListener('click',()=>{soundOn=!soundOn;try{localStorage.setItem('ropy-click-sound',soundOn?'on':'off')}catch{}updateToggle(button)})}
    document.addEventListener('click',event=>{if(!event.isTrusted||event.target.closest?.('#clickSoundToggle'))return;play();sparkle(event)},{capture:true,passive:true});
  }
  return Object.freeze({color,image,setColor,init});
})();
