'use strict';
// The cursor uses only a validated color and an original vector shape.
const RopyEffects=(()=>{
  const defaultColor='#787fb6';
  const valid=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
  const color=(value,theme)=>valid(value)?value.toLowerCase():valid(theme)?theme.toLowerCase():defaultColor;
  const image=(value,active=false)=>{
    const c=color(value);
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path d="M5.1 5.4 Q4.9 3.6 6.5 4.6 L22.9 16.9 Q24.3 18 22.4 18.4 L15.9 18.7 L18.2 24.6 Q18.7 25.8 17.5 26.3 L15.4 27.2 Q14.1 27.8 13.6 26.5 L11.3 20.5 L7.1 24.5 Q5.9 25.6 5.8 23.9 Z" fill="'+c+'" stroke="#fff" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"/><path d="M24 2.5 Q24.6 6 28 6.6 Q24.6 7.2 24 10.7 Q23.4 7.2 20 6.6 Q23.4 6 24 2.5Z" fill="'+c+'" stroke="#fff" stroke-width=".75" stroke-linejoin="round"/>'+(active?'<circle cx="29" cy="12" r="1.25" fill="'+c+'"/>':'')+'</svg>';
    return 'data:image/svg+xml,'+encodeURIComponent(svg);
  };
  let currentColor='',initialized=false,audio=null,soundOn=true;
  function setColor(value,theme){
    const c=color(value,theme);if(c===currentColor)return;currentColor=c;
    const root=document.documentElement;
    root.style.setProperty('--ropy-pointer-color',c);
    root.style.setProperty('--ropy-cursor','url("'+image(c)+'") 5 5');
    root.style.setProperty('--ropy-cursor-active','url("'+image(c,true)+'") 5 5');
  }
  function soundIcon(){
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"/>'+(soundOn?'<path d="M15 9a5 5 0 0 1 0 6M18 6a9 9 0 0 1 0 12"/>':'<path d="m15 9 6 6m0-6-6 6"/>')+'</svg>';
  }
  function updateToggle(button){button.innerHTML=soundIcon();button.setAttribute('aria-pressed',String(soundOn));button.title=soundOn?'클릭 효과음 끄기':'클릭 효과음 켜기'}
  function play(){
    if(!soundOn)return;
    try{
      const Context=window.AudioContext||window.webkitAudioContext;if(!Context)return;
      audio=audio||new Context();
      const tone=()=>{
        if(!soundOn||audio.state!=='running')return;
        const t=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain();
        osc.type='triangle';osc.frequency.setValueAtTime(780,t);osc.frequency.exponentialRampToValueAtTime(460,t+.06);
        gain.gain.setValueAtTime(.0001,t);gain.gain.linearRampToValueAtTime(.046,t+.004);gain.gain.exponentialRampToValueAtTime(.0001,t+.075);
        osc.connect(gain);gain.connect(audio.destination);
        osc.onended=()=>{osc.disconnect();gain.disconnect()};osc.start(t);osc.stop(t+.08);
      };
      if(audio.state==='suspended')audio.resume().then(tone).catch(()=>{});else tone();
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
