import { ASSETS } from './weather-data.js';

const dayScene={
  clear:['clear','saturate(.92) brightness(.94)'],partly:['partly','saturate(.82) brightness(.88)'],
  cloud:['cloud','saturate(.86) brightness(.94)'],rain:['rain','saturate(.87) brightness(.91)'],
  downpour:['rain','saturate(.80) brightness(.73)'],storm:['rain','saturate(.68) brightness(.58)'],
  fog:['cloud','saturate(.30) contrast(.65) brightness(1.04)'],snow:['cloud','saturate(.62) brightness(1.08)'],
  sleet:['rain','saturate(.53) contrast(.85)'],wind:['partly','saturate(.85)'],neutral:['cloud','saturate(.30) brightness(.73)'],
};
const nightScene={
  clear:['night','brightness(1.07)'],partly:['night','brightness(1.16)'],wind:['night','brightness(1.05)'],
  cloud:['cloud','grayscale(.55) brightness(.20)'],rain:['rain','saturate(.48) brightness(.30)'],
  downpour:['rain','saturate(.40) brightness(.25)'],storm:['rain','saturate(.38) brightness(.20)'],
  snow:['cloud','saturate(.40) brightness(.30)'],sleet:['rain','saturate(.35) brightness(.28)'],
  fog:['cloud','grayscale(.75) brightness(.20)'],neutral:['night','brightness(.86)'],
};
const cover={clear:.03,partly:.28,cloud:.53,fog:.48,rain:.40,downpour:.59,storm:.68,snow:.46,sleet:.42,wind:.13,neutral:.10};
const images=new Map();
function loadArt(name) {
  if(!images.has(name)){
    const img=new Image();img.decoding='async';img.src=ASSETS+name+'.webp';
    images.set(name,img.decode().then(()=>img).catch(error=>{images.delete(name);throw error;}));
  }
  return images.get(name);
}

let surface=null;
async function lunarSurface() {
  if(!surface) surface=loadArt('luna').then(image=>{
    const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;
    const context=c.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0);
    return context.getImageData(0,0,c.width,c.height);
  }).catch(error=>{surface=null;throw error;});
  return surface;
}
function paintMoon(canvas,moon,texture) {
  const ctx=canvas.getContext('2d');if(!ctx)return;
  const size=canvas.width, image=ctx.createImageData(size,size);
  const cos=2*moon.fraction-1, sin=(moon.waxing?1:-1)*Math.sqrt(Math.max(0,1-cos*cos));
  const diameter=size-3;
  for(let y=0;y<size;y++){
    const ny=(size-1-2*y)/diameter;
    for(let x=0;x<size;x++){
      const nx=(2*x-size+1)/diameter, rad=nx*nx+ny*ny;
      if(rad>=1.012)continue;
      const nz=Math.sqrt(Math.max(0,1-rad));
      const incidence=nx*sin+nz*cos;
      const light=Math.max(0,Math.min(1,incidence/.13+.26));
      let rock=.83;
      if(texture){
        const u=Math.floor((.5+Math.atan2(nx,nz)/(Math.PI*2))*texture.width);
        const v=Math.min(texture.height-1,Math.max(0,Math.floor((.5-Math.asin(Math.max(-1,Math.min(1,ny)))/Math.PI)*texture.height)));
        const j=4*(v*texture.width+Math.max(0,Math.min(texture.width-1,u)));
        const albedo=(texture.data[j]*.28+texture.data[j+1]*.54+texture.data[j+2]*.18)/255;
        rock=Math.min(1.06,.38+albedo*.98);
      }
      const lit=rock*(.70+.32*Math.sqrt(Math.max(0,incidence)));
      const shadow=.07+.075*rock;
      const value=shadow+(lit-shadow)*light;
      const i=4*(y*size+x);
      image.data[i]=Math.min(255,250*value);
      image.data[i+1]=Math.min(255,244*value+2*(1-light));
      image.data[i+2]=Math.min(255,225*value+9*(1-light));
      image.data[i+3]=Math.round(255*Math.max(0,Math.min(1,(1.009-rad)*size/2)));
    }
  }
  ctx.putImageData(image,0,0);
}
export function drawMoon(canvas,moon) {
  const tag=moon.fraction.toFixed(5)+'/'+moon.waxing;
  if(canvas.dataset.phase===tag)return;
  canvas.dataset.phase=tag;
  paintMoon(canvas,moon,null);
  lunarSurface().then(map=>{if(canvas.isConnected&&canvas.dataset.phase===tag)paintMoon(canvas,moon,map);}).catch(()=>{});
}

const drops=Array.from({length:44},(_,i)=>{
  const h=n=>{const a=Math.sin(n*117.713+73.8)*43758.43;return a-Math.floor(a);};
  return {x:h(i+1),y:h(i+88),speed:.68+h(i+137)*.62,size:.50+h(i+34),wobble:h(i+220)*Math.PI*2};
});
export class SkyScenery {
  constructor(frame){
    this.frame=frame;this.planes=[...frame.querySelectorAll('.photo')];this.front=0;
    this.canvas=frame.querySelector('.particles');this.ctx=this.canvas.getContext('2d');
    this.reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
    this.onPreference=()=>this.pause(this.paused);
    this.reduce.addEventListener('change',this.onPreference);
    this.paused=true;
  }
  refresh(view) {
    const {sky,sun}=view, night=!sun.day, key=(night?'night/':'day/')+sky.kind;
    this.frame.dataset.night=String(night);this.frame.dataset.weather=sky.kind;
    const warm=sun.day && ['clear','partly','wind'].includes(sky.kind)?Math.max(0,Math.min(.74,(12-sun.elevation)/18)):0;
    this.frame.style.setProperty('--gold',String(warm));this.frame.style.setProperty('--lunar-veil',String(cover[sky.kind]||0));
    if(key===this.key)return;
    this.key=key;const [name,filter]=(night?nightScene:dayScene)[sky.kind];
    loadArt(name).then(()=>{
      if(this.key!==key || !this.frame.isConnected)return;
      const ix=1-this.front;const next=this.planes[ix];
      next.style.filter=filter;next.style.backgroundImage='url("'+ASSETS+name+'.webp")';
      next.classList.add('shown');this.planes[this.front].classList.remove('shown');this.front=ix;
    }).catch(()=>{if(this.key===key)this.key='';});
    this.kind=sky.kind;this.pause(this.paused);
  }
  resize(){
    const {width,height}=this.canvas.getBoundingClientRect();
    const ratio=Math.min(window.devicePixelRatio||1,1.25,1280/Math.max(1,width));
    this.canvas.width=Math.max(1,Math.round(width*ratio));this.canvas.height=Math.max(1,Math.round(height*ratio));
    this.width=width;this.height=height;this.ratio=ratio;
    if(!this.paused)this.particles(performance.now());
  }
  pause(paused){
    this.paused=paused;this.frame.dataset.paused=String(paused);
    clearInterval(this.timer);this.timer=0;
    if(!this.ctx)return;
    this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);
    if(paused||!['rain','downpour','storm','sleet','snow'].includes(this.kind))return;
    this.particles(0);
    if(!this.reduce.matches)this.timer=setInterval(()=>this.particles(performance.now()),1000/12);
  }
  particles(ms) {
    const ctx=this.ctx,w=this.width,h=this.height;if(!ctx||!w||!h)return;
    ctx.setTransform(this.ratio,0,0,this.ratio,0,0);ctx.clearRect(0,0,w,h);
    if(!['rain','downpour','storm','sleet','snow'].includes(this.kind))return;
    const secs=(this.reduce.matches?0:ms)*.001, strong=this.kind==='downpour'||this.kind==='storm';
    const count=strong?44:this.kind==='snow'?32:24;
    for(let i=0;i<count;i++){
      const p=drops[i];const flake=this.kind==='snow'||(this.kind==='sleet'&&i%2===0);
      const fall=secs*(flake?21:strong?235:150)*p.speed;
      const y=(p.y*(h+30)+fall)%(h+30)-15;
      const x=((p.x*(w+40)+(flake?Math.sin(secs*.48+p.wobble)*7:fall*.155))%(w+40)+w+40)%(w+40)-20;
      ctx.beginPath();
      if(flake){ctx.fillStyle='rgba(239,246,249,.62)';ctx.arc(x,y,p.size*1.05,0,Math.PI*2);ctx.fill();}
      else{const len=p.size*(strong?17:12);ctx.strokeStyle='rgba(213,232,245,.28)';ctx.lineWidth=.7;ctx.moveTo(x,y);ctx.lineTo(x+.155*len,y+len);ctx.stroke();}
    }
  }
  destroy(){this.pause(true);this.key='';this.reduce.removeEventListener('change',this.onPreference);}
}
