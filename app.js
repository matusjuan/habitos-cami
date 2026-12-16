// App de hábitos — Firebase (Firestore + login con Google)
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { initializeAuth, browserLocalPersistence, indexedDBLocalPersistence, browserPopupRedirectResolver, getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, setDoc, deleteDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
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
const WD=['D','L','M','M','J','V','S'];
const WDL=['dom','lun','mar','mié','jue','vie','sáb'];
const MES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const today=()=>{const d=new Date();d.setHours(12,0,0,0);return d};
const okColor=c=>/^#[0-9a-f]{6}$/i.test(c)?c:COLORS[0];

let habits=[];      // [{id,name,color,days:[0..6],order,created,done:{ymd:true}}]
let sel=today();    // selected day
let store=null;     // {save(h), remove(id)}
let editing=null;
let loaded=false;

const scheduled=(h,d)=>(h.days&&h.days.length?h.days:[0,1,2,3,4,5,6]).includes(d.getDay()) && (!h.created || key(d)>=h.created);
const isDone=(h,d)=>!!(h.done&&h.done[key(d)]);

function streak(h){
  let d=today(),n=0,guard=0;
  if(scheduled(h,d)&&!isDone(h,d)) d=addDays(d,-1);
  while(guard++<800){
    if(h.created&&key(d)<h.created) break;
    if(scheduled(h,d)){ if(isDone(h,d)) n++; else break; }
    d=addDays(d,-1);
  }
  return n;
}
function dayRatio(d){
  const s=habits.filter(h=>scheduled(h,d));
  if(!s.length) return null;
  return s.filter(h=>isDone(h,d)).length/s.length;
}

/* ---------- render ---------- */
function renderHeader(){
  const t=today(), isT=key(sel)===key(t);
  const y=key(sel)===key(addDays(t,-1));
  $('title').textContent=isT?'Hoy':y?'Ayer':WDL[sel.getDay()]+' '+sel.getDate();
  const s=habits.filter(h=>scheduled(h,sel)), d=s.filter(h=>isDone(h,sel)).length;
  const r=s.length?d/s.length:0;
  $('sub').textContent=!loaded?'Cargando tus hábitos…':!habits.length?'Empezá agregando tu primer hábito':!s.length?'No hay hábitos para este día':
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
function renderList(){
  const list=$('list');
  if(!loaded){list.innerHTML='';return}
  if(!habits.length){list.innerHTML='<li class="empty"><b>Todavía no hay hábitos</b>Tocá “+ Nuevo hábito” para agregar el primero.</li>';return}
  const rows=[...habits].sort((a,b)=>(scheduled(b,sel)-scheduled(a,sel))||(a.order-b.order));
  list.innerHTML=rows.map(h=>{
    const on=scheduled(h,sel), dn=isDone(h,sel), st=streak(h), c=okColor(h.color);
    const days=(h.days&&h.days.length&&h.days.length<7)?h.days.map(i=>WDL[i]).join(', '):'Todos los días';
    const meta=on?(st?`🔥 ${st} ${st===1?'día':'días'} seguidos · ${days}`:days):'No toca este día · '+days;
    return `<li class="h${on?'':' off'}" style="--c:${c}">
      <div class="txt" data-edit="${esc(h.id)}"><div class="name">${esc(h.name)}</div><div class="meta">${esc(meta)}</div></div>
      <button class="chk" data-tog="${esc(h.id)}" aria-pressed="${dn}" aria-label="Marcar ${esc(h.name)}"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>
    </li>`}).join('');
}
function renderStats(){
  if($('vStats').hidden) return;
  const t=today();
  // KPIs
  let sch=0,dn=0;
  for(let i=0;i<30;i++){const d=addDays(t,-i);for(const h of habits){if(scheduled(h,d)){sch++;if(isDone(h,d))dn++}}}
  const best=habits.reduce((m,h)=>Math.max(m,streak(h)),0);
  let perfect=0;for(let i=0;i<30;i++){if(dayRatio(addDays(t,-i))===1)perfect++}
  $('kpis').innerHTML=`<div class="kpi hot"><b>${sch?Math.round(dn/sch*100):0}%</b><span>cumplido en 30 días</span></div>
   <div class="kpi"><b>${best}</b><span>mejor racha actual</span></div>
   <div class="kpi"><b>${perfect}</b><span>días perfectos en 30</span></div>`;
  // bars
  let b='';
  for(let i=6;i>=0;i--){const d=addDays(t,-i),r=dayRatio(d)||0;
    b+=`<div class="bar${i===0?' today':''}"><span>${Math.round(r*100)}%</span><div class="col"><div class="fill" style="height:${Math.max(r*100,r?6:0)}%"></div></div><span>${WDL[d.getDay()]}</span></div>`}
  $('bars').innerHTML=b;
  // heatmap 16 weeks, columns = weeks starting Sunday
  const end=t, start=addDays(end,-(7*15+end.getDay()));
  let hm='';
  for(let d=new Date(start);d<=end;d=addDays(d,1)){
    const r=dayRatio(d);
    const bg=r===null||r===0?'var(--empty)':r>=1?'var(--hot)':`color-mix(in srgb,var(--hot) ${Math.round(25+r*55)}%,var(--empty))`;
    hm+=`<i style="background:${bg}" title="${d.getDate()} de ${MES[d.getMonth()]}: ${r===null?'sin hábitos':Math.round(r*100)+'%'}"></i>`;
  }
  $('heat').innerHTML=hm;
  // per habit
  if(!habits.length){$('hs').innerHTML='<li>Cuando agregues hábitos vas a ver acá cómo te va con cada uno.</li>';return}
  $('hs').innerHTML=[...habits].sort((a,b)=>a.order-b.order).map(h=>{
    let s=0,k=0;for(let i=0;i<30;i++){const d=addDays(t,-i);if(scheduled(h,d)){s++;if(isDone(h,d))k++}}
    const p=s?Math.round(k/s*100):0;
    let dots='';for(let i=13;i>=0;i--){const d=addDays(t,-i);dots+=`<i class="${!scheduled(h,d)?'n':isDone(h,d)?'y':''}"></i>`}
    return `<li style="--c:${okColor(h.color)}"><div class="row">${esc(h.name)}<span>${p}% · ${k}/${s}</span></div><div class="track"><div style="width:${p}%"></div></div><div class="dots">${dots}</div></li>`}).join('');
}
function render(){renderHeader();renderList();renderStats()}

/* ---------- storage (Firebase) ---------- */
function toast(m){const t=$('toast');t.textContent=m;t.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>t.style.display='none',2600)}
let unsub=null;
function connect(uid){
  if(unsub) unsub();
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
    remove(id){deleteDoc(doc(fdb,'users',uid,'habits',id)).catch(e=>{console.error(e);toast('No se pudo borrar.')})}
  };
}

/* ---------- actions ---------- */
function toggle(id){
  const h=habits.find(x=>x.id===id);if(!h||!store)return;
  const k=key(sel), done={...h.done};
  if(done[k]) delete done[k]; else done[k]=true;
  h.done=done; render();          // optimistic
  store.save({...h});
  if(done[k]&&dayRatio(sel)===1) toast('¡Completaste todo! 🎉');
}
let fColor=COLORS[0], fDays=[0,1,2,3,4,5,6];
function paintForm(){
  $('fColors').innerHTML=COLORS.map(c=>`<button type="button" style="--c:${c}" data-c="${c}" aria-pressed="${c===fColor}" aria-label="Color"></button>`).join('');
  $('fDays').innerHTML=WD.map((l,i)=>`<button type="button" data-d="${i}" aria-pressed="${fDays.includes(i)}" aria-label="${WDL[i]}">${l}</button>`).join('');
}
function openForm(h){
  editing=h||null;
  $('fTitle').textContent=h?'Editar hábito':'Nuevo hábito';
  $('fName').value=h?h.name:'';
  fColor=h?okColor(h.color):COLORS[habits.length%COLORS.length];
  fDays=h&&h.days&&h.days.length?[...h.days]:[0,1,2,3,4,5,6];
  $('fDel').hidden=!h;
  paintForm();
  $('dlg').showModal();
  if(!h) setTimeout(()=>$('fName').focus(),50);
}
function saveForm(){
  const name=$('fName').value.trim();
  if(!name){$('fName').focus();return}
  if(!fDays.length){toast('Elegí al menos un día');return}
  const days=[...fDays].sort();
  if(editing){
    const h={...editing,name,color:fColor,days};
    habits=habits.map(x=>x.id===h.id?h:x);store&&store.save(h);
  }else{
    const id='h'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
    const h={id,name,color:fColor,days,order:Date.now(),created:key(today()),done:{}};
    habits=[...habits,h];store&&store.save(h);
  }
  $('dlg').close();render();
}
let delArm=false;
function delHabit(){
  if(!editing)return;
  if(!delArm){delArm=true;$('fDel').textContent='¿Seguro? Tocá de nuevo';setTimeout(()=>{delArm=false;$('fDel').textContent='Borrar'},3000);return}
  delArm=false;$('fDel').textContent='Borrar';
  const id=editing.id;habits=habits.filter(x=>x.id!==id);store&&store.remove(id);
  $('dlg').close();render();toast('Hábito borrado');
}
function tab(stats){
  $('tabToday').setAttribute('aria-selected',!stats);$('tabStats').setAttribute('aria-selected',stats);
  $('vToday').hidden=stats;$('vStats').hidden=!stats;
  if(stats) renderStats();
}

$('list').addEventListener('click',e=>{
  const t=e.target.closest('[data-tog]');if(t){toggle(t.dataset.tog);return}
  const ed=e.target.closest('[data-edit]');if(ed){openForm(habits.find(x=>x.id===ed.dataset.edit))}
});
$('week').addEventListener('click',e=>{
  const b=e.target.closest('[data-k]');if(!b)return;
  const [y,m,d]=b.dataset.k.split('-').map(Number);sel=new Date(y,m-1,d,12);render();
});
$('add').addEventListener('click',()=>openForm(null));
$('fColors').addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(b){fColor=b.dataset.c;paintForm()}});
$('fDays').addEventListener('click',e=>{const b=e.target.closest('[data-d]');if(b){const i=+b.dataset.d;fDays=fDays.includes(i)?fDays.filter(x=>x!==i):[...fDays,i];paintForm()}});
$('form').addEventListener('submit',e=>{e.preventDefault();saveForm()});
$('fCancel').addEventListener('click',()=>$('dlg').close());
$('fDel').addEventListener('click',delHabit);
$('tabToday').addEventListener('click',()=>tab(false));
$('tabStats').addEventListener('click',()=>tab(true));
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
$('out').addEventListener('click',()=>{if(unsub)unsub();unsub=null;signOut(auth)});
onAuthStateChanged(auth,u=>{
  $('login').hidden=!!u;$('app').hidden=!u;
  if(u) connect(u.uid); else {habits=[];store=null}
});
if('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});
