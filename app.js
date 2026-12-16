// App de hábitos — Firebase (Firestore + login con Google)
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { initializeAuth, browserLocalPersistence, indexedDBLocalPersistence, browserPopupRedirectResolver, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, setDoc, deleteDoc, onSnapshot, getDoc } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

// En producción el login pasa por el mismo dominio de la página (ver vercel.json),
// así funciona bien en Safari del iPhone y en la app agregada a la pantalla de inicio.
// En la compu: ventana emergente con el dominio normal de Firebase.
// En la app instalada del iPhone: redirección a través del mismo dominio (ver vercel.json).
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const app=initializeApp(standalone?{...firebaseConfig,authDomain:location.host}:firebaseConfig);
const auth=initializeAuth(app,{persistence:[indexedDBLocalPersistence,browserLocalPersistence],popupRedirectResolver:browserPopupRedirectResolver});
auth.languageCode='es';
const fdb=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})});

const COLORS=['#ff6b4a','#f2a922','#2bb673','#1c9cd8','#6c5ce7','#e84393','#0f4c5c','#8d6e63'];
const EMOJIS=['✅','💧','🏃','🧘','📚','🥗','😴','💊','🦷','🚶','🏋️','🎸','✍️','🧹','🌱','📵','☀️','🍎','🚭','💰','🙏','🎨','🐶','❤️'];
const WD=['D','L','M','M','J','V','S'];
const WDL=['dom','lun','mar','mié','jue','vie','sáb'];
const MES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const parse=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d,12)};
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const today=()=>{const d=new Date();d.setHours(12,0,0,0);return d};
const monday=d=>addDays(d,-((d.getDay()+6)%7));
const okColor=c=>/^#[0-9a-f]{6}$/i.test(c)?c:COLORS[0];
const plural=(n,a,b)=>n+' '+(n===1?a:b);

// Hábito: {id,name,emoji,color,freq:'days'|'week',days:[0..6],perWeek,goal,unit,archived,order,created,done:{ymd:true|número}}
let habits=[];
let sel=today();
let store=null;
let editing=null, detail=null, calMonth=null;
let loaded=false;

const goal=h=>Math.max(1,+h.goal||1);
const weekly=h=>h.freq==='week';
const active=()=>habits.filter(h=>!h.archived);
const started=(h,d)=>!h.created||key(d)>=h.created;
const cnt=(h,d)=>{const v=h.done&&h.done[key(d)];return v===true?goal(h):(+v||0)};
const isDone=(h,d)=>cnt(h,d)>=goal(h);
function weekCount(h,d,upto){ // días cumplidos en la semana de d (hasta 'upto' sin incluir, si se pasa)
  let n=0,m=monday(d);for(let i=0;i<7;i++){const x=addDays(m,i);if(upto&&key(x)>=key(upto))break;if(isDone(h,x))n++}return n}
const target=h=>Math.min(7,Math.max(1,+h.perWeek||3));
// ¿Toca este hábito este día? (para la lista)
const scheduled=(h,d)=>started(h,d)&&(weekly(h)||(h.days&&h.days.length?h.days:[0,1,2,3,4,5,6]).includes(d.getDay()));
// ¿Cuenta para el % del día? Los semanales cuentan si se hicieron ese día o si todavía faltaba llegar a la meta.
const counts=(h,d)=>scheduled(h,d)&&(!weekly(h)||isDone(h,d)||weekCount(h,d,d)<target(h));

function streak(h){
  const t=today();
  if(weekly(h)){
    let w=monday(t),n=0;
    if(weekCount(h,w)<target(h)) w=addDays(w,-7);
    for(let g=0;g<200;g++){if(h.created&&key(addDays(w,6))<h.created)break;if(weekCount(h,w)>=target(h))n++;else break;w=addDays(w,-7)}
    return n;
  }
  let d=t,n=0;
  if(scheduled(h,d)&&!isDone(h,d)) d=addDays(d,-1);
  for(let g=0;g<1500;g++){if(!started(h,d))break;if(scheduled(h,d)){if(isDone(h,d))n++;else break}d=addDays(d,-1)}
  return n;
}
function bestStreak(h){
  const t=today();let start=h.created?parse(h.created):addDays(t,-365);
  const ks=Object.keys(h.done||{}).sort();if(ks.length&&ks[0]<key(start))start=parse(ks[0]);
  let best=0,cur=0;
  if(weekly(h)){for(let w=monday(start);w<=t;w=addDays(w,7)){if(weekCount(h,w)>=target(h)){cur++;best=Math.max(best,cur)}else if(key(addDays(w,6))<key(t))cur=0}return best}
  for(let d=new Date(start);d<=t;d=addDays(d,1)){if(!scheduled(h,d)&&!isDone(h,d))continue;if(isDone(h,d)){cur++;best=Math.max(best,cur)}else if(key(d)<key(t))cur=0}
  return best;
}
function rate(h,days){let s=0,k=0;const t=today();for(let i=0;i<days;i++){const d=addDays(t,-i);if(counts(h,d)){s++;if(isDone(h,d))k++}}return{s,k,p:s?Math.round(k/s*100):0}}
function dayRatio(d){
  const s=active().filter(h=>counts(h,d));
  if(!s.length) return null;
  return s.filter(h=>isDone(h,d)).length/s.length;
}
const freqText=h=>weekly(h)?target(h)+' veces por semana':(h.days&&h.days.length&&h.days.length<7)?h.days.map(i=>WDL[i]).join(', '):'Todos los días';

/* ---------- render ---------- */
function renderHeader(){
  const t=today(), isT=key(sel)===key(t);
  const y=key(sel)===key(addDays(t,-1));
  $('title').textContent=isT?'Hoy':y?'Ayer':WDL[sel.getDay()]+' '+sel.getDate();
  const s=active().filter(h=>counts(h,sel)), d=s.filter(h=>isDone(h,sel)).length;
  const r=s.length?d/s.length:0;
  $('sub').textContent=!loaded?'Cargando tus hábitos…':!active().length?'Empezá agregando tu primer hábito':!s.length?'No hay hábitos para este día':
    d===s.length?'¡Todo hecho! '+d+' de '+s.length:d+' de '+s.length+' hechos'+(isT?' hoy':'');
  $('arc').setAttribute('stroke-dasharray',(r*201).toFixed(1)+' 201');
  $('pct').textContent=Math.round(r*100)+'%';
  let html='';
  for(let i=6;i>=0;i--){
    const d=addDays(t,-i), rr=dayRatio(d);
    const cls=rr===null?'':rr>=1?'full':rr>0?'part':'';
    html+=`<button class="day" data-k="${key(d)}" aria-current="${key(d)===key(sel)}" aria-label="${WDL[d.getDay()]} ${d.getDate()}"><small>${WDL[d.getDay()]}</small><b>${d.getDate()}</b><i class="${cls}"></i></button>`;
  }
  $('week').innerHTML=html;
}
function habitRow(h){
  const on=scheduled(h,sel), n=cnt(h,sel), g=goal(h), dn=n>=g, st=streak(h), c=okColor(h.color);
  let meta=freqText(h);
  if(weekly(h)) meta=`${weekCount(h,sel)}/${target(h)} esta semana`;
  if(g>1) meta=`${n}/${g} ${h.unit||''}`.trim()+' · '+meta;
  if(st) meta=`🔥 ${weekly(h)?plural(st,'semana','semanas'):plural(st,'día','días')} · `+meta;
  if(!on) meta='No toca este día · '+freqText(h);
  const pct=Math.min(1,n/g);
  const inner=g>1&&!dn?`<span class="num">${n}</span>`:`<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
  return `<li class="h${on?'':' off'}" style="--c:${c}">
    <span class="emo" aria-hidden="true">${esc(h.emoji||'✅')}</span>
    <div class="txt" data-det="${esc(h.id)}"><div class="name">${esc(h.name)}</div><div class="meta">${esc(meta)}</div></div>
    ${g>1&&n>0?`<button class="minus" data-minus="${esc(h.id)}" aria-label="Restar uno">−</button>`:''}
    <button class="chk${g>1&&!dn&&n>0?' part':''}" style="--p:${Math.round(pct*100)}%" data-tog="${esc(h.id)}" aria-pressed="${dn}" aria-label="Marcar ${esc(h.name)}">${inner}</button>
  </li>`;
}
function renderList(){
  const list=$('list');
  if(!loaded){list.innerHTML='';$('arch').innerHTML='';return}
  const act=active();
  if(!act.length) list.innerHTML='<li class="empty"><b>Todavía no hay hábitos</b>Tocá “+ Nuevo hábito” para agregar el primero.</li>';
  else list.innerHTML=[...act].sort((a,b)=>(scheduled(b,sel)-scheduled(a,sel))||(isDone(a,sel)-isDone(b,sel))||(a.order-b.order)).map(habitRow).join('');
  const ar=habits.filter(h=>h.archived);
  $('arch').innerHTML=ar.length?`<details><summary>Archivados (${ar.length})</summary><ul class="list">${ar.map(h=>`<li class="h off" style="--c:${okColor(h.color)}"><span class="emo">${esc(h.emoji||'✅')}</span><div class="txt" data-edit="${esc(h.id)}"><div class="name">${esc(h.name)}</div><div class="meta">Archivado · tocá para editar o recuperar</div></div></li>`).join('')}</ul></details>`:'';
}
function renderStats(){
  if($('vStats').hidden) return;
  const t=today(), act=active();
  let sch=0,dn=0;
  for(let i=0;i<30;i++){const d=addDays(t,-i);for(const h of act){if(counts(h,d)){sch++;if(isDone(h,d))dn++}}}
  const best=act.reduce((m,h)=>Math.max(m,bestStreak(h)),0);
  let perfect=0;for(let i=0;i<30;i++){if(dayRatio(addDays(t,-i))===1)perfect++}
  // semana actual vs anterior
  const wk=o=>{let s=0,k=0;for(let i=0;i<7;i++){const d=addDays(monday(t),i-7*o);if(d>t)break;for(const h of act){if(counts(h,d)){s++;if(isDone(h,d))k++}}}return s?Math.round(k/s*100):0};
  const w0=wk(0),w1=wk(1),diff=w0-w1;
  $('kpis').innerHTML=`<div class="kpi hot"><b>${sch?Math.round(dn/sch*100):0}%</b><span>cumplido en 30 días</span></div>
   <div class="kpi"><b>${w0}%</b><span>esta semana ${diff===0?'(igual que la anterior)':diff>0?'(+'+diff+' puntos vs. la anterior)':'('+diff+' puntos vs. la anterior)'}</span></div>
   <div class="kpi"><b>${best}</b><span>mejor racha</span></div>
   <div class="kpi"><b>${perfect}</b><span>días perfectos en 30</span></div>`;
  let b='';
  for(let i=6;i>=0;i--){const d=addDays(t,-i),r=dayRatio(d)||0;
    b+=`<div class="bar${i===0?' today':''}"><span>${Math.round(r*100)}%</span><div class="col"><div class="fill" style="height:${Math.max(r*100,r?6:0)}%"></div></div><span>${WDL[d.getDay()]}</span></div>`}
  $('bars').innerHTML=b;
  const start=addDays(monday(t),-7*15);
  let hm='';
  for(let d=new Date(start);d<=t;d=addDays(d,1)){
    const r=dayRatio(d);
    const bg=r===null||r===0?'var(--empty)':r>=1?'var(--hot)':`color-mix(in srgb,var(--hot) ${Math.round(25+r*55)}%,var(--empty))`;
    hm+=`<i style="background:${bg}" title="${d.getDate()} de ${MES[d.getMonth()]}: ${r===null?'sin hábitos':Math.round(r*100)+'%'}"></i>`;
  }
  $('heat').innerHTML=hm;
  renderGenCal();
  // por día de la semana
  const byWd=[1,2,3,4,5,6,0].map(w=>{let s=0,k=0;for(let i=0;i<84;i++){const d=addDays(t,-i);if(d.getDay()!==w)continue;for(const h of act){if(counts(h,d)){s++;if(isDone(h,d))k++}}}return{w,p:s?Math.round(k/s*100):0}});
  const mx=Math.max(1,...byWd.map(x=>x.p));
  $('wdays').innerHTML=byWd.map(x=>`<div class="wrow"><span>${WDL[x.w]}</span><div class="track"><div style="width:${x.p}%;--c:${x.p===mx?'var(--hot)':'var(--deep)'}"></div></div><b>${x.p}%</b></div>`).join('');
  if(!act.length){$('hs').innerHTML='<li>Cuando agregues hábitos vas a ver acá cómo te va con cada uno.</li>';return}
  $('hs').innerHTML=[...act].sort((a,b)=>a.order-b.order).map(h=>{
    const {s,k,p}=rate(h,30);
    let dots='';for(let i=13;i>=0;i--){const d=addDays(t,-i);dots+=`<i class="${isDone(h,d)?'y':!scheduled(h,d)||weekly(h)?'n':''}"></i>`}
    return `<li style="--c:${okColor(h.color)}" data-det="${esc(h.id)}"><div class="row">${esc((h.emoji||'✅')+' '+h.name)}<span>${p}% · ${k}/${s}</span></div><div class="track"><div style="width:${p}%"></div></div><div class="dots">${dots}</div></li>`}).join('');
}
function renderDetail(){
  const h=detail&&habits.find(x=>x.id===detail);
  if(!h||!$('det').open) return;
  const c=okColor(h.color), t=today();
  $('det').style.setProperty('--c',c);
  $('dEmo').textContent=h.emoji||'✅';$('dName').textContent=h.name;
  $('dFreq').textContent=freqText(h)+(goal(h)>1?' · meta '+goal(h)+' '+(h.unit||'por día'):'');
  const r30=rate(h,30), total=Object.keys(h.done||{}).filter(k=>isDone(h,parse(k))).length;
  const u=weekly(h)?['semana','semanas']:['día','días'];
  $('dKpis').innerHTML=`<div class="kpi hot"><b>${streak(h)}</b><span>${u[1]} de racha</span></div><div class="kpi"><b>${bestStreak(h)}</b><span>mejor racha</span></div><div class="kpi"><b>${r30.p}%</b><span>últimos 30 días</span></div><div class="kpi"><b>${total}</b><span>veces en total</span></div>`;
  const m=calMonth, first=new Date(m.getFullYear(),m.getMonth(),1,12), last=new Date(m.getFullYear(),m.getMonth()+1,0,12);
  $('dMonth').textContent=MES[m.getMonth()]+' '+m.getFullYear();
  $('dNext').disabled=key(addDays(last,1))>key(t);
  let g=['L','M','M','J','V','S','D'].map(x=>`<b>${x}</b>`).join('');
  for(let i=0;i<(first.getDay()+6)%7;i++) g+='<span></span>';
  for(let d=new Date(first);d<=last;d=addDays(d,1)){
    const fut=d>t, n=cnt(h,d), dn=n>=goal(h), part=!dn&&n>0, sc=scheduled(h,d);
    g+=`<button class="cd${dn?' y':part?' p':''}${sc?'':' n'}${key(d)===key(t)?' t':''}" data-cd="${key(d)}" ${fut?'disabled':''} aria-pressed="${dn}">${d.getDate()}</button>`;
  }
  $('dCal').innerHTML=g;
}
function render(){renderHeader();renderQuote();renderMood();renderList();renderStats();renderDetail()}

/* ---------- frase del día y calendario general ---------- */
const FRASES=[
'Un paso chiquito hoy vale más que un plan perfecto para mañana.',
'No tiene que ser perfecto, tiene que ser hoy.',
'Lo que hacés todos los días pesa más que lo que hacés de vez en cuando.',
'Tu yo del futuro te está agradeciendo ahora mismo.',
'La constancia le gana al talento cuando el talento no es constante.',
'Hoy también cuenta, aunque sea un poquito.',
'Empezá por lo más fácil. El impulso hace el resto.',
'No rompas la cadena: un día más.',
'Sos más fuerte que tus excusas.',
'Cada tilde es un voto por la persona que querés ser.',
'Descansar también es parte del plan. Volver es lo importante.',
'Si fallaste ayer, hoy es el mejor día para retomar.',
'Hacelo por vos, no para nadie más.',
'La disciplina es elegir lo que querés más por sobre lo que querés ahora.',
'Poquito y siempre le gana a mucho y nunca.',
'Lo que se repite, se vuelve parte de vos.',
'No esperes ganas: las ganas llegan después de empezar.',
'Un buen día se arma de pequeñas decisiones.',
'Celebrá los avances, por más chicos que sean.',
'Hoy es una nueva página. Escribí algo lindo.',
'El progreso no siempre se ve, pero siempre suma.',
'Cuidarte es la mejor inversión que podés hacer.',
'Dos minutos alcanzan para empezar.',
'Nadie llega de un salto: se llega de a pasos.',
'Confiá en el proceso, aunque hoy cueste.',
'Tu energía va donde ponés tu atención.',
'Ser amable con vos misma también es un hábito.',
'Lo difícil de hoy es lo fácil de mañana.',
'Hacé hoy algo que te haga sentir orgullosa.',
'Mejor hecho que perfecto.',
'Volver a empezar no es fracasar, es insistir.',
'Pequeños hábitos, grandes cambios.',
'La rutina que elegís te va a llevar lejos.',
'Hoy sumás un ladrillo más a tu mejor versión.',
'Respirá, enfocate y dale.',
'Las grandes cosas se construyen con días comunes.',
'No te compares: mirá cuánto avanzaste vos.',
'Lo estás haciendo mejor de lo que pensás.',
'Un día a la vez. Hoy es este.',
'Tu bienestar merece un lugar en tu agenda.'
];
function renderQuote(){
  const t=today(), n=Math.floor(Date.UTC(t.getFullYear(),t.getMonth(),t.getDate())/864e5);
  $('quote').textContent='“'+FRASES[n%FRASES.length]+'”';
}
let genMonth=null;
function renderGenCal(){
  const t=today(); if(!genMonth) genMonth=new Date(t.getFullYear(),t.getMonth(),1,12);
  const m=genMonth, first=new Date(m.getFullYear(),m.getMonth(),1,12), last=new Date(m.getFullYear(),m.getMonth()+1,0,12);
  $('gMonth').textContent=MES[m.getMonth()]+' '+m.getFullYear();
  $('gNext').disabled=key(addDays(last,1))>key(t);
  let g=['L','M','M','J','V','S','D'].map(x=>`<b>${x}</b>`).join(''), ok=0, bad=0;
  for(let i=0;i<(first.getDay()+6)%7;i++) g+='<span></span>';
  for(let d=new Date(first);d<=last;d=addDays(d,1)){
    const fut=d>t, r=fut?null:dayRatio(d), isT=key(d)===key(t);
    let cls='', lab='sin hábitos';
    if(r!==null){
      if(r>=1){cls=' y';lab='todo cumplido';ok++}
      else if(isT){cls=r>0?' p':'';lab=Math.round(r*100)+'% (hoy, en curso)'}
      else if(r>0){cls=' p';lab=Math.round(r*100)+'% cumplido';bad++}
      else {cls=' x';lab='no cumplido';bad++}
    }
    const md=(dayData[key(d)]||{}).mood||'';
    g+=`<button class="cd${cls}${isT?' t':''}" data-gd="${key(d)}" ${fut?'disabled':''} title="${d.getDate()} de ${MES[m.getMonth()]}: ${lab}">${d.getDate()}${md?`<small class="md">${esc(md)}</small>`:''}</button>`;
  }
  $('gCal').innerHTML=g;
  $('gSum').textContent=`${plural(ok,'día cumplido','días cumplidos')} y ${plural(bad,'día incompleto','días incompletos')} en ${MES[m.getMonth()]}.`;
}
$('gPrev').addEventListener('click',()=>{genMonth=new Date(genMonth.getFullYear(),genMonth.getMonth()-1,1,12);renderGenCal()});
$('gNext').addEventListener('click',()=>{genMonth=new Date(genMonth.getFullYear(),genMonth.getMonth()+1,1,12);renderGenCal()});
$('gCal').addEventListener('click',e=>{const b=e.target.closest('[data-gd]');if(b&&!b.disabled){sel=parse(b.dataset.gd);tab(false);render();scrollTo({top:0,behavior:'smooth'});toast('Mostrando '+(key(sel)===key(today())?'hoy':WDL[sel.getDay()]+' '+sel.getDate()))}});

/* ---------- ánimo y nota del día ---------- */
const MOODS=[['😢','Mal'],['😕','Más o menos'],['😐','Normal'],['🙂','Bien'],['😄','Genial']];
let dayData={}; // ymd -> {mood,note}
let noteTimer=null, noteDirty=false;
function renderMood(){
  const k=key(sel), d=dayData[k]||{}, isT=k===key(today());
  $('moodQ').textContent=isT?'¿Cómo te sentís hoy?':'¿Cómo te sentiste el '+WDL[sel.getDay()]+' '+sel.getDate()+'?';
  $('moods').innerHTML=MOODS.map(([e,l])=>`<button type="button" data-mood="${e}" aria-pressed="${d.mood===e}" aria-label="${l}" title="${l}">${e}</button>`).join('');
  const ta=$('note');
  if(document.activeElement!==ta&&!noteDirty) ta.value=d.note||'';
  ta.dataset.k=k;
}
function saveDay(k,patch){
  const cur={...(dayData[k]||{}),...patch};
  dayData={...dayData,[k]:cur};
  store&&store.saveDay(k,cur);
}
$('moods').addEventListener('click',e=>{const b=e.target.closest('[data-mood]');if(!b)return;const k=key(sel),cur=(dayData[k]||{}).mood;saveDay(k,{mood:cur===b.dataset.mood?'':b.dataset.mood});renderMood();renderStats()});
$('note').addEventListener('input',()=>{noteDirty=true;clearTimeout(noteTimer);const k=$('note').dataset.k;noteTimer=setTimeout(()=>{saveDay(k,{note:$('note').value.slice(0,1000)});noteDirty=false;$('noteSaved').textContent='Guardado ✓';setTimeout(()=>$('noteSaved').textContent='',1500)},700)});
$('note').addEventListener('blur',()=>{if(noteDirty){clearTimeout(noteTimer);saveDay($('note').dataset.k,{note:$('note').value.slice(0,1000)});noteDirty=false}});

/* ---------- tema claro / oscuro ---------- */
function paintTheme(){
  let t='auto';try{t=localStorage.getItem('tema')||'auto'}catch(e){}
  $('themeSeg').innerHTML=[['auto','Automático'],['light','Claro'],['dark','Oscuro']].map(([v,l])=>`<button type="button" data-th="${v}" aria-pressed="${t===v}">${l}</button>`).join('');
}
$('themeSeg').addEventListener('click',e=>{const b=e.target.closest('[data-th]');if(!b)return;const v=b.dataset.th;
  try{v==='auto'?localStorage.removeItem('tema'):localStorage.setItem('tema',v)}catch(e){}
  if(v==='auto')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=v;paintTheme()});
paintTheme();

/* ---------- recordatorios ---------- */
const VAPID='BJtWWASMRj9UMeYuQMns1aZUyz6inQLxTLTEPWdDuYZuAgPR-SpOa_Zvt_sTgONAi6f-GMHy1-FJcs7lB7hChHU';
const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let rem={times:['21:00'],on:false};
function deviceId(){let id=null;try{id=localStorage.getItem('dispositivo');if(!id){id='d'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);localStorage.setItem('dispositivo',id)}}catch(e){id='d-sin-storage'}return id}
const b64=s=>{const p='='.repeat((4-s.length%4)%4);const r=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(r,c=>c.charCodeAt(0))};
function paintRem(){
  const can='serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
  $('remIos').hidden=!(isIOS&&!standalone);
  $('remNo').hidden=can||(isIOS&&!standalone);
  $('remBox').hidden=!can;
  $('remTimes').innerHTML=rem.times.map((t,i)=>`<div class="trow"><input type="time" value="${esc(t)}" data-ti="${i}" aria-label="Horario ${i+1}"><button type="button" class="btn" data-tdel="${i}" aria-label="Quitar horario">✕</button></div>`).join('');
  const perm=can?Notification.permission:'default';
  $('remState').textContent=!can?'':perm==='denied'?'Las notificaciones están bloqueadas. Activalas en Ajustes > Notificaciones > Hábitos y volvé a intentar.':rem.on?'Activados en este dispositivo ✓ Te aviso solo si te falta algún hábito.':'Todavía no están activados en este dispositivo.';
  $('remOn').textContent=rem.on?'Guardar horarios':'Activar recordatorios';
  $('remTest').hidden=!rem.on;$('remOff').hidden=!rem.on;
}
async function loadRem(){
  if(!store)return;
  try{const d=await store.getPush(deviceId());if(d){rem={times:d.times&&d.times.length?d.times:['21:00'],on:!!d.sub}}}catch(e){}
  paintRem();
}
async function enableRem(){
  const times=[...new Set(rem.times.filter(t=>/^\d\d:\d\d$/.test(t)))].sort();
  if(!times.length){toast('Agregá al menos un horario');return}
  try{
    const perm=await Notification.requestPermission();
    if(perm!=='granted'){paintRem();toast('Sin permiso no puedo mandarte avisos');return}
    const reg=await navigator.serviceWorker.ready;
    let sub=await reg.pushManager.getSubscription();
    if(!sub) sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(VAPID)});
    await store.savePush(deviceId(),{sub:JSON.parse(JSON.stringify(sub)),times,tz:Intl.DateTimeFormat().resolvedOptions().timeZone,device:isIOS?'iPhone':navigator.platform||'',updated:Date.now()});
    rem={times,on:true};paintRem();toast('¡Listo! Recordatorios activados 🔔');
  }catch(e){console.error(e);toast('No se pudo activar ('+(e.message||e)+')')}
}
async function disableRem(){
  try{const reg=await navigator.serviceWorker.ready;const s=await reg.pushManager.getSubscription();if(s)await s.unsubscribe()}catch(e){}
  await store.removePush(deviceId());rem={...rem,on:false};paintRem();toast('Recordatorios desactivados en este dispositivo');
}
async function testRem(){
  try{
    const r=await fetch('/api/test-push',{method:'POST',headers:{Authorization:'Bearer '+await auth.currentUser.getIdToken()}});
    const j=await r.json().catch(()=>({}));
    toast(r.ok?(j.enviadas?'Notificación enviada, fijate en unos segundos':'No encontré este dispositivo, probá activar de nuevo'):'El servidor no pudo mandar la prueba ('+(j.error||r.status)+')');
  }catch(e){toast('No se pudo conectar con el servidor')}
}
$('remBtn').addEventListener('click',()=>{$('meMenu').hidden=true;paintRem();$('remDlg').showModal();loadRem()});
$('remClose').addEventListener('click',()=>$('remDlg').close());
$('remAdd').addEventListener('click',()=>{rem.times=[...rem.times,'09:00'];paintRem()});
$('remTimes').addEventListener('change',e=>{const i=e.target.dataset.ti;if(i!=null){rem.times[+i]=e.target.value;}});
$('remTimes').addEventListener('click',e=>{const b=e.target.closest('[data-tdel]');if(b){rem.times.splice(+b.dataset.tdel,1);paintRem()}});
$('remOn').addEventListener('click',enableRem);
$('remOff').addEventListener('click',disableRem);
$('remTest').addEventListener('click',testRem);

/* ---------- storage (Firebase) ---------- */
function toast(m){const t=$('toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',2600)}
let unsub=null, unsubDays=null;
function connect(uid){
  if(unsub) unsub();
  if(unsubDays) unsubDays();
  dayData={};
  unsubDays=onSnapshot(collection(fdb,'users',uid,'days'),snap=>{const m={};snap.docs.forEach(d=>m[d.id]=d.data());dayData=m;renderMood();renderStats()},err=>console.error(err));
  loaded=false;habits=[];render();
  const timer=setTimeout(()=>{if(!loaded)$('sync').textContent='La conexión tarda más de lo normal…'},10000);
  const col=collection(fdb,'users',uid,'habits');
  unsub=onSnapshot(col,{includeMetadataChanges:true},snap=>{
    clearTimeout(timer);
    habits=snap.docs.map(d=>{const x=d.data();return{...x,id:d.id,done:{...(x.done||{})},days:[...(x.days||[])]}});
    loaded=true;render();
    $('sync').textContent=snap.metadata.hasPendingWrites||snap.metadata.fromCache?'Guardado en este dispositivo, sincronizando…':'Sincronizado ✓ Se ve igual en el celu y en la compu.';
  },err=>{clearTimeout(timer);console.error(err);$('sync').textContent='No se pudo conectar. Probá recargar.'});
  store={
    save(h){const {id,...rest}=h;setDoc(doc(fdb,'users',uid,'habits',id),rest).catch(e=>{console.error(e);toast('No se pudo guardar. Probá de nuevo.')})},
    remove(id){deleteDoc(doc(fdb,'users',uid,'habits',id)).catch(e=>{console.error(e);toast('No se pudo borrar.')})},
    saveDay(k,v){setDoc(doc(fdb,'users',uid,'days',k),v).catch(e=>{console.error(e);toast('No se pudo guardar la nota. ¿Actualizaste las reglas de Firebase?')})},
    async getPush(id){const s=await getDoc(doc(fdb,'users',uid,'push',id));return s.exists()?s.data():null},
    savePush(id,v){return setDoc(doc(fdb,'users',uid,'push',id),v)},
    removePush(id){return deleteDoc(doc(fdb,'users',uid,'push',id))}
  };
}

/* ---------- actions ---------- */
function setCount(h,d,n){
  const k=key(d), done={...h.done};
  if(n<=0) delete done[k]; else done[k]=n>=goal(h)&&goal(h)===1?true:n;
  h.done=done; render(); store&&store.save({...h});
}
function toggle(id,d=sel){
  const h=habits.find(x=>x.id===id);if(!h||!store)return;
  const n=cnt(h,d), g=goal(h), was=dayRatio(d);
  setCount(h,d, n>=g?0:g===1?1:n+1);
  if(isDone(h,d)&&dayRatio(d)===1&&was!==1) toast('¡Completaste todo! 🎉');
}
function minus(id){const h=habits.find(x=>x.id===id);if(h)setCount(h,sel,cnt(h,sel)-1)}

let f={};
function paintForm(){
  $('fEmojis').innerHTML=EMOJIS.map(e=>`<button type="button" data-e="${e}" aria-pressed="${e===f.emoji}">${e}</button>`).join('');
  $('fColors').innerHTML=COLORS.map(c=>`<button type="button" style="--c:${c}" data-c="${c}" aria-pressed="${c===f.color}" aria-label="Color"></button>`).join('');
  $('fFreq').innerHTML=[['days','Días fijos'],['week','Veces por semana']].map(([v,l])=>`<button type="button" data-f="${v}" aria-pressed="${f.freq===v}">${l}</button>`).join('');
  $('fDaysBox').hidden=f.freq!=='days';$('fWeekBox').hidden=f.freq!=='week';
  $('fDays').innerHTML=WD.map((l,i)=>`<button type="button" data-d="${i}" aria-pressed="${f.days.includes(i)}" aria-label="${WDL[i]}">${l}</button>`).join('');
  $('fPer').textContent=f.perWeek;$('fGoal').textContent=f.goal;
  $('fUnitBox').hidden=f.goal<=1;
}
function openForm(h){
  editing=h||null;
  $('fTitle').textContent=h?'Editar hábito':'Nuevo hábito';
  $('fName').value=h?h.name:'';
  $('fUnit').value=h&&h.unit||'';
  f={emoji:h&&h.emoji||EMOJIS[0],color:h?okColor(h.color):COLORS[active().length%COLORS.length],freq:h&&weekly(h)?'week':'days',
     days:h&&h.days&&h.days.length?[...h.days]:[0,1,2,3,4,5,6],perWeek:h?target(h):3,goal:h?goal(h):1};
  $('fDel').hidden=!h;$('fArch').hidden=!h;$('fMove').hidden=!h||h.archived;
  $('fArch').textContent=h&&h.archived?'Recuperar':'Archivar';
  paintForm();
  if($('det').open)$('det').close();
  $('dlg').showModal();
  if(!h) setTimeout(()=>$('fName').focus(),50);
}
function saveForm(){
  const name=$('fName').value.trim();
  if(!name){$('fName').focus();return}
  if(f.freq==='days'&&!f.days.length){toast('Elegí al menos un día');return}
  const data={name,emoji:f.emoji,color:f.color,freq:f.freq,days:[...f.days].sort(),perWeek:f.perWeek,goal:f.goal,unit:$('fUnit').value.trim().slice(0,20)};
  if(editing){
    const h={...editing,...data};
    habits=habits.map(x=>x.id===h.id?h:x);store&&store.save(h);
  }else{
    const id='h'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
    const h={id,...data,archived:false,order:Date.now(),created:key(today()),done:{}};
    habits=[...habits,h];store&&store.save(h);
  }
  $('dlg').close();render();
}
function archive(){
  if(!editing)return;
  const h={...editing,archived:!editing.archived};
  habits=habits.map(x=>x.id===h.id?h:x);store&&store.save(h);
  $('dlg').close();render();toast(h.archived?'Hábito archivado. Lo encontrás al final de la lista.':'Hábito recuperado');
}
function move(dir){
  if(!editing)return;
  const list=active().sort((a,b)=>a.order-b.order), i=list.findIndex(x=>x.id===editing.id), j=i+dir;
  if(j<0||j>=list.length){toast(dir<0?'Ya está primero':'Ya está último');return}
  const a=list[i],b=list[j],oa=a.order;a.order=b.order;b.order=oa;
  if(a.order===b.order)a.order+=dir;
  store&&store.save({...a});store&&store.save({...b});
  editing=a;render();toast(dir<0?'Movido hacia arriba':'Movido hacia abajo');
}
let delArm=false;
function delHabit(){
  if(!editing)return;
  if(!delArm){delArm=true;$('fDel').textContent='¿Seguro? Se pierde el historial';setTimeout(()=>{delArm=false;$('fDel').textContent='Borrar'},3000);return}
  delArm=false;$('fDel').textContent='Borrar';
  const id=editing.id;habits=habits.filter(x=>x.id!==id);store&&store.remove(id);
  $('dlg').close();render();toast('Hábito borrado');
}
function openDetail(id){
  detail=id;const t=today();calMonth=new Date(t.getFullYear(),t.getMonth(),1,12);
  $('det').showModal();renderDetail();
}
function tab(stats){
  $('tabToday').setAttribute('aria-selected',!stats);$('tabStats').setAttribute('aria-selected',stats);
  $('vToday').hidden=stats;$('vStats').hidden=!stats;
  if(stats) renderStats();
}

$('list').addEventListener('click',e=>{
  const t=e.target.closest('[data-tog]');if(t){toggle(t.dataset.tog);return}
  const m=e.target.closest('[data-minus]');if(m){minus(m.dataset.minus);return}
  const d=e.target.closest('[data-det]');if(d){openDetail(d.dataset.det)}
});
$('arch').addEventListener('click',e=>{const ed=e.target.closest('[data-edit]');if(ed)openForm(habits.find(x=>x.id===ed.dataset.edit))});
$('hs').addEventListener('click',e=>{const d=e.target.closest('[data-det]');if(d)openDetail(d.dataset.det)});
$('week').addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b)return;sel=parse(b.dataset.k);render()});
$('add').addEventListener('click',()=>openForm(null));
$('fEmojis').addEventListener('click',e=>{const b=e.target.closest('[data-e]');if(b){f.emoji=b.dataset.e;paintForm()}});
$('fColors').addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(b){f.color=b.dataset.c;paintForm()}});
$('fFreq').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(b){f.freq=b.dataset.f;paintForm()}});
$('fDays').addEventListener('click',e=>{const b=e.target.closest('[data-d]');if(b){const i=+b.dataset.d;f.days=f.days.includes(i)?f.days.filter(x=>x!==i):[...f.days,i];paintForm()}});
document.querySelectorAll('[data-step]').forEach(b=>b.addEventListener('click',()=>{const [k,v]=b.dataset.step.split(':');f[k]=Math.min(k==='perWeek'?7:99,Math.max(1,f[k]+(+v)));paintForm()}));
$('form').addEventListener('submit',e=>{e.preventDefault();saveForm()});
$('fCancel').addEventListener('click',()=>$('dlg').close());
$('fDel').addEventListener('click',delHabit);
$('fArch').addEventListener('click',archive);
$('fUp').addEventListener('click',()=>move(-1));
$('fDown').addEventListener('click',()=>move(1));
$('dClose').addEventListener('click',()=>$('det').close());
$('dEdit').addEventListener('click',()=>openForm(habits.find(x=>x.id===detail)));
$('dPrev').addEventListener('click',()=>{calMonth=new Date(calMonth.getFullYear(),calMonth.getMonth()-1,1,12);renderDetail()});
$('dNext').addEventListener('click',()=>{calMonth=new Date(calMonth.getFullYear(),calMonth.getMonth()+1,1,12);renderDetail()});
$('dCal').addEventListener('click',e=>{const b=e.target.closest('[data-cd]');if(b&&!b.disabled)toggle(detail,parse(b.dataset.cd))});
$('tabToday').addEventListener('click',()=>tab(false));
$('tabStats').addEventListener('click',()=>tab(true));
// Cuenta (arriba a la derecha)
$('me').addEventListener('click',e=>{e.stopPropagation();const m=$('meMenu');m.hidden=!m.hidden;$('me').setAttribute('aria-expanded',!m.hidden)});
document.addEventListener('click',e=>{if(!$('meMenu').hidden&&e.target.isConnected&&!e.target.closest('#meMenu')){$('meMenu').hidden=true;$('me').setAttribute('aria-expanded','false')}});
function showUser(u){
  const name=u.displayName||u.email||'Tu cuenta';
  $('meName').textContent=name;$('meMail').textContent=u.email||'';
  const box=$('me');box.textContent='';
  if(u.photoURL&&/^https:\/\//.test(u.photoURL)){const img=document.createElement('img');img.src=u.photoURL;img.alt='';img.referrerPolicy='no-referrer';img.onerror=()=>{box.textContent=name.trim()[0].toUpperCase()};box.appendChild(img)}
  else box.textContent=name.trim()[0].toUpperCase();
  box.setAttribute('aria-label','Sesión iniciada como '+name);
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){const t=today();if(key(sel)!==key(t)&&Date.now()-(window.__lastSeen||0)>3600e3)sel=t;render()}window.__lastSeen=Date.now()});

render();

/* ---------- login ---------- */
$('gBtn').addEventListener('click',async()=>{
  $('lErr').textContent='';
  const p=new GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});
  try{
    // Ventana emergente en el navegador (celu o compu); redirección solo en la app instalada.
    if(standalone) await signInWithRedirect(auth,p);
    else await signInWithPopup(auth,p);
  }catch(e){
    console.error(e);
    if(e.code==='auth/popup-blocked'||e.code==='auth/operation-not-supported-in-this-environment'){try{await signInWithRedirect(auth,p)}catch(e2){$('lErr').textContent='No se pudo entrar: '+e2.code}}
    else if(e.code==='auth/popup-closed-by-user') $('lErr').textContent='Se cerró la ventana de Google antes de terminar (auth/popup-closed-by-user). Probá de nuevo.';
    else if(e.code!=='auth/cancelled-popup-request') $('lErr').textContent='No se pudo entrar ('+(e.code||e.message)+'). Probá de nuevo.';
  }
});
getRedirectResult(auth).catch(e=>{console.error(e);$('lErr').textContent='No se pudo entrar ('+e.code+').'});
$('out').addEventListener('click',()=>{$('meMenu').hidden=true;if(unsubDays)unsubDays();unsubDays=null;if(unsub)unsub();unsub=null;signOut(auth)});
onAuthStateChanged(auth,u=>{
  $('login').hidden=!!u;$('app').hidden=!u;
  if(u){showUser(u);connect(u.uid)} else {habits=[];store=null}
});
if('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});
