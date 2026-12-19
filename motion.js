// Joint coordinates, camera and cues come from the Android Home catalog.
export function draw(canvas,e,index=1,progress=1,preview=false){
  if(!e?.steps)return;
  const {steps,angle,arrows}=e, a=steps[Math.max(0,index-1)], b=steps[index];
  const dpr=Math.min(3,window.devicePixelRatio||1);
  const W=Math.round(canvas.clientWidth*dpr), H=Math.round(canvas.clientHeight*dpr);
  if(!W||!H)return;
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  const c=canvas.getContext('2d'); c.resetTransform();c.clearRect(0,0,W,H);
  const lerp=(a,b)=>a+(b-a)*progress;
  const p=a[1].map((n,i)=>lerp(n,b[1][i])),x=i=>p[i*2],y=i=>p[i*2+1];
  const front=angle==='FRONT',up=angle==='UP',side=angle==='SIDE',over=angle==='ABOVE',standing=angle==='RIGHT';
  if(front&&a!==b&&a[1][11]===b[1][11]&&a[1][10]===b[1][10]){
    const ang=v=>Math.atan2(v[1][13]-y(5),v[1][12]-x(5)), len=v=>Math.hypot(v[1][12]-x(5),v[1][13]-y(5));
    const u=ang(a),v=ang(b), theta=u+progress*Math.atan2(Math.sin(v-u),Math.cos(v-u)),r=lerp(len(a),len(b));
    const dx=x(5)+r*Math.cos(theta)-x(6),dy=y(5)+r*Math.sin(theta)-y(6);
    for(const i of [12,16]){p[i]+=dx;p[i+1]+=dy}
  }
  const points=preview?p:steps.flatMap(s=>s[1]).concat(arrows.flat());
  const xs=points.filter((_,i)=>!(i%2)),ys=points.filter((_,i)=>i%2);
  const L=Math.min(...xs),R=Math.max(...xs),T=Math.min(...ys),B=front?127:Math.max(...ys);
  const scale=Math.min(W/(R-L+(preview?28:40)),H/(B-T+36));
  c.save();c.translate(W/2,H/2);c.scale(scale,scale);c.translate(-(L+R)/2,-(T+B)/2);c.lineCap='round';
  if(front){c.beginPath();c.rect(L-25,T-18,R-L+50,150-T);c.clip()}
  const skin='#f8b58c',shade='#bd7762',shirt='#61d4c7',shorts='#527baf',hair='#49343c';
  function line(a,b,d,f,w,color){
    c.beginPath();c.strokeStyle=color;c.lineWidth=w;c.moveTo(a,b);c.lineTo(d,f);c.stroke();
  }
  function dot(x,y,r,color,h=r){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,r,h,0,0,Math.PI*2);c.fill();
  }
  function band(ax,ay,bx,by,r,t,color){
    const len=Math.max(1,Math.hypot(bx-ax,by-ay)),u=(ay-by)/len,v=(bx-ax)/len;
    c.fillStyle=color;c.beginPath();c.moveTo(ax+r*u,ay+r*v);c.lineTo(bx+t*u,by+t*v);
    c.lineTo(bx-t*u,by-t*v);c.lineTo(ax-r*u,ay-r*v);c.fill();dot(ax,ay,r,color);dot(bx,by,t,color);
  }
  function seg(i,j,r,t,color,f=1){
    band(x(i),y(i),x(i)+(x(j)-x(i))*f,y(i)+(y(j)-y(i))*f,r,t,color);
  }
  function hand(i,col,sleeve){
    const w=i+1,k=i+2;
    seg(i,w,12,7,col);seg(i,w,13,11,sleeve,.4);seg(w,k,7,10,col);seg(k,k+1,9,6,col);
    const dx=x(k+1)-x(k),dy=y(k+1)-y(k);
    for(let n=-1;n<=1;n++)line(x(k)-dy*n*.16,y(k)+dx*n*.16,x(k+1)-dy*n*.13,y(k+1)+dx*n*.13,1,'#80514288');
    line((x(k)+x(w))/2,(y(k)+y(w))/2,x(k+2),y(k+2),9,col);
    dot(x(w),y(w),3.5,'#18212c');dot(x(w),y(w),2,'#fff');
  }
  function leg(i,k,near){
    const r=standing?5:6,col=near?skin:shade;
    seg(i,k,r+1,r-1,col);seg(k,k+1,r-.7,r-2.6,col);
    seg(i,k,r+2,r+1,near?shorts:'#3d527c',.54);
    dot(x(i)*.45+x(k)*.55,y(i)*.45+y(k)*.55,r+1,near?'#7499c8':'#50688b');
    seg(k+1,k+2,4.7,3,near?'#edf1ee':'#91a9c1');
  }
  function arm(s,j,near){
    const w=j+1,r=standing?3.2:4,col=near?skin:shade;
    seg(s,j,r+1,r-.4,col);seg(j,w,r,r-.9,col);
    seg(s,j,r+2,r+1.6,near?'#309d9a':'#286b78',.3);
    const planted=e.floor&&y(w)>=136,dir=angle==='ALL_FOURS'||up?1:-1;
    const theta=Math.atan2(y(w)-y(j),x(w)-x(j));
    line(x(w),y(w),x(w)+6*(planted?dir:Math.cos(theta)),y(w)+(planted?0:6*Math.sin(theta)),6,col);
  }
  if(e.floor&&!preview){
    const mid=(L+R)/2,rad=Math.max(54,(R-L)/2+9);
    dot(mid,150,rad,'#202d3c',4);line(mid-rad,149,mid+rad,149,1,'#576479');
  }
  if(angle==='HAND'){hand(5,shade,'#455c7b');hand(0,skin,shirt)}
  else {
    const sx=(x(1)+x(2))/2, sy=(y(1)+y(2))/2, hx=(x(3)+x(4))/2,hy=(y(3)+y(4))/2;
    const wide=front||side||over,waist=wide?11:standing?7:8;
    const mx=(sx+hx)/2,my=(sy+hy)/2+lerp(a[2],b[2]);
    if(!front)leg(4,12,false);
    if(!front&&!side)arm(2,7,false);
    line(sx,sy,x(0),y(0),9,shade);
    band(sx,sy,mx,my,wide?15:standing?8:10,waist,shirt);
    band(mx,my,hx,hy,waist,waist+1,'#4bbbae');
    band(hx,hy,hx+(mx-hx)*.26,hy+(my-hy)*.26,waist+1,waist,shorts);
    if(front)band(hx,hy,hx,hy+16,12,16,shorts);else leg(3,9,true);
    c.save();c.translate(x(0),y(0));c.rotate(Math.atan2(y(0)-sy,x(0)-sx)+Math.PI/2);
    if(angle==='DOWN')c.scale(-1,1);
    if(standing)c.scale(.81,.81);
    const face=front||side;
    dot(0,.5,8,skin,9.5);
    if(over)dot(0,-1,9,hair,10);
    else{
      if(!face)line(7,0,9,2,2.6,skin);
      dot(-.5,-7,8.5,hair,4);dot(face?-7.5:-4,-2,face?1.5:5,hair,6);
      if(face)dot(7.5,-2,1.5,hair,5);
      dot(face?-7:0,1,2,skin);dot(face?3.5:5.5,0,1,'#19212c');if(face)dot(-3.5,0,1,'#19212c');
    }
    c.restore();
    if(front||side)arm(2,7,false);
    arm(1,5,true);
    if(front)line(x(8),y(8),x(6)*.8+x(5)*.2,y(6)*.8+y(5)*.2,7,shade);
  }
  if(!preview){
    const path=arrows.length===1?arrows[0]:arrows[Math.max(0,index-1)];
    for(let i=0;i<path.length;i+=4){
      const rev=arrows.length===1&&index>0&&index%2===0;
      const a=i+(rev?2:0),b=i+(rev?0:2),ax=path[a],ay=path[a+1],bx=path[b],by=path[b+1];
      const rad=Math.atan2(by-ay,bx-ax),dx=Math.cos(rad),dy=Math.sin(rad);
      for(const [w,color] of [[5,'#11141a'],[2.6,'#ffb16d']]){
        line(ax,ay,bx,by,w,color);
        for(const n of [-1,1])line(bx,by,bx-6*dx+n*5*dy,by-6*dy-n*5*dx,w,color);
      }
    }
  }
  c.restore();
}

export function animate(root,e){
  const el=q=>root.querySelector(q),canvas=el('canvas'),length=e.steps.length,interval=2150,end=interval*(length-1);
  let frame,elapsed=0,last=0,index=0,speed=1,playing=false;
  function paint(now){
    if(playing){
      elapsed+=(now-last)*speed;last=now;
      if(e.hold&&elapsed>=end){elapsed=end;playing=false}
      elapsed%=end+1100;
    }
    const start=Math.floor(elapsed/interval),u=Math.max(0,(elapsed%interval-1100)/1050);
    index=Math.min(length-1,start+(u>0?1:0));
    draw(canvas,e,index,u?u*u*(3-2*u):1);
    const set=(q,v)=>{if(el(q).textContent!==v)el(q).textContent=v};
    set('.step',`Step ${index+1} / ${length}`);set('.cue',e.steps[index][0]);
    set('.play',playing?'Pause':elapsed===end?'Replay':'Play');
    if(playing)frame=requestAnimationFrame(paint);
  }
  el('.play').onclick=()=>{
    if(!playing&&elapsed>=end)elapsed=0;
    playing=!playing;cancelAnimationFrame(frame);last=performance.now();paint(last);
  };
  el('.speed').onclick=()=>{speed=speed===1?.5:1;el('.speed').textContent=speed+'×'};
  for(const n of [-1,1])el(n<0?'.prev':'.next').onclick=()=>{
    playing=false;cancelAnimationFrame(frame);elapsed=(index+length+n)%length*interval;paint();
  };
  const observer=new ResizeObserver(()=>{cancelAnimationFrame(frame);paint(performance.now())});
  observer.observe(canvas);paint();
  return ()=>{observer.disconnect();cancelAnimationFrame(frame)};
}
