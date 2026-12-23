'use strict';
// ROPCADE: an original falling-shape puzzle, built around a 10 × 20 board.
const Ropcade=(()=>{
  const COLS=10,ROWS=20,STORAGE='ropy.ropcade.scores.v1',NAME='ropy.ropcade.name.v1',MAX_SCORE=10000000,LOCK_DELAY=1000;
  // The seven mathematical four-square shapes, with ROPCADE's own palette and rules.
  const SHAPES=[
    [[1,1,1,1]],
    [[0,1],[0,1],[1,1]],
    [[1,0],[1,0],[1,1]],
    [[1,1],[1,1]],
    [[0,1,1],[1,1,0]],
    [[1,1,0],[0,1,1]],
    [[1,1,1],[0,1,0]]
  ];
  const rotate=m=>m[0].map((_,x)=>m.map(row=>row[x]).reverse());
  const emptyBoard=()=>Array.from({length:ROWS},()=>Array(COLS).fill(0));
  // A level is gained through either playing time or cleared lines; speed has a safe lower bound.
  function difficulty(lines,elapsedMs){
    const level=Math.min(18,1+Math.floor(lines/5+Math.max(0,elapsedMs)/45000));
    return {level,delay:Math.max(135,Math.round(780*Math.pow(.9,level-1)))};
  }
  function engine(random=Math.random,clock=()=>performance.now()){
    let board,active,next,held,keepUsed,score,lines,chain,over,bag,lastClear,lockAt;
    function pick(){
      if(!bag.length){bag=SHAPES.map((_,i)=>i);for(let i=bag.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]]}}
      const i=bag.pop();return {matrix:SHAPES[i].map(row=>row.slice()),color:i+1};
    }
    function fits(p){return p.y>=-4&&p.matrix.every((row,y)=>row.every((v,x)=>!v||(p.x+x>=0&&p.x+x<COLS&&p.y+y<ROWS&&(p.y+y<0||!board[p.y+y][p.x+x]))))}
    // A grounded piece remains adjustable for a short, independent lock window.
    function grounded(){return !over&&!fits({...active,y:active.y+1})}
    function syncLock(now,restart=false){
      if(!grounded())lockAt=null;
      else if(restart||lockAt===null)lockAt=now+LOCK_DELAY;
    }
    function activate(piece,now){
      active={...piece,matrix:piece.matrix.map(row=>row.slice()),x:Math.floor((COLS-piece.matrix[0].length)/2),y:0};
      // A blocked entry is not a loss. Let the piece enter from above the visible ceiling.
      while(!fits(active))active.y--;
      lockAt=null;syncLock(now);
    }
    function spawn(now){const piece=next;next=pick();keepUsed=false;activate(piece,now)}
    function keep(now=clock()){
      if(over||keepUsed)return false;
      const previous=held;
      // Store the shape in its original orientation and return it at the normal spawn position.
      held={color:active.color,matrix:SHAPES[active.color-1].map(row=>row.slice())};
      if(previous)activate(previous,now);else spawn(now);
      keepUsed=true;return true;
    }
    function reset(now=clock()){board=emptyBoard();bag=[];score=lines=chain=0;lastClear=[];over=false;held=null;next=pick();spawn(now)}
    function level(){return 1+Math.floor(lines/5)}
    function add(n){score=Math.min(MAX_SCORE,score+n)}
    function settle(now){
      lockAt=null;
      // Row zero is playable. Only an actual overflow on lock ends the game.
      if(active.matrix.some((row,y)=>active.y+y<0&&row.some(Boolean))){over=true;return}
      active.matrix.forEach((row,y)=>row.forEach((v,x)=>{if(v)board[active.y+y][active.x+x]=active.color}));
      lastClear=board.flatMap((row,i)=>row.every(v=>v!==0)?[i]:[]);
      const kept=board.filter(row=>row.some(v=>v===0)),cleared=lastClear.length;
      if(cleared){chain++;add(80*cleared*cleared*level()+30*Math.max(0,chain-1));lines+=cleared;board=[...Array.from({length:cleared},()=>Array(COLS).fill(0)),...kept]}else chain=0;
      spawn(now);
    }
    function move(dx,dy,points=false,now=clock()){
      if(over||(!dx&&!dy))return false;
      const p={...active,x:active.x+dx,y:active.y+dy};
      if(!fits(p))return false;
      active=p;if(points&&dy>0)add(dy);syncLock(now,true);return true;
    }
    function turn(now=clock()){
      if(over)return false;
      const matrix=rotate(active.matrix);
      if(matrix.length===active.matrix.length&&matrix.every((row,y)=>row.length===active.matrix[y].length&&row.every((v,x)=>v===active.matrix[y][x])))return false;
      // Allow small lift adjustments when a grounded piece needs room to rotate.
      for(const dy of grounded()?[0,-1,-2]:[0])for(const dx of [0,-1,1,-2,2]){
        const p={...active,matrix,x:active.x+dx,y:active.y+dy};
        if(fits(p)){active=p;syncLock(now,true);return true}
      }
      return false;
    }
    function lockIfDue(now=clock()){
      if(over||lockAt===null||now<lockAt||!grounded())return false;
      settle(now);return true;
    }
    function step(soft=false,now=clock()){
      if(over)return false;
      if(lockIfDue(now))return true;
      if(!move(0,1,soft,now)){syncLock(now);return false}
      return true;
    }
    function drop(now=clock()){if(over)return;let n=0;while(move(0,1,false,now))n++;add(n*2);settle(now)}
    function ghost(){let p={...active};while(fits({...p,y:p.y+1}))p.y++;return p}
    function snapshot(){return {board,active,next,held,keepUsed,score,lines,chain,lastClear,level:level(),over,lockAt,ghost:over?null:ghost()}}
    reset();return {reset,move,turn,step,drop,keep,lockIfDue,snapshot};
  }
  const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
  const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}};
  function nickname(value){return String(value??'').trim()}
  function validName(value){const n=nickname(value);return Array.from(n).length>=1&&Array.from(n).length<=20&&!/[\u0000-\u001f\u007f]/.test(n)}
  const keyFor=value=>nickname(value).normalize('NFC').toLowerCase();
  function localScores(){const rows=read(STORAGE,[]);return Array.isArray(rows)?rows.filter(r=>r&&validName(r.nickname)&&Number.isInteger(r.score)&&r.score>0&&r.score<=MAX_SCORE):[]}
  function rememberScore(name,score){const rows=localScores(),key=keyFor(name),old=rows.find(r=>keyFor(r.nickname)===key);
    if(!old)rows.push({nickname:name,score});else if(score>old.score){old.nickname=name;old.score=score}
    rows.sort((a,b)=>b.score-a.score);return write(STORAGE,rows.slice(0,100))}
  function config(){const v=typeof RopcadeConfig==='object'?RopcadeConfig:null;return v&&/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(v.url)&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(v.key)?v:null}
  async function rpc(name,params,signal){
    const v=config();if(!v)throw Error('랭킹 연결 전');
    const res=await fetch(v.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:v.key,'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(params),cache:'no-store',signal});
    if(!res.ok)throw Error('랭킹 서버에 연결하지 못했어요.');
    if(res.status===204)return null;
    const body=await res.text();return body?JSON.parse(body):null;
  }
  const arrows={left:'<path d="m14 6-6 6 6 6M8 12h11"/>',right:'<path d="m10 6 6 6-6 6M16 12H5"/>',down:'<path d="m6 10 6 6 6-6M12 16V5"/>',rotate:'<path d="M20 12a8 8 0 1 1-2.5-5.8M20 4v6h-6"/>',drop:'<path d="m6 7 6 6 6-6m-12 6 6 6 6-6"/>',game:'<path d="M7 7h10a4 4 0 0 1 4 4l1 4a3 3 0 0 1-5 3l-2-2H9l-2 2a3 3 0 0 1-5-3l1-4a4 4 0 0 1 4-4Z M7 10v6m-3-3h6m7-2h.01m2 3h.01"/>'};
  const svg=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+arrows[k]+'</svg>';
  let dispose=null;
  function close(){if(dispose){dispose();dispose=null}}
  function render(root){
    close();
    const controller=new AbortController(),signal=controller.signal;
    let phase='ready',timer=0,submitting=false,registered=false,rankRequest=0,seenLines=0,elapsedPlayed=0,runningSince=null,gravityAt=0;
    const played=()=>elapsedPlayed+(runningSince===null?0:Math.max(0,performance.now()-runningSince));
    const g=engine(Math.random,played);
    root.innerHTML='<section class="page ropcade-page"><a href="#home" class="back">‹ ROPY</a><div class="ropcade-heading"><span class="ropcade-mark">'+svg('game')+'</span><h1>ROPCADE<span>.</span></h1></div><div class="ropcade-layout"><section class="ropcade-machine" aria-label="별조각 블록 퍼즐" aria-live="off"><div class="ropcade-game-title"><h2>별조각</h2><span>BLOCK PUZZLE</span></div><div class="ropcade-hud"><div><span>점수</span><strong data-score>0</strong></div><div><span>레벨</span><strong data-level>1</strong></div><div><span>줄</span><strong data-lines>0</strong></div><button class="ropcade-keep" type="button" data-move="keep" aria-label="블록 킵 또는 교체 (한 블록당 한 번)" title="블록 킵 / 교체 · C" disabled><span>킵</span><span class="ropcade-next" data-held aria-hidden="true"></span></button><div><span>다음</span><div class="ropcade-next" data-next aria-hidden="true"></div></div></div><div class="ropcade-board-frame"><div class="ropcade-ceiling-marker" data-ceiling aria-hidden="true"></div><div class="ropcade-board" data-board tabindex="0" aria-label="게임판"></div><div class="ropcade-clear-effect" data-clear-effect aria-hidden="true"></div><div class="ropcade-overlay" data-overlay><strong data-overlay-title>별조각을 모아봐!</strong><button class="primary" type="button" data-start>시작</button></div></div><div class="ropcade-controls" aria-label="게임 조작">'+[['left','왼쪽'],['right','오른쪽'],['down','한 칸 내리기'],['rotate','회전'],['drop','바로 내리기']].map(([k,label])=>'<button type="button" data-move="'+k+'" aria-label="'+label+'">'+svg(k)+'</button>').join('')+'</div><div class="ropcade-tools"><button type="button" data-pause disabled>일시정지</button><button type="button" data-reset disabled>다시 시작</button></div><p class="ropcade-keyboard">← → 이동 · ↑ 회전 · ↓ 내리기 · Space 바로 내리기 · C 킵 / 교체 · P 일시정지</p><form class="ropcade-score-form" data-register hidden><label for="ropcade-name">닉네임</label><div><input id="ropcade-name" name="nickname" maxlength="20" placeholder="닉네임" autocomplete="nickname" aria-describedby="ropcade-name-note" required><button type="submit" class="primary">점수 등록</button></div><p id="ropcade-name-note" class="ropcade-name-note">이미 등록된 닉네임을 사용하면 기존 기록에 합쳐져요. 가장 높은 점수만 저장됩니다.</p><p data-save-status role="status"></p></form></section><div class="ropcade-side"><aside class="ropcade-ranking"><div class="ropcade-rank-heading"><h2>랭킹</h2><button type="button" data-refresh aria-label="랭킹 새로고침">↻</button></div><p class="ropcade-rank-note" data-rank-note></p><div data-ranking></div></aside><aside class="ropcade-key-guide" aria-label="키보드 조작 안내"><h2>키보드 조작</h2><div class="ropcade-key-grid"><div><span class="ropcade-keycaps"><kbd>←</kbd><kbd>→</kbd></span><span>좌우 이동</span></div><div><span class="ropcade-keycaps"><kbd>↑</kbd></span><span>회전</span></div><div><span class="ropcade-keycaps"><kbd>↓</kbd></span><span>한 칸 내리기</span></div><div><span class="ropcade-keycaps"><kbd>Space</kbd></span><span>바로 내리기</span></div><div><span class="ropcade-keycaps"><kbd>C</kbd></span><span>킵 / 교체</span></div><div><span class="ropcade-keycaps"><kbd>P</kbd></span><span>일시정지 / 계속</span></div></div></aside></div></div></section>';
    const $=sel=>root.querySelector(sel),board=$('[data-board]'),next=$('[data-next]'),overlay=$('[data-overlay]'),register=$('[data-register]'),name=register.elements.nickname;
    const cells=Array.from({length:ROWS*COLS},()=>{const cell=document.createElement('span');cell.setAttribute('aria-hidden','true');board.append(cell);return cell});
    const ceiling=Array.from({length:COLS},()=>{const cell=document.createElement('span');$('[data-ceiling]').append(cell);return cell});
    const heldPreview=$('[data-held]');
    const makePreview=target=>Array.from({length:16},()=>{const cell=document.createElement('span');target.append(cell);return cell});
    const preview=makePreview(next),keepPreview=makePreview(heldPreview);
    function paintPreview(target,piece){
      const matrix=piece?.matrix,offsetX=matrix?Math.floor((4-matrix[0].length)/2):0,offsetY=matrix?Math.floor((4-matrix.length)/2):0;
      target.forEach((el,i)=>{const x=i%4-offsetX,y=Math.floor(i/4)-offsetY;el.className='ropcade-preview-cell'+(matrix?.[y]?.[x]?' piece-'+piece.color:'')});
    }
    const stats=[$('[data-score]'),$('[data-level]'),$('[data-lines]')];
    function updateStat(el,value){
      const label=fmt(value);
      if(el.textContent!==label||!el.style.getPropertyValue('--digits')){
        el.textContent=label;el.style.setProperty('--digits',String(label.length));
      }
    }
    const fmt=n=>n.toLocaleString('ko-KR');
    name.value=typeof read(NAME,'')==='string'?read(NAME,''):'';
    const running=()=>phase==='running';
    const freezeClock=()=>{elapsedPlayed=played();runningSince=null};
    function resetGravity(now){gravityAt=now+difficulty(g.snapshot().lines,now).delay}
    function schedule(){
      clearTimeout(timer);if(!running())return;
      const now=played(),lockAt=g.snapshot().lockAt;
      timer=setTimeout(tick,Math.max(0,Math.ceil(Math.min(gravityAt,lockAt??Infinity)-now)));
    }
    function tick(){
      if(!running())return;
      const now=played();
      if(g.lockIfDue(now)){resetGravity(now);paint()}
      else if(now>=gravityAt){g.step(false,now);resetGravity(now);paint()}
      schedule();
    }
    function showOverlay(title,label){overlay.hidden=false;$('[data-overlay-title]').textContent=title;$('[data-start]').textContent=label}
    function paint(){
      const s=g.snapshot(),grid=s.board.map(row=>row.map(v=>v?'piece-'+v:''));
      if(phase!=='ready'&&!s.over){
        if(s.ghost)s.ghost.matrix.forEach((row,y)=>row.forEach((v,x)=>{const yy=s.ghost.y+y,xx=s.ghost.x+x;if(v&&yy>=0&&yy<ROWS&&xx>=0&&xx<COLS&&!grid[yy][xx])grid[yy][xx]='ghost'}));
        s.active.matrix.forEach((row,y)=>row.forEach((v,x)=>{const yy=s.active.y+y,xx=s.active.x+x;if(v&&yy>=0&&yy<ROWS&&xx>=0&&xx<COLS)grid[yy][xx]='piece-'+s.active.color}));
      }
      grid.flat().forEach((v,i)=>{cells[i].className='ropcade-cell'+(v?' '+v:'')});
      // When a piece is partly or wholly above the top, show its columns in the existing frame.
      ceiling.forEach((el,x)=>{
        const above=phase!=='ready'&&!s.over&&s.active.matrix.some((row,y)=>s.active.y+y<0&&row[x-s.active.x]);
        el.className=above?'piece-'+s.active.color:'';
      });
      if(s.lines!==seenLines){
        const effect=$('[data-clear-effect]');effect.replaceChildren();
        if(s.lines>seenLines)s.lastClear.forEach(y=>{const flash=document.createElement('span');flash.style.gridRow=String(y+1);effect.append(flash)});
        seenLines=s.lines;
      }
      paintPreview(preview,s.next);paintPreview(keepPreview,s.held);
      heldPreview.classList.toggle('is-empty',!s.held);
      [s.score,difficulty(s.lines,played()).level,s.lines].forEach((value,i)=>updateStat(stats[i],value));
      if(s.over&&phase!=='over'){freezeClock();phase='over';clearTimeout(timer);showOverlay('GAME OVER','다시 시작');register.hidden=s.score<=0;registered=false}
      $('[data-pause]').disabled=!['running','paused'].includes(phase);$('[data-pause]').textContent=phase==='paused'?'계속하기':'일시정지';
      $('[data-reset]').disabled=phase==='ready'||submitting;
      root.querySelectorAll('[data-move]').forEach(b=>b.disabled=!running()||(b.dataset.move==='keep'&&s.keepUsed));
    }
    function focusGame(){
      if(window.matchMedia('(max-width:650px)').matches)$('[aria-label="별조각 블록 퍼즐"]').scrollIntoView({block:'start',behavior:'auto'});
      board.focus({preventScroll:true});
    }
    function start(){
      if(submitting)return;
      if(phase==='over'&&g.snapshot().score>0&&!registered&&!confirm('점수를 등록하지 않고 새 게임을 시작할까요?'))return;
      elapsedPlayed=0;runningSince=performance.now();g.reset(0);resetGravity(0);seenLines=0;$('[data-clear-effect]').replaceChildren();phase='running';registered=false;register.hidden=true;register.querySelector('button').disabled=false;$('[data-save-status]').textContent='';overlay.hidden=true;paint();schedule();focusGame();
    }
    function pause(){if(running()){freezeClock();phase='paused';clearTimeout(timer);showOverlay('잠시 쉬는 중','계속하기');paint()}else if(phase==='paused'){runningSince=performance.now();phase='running';overlay.hidden=true;paint();schedule();focusGame()}}
    function action(key){
      if(!running())return;
      const now=played();
      if(g.lockIfDue(now)){resetGravity(now);paint();schedule();return}
      switch(key){
        case 'left':g.move(-1,0,false,now);break;
        case 'right':g.move(1,0,false,now);break;
        case 'rotate':g.turn(now);break;
        case 'down':g.step(true,now);resetGravity(now);break;
        case 'drop':g.drop(now);resetGravity(now);break;
        case 'keep':if(g.keep(now))resetGravity(now);break;
      }
      paint();schedule();
    }
    $('[data-start]').addEventListener('click',()=>phase==='paused'?pause():start(),{signal});
    $('[data-pause]').addEventListener('click',pause,{signal});
    $('[data-reset]').addEventListener('click',()=>{if(phase==='over'||confirm('지금 게임을 종료하고 다시 시작할까요?'))start()},{signal});
    const moves={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'rotate',ArrowDown:'down',' ':'drop'};
    document.addEventListener('keydown',event=>{if(event.ctrlKey||event.metaKey||event.altKey||event.target?.closest?.('input,textarea,select,button,a,[contenteditable=true]'))return;if(event.key.toLowerCase()==='p'&&['running','paused'].includes(phase)){event.preventDefault();if(!event.repeat)pause();return}const move=moves[event.key]||((event.code==='KeyC'||event.key.toLowerCase()==='c')?'keep':null);if(running()&&move){event.preventDefault();if((move==='drop'||move==='keep')&&event.repeat)return;action(move)}},{signal});
    root.querySelectorAll('[data-move]').forEach(btn=>{
      let repeat=0,delay=0,pressed=false;
      const clear=()=>{clearInterval(repeat);clearTimeout(delay);repeat=delay=0};
      const move=btn.dataset.move,repeatable=['left','right','down'].includes(move);
      btn.addEventListener('click',event=>{
        // Keyboard/assistive clicks still work; a pointer press already moved the piece.
        if(!pressed||(event.detail===0&&!event.pointerType))action(move);
        if(move==='keep'&&running())board.focus({preventScroll:true});
        pressed=false;
      },{signal});
      if(move!=='drop'){
        btn.addEventListener('pointerdown',event=>{
          if(!running()||btn.disabled||event.button!==0||event.isPrimary===false)return;
          clear();pressed=true;
          btn.setPointerCapture?.(event.pointerId);
          action(move);
          if(move==='keep'){event.preventDefault();board.focus({preventScroll:true})}
          if(repeatable&&running())delay=setTimeout(()=>{action(move);repeat=setInterval(()=>action(move),85)},260);
        },{signal});
        for(const n of ['pointerup','lostpointercapture'])btn.addEventListener(n,clear,{signal});
        btn.addEventListener('pointercancel',()=>{clear();pressed=false},{signal});
        signal.addEventListener('abort',clear,{once:true});
      }
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&running())pause()},{signal});
    function showRanks(rows,caption){
      if(signal.aborted)return;
      $('[data-rank-note]').textContent=caption;const list=$('[data-ranking]');list.replaceChildren();
      if(!rows.length){const p=document.createElement('p');p.className='ropcade-rank-empty';p.textContent='아직 등록된 점수가 없어요.';list.append(p);return}
      const ol=document.createElement('ol');ol.className='ropcade-rank-list';
      rows.slice(0,50).forEach((r,i)=>{const item=document.createElement('li'),rank=document.createElement('span'),nick=document.createElement('span'),points=document.createElement('strong');rank.className='ropcade-rank-number';rank.textContent=String(i+1).padStart(2,'0');nick.className='ropcade-rank-nick';nick.textContent=r.nickname;points.textContent=fmt(r.score);item.append(rank,nick,points);ol.append(item)});list.append(ol);
    }
    async function ranks(){
      const request=++rankRequest;
      if(!config()){showRanks(localScores().sort((a,b)=>b.score-a.score),'내 기기 기록 · 전체 랭킹 연결 준비 중');return}
      $('[data-rank-note]').textContent='전체 랭킹 불러오는 중…';
      try{const rows=await rpc('ropcade_leaderboard',{},signal);if(request===rankRequest&&!signal.aborted)showRanks(Array.isArray(rows)?rows.filter(r=>validName(r.nickname)&&Number.isInteger(r.score)):[],'전체 랭킹 · TOP 50')}
      catch{if(request===rankRequest&&!signal.aborted)showRanks(localScores().sort((a,b)=>b.score-a.score),'전체 랭킹 연결 실패 · 내 기기 기록')}
    }
    $('[data-refresh]').addEventListener('click',ranks,{signal});
    register.addEventListener('submit',async event=>{
      event.preventDefault();if(phase!=='over'||submitting||registered)return;
      const nick=nickname(name.value),score=g.snapshot().score,status=$('[data-save-status]');
      if(!validName(nick)||score<=0){status.textContent='닉네임을 1~20자로 입력해 주세요.';return}
      write(NAME,nick);const local=rememberScore(nick,score);
      submitting=true;register.querySelector('button').disabled=true;name.disabled=true;paint();
      try{if(config()){status.textContent='전체 랭킹에 등록 중…';await rpc('ropcade_submit_score',{p_nickname:nick,p_score:score},signal);if(signal.aborted)return;status.textContent='전체 랭킹에 등록했어요!';registered=true}else{status.textContent=local?'내 기기에 점수를 저장했어요.':'기기 저장을 사용할 수 없어요.';registered=local}await ranks()}
      catch{if(!signal.aborted)status.textContent=local?'기기에 저장했어요. 전체 랭킹 등록은 다시 시도해 주세요.':'저장하지 못했어요. 다시 시도해 주세요.'}
      finally{if(!signal.aborted){submitting=false;name.disabled=false;register.querySelector('button').disabled=registered;paint()}}
    },{signal});
    dispose=()=>{clearTimeout(timer);controller.abort()};paint();ranks();
  }
  return Object.freeze({render,close,engine,validName,difficulty});
})();
