'use strict';
const $ = id => document.getElementById(id);
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const competitions=[
['Premier League','England','ENG'],['UEFA Champions League','Europe','UEFA'],['LaLiga','Spain','ESP'],['Serie A','Italy','ITA'],['Bundesliga','Germany','GER'],['Ligue 1','France','FRA'],['UEFA Europa League','Europe','UEFA'],['UEFA Conference League','Europe','UEFA'],['EFL Championship','England','ENG'],['Scottish Premiership','Scotland','SCO'],['Liga MX','Mexico','MEX'],['Primeira Liga','Portugal','POR'],['Süper Lig','Türkiye','TUR'],['Copa Libertadores','South America','SA'],['Eredivisie','Netherlands','NED'],['Copa del Rey','Spain','ESP'],['FA Cup','England','ENG'],['LaLiga Hypermotion','Spain','ESP'],['Argentine Primera División','Argentina','ARG'],
['Major League Soccer','USA & Canada','MLS'],['Campeonato Brasileiro Série A','Brazil','BRA'],['Belgian Pro League','Belgium','BEL'],['Danish Superliga','Denmark','DEN'],['Eliteserien','Norway','NOR'],['Allsvenskan','Sweden','SWE'],['Swiss Super League','Switzerland','SUI'],['Austrian Bundesliga','Austria','AUT'],['J1 League','Japan','JPN'],['K League 1','South Korea','KOR'],['AFC Champions League Elite','Asia','AFC']
];
const sports=[['⚽','Football','30 target competitions'],['🏀','Basketball','League coverage planned'],['🥊','Boxing','Event coverage planned'],['🎾','Tennis','Tournament coverage planned'],['🏎️','Motorsport','Race coverage planned'],['🏉','Rugby','International coverage planned'],['🏐','Volleyball','Competition coverage planned']];
let favorites=new Set();try{favorites=new Set(JSON.parse(localStorage.getItem('sportora.saved')||'[]'))}catch{}
let savedOnly=false, currentView='watch', state=null, adminKey='', active=null, playEpoch=0;
const video=$('video'), overlay=$('playerOverlay');
function showView(name){if(!document.getElementById(name)?.classList.contains('view'))return;currentView=name;document.querySelectorAll('.view').forEach(el=>el.classList.toggle('hidden',el.id!==name));document.querySelectorAll('.nav').forEach(el=>el.classList.toggle('active',el.dataset.view===name));if(name==='competitions')renderCompetitions();if(name==='admin'&&adminKey)refreshAdmin();window.scrollTo({top:0,behavior:'instant'});}
document.addEventListener('click',e=>{const button=e.target.closest('[data-view]');if(button)showView(button.dataset.view);});
$('homeBtn').onclick=()=>showView('watch');
function renderCompetitions(){
 const q=$('search').value.trim().toLowerCase();
 const out=competitions.filter(x=>(!savedOnly||favorites.has(x[0]))&&x.join(' ').toLowerCase().includes(q));
 $('competitionGrid').innerHTML=out.length?out.map(([name,region,short])=>'<article class="comp"><div class="comp-mark">'+escapeHTML(short)+'</div><div><b>'+escapeHTML(name)+'</b><p>'+escapeHTML(region)+' · Rights pending</p></div><button class="star '+(favorites.has(name)?'saved':'')+'" data-fav="'+escapeHTML(name)+'" aria-label="'+(favorites.has(name)?'Remove ':'Save ')+escapeHTML(name)+'" aria-pressed="'+favorites.has(name)+'">'+(favorites.has(name)?'★':'☆')+'</button></article>').join(''):'<p class="subtle">No matching competitions.</p>';
}
$('search').oninput=renderCompetitions;$('favFilter').onclick=()=>{savedOnly=!savedOnly;$('favFilter').textContent=savedOnly?'★ Saved only':'☆ Saved only';renderCompetitions()};
$('competitionGrid').onclick=e=>{const b=e.target.closest('[data-fav]');if(!b)return;const n=b.dataset.fav;if(favorites.has(n))favorites.delete(n);else favorites.add(n);try{localStorage.setItem('sportora.saved',JSON.stringify([...favorites]))}catch{}renderCompetitions()};
function renderSports(id,items){$(id).innerHTML=items.map(([icon,name,desc])=>'<button class="tile" data-sport="'+name+'"><span>'+icon+'</span><div><b>'+name+'</b><small>'+desc+'</small></div></button>').join('');$(id).onclick=e=>{const b=e.target.closest('[data-sport]');if(!b)return;if(b.dataset.sport==='Football'){showView('competitions');return}showView('sports');$('sportDetails').classList.remove('hidden');$('sportDetails').innerHTML='<h2>'+escapeHTML(b.dataset.sport)+'</h2><p>Coverage is planned. No broadcasting agreements have been secured, so no live matches are available yet.</p>';};}
renderSports('homeSports',sports.slice(0,4));renderSports('allSports',sports);renderCompetitions();
function resetPlayer(text){playEpoch++;if(active?.objectURL)URL.revokeObjectURL(active.objectURL);active=null;video.pause();video.removeAttribute('src');video.load();overlay.classList.remove('hidden');$('playerMessage').textContent=text;$('playBtn').disabled=!state?.ready;}
function updateState(s){
 const previous=state;state=s;
 for(const id of ['receive','rightsLabel','channelTitle','titleLabel'])$(id).classList.toggle('hidden',!!s.cloudDemo);
 const on=s.ready;
 $('channelStatus').textContent=on?'Channel online':s.mode==='off'?'Offline':'Starting channel';
 $('statusDot').classList.toggle('online',on);
 $('channelName').textContent=s.title;
 $('guideStatus').textContent=s.mode==='demo'?'Original live test feed':s.mode==='rtmp'?'Local encoder broadcast':'Channel offline';
 $('guideLive').textContent=on?(s.mode==='demo'?'TEST LIVE':'LIVE'):'OFFLINE';$('guideLive').classList.toggle('red',on);
 $('playerStatus').textContent=on?(s.mode==='demo'?'Live HLS · Original test signal':'Live HLS · Local encoder'):s.message;
 $('playBtn').disabled=!on;
 if(!previous||previous.streamID!==s.streamID||(!on&&previous.ready))resetPlayer(on?'Press play to watch the live channel':s.message);
 else if(!active){$('playerMessage').textContent=on?'Press play to watch the live channel':s.message;}
 const fmt=new Intl.NumberFormat('en-US',{style:'currency',currency:s.pricing.currency});
 $('monthlyPrice').textContent=fmt.format(s.pricing.monthly);$('yearlyPrice').textContent=fmt.format(s.pricing.yearly);
 $('adminStatus').textContent=(on?'Channel online · ': 'Channel waiting · ')+s.mode;
}
async function poll(){try{const r=await fetch('/api/state',{cache:'no-store'});if(!r.ok)throw Error('Server disconnected');updateState(await r.json());}catch{ $('channelStatus').textContent='Server disconnected';$('statusDot').classList.remove('online');if(!active)$('playerMessage').textContent='Start the SPORTORA server to watch.';}}
poll();setInterval(poll,2000);
function wait(ms){return new Promise(r=>setTimeout(r,ms))}
async function getBytes(url){const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error('Stream segment unavailable');return r.arrayBuffer();}
function initInfo(buffer){const a=new Uint8Array(buffer);let avc='',audio=false;for(let i=0;i<a.length-8;i++){if(a[i]===97&&a[i+1]===118&&a[i+2]===99&&a[i+3]===67){avc='avc1.'+[a[i+5],a[i+6],a[i+7]].map(x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()}if(a[i]===109&&a[i+1]===112&&a[i+2]===52&&a[i+3]===97)audio=true;}return 'video/mp4; codecs="'+(avc||'avc1.42C01F')+(audio?', mp4a.40.2':'')+'"';}
function append(sb,b){return new Promise((resolve,reject)=>{const done=()=>{clean();resolve()};const fail=()=>{clean();reject(Error('Video decoder rejected a segment'))};const clean=()=>{sb.removeEventListener('updateend',done);sb.removeEventListener('error',fail);};sb.addEventListener('updateend',done,{once:true});sb.addEventListener('error',fail,{once:true});try{sb.appendBuffer(b)}catch(e){clean();reject(e)}})}
function removeBuffer(sb,start,end){return new Promise(resolve=>{sb.addEventListener('updateend',resolve,{once:true});try{sb.remove(start,end)}catch{resolve()}})}
async function getManifest(url){const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw Error('Stream not ready');const m=await r.text();const lines=m.split(/\r?\n/).map(l=>l.trim());const init=lines.find(l=>l.startsWith('#EXT-X-MAP:'))?.match(/URI="([^"]+)"/)?.[1];const files=lines.filter(l=>l&&!l.startsWith('#'));if(!init||!files.length)throw Error('Awaiting live segments');return {init,files};}
async function msePlayer(url,epoch){
 const Ms=window.MediaSource||window.ManagedMediaSource;
 if(!Ms)throw Error('This device does not support HLS or fragmented MP4 playback.');
 const ms=new Ms();const objectURL=URL.createObjectURL(ms);active.objectURL=objectURL;video.src=objectURL;
 await new Promise((resolve,reject)=>{ms.addEventListener('sourceopen',resolve,{once:true});setTimeout(()=>reject(Error('The video decoder did not open')),8000);});
 if(epoch!==playEpoch)return;
 let manifest=await getManifest(url);const base=new URL(url,location.href);const init=await getBytes(new URL(manifest.init,base));
 const type=initInfo(init);
 if(!Ms.isTypeSupported(type))throw Error('H.264/AAC playback is not supported by this browser.');
 const sb=ms.addSourceBuffer(type);ms.duration=Infinity;
 await append(sb,init);
 if(epoch!==playEpoch)return;
 const loaded=new Set();let first=true,failures=0;
 while(epoch===playEpoch && ms.readyState==='open'){
   try{
     manifest=await getManifest(url);
     const files=first?manifest.files.slice(-3):manifest.files;
     let progressed=false;
     for(const segment of files){
       if(epoch!==playEpoch)return;
       if(loaded.has(segment))continue;
       const bytes=await getBytes(new URL(segment,base));
       if(epoch!==playEpoch)return;
       await append(sb,bytes);loaded.add(segment);progressed=true;
       if(first&&sb.buffered.length){video.currentTime=sb.buffered.start(0)+0.15;first=false;await video.play().catch(()=>{});}
     }
     if(sb.buffered.length){const end=sb.buffered.end(sb.buffered.length-1),start=sb.buffered.start(0);try{ms.setLiveSeekableRange(start,end)}catch{}if(video.currentTime<start||end-video.currentTime>15)video.currentTime=Math.max(start,end-3);if(start+35<video.currentTime)await removeBuffer(sb,start,video.currentTime-25);}
     if(loaded.size>50)for(const item of loaded)if(!manifest.files.includes(item))loaded.delete(item);
     failures=0;if(!progressed)await wait(600);else await wait(250);
   }catch(e){if(epoch!==playEpoch)return;if(++failures>6)throw e;await wait(1000);}
 }
}
async function beginPlayback(){
 if(!state?.ready)return;
 resetPlayer('Opening live video…');
 const epoch=playEpoch;active={objectURL:null};$('playBtn').disabled=true;
 try{
   if(video.canPlayType('application/vnd.apple.mpegurl')){
     video.src=state.stream;await video.play();
   }else await msePlayer(state.stream,epoch);
 }catch(err){
   if(epoch===playEpoch){resetPlayer('Playback unavailable. '+err.message);$('playBtn').disabled=!state?.ready;}
 }
}
$('playBtn').onclick=beginPlayback;video.addEventListener('playing',()=>{overlay.classList.add('hidden');$('playerStatus').textContent=state?.mode==='demo'?'Live playback · Original test signal':'Live playback · Local encoder'});video.addEventListener('error',()=>{if(active){resetPlayer('Video playback failed. Press play to retry.');}});
$('liveEdge').onclick=()=>{if(!active){beginPlayback();return}if(video.seekable.length){let i=video.seekable.length-1;video.currentTime=Math.max(video.seekable.start(i),video.seekable.end(i)-2.5);video.play().catch(()=>{})}};
async function adminRequest(body){const options={headers:{authorization:'Bearer '+adminKey},cache:'no-store'};if(body){options.method='POST';options.headers['content-type']='application/json';options.body=JSON.stringify(body)}const res=await fetch('/api/admin',options),json=await res.json();if(!res.ok)throw Error(json.error||'Request failed');return json;}
async function refreshAdmin(){try{const a=await adminRequest();$('currency').value=a.pricing.currency;$('monthly').value=a.pricing.monthly;$('yearly').value=a.pricing.yearly;$('encoderServer').textContent=a.rtmpServer||'';$('encoderKey').textContent=a.rtmpKey||'';$('encoderInfo').classList.toggle('hidden',a.mode!=='rtmp');updateState(a);}catch(err){signout();$('loginMessage').textContent=err.message}}
$('loginForm').onsubmit=async e=>{e.preventDefault();adminKey=$('key').value.trim();$('loginMessage').textContent='Checking key…';try{await adminRequest();$('loginForm').classList.add('hidden');$('adminStudio').classList.remove('hidden');$('key').value='';await refreshAdmin();}catch(err){adminKey='';$('loginMessage').textContent=err.message}};
function signout(){adminKey='';$('loginForm').classList.remove('hidden');$('adminStudio').classList.add('hidden');$('loginMessage').textContent='';$('encoderKey').textContent='';}
$('logout').onclick=signout;
$('priceForm').onsubmit=async e=>{e.preventDefault();try{const s=await adminRequest({action:'price',currency:$('currency').value,monthly:Number($('monthly').value),yearly:Number($('yearly').value)});updateState(s);$('priceFeedback').textContent='Prices saved.';}catch(err){$('priceFeedback').textContent=err.message}};
async function changeStream(mode){$('streamFeedback').textContent='Updating channel…';try{const s=await adminRequest({action:'stream',mode,title:$('channelTitle').value,rights:$('confirmRights').checked});updateState(s);await refreshAdmin();$('streamFeedback').textContent=mode==='rtmp'?'Receiver started. Connect your local authorised encoder.':mode==='demo'?'Test broadcast starting.':'Broadcast stopped.';}catch(err){$('streamFeedback').textContent=err.message}}
$('startDemo').onclick=()=>changeStream('demo');$('receive').onclick=()=>changeStream('rtmp');$('stop').onclick=()=>changeStream('off');
