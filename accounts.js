'use strict';
(()=>{
const config=window.SAINTSTACK_FIREBASE;
const enabled=!!config && ['https:','http:'].includes(location.protocol);
const key='saint-stack-web-v1';
let uid;
try { if(enabled)uid=sessionStorage.getItem('stack-account'); } catch {}
const local=id=>key+'-user-'+id;
window.accountStorageKey=uid?local(uid):key;
window.setupAccount=()=>{
 const panel=$('account-panel'), dialog=$('account'), trigger=$('account-button');
 const status=text=>$('account-status').textContent=text;
 let api, profile, stop, busy=false, pending, sending, timer, blocked=false;
 const rank=$('rank'),tabs=$('rank-tabs'),list=$('rank-list'),message=$('rank-message'),footer=$('rank-footer');
 let request=0;
 let stopTop,selectedMode;
 function disconnectTop(){request++;stopTop?.();stopTop=null}
 async function renderRank(mode){
   disconnectTop();
   selectedMode=mode;
   const current=request;
   for(const tab of tabs.children)tab.setAttribute('aria-pressed',tab.dataset.mode===mode);
   list.replaceChildren();footer.replaceChildren();
   if(!profile||blocked){
     message.textContent='Inicia sesión para ver los récords de cada modo.';
     const login=document.createElement('button');
     login.className='primary';login.textContent='Mi cuenta';
     login.onclick=()=>{rank.close();trigger.click()};
     footer.append(login);return;
   }
   message.textContent='Cargando clasificación…';
   try{

       await flush();
       if(current!==request || !rank.open || blocked)return;
       stopTop=api.watchTop(mode,paint,failed);

   }catch{failed()}
   function failed(){
     if(current===request)message.textContent='No se pudo cargar la clasificación. Pulsa el modo para reintentar.';
   }
   function paint(rows,cached){
     if(current!==request || !rank.open)return;
     const name=profile.name;
     const scroll=list.scrollTop;
     list.replaceChildren();
     message.textContent=cached?'Sincronizando clasificación…':rows.length?'Top 25 · Récord de pisos':'Todavía no hay récords en este modo.';
     let place=0,mine=0;
     rows.forEach(({name:alias,score},i)=>{
       if(!i || score!==rows[i-1].score)place=i+1;
       const row=document.createElement('div');
       row.className='rank-row';row.dataset.place=place;
       if(alias===name){mine=place;row.classList.add('mine')}
       for(const [tag,text] of [['b',place],['span',alias],['strong',score.toLocaleString('es-ES')]]){
         const el=document.createElement(tag);el.textContent=text;row.append(el);
       }
       list.append(row);
     });
     list.scrollTop=scroll;
     footer.textContent=(mine?'Tu puesto · '+mine:personalBest(mode)?'Tu récord · '+personalBest(mode)+' pisos':'Aún no tienes pisos en este modo.');
   }
 }
 function personalBest(mode){return save.records[mode].best}
 for(const [mode,label] of Object.entries(modes)){
   const tab=document.createElement('button');tab.textContent=label;tab.dataset.mode=mode;
   tab.onclick=()=>renderRank(mode);tabs.append(tab);
 }
 $('rank-open').onclick=()=>{rank.showModal();renderRank(save.mode)};
 rank.onclose=()=>{disconnectTop();canvas.focus({preventScroll:true})};
 document.addEventListener('visibilitychange',()=>{
   if(rank.open)document.hidden?disconnectTop():renderRank(selectedMode);
 });
 function screen(title){
   $('account-title').textContent=title;
   panel.replaceChildren();
   status('');
 }
 function node(tag,text){
   const el=document.createElement(tag);el.textContent=text;panel.append(el);return el;
 }
 function input(label){
   const field=node('input','');field.placeholder=label;field.setAttribute('aria-label',label);
   field.autocomplete='off';field.spellcheck=false;field.maxLength=20;return field;
 }
 function button(text,action,style=''){
   const el=node('button',text);el.className=style;
   el.onclick=async()=>{
    if(busy)return;
    busy=true;el.disabled=true;
    try{await action()}catch(e){
      status(e.message==='conflict'?'El progreso ha cambiado. Vuelve a consultar la cuenta.':
       e.code==='auth/popup-closed-by-user'?'Se canceló el acceso.':
       'No se pudo completar la operación. Comprueba la conexión y los permisos.');
    }finally{busy=false;el.disabled=false}
   };
 }
 const valid=name=>/^[A-Za-z0-9_]{3,20}$/.test(name);
 const blank=()=>({gems:0,best:0,bestPerfect:0,unlocked:['square']});
 function activate(row){
   const id=api.user(), path=local(id);
   if(id!==uid && localStorage.getItem(path+'-pending')){
     sessionStorage.setItem('stack-account',id);
     location.reload();
     return;
   }
   localStorage.setItem(path,JSON.stringify(row.progress));
   localStorage.setItem(path+'-backup',JSON.stringify(row.progress));
   localStorage.setItem(path+'-revision',String(row.revision));
   localStorage.removeItem(path+'-pending');
   localStorage.removeItem(path+'-sending');
   sessionStorage.setItem('stack-account',id);
   location.reload();
 }
 async function logout(){
   if(!blocked){await flush();if(pending)return status('Hay cambios pendientes de guardar.');}
   stop?.();await api.logout();sessionStorage.removeItem('stack-account');location.reload();
 }
 function conflict(row){
   blocked=true;
   disconnectTop();
   if(rank.open)rank.close();
   stop?.();
   screen('Mi cuenta');
   node('p',row?.banned?'Esta cuenta está bloqueada.':'La cuenta cambió en otro dispositivo o desde Administración. Carga la versión de la nube para continuar.');
   if(!row?.banned)button('Cargar desde la nube',async()=>{const r=await api.load();if(!r.banned)activate(r)},'primary');
   button('Cerrar sesión',logout);
   if(!dialog.open)dialog.showModal();
 }
 dialog.addEventListener('cancel',e=>{if(blocked)e.preventDefault()});
 dialog.querySelector('.close').addEventListener('click',e=>{if(blocked)e.stopImmediatePropagation()},true);
 let delay=2000, last=JSON.stringify(save);
 const path=uid && local(uid);
 function schedule(ms){
   if(timer || sending || blocked || !profile)return;
   timer=setTimeout(flush,ms);
 }
 if(uid && enabled){
   window.queueCloudSave=data=>{
     const json=JSON.stringify(data);
     if(blocked || json===last)return;
     last=pending=json;
     try{localStorage.setItem(path+'-pending','1')}catch{}
     schedule(5000);
   };
   window.flushCloud=flush;
   window.addEventListener('online',flush);
   window.addEventListener('pagehide',flush);
   document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});
 }
 async function flush(){
   clearTimeout(timer);timer=null;
   if(sending){await sending;if(pending&&!blocked&&delay===2000)return flush();return;}
   if(!pending||blocked||!profile||uid!==api.user())return;
   const data=pending;pending=null;
   sending=(async()=>{
    try{
     try{localStorage.setItem(path+'-sending',data)}catch{}
     await api.sync(JSON.parse(data),profile.revision);
     profile.revision++;
     delay=2000;
     localStorage.setItem(local(uid)+'-revision',String(profile.revision));
     localStorage.removeItem(path+'-sending');
     if(!pending && localStorage.getItem(path)===data)localStorage.removeItem(path+'-pending');
     if(dialog.open && $('account-title').textContent==='Mi cuenta' && !pending)status('');
    }catch(e){
     pending??=data;
     delay=Math.min(60000,delay*2);
     if(e.message==='conflict'||e.code==='permission-denied'){
       try{conflict(await api.load())}catch{}
     }
     if(!blocked)status('Sincronización pendiente. Se reintentará automáticamente.');
    }finally{sending=null;if(pending)schedule(delay)}
   })();
   await sending;
 }
 async function attach(row){
   if(row.banned)return conflict(row);
   if(uid!==api.user())return activate(row);
   const path=local(uid);
   // A tab can close after Firestore commits but before the acknowledgement.
   const stable=obj=>JSON.stringify(obj,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
     ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
   const previous=localStorage.getItem(path+'-sending');
   if(previous && Number(localStorage.getItem(path+'-revision'))+1===row.revision &&
      stable(JSON.parse(previous))===stable(row.progress)){
     localStorage.setItem(path+'-revision',String(row.revision));
     localStorage.removeItem(path+'-sending');
     if(localStorage.getItem(path)===previous)localStorage.removeItem(path+'-pending');
   }
   if(Number(localStorage.getItem(path+'-revision'))!==row.revision){
    if(localStorage.getItem(path+'-pending'))return conflict(row);
    return activate(row);
   }
   profile=row;
   if(rank.open)renderRank(selectedMode);
   trigger.textContent=row.name;
   if(save.goals?.day?.date!==row.progress.goals?.day?.date){
     pending=JSON.stringify(save);
     localStorage.setItem(path+'-pending','1');
   }
   stop=api.watch(next=>{
    if(next?.banned || (next?.revision>profile.revision && !(sending && next.revision===profile.revision+1)))conflict(next);
   },()=>status('Se perdió la conexión con la nube.'));
   if(localStorage.getItem(path+'-pending')){pending=JSON.stringify(save);await flush()}
   if(!blocked&&!pending)api.indexScore({...row,progress:save}).catch(()=>{});
   if(!blocked&&dialog.open)show();
 }
 async function identify(){
   const row=await api.load();
   if(row)return attach(row);
   screen('Elige tu nombre');
   node('p','Usa de 3 a 20 letras, números o guiones bajos.');
   const name=input('Nombre de usuario');
   const existing=localStorage.getItem(key+'-linked');
   const take=!existing&&!uid;
   node('p',take?'Tu progreso de invitado se copiará a la cuenta.':'La cuenta empezará con un progreso nuevo.');
   button('Crear perfil',async()=>{
    const value=name.value.trim();
    if(!valid(value))return status('Revisa el formato del nombre.');
    if(value.toLowerCase()==='sainthax')return status('Ese nombre está reservado.');
    try{await api.register(value,take?JSON.parse(JSON.stringify(save)):blank())}
    catch(e){if(e.code==='permission-denied')return status('Nombre ocupado o registro no autorizado.');throw e}
    if(take)localStorage.setItem(key+'-linked',api.user());
    activate(await api.load());
   },'primary');
   button('Cancelar',logout);
 }
 async function show(){
   if(blocked)return;
   screen('Mi cuenta');
   if(!enabled){
    node('p','Invitado · Progreso guardado en este dispositivo.');
    node('p',window.launcher?'El acceso con Google está pendiente de configuración en el navegador.':'El acceso con Google aún no está configurado.');
    return;
   }
   if(!api){status('Conectando con Google…');return}
   if(!profile){
    node('p','Guarda tu progreso y recupéralo en otros dispositivos.');
    button('Continuar con Google',async()=>{if(!api.user())await api.login();await identify()},'primary');
    return;
   }
   node('p',profile.name+' · '+save.gems+' ◆');
   if(pending)status('Sincronización pendiente.');
   button('Cerrar sesión',logout);
 }
 trigger.onclick=()=>{show();dialog.showModal()};
 if(enabled){
  const script=document.createElement('script');
  script.src='./cloud-sdk.js?v=57';
  const unavailable=()=>{trigger.textContent='Cuenta · Sin conexión';status('No se pudo conectar. Vuelve a abrir el juego con conexión.')};
  script.onerror=unavailable;
  let connecting=false;
  async function connect(){
   if(connecting||profile||blocked)return;
   connecting=true;
   try{
    api??=await SaintCloud.connect(config);
    if(uid&&uid!==api.user()){sessionStorage.removeItem('stack-account');location.reload();return}
    if(api.user()) {
     const row=await api.load();
     if(row)await attach(row);
     else if(dialog.open)await identify();
    }else if(dialog.open)show();
    }catch{unavailable();setTimeout(connect,30000)}
   finally{connecting=false}
  }
  script.onload=connect;
  window.addEventListener('online',()=>window.SaintCloud?connect():document.head.append(script));
  document.head.append(script);
 }
};
})();
