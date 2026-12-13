'use strict';

function createGoals() {
  const data = save.goals ??= {};
  const stats = data.stats ??= {};
  data.claimed ??= {};
  const dialog = $('goals');
  let daily = true;
  const permanent = [];
  function max(key, value) { stats[key] = Math.max(stats[key] || 0, value); }
  function series(key, label, targets, rewards) {
    targets.forEach((target,i) => permanent.push({id:key+'-'+target, key, label:label.replace('#',target.toLocaleString('es-ES')), target, reward:rewards[i]}));
  }
  for (const [id,name] of Object.entries(modes)) {
    max('height',records[id].best);
    max('perfect',records[id].bestPerfect);
    max(id,records[id].best);
    series(id, name+' · # pisos en una partida',[15,30,50,75,100,150,200,300],[5,10,15,20,30,45,65,100]);
  }
  series('height','# pisos en una partida',[5,10,25,50,75,100,125,150,200,250,300,400,500],[5,5,10,20,30,50,60,75,90,110,130,160,200]);
  series('perfect','# perfectos en una partida',[3,5,10,20,30,50,75,100,150,200],[5,5,15,20,30,45,60,80,105,130]);
  series('chain','# perfectos seguidos',[3,5,7,10,15,20,25,30,40,50],[5,10,15,25,35,50,65,80,110,150]);
  series('floors','# pisos acumulados',[50,100,250,500,1000,2500,5000,10000,25000],[5,10,15,25,40,65,100,150,250]);
  series('hits','# perfectos acumulados',[25,50,100,250,500,1000,2500,5000],[5,10,15,25,40,65,100,150]);
  series('games','# partidas de 5 pisos o más',[5,10,25,50,100,250,500],[5,10,20,30,50,100,150]);
  series('diamonds','# diamantes ganados jugando',[50,100,250,500,1000,2500,5000,10000],[5,10,15,20,30,50,75,100]);

  // One goal for participation, one for accuracy and one for a specific mode.
  const pools = [
    [['floors',50,10,'Suma 50 pisos'],['floors',100,20,'Suma 100 pisos'],['games',3,10,'Termina 3 partidas de al menos 5 pisos'],['games',5,15,'Termina 5 partidas de al menos 5 pisos']],
    [['hits',10,10,'Consigue 10 perfectos'],['hits',25,20,'Consigue 25 perfectos'],['hits',40,25,'Consigue 40 perfectos'],['diamonds',15,15,'Gana 15 diamantes jugando']],
    Object.entries(modes).flatMap(([id,name])=>[20,40,60].map(n=>[id,n,n/2+5,'Suma '+n+' pisos en '+name]))
  ];
  function refreshDay() {
    const now = new Date();
    const day = [now.getFullYear(),now.getMonth()+1,now.getDate()].join('-');
    if (data.day?.date === day) return false;
    const items = pools.map((pool,i)=>{
      const options = pool.filter(row=>row[3] !== data.day?.items[i].label);
      const [key,target,reward,label] = options[Math.floor(Math.random()*options.length)];
      return {id:day+'-'+i,key,target,reward,label};
    });
    data.day = {date:day,items,stats:{},claimed:{}};
    return true;
  }
  function increment(key,amount=1) {
    for (const obj of [stats,data.day.stats]) obj[key]=(obj[key] || 0)+amount;
  }
  const progress = (item,group) => Math.min(group.stats[item.key] || 0,item.target);
  const ready = (item,group) => !group.claimed[item.id] && progress(item,group) === item.target;
  function badge() {
    const available = data.day.items.some(i=>ready(i,data.day)) || permanent.some(i=>ready(i,data));
    $('trophy').classList.toggle('available',available);
    $('trophy').setAttribute('aria-label',available?'Logros con premios disponibles':'Logros y objetivos diarios');
  }
  function checkDate() {
    if (!refreshDay()) return;
    persist();
    badge();
    if(dialog.open) render(true);
  }
  function claim(item,group) {
    checkDate();
    if ((group !== data && group !== data.day) || !ready(item,group)) return;
    group.claimed[item.id] = true;
    save.gems += item.reward;
    persist();
    window.flushCloud?.();
    playEffect('coin');
    badge();
    render(false,'+'+item.reward+' ◆ recogidos');
  }
  function render(reset=true,message='') {
    const list=$('goal-list'), pos=reset?0:list.scrollTop;
    const group=daily?data.day:data;
    const items=daily?group.items:permanent;
    const count=items.filter(i=>group.claimed[i.id]).length;
    $('daily-tab').setAttribute('aria-pressed',daily);
    $('all-tab').setAttribute('aria-pressed',!daily);
    $('goal-info').textContent=daily?'Se renuevan a medianoche · Hora local':'Cada recompensa se recoge una sola vez';
    $('goal-wallet').textContent='◆ '+save.gems.toLocaleString('es-ES');
    $('goal-status').textContent=message || count+' de '+items.length+' recogidos';
    const rank=i=>group.claimed[i.id]?2:ready(i,group)?0:1;
    const sorted=items.slice().sort((a,b)=>rank(a)-rank(b) || progress(b,group)/b.target-progress(a,group)/a.target);
    list.replaceChildren();
    for(const item of sorted){
      const row=document.createElement('section'), done=group.claimed[item.id];
      const value=progress(item,group);
      row.innerHTML='<div><strong></strong><small></small><progress></progress></div>';
      row.querySelector('strong').textContent=item.label;
      row.querySelector('small').textContent=value+' / '+item.target;
      const bar=row.querySelector('progress');
      bar.max=item.target;
      bar.value=value;
      bar.setAttribute('aria-label',item.label);
      const button=document.createElement('button');
      button.disabled=!ready(item,group);
      button.textContent=done?'✓ Recogido':(button.disabled?'':'Recoger ')+item.reward+' ◆';
      button.className=done?'collected':button.disabled?'locked':'primary';
      button.onclick=()=>claim(item,group);
      row.append(button);
      list.append(row);
    }
    list.scrollTop=pos;
  }
  $('trophy').onclick=()=>{
    checkDate();
    daily=data.day.items.some(i=>ready(i,data.day)) || !permanent.some(i=>ready(i,data));
    render();
    dialog.showModal();
  };
  $('daily-tab').onclick=()=>{daily=true;render()};
  $('all-tab').onclick=()=>{daily=false;render()};
  dialog.onclose=()=>canvas.focus({preventScroll:true});
  refreshDay();
  badge();
  document.addEventListener('visibilitychange',checkDate);
  setInterval(checkDate,1000);
  return {
    refreshBadge: badge,
    addGems(amount){refreshDay();increment('diamonds',amount);},
    floor(perfect){
      refreshDay();
      increment('floors');
      data.day.stats[save.mode]=(data.day.stats[save.mode]||0)+1;
      if(perfect) increment('hits');
      max('height',score);max(save.mode,score);max('perfect',perfectCount);max('chain',combo);
      badge();
    },
    finish(){refreshDay();if(score>=5) increment('games');badge();}
  };
}
