import {mdiWeatherSunsetUp,mdiWeatherSunsetDown,mdiCloud,mdiWeatherWindy,mdiWater,mdiGauge,
  mdiWhiteBalanceSunny,mdiPulse,mdiAlert,mdiThermometer} from './vendor.js';
import {faSun,faMoon,faCloudSun,faCloudMoon,faCloud,faCloudRain,faCloudShowersHeavy,
  faCloudBolt,faSnowflake,faSmog,faWind} from './vendor.js';
import {ASSETS, LOCALE, createWeather, defaultEntities} from './weather-data.js';
import {SkyScenery,drawMoon} from './sky-scene.js';
const stylesheet = new URL('./sky.css', import.meta.url).href;

const palette={
  clear:[faSun,'#ffd275'],partly:[faCloudSun,'#ffda8f'],
  cloud:[faCloud,'#e4edf4'],rain:[faCloudRain,'#87cfff'],downpour:[faCloudShowersHeavy,'#74c9ff'],
  storm:[faCloudBolt,'#d3b5ff'],snow:[faSnowflake,'#b1e3ff'],
  sleet:[faCloudRain,'#acdced'],fog:[faSmog,'#cddbdc'],wind:[faWind,'#a9e1d8'],
  neutral:[faCloud,'#9eafbb'],
};
const icon=(path='')=>'<svg class="symbol" aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"></path></svg>';
function metric(id,label,path,ink,details=''){
  return '<div class="metric" data-metric="'+id+'" style="--metric-ink:'+ink+'"><div class="label" data-id="'+id+'Label">'+label+'</div><div class="metric-line">'+icon(path)+'<span><b data-id="'+id+'">—</b>'+details+'</span></div></div>';
}
const html='<section class="sky" aria-label="Sat i vreme">'+
  '<div class="scenery" aria-hidden="true"><div class="photo"></div><div class="photo"></div><div class="wisps"></div><div class="gold"></div><div class="mist"></div><canvas class="particles"></canvas></div><div class="shade"></div>'+
  '<div class="corner sun">'+icon(mdiWeatherSunsetDown)+'<div class="corner-copy"><span class="corner-label" data-id="sunLabel">Sunce</span><time class="corner-value" data-id="sunTime">—</time></div></div>'+
  '<div class="corner day-high" hidden title="Prognozirana najviša temperatura danas">'+icon(mdiThermometer)+'<div class="corner-copy"><span class="corner-label">Danas do</span><span class="corner-value" data-id="dayHigh"></span></div></div>'+
  '<div class="corner moon" hidden><div class="moon-disc"><canvas width="154" height="154" aria-hidden="true"></canvas><i class="moon-haze"></i></div><div class="corner-copy"><span class="corner-label">Pun mesec</span><span class="corner-value" data-id="moonCount"></span></div></div>'+
  '<div class="clock-face"><div class="alarm" hidden>'+icon(mdiAlert)+'<span class="alarm-text" data-id="alarmText"></span></div><time class="readout" data-id="clock">--:--</time><time class="date" data-id="date"></time></div>'+
  '<footer class="bar" aria-label="Vremenski podaci"><div class="bar-in"><div class="current">'+icon(mdiCloud)+'<div class="temperature"><span data-id="temperature">—</span><small class="temp-unit">°C</small></div><span class="condition" data-id="condition">Vreme nedostupno</span></div>'+
  metric('humidity','Vlažnost',mdiWater,'#8fd5ef')+
  metric('wind','Vetar',mdiWeatherWindy,'#a5ddcf','<small class="unit"> km/h</small><small class="direction" data-id="bearing"></small>')+
  metric('pressure','Pritisak',mdiGauge,'#c5bcf0','<small class="unit"> hPa</small>')+
  metric('index','AQI',mdiPulse,'#b7c5ce')+'</div></footer></section>';

let typeface;
function ensureFont(){
  if(typeface || !document.fonts||typeof FontFace==='undefined')return;
  typeface=new FontFace('Sky Clock DM Sans','url("'+ASSETS+'dm-sans.woff2") format("woff2")',{weight:'100 1000',style:'normal',display:'swap'});
  document.fonts.add(typeface);typeface.load().catch(()=>{});
}
const leaps=[[1,-2],[4,1],[2,3],[-3,2],[-5,-1],[-2,-3],[3,-1],[0,2]];
function setIcon(path,reference){if(reference.getAttribute('d')!==path)reference.setAttribute('d',path);}
class SkyClock extends HTMLElement {
  constructor(){
    super();const r=this.attachShadow({mode:'open'});
    const sheet = document.createElement('link');
    sheet.rel = 'stylesheet';
    sheet.href = stylesheet;
    r.innerHTML = html;
    r.prepend(sheet);
    this.weather = createWeather();
    this.fields = defaultEntities;
    this.ids = Object.values(defaultEntities).filter(Boolean);
    this.forecastGeneration = 0;
    this.frame=r.querySelector('.sky');this.nodes=Object.fromEntries([...r.querySelectorAll('[data-id]')].map(e=>[e.dataset.id,e]));
    this.sunIcon=r.querySelector('.sun path');this.skyIcon=r.querySelector('.current path');
    this.indexIcon=r.querySelector('[data-metric="index"] path');this.indexBox=r.querySelector('[data-metric="index"]');
    this.moon=r.querySelector('.moon');this.disc=r.querySelector('.moon-disc canvas');this.alarm=r.querySelector('.alarm');
    this.highCorner=r.querySelector('.day-high');
    this.frame.addEventListener('click',()=>this.openPanel());
    this.frame.addEventListener('keydown',event=>{if(this.dashboard && (event.key==='Enter'||event.key===' ')){event.preventDefault();this.openPanel();}});
    this.visibility=()=>this.syncVisibility();
    this.resize=()=>this.measure();
  }
  setConfig(config = {}) {
    const fields = {};
    for (const [key, fallback] of Object.entries(defaultEntities)) {
      const value = Object.hasOwn(config.entities ?? {}, key) ? config.entities[key] : fallback;
      if (value != null && value !== '' && (typeof value !== 'string' || !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(value))) {
        throw new Error('Neispravan HA entity_id za ' + key);
      }
      fields[key] = value || null;
    }
    let dashboard = null;
    if (config.dashboard_path) {
      const path = config.dashboard_path;
      if (typeof path !== 'string' || !path.startsWith('/') || new URL(path, location.origin).origin !== location.origin) {
        throw new Error('dashboard_path mora da bude lokalna putanja koja počinje sa /.');
      }
      dashboard = path;
    }
    this.dashboard = dashboard;
    this.frame.setAttribute('role', dashboard ? 'button' : 'region');
    if (dashboard) this.frame.tabIndex = 0;
    else this.frame.removeAttribute('tabindex');
    this.frame.setAttribute('aria-label', dashboard ? 'Sat i vreme. Otvori tablu.' : 'Sat i vreme');
    this.fields = fields;
    this.ids = Object.values(fields).filter(Boolean);
    this.resetForecast();
    if (this.isConnected) this.queue();
  }
  resetForecast() {
    this.forecastGeneration++;
    this.forecast = null;
    this.forecastPending = false;
    this.nextForecastRead = 0;
  }
  getCardSize(){return 5;}
  set hass(hass){
    this.home=hass;
    const prev=this.states;this.states=hass?.states||{};
    const site = hass?.config ?? {};
    const siteKey = [site.time_zone, site.latitude, site.longitude, site.elevation].join('|');
    const siteChanged = siteKey !== this.siteKey;
    if (siteChanged) {
      this.siteKey = siteKey;
      this.weather = createWeather(site);
      this.resetForecast();
    }
    if (this.isConnected && (siteChanged || !prev || this.ids.some(id=>prev[id]!==this.states[id]))) this.queue();
  }
  connectedCallback(){
    ensureFont();
    if(this.scene)return;
    this.scene=new SkyScenery(this.frame);
    this.onScreen=true;
    this.ro=new ResizeObserver(this.resize);this.ro.observe(this);
    if(this.parentElement)this.ro.observe(this.parentElement);
    this.io=new IntersectionObserver(entries=>{this.onScreen=entries[0]?.isIntersecting!==false;this.syncVisibility();});
    this.io.observe(this);document.addEventListener('visibilitychange',this.visibility);
    window.addEventListener('resize',this.resize);this.measure();this.syncVisibility();
  }
  disconnectedCallback(){
    this.ro?.disconnect();this.io?.disconnect();this.scene?.destroy();this.scene=null;
    document.removeEventListener('visibilitychange',this.visibility);window.removeEventListener('resize',this.resize);
    clearTimeout(this.tick);cancelAnimationFrame(this.frameRequest);this.frameRequest=0;
  }
  measure(){
    const top=Math.max(0,Math.round(this.getBoundingClientRect().top)),s=top+'px';
    if(this.style.getPropertyValue('--screen-top')!==s)this.style.setProperty('--screen-top',s);
    const bounds=this.frame.getBoundingClientRect();const dims=Math.round(bounds.width)+'/'+Math.round(bounds.height);
    if(dims!==this.size){this.size=dims;this.scene?.resize();}
  }
  syncVisibility(){
    clearTimeout(this.tick);
    const paused=document.hidden||!this.onScreen;this.scene?.pause(paused);
    if(paused||!this.isConnected)return;
    this.paint();this.tick=setTimeout(this.visibility,60025-Date.now()%60000);
  }
  queue(){
    if(this.frameRequest||document.hidden||!this.onScreen)return;
    this.frameRequest=requestAnimationFrame(()=>{this.frameRequest=0;if(this.isConnected)this.paint();});
  }
  fill(id,value){const node=this.nodes[id];if(node.textContent!==value)node.textContent=value;}
  async refreshForecast(day, now) {
    const forecastEntity = this.fields.forecast;
    if (!forecastEntity || !this.home?.callWS || !this.states?.[forecastEntity] || this.forecastPending) return;
    if (this.forecastDay === day && now < this.nextForecastRead) return;
    const generation = this.forecastGeneration;
    this.forecastDay = day;
    this.forecastPending = true;
    let timeout;
    let interval = 2 * 60000;
    try {
      const request = this.home.callWS({
        type:'call_service',domain:'weather',service:'get_forecasts',
        target:{entity_id:forecastEntity},service_data:{type:'daily'},return_response:true,
      });
      const deadline = new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Forecast timeout')), 15000);
      });
      const reply = await Promise.race([request, deadline]);
      if (generation !== this.forecastGeneration) return;
      const feed = (reply?.response ?? reply?.service_response ?? reply)?.[forecastEntity];
      const unit = feed?.temperature_unit ?? this.states?.[forecastEntity]?.attributes?.temperature_unit
        ?? this.home?.config?.unit_system?.temperature;
      const value = this.weather.dailyHigh(feed?.forecast, day, unit);
      if (value === null) {
        this.forecast = null;
      } else {
        this.forecast = {day, value, fetched:Date.now()};
        interval = 30 * 60000;
      }
    } catch {
      // A connection interruption can still leave a recent forecast for the same day.
    } finally {
      clearTimeout(timeout);
      if (generation === this.forecastGeneration) {
        this.nextForecastRead = Date.now() + interval;
        this.forecastPending = false;
        if (this.isConnected) this.queue();
      }
    }
  }
  paint(){
    if(!this.scene)return;
    const {buildWeatherView, civil, timeFormat, dateFormat} = this.weather;
    const now = new Date(), v = buildWeatherView(this.states || {}, now, this.fields);
    this.scene.refresh(v);
    const clock=timeFormat.format(now),date=dateFormat.format(now);
    this.fill('clock',clock);this.fill('date',date[0].toLocaleUpperCase(LOCALE)+date.slice(1));
    this.nodes.clock.dateTime=clock;
    const [x,y]=leaps[Math.floor(+now/120000)%leaps.length];
    this.frame.style.setProperty('--shift-x',x+'px');this.frame.style.setProperty('--shift-y',y+'px');
    this.frame.style.setProperty('--edge-x',Math.round(-x*.44)+'px');this.frame.style.setProperty('--edge-y',Math.round(y*.45)+'px');
    this.fill('sunLabel',v.sun.label);this.fill('sunTime',v.sun.event);
    setIcon(v.sun.day?mdiWeatherSunsetDown:mdiWeatherSunsetUp,this.sunIcon);
    const day = civil(now).ordinal;
    const high = v.sun.day && this.forecast?.day === day && +now - this.forecast.fetched < 2 * 3600000
      ? this.forecast.value : null;
    this.highCorner.hidden = high === null;
    if (high !== null) this.fill('dayHigh', high);
    if (v.sun.day) this.refreshForecast(day, +now);
    this.moon.hidden=!v.moon;
    if(v.moon){
      this.fill('moonCount',v.moon.count);
      this.moon.title=v.moon.phase+' · '+Math.round(v.moon.fraction*100)+'% osvetljen';
      this.moon.setAttribute('aria-label',this.moon.title+'. Pun mesec '+v.moon.count);
      drawMoon(this.disc,v.moon);
    }
    this.alarm.hidden=!v.warning;
    if(v.warning){
      this.alarm.style.setProperty('--warning',({red:'#ff8076',orange:'#ffad6f',yellow:'#ffcf70'})[v.warning.level]);
      this.fill('alarmText',v.warning.text);this.alarm.setAttribute('aria-label','Meteoalarm: '+v.warning.text);this.alarm.title='Meteoalarm · '+v.warning.text;
    }
    let [symbol,tone]=palette[v.sky.kind];
    if(!v.sun.day && v.sky.kind==='clear'){symbol=faMoon;tone='#d7d9e8';}
    if(!v.sun.day && v.sky.kind==='partly'){symbol=faCloudMoon;tone='#cdd9ec';}
    const [iconWidth,iconHeight,,,path]=symbol.icon;
    this.skyIcon.ownerSVGElement.setAttribute('viewBox','0 0 '+iconWidth+' '+iconHeight);
    setIcon(path,this.skyIcon);this.frame.style.setProperty('--weather-ink',tone);
    this.fill('temperature',v.temp);this.fill('condition',v.sky.label);this.nodes.condition.title=v.sky.label;
    this.fill('humidity',v.humidity);this.fill('wind',v.wind);this.fill('bearing',v.bearing);this.fill('pressure',v.pressure);
    this.fill('indexLabel',v.season.name);this.fill('index',v.season.value);
    this.indexBox.style.setProperty('--metric-ink',v.season.color);
    this.indexBox.title=v.season.kind==='uv'?'Trenutni UV indeks':'Indeks kvaliteta vazduha';
    setIcon(v.season.kind==='uv'?mdiWhiteBalanceSunny:mdiPulse,this.indexIcon);
  }
  openPanel(){
    if (!this.dashboard) return;
    history.pushState(null, '', this.dashboard);
    window.dispatchEvent(new Event('location-changed'));
  }
}
if(!customElements.get('sumeteo-weather-clock'))customElements.define('sumeteo-weather-clock',SkyClock);
