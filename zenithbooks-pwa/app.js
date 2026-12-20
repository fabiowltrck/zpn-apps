const store = {
  data: null,
  async load() {
    this.data = window.amlib ? await window.amlib.load() : JSON.parse(localStorage.getItem('amlib')||'null') || defaultData();
    const d = defaultData();
    this.data = { ...d, ...this.data };
    if(!Array.isArray(this.data.meetings)) this.data.meetings = [];
    if(typeof this.data.notebook !== 'string') this.data.notebook = '';
    this.data.settings = {defaultTab:'dashboard',autoBackup:true,weights:{impacto:1,qualidade:1,aplicabilidade:1,revisita:1},...(this.data.settings||{})};
    this.data.settings.weights={impacto:1,qualidade:1,aplicabilidade:1,revisita:1,...(this.data.settings.weights||{})};
    if(!this.data.settings.ratingScaleV2){ this.data.items.forEach(i=>{const r=Number(i.rating||0); if(r>0&&r<=5) i.rating=r*2;}); this.data.settings.ratingScaleV2=true; }
    if(!Array.isArray(this.data.collections)) this.data.collections=[];
    if(!Array.isArray(this.data.savedFilters)) this.data.savedFilters=[];
    if(!Array.isArray(this.data.applicationHistory)) this.data.applicationHistory=[];
    this.data.items = (this.data.items||[]).map(it=>({applicationRating:0,applicationNotes:'',applicationActions:[],actionChecklist:[],year:'',genre:'',runtimeMin:0,seasons:0,episodes:0,watchedMin:0,episodesWatched:0,...it,seasonsList:Array.isArray(it.seasonsList)?it.seasonsList:[],actionChecklist:Array.isArray(it.actionChecklist)?it.actionChecklist:[],criteria:(it.criteria&&typeof it.criteria==='object')?it.criteria:{},justificativa:String(it.justificativa||'')}));
    this.data.items.forEach(normalizeSeries);
    this.data.items.forEach(it=>{
      if(it.kind==='audio'){
        const src=String(it.sourceUrl||'');
        const cover=String(it.cover||'');
        if(!cover.startsWith('icons/') && /youtu|spotify|soundcloud|scdn|ytimg/i.test(src+' '+cover)){
          it.cover=/youtu/i.test(src)?'icons/audio-youtube.png':(/spotify/i.test(src)?'icons/audio-spotify.png':'icons/audio-generic.png');
          it.coverResolved=it.cover;
        }
        const pm=Number(it.positionMin), dm=Number(it.durationMin);
        if(!Number.isFinite(pm)||pm<=0) it.positionMin=Math.round((Number(it.positionSec||0)/60)*10)/10;
        if(!Number.isFinite(dm)||dm<=0) it.durationMin=Math.round((Number(it.durationSec||0)/60)*10)/10;
      }
    });
    // recupera tempo dos itens que já tinham progresso antes da coleta de minutos existir
    if(!Array.isArray(this.data.stats.sessions)) this.data.stats.sessions=[];
    const totals=new Map();
    this.data.stats.sessions.forEach(x=>totals.set(x.itemId,(totals.get(x.itemId)||0)+Number(x.minutes||0)));
    this.data.items.forEach(it=>{
      if((totals.get(it.id)||0)>0) return;
      let mins=0, kind='reading';
      if(it.kind==='audio'){ mins=Number(it.positionMin||0)||Number(it.positionSec||0)/60; kind='listening'; }
      else if(it.kind==='book'){ mins=Number(it.currentPage||0)*1.5; kind='reading'; }
      else if(it.kind==='movie'){ mins=Number(it.watchedMin||0); kind='watching'; }
      else if(it.kind==='series'){ mins=seriesStats(it).watched*45; kind='watching'; }
      mins=Math.round(mins*10)/10;
      if(mins>0){
        const at=it.finishedAt||it.updatedAt||it.createdAt||nowIso();
        this.data.stats.sessions.push({date:String(at).slice(0,10),kind,minutes:mins,itemId:it.id,at});
      }
    });
    return this.data;
  },
  async save() { if (window.amlib) await window.amlib.save(this.data); else localStorage.setItem('amlib', JSON.stringify(this.data)); }
};
function defaultData(){ return {version:1,items:[],collections:[],savedFilters:[],meetings:[],notebook:'',goals:{booksPerMonth:1,audioMinutesPerMonth:300,videoItemsPerMonth:2,activeDaysPerMonth:12},stats:{sessions:[]},settings:{defaultTab:'dashboard',autoBackup:true,ratingScaleV2:true,weights:{impacto:1,qualidade:1,aplicabilidade:1,revisita:1}},applicationHistory:[]}; }
const $ = (id)=>document.getElementById(id);
const esc = (s)=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const today = ()=>new Date().toISOString().slice(0,10);
const nowIso = ()=>new Date().toISOString();
const uid = ()=> 'i_'+Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function toast(msg){ let el=document.querySelector('.toast'); if(!el){el=document.createElement('div'); el.className='toast'; el.style.cssText='position:fixed;right:20px;bottom:20px;background:#12345f;color:#fff;padding:12px 16px;border-radius:12px;box-shadow:0 10px 24px rgba(0,0,0,.2);z-index:9999;font-size:13px;max-width:360px'; document.body.appendChild(el);} el.textContent=msg; el.style.display='block'; clearTimeout(el._t); el._t=setTimeout(()=>el.style.display='none',2600); }

const PAGES = {
  dashboard:{title:'Início',sub:'Continue de onde parou e descubra o que vem a seguir.'},
  library:{title:'Biblioteca',sub:'Todos os seus livros e áudios em um só lugar.'},
  collections:{title:'Coleções',sub:'Prateleiras montadas por você e atalhos de filtro.'},
  add:{title:'Adicionar',sub:'Cole um link da Amazon/YouTube/etc. ou selecione um arquivo local.'},
  detail:{title:'Detalhes',sub:'Gerencie progresso, notas e sessões.'},
  meetings:{title:'Encontros de leitura',sub:'Organize o livro do mês, capítulos e aprendizados do grupo.'},
  apply:{title:'Aplicação dos conceitos',sub:'Avalie o quanto os conceitos foram aplicados na vida real.'},
  history:{title:'Histórico & Top 5',sub:'Veja seu histórico, mais lidos e avaliações.'},
  stats:{title:'Estatísticas',sub:'Consistência, tempo e evolução das suas metas.'},
  notebook:{title:'Bloco de notas',sub:'Anotações livres para usar nas reuniões.'},
  goals:{title:'Metas',sub:'Defina metas mensais de estudo.'},
  backup:{title:'Backup',sub:'Exporte ou restaure seus dados locais.'},
};
let currentPage='dashboard';
let detailId=null;
let addState = { kind:'book', meta:null, loading:false, error:'' };
let libraryState = { q:'', kind:'all', status:'all', tag:'all', sort:'recent' };
let multi = { on:false, ids:[] };

function statusLabel(s){ return ({queue:'Na fila',doing:'Em andamento',paused:'Pausado',done:'Concluído',dropped:'Abandonado'})[s]||s; }
function kindLabel(k){ return ({book:'Livro',audio:'Áudio',movie:'Filme',series:'Série'})[k] || k; }
function kindIcon(k){ return ({book:'LIVRO',audio:'ÁUDIO',movie:'FILME',series:'SÉRIE'})[k] || 'ITEM'; }
function pct(item){
  if(item.kind==='book'){
    const total=Number(item.totalPages||0), cur=Number(item.currentPage||0);
    return total>0?clamp(Math.round((cur/total)*100),0,100):(item.status==='done'?100:0);
  }
  if(item.kind==='audio'){
    const total=Number(item.durationMin||0)||Number(item.durationSec||0)/60;
    const cur=Number(item.positionMin||0)||Number(item.positionSec||0)/60;
    return total>0?clamp(Math.round((cur/total)*100),0,100):(item.status==='done'?100:0);
  }
  if(item.kind==='movie'){
    const total=Number(item.runtimeMin||0), cur=Number(item.watchedMin||0);
    return total>0?clamp(Math.round((cur/total)*100),0,100):(item.status==='done'?100:0);
  }
  if(item.kind==='series'){
    const s=seriesStats(item);
    return s.total>0?clamp(Math.round((s.watched/s.total)*100),0,100):(item.status==='done'?100:0);
  }
  return item.status==='done'?100:0;
}
function fmtMin(sec){ sec=Number(sec||0); const m=Math.floor(sec/60), s=Math.floor(sec%60); return `${m}:${String(s).padStart(2,'0')}`; }
function fmtAudio(min,sec){ const v=Number(min||0)||Number(sec||0)/60; return (Math.round(v*10)/10).toString().replace('.',','); }
function audioInputVal(min,sec){ const v=Number(min||0)||Number(sec||0)/60; return String(Math.round(v*10)/10); }
function audioIcon(it){
  const src=String(it?.sourceUrl||'');
  if(/youtu/i.test(src)) return 'icons/audio-youtube.png';
  if(/spotify/i.test(src)) return 'icons/audio-spotify.png';
  if(/soundcloud/i.test(src)) return 'icons/audio-generic.png';
  return 'icons/audio-generic.png';
}

// --- Séries: temporadas e episódios separados (progresso por episódio) ---
function newSeasonId(){ return 's_'+Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-3); }
function syncSeriesLegacy(item){
  if(!item || item.kind!=='series') return;
  const st=(item.seasonsList||[]).reduce((a,s)=>{
    (s.episodes||[]).forEach(ep=>{ a.total++; if(ep.watched) a.watched++; }); return a;
  },{total:0,watched:0});
  item.seasons=Math.max(0,(item.seasonsList||[]).length);
  item.episodes=st.total;
  item.episodesWatched=st.watched;
}
function normalizeSeries(item){
  if(!item || item.kind!=='series') return item;
  if(!Array.isArray(item.seasonsList)) item.seasonsList=[];
  if(item.seasonsList.length===0){
    // migração de séries cadastradas no formato antigo (total de episódios)
    const n=Math.max(1,Number(item.seasons||0));
    const total=Math.max(0,Number(item.episodes||0));
    const watched=Math.max(0,Number(item.episodesWatched||0));
    let base=0;
    for(let i=0;i<n;i++){
      const count=Math.floor(total/n)+(i<total%n?1:0);
      const eps=[];
      for(let j=0;j<count;j++) eps.push({id:newSeasonId(),number:j+1,title:'',watched:(base+j)<watched});
      base+=count;
      item.seasonsList.push({id:newSeasonId(),number:i+1,name:'',episodes:eps});
    }
  }
  item.seasonsList.forEach((s,idx)=>{
    s.number=Number(s.number||idx+1);
    s.name=s.name||'';
    if(!Array.isArray(s.episodes)) s.episodes=[];
    s.episodes.forEach((ep,j)=>{
      ep.id=ep.id||newSeasonId(); ep.number=Number(ep.number||j+1);
      ep.title=ep.title||''; ep.watched=!!ep.watched;
    });
  });
  syncSeriesLegacy(item);
  return item;
}
function seriesStats(item){
  if(!item || item.kind!=='series') return {total:0,watched:0};
  normalizeSeries(item);
  let total=0,watched=0;
  (item.seasonsList||[]).forEach(s=>(s.episodes||[]).forEach(ep=>{ total++; if(ep.watched) watched++; }));
  return {total,watched};
}

// Avaliação por critérios (modelo aditivo ponderado — MCDA)
const CRITERIA=[
  {key:'impacto',label:'Impacto / aprendizado',hint:{book:'O que mudou em você',movie:'O que ficou com você',series:'O que ficou com você',audio:'O que você levou daqui'}},
  {key:'qualidade',label:'Qualidade da obra',hint:{book:'Escrita e estrutura',movie:'Roteiro e direção',series:'Roteiro e execução',audio:'Conteúdo e produção'}},
  {key:'aplicabilidade',label:'Aplicabilidade prática',hint:{book:'Você usou na vida real?',movie:'Gerou conversa ou decisão?',series:'Gerou hábito ou conversa?',audio:'Entrou no seu dia a dia?'}},
  {key:'revisita',label:'Vale revisitar / indicar',hint:{book:'Releria ou indicaria?',movie:'Reveria ou indicaria?',series:'Reveria ou indicaria?',audio:'Reouviria ou indicaria?'}},
];
function weights(){ return (store.data?.settings?.weights)||{impacto:1,qualidade:1,aplicabilidade:1,revisita:1}; }
function scoreOf(it){
  if(!it) return 0;
  const c=it.criteria||{}; const w=weights();
  const vals=CRITERIA.map(k=>Number(c[k.key]||0));
  if(vals.some(v=>v>0)){
    let sum=0,tot=0;
    CRITERIA.forEach((k,i)=>{ const wt=Number(w[k.key]??1); if(wt>0&&vals[i]>0){ sum+=vals[i]*wt; tot+=wt; } });
    if(tot>0) return clamp(sum/tot,0,10);
  }
  return clamp(Number(it.rating||0),0,10);
}
function fmtScore(v){ return Number(v||0).toFixed(1).replace('.',','); }

function applyTheme(){
  const light=localStorage.getItem('zb-theme')==='light';
  document.body.classList.toggle('light',light);
  const b=$('themeBtn'); if(b) b.textContent=light?'☾':'☀';
}
function toggleTheme(){
  const light=document.body.classList.toggle('light');
  localStorage.setItem('zb-theme',light?'light':'dark');
  const b=$('themeBtn'); if(b) b.textContent=light?'☾':'☀';
}
function go(page,id){ currentPage=page; if(page==='detail') detailId=id; render(); window.scrollTo({top:0,behavior:'instant'}); }

function render(){
  const d=store.data;
  document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('active', b.dataset.page===currentPage));
  Object.keys(PAGES).forEach(p=>{ const el=$('page-'+p); if(el) el.classList.toggle('hidden', p!==currentPage); });
  const info=PAGES[currentPage]||PAGES.dashboard;
  $('pageTitle').textContent = currentPage==='detail' ? (d.items.find(x=>x.id===detailId)?.title || 'Detalhes') : info.title;
  $('pageSubtitle').textContent = info.sub;
  const fy=$('footYear'); if(fy) fy.textContent=String(new Date().getFullYear());
  const gs=$('globalSearch'); if(gs && document.activeElement!==gs) gs.value=libraryState.q;
  $('sideCount').textContent = `${d.items.length} item${d.items.length===1?'':'s'}`;
  const inprog = d.items.find(x=>x.status==='doing') || d.items[0];
  $('sideMeta').textContent = inprog ? `Continuar: ${inprog.title.slice(0,34)}${inprog.title.length>34?'…':''}` : 'Adicione seu primeiro item.';
  const map={dashboard:renderDashboard,library:renderLibrary,collections:renderCollections,add:renderAdd,detail:renderDetail,meetings:renderMeetings,apply:renderApply,history:renderHistory,stats:renderStats,notebook:renderNotebook,goals:renderGoals,backup:renderBackup};
  (map[currentPage]||renderDashboard)();
  if(currentPage==='dashboard') renderHeroCarousel();
  else if(heroTimer){ clearInterval(heroTimer); heroTimer=null; }
}
function coverImg(item, cls='cover'){
  const src = item.kind==='audio'&&/youtu|spotify|soundcloud/i.test(String(item.sourceUrl||'')) ? audioIcon(item) : (item.coverResolved || item.cover || '');
  if (src) return `<img class="${cls}" src="${esc(src)}" alt="" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><div class="${cls}" style="display:none">${kindIcon(item.kind)}</div>`;
  return `<div class="${cls}">${kindIcon(item.kind)}</div>`;
}
// Cartaz estilo streaming (usado nas prateleiras e no catálogo)
function seriesMeta(item){
  if(item.kind==='series'){ const s=seriesStats(item); return 'T'+Number(item.seasons||0)+' · '+s.watched+'/'+s.total+' ep'; }
  if(item.kind==='book'&&item.totalPages) return 'pág. '+Number(item.currentPage||0)+'/'+Number(item.totalPages);
  if(item.kind==='audio'&&(item.durationMin||item.durationSec)) return fmtAudio(item.positionMin,item.positionSec)+' / '+fmtAudio(item.durationMin,item.durationSec)+' min';
  return item.platform||'';
}
function posterCard(item, rank){
  const src=item.kind==='audio'&&/youtu|spotify|soundcloud/i.test(String(item.sourceUrl||'')) ? audioIcon(item) : (item.coverResolved||item.cover||'');
  const p=pct(item);
  const meta=seriesMeta(item);
  const badge=item.status==='done'?'Concluído':item.status==='doing'?'Em andamento':item.status==='paused'?'Pausado':item.status==='dropped'?'Abandonado':'Na fila';
  return `
    <div class="poster-card" onclick="go('detail','${item.id}')">
      <div class="poster">
        ${src?`<img src="${esc(src)}" alt="" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'">`:''}
        <div class="poster-fallback" style="${src?'display:none':''}">${kindIcon(item.kind)}</div>
        <span class="poster-badge">${badge}</span>
        ${multi.on?`<label class="poster-check" onclick="event.stopPropagation()"><input type="checkbox" ${multi.ids.includes(item.id)?'checked':''} onchange="toggleSelectItem('${item.id}',this.checked)"></label>`:''}
        <div class="poster-pct"><span style="width:${p}%"></span></div>
      </div>
      ${typeof rank==='number'?`<span class="poster-score">${fmtScore(scoreOf(item))}</span><span class="poster-rank">${rank+1}</span>`:''}
      <div class="pc-title">${esc(item.title)}</div>
      <div class="pc-meta">${kindLabel(item.kind)} · ${esc(meta||item.author||'')}</div>
    </div>`;
}
function globalSearch(v){
  libraryState.q=v;
  if(currentPage!=='library'){ go('library'); }
  else renderLibrary();
}
function rail(title,items,linkLabel,linkPage,ranked){
  if(!items.length) return '';
  const id='rail-'+Math.random().toString(36).slice(2,9);
  const nav=`<span class="rail-nav"><button title="Rolar para a esquerda" onclick="scrollRail('${id}',-1)">‹</button><button title="Rolar para a direita" onclick="scrollRail('${id}',1)">›</button></span>`;
  const link=linkLabel?`<span class="rail-link" onclick="go('${linkPage||'library'}')">${esc(linkLabel)} →</span>`:'';
  return `<div class="rail"><div class="rail-head"><h3>${esc(title)}</h3><span style="display:flex;align-items:center;gap:12px">${link}${nav}</span></div><div class="rail-track" id="${id}">${items.map((it,i)=>posterCard(it,ranked?i:null)).join('')}</div></div>`;
}
function scrollRail(id,dir){
  const el=document.getElementById(id); if(!el) return;
  el.scrollBy({left:dir*Math.max(320,el.clientWidth*.8),behavior:'smooth'});
}

let heroSlides=[], heroIdx=0, heroTimer=null;
function getHeroSlides(){
  const pool=(store.data.items||[]).filter(i=>i.kind==='movie'||i.kind==='series');
  const active=pool.filter(i=>i.status==='doing'||i.status==='paused');
  const rest=pool.filter(i=>i.status!=='doing'&&i.status!=='paused')
    .sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')));
  return [...active,...rest].slice(0,6);
}
function heroCarouselHtml(){
  if(!heroSlides.length){
    return `<div class="hero-fade"></div><div class="hero-content">
      <div class="hero-kicker">Sua biblioteca começa aqui</div>
      <h1>Comece sua coleção</h1>
      <div class="hero-desc" id="heroDesc">Adicione filmes ou séries para ver os destaques aqui. Livros e áudios ficam de fora deste banner.</div>
      <div class="hero-actions"><button class="btn primary" onclick="go('add')">+ Adicionar primeiro item</button></div></div>`;
  }
  const it=heroSlides[heroIdx];
  const src=it.coverResolved||it.cover||'';
  const safe=esc(src);
  return `
    ${src?`<div class="hero-bg" style="background-image:url('${safe}')"></div><div class="hero-art" style="background-image:url('${safe}')"></div>`:''}
    <div class="hero-fade"></div>
    <div class="hero-content">
      <div class="hero-kicker">Destaque ${heroIdx+1} de ${heroSlides.length} · ${kindLabel(it.kind)}</div>
      <h1>${esc(it.title)}</h1>
      <div class="hero-meta"><span class="tag">${kindLabel(it.kind)}</span><span class="tag ${it.status==='done'?'green':it.status==='doing'?'gold':''}">${statusLabel(it.status)}</span><span class="tag gold">Índice ${fmtScore(scoreOf(it))}/10</span>${it.year?`<span>${esc(it.year)}</span>`:''}${it.genre?`<span>${esc(it.genre)}</span>`:''}</div>
      <div class="hero-extra">${[
        it.kind==='movie'&&it.runtimeMin?Number(it.runtimeMin)+' min':'',
        it.kind==='series'?(()=>{const ss=seriesStats(it);return 'T'+Number(it.seasons||0)+' · '+ss.watched+'/'+ss.total+' ep';})():'',
        it.platform||'',
        (it.tags||[]).slice(0,3).join(' · ')
      ].filter(Boolean).map(x=>`<span>${esc(String(x))}</span>`).join('')}</div>
      <div class="hero-desc" id="heroDesc">${esc(it.description||it.author||'Um destaque da sua biblioteca.')}</div>
      ${it.description?`<button class="hero-more" id="heroMore" onclick="toggleHeroDesc()">Ver descrição completa ▾</button>`:''}
      <div class="hero-actions"><button class="btn primary" onclick="go('detail','${it.id}')">▶ Abrir</button><button class="btn" onclick="go('library')">Ver biblioteca</button></div>
      <div class="hero-progress"><div class="bar"><span style="width:${pct(it)}%"></span></div><div class="small" style="margin-top:6px">${pct(it)}% concluído</div></div>
    </div>
    <div class="hero-arrows"><button title="Anterior" onclick="heroStep(-1)">‹</button><button title="Próximo" onclick="heroStep(1)">›</button></div>
    <div class="hero-dots">${heroSlides.map((_,i)=>`<button class="${i===heroIdx?'on':''}" title="Destaque ${i+1}" onclick="heroGo(${i})"></button>`).join('')}</div>`;
}
function toggleHeroDesc(){
  const el=$('heroDesc'), btn=$('heroMore'); if(!el) return;
  const open=el.classList.toggle('open');
  if(btn) btn.textContent=open?'Recolher descrição ▴':'Ver descrição completa ▾';
}
function renderHeroCarousel(){
  const el=$('heroCarousel'); if(!el) return;
  el.innerHTML=heroCarouselHtml();
  el.onmouseenter=()=>{ if(heroTimer){clearInterval(heroTimer);heroTimer=null;} };
  el.onmouseleave=()=>startHeroCarousel();
  startHeroCarousel();
}
function startHeroCarousel(){
  if(heroTimer){clearInterval(heroTimer);heroTimer=null;}
  if(heroSlides.length>1) heroTimer=setInterval(()=>{ heroIdx=(heroIdx+1)%heroSlides.length; renderHeroCarousel(); },6500);
}
function heroGo(i){ heroIdx=i; renderHeroCarousel(); }
function heroStep(dir){ if(!heroSlides.length) return; heroIdx=(heroIdx+dir+heroSlides.length)%heroSlides.length; renderHeroCarousel(); }

function renderDashboard(){
  const d=store.data;
  const books=d.items.filter(i=>i.kind==='book');
  const audios=d.items.filter(i=>i.kind==='audio');
  const videos=d.items.filter(i=>i.kind==='movie'||i.kind==='series');
  const doneMonth=d.items.filter(i=>i.status==='done'&&(i.finishedAt||'').slice(0,7)===today().slice(0,7));
  const doneBooksMonth=doneMonth.filter(i=>i.kind==='book').length;
  const doneVideosMonth=doneMonth.filter(i=>i.kind==='movie'||i.kind==='series').length;
  const minsMonth=(d.stats.sessions||[]).filter(s=>(s.date||'').slice(0,7)===today().slice(0,7)&&s.kind==='listening').reduce((a,s)=>a+Number(s.minutes||0),0);
  const activeDays=new Set((d.stats.sessions||[]).filter(s=>Number(s.minutes||0)>0&&(s.date||'').slice(0,7)===today().slice(0,7)).map(s=>s.date)).size;
  heroSlides=getHeroSlides();
  if(heroIdx>=heroSlides.length) heroIdx=0;

  $('page-dashboard').innerHTML=`
    <div class="hero" id="heroCarousel">${heroCarouselHtml()}</div>

    ${rail('Top 10 · Índice Zenith',[...d.items].filter(i=>scoreOf(i)>0).sort((a,b)=>scoreOf(b)-scoreOf(a)||String(b.updatedAt||'').localeCompare(String(a.updatedAt||''))).slice(0,10),'Ver tudo','library',true)}
    ${rail('Lendo agora',books.filter(i=>i.status==='doing'||i.status==='paused').slice(0,12),'Ver livros','library')}
    ${rail('Assistindo agora',videos.filter(i=>i.status==='doing'||i.status==='paused').slice(0,12),'Ver vídeos','library')}
    ${rail('Ouvindo agora',audios.filter(i=>i.status==='doing'||i.status==='paused').slice(0,12),'Ver áudios','library')}
    ${rail('Na fila para ler',books.filter(i=>i.status==='queue').slice(0,12),'Ver livros','library')}
    ${rail('Na fila para assistir/ouvir',[...videos,...audios].filter(i=>i.status==='queue').slice(0,12),'Ver tudo','library')}
    ${rail('Concluídos',[...d.items].filter(i=>i.status==='done').sort((a,b)=>String(b.finishedAt||'').localeCompare(String(a.finishedAt||''))).slice(0,12),'Histórico','history')}
    ${(d.collections||[]).slice(0,4).map(c=>rail(c.name,(c.itemIds||[]).map(id=>d.items.find(i=>i.id===id)).filter(Boolean),'Coleções','collections')).join('')}
    ${(d.savedFilters||[]).length?`<div class="chipbar" style="margin:0 0 24px"><span class="small">Filtros salvos:</span>${d.savedFilters.map(f=>`<span class="chip" onclick="applySavedFilter('${f.id}')">${esc(f.name)}</span>`).join('')}</div>`:''}

    <div class="grid g4" style="margin:6px 0 26px">
      <div class="card metric"><div class="label">Livros</div><div class="value">${books.length}</div><div class="sub">${books.filter(b=>b.status==='done').length} concluídos</div></div>
      <div class="card metric"><div class="label">Áudios</div><div class="value">${audios.length}</div><div class="sub">${audios.filter(a=>a.status==='done').length} concluídos</div></div>
      <div class="card metric"><div class="label">Filmes & Séries</div><div class="value">${videos.length}</div><div class="sub">${videos.filter(v=>v.status==='done').length} concluídos</div></div>
      <div class="card metric"><div class="label">Concluídos no mês</div><div class="value">${doneMonth.length}</div><div class="sub">Livros ${doneBooksMonth}/${d.goals.booksPerMonth} · Vídeo ${doneVideosMonth}/${d.goals.videoItemsPerMonth||0}</div><div class="bar"><span style="width:${clamp((doneBooksMonth/Math.max(1,d.goals.booksPerMonth))*100,0,100)}%"></span></div></div>
    </div>

    <div class="card">
      <div class="section-title"><h3>Metas do mês</h3><button class="btn small" onclick="go('goals')">Ajustar</button></div>
      <div class="grid g4">
        <div class="metric"><div class="label">Livros</div><div class="value" style="font-size:22px">${doneBooksMonth}/${d.goals.booksPerMonth}</div><div class="bar"><span style="width:${clamp((doneBooksMonth/Math.max(1,d.goals.booksPerMonth))*100,0,100)}%"></span></div></div>
        <div class="metric"><div class="label">Áudio (min)</div><div class="value" style="font-size:22px">${minsMonth}/${d.goals.audioMinutesPerMonth}</div><div class="bar"><span style="width:${clamp((minsMonth/Math.max(1,d.goals.audioMinutesPerMonth))*100,0,100)}%"></span></div></div>
        <div class="metric"><div class="label">Filmes/Séries</div><div class="value" style="font-size:22px">${doneVideosMonth}/${d.goals.videoItemsPerMonth||0}</div><div class="bar"><span style="width:${clamp((doneVideosMonth/Math.max(1,d.goals.videoItemsPerMonth||1))*100,0,100)}%"></span></div></div>
        <div class="metric"><div class="label">Dias ativos</div><div class="value" style="font-size:22px">${activeDays}/${d.goals.activeDaysPerMonth}</div><div class="bar"><span style="width:${clamp((activeDays/Math.max(1,d.goals.activeDaysPerMonth))*100,0,100)}%"></span></div></div>
      </div>
      <div class="notice" style="margin-top:16px">Dica: 15 minutos por dia constroem mais repertório do que maratonas esporádicas.</div>
    </div>`;
}
function sortItems(items){
  const list=[...items];
  const s=libraryState.sort;
  if(s==='title') return list.sort((a,b)=>String(a.title||'').localeCompare(String(b.title||''),'pt-BR'));
  if(s==='rating') return list.sort((a,b)=>(Number(b.rating||0)-Number(a.rating||0))||String(a.title||'').localeCompare(String(b.title||''),'pt-BR'));
  if(s==='progress') return list.sort((a,b)=>pct(b)-pct(a));
  if(s==='year') return list.sort((a,b)=>String(b.year||'').localeCompare(String(a.year||'')));
  return list.sort((a,b)=>String(b.updatedAt||b.createdAt||'').localeCompare(String(a.updatedAt||a.createdAt||'')));
}
function renderLibrary(){
  const d=store.data;
  const q=libraryState.q.toLowerCase().trim();
  const items=sortItems(d.items.filter(it=>{
    if(libraryState.kind!=='all'&&it.kind!==libraryState.kind) return false;
    if(libraryState.status!=='all'&&it.status!==libraryState.status) return false;
    if(libraryState.tag!=='all'&&!(it.tags||[]).includes(libraryState.tag)) return false;
    if(q){ const hay=[it.title,it.author,it.notes,it.learn||'',...(it.tags||[])].join(' ').toLowerCase(); if(!hay.includes(q)) return false; }
    return true;
  }));
  const tags=[...new Set(d.items.flatMap(i=>i.tags||[]))].sort();
  const filters=store.data.savedFilters||[];
  const bulk=multi.on?`<div class="bulkbar"><span class="small"><b>${multi.ids.length}</b> selecionado(s)</span>
    <select id="bulkStatus"><option value="">Alterar status…</option>${['queue','doing','paused','done','dropped'].map(x=>`<option value="${x}">${statusLabel(x)}</option>`).join('')}</select>
    <button class="btn small" onclick="applyBulkStatus()">Aplicar status</button>
    <input type="text" id="bulkTag" placeholder="Tag para adicionar">
    <button class="btn small" onclick="applyBulkTag()">Adicionar tag</button>
    <button class="btn small bad" onclick="bulkDelete()">Excluir</button>
    <button class="btn small" onclick="toggleMultiMode()">Cancelar</button></div>`:'';
  $('page-library').innerHTML=`
    <div class="card filter-bar">
      <div class="section-title"><h3>Catálogo</h3><span class="small">${items.length} de ${d.items.length} itens</span></div>
      <div class="grid g4">
        <div class="field"><label>Busca</label><input type="text" id="libQ" placeholder="Título, autor, tag..." value="${esc(libraryState.q)}" oninput="libraryState.q=this.value;renderLibrary()"></div>
        <div class="field"><label>Tipo</label><select id="libKind" onchange="libraryState.kind=this.value;renderLibrary()">
          <option value="all" ${libraryState.kind==='all'?'selected':''}>Todos</option><option value="book" ${libraryState.kind==='book'?'selected':''}>Livros</option><option value="audio" ${libraryState.kind==='audio'?'selected':''}>Áudios</option><option value="movie" ${libraryState.kind==='movie'?'selected':''}>Filmes</option><option value="series" ${libraryState.kind==='series'?'selected':''}>Séries</option></select></div>
        <div class="field"><label>Status</label><select id="libStatus" onchange="libraryState.status=this.value;renderLibrary()">
          <option value="all">Todos</option>${['queue','doing','paused','done','dropped'].map(x=>`<option value="${x}" ${libraryState.status===x?'selected':''}>${statusLabel(x)}</option>`).join('')}</select></div>
        <div class="field"><label>Tag</label><select id="libTag" onchange="libraryState.tag=this.value;renderLibrary()">
          <option value="all">Todas</option>${tags.map(t=>`<option value="${esc(t)}" ${libraryState.tag===t?'selected':''}>${esc(t)}</option>`).join('')}</select></div>
      </div>
      <div class="grid g2" style="margin-top:4px">
        <div class="field" style="margin:0"><label>Ordenar por</label><select id="libSort" onchange="libraryState.sort=this.value;renderLibrary()">
          <option value="recent" ${libraryState.sort==='recent'?'selected':''}>Mais recentes</option><option value="title" ${libraryState.sort==='title'?'selected':''}>Título (A–Z)</option><option value="rating" ${libraryState.sort==='rating'?'selected':''}>Avaliação</option><option value="progress" ${libraryState.sort==='progress'?'selected':''}>Progresso</option><option value="year" ${libraryState.sort==='year'?'selected':''}>Ano</option></select></div>
        <div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;padding-bottom:2px">
          <button class="btn small" onclick="saveCurrentFilter()">★ Salvar filtro</button>
          <button class="btn small ${multi.on?'primary':''}" onclick="toggleMultiMode()">${multi.on?'Selecionando…':'Selecionar vários'}</button>
        </div>
      </div>
      ${filters.length?`<div class="chipbar" style="margin-top:14px"><span class="small">Atalhos:</span>${filters.map(f=>`<span class="chip" onclick="applySavedFilter('${f.id}')">${esc(f.name)}</span><span class="chip" title="Excluir filtro" onclick="deleteSavedFilter('${f.id}')">✕</span>`).join('')}</div>`:''}
    </div>
    ${bulk}
    ${items.length?`<div class="catalog">${items.map(posterCard).join('')}</div>`:`<div class="empty">Nenhum item encontrado.<br><br><button class="btn primary" onclick="go('add')">Adicionar item</button></div>`}`;
}
function toggleMultiMode(){ multi.on=!multi.on; multi.ids=[]; renderLibrary(); }
function toggleSelectItem(id,checked){ if(checked){ if(!multi.ids.includes(id)) multi.ids.push(id); } else multi.ids=multi.ids.filter(x=>x!==id); renderLibrary(); }
function applyBulkStatus(){
  const st=document.getElementById('bulkStatus')?.value; if(!st){toast('Escolha um status.');return;}
  multi.ids.forEach(id=>{const it=store.data.items.find(x=>x.id===id);if(it){it.status=st;it.updatedAt=nowIso();if(st==='done'&&!it.finishedAt)it.finishedAt=nowIso();}});
  store.save(); toast('Status aplicado.'); multi={on:false,ids:[]}; render();
}
function applyBulkTag(){
  const tag=(document.getElementById('bulkTag')?.value||'').trim(); if(!tag){toast('Informe a tag.');return;}
  multi.ids.forEach(id=>{const it=store.data.items.find(x=>x.id===id);if(it){it.tags=it.tags||[];if(!it.tags.includes(tag))it.tags.push(tag);it.updatedAt=nowIso();}});
  store.save(); toast('Tag adicionada.'); multi={on:false,ids:[]}; render();
}
function bulkDelete(){
  if(!multi.ids.length) return;
  if(!confirm('Excluir '+multi.ids.length+' item(ns) selecionado(s)?')) return;
  store.data.items=store.data.items.filter(x=>!multi.ids.includes(x.id));
  store.save(); toast('Itens excluídos.'); multi={on:false,ids:[]}; render();
}
function saveCurrentFilter(){
  const name=prompt('Nome do atalho de filtro:'); if(!name) return;
  store.data.savedFilters=store.data.savedFilters||[];
  store.data.savedFilters.push({id:uid(),name:name.trim(),kind:libraryState.kind,status:libraryState.status,tag:libraryState.tag,q:libraryState.q,sort:libraryState.sort});
  store.save(); toast('Filtro salvo.'); renderLibrary();
}
function applySavedFilter(id){
  const f=(store.data.savedFilters||[]).find(x=>x.id===id); if(!f) return;
  libraryState={q:f.q||'',kind:f.kind||'all',status:f.status||'all',tag:f.tag||'all',sort:f.sort||'recent'};
  go('library');
}
function deleteSavedFilter(id){
  if(!confirm('Excluir este atalho de filtro?')) return;
  store.data.savedFilters=(store.data.savedFilters||[]).filter(x=>x.id!==id);
  store.save(); renderLibrary();
}
function fmtHora(min){ min=Math.round(Number(min||0)); const h=Math.floor(min/60), m=min%60; return h?`${h}h ${String(m).padStart(2,'0')}m`:`${m} min`; }
function sparkBars(values,labels){
  const w=600,h=120,pad=12,n=values.length||1;
  const max=Math.max(1,...values);
  const bw=(w-pad*2)/n;
  const bars=values.map((v,i)=>{
    const bh=Math.max(1,Math.round((v/max)*(h-34)));
    return `<rect x="${(pad+i*bw).toFixed(1)}" y="${(h-20-bh).toFixed(1)}" width="${Math.max(4,bw-4).toFixed(1)}" height="${bh}" fill="#fff" opacity="${v?0.85:0.2}"/><text x="${(pad+i*bw+bw/2).toFixed(1)}" y="${(h-24-bh).toFixed(1)}" font-size="9" fill="#fff" text-anchor="middle">${v||''}</text><text x="${(pad+i*bw+bw/2).toFixed(1)}" y="${h-4}" font-size="8" fill="#888" text-anchor="middle">${esc(labels[i]||'')}</text>`;
  }).join('');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${bars}</svg>`;
}
function sparkLine(values,labels){
  const w=600,h=120,pad=14,n=values.length||1;
  const max=Math.max(1,...values);
  const pts=values.map((v,i)=>`${(pad+i*(w-pad*2)/(n-1||1)).toFixed(1)},${(h-18-(v/max)*(h-36)).toFixed(1)}`).join(' ');
  const dots=values.map((v,i)=>`<circle cx="${(pad+i*(w-pad*2)/(n-1||1)).toFixed(1)}" cy="${(h-18-(v/max)*(h-36)).toFixed(1)}" r="2.5" fill="#fff"/>`).join('');
  const labs=labels.map((l,i)=>`<text x="${(pad+i*(w-pad*2)/(n-1||1)).toFixed(1)}" y="${h-3}" font-size="8" fill="#888" text-anchor="middle">${esc(l)}</text>`).join('');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><line x1="${pad}" y1="${h-18}" x2="${w-pad}" y2="${h-18}" stroke="#333"/><polyline points="${pts}" fill="none" stroke="#fff" stroke-width="2"/>${dots}${labs}</svg>`;
}
function heatmapHtml(sessions){
  const days=[]; const base=new Date(); base.setHours(0,0,0,0);
  for(let i=83;i>=0;i--){ const dt=new Date(base); dt.setDate(base.getDate()-i); days.push(dt); }
  const counts=new Map();
  (sessions||[]).forEach(s=>{ const k=String(s.date||'').slice(0,10); const m=Number(s.minutes||0); if(k&&m>0) counts.set(k,(counts.get(k)||0)+m); });
  const cells=days.map(dt=>{
    const k=dt.toISOString().slice(0,10); const v=counts.get(k)||0;
    const lv=v===0?0:v<2?1:v<5?2:v<10?3:4;
    return `<i class="${lv?'l'+lv:''}" title="${k} · ${v} registro(s)"></i>`;
  }).join('');
  return `<div class="heatmap" style="grid-template-rows:repeat(7,11px)">${cells}</div>`;
}
function statsYearData(year){
  const d=store.data;
  const finished=d.items.filter(i=>i.status==='done'&&String(i.finishedAt||'').startsWith(String(year)));
  const sessions=(d.stats.sessions||[]).filter(s=>String(s.date||'').startsWith(String(year)));
  const audioMin=sessions.filter(s=>s.kind==='listening').reduce((a,s)=>a+Number(s.minutes||0),0);
  const activeDays=new Set(sessions.filter(s=>Number(s.minutes||0)>0).map(s=>String(s.date||'').slice(0,10))).size;
  const genres=new Map();
  finished.forEach(i=>String(i.genre||'').split(',').map(x=>x.trim()).filter(Boolean).forEach(g=>genres.set(g,(genres.get(g)||0)+1)));
  const top=[...d.items].filter(i=>Number(i.rating||0)>0).sort((a,b)=>Number(b.rating||0)-Number(a.rating||0)).slice(0,5);
  return {finished,sessions,audioMin,activeDays,genres,top};
}
function renderStats(){
  const d=store.data;
  const items=d.items||[];
  const sessions=d.stats.sessions||[];
  const now=new Date();
  const months=[],monthLabels=[],doneCounts=[];
  for(let i=11;i>=0;i--){ const dt=new Date(now.getFullYear(),now.getMonth()-i,1); const key=dt.toISOString().slice(0,7); months.push(key); monthLabels.push(dt.toLocaleDateString('pt-BR',{month:'short'}).replace('.','')); doneCounts.push(items.filter(x=>x.status==='done'&&String(x.finishedAt||'').startsWith(key)).length); }
  const weeks=[],weekLabels=[],weekMins=[];
  for(let i=7;i>=0;i--){ const end=new Date(now); end.setDate(now.getDate()-i*7); const start=new Date(end); start.setDate(end.getDate()-6); weeks.push(start); weekLabels.push(start.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'})); weekMins.push(sessions.filter(s=>{const k=String(s.date||'');return k>=start.toISOString().slice(0,10)&&k<=end.toISOString().slice(0,10)&&s.kind==='listening';}).reduce((a,s)=>a+Number(s.minutes||0),0)); }
  const audioMin=items.filter(i=>i.kind==='audio').reduce((a,i)=>a+Number(i.durationSec||0)/60,0);
  const movieMin=items.filter(i=>i.kind==='movie').reduce((a,i)=>a+Number(i.watchedMin||0),0);
  const readMin=items.filter(i=>i.kind==='book').reduce((a,i)=>a+Number(i.currentPage||0)*1.5,0);
  const doneMonth=items.filter(i=>i.status==='done'&&String(i.finishedAt||'').slice(0,7)===today().slice(0,7));
  const activeDays=new Set(sessions.filter(s=>Number(s.minutes||0)>0&&String(s.date||'').slice(0,7)===today().slice(0,7)).map(s=>String(s.date||'').slice(0,10))).size;
  const g=d.goals||{};
  const diffBooks=doneMonth.filter(i=>i.kind==='book').length-Number(g.booksPerMonth||0);
  const diffDays=activeDays-Number(g.activeDaysPerMonth||0);
  $('page-stats').innerHTML=`
    <div class="grid g4">
      <div class="card metric"><div class="label">Tempo estimado total</div><div class="value" style="font-size:24px">${fmtHora(audioMin+movieMin+readMin)}</div><div class="sub">Áudio ${fmtHora(audioMin)} · Vídeo ${fmtHora(movieMin)} · Leitura ${fmtHora(readMin)}</div></div>
      <div class="card metric"><div class="label">Sessões registradas</div><div class="value">${sessions.length}</div><div class="sub">${new Set(sessions.filter(s=>Number(s.minutes||0)>0).map(s=>String(s.date||'').slice(0,10))).size} dias com tempo</div></div>
      <div class="card metric"><div class="label">Concluídos no mês</div><div class="value">${doneMonth.length}</div><div class="sub">${diffBooks>=0?`${diffBooks} acima da meta de livros`:`${Math.abs(diffBooks)} abaixo da meta de livros`}</div></div>
      <div class="card metric"><div class="label">Dias ativos no mês</div><div class="value">${activeDays}</div><div class="sub">${diffDays>=0?`${diffDays} dias à frente da meta`:`${Math.abs(diffDays)} dias em atraso`}</div></div>
    </div>
    <div class="card" style="margin-top:14px">
      <div class="section-title"><h3>Mapa de consistência (12 semanas)</h3><button class="btn small" onclick="annualReport()">Relatório anual (PDF)</button></div>
      ${heatmapHtml(sessions)}
      <div class="small" style="margin-top:6px">Cada quadrado é um dia. Quanto mais claro, mais atividade registrada.</div>
    </div>
    <div class="grid g2" style="margin-top:14px">
      <div class="card"><div class="section-title"><h3>Minutos de áudio por semana</h3></div>${sparkLine(weekMins,weekLabels)}</div>
      <div class="card"><div class="section-title"><h3>Concluídos por mês</h3></div>${sparkBars(doneCounts,monthLabels)}</div>
    </div>
    <div class="card" style="margin-top:14px">
      <div class="section-title"><h3>Comparativo com metas</h3><button class="btn small" onclick="go('goals')">Ajustar metas</button></div>
      <div class="stat-line"><span>Livros concluídos</span><b>${doneMonth.filter(i=>i.kind==='book').length} / ${g.booksPerMonth||0}</b></div>
      <div class="stat-line"><span>Minutos de áudio</span><b>${Math.round(sessions.filter(s=>String(s.date||'').slice(0,7)===today().slice(0,7)&&s.kind==='listening').reduce((a,s)=>a+Number(s.minutes||0),0))} / ${g.audioMinutesPerMonth||0}</b></div>
      <div class="stat-line"><span>Filmes/Séries concluídos</span><b>${doneMonth.filter(i=>i.kind==='movie'||i.kind==='series').length} / ${g.videoItemsPerMonth||0}</b></div>
      <div class="stat-line"><span>Dias ativos</span><b>${activeDays} / ${g.activeDaysPerMonth||0}</b></div>
    </div>`;
}
function annualReport(){
  const y=prompt('Ano do relatório:',String(new Date().getFullYear())); if(!y) return;
  const s=statsYearData(y);
  const genreTop=[...s.genres.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8);
  const totalMin=s.sessions.reduce((a,x)=>a+Number(x.minutes||0),0);
  const rows=s.top.map((it,i)=>`<tr><td>${i+1}</td><td>${esc(it.title)}</td><td>${esc(it.author||'')}</td><td>${Number(it.rating||0)}★</td></tr>`).join('');
  const genreRows=genreTop.map(([g,n])=>`<tr><td>${esc(g)}</td><td>${n}</td></tr>`).join('')||'<tr><td colspan="2">Sem gêneros registrados</td></tr>';
  const html=`<!doctype html><html><head><meta charset="utf-8"><title>Seu ano em mídia · ${y}</title><style>
  body{font-family:Arial,sans-serif;color:#111;margin:40px}h1{font-size:30px;margin:0 0 4px}h2{font-size:16px;margin:26px 0 8px;border-bottom:2px solid #111;padding-bottom:5px}
  .sub{color:#666;font-size:12px;margin-bottom:24px}.grid{display:flex;gap:14px}.box{flex:1;border:1px solid #ddd;padding:14px}.box b{font-size:24px;display:block}.box span{font-size:11px;color:#666;text-transform:uppercase}
  table{width:100%;border-collapse:collapse;font-size:12px}td,th{padding:7px;border-bottom:1px solid #ddd;text-align:left}th{background:#f2f2f2}
  </style></head><body><h1>Seu ano em mídia — ${y}</h1><div class="sub">Zenith Books · relatório gerado localmente</div>
  <div class="grid"><div class="box"><b>${s.finished.length}</b><span>Itens concluídos</span></div><div class="box"><b>${s.activeDays}</b><span>Dias ativos</span></div><div class="box"><b>${fmtHora(totalMin+s.audioMin)}</b><span>Tempo registrado</span></div></div>
  <h2>Top 5 avaliados</h2><table><tr><th>#</th><th>Título</th><th>Autor</th><th>Nota</th></tr>${rows}</table>
  <h2>Gêneros mais presentes</h2><table><tr><th>Gênero</th><th>Conclusões</th></tr>${genreRows}</table>
  </body></html>`;
  if(window.amlib?.printHtml){ window.amlib.printHtml(html,'relatorio-'+y+'.pdf').then(r=>{ if(r?.ok) toast('Relatório salvo em PDF.'); else if(r?.error) toast('Erro: '+r.error); }); }
  else toast('Exportação disponível apenas no aplicativo.');
}

function renderCollections(){
  const d=store.data;
  const cols=d.collections||[];
  const filters=d.savedFilters||[];
  const all=[...d.items].sort((a,b)=>String(a.title||'').localeCompare(String(b.title||''),'pt-BR'));
  $('page-collections').innerHTML=`
    <div class="grid g2">
      <div class="card">
        <div class="section-title"><h3>Nova coleção</h3></div>
        <div class="field"><label>Nome da prateleira</label><input type="text" id="colName" placeholder="Ex.: Estudo de liderança"></div>
        <button class="btn primary" onclick="createCollection()">Criar coleção</button>
        <div class="notice" style="margin-top:14px">Coleções aparecem como prateleiras no Início. Um item pode estar em várias coleções ao mesmo tempo.</div>
      </div>
      <div class="card">
        <div class="section-title"><h3>Atalhos de filtro</h3><span class="small">${filters.length}</span></div>
        ${filters.length?`<div class="chipbar">${filters.map(f=>`<span class="chip" onclick="applySavedFilter('${f.id}')">${esc(f.name)}</span><span class="chip" title="Excluir" onclick="deleteSavedFilter('${f.id}')">✕</span>`).join('')}</div>`:'<div class="empty">Salve filtros na Biblioteca para vê-los aqui.</div>'}
      </div>
    </div>
    <div class="card" style="margin-top:14px">
      <div class="section-title"><h3>Minhas coleções</h3><span class="small">${cols.length} prateleira(s)</span></div>
      ${cols.length?`<div class="stack">${cols.map(c=>{
        const its=(c.itemIds||[]).map(id=>d.items.find(i=>i.id===id)).filter(Boolean);
        return `<div class="item-card" style="cursor:default;display:block">
          <div class="section-title"><h3 style="font-size:14px">${esc(c.name)}</h3><button class="btn small bad" onclick="deleteCollection('${c.id}')">Excluir coleção</button></div>
          <div class="small" style="margin-bottom:8px">${its.length} item(ns)</div>
          <div class="chipbar">${its.length?its.map(it=>`<span class="chip" onclick="go('detail','${it.id}')">${esc(it.title)} <b onclick="event.stopPropagation();removeItemFromCollection('${c.id}','${it.id}')" style="color:#888">✕</b></span>`).join(''):'<span class="small">Coleção vazia.</span>'}</div>
          <div class="field" style="margin:6px 0 0"><label>Adicionar item</label><select onchange="addItemToCollection('${c.id}',this.value)"><option value="">(selecionar)</option>${all.map(it=>`<option value="${it.id}">${esc(it.title)}</option>`).join('')}</select></div>
        </div>`;
      }).join('')}</div>`:'<div class="empty">Nenhuma coleção ainda. Crie a primeira acima.</div>'}
    </div>`;
}
function createCollection(){
  const name=(document.getElementById('colName')?.value||'').trim(); if(!name){toast('Informe o nome.');return;}
  store.data.collections=store.data.collections||[];
  store.data.collections.push({id:uid(),name,itemIds:[],createdAt:nowIso()});
  store.save(); toast('Coleção criada.'); renderCollections();
}
function addItemToCollection(cid,itemId){
  if(!itemId) return;
  const c=(store.data.collections||[]).find(x=>x.id===cid); if(!c) return;
  c.itemIds=c.itemIds||[];
  if(!c.itemIds.includes(itemId)) c.itemIds.push(itemId);
  store.save(); toast('Item adicionado à coleção.'); renderCollections();
}
function removeItemFromCollection(cid,itemId){
  const c=(store.data.collections||[]).find(x=>x.id===cid); if(!c) return;
  c.itemIds=(c.itemIds||[]).filter(x=>x!==itemId); store.save(); renderCollections();
}
function deleteCollection(cid){
  if(!confirm('Excluir esta coleção? Os itens não serão apagados.')) return;
  store.data.collections=(store.data.collections||[]).filter(x=>x.id!==cid);
  store.save(); renderCollections();
}

function renderAdd(){
  const m = addState.meta || {};
  const isBook = addState.kind==='book';
  const isAudio = addState.kind==='audio';
  const isMovie = addState.kind==='movie';
  const isSeries = addState.kind==='series';
  $('page-add').innerHTML = `
    <div class="grid g2">
      <div class="card">
        <div class="section-title"><h3>1) Colar link ou arquivo</h3></div>
        <div class="chips" style="margin-bottom:12px">
          <span class="chip ${isBook?'active':''}" onclick="addState.kind='book';renderAdd()">Livro</span>
          <span class="chip ${isAudio?'active':''}" onclick="addState.kind='audio';renderAdd()">Áudio</span>
          <span class="chip ${isMovie?'active':''}" onclick="addState.kind='movie';renderAdd()">Filme</span>
          <span class="chip ${isSeries?'active':''}" onclick="addState.kind='series';renderAdd()">Série</span>
        </div>
        <div class="field"><label>Link (Amazon, YouTube, IMDb/TMDB, Spotify, site, mp3...)</label><input type="url" id="addUrl" placeholder="https://..." value="${esc(m.sourceUrl||'')}"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn primary" onclick="fetchLinkMeta()">Buscar informações</button>
          ${isAudio?`<button class="btn" onclick="pickLocalAudio()">Escolher arquivo local</button>`:''}
        </div>
        <div id="addMsg" style="margin-top:12px">${addState.loading?'<div class="notice">Buscando metadados...</div>':addState.error?`<div class="notice warn">${esc(addState.error)}</div>`:'<div class="notice">A busca tenta preencher automaticamente. Você pode ajustar tudo antes de salvar.</div>'}</div>
        <div class="hr"></div>
        <div class="small">${isBook?'Livros: melhor resultado com link da Amazon (ASIN/ISBN + metadados da página).': isAudio?'Áudios: YouTube/links diretos/mp3 local funcionam melhor. Spotify/Audible podem exigir abrir na fonte.': 'Filmes/Séries: links do IMDb/TMDB/YouTube trazem mais dados. Links de streaming podem vir incompletos; salve e ajuste manualmente.'}</div>
      </div>
      <div class="card">
        <div class="section-title"><h3>2) Confirmar e salvar</h3></div>
        <div class="field"><label>Título</label><input type="text" id="mTitle" value="${esc(m.title||'')}"></div>
        <div class="field"><label>${isBook?'Autor':(isAudio?'Autor / Canal / Fonte':'Diretor / Criador / Fonte')}</label><input type="text" id="mAuthor" value="${esc(m.author||'')}"></div>
        <div class="two">
          <div class="field"><label>Status</label><select id="mStatus"><option value="queue">Na fila</option><option value="doing">Em andamento</option><option value="done">Concluído</option></select></div>
          <div class="field"><label>Categoria (tag)</label><input type="text" id="mTag" placeholder="Liderança, Mentalidade..."></div>
        </div>
        ${isBook ? `
          <div class="two"><div class="field"><label>Total de páginas</label><input type="number" id="mPages" value="${esc(m.pageCount||'')}"></div>
          <div class="field"><label>ISBN/ASIN</label><input type="text" id="mIsbn" value="${esc(m.isbn||'')}"></div></div>
        ` : isAudio ? `
          <div class="two"><div class="field"><label>Duração (minutos, opcional)</label><input type="number" id="mDur" min="0" step="0.5" value="${m.durationMin!==undefined?audioInputVal(m.durationMin):(m.duration?audioInputVal(0,Number(m.duration)):'')}"></div>
          <div class="field"><label>Plataforma</label><input type="text" id="mPlatform" value="${esc(m.platform||'')}"></div></div>
        ` : `
          <div class="two"><div class="field"><label>Ano</label><input type="text" id="mYear" value="${esc(m.year||'')}"></div>
          <div class="field"><label>Gênero</label><input type="text" id="mGenre" value="${esc(m.genre||'')}"></div></div>
          ${isSeries ? `
            <div class="field"><label>Plataforma</label><input type="text" id="mPlatform" value="${esc(m.platform||'')}"></div>
            <div class="field"><label>Temporadas e episódios</label>
              <div id="seasonBuilder"></div>
              <button type="button" class="btn small" onclick="addSeasonBuilder()">+ Adicionar temporada</button>
              <div class="small" style="margin-top:6px">Cadastre cada temporada e seus episódios separadamente. O progresso será registrado por episódio dentro de cada temporada.</div>
            </div>
          ` : `
            <div class="two">
              <div class="field"><label>Duração (minutos)</label><input type="number" id="mRun" value="${esc(m.runtimeMin||'')}"></div>
              <div class="field"><label>Plataforma</label><input type="text" id="mRun2" value="${esc(m.platform||'')}"></div>
            </div>
          `}
        `}
        <div class="field"><label>URL da capa (ou vazio)</label><input type="text" id="mCover" value="${esc(m.cover||'')}"></div>
        <div class="field"><label>Descrição / notas iniciais</label><textarea id="mDesc">${esc(m.description||'')}</textarea></div>
        ${m.cover ? `<div style="margin-bottom:12px"><img src="${esc(m.cover)}" alt="" style="width:120px;height:170px;object-fit:cover;border-radius:10px;border:1px solid #d7e2ef" onerror="this.style.display='none'"></div>`:''}
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" onclick="saveNewItem()">Salvar na biblioteca</button><button class="btn" onclick="clearAdd()">Limpar</button></div>
      </div>
    </div>`;
  if(isSeries) renderSeasonBuilder();
}

// Construtor de temporadas/episódios no formulário de adição
function ensureSeasonDraft(){
  if(!Array.isArray(addState.seasonsDraft)) addState.seasonsDraft=[];
  const m=addState.meta||{};
  if(addState.seasonsDraft.length===0 && (m.seasons || m.episodes)){
    const n=Math.max(1,Number(m.seasons||1)), total=Math.max(0,Number(m.episodes||0));
    let base=0;
    for(let i=0;i<n;i++){
      const count=Math.floor(total/n)+(i<total%n?1:0); base+=count;
      const eps=[]; for(let j=0;j<count;j++) eps.push({title:''});
      addState.seasonsDraft.push({name:'',episodes:eps});
    }
  }
  if(addState.seasonsDraft.length===0) addState.seasonsDraft.push({name:'',episodes:[]});
}
function addSeasonBuilder(){ ensureSeasonDraft(); addState.seasonsDraft.push({name:'',episodes:[]}); renderAdd(); }
function removeSeasonBuilder(i){ addState.seasonsDraft.splice(i,1); renderAdd(); }
function addEpisodeBuilder(i){ ensureSeasonDraft(); if(!addState.seasonsDraft[i]) return; addState.seasonsDraft[i].episodes.push({title:''}); renderAdd(); }
function removeEpisodeBuilder(i,j){ if(!addState.seasonsDraft[i]) return; addState.seasonsDraft[i].episodes.splice(j,1); renderAdd(); }
function renderSeasonBuilder(){
  ensureSeasonDraft();
  const root=$('seasonBuilder'); if(!root) return;
  root.innerHTML=addState.seasonsDraft.map((s,i)=>`
    <div class="card" style="padding:12px;margin-bottom:10px;background:#151515">
      <div class="section-title" style="margin-bottom:8px"><h3 style="font-size:15px">Temporada ${i+1}</h3><button type="button" class="btn small bad" onclick="removeSeasonBuilder(${i})">Remover</button></div>
      <div class="field"><label>Nome da temporada (opcional)</label><input type="text" data-season-name="${i}" value="${esc(s.name||'')}" placeholder="Ex.: Temporada 1"></div>
      <div class="small" style="margin:6px 0">Episódios desta temporada (${(s.episodes||[]).length})</div>
      ${(s.episodes||[]).map((ep,j)=>`
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px">
          <span class="tag">Ep. ${j+1}</span>
          <input type="text" data-ep-title="${i}-${j}" value="${esc(ep.title||'')}" placeholder="Título do episódio (opcional)" style="flex:1">
          <button type="button" class="btn small bad" onclick="removeEpisodeBuilder(${i},${j})">✕</button>
        </div>`).join('')}
      <button type="button" class="btn small" onclick="addEpisodeBuilder(${i})">+ Adicionar episódio</button>
    </div>`).join('');
}
function readSeasonDraft(){
  document.querySelectorAll('[data-season-name]').forEach(el=>{ const i=Number(el.dataset.seasonName); if(addState.seasonsDraft[i]) addState.seasonsDraft[i].name=el.value.trim(); });
  document.querySelectorAll('[data-ep-title]').forEach(el=>{ const p=el.dataset.epTitle.split('-').map(Number); const ep=addState.seasonsDraft[p[0]]?.episodes?.[p[1]]; if(ep) ep.title=el.value.trim(); });
}

async function fetchLinkMeta(){
  const url = $('addUrl').value.trim();
  if(!url){ toast('Cole um link primeiro.'); return; }
  addState.loading=true; addState.error=''; renderAdd();
  try {
    const r = await window.amlib.fetchMeta(url, addState.kind);
    if(r.ok){ addState.meta = { ...r.meta, kind:addState.kind || r.meta.kind }; addState.kind = addState.meta.kind || addState.kind; addState.seasonsDraft=[]; }
    else { addState.error = r.error || 'Não foi possível buscar metadados.'; addState.meta = { ...(addState.meta||{}), sourceUrl:url }; }
  } catch(e){ addState.error = String(e.message||e); }
  addState.loading=false; renderAdd();
}

async function pickLocalAudio(){
  const r = await window.amlib.pickAudio();
  if(!r || r.canceled) return;
  addState.kind='audio';
  addState.meta = { ...(addState.meta||{}), kind:'audio', title: (r.name||'Áudio').replace(/\.[^.]+$/,''), sourceUrl:r.url, localPath:r.file, platform:'Arquivo local', isDirect:true };
  renderAdd();
}

function clearAdd(){ addState = {kind:addState.kind, meta:null, loading:false, error:'', seasonsDraft:[]}; renderAdd(); }

function saveNewItem(){
  const m = addState.meta || {};
  const title = $('mTitle').value.trim();
  if(!title){ toast('Informe o título.'); return; }
  const kind = addState.kind;
  const item = {
    id: uid(),
    kind,
    title,
    author: $('mAuthor').value.trim(),
    description: $('mDesc').value.trim(),
    cover: $('mCover').value.trim() || m.cover || '',
    coverResolved: $('mCover').value.trim() || m.cover || '',
    sourceUrl: $('addUrl').value.trim() || m.sourceUrl || '',
    localPath: m.localPath || '',
    platform: kind==='audio' ? ($('mPlatform')?.value?.trim() || m.platform || '') : kind==='movie' ? ($('mRun2')?.value?.trim() || m.platform || '') : kind==='series' ? ($('mPlatform')?.value?.trim() || m.platform || '') : (m.source || ''),
    isbn: kind==='book' ? ($('mIsbn')?.value.trim() || '') : '',
    totalPages: kind==='book' ? Number($('mPages')?.value||0) : 0,
    currentPage: 0,
    durationSec: kind==='audio' ? Math.round(Number($('mDur')?.value||0)*60) : 0,
    durationMin: kind==='audio' ? Number($('mDur')?.value||0) : 0,
    positionMin: 0,
    positionSec: 0,
    year: (kind==='movie'||kind==='series') ? ($('mYear')?.value.trim() || m.year || '') : '',
    genre: (kind==='movie'||kind==='series') ? ($('mGenre')?.value.trim() || m.genre || '') : '',
    runtimeMin: kind==='movie' ? Number($('mRun')?.value||m.runtimeMin||0) : 0,
    seasons: 0,
    episodes: 0,
    seasonsList: [],
    watchedMin: 0,
    episodesWatched: 0,
    status: $('mStatus').value,
    rating: 0,
    tags: $('mTag').value.split(',').map(s=>s.trim()).filter(Boolean),
    notes: '',
    learn: '',
    actions: '',
    applicationRating: 0,
    applicationNotes: '',
    recommendedBy: '',
    event: '',
    sessions: [],
    quotes: [],
    createdAt: nowIso(),
    updatedAt: nowIso(),
    finishedAt: $('mStatus').value==='done' ? nowIso() : '',
  };
  // Séries: cada temporada com seus episódios (progresso registrado por episódio)
  if(kind==='series'){
    readSeasonDraft();
    item.seasonsList=(addState.seasonsDraft||[]).map((s,i)=>({
      id:newSeasonId(), number:i+1, name:s.name||'',
      episodes:(s.episodes||[]).map((ep,j)=>({id:newSeasonId(),number:j+1,title:ep.title||'',watched:false}))
    }));
    syncSeriesLegacy(item);
    item.platform=$('mPlatform')?.value?.trim() || item.platform || '';
  }
  store.data.items.unshift(item);
  store.save();
  toast('Item salvo na biblioteca.');
  addState = {kind:addState.kind, meta:null, loading:false, error:''};
  go('detail', item.id);
}
function seriesSeasonHtml(s,i){
  const eps=s.episodes||[];
  const watched=eps.filter(e=>e.watched).length;
  return `
    <div class="card" style="padding:12px;margin-bottom:10px;background:#151515">
      <div class="section-title" style="margin-bottom:8px"><h3 style="font-size:15px">Temporada ${Number(s.number||i+1)}${s.name?` · ${esc(s.name)}`:''}</h3><span class="small">${watched}/${eps.length} assistidos</span></div>
      ${eps.length ? `<div class="list" style="margin-bottom:8px">${eps.map((ep,j)=>`
        <div class="row" style="padding:8px 0">
          <div style="display:flex;gap:8px;align-items:center;flex:1;min-width:0">
            <input type="checkbox" data-ep-watched="${i}-${j}" ${ep.watched?'checked':''}>
            <span class="tag">Ep. ${Number(ep.number||j+1)}</span>
            <input type="text" data-ep-title-edit="${i}-${j}" value="${esc(ep.title||'')}" placeholder="Título (opcional)" style="flex:1">
          </div>
          <button type="button" class="btn small bad" onclick="removeEpisodeFromItem(${i},${j})">✕</button>
        </div>`).join('')}</div>` : '<div class="small" style="margin-bottom:8px">Nenhum episódio cadastrado nesta temporada.</div>'}
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <input type="text" id="newEp-${i}" placeholder="Título do próximo episódio (opcional)" style="flex:1;min-width:160px">
        <button type="button" class="btn small" onclick="addEpisodeToItem(${i})">+ Adicionar episódio</button>
        <button type="button" class="btn small bad" onclick="removeSeasonFromItem(${i})">Remover temporada</button>
      </div>
    </div>`;
}
function seriesProgressHtml(item){
  normalizeSeries(item);
  const st=seriesStats(item);
  return `
    <div class="field"><label>Plataforma</label><input type="text" id="platformEdit" value="${esc(item.platform||'')}"></div>
    <div class="section-title" style="margin-top:8px"><h3 style="font-size:15px">Progresso por temporada</h3><span class="small">${st.watched}/${st.total} episódios assistidos</span></div>
    <div id="seriesSeasons">${(item.seasonsList||[]).map((s,i)=>seriesSeasonHtml(s,i)).join('')}</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
      <button type="button" class="btn small" onclick="addSeasonToItem()">+ Adicionar temporada</button>
      <button type="button" class="btn small primary" onclick="saveSeriesProgress()">Salvar progresso</button>
      <button type="button" class="btn small good" onclick="markVideoDone()">Marcar tudo como assistido</button>
    </div>`;
}
function readSeriesProgress(){
  const it=getItem(); if(!it||it.kind!=='series') return;
  normalizeSeries(it);
  document.querySelectorAll('[data-ep-watched]').forEach(el=>{
    const p=el.dataset.epWatched.split('-').map(Number);
    const ep=it.seasonsList[p[0]]?.episodes?.[p[1]]; if(ep) ep.watched=el.checked;
  });
  document.querySelectorAll('[data-ep-title-edit]').forEach(el=>{
    const p=el.dataset.epTitleEdit.split('-').map(Number);
    const ep=it.seasonsList[p[0]]?.episodes?.[p[1]]; if(ep) ep.title=el.value.trim();
  });
}
function saveSeriesProgress(){
  const it=getItem(); if(!it||it.kind!=='series') return;
  const before=seriesStats(it).watched;
  readSeriesProgress();
  syncSeriesLegacy(it);
  if(it.episodes>0 && it.episodesWatched>=it.episodes){ it.status='done'; it.finishedAt=it.finishedAt||nowIso(); }
  const pe=$('platformEdit'); if(pe) it.platform=pe.value.trim();
  it.updatedAt=nowIso();
  const eps=Math.max(0,it.episodesWatched-before);
  if(eps>0) addSession(it,'watching',eps*45);
  store.save(); toast('Progresso salvo.'); render();
}
function addSeasonToItem(){
  const it=getItem(); if(!it||it.kind!=='series') return;
  normalizeSeries(it);
  it.seasonsList.push({id:newSeasonId(),number:it.seasonsList.length+1,name:'',episodes:[]});
  syncSeriesLegacy(it); it.updatedAt=nowIso(); store.save(); renderDetail();
}
function removeSeasonFromItem(i){
  const it=getItem(); if(!it||it.kind!=='series') return;
  readSeriesProgress();
  it.seasonsList.splice(i,1);
  it.seasonsList.forEach((s,idx)=>s.number=idx+1);
  syncSeriesLegacy(it); it.updatedAt=nowIso(); store.save(); renderDetail();
}
function addEpisodeToItem(i){
  const it=getItem(); if(!it||it.kind!=='series') return;
  readSeriesProgress();
  const s=it.seasonsList[i]; if(!s) return;
  const inp=$('newEp-'+i);
  s.episodes.push({id:newSeasonId(),number:s.episodes.length+1,title:inp?inp.value.trim():'',watched:false});
  syncSeriesLegacy(it); it.updatedAt=nowIso(); store.save(); renderDetail();
}
function removeEpisodeFromItem(i,j){
  const it=getItem(); if(!it||it.kind!=='series') return;
  readSeriesProgress();
  const s=it.seasonsList[i]; if(!s) return;
  s.episodes.splice(j,1);
  s.episodes.forEach((ep,idx)=>ep.number=idx+1);
  syncSeriesLegacy(it); it.updatedAt=nowIso(); store.save(); renderDetail();
}

function renderDetail(){
  const d=store.data;
  const item=d.items.find(i=>i.id===detailId);
  if(!item){ $('page-detail').innerHTML='<div class="empty">Item não encontrado.</div>'; return; }
  const isAudio=item.kind==='audio';
  const isBook=item.kind==='book';
  const isMovie=item.kind==='movie';
  const isSeries=item.kind==='series';
  const yt=item.youtubeId || ((isAudio||isMovie||isSeries) ? ((item.sourceUrl||'').match(/(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{6,})/)||[])[1] : '');
  const embedUrl = yt ? `https://www.youtube.com/embed/${yt}` : '';
  const prog = pct(item);

  const backdrop=item.kind==='audio'&&/youtu|spotify|soundcloud/i.test(String(item.sourceUrl||''))?audioIcon(item):(item.coverResolved||item.cover||'');
  $('page-detail').innerHTML = `
    <div class="hero">
      ${backdrop?`<div class="hero-bg" style="background-image:url('${esc(backdrop)}')"></div>`:''}
      <div class="hero-fade"></div>
      <div class="hero-content">
        <div class="hero-kicker">${kindLabel(item.kind)} · ${statusLabel(item.status)}</div>
        <h1 style="font-size:34px">${esc(item.title)}</h1>
        <div class="hero-meta"><span class="tag">${kindLabel(item.kind)}</span><span class="tag ${item.status==='done'?'green':item.status==='doing'?'gold':''}">${statusLabel(item.status)}</span><span class="tag gold">Índice ${fmtScore(scoreOf(item))}/10</span>${item.year?`<span>${esc(item.year)}</span>`:''}${item.genre?`<span>${esc(item.genre)}</span>`:''}</div>
        <div class="hero-extra">${[
          item.kind==='book'&&item.totalPages?Number(item.currentPage||0)+' / '+Number(item.totalPages)+' pág.':'',
          item.kind==='audio'?fmtAudio(item.positionMin,item.positionSec)+' / '+fmtAudio(item.durationMin,item.durationSec)+' min':'',
          item.kind==='movie'&&item.runtimeMin?Number(item.runtimeMin)+' min':'',
          item.kind==='series'?(()=>{const ss=seriesStats(item);return 'T'+Number(item.seasons||0)+' · '+ss.watched+'/'+ss.total+' ep';})():'',
          item.platform||'',
          (item.tags||[]).slice(0,3).join(' · ')
        ].filter(Boolean).map(x=>`<span>${esc(String(x))}</span>`).join('')}</div>
        <div class="hero-desc" id="heroDesc">${esc(item.description||item.author||'Sem descrição cadastrada.')}</div>
        ${item.description?`<button class="hero-more" id="heroMore" onclick="toggleHeroDesc()">Ver descrição completa ▾</button>`:''}
        <div class="hero-actions">
          ${item.sourceUrl?`<button class="btn small" onclick="window.amlib.openExternal(${JSON.stringify(item.sourceUrl)})">Abrir na fonte</button>`:''}
          <button class="btn small bad" onclick="deleteItem('${item.id}')">Excluir</button>
        </div>
        <div class="hero-progress"><div class="bar"><span style="width:${prog}%"></span></div><div class="small" style="margin-top:6px">${prog}% concluído${item.platform?` · ${esc(item.platform)}`:''}</div></div>
      </div>
    </div>

    <div class="split">
      <div class="card">
        ${isAudio ? `
          <div class="hr"></div>
          <div class="section-title"><h3>Progresso do áudio</h3><span class="small">Registro manual · em minutos</span></div>
          <div class="notice" style="margin-bottom:10px">A reprodução acontece na fonte (YouTube, Spotify etc.). Abra o link e registre aqui até onde chegou.</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
            ${item.sourceUrl?`<button class="btn small primary" onclick="window.amlib.openExternal(${JSON.stringify(item.sourceUrl)})">Abrir na fonte</button>`:''}
            <button class="btn small" onclick="markAudioDone()">Marcar concluído</button>
          </div>
          <div class="two">
            <div class="field"><label>Posição (minutos)</label><input type="number" id="posMin" min="0" step="0.5" value="${audioInputVal(item.positionMin,item.positionSec)}"></div>
            <div class="field"><label>Duração (minutos)</label><input type="number" id="durMin" min="0" step="0.5" value="${audioInputVal(item.durationMin,item.durationSec)}"></div>
          </div>
          <button class="btn small primary" onclick="saveAudioProgress()">Salvar progresso</button>
                ` : isBook ? `
          <div class="hr"></div>
          <div class="section-title"><h3>Progresso de leitura</h3></div>
          <div class="two">
            <div class="field"><label>Página atual</label><input type="number" id="curPage" value="${Number(item.currentPage||0)}"></div>
            <div class="field"><label>Total de páginas</label><input type="number" id="totPages" value="${Number(item.totalPages||0)}"></div>
          </div>
          <button class="btn small" onclick="saveBookProgress()">Salvar progresso</button>
        ` : isMovie ? `
          <div class="hr"></div>
          <div class="section-title"><h3>Progresso do filme</h3></div>
          ${embedUrl ? `<iframe width="100%" height="260" style="border:0;border-radius:12px;margin-bottom:10px" src="${esc(embedUrl)}" title="Trailer/YouTube" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`:''}
          <div class="two">
            <div class="field"><label>Minutos assistidos</label><input type="number" id="watchedMin" value="${Number(item.watchedMin||0)}"></div>
            <div class="field"><label>Duração total (min)</label><input type="number" id="runtimeMin" value="${Number(item.runtimeMin||0)}"></div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn small" onclick="saveVideoProgress()">Salvar progresso</button><button class="btn small" onclick="markVideoDone()">Marcar concluído</button></div>
        ` : `
          <div class="hr"></div>
          <div class="section-title"><h3>Progresso da série</h3></div>
          ${embedUrl ? `<iframe width="100%" height="260" style="border:0;border-radius:12px;margin-bottom:10px" src="${esc(embedUrl)}" title="Trailer/YouTube" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`:''}
          ${seriesProgressHtml(item)}
        `}
      </div>

      <div class="card">
        <div class="section-title"><h3>Gestão</h3><span class="grade-badge">Índice <b id="gradeNow">${fmtScore(scoreOf(item))}</b>/10</span></div>
        <div class="field"><label>Status</label><select id="dStatus">${['queue','doing','paused','done','dropped'].map(s=>`<option value="${s}" ${item.status===s?'selected':''}>${statusLabel(s)}</option>`).join('')}</select></div>
        <div class="field"><label>Nota geral (0 a 10, passos de 0,5)</label><div id="stars10Wrap">${stars10Html(item.rating)}</div></div>
        <div class="field"><label>Tags (vírgula)</label><input type="text" id="dTags" value="${esc((item.tags||[]).join(', '))}"></div>
        <div class="field"><label>Motivo da nota (uma frase)</label><input type="text" id="dJust" value="${esc(item.justificativa||'')}" placeholder="Ex.: mudou minha rotina de estudos"></div>
        <div class="hr"></div>
        <div class="section-title"><h3>Matriz de avaliação</h3><span class="small">0 a 10 · pesos em Metas</span></div>
        <div class="notice" style="margin-bottom:10px">A nota geral é só um atalho. O <b>Índice</b> que ordena o Top 10 vem da média ponderada destes critérios — só o que você preencher entra na conta.</div>
        ${CRITERIA.map(k=>{
          const v=Number((item.criteria||{})[k.key]||0);
          return `<div class="crit-row"><div class="crit-head"><span><b>${k.label}</b><br><span class="crit-hint">${esc(k.hint[item.kind]||k.hint.book)} · peso ${fmtScore(weights()[k.key]??1)}</span></span><b id="cv-${k.key}">${v?fmtScore(v):'—'}</b></div><input type="range" min="0" max="10" step="0.5" value="${v}" oninput="setCriterion('${item.id}','${k.key}',this.value)"></div>`;
        }).join('')}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn primary" onclick="saveDetail()">Salvar alterações</button><button class="btn" onclick="go('apply')">Abrir aplicação</button></div>
      </div>
    </div>`;


}

function getItem(){ return store.data.items.find(i=>i.id===detailId); }
function saveDetail(){
  const it=getItem(); if(!it) return;
  it.status=$('dStatus').value;
  it.tags=$('dTags').value.split(',').map(s=>s.trim()).filter(Boolean);
  it.justificativa=$('dJust')?.value?.trim()||'';
  const platformEdit = document.getElementById('platformEdit');
  if (platformEdit) it.platform = platformEdit.value.trim();
  it.updatedAt=nowIso();
  if(it.status==='done' && !it.finishedAt) it.finishedAt=nowIso();
  store.save(); toast('Alterações salvas.'); render();
}
function stars10Html(rating){
  const r=clamp(Number(rating||0),0,10);
  return `<div class="stars10">${Array.from({length:10},(_,i)=>`<span class="star-pos"><button class="half ${r>=i+0.5?'on':''}" title="${i+0.5}" onclick="setRating(${i+0.5})">★</button><button class="full ${r>=i+1?'on':''}" title="${i+1}" onclick="setRating(${i+1})">★</button></span>`).join('')}<span class="rating-num" id="ratingNow">${fmtScore(r)} / 10</span></div>`;
}
function setRating(n){
  const it=getItem(); if(!it) return;
  it.rating=clamp(Number(n),0,10); it.updatedAt=nowIso(); store.save();
  const el=$('stars10Wrap');
  if(el) el.innerHTML=stars10Html(it.rating);
  const g=$('gradeNow'); if(g) g.textContent=fmtScore(scoreOf(it));
}
function setCriterion(id,key,v){
  const it=store.data.items.find(x=>x.id===id); if(!it) return;
  it.criteria=it.criteria||{};
  const num=clamp(Number(v),0,10);
  if(num>0) it.criteria[key]=num; else delete it.criteria[key];
  it.updatedAt=nowIso(); store.save();
  const lab=document.getElementById('cv-'+key); if(lab) lab.textContent=num?fmtScore(num):'—';
  const g=$('gradeNow'); if(g) g.textContent=fmtScore(scoreOf(it));
}
function saveBookProgress(){
  const it=getItem(); if(!it) return;
  const prev=Number(it.currentPage||0);
  it.currentPage = Number($('curPage').value||0);
  it.totalPages = Number($('totPages').value||0);
  if(it.totalPages>0 && it.currentPage>=it.totalPages){ it.status='done'; it.finishedAt=it.finishedAt||nowIso(); }
  it.updatedAt=nowIso();
  const pages=Math.max(0,it.currentPage-prev);
  if(pages>0) addSession(it,'reading',Math.round(pages*1.5*10)/10);
  store.save(); toast('Progresso salvo.'); render();
}
function saveAudioProgress(){
  const it=getItem(); if(!it) return;
  const pos=Math.max(0,Number(String($('posMin')?.value||'0').replace(',','.'))||0);
  const dur=Math.max(0,Number(String($('durMin')?.value||'0').replace(',','.'))||0);
  const prev=Number(it.positionMin||0);
  const delta=Math.max(0,pos-prev);
  it.positionMin=pos; it.durationMin=dur;
  it.positionSec=Math.round(pos*60); it.durationSec=Math.round(dur*60);
  if(dur>0 && pos>=dur-0.5){ it.status='done'; it.finishedAt=it.finishedAt||nowIso(); }
  it.updatedAt=nowIso();
  if(delta>0) addSession(it,'listening',delta);
  store.save(); toast('Progresso salvo.'); render();
}
function markAudioDone(){
  const it=getItem(); if(!it) return;
  it.status='done'; it.finishedAt=it.finishedAt||nowIso(); it.updatedAt=nowIso();
  const dur=Number(it.durationMin||0)||Number(it.durationSec||0)/60;
  const prev=Number(it.positionMin||0);
  if(dur>0){ it.positionMin=dur; it.positionSec=Math.round(dur*60); }
  if(dur-prev>0) addSession(it,'listening',dur-prev);
  store.save(); toast('Áudio concluído.'); render();
}
function saveVideoProgress(){
  const it=getItem(); if(!it) return;
  const prevWatched=Number(it.watchedMin||0);
  if(it.kind==='movie'){
    it.watchedMin = Number($('watchedMin')?.value||0);
    it.runtimeMin = Number($('runtimeMin')?.value||0);
    if(it.runtimeMin>0 && it.watchedMin>=it.runtimeMin){ it.status='done'; it.finishedAt=it.finishedAt||nowIso(); }
  }
  it.updatedAt=nowIso();
  const watched=Math.max(0,it.watchedMin-prevWatched);
  if(watched>0) addSession(it,'watching',watched);
  store.save(); toast('Progresso salvo.'); render();
}
function markVideoDone(){
  const it=getItem(); if(!it) return;
  it.status='done'; it.finishedAt=it.finishedAt||nowIso(); it.updatedAt=nowIso();
  if(it.kind==='movie' && it.runtimeMin) it.watchedMin = it.runtimeMin;
  if(it.kind==='series'){
    normalizeSeries(it);
    (it.seasonsList||[]).forEach(s=>(s.episodes||[]).forEach(ep=>ep.watched=true));
    syncSeriesLegacy(it);
  }
  store.save(); toast('Concluído.'); render();
}
function addSession(item, kind, minutes){
  store.data.stats.sessions.push({date:today(), kind, minutes:Number(minutes||0), itemId:item.id, at:nowIso()});
  // keep small
  if(store.data.stats.sessions.length>1000) store.data.stats.sessions = store.data.stats.sessions.slice(-1000);
}
function deleteItem(id){
  if(!confirm('Excluir este item da biblioteca?')) return;
  store.data.items = store.data.items.filter(i=>i.id!==id);
  store.save(); toast('Item excluído.'); go('library');
}

function renderGoals(){
  const g=store.data.goals;
  $('page-goals').innerHTML = `
    <div class="card" style="max-width:900px">
      <div class="section-title"><h3>Metas mensais</h3></div>
      <div class="grid g4">
        <div class="field"><label>Livros concluídos por mês</label><input type="number" id="gBooks" value="${Number(g.booksPerMonth||1)}"></div>
        <div class="field"><label>Minutos de áudio por mês</label><input type="number" id="gMins" value="${Number(g.audioMinutesPerMonth||300)}"></div>
        <div class="field"><label>Filmes/séries concluídos por mês</label><input type="number" id="gVideos" value="${Number(g.videoItemsPerMonth||2)}"></div>
        <div class="field"><label>Dias ativos por mês</label><input type="number" id="gDays" value="${Number(g.activeDaysPerMonth||12)}"></div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" onclick="saveGoals()">Salvar metas</button></div>
      <div class="notice" style="margin-top:14px">Metas ajudam a criar consistência. Ajuste para a sua realidade (melhor uma meta pequena cumprida do que uma grande ignorada).</div>
    </div>
    <div class="card" style="max-width:900px;margin-top:14px">
      <div class="section-title"><h3>Pesos da avaliação</h3><span class="small">Definem o que mais conta no seu Top 10</span></div>
      <div class="notice" style="margin-bottom:12px">Cada critério recebe um peso de 0 a 3. Peso 0 remove o critério do cálculo; peso 2 conta o dobro. O Índice de cada item é a média ponderada apenas dos critérios que você preencheu.</div>
      ${CRITERIA.map(k=>`<div class="crit-row"><div class="crit-head"><span><b>${k.label}</b></span><b id="wv-${k.key}">${fmtScore(weights()[k.key]??1)}</b></div><input type="range" min="0" max="3" step="0.5" value="${Number(weights()[k.key]??1)}" oninput="document.getElementById('wv-${k.key}').textContent=fmtScore(this.value)"></div>`).join('')}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn primary" onclick="saveWeights()">Salvar pesos</button><button class="btn" onclick="go('library')">Ver biblioteca</button></div>
    </div>`;
}
function saveGoals(){
  const g=store.data.goals;
  g.booksPerMonth = clamp(Number($('gBooks').value||1),0,100);
  g.audioMinutesPerMonth = clamp(Number($('gMins').value||0),0,100000);
  g.videoItemsPerMonth = clamp(Number($('gVideos').value||0),0,100);
  g.activeDaysPerMonth = clamp(Number($('gDays').value||1),1,31);
  store.save(); toast('Metas salvas.'); render();
}
function saveWeights(){
  store.data.settings=store.data.settings||{};
  store.data.settings.weights=store.data.settings.weights||{};
  CRITERIA.forEach(k=>{ const el=document.querySelector(`input[type=range][oninput*="wv-${k.key}"]`); if(el) store.data.settings.weights[k.key]=clamp(Number(el.value),0,3); });
  store.save(); toast('Pesos salvos. O Índice e o Top 10 foram recalculados.'); render();
}

async function renderBackup(){
  const d=store.data;
  let backups=[];
  try{ if(window.amlib?.listBackups) backups=await window.amlib.listBackups(); }catch{}
  const st=d.settings||{};
  $('page-backup').innerHTML=`
    <div class="grid g2">
      <div class="card">
        <div class="section-title"><h3>Backup local</h3></div>
        <p class="muted">Seus dados ficam apenas no seu PC: <code>~/.local/share/Biblioteca/</code></p>
        <div class="notice" style="margin:12px 0">O backup exporta catálogo, coleções, filtros, progresso, notas, encontros, checklist de ações e histórico. Arquivos de mídia locais não são copiados — o app guarda apenas o caminho.</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn primary" onclick="doBackup()">Exportar backup JSON</button>
          <button class="btn" onclick="doRestore()">Restaurar backup</button>
          <button class="btn" onclick="importData()">Importar CSV/JSON</button>
          <button class="btn" onclick="checkIntegrity()">Verificar integridade</button>
        </div>
        <div id="integrityResult" class="small" style="margin-top:12px"></div>
      </div>
      <div class="card">
        <div class="section-title"><h3>Resumo</h3></div>
        <div class="list">
          <div class="row"><div class="title">Itens</div><div>${d.items.length}</div></div>
          <div class="row"><div class="title">Coleções</div><div>${(d.collections||[]).length}</div></div>
          <div class="row"><div class="title">Filtros salvos</div><div>${(d.savedFilters||[]).length}</div></div>
          <div class="row"><div class="title">Encontros</div><div>${(d.meetings||[]).length}</div></div>
          <div class="row"><div class="title">Registros de aplicação</div><div>${(d.applicationHistory||[]).length}</div></div>
          <div class="row"><div class="title">Concluídos</div><div>${d.items.filter(i=>i.status==='done').length}</div></div>
        </div>
      </div>
    </div>
    <div class="card" style="margin-top:14px">
      <div class="section-title"><h3>Pontos de restauração automáticos</h3><button class="btn small" onclick="createAutoBackup()">Criar agora</button></div>
      <div class="notice" style="margin-bottom:10px">${st.autoBackup===false?'Backup automático ao fechar: <b>desativado</b>.':'Backup automático ao fechar: <b>ativado</b>.'} Os últimos 10 pontos são mantidos.</div>
      ${backups.length?backups.map(b=>`<div class="backup-row"><span>${esc(String(b.at).slice(0,16).replace('T',' '))} · ${esc(b.file)} · ${Math.ceil(b.size/1024)} KB</span><span><button class="btn small" onclick="restoreAutoBackup('${esc(b.path)}')">Restaurar</button></span></div>`).join(''):'<div class="empty">Nenhum ponto de restauração ainda.</div>'}
    </div>
    <div class="card" style="margin-top:14px">
      <div class="section-title"><h3>Metadados e preferências</h3></div>
      <div class="notice" style="margin-bottom:12px">A busca por link continua usando apenas os metadados públicos da própria página. Temporadas e episódios seguem sendo cadastrados manualmente.</div>
      <div class="field"><label><input type="checkbox" id="setAuto" ${st.autoBackup===false?'':'checked'} style="width:auto;margin-right:8px">Criar backup automático ao fechar o app</label></div>
      <button class="btn primary" onclick="saveSettings()">Salvar preferências</button>
    </div>`;
}
async function doBackup(){
  if(window.amlib?.backup){ const r = await window.amlib.backup(store.data); if(r?.ok) toast('Backup salvo.'); }
  else { const blob=new Blob([JSON.stringify(store.data,null,2)],{type:'application/json'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='biblioteca-backup.json'; a.click(); }
}
async function doRestore(){
  if(!confirm('Restaurar um backup substituirá os dados atuais da biblioteca. Continuar?')) return;
  if(window.amlib?.restore){ const r = await window.amlib.restore(); if(r?.ok && r.data){ store.data=r.data; toast('Backup restaurado.'); render(); } }
  else { const inp=document.createElement('input'); inp.type='file'; inp.accept='application/json,.json'; inp.onchange=async()=>{ const f=inp.files[0]; if(!f) return; try{ const data=JSON.parse(await f.text()); if(!Array.isArray(data.items)) throw new Error('inválido'); store.data={...defaultData(),...data}; await store.save(); toast('Backup restaurado.'); render(); }catch(e){ toast('Backup inválido.'); } }; inp.click(); }
}
async function createAutoBackup(){
  if(!window.amlib?.autoBackup){toast('Indisponível.');return;}
  const r=await window.amlib.autoBackup(); toast(r?.ok?'Ponto de restauração criado.':'Não foi possível criar.'); renderBackup();
}
async function restoreAutoBackup(p){
  if(!confirm('Restaurar este ponto de restauração? Os dados atuais serão substituídos.')) return;
  try{ const r=await window.amlib.restoreBackupFile(p); if(r?.ok){store.data=r.data;toast('Backup restaurado.');render();} }catch(e){toast('Falha ao restaurar: '+(e.message||e));}
}
async function saveSettings(){
  store.data.settings={...(store.data.settings||{}),autoBackup:!!$('setAuto')?.checked};
  await store.save(); toast('Preferências salvas.');
}
async function checkIntegrity(){
  const out=$('integrityResult'); if(!out) return;
  out.textContent='Verificando…';
  try{
    const r=await window.amlib.checkIntegrity(store.data);
    if(!r?.issues?.length){ out.innerHTML='<span style="color:#fff">✓ Nenhum problema encontrado.</span>'; return; }
    out.innerHTML='<b>'+r.issues.length+' problema(s):</b><br>'+r.issues.slice(0,20).map(x=>'• '+esc(x.text)).join('<br>');
  }catch(e){ out.textContent='Erro: '+(e.message||e); }
}
function parseCsv(text){
  const lines=String(text||'').split(/\r?\n/).filter(x=>x.trim());
  if(!lines.length) return [];
  const sep=lines[0].includes(';')?';':',';
  const cells=l=>l.split(sep).map(x=>x.replace(/^"|"$/g,'').trim());
  const head=cells(lines[0]).map(x=>x.toLowerCase());
  return lines.slice(1).map(l=>{const c=cells(l);const o={};head.forEach((h,i)=>o[h]=c[i]||'');return o;});
}
async function importData(){
  if(!window.amlib?.pickImport){toast('Indisponível no navegador.');return;}
  const r=await window.amlib.pickImport(); if(!r?.ok) return;
  let rows=[];
  try{
    if(/\.csv$/i.test(r.name)) rows=parseCsv(r.text);
    else { const j=JSON.parse(r.text); rows=Array.isArray(j)?j:(Array.isArray(j.items)?j.items:[j]); }
  }catch(e){toast('Arquivo inválido.');return;}
  const kindMap={livro:'book',book:'book',audio:'audio',audiolivro:'audio',filme:'movie',movie:'movie',serie:'series',series:'series'};
  let added=0,skipped=0;
  rows.forEach(row=>{
    const title=String(row.title||row.titulo||row.name||'').trim();
    if(!title){skipped++;return;}
    const kind=kindMap[String(row.kind||row.tipo||'').toLowerCase()]||'book';
    const dup=store.data.items.some(i=>i.kind===kind&&String(i.title||'').toLowerCase()===title.toLowerCase());
    if(dup){skipped++;return;}
    store.data.items.unshift({id:uid(),kind,title,author:String(row.author||row.autor||''),description:String(row.description||row.descricao||''),year:String(row.year||row.ano||''),genre:String(row.genre||row.genero||''),platform:String(row.platform||row.plataforma||''),sourceUrl:String(row.url||row.sourceUrl||''),status:['queue','doing','paused','done','dropped'].includes(row.status)?row.status:'queue',rating:Number(row.rating||row.nota||0)||0,tags:String(row.tags||row.tag||'').split(/[|;]/).map(x=>x.trim()).filter(Boolean),notes:'',learn:'',actions:'',applicationRating:0,applicationNotes:'',sessions:[],quotes:[],seasonsList:[],actionChecklist:[],createdAt:nowIso(),updatedAt:nowIso(),finishedAt:'',cover:'',coverResolved:''});
    added++;
  });
  await store.save(); toast(added+' item(ns) importado(s); '+skipped+' ignorado(s).'); render();
}



function normalizeMeeting(m){
  const mm = { ...m };
  if (!Array.isArray(mm.assignments)) {
    // migrate old shape
    mm.assignments = [];
    if (mm.chapter || mm.owner) mm.assignments.push({ id: uid(), chapters: mm.chapter || '', person: mm.owner || '', notes: '' });
  }
  mm.assignments = mm.assignments.map(a=>({id:a.id||uid(), chapters:a.chapters||a.chapter||'', person:a.person||a.owner||'', notes:a.notes||''}));
  return mm;
}

function renderMeetings(){
  const d=store.data;
  d.meetings = (d.meetings||[]).map(normalizeMeeting);
  const books=d.items.filter(i=>i.kind==='book');
  const meetings=[...d.meetings].sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  const next = meetings.find(m=>m.status!=='done' && (m.date||'')>=today()) || meetings.find(m=>m.status!=='done');
  $('page-meetings').innerHTML = `
    <div class="grid g2">
      <div class="card">
        <div class="section-title"><h3>Novo encontro</h3></div>
        <div class="field"><label>Livro do mês</label>
          <select id="mBook"><option value="">(selecionar livro da biblioteca)</option>${books.map(b=>`<option value="${esc(b.id)}">${esc(b.title)}</option>`).join('')}</select>
        </div>
        <div class="two">
          <div class="field"><label>Data do encontro</label><input type="text" id="mDate" placeholder="AAAA-MM-DD" value="${today()}"></div>
          <div class="field"><label>Local / formato (opcional)</label><input type="text" id="mPlace" placeholder="Ex.: online, sala, casa..."></div>
        </div>
        <div class="field"><label>Pauta / observações</label><textarea id="mAgenda" placeholder="Ex.: Todos leem o livro completo. Cada pessoa apresenta o capítulo que ficou responsável e traz 1 aprendizado + 1 ação prática."></textarea></div>
        <div class="notice" style="margin-bottom:12px">Organização: defina o livro do mês e distribua os capítulos entre as pessoas (um capítulo ou mais por pessoa). No encontro, cada um passa o que aprendeu. Todos devem ler o livro completo.</div>
        <button class="btn primary" onclick="addMeeting()">Criar encontro</button>
      </div>
      <div class="card">
        <div class="section-title"><h3>Próximo encontro</h3></div>
        ${next ? meetingCard(next,true) : '<div class="empty">Nenhum encontro agendado.</div>'}
      </div>
    </div>
    <div class="card" style="margin-top:16px">
      <div class="section-title"><h3>Encontros</h3><span class="small">${meetings.length} registro(s)</span></div>
      ${meetings.length ? `<div class="stack">${meetings.map(m=>meetingCard(m,false)).join('')}</div>` : '<div class="empty">Crie o primeiro encontro de leitura.</div>'}
    </div>`;
}

function meetingCard(m, highlight){
  const mm = normalizeMeeting(m);
  const book = store.data.items.find(i=>i.id===mm.bookId);
  const assignments = mm.assignments || [];
  return `
  <div class="item-card" style="cursor:default;${highlight?'border-color:#666;background:#151515':''}">
    <div style="flex:1;min-width:0">
      <div><span class="tag ${mm.status==='done'?'green':'gold'}">${mm.status==='done'?'Concluído':'Agendado'}</span> <span class="tag">${esc(mm.date||'Sem data')}</span>${mm.place?` <span class="tag">${esc(mm.place)}</span>`:''}</div>
      <div class="title" style="margin-top:8px">${esc(book?.title || mm.bookTitle || 'Livro do encontro')}</div>
      ${mm.agenda?`<div class="small" style="margin-top:8px;white-space:pre-wrap">${esc(mm.agenda)}</div>`:''}

      <div class="hr"></div>
      <div class="section-title" style="margin-bottom:8px"><h3 style="font-size:15px">Capítulos / responsáveis</h3><span class="small">${assignments.length} atribuição(ões)</span></div>
      ${assignments.length ? `<div class="list" style="margin-bottom:10px">${assignments.map(a=>`
        <div class="row" style="padding:10px 0">
          <div>
            <div class="title" style="font-size:14px">${esc(a.chapters||'Capítulo(s)')}</div>
            <div class="meta">Responsável: ${esc(a.person||'—')}${a.notes?` · ${esc(a.notes)}`:''}</div>
          </div>
          <button class="btn small bad" onclick="removeAssignment('${mm.id}','${a.id}')">Remover</button>
        </div>`).join('')}</div>` : `<div class="small" style="margin-bottom:10px;color:#6b7f96">Nenhum capítulo atribuído ainda.</div>`}

      <div class="two">
        <div class="field" style="margin-bottom:0"><label>Capítulo(s)</label><input type="text" id="asCh-${mm.id}" placeholder="Ex.: Cap. 1-2"></div>
        <div class="field" style="margin-bottom:0"><label>Pessoa responsável</label><input type="text" id="asWho-${mm.id}" placeholder="Nome"></div>
      </div>
      <div class="two" style="margin-top:8px">
        <div class="field" style="margin-bottom:0"><label>Distribuição automática · capítulos</label><input type="text" id="asAutoCh-${mm.id}" placeholder="Ex.: 1-10 ou 1,2,3"></div>
        <div class="field" style="margin-bottom:0"><label>Pessoas (separadas por vírgula)</label><input type="text" id="asAutoWho-${mm.id}" placeholder="Ana, Bruno, Carla"></div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="btn small" onclick="addAssignment('${mm.id}')">+ Adicionar capítulo/pessoa</button>
        <button class="btn small" onclick="autoAssignChapters('${mm.id}')">Distribuir automaticamente</button>
        <button class="btn small" onclick="meetingAtaPdf('${mm.id}')">Ata (PDF)</button>
        <button class="btn small" onclick="editMeeting('${mm.id}')">Editar encontro</button>
        ${mm.status!=='done'?`<button class="btn small good" onclick="markMeetingDone('${mm.id}')">Marcar concluído</button>`:''}
        <button class="btn small bad" onclick="deleteMeeting('${mm.id}')">Excluir</button>
      </div>

      ${mm.learnings?`<div class="notice" style="margin-top:12px"><b>Aprendizados do grupo:</b><br><span style="white-space:pre-wrap">${esc(mm.learnings)}</span></div>`:''}
      <div style="margin-top:10px"><button class="btn small" onclick="editLearnings('${mm.id}')">Registrar/editar aprendizados</button></div>
    </div>
  </div>`;
}

function parseChapters(str){
  const parts=String(str||'').split(/[,;]/).map(x=>x.trim()).filter(Boolean);
  const out=[];
  parts.forEach(p=>{
    const m=p.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if(m){ for(let i=Number(m[1]);i<=Number(m[2]);i++) out.push('Cap. '+i); }
    else out.push(/^cap\.?\s*/i.test(p)?p:p.replace(/^/,'Cap. '));
  });
  return out;
}
function autoAssignChapters(id){
  const m=(store.data.meetings||[]).map(normalizeMeeting).find(x=>x.id===id); if(!m) return;
  const chapters=parseChapters(document.getElementById('asAutoCh-'+id)?.value||'');
  const people=String(document.getElementById('asAutoWho-'+id)?.value||'').split(',').map(x=>x.trim()).filter(Boolean);
  if(!chapters.length||!people.length){toast('Informe capítulos e pessoas.');return;}
  m.assignments=chapters.map((ch,i)=>({id:uid(),chapters:ch,person:people[i%people.length],notes:''}));
  store.data.meetings=(store.data.meetings||[]).map(x=>x.id===m.id?m:normalizeMeeting(x));
  store.save(); toast(chapters.length+' capítulo(s) distribuído(s) entre '+people.length+' pessoa(s).'); render();
}
function meetingAtaPdf(id){
  const m=(store.data.meetings||[]).map(normalizeMeeting).find(x=>x.id===id); if(!m) return;
  const book=store.data.items.find(i=>i.id===m.bookId);
  const rows=(m.assignments||[]).map(a=>`<tr><td>${esc(a.chapters)}</td><td>${esc(a.person)}</td><td>${esc(a.notes||'')}</td></tr>`).join('')||'<tr><td colspan="3">Sem capítulos distribuídos.</td></tr>';
  const html=`<!doctype html><html><head><meta charset="utf-8"><title>Ata do encontro</title><style>
  body{font-family:Arial,sans-serif;color:#111;margin:40px}h1{font-size:26px;margin:0 0 6px}h2{font-size:15px;margin:24px 0 8px;border-bottom:2px solid #111;padding-bottom:4px}
  .meta{color:#555;font-size:12px;margin-bottom:18px}.box{border:1px solid #ccc;padding:12px;font-size:12px;white-space:pre-wrap}
  table{width:100%;border-collapse:collapse;font-size:12px}td,th{padding:8px;border-bottom:1px solid #ddd;text-align:left}th{background:#eee}
  </style></head><body><h1>Ata do encontro de leitura</h1><div class="meta">Livro: <b>${esc(book?.title||m.bookTitle||'—')}</b> · Data: ${esc(m.date||'—')} · Local: ${esc(m.place||'—')}</div>
  <h2>Pauta</h2><div class="box">${esc(m.agenda||'—')}</div>
  <h2>Capítulos e responsáveis</h2><table><tr><th>Capítulo(s)</th><th>Responsável</th><th>Notas</th></tr>${rows}</table>
  <h2>Aprendizados do grupo</h2><div class="box">${esc(m.learnings||'—')}</div>
  </body></html>`;
  if(window.amlib?.printHtml){ window.amlib.printHtml(html,'ata-encontro-'+String(m.date||'').slice(0,10)+'.pdf').then(r=>{ if(r?.ok) toast('Ata salva em PDF.'); else if(r?.error) toast('Erro: '+r.error); }); }
  else toast('Exportação disponível apenas no aplicativo.');
}

function addMeeting(){
  const bookId = $('mBook').value;
  const book = store.data.items.find(i=>i.id===bookId);
  const m = {
    id: uid(), bookId, bookTitle: book?.title || '',
    date: $('mDate').value.trim() || today(),
    place: $('mPlace').value.trim(),
    agenda: $('mAgenda').value.trim(),
    assignments: [],
    learnings: '',
    status: 'planned',
    createdAt: nowIso(),
  };
  store.data.meetings = store.data.meetings || [];
  store.data.meetings.push(m);
  store.save(); toast('Encontro criado. Agora distribua os capítulos.'); render();
}

function addAssignment(meetingId){
  const m = (store.data.meetings||[]).map(normalizeMeeting).find(x=>x.id===meetingId);
  if(!m) return;
  const chapters = (document.getElementById('asCh-'+meetingId)?.value||'').trim();
  const person = (document.getElementById('asWho-'+meetingId)?.value||'').trim();
  if(!chapters || !person){ toast('Informe o capítulo(s) e a pessoa responsável.'); return; }
  m.assignments.push({id:uid(), chapters, person, notes:''});
  // persist normalized
  store.data.meetings = (store.data.meetings||[]).map(x=>x.id===m.id?m:normalizeMeeting(x));
  store.save(); toast('Atribuição adicionada.'); render();
}
function removeAssignment(meetingId, asId){
  const m = (store.data.meetings||[]).map(normalizeMeeting).find(x=>x.id===meetingId);
  if(!m) return;
  m.assignments = (m.assignments||[]).filter(a=>a.id!==asId);
  store.data.meetings = (store.data.meetings||[]).map(x=>x.id===m.id?m:normalizeMeeting(x));
  store.save(); render();
}

function editMeeting(id){
  const m = (store.data.meetings||[]).map(normalizeMeeting).find(x=>x.id===id); if(!m) return;
  const date = prompt('Data (AAAA-MM-DD):', m.date || today());
  if (date !== null) m.date = date;
  const place = prompt('Local/formato:', m.place || '');
  if (place !== null) m.place = place;
  const agenda = prompt('Pauta/observações:', m.agenda || '');
  if (agenda !== null) m.agenda = agenda;
  store.data.meetings = (store.data.meetings||[]).map(x=>x.id===m.id?m:normalizeMeeting(x));
  store.save(); toast('Encontro atualizado.'); render();
}
function editLearnings(id){
  const m = (store.data.meetings||[]).map(normalizeMeeting).find(x=>x.id===id); if(!m) return;
  const learnings = prompt('Registre os aprendizados do grupo (texto):', m.learnings || '');
  if (learnings === null) return;
  m.learnings = learnings;
  store.data.meetings = (store.data.meetings||[]).map(x=>x.id===m.id?m:normalizeMeeting(x));
  store.save(); toast('Aprendizados salvos.'); render();
}

function markMeetingDone(id){
  const m=(store.data.meetings||[]).map(normalizeMeeting).find(x=>x.id===id); if(!m) return;
  m.status='done'; m.doneAt=nowIso();
  store.data.meetings = (store.data.meetings||[]).map(x=>x.id===m.id?m:normalizeMeeting(x));
  store.save(); toast('Encontro concluído.'); render();
}
function deleteMeeting(id){
  if(!confirm('Excluir este encontro?')) return;
  store.data.meetings = (store.data.meetings||[]).filter(x=>x.id!==id); store.save(); render();
}

function renderApply(){
  const d=store.data;
  const items=d.items.filter(i=>['book','movie','series','audio'].includes(i.kind));
  $('page-apply').innerHTML = `
    <div class="card">
      <div class="section-title"><h3>Aplicação dos conceitos na vida real</h3><span class="small">Avalie de 0 a 5 o quanto aplicou</span></div>
      <div class="notice" style="margin-bottom:14px">Para cada item, dê uma nota de aplicação e registre como você colocou os conceitos em prática (hábitos, decisões, resultados).</div>
      ${items.length ? `<div class="stack">${items.map(it=>`
        <div class="item-card" style="cursor:default;align-items:flex-start">
          ${coverImg(it)}
          <div style="flex:1;min-width:0">
            <div class="title">${esc(it.title)}</div>
            <div class="meta">${kindLabel(it.kind)} · ${esc(it.author||'')}</div>
            <div class="two" style="margin-top:10px">
              <div class="field"><label>Aplicação na vida real (0-5)</label>
                <select id="appRate-${it.id}">${[0,1,2,3,4,5].map(n=>`<option value="${n}" ${Number(it.applicationRating||0)===n?'selected':''}>${n} ${n===0?'(ainda não apliquei)':n===5?'(muito aplicado)':''}</option>`).join('')}</select>
              </div>
              <div class="field"><label>Status</label><div class="small" style="padding-top:10px">${statusLabel(it.status)} · ${pct(it)}%</div></div>
            </div>
            <div class="field"><label>Como apliquei / resultados</label><textarea id="appNotes-${it.id}" placeholder="Ex.: Passei a acordar 30 min antes para ler; apliquei a técnica X na reunião...">${esc(it.applicationNotes||'')}</textarea></div>
            <div style="margin-top:12px">
              <div class="section-title" style="margin-bottom:4px"><h3 style="font-size:13px">Checklist de ações</h3><span class="small">Marque o que já colocou em prática</span></div>
              ${checklistHtml(it)}
            </div>
            <button class="btn small primary" onclick="saveApplication('${it.id}')" style="margin-top:10px">Salvar aplicação</button>
          </div>
        </div>`).join('')}</div>` : '<div class="empty">Nenhum livro na biblioteca ainda.</div>'}
    </div>
    <div class="card" style="margin-top:14px">
      <div class="section-title"><h3>Histórico de aplicação</h3><span class="small">${(store.data.applicationHistory||[]).length} registro(s)</span></div>
      ${(store.data.applicationHistory||[]).length?`<div class="stack">${[...store.data.applicationHistory].reverse().slice(0,40).map(h=>{
        const it=store.data.items.find(i=>i.id===h.itemId);
        return `<div class="mini-card" style="display:block"><div class="small">${esc(String(h.at||'').slice(0,16).replace('T',' '))} · ${esc(it?.title||'Item removido')} · ${Number(h.rating||0)}/5</div><div style="white-space:pre-wrap;font-size:12px;margin-top:5px">${esc(h.notes||'')}</div></div>`;
      }).join('')}</div>`:'<div class="empty">Salve uma aplicação para começar o histórico.</div>'}
    </div>`;
}
function saveApplication(id){
  const it=store.data.items.find(i=>i.id===id); if(!it) return;
  it.applicationRating = Number(document.getElementById('appRate-'+id)?.value||0);
  it.applicationNotes = document.getElementById('appNotes-'+id)?.value||'';
  it.updatedAt = nowIso();
  syncChecklist(it);
  store.data.applicationHistory=store.data.applicationHistory||[];
  store.data.applicationHistory.push({id:uid(),itemId:id,at:nowIso(),rating:it.applicationRating,notes:it.applicationNotes});
  if(store.data.applicationHistory.length>200) store.data.applicationHistory=store.data.applicationHistory.slice(-200);
  store.save(); toast('Aplicação salva.'); renderApply();
}
function syncChecklist(it){
  if(!Array.isArray(it.actionChecklist)) it.actionChecklist=[];
  if(!it.actionChecklist.length){
    const lines=String(it.actions||'').split('\n').map(x=>x.trim()).filter(Boolean);
    it.actionChecklist=lines.map(x=>({id:uid(),text:x,done:false,reviewDate:''}));
  }
  return it.actionChecklist;
}
function checklistHtml(it){
  syncChecklist(it);
  const list=it.actionChecklist;
  return `<div>${list.length?list.map(a=>`
    <div class="check-row ${a.done?'done':''}">
      <input type="checkbox" ${a.done?'checked':''} onchange="toggleChecklistItem('${it.id}','${a.id}',this.checked)">
      <input type="text" class="chk-text" value="${esc(a.text||'')}" onchange="setChecklistText('${it.id}','${a.id}',this.value)" style="flex:1">
      <input type="date" value="${esc(a.reviewDate||'')}" onchange="setChecklistReview('${it.id}','${a.id}',this.value)" title="Data de revisão">
      <button class="btn small bad" onclick="removeChecklistItem('${it.id}','${a.id}')">✕</button>
    </div>`).join(''):'<div class="small" style="padding:6px 0">Nenhuma ação cadastrada. Escreva as 3 ações no campo acima ou adicione abaixo.</div>'}
    <div style="display:flex;gap:8px;margin-top:8px"><input type="text" id="newAct-${it.id}" placeholder="Nova ação para aplicar"><button class="btn small" onclick="addChecklistItem('${it.id}')">+ Adicionar</button></div></div>`;
}
function addChecklistItem(id){
  const it=store.data.items.find(x=>x.id===id); if(!it) return;
  const txt=(document.getElementById('newAct-'+id)?.value||'').trim(); if(!txt) return;
  syncChecklist(it); it.actionChecklist.push({id:uid(),text:txt,done:false,reviewDate:''});
  store.save(); renderApply();
}
function toggleChecklistItem(id,cid,checked){
  const it=store.data.items.find(x=>x.id===id); if(!it) return;
  const a=(it.actionChecklist||[]).find(x=>x.id===cid); if(a){a.done=checked;if(checked)a.doneAt=nowIso();}
  store.save(); renderApply();
}
function setChecklistText(id,cid,v){
  const it=store.data.items.find(x=>x.id===id); const a=(it?.actionChecklist||[]).find(x=>x.id===cid); if(a){a.text=v;store.save();}
}
function setChecklistReview(id,cid,v){
  const it=store.data.items.find(x=>x.id===id); const a=(it?.actionChecklist||[]).find(x=>x.id===cid); if(a){a.reviewDate=v;store.save();}
}
function removeChecklistItem(id,cid){
  const it=store.data.items.find(x=>x.id===id); if(!it) return;
  it.actionChecklist=(it.actionChecklist||[]).filter(x=>x.id!==cid); store.save(); renderApply();
}

function renderHistory(){
  const d=store.data;
  const finished=[...d.items].filter(i=>i.status==='done').sort((a,b)=>(b.finishedAt||b.updatedAt||'').localeCompare(a.finishedAt||a.updatedAt||''));
  const top5=[...d.items].filter(i=>scoreOf(i)>0).sort((a,b)=>scoreOf(b)-scoreOf(a) || String(b.updatedAt||'').localeCompare(String(a.updatedAt||''))).slice(0,5);
  const mostRead=[...d.items].map(it=>{
    const sessions=(d.stats.sessions||[]).filter(s=>s.itemId===it.id).length;
    return {...it,_sessions:sessions,_progress:pct(it)};
  }).sort((a,b)=> (b._sessions-a._sessions) || (b._progress-a._progress) || (Number(b.currentPage||0)-Number(a.currentPage||0))).slice(0,5);
  const recent=[...d.items].sort((a,b)=>(b.updatedAt||b.createdAt||'').localeCompare(a.updatedAt||a.createdAt||'')).slice(0,10);

  $('page-history').innerHTML = `
    <div class="grid g2">
      <div class="card">
        <div class="section-title"><h3>Top 5 (avaliação)</h3></div>
        ${top5.length ? `<div class="list">${top5.map((it,idx)=>`
          <div class="row" style="cursor:pointer" onclick="go('detail','${it.id}')">
            <div><div class="title">${idx+1}. ${esc(it.title)}</div><div class="meta">${esc(it.author||'')} · ${kindLabel(it.kind)}</div></div>
            <div class="tag gold">${'★'.repeat(Number(it.rating||0))}</div>
          </div>`).join('')}</div>` : '<div class="empty">Avalie seus itens para montar o Top 5.</div>'}
      </div>
      <div class="card">
        <div class="section-title"><h3>Mais lidos / mais usados</h3></div>
        ${mostRead.length ? `<div class="list">${mostRead.map((it,idx)=>`
          <div class="row" style="cursor:pointer" onclick="go('detail','${it.id}')">
            <div><div class="title">${idx+1}. ${esc(it.title)}</div><div class="meta">${esc(it.author||'')} · ${it._sessions} sessão(ões) · ${it._progress}%</div></div>
            <div class="tag">${kindLabel(it.kind)}</div>
          </div>`).join('')}</div>` : '<div class="empty">Sem histórico de leitura ainda.</div>'}
      </div>
    </div>
    <div class="grid g2" style="margin-top:16px">
      <div class="card">
        <div class="section-title"><h3>Concluídos</h3><span class="small">${finished.length}</span></div>
        ${finished.length ? `<div class="list">${finished.map(it=>`
          <div class="row" style="cursor:pointer" onclick="go('detail','${it.id}')">
            <div><div class="title">${esc(it.title)}</div><div class="meta">${esc(it.author||'')} · ${it.finishedAt?new Date(it.finishedAt).toLocaleDateString('pt-BR'):'concluído'}</div></div>
            <span class="tag green">Concluído</span>
          </div>`).join('')}</div>` : '<div class="empty">Nenhum item concluído ainda.</div>'}
      </div>
      <div class="card">
        <div class="section-title"><h3>Histórico recente</h3></div>
        ${recent.length ? `<div class="list">${recent.map(it=>`
          <div class="row" style="cursor:pointer" onclick="go('detail','${it.id}')">
            <div><div class="title">${esc(it.title)}</div><div class="meta">Atualizado: ${it.updatedAt?new Date(it.updatedAt).toLocaleDateString('pt-BR'):'-'}</div></div>
            <span class="tag">${statusLabel(it.status)}</span>
          </div>`).join('')}</div>` : '<div class="empty">Sem itens.</div>'}
      </div>
    </div>`;
}

function renderNotebook(){
  const d=store.data;
  $('page-notebook').innerHTML = `
    <div class="card">
      <div class="section-title"><h3>Bloco de notas das reuniões</h3><span class="small">Salvo localmente</span></div>
      <div class="notice" style="margin-bottom:12px">Use este espaço para anotações livres durante os encontros (insights, frases, decisões, tarefas).</div>
      <div class="field"><label>Anotações</label><textarea id="nbText" style="min-height:360px" placeholder="Escreva aqui...">${esc(d.notebook||'')}</textarea></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn primary" onclick="saveNotebook()">Salvar notas</button>
        <button class="btn" onclick="appendNotebookDate()">Inserir data/hora</button>
      </div>
    </div>`;
}
function saveNotebook(){
  store.data.notebook = $('nbText').value;
  store.save(); toast('Notas salvas.');
}
function appendNotebookDate(){
  const el=$('nbText'); if(!el) return;
  const stamp = `\n\n## ${new Date().toLocaleString('pt-BR')}\n`;
  el.value += stamp;
  el.focus();
  el.selectionStart = el.selectionEnd = el.value.length;
}

window.fetchLinkMeta = fetchLinkMeta;
window.pickLocalAudio = pickLocalAudio;
window.clearAdd = clearAdd;
window.saveNewItem = saveNewItem;
window.saveDetail = saveDetail;
window.setRating = setRating;
window.saveBookProgress = saveBookProgress;
window.saveAudioProgress = saveAudioProgress;
window.markAudioDone = markAudioDone;
window.deleteItem = deleteItem;
window.saveVideoProgress = saveVideoProgress;
window.markVideoDone = markVideoDone;
window.saveGoals = saveGoals;
window.doBackup = doBackup;
window.doRestore = doRestore;
window.addMeeting = addMeeting;
window.editMeeting = editMeeting;
window.markMeetingDone = markMeetingDone;
window.deleteMeeting = deleteMeeting;
window.saveApplication = saveApplication;
window.saveNotebook = saveNotebook;
window.appendNotebookDate = appendNotebookDate;
window.addAssignment = addAssignment;
window.removeAssignment = removeAssignment;
window.editLearnings = editLearnings;

async function init(){
  await store.load();
  try { await store.save(); } catch {}
  applyTheme();
  // bind nav
  document.querySelectorAll('#nav button[data-page]').forEach(btn=>{
    btn.addEventListener('click', ()=>{ go(btn.dataset.page); });
  });
  render();
}

init().catch(e=>{ console.error(e); document.body.innerHTML = '<div style="padding:24px;font-family:sans-serif"><h2>Erro ao iniciar</h2><pre>'+esc(String(e&&e.stack||e))+'</pre></div>'; });
