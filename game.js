(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const overlay = document.getElementById('overlay');
  const result = document.getElementById('result');
  const countdownEl = document.getElementById('countdown');
  const positionEl = document.getElementById('position');
  const lapEl = document.getElementById('lap');
  const speedEl = document.getElementById('speed');
  const nitroFill = document.getElementById('nitroFill');

  let W=0,H=0,dpr=1;
  function resize(){ dpr=Math.min(devicePixelRatio||1,2); W=innerWidth; H=innerHeight; canvas.width=W*dpr; canvas.height=H*dpr; canvas.style.width=W+'px'; canvas.style.height=H+'px'; ctx.setTransform(dpr,0,0,dpr,0,0); }
  addEventListener('resize',resize); resize();

  const keys={left:false,right:false,up:false,down:false,nitro:false};
  const colors=['#ff3b91','#ffb12b','#37d9ff','#8c68ff','#69efb1'];
  const trackLength=2400;
  let state='menu', raceTime=0, last=0, roadScroll=0;
  let player={x:0,speed:0,progress:0,nitro:100,collision:0};
  let rivals=[];

  function reset(){
    player={x:0,speed:0,progress:0,nitro:100,collision:0};
    rivals=[];
    for(let i=0;i<5;i++) rivals.push({x:(i%3-.95)*.62, speed:145+Math.random()*42, progress:70+i*95, laneTarget: (i%3-.95)*.62, color:colors[i], wobble:Math.random()*6});
    raceTime=0; roadScroll=0;
  }

  function start(){
    reset(); overlay.classList.remove('visible'); result.classList.remove('visible');
    state='countdown'; let n=3;
    const tick=()=>{ countdownEl.textContent=n>0?n:'GO'; countdownEl.classList.remove('pop'); void countdownEl.offsetWidth; countdownEl.classList.add('pop'); if(n>0){n--; setTimeout(tick,700);} else {state='race'; setTimeout(()=>countdownEl.classList.remove('pop'),600);} };
    tick();
  }
  document.getElementById('startBtn').addEventListener('click',start);
  document.getElementById('restartBtn').addEventListener('click',start);

  const keyMap={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ShiftLeft:'nitro',ShiftRight:'nitro'};
  addEventListener('keydown',e=>{if(keyMap[e.code]){keys[keyMap[e.code]]=true;e.preventEvent?.();} if(e.code==='Escape'&&state==='race') state='paused';});
  addEventListener('keyup',e=>{if(keyMap[e.code])keys[keyMap[e.code]]=false;});
  function bind(id,key){const el=document.getElementById(id); el.addEventListener('pointerdown',e=>{e.preventDefault();keys[key]=true;}); el.addEventListener('pointerup',e=>{e.preventDefault();keys[key]=false;}); el.addEventListener('pointercancel',()=>keys[key]=false);}
  bind('leftBtn','left'); bind('rightBtn','right'); bind('nitroBtn','nitro');

  function roundedRect(c,x,y,w,h,r){ c.beginPath(); c.roundRect(x,y,w,h,r); }

  function curveAt(p){ return Math.sin(p/260)*0.11 + Math.sin(p/570+.8)*0.07; }

  function roadCenter(p){ const horizon=H*.27; const t=(H-horizon); const d=(p-H*.27)/(H-horizon); return W/2 + curveAt(player.progress+p*.8)*W*.22*(1-Math.max(0,d)); }

  function drawSky(){
    const g=ctx.createLinearGradient(0,0,0,H); g.addColorStop(0,'#080b24'); g.addColorStop(.38,'#11183a'); g.addColorStop(.58,'#17102d'); g.addColorStop(1,'#090a17'); ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
    // stars
    ctx.fillStyle='rgba(180,215,255,.55)'; for(let i=0;i<55;i++){const x=(i*157%W), y=(i*83%(H*.24)); ctx.fillRect(x,y,i%5===0?2:1,i%5===0?2:1);}
    // distant skyline
    const base=H*.285; ctx.fillStyle='#090c20'; for(let i=-1;i<22;i++){let x=i*W/17, bh=25+(i*37%75); ctx.fillRect(x,base-bh,W/20,bh); if(i%3===0){ctx.fillStyle='#24345c';ctx.fillRect(x+8,base-bh+9,2,2);ctx.fillStyle='#090c20';}}
    // neon horizon
    ctx.globalAlpha=.8; ctx.fillStyle='#ff3d9e'; ctx.fillRect(0,base,W,1); ctx.globalAlpha=.35; ctx.fillRect(0,base+3,W,3); ctx.globalAlpha=1;
  }

  function drawRoad(){
    const horizon=H*.28, bottom=H*1.03;
    const points=[];
    for(let i=0;i<32;i++){const z=i/31; const y=horizon+(bottom-horizon)*z*z; const roadW=W*(.11+.62*z*z); const curve=(curveAt(player.progress+(1-z)*420))*W*(1-z*.35); const cx=W/2+curve; points.push({y,cx,roadW,z});}
    // terrain stripes
    ctx.fillStyle='#0a1022'; ctx.fillRect(0,horizon,W,bottom-horizon);
    for(let i=0;i<points.length-1;i++){
      const p=points[i], q=points[i+1]; const parity=Math.floor((player.progress/55)+i)%2;
      ctx.fillStyle=parity?'#10172b':'#0d1427'; ctx.beginPath(); ctx.moveTo(p.cx-p.roadW/2,p.y);ctx.lineTo(p.cx+p.roadW/2,p.y);ctx.lineTo(q.cx+q.roadW/2,q.y);ctx.lineTo(q.cx-q.roadW/2,q.y);ctx.fill();
      // shoulders
      ctx.fillStyle=parity?'#ed276f':'#e9ecf3'; ctx.beginPath();ctx.moveTo(p.cx-p.roadW/2,p.y);ctx.lineTo(p.cx-p.roadW/2-p.roadW*.018,p.y);ctx.lineTo(q.cx-q.roadW/2-q.roadW*.018,q.y);ctx.lineTo(q.cx-q.roadW/2,q.y);ctx.fill();
      ctx.beginPath();ctx.moveTo(p.cx+p.roadW/2,p.y);ctx.lineTo(p.cx+p.roadW/2+p.roadW*.018,p.y);ctx.lineTo(q.cx+q.roadW/2+q.roadW*.018,q.y);ctx.lineTo(q.cx+q.roadW/2,q.y);ctx.fill();
      if(i%3===0){ctx.strokeStyle='rgba(118,177,255,.13)';ctx.lineWidth=1+q.z*2;ctx.beginPath();ctx.moveTo(q.cx-q.roadW*.15,q.y);ctx.lineTo(q.cx-q.roadW*.15,q.y+q.z*18);ctx.stroke();}
    }
    // lane markers
    ctx.setLineDash([H*.025,H*.018]); for(let lane=-.5;lane<=.5;lane+=1){ctx.beginPath();ctx.strokeStyle='rgba(220,232,255,.42)';ctx.lineWidth=2; for(let i=0;i<points.length;i++){const p=points[i],x=p.cx+p.roadW*lane*.55; i?ctx.lineTo(x,p.y):ctx.moveTo(x,p.y);}ctx.stroke();} ctx.setLineDash([]);
  }

  function carAt(x,y,w,h,color,playerCar=false){
    ctx.save();ctx.translate(x,y);ctx.scale(w,h);
    ctx.shadowColor=playerCar?'rgba(38,234,255,.65)':color;ctx.shadowBlur=playerCar?18:10;
    ctx.fillStyle='rgba(0,0,0,.42)';ctx.beginPath();ctx.ellipse(0,.34,.48,.25,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#111728';ctx.fillRect(-.43,-.38,.16,.76);ctx.fillRect(.27,-.38,.16,.76);
    ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-.42,.38);ctx.lineTo(-.48,-.05);ctx.lineTo(-.29,-.43);ctx.lineTo(.29,-.43);ctx.lineTo(.48,-.05);ctx.lineTo(.42,.38);ctx.closePath();ctx.fill();
    ctx.fillStyle=playerCar?'#45d3ef':'#e9aeca';ctx.beginPath();ctx.moveTo(-.28,-.18);ctx.lineTo(-.21,-.38);ctx.lineTo(.21,-.38);ctx.lineTo(.28,-.18);ctx.closePath();ctx.fill();
    ctx.fillStyle='#07101c';ctx.beginPath();ctx.moveTo(-.26,-.14);ctx.lineTo(-.18,-.31);ctx.lineTo(.18,-.31);ctx.lineTo(.26,-.14);ctx.closePath();ctx.fill();
    ctx.fillStyle='#fffbcc';ctx.fillRect(-.34,.28,.12,.07);ctx.fillRect(.22,.28,.12,.07);
    ctx.restore();
  }

  function drawCars(){
    const view=330, horizon=H*.28;
    const visible=[];
    for(const r of rivals){
      let delta=(r.progress-player.progress)%trackLength;if(delta<0)delta+=trackLength;
      if(delta<view){visible.push({r,delta});}
    }
    visible.sort((a,b)=>b.delta-a.delta);
    for(const {r,delta} of visible){
      const z=1-delta/view; const y=horizon+(H*.78-horizon)*z*z;
      const roadW=W*(.11+.62*z*z); const cx=W/2+(curveAt(player.progress+(1-z)*420))*W*(1-z*.35)+r.x*roadW*.38;
      const s=18+z*58; carAt(cx,y,s*.72,s,r.color,false);
    }
  }

  function update(dt){
    if(state!== 'race') return;
    raceTime+=dt;
    const accelerator=keys.up?1:0, braking=keys.down?1:0;
    let target=accelerator?248:172;
    if(braking) target=82;
    const boosting=keys.nitro&&player.nitro>0&&accelerator;
    if(boosting){target=310;player.nitro-=30*dt;}else{player.nitro=Math.min(100,player.nitro+5*dt);}
    player.speed+=(target-player.speed)*(boosting?.9:1.7)*dt;
    const steer=(keys.left?-1:0)+(keys.right?1:0);
    player.x+=steer*(.58+player.speed/260)*dt*(1-Math.min(.4,Math.abs(player.x)*.12));
    player.x=Math.max(-1,Math.min(1,player.x));
    const meters=player.speed/3.6*dt*2.8;
    player.progress=(player.progress+meters)%trackLength;
    roadScroll+=meters;
    player.collision=Math.max(0,player.collision-dt);

    for(const r of rivals){
      r.progress+=r.speed/3.6*dt*2.8;
      r.progress%=trackLength;
      r.wobble+=dt*(.7+Math.random()*.15);
      r.x+=(r.laneTarget-r.x)*dt*.45+Math.sin(r.wobble)*dt*.018;
      r.x=Math.max(-.78,Math.min(.78,r.x));
      const delta=r.progress-player.progress;
      if(delta<-trackLength/2)continue;
      if(Math.abs(delta)>4 && delta<trackLength/2) continue;
      if(Math.abs(r.x-player.x)<.15&&player.collision<=0&&Math.abs(delta)<18){player.speed*=.55;player.collision=.8;r.x+=r.x<0?.25:-.25;r.laneTarget=r.x>0?-.65:.65;}
    }
    const lap=Math.min(3,Math.floor((player.progress+raceTime*player.speed/3.6*2.8/10)/trackLength)+1); // corrected below by real distance
  }

  // Track race by cumulative distance instead of modulo.
  let raceDistance=0;
  function updateRace(dt){
    if(state!=='race')return;
    raceTime+=dt;
    const accelerating=keys.up||(!keys.down&&!keys.up); // slight coast in absence of brake
    let target=keys.down?75:(keys.up?248:205)*(keys.nitro&&player.nitro>0?1.18:1);
    const boosting=keys.nitro&&player.nitro>0&&keys.up;
    if(boosting){target=310;player.nitro-=32*dt;}else player.nitro=Math.min(100,player.nitro+5*dt);
    player.speed+=(target-player.speed)*(boosting?2.2:1.45)*dt;
    const steer=(keys.left?-1:0)+(keys.right?1:0);
    player.x+=steer*(.7+player.speed/400)*dt; player.x=Math.max(-1,Math.min(1,player.x));
    const meters=player.speed/3.6*dt*2.8;
    raceDistance+=meters; player.progress=raceDistance%trackLength;
    roadScroll+=meters; player.collision=Math.max(0,player.collision-dt);
    for(const r of rivals){
      r.progress=(r.progress+r.speed/3.6*dt*2.8)%trackLength;
      r.wobble+=dt*.9; r.x+=(r.laneTarget-r.x)*dt*.5+Math.sin(r.wobble)*dt*.012;
      let delta=(r.progress-player.progress); if(delta< -trackLength/2)delta+=trackLength; if(delta>trackLength/2)delta-=trackLength;
      if(Math.abs(delta)<18&&Math.abs(r.x-player.x)<.15&&player.collision<=0){player.speed*=.5;player.collision=.8;r.laneTarget=r.x>0?-0.65:0.65;}
    }
    const lap=Math.min(3,Math.floor(raceDistance/trackLength)+1); lapEl.textContent=lap;
    let ahead=1+Math.max(0,rivals.filter(r=>r.progress>player.progress).length); positionEl.textContent=Math.min(6,ahead);
    nitroFill.style.width=player.nitro+'%'; speedEl.textContent=Math.round(player.speed);
    if(raceDistance>=trackLength*3){finish();}
  }

  function finish(){
    state='finished';
    const pos=parseInt(positionEl.textContent,10); document.getElementById('resultEyebrow').textContent=pos===1?'RACE COMPLETE':'RACE FINISHED';
    document.getElementById('resultTitle').textContent=pos===1?'VICTORY':pos<=3?'PODIUM':'FINISH';
    const m=Math.floor(raceTime/60),s=Math.floor(raceTime%60),ms=Math.floor((raceTime%1)*1000); document.getElementById('resultTime').textContent=`${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${String(ms).padStart(3,'0')}`;
    setTimeout(()=>result.classList.add('visible'),450);
  }

  function frame(t){
    const dt=Math.min(.033,(t-last)/1000||0);last=t;
    updateRace(dt);
    drawSky(); drawRoad(); drawCars();
    // player car
    const px=W/2+player.x*W*.38; const py=H*.79; const pw=70+Math.min(W,H)*.025; const ph=pw*1.42;
    carAt(px,py,pw*.5,ph*.5,'#19e0ef',true);
    // speed streaks while boosting
    if(keys.nitro&&player.nitro>0&&keys.up&&state==='race'){
      ctx.strokeStyle='rgba(89,205,255,.28)';ctx.lineWidth=2;for(let i=0;i<18;i++){const x=(i*193)%W,y=(i*71%H);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(x-W/2)*.08,y+80);ctx.stroke();}
    }
    requestAnimationFrame(frame);
  }
  reset(); requestAnimationFrame(frame);
})();
