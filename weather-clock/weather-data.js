import { Body, Equator, Horizon, Illumination, MoonPhase, Observer, SearchMoonPhase, SearchRiseSet } from './vendor.js';

export const ASSETS = new URL('./assets/', import.meta.url).href;
export const LOCALE = 'sr-Latn-RS';
const decimal = new Intl.NumberFormat(LOCALE, {maximumFractionDigits:1});
const dayMs = 86400000;

export const defaultEntities = Object.freeze({
  temp: 'sensor.sumeteo_temperature',
  sky: 'sensor.sumeteo_sky_description',
  code: 'sensor.sumeteo_icon_value',
  humidity: 'sensor.sumeteo_humidity',
  wind: 'sensor.sumeteo_wind_speed',
  direction: 'sensor.sumeteo_wind_direction',
  pressure: 'sensor.sumeteo_pressure',
  rain: 'sensor.sumeteo_precipitation_current',
  sun: 'sun.sun',
  uv: null, aqi: null, forecast: null, alarm: null, label: null, color: null,
});

const conditions = {
  clear:'Vedro',partly:'Delimično oblačno',cloud:'Oblačno',rain:'Kiša',downpour:'Pljusak',
  snow:'Sneg',sleet:'Susnežica',storm:'Grmljavina',fog:'Magla',wind:'Vetrovito',neutral:'Vreme nedostupno',
};
const codes = {
  skc:'clear',clr:'clear',sunny:'clear','clear-night':'clear',clear:'clear',few:'partly',sct:'partly',partlycloudy:'partly',
  bkn:'partly',ovc:'cloud',overcast:'cloud',cloudy:'cloud',
  ra:'rain',ra1:'rain',rainy:'rain',rain:'rain',dz:'rain',fzra:'sleet',windyrain:'rain',shra:'downpour',pouring:'downpour',
  tsra:'storm',ts:'storm',lightning:'storm','lightning-rainy':'storm',tstorm:'storm',
  sn:'snow',snowy:'snow',shsn:'snow',blsn:'snow',ip:'sleet',sleet:'sleet',rasn:'sleet',snhra:'sleet',hail:'sleet','snowy-rainy':'sleet',
  fg:'fog',br:'fog',hz:'fog',fog:'fog',mist:'fog',hazy:'fog',haze:'fog',du:'fog',fu:'fog',
  wind:'wind',windy:'wind','windy-variant':'wind',
};
function clean(value) {
  if (value == null) return '';
  const text=String(value).trim();
  return /^(unknown|unavailable|none|null|n\/a|nan|—|-)?$/i.test(text) ? '' : text;
}
function num(value) {
  const text=clean(value).replace(',','.');
  return text && Number.isFinite(Number(text)) ? Number(text) : null;
}
function normal(value) {return clean(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');}
function describe(text) {
  if (/grmlj|oluj|nevrem|thunder/.test(text)) return 'storm';
  if (/susnezi|leden[aie] kis|sleet|grad\b/.test(text)) return 'sleet';
  if (/sneg|snez|snow/.test(text)) return 'snow';
  if (/pljus|downpour/.test(text)) return 'downpour';
  if (/kis|rosulj|rain|drizzle/.test(text)) return 'rain';
  if (/magl|izmag|fog|haz[ey]|mist/.test(text)) return 'fog';
  if (/(promenljiv|umereno|delimic|malo|pretezn[oai] vedr|partly|scattered)/.test(text)) return 'partly';
  if (/oblac|naobla|cloud|overcast/.test(text)) return 'cloud';
  if (/vedr|sunc|sunny|clear/.test(text)) return 'clear';
  if (/vetar|vetrov|wind/.test(text)) return 'wind';
  return '';
}
function weather(code,text,precip,forecast) {
  let key=normal(code);
  if (!codes[key] && key.startsWith('n') && codes[key.slice(1)]) key=key.slice(1);
  const stated=describe(normal(text));
  const local=codes[key] || stated;
  let kind=local || codes[normal(forecast)] || 'neutral';
  if (['storm','snow','sleet','downpour','rain','fog'].includes(stated)) kind=stated;
  if (precip!==null && precip>0 && ['clear','partly','cloud','wind','neutral'].includes(kind)) {
    kind=precip>=7.5?'downpour':'rain';
    return {kind,label:conditions[kind]};
  }
  return {kind,label:local && clean(text) && (!stated||stated===kind) ? clean(text) : conditions[kind]};
}
function dateFrom(value) {
  if(!clean(value))return null;
  const d=new Date(value);return Number.isFinite(d.getTime())?d:null;
}

// HA may convert a sensor to the user's preferred unit before delivering its state.
function measure(record, kind) {
  const value = num(record?.state);
  if (value === null) return null;
  const unit = clean(record?.attributes?.unit_of_measurement).toLowerCase();
  if (kind === 'temperature') {
    if (unit === '°f') return (value - 32) * 5 / 9;
    if (unit === 'k') return value - 273.15;
  }
  if (kind === 'wind') {
    if (unit === 'm/s') return value * 3.6;
    if (unit === 'mph') return value * 1.609344;
    if (['kn','kt','knots'].includes(unit)) return value * 1.852;
  }
  if (kind === 'pressure') {
    if (unit === 'pa') return value / 100;
    if (unit === 'kpa') return value * 10;
    if (unit === 'inhg') return value * 33.8638867;
    if (unit === 'mmhg') return value * 1.3332239;
    if (unit === 'bar') return value * 1000;
  }
  return value;
}

const AQI = ['#85deab','#f5c76d','#ffa56c','#ff8582','#d79bf3','#f188b1'];
const UV = ['#85deab','#f5cf69','#ffa56c','#ff8582','#d79bf3'];
function seasonal(date,uv,aqi) {
  const summer=date.md>=420 && date.md<=920;
  const val=summer?uv:aqi;
  if(val==null || val<0)return {name:summer?'UV indeks':'AQI',value:'—',color:'#adc0c9',kind:summer?'uv':'aqi'};
  const scaleValue=Math.round(val);
  const color=summer?UV[scaleValue<3?0:scaleValue<6?1:scaleValue<8?2:scaleValue<11?3:4]
                    :AQI[scaleValue<=50?0:scaleValue<=100?1:scaleValue<=150?2:scaleValue<=200?3:scaleValue<=300?4:5];
  return {name:summer?'UV indeks':'AQI',value:summer?decimal.format(val):String(scaleValue),color,kind:summer?'uv':'aqi'};
}
const bearings=['S','SI','I','JI','J','JZ','Z','SZ'];

export function createWeather(haConfig = {}) {
  const zone = haConfig.time_zone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const dayParts = new Intl.DateTimeFormat('en-CA', {timeZone:zone, year:'numeric', month:'2-digit', day:'2-digit'});
  const shortDay = new Intl.DateTimeFormat(LOCALE, {timeZone:zone, month:'short', day:'numeric'});
  const timeFormat = new Intl.DateTimeFormat(LOCALE, {timeZone:zone, hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
  const dateFormat = new Intl.DateTimeFormat(LOCALE, {timeZone:zone, weekday:'long', month:'long', day:'numeric'});
  const latitude = num(haConfig.latitude);
  const longitude = num(haConfig.longitude);
  const observer = latitude !== null && Math.abs(latitude) <= 90 && longitude !== null && Math.abs(longitude) <= 180
    ? new Observer(latitude, longitude, num(haConfig.elevation) ?? 0) : null;

  function civil(date) {
    const p=Object.fromEntries(dayParts.formatToParts(date).map(v=>[v.type,v.value]));
    return {ordinal:Date.UTC(+p.year,+p.month-1,+p.day)/dayMs,md:+p.month*100 + +p.day};
  }
  function dailyHigh(forecasts, day, unit) {
    if (!Array.isArray(forecasts) || !['°C', '°F', 'K'].includes(unit)) return null;
    for (const row of forecasts) {
      const date = dateFrom(row?.datetime);
      const value = num(row?.temperature);
      if (!date || civil(date).ordinal !== day || value === null) continue;
      let celsius = value;
      if (unit === '°F') celsius = (value - 32) * 5 / 9;
      if (unit === 'K') celsius = value - 273.15;
      return decimal.format(Number(celsius.toFixed(1)) || 0) + ' °C';
    }
    return null;
  }
  let solarMinute=-1, approximate=null, fallbackDates={};
  function localSun(now) {
    if (!observer) return null;
    const minute=Math.floor(+now/60000);
    if(solarMinute!==minute) {
      const eq=Equator(Body.Sun,now,observer,true,true);
      approximate=Horizon(now,observer,eq.ra,eq.dec,'normal').altitude;
      solarMinute=minute;
    }
    return approximate;
  }
  function sunInfo(record,now) {
    const a=record?.attributes||{};
    const elev=num(a.elevation)??localSun(now);
    let day;
    if (record?.state === 'above_horizon' || record?.state === 'below_horizon') {
      day = record.state === 'above_horizon';
    } else if (elev !== null) {
      day = elev >= -0.3;
    } else {
      const hour = Number(timeFormat.formatToParts(now).find(p => p.type === 'hour').value);
      day = hour >= 6 && hour < 18;
    }
    let event=dateFrom(day?a.next_setting:a.next_rising);
    if (event && (+event <= +now || +event-now > dayMs*1.5)) event = null;
    if (!event && observer) {
      const key=day?'set':'rise';
      if(!fallbackDates[key]||+fallbackDates[key]<=+now||+fallbackDates[key]-now>dayMs*1.5) {
        fallbackDates[key]=SearchRiseSet(Body.Sun,observer,day?-1:1,now,2)?.date;
      }
      event=fallbackDates[key];
    }
    return {day,elevation:elev ?? 20,event:event?timeFormat.format(event):'—',label:day?'Zalazak':'Izlazak'};
  }
  let nextFullDay=null, nextFull=null, lunarBlock=null, currentMoon=null;
  function lunar(now,ordinal) {
    if(ordinal!==nextFullDay) {
      let full=SearchMoonPhase(180,new Date(+now-1.5*dayMs),35)?.date;
      if(full && civil(full).ordinal < ordinal) full=SearchMoonPhase(180,now,35)?.date;
      nextFull=full||null;nextFullDay=ordinal;
    }
    const bucket=Math.floor(+now/600000);
    if(bucket!==lunarBlock) {
      const elong=MoonPhase(now), illumination=Illumination(Body.Moon,now);
      const names=['Mlad mesec','Rastući srp','Prva četvrt','Rastući mesec','Pun mesec','Opadajući mesec','Poslednja četvrt','Opadajući srp'];
      currentMoon={fraction:illumination.phase_fraction,waxing:elong<180,phase:names[Math.round(elong/45)%8]};
      lunarBlock=bucket;
    }
    const n=nextFull?civil(nextFull).ordinal-ordinal:null;
    const unit=n%10===1 && n%100!==11?'dan':'dana';
    return {...currentMoon,days:n,count:n==null?'—':n===0?'danas':n===1?'sutra':'za '+n+' '+unit};
  }
  function warning(state,label,color,now) {
    if(state?.state!=='on') return null;
    const a=state.attributes||{};
    const end=dateFrom(a.expires),start=dateFrom(a.onset)||dateFrom(a.effective);
    if(end && now>=end) return null;
    const combined=(normal(color)+' '+normal(a.awareness_level)+' '+normal(a.severity));
    const level=/red|extreme|crven/.test(combined)?'red':/orange|severe|narandz/.test(combined)?'orange':/yellow|moderate|zut/.test(combined)?'yellow':null;
    if(!level && /green|minor|zelen/.test(combined))return null;
    let event=clean(label) || clean(a.event) || 'Meteoalarm';
    if(/^(bez |nema |no alarm|green|zelen)/i.test(event))return null;
    event=event.replace(/\s*[-–·]\s*$/,'').trim();
    let when='';
    if(start && +start>+now) {
      const gap=civil(start).ordinal-civil(now).ordinal;
      when=gap===0?'od '+timeFormat.format(start):gap===1?'sutra':shortDay.format(start);
    } else if(!start && normal(a.urgency)==='future') when='u najavi';
    return {level:level||'yellow',text:event+(when?' · '+when:'')};
  }
  function buildWeatherView(states,now,fields) {
    const state=k=>states[fields[k]]?.state;
    const date=civil(now), sun=sunInfo(states[fields.sun],now);
    const sky=weather(state('code'),state('sky'),num(state('rain')),state('forecast'));
    const temp = measure(states[fields.temp], 'temperature');
    const humid = num(state('humidity'));
    const wind = measure(states[fields.wind], 'wind');
    const direction = num(state('direction'));
    const pressure = measure(states[fields.pressure], 'pressure');
    const bearing=direction!==null && wind!==null && wind>0 && direction>=0 && direction<=360?bearings[Math.round(direction/45)%8]:'';
    return {sky,sun,moon:sun.day?null:lunar(now,date.ordinal),
      temp:temp==null?'—':decimal.format(temp),humidity:humid==null?'—':Math.round(humid)+'%',
      wind:wind==null?'—':decimal.format(wind),bearing,windDeg:bearing?direction:null,
      pressure:pressure==null?'—':String(Math.round(pressure)),
      season:seasonal(date,num(state('uv')),num(state('aqi'))),
      warning:warning(states[fields.alarm],state('label'),state('color'),now)};
  }

  return {civil, dailyHigh, buildWeatherView, dateFormat, timeFormat};
}
