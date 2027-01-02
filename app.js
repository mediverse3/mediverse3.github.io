import {FB} from './fb.js';

function X(m){return m==='HIC'?'SMU':m==='SMU'?'HIC':m}
function XM(d){var o=Object.assign({},d.data(),{id:d.id});if(o.mod)o.mod=X(o.mod);return o}
var MODULES=['HIC','GIT','CVS','IPC 3','IPC 2','RRS','SMU','HEM'];
var STUDY=['Exam','Flashcards','Progress','Mistakes','Transcripts','Explanations','Summaries','Doctor Notes','Book','Portfolio','Practical','Formatives','Extras','Previous Years','Glossary','Schedule'];
var SUBJECTS=['Anatomy','Histology','Physiology','Biochemistry','Pathology','Microbiology','Parasitology','Pharmacology'];
var KINDS={quiz:'Interactive quiz',cards:'Flashcards',note:'Note card',media:'File / image / video / link'};
var LEC_MODS=['IPC 2','IPC 3','HIC'];
function isLec(m){return LEC_MODS.indexOf(m)>=0}
function fmt(n){return n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB'}
var I={
 doc:'<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
 home:'<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z"/></svg>',
 chat:'<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>',
 poll:'<svg viewBox="0 0 24 24"><path d="M6 20V11M12 20V4M18 20v-7"/></svg>',
 bell:'<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 10-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M13.7 21a2 2 0 01-3.4 0"/></svg>',
 pen:'<svg viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/></svg>'
};
var state={mod:'home',tab:null,subj:null,sec:'',dmId:null,o:{mod:'HIC',tab:'Exam',subj:'',sec:'',kind:'quiz',minutes:'',title:'',text:'',newSec:'',file:null,link:''}};
var authState='loading',storageOn=false,authName='',authEmail='',username='',gate=false,gateMsg='',items=[],sections=[],lectures=[],assets=null,loaded=false,failed=false,db=null,user=null,me=null,isAdmin=false,names={};
var bl={},blockedMe=false;
var polls=[],pollsReady=false,pollsErr=false,psel={},pv={},pollT=null;
var anns=[],annsReady=false,annsErr=false,openAnn={};
var nd=null,ndDraw=null,exFail=false;
var ex={notes:{},mis:{},box:{},days:{},book:{},ann:{},nn:[]},exReady=false,exT=null,openNote={},sq='';
var openBook={},bkPage={};
function today(){var d=new Date();return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2)}
function saveEx(){
  if(!db||!me||!exReady)return;
  clearTimeout(exT);exT=setTimeout(function(){
    var keep=Object.keys(ex.days).sort().slice(-60),dd={};keep.forEach(function(k){dd[k]=ex.days[k]});ex.days=dd;
    db.doc('data/users/'+me+'/extras').set(ex).catch(function(){exFail=true});
  },1500);
}
function loadEx(){
  if(!db||!me)return;
  db.doc('data/users/'+me+'/extras').get().then(function(s){
    if(s.exists){var d=s.data();ex={notes:d.notes||{},mis:d.mis||{},box:d.box||{},days:d.days||{},book:d.book||{},ann:d.ann||{},nn:Array.isArray(d.nn)?d.nn:[]}}
    exReady=true;softRender();
  }).catch(function(){exReady=true});
}
function bump(n){if(!exReady)return;var t=today();ex.days[t]=(ex.days[t]||0)+(n||1);saveEx()}
function streak(){
  var n=0,d=new Date();
  function key(x){return x.getFullYear()+'-'+('0'+(x.getMonth()+1)).slice(-2)+'-'+('0'+x.getDate()).slice(-2)}
  if(!ex.days[key(d)])d.setDate(d.getDate()-1);
  while(ex.days[key(d)]>0){n++;d.setDate(d.getDate()-1)}
  return n;
}
var GOAL=10;
function misCount(){return Object.keys(ex.mis).length}
function itemText(it){
  var t=it.title||'';
  (it.questions||[]).forEach(function(q){t+=' '+q.q+' '+(q.o||[]).join(' ')});
  (it.cards||[]).forEach(function(c){t+=' '+c.f+' '+c.b});
  return (t+' '+(it.text||'')+' '+(it.subj||'')).toLowerCase();
}
function searchHtml(q){
  q=(q||'').trim().toLowerCase();if(q.length<2)return '';
  var r=items.filter(function(it){return itemText(it).indexOf(q)>=0}).slice(0,20);
  if(!r.length)return '<div class="by" style="padding:6px 2px">No results.</div>';
  return r.map(function(it){return '<button class="sres" data-a="goitem" data-id="'+esc(it.id)+'" dir="auto"><b>'+esc(it.title||'Untitled')+'</b><span class="by">'+esc(it.mod)+' › '+esc(it.tab)+(it.subj?' › '+esc(it.subj):'')+'</span></button>'}).join('');
}
function mistHtml(){
  var keys=Object.keys(ex.mis).sort(function(a,b){return ex.mis[b].at-ex.mis[a].at}),h='<div class="head"><div><h1>Mistakes notebook</h1><p class="sub">Questions you answered wrong. Answer them right in a quiz, or tap Got it.</p></div><button class="home-btn" data-a="open" data-id="home">Home</button></div>',n=0;
  keys.forEach(function(k){
    var m=ex.mis[k],it=items.filter(function(x){return x.id===m.i})[0],q=it&&it.questions&&it.questions[m.q];
    if(!q)return;n++;
    h+='<div class="card"><div class="by" dir="auto">'+esc(it.title)+' · '+esc(it.mod)+'</div><div class="q"><b dir="auto">'+esc(q.q)+'</b>';
    q.o.forEach(function(o,oi){h+='<div class="opt'+(oi===q.a?' ok':'')+'" dir="auto" style="pointer-events:none">'+String.fromCharCode(65+oi)+') '+esc(o)+'</div>'});
    if(q.w)h+='<div class="why" dir="auto">'+esc(q.w)+'</div>';
    h+='</div><div class="row"><button class="ghost" data-a="misgot" data-id="'+esc(k)+'">Got it</button></div></div>';
  });
  if(!n)h+='<div class="panel"><div class="empty"><b>No mistakes saved</b><span>Wrong answers from quizzes will show up here.</span></div></div>';
  return h;
}
function noteBox(it){
  var v=ex.notes[it.id]||'',o=openNote[it.id]||!!v&&false;
  return '<details class="mynote" data-nd="'+esc(it.id)+'"'+(openNote[it.id]?' open':'')+'><summary>My note'+(v?' •':'')+'</summary><textarea data-note="'+esc(it.id)+'" dir="auto" placeholder="Only you can see this note" maxlength="4000">'+esc(v)+'</textarea></details>';
}
var act={visits:0,last:0,log:[]},actReady=false,actT=null,openAct={},acts={};
var threads=[],msgs=[],unsubMsgs=null,msgsFor=null,profs=[],myThread=null,scoresReady=false,profAt=0,lastSync='',notifInit=false,lastNotif=0;
var seenMap={};
function seenKey(){return 'mv_seen_'+me}
function loadSeen(){try{seenMap=JSON.parse(localStorage.getItem(seenKey())||'{}')||{}}catch(e){seenMap={}}}
function saveSeen(){try{localStorage.setItem(seenKey(),JSON.stringify(seenMap))}catch(e){}}
function unreadList(){
  if(isAdmin)return threads.filter(function(t){return t.lastFrom==='student'&&(t.lastAt||0)>(seenMap[t.id]||0)});
  return myThread&&myThread.lastFrom==='team'&&(myThread.lastAt||0)>(seenMap[me]||0)?[myThread]:[];
}
function markSeen(){
  if(state.mod!=='dm'||document.hidden)return;
  var ch=false;
  if(isAdmin){if(state.dmId){var t=threads.filter(function(x){return x.id===state.dmId})[0];if(t&&(t.lastAt||0)>(seenMap[t.id]||0)){seenMap[t.id]=t.lastAt;ch=true}}}
  else if(myThread&&(myThread.lastAt||0)>(seenMap[me]||0)){seenMap[me]=myThread.lastAt;ch=true}
  if(ch)saveSeen();
}
/* ---------- push (works with the app closed) ---------- */
function pushCall(path,body){
  try{
    if(!FB.pushOn)return Promise.resolve(null);
    return FB.idToken().then(function(t){
      if(!t)return null;
      return fetch(FB.pushEndpoint()+path,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+t},body:JSON.stringify(body||{})}).then(function(r){return r.ok?r.json().catch(function(){return {}}):null});
    }).catch(function(){return null});
  }catch(e){return Promise.resolve(null)}
}
function pushSend(type,o){o=o||{};o.type=type;return pushCall('/notify',o)}
function registerPush(force){
  if(!FB.pushOn||!('Notification' in window)||Notification.permission!=='granted')return;
  FB.pushToken().then(function(tok){
    if(!tok)return;
    var key='mv_push_'+me,prev=lsGet('push_'+me)||{},now=Date.now();
    if(!force&&prev.t===tok&&now-(prev.at||0)<6*86400000)return;
    return pushCall('/register',{token:tok}).then(function(r){if(r&&r.ok)lsSet('push_'+me,{t:tok,at:now})});
  }).catch(function(){});
}
var actx=null;
function isSilent(){return !!lsGet('silent')}
function setSilent(v){
  lsSet('silent',!!v);
  try{caches.open('mv-prefs').then(function(c){return v?c.put('mv-silent',new Response('1')):c.delete('mv-silent')}).catch(function(){})}catch(e){}
}
function themeMode(){var t=lsGet('theme');return t==='dark'||t==='light'?t:'auto'}
function applyTheme(t){var r=document.documentElement;if(t==='dark'||t==='light')r.dataset.theme=t;else delete r.dataset.theme}
function setTheme(t){lsSet('theme',t);applyTheme(t)}
applyTheme(themeMode());
function unlockAudio(){try{if(!actx)actx=new (window.AudioContext||window.webkitAudioContext)();if(actx.state==='suspended')actx.resume()}catch(e){}}
['click','touchstart','keydown'].forEach(function(ev){document.addEventListener(ev,unlockAudio,{passive:true})});
function beep(){
  if(isSilent())return;
  try{
    if(!actx||actx.state!=='running')return;
    var o=actx.createOscillator(),g=actx.createGain(),t=actx.currentTime;
    o.type='sine';o.frequency.setValueAtTime(880,t);o.frequency.setValueAtTime(1175,t+.18);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.3,t+.03);g.gain.exponentialRampToValueAtTime(.0001,t+.5);
    o.connect(g);g.connect(actx.destination);o.start(t);o.stop(t+.55);
  }catch(e){}
  try{if(navigator.vibrate)navigator.vibrate([200,100,200])}catch(e){}
}
function pushNote(title,body){
  if(!('Notification' in window)||Notification.permission!=='granted')return;
  var opt={body:body,icon:'icon-192.png',badge:'icon-192.png',tag:'mv-dm',renotify:true};
  if(isSilent())opt.silent=true;else opt.vibrate=[200,100,200];
  if('serviceWorker' in navigator&&navigator.serviceWorker.ready){
    navigator.serviceWorker.ready.then(function(r){return r.showNotification(title,opt)}).catch(function(){try{new Notification(title,opt)}catch(e){}});
  }else{try{new Notification(title,opt)}catch(e){}}
}
function notifyNew(){
  var u=unreadList(),n=u.length;
  try{document.title=(n?'('+n+') ':'')+'Mediverse'}catch(e){}
  if(!notifInit){notifInit=true;u.forEach(function(t){lastNotif=Math.max(lastNotif,t.lastAt||0)});return}
  u.forEach(function(t){
    if((t.lastAt||0)<=lastNotif)return;lastNotif=t.lastAt;
    if(state.mod==='dm'&&!document.hidden&&(!isAdmin||state.dmId===t.id))return;
    beep();
    pushNote(isAdmin?'New message from @'+(t.u||'student'):'New reply from the team',(t.last||'').slice(0,100));
  });
}
function ago(ts){if(!ts)return '—';var m=Math.round((Date.now()-ts)/60000);if(m<2)return 'just now';if(m<60)return m+' min ago';var h=Math.round(m/60);if(h<24)return h+' h ago';var d=Math.round(h/24);return d+(d===1?' day ago':' days ago')}
function progress(){
  var qz=items.filter(function(i){return i.kind==='quiz'}),done=0,sum=0;
  qz.forEach(function(q){var s=scores[q.id];if(s&&s.total){done++;sum+=s.best/s.total}});
  var tq=qz.length,acc=done?Math.round(sum/done*100):0,pct=tq?Math.round(done/tq*100):0,ov=Math.round(pct*acc/100);
  var lvl=!done?'Not started':ov<25?'Beginner':ov<50?'Intermediate':ov<75?'Advanced':'Expert';
  return{done:done,tq:tq,acc:acc,pct:pct,lvl:lvl};
}
function syncProfile(force){
  if(!db||!me||!loaded||!scoresReady)return;
  var key=username;
  if(!force&&key===lastSync)return;
  lastSync=key;
  db.doc('profiles/'+me).set({u:username||'',email:(authEmail||'').toLowerCase(),n:authName||'',at:profAt||Date.now(),seen:Date.now()}).catch(function(){});
}
function logAct(t){
  if(isAdmin||!db||!me||!actReady)return;
  var l=act.log,now=Date.now();
  if(l.length&&l[0].t===t&&now-l[0].at<60000)return;
  l.unshift({at:now,t:String(t).slice(0,120)});if(l.length>60)l.length=60;
  clearTimeout(actT);actT=setTimeout(saveAct,3000);
}
function saveAct(){
  if(isAdmin||!db||!me||!actReady)return;
  act.last=Date.now();
  db.doc('activity/'+me).set({u:username||'',visits:act.visits,last:act.last,log:act.log}).catch(function(){});
}
function initAct(){
  if(isAdmin||actReady)return;
  db.doc('activity/'+me).get().then(function(s){
    if(s.exists){var d=s.data();act.visits=d.visits||0;act.last=d.last||0;act.log=Array.isArray(d.log)?d.log:[]}
    actReady=true;
    if(Date.now()-act.last>30*60000){act.visits++;logAct('Signed in')}
    saveAct();
  }).catch(function(){});
}
window.addEventListener('offline',function(){offBanner();render()});
window.addEventListener('online',function(){render()});
window.addEventListener('pagehide',function(){if(actT){clearTimeout(actT);actT=null;saveAct()}});
function fmtAt(ts){try{return new Date(ts).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})}catch(e){return ''}}
function myProgressHtml(){
  var p=progress();
  return '<div class="panel"><h2 style="margin-top:0">My progress <span class="lvl">'+esc(p.lvl)+'</span></h2><div class="by">Quizzes done '+p.done+' / '+p.tq+' · accuracy '+p.acc+'% · only you can see this<br>The team can see how often you visit and which sections you open.</div><div class="pbar"><i style="width:'+Math.min(100,p.pct)+'%"></i></div>'+(exReady?'<div class="by" style="margin-top:8px">Streak: '+streak()+' day'+(streak()===1?'':'s')+' · Today '+Math.min(GOAL,ex.days[today()]||0)+' / '+GOAL+' questions</div><div class="pbar"><i style="width:'+Math.min(100,Math.round(((ex.days[today()]||0)/GOAL)*100))+'%"></i></div>':'')+'</div>';
}
function actHtml(id){
  var a=acts[id],l=(a&&a.log)||[];
  if(!l.length)return '<div class="by" style="padding:0 0 8px">No activity recorded yet.</div>';
  return '<div class="actl">'+l.slice(0,40).map(function(e){return '<div><span class="by" dir="ltr">'+esc(fmtAt(e.at))+'</span> <span dir="auto">'+esc(e.t)+'</span></div>'}).join('')+'</div>';
}
function studentsHtml(){
  var now=Date.now(),act=profs.filter(function(p){return now-(p.seen||0)<7*864e5}).length;
  var h='<div class="panel"><h2 style="margin-top:0">Students</h2><div class="stats"><div><b>'+profs.length+'</b><span>Signed in so far</span></div><div><b>'+act+'</b><span>Active in last 7 days</span></div></div>';
  if(!profs.length)return h+'<div class="empty"><span>No one has signed in yet.</span></div></div>';
  profs.slice().sort(function(a,b){return (b.seen||0)-(a.seen||0)}).forEach(function(p){
    h+='<div class="stu" style="display:flex;gap:8px;align-items:flex-start;justify-content:space-between"><div style="min-width:0"><b dir="auto">'+(p.u?'@'+esc(p.u):'(no username yet)')+'</b><br><span class="by" dir="ltr">'+esc(p.email||'no email yet')+(p.n?' · '+esc(p.n):'')+'</span>'+(bl[p.email]?' <span class="lvl" style="background:#c0392b">Blocked</span>':'')+'<br><span class="by">Last seen '+ago(p.seen)+' · '+((acts[p.id]&&acts[p.id].visits)||0)+' visits</span></div><div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end"><button class="add sm" data-a="stuact" data-id="'+esc(p.id)+'">'+(openAct[p.id]?'Hide':'Activity')+'</button>'+(p.id===me?'':(p.email?'<button class="add sm" data-a="stublock" data-id="'+esc(p.email)+'">'+(bl[p.email]?'Unblock':'Block')+'</button>':'')+'<button class="add sm" data-a="sturemove" data-id="'+esc(p.id)+'">Remove</button>')+'</div></div>'+(openAct[p.id]?actHtml(p.id):'');
  });
  return h+'</div>';
}
var openIt={},qa={},fc={},scores={},tm={},tmI=null;
function fmtT(x){x=Math.max(0,Math.round(x/1000));var m=Math.floor(x/60),r=x%60;return m+':'+(r<10?'0':'')+r}
function tmState(it){var t=tm[it.id];if(!t)return null;var lim=(+it.minutes||0)*60000,now=t.end||Date.now(),el=now-t.start;if(lim&&el>=lim){t.end=t.end||(t.start+lim);el=lim}return{lim:lim,el:el,over:!!lim&&el>=lim,fin:!!t.end}}
function tmTick(){var ch=false;document.querySelectorAll('[data-tmr]').forEach(function(n){var it=items.filter(function(x){return x.id===n.dataset.tmr})[0];if(!it)return;var t=tmState(it);if(!t)return;if(t.fin){if(t.over)ch=true;return}n.textContent=t.lim?'⏱ '+fmtT(t.lim-t.el):'⏱ '+fmtT(t.el);n.classList.toggle('low',!!t.lim&&t.lim-t.el<60000)});if(ch)render()}
function tmStart(id){tm[id]={start:Date.now(),end:0};if(!tmI)tmI=setInterval(tmTick,500)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function count(m){return items.filter(function(i){return i.mod===m}).length}
function secsFor(m,t){return sections.filter(function(x){return x.mod===m&&x.tab===t})}
function cur(){return items.filter(function(i){return i.mod===state.mod&&i.tab===state.tab&&(i.sec||'')===state.sec&&(!state.subj||i.subj===state.subj)})}
function subjList(m){return isLec(m)?lectures.filter(function(x){return x.mod===m}).map(function(x){return x.name}):SUBJECTS}
function opts(a,sel){return a.map(function(x){return'<option'+(x===sel?' selected':'')+'>'+esc(x)+'</option>'}).join('')}

/* ---------- parsing ---------- */
function parseQuiz(text){
  var blocks=text.replace(/\r/g,'').split(/\n\s*\n/),qs=[],bad=0;
  blocks.forEach(function(b){
    b=b.trim();if(!b)return;
    var q='',o=[],ans=-1,why='',last='q';
    b.split('\n').forEach(function(line){
      line=line.trim();if(!line)return;var m;
      if((m=line.match(/^(?:answer|ans|correct|الاجابة|الإجابة|الاجابه)\s*[:=\-]\s*\(?([A-Ha-h])\)?/i))){ans=m[1].toUpperCase().charCodeAt(0)-65;last='a'}
      else if((m=line.match(/^(?:why|explanation|exp|الشرح)\s*[:=\-]\s*(.*)/i))){why=m[1];last='w'}
      else if((m=line.match(/^\(?([A-Ha-h])[\).:\-]\s*(.+)/))&&o.length===m[1].toUpperCase().charCodeAt(0)-65){o.push(m[2]);last='o'}
      else if((m=line.match(/^(?:Q\d*|س\d*|\d+)\s*[:.)\-]\s*(.*)/i))&&!q){q=m[1];last='q'}
      else if(last==='q')q+=(q?' ':'')+line;
      else if(last==='o')o[o.length-1]+=' '+line;
      else if(last==='w')why+='\n'+line;
    });
    if(q&&o.length>=2&&ans>=0&&ans<o.length)qs.push({q:q,o:o,a:ans,w:why});else bad++;
  });
  return{qs:qs,bad:bad};
}
function parseCards(text){
  var cs=[],bad=0;
  text.replace(/\r/g,'').split('\n').forEach(function(l){
    l=l.trim();if(!l)return;
    var p=l.split(/\s*(?:::|\t|\|)\s*/);
    if(p.length>=2&&p[0]&&p[1])cs.push({f:p[0],b:p.slice(1).join(' | ')});else bad++;
  });
  return{cs:cs,bad:bad};
}
function previewText(){
  var o=state.o;
  if(o.kind==='quiz'){var r=parseQuiz(o.text||'');return r.qs.length+' question'+(r.qs.length===1?'':'s')+' ready'+(r.bad?' · '+r.bad+' block(s) not understood':'')}
  if(o.kind==='cards'){var c=parseCards(o.text||'');return c.cs.length+' card'+(c.cs.length===1?'':'s')+' ready'+(c.bad?' · '+c.bad+' line(s) not understood':'')}
  if(o.kind==='media')return o.file?'Selected: '+o.file.name+' ('+fmt(o.file.size)+')':(o.link?'Link ready':'Choose a file or paste a link');
  return (o.text||'').trim()?'Ready':'Write the note text';
}
var FORMAT={
 quiz:'Paste questions. Separate each question with a blank line:\n\nQ: Which cells secrete HCl?\nA) Chief cells\nB) Parietal cells\nC) G cells\nD) Mucous neck cells\nAnswer: B\nWhy: Parietal cells secrete HCl and intrinsic factor.',
 cards:'One card per line, front and back separated by :: \n\nParietal cells :: HCl + intrinsic factor\nChief cells :: Pepsinogen',
 note:'Write the note text. Line breaks are kept.',
 media:'Attach a file and/or paste a link (a YouTube video, a Drive file, any https link). Photos over 1.5 MB are shrunk automatically. Files up to 10 MB. For bigger files, put them in the repo files folder and paste the link. The text box is an optional caption.'
};

/* ---------- views ---------- */
function nav(){
  var h='';
  var list=[['home','Home',I.home],['dm','Direct Messages',I.chat]];if(!isAdmin)list.push(['mist','Mistakes',I.doc]);
  list.push(['polls','Polls',I.poll]);
  list.push(['ann','Announcements',I.bell]);
  list.push(['notes','Notes',I.pen]);
  list.push(['profile','Profile','<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>']);
  if(isAdmin)list.push(['owner','Owner',I.doc]);
  list=list.concat(MODULES.map(function(m){return[m,m,I.doc]}));
  var un=unreadList().length,pu=pollsToVote(),an=unreadAnn();
  list.forEach(function(t){h+='<button data-m="'+t[0]+'"'+(state.mod===t[0]?' aria-current="page"':'')+'>'+t[2]+t[1]+(t[0]==='dm'&&un?'<span class="bdg" aria-label="'+un+' unread">'+un+'</span>':'')+(t[0]==='polls'&&pu?'<span class="bdg" aria-label="'+pu+' open">'+pu+'</span>':'')+(t[0]==='ann'&&an?'<span class="bdg" aria-label="'+an+' unread">'+an+'</span>':'')+'</button>'});
  var el=document.getElementById('tabs');el.innerHTML=h;
  var c=el.querySelector('[aria-current]');if(c&&c.scrollIntoView)c.scrollIntoView({inline:'center',block:'nearest'});
}
function delBtn(id,kind){return isAdmin?'<button class="del" data-a="del" data-kind="'+kind+'" data-id="'+esc(id)+'">Delete</button>':''}
function metaLine(it){return '<span class="by">'+(it.subj?esc(it.subj)+' · ':'')+esc(it.day||'')+'</span>'}
function quizHtml(it){
  var qs=it.questions||[],ans=(qa[it.id]||{}),open=!!openIt[it.id],best=scores[it.id],T=open?tmState(it):null;
  var h='<div class="card"><div class="qhead"><div style="min-width:0"><h3 dir="auto">'+esc(it.title)+'</h3><span class="by">Quiz · '+qs.length+' questions'+(+it.minutes?' · '+it.minutes+' min':'')+' · </span>'+metaLine(it)+(best?'<br><span class="by">Your best: '+best.best+' / '+best.total+'</span>':'')+'</div><div style="display:flex;gap:4px"><button class="add sm" data-a="toggle" data-id="'+esc(it.id)+'">'+(open?'Close':'Start')+'</button>'+doneBtn(it.id)+delBtn(it.id,'item')+'</div></div>';
  if(open){
    var done=0,right=0,lock=!!(T&&T.over);
    if(T)h+='<div class="tmr" data-tmr="'+esc(it.id)+'">'+(T.lim?'⏱ '+fmtT(T.lim-T.el):'⏱ '+fmtT(T.el))+'</div>';
    qs.forEach(function(q,qi){
      var c=ans[qi];if(c!=null){done++;if(c===q.a)right++}
      h+='<div class="q"><b dir="auto">'+(qi+1)+'. '+esc(q.q)+'</b>';
      q.o.forEach(function(o,oi){
        var cls='opt';if(c!=null){if(oi===q.a)cls+=' ok';else if(oi===c)cls+=' bad'}
        h+='<button class="'+cls+'" dir="auto" data-a="opt" data-id="'+esc(it.id)+'" data-q="'+qi+'" data-o="'+oi+'"'+(c!=null||lock?' disabled':'')+'>'+String.fromCharCode(65+oi)+') '+esc(o)+'</button>'});
      if(c!=null&&q.w)h+='<div class="why" dir="auto">'+esc(q.w)+'</div>';
      h+='</div>';
    });
    if(T&&!T.fin&&done===qs.length){tm[it.id].end=Date.now();T=tmState(it)}
    h+='<div class="score"><span>'+(lock?'⏰ Time is up · Score: '+right+' / '+qs.length+' ('+(qs.length-done)+' unanswered)':done===qs.length?'Score: '+right+' / '+qs.length+(T?' · Time '+fmtT(T.el):''):done+' of '+qs.length+' answered')+'</span><button class="ghost" data-a="reset" data-id="'+esc(it.id)+'">Restart</button></div>';
  }
  return h+'</div>';
}
function mastered(it){var n=0;(it.cards||[]).forEach(function(c,i){if((ex.box[it.id+':'+i]||0)>=3)n++});return n+' / '+(it.cards||[]).length}
function nextCard(it,i){
  var n=it.cards.length,m=9,j,k;
  for(k=1;k<=n;k++){j=(i+k)%n;var b=ex.box[it.id+':'+j]||0;if(b<m)m=b}
  for(k=1;k<=n;k++){j=(i+k)%n;if((ex.box[it.id+':'+j]||0)===m)return j}
  return (i+1)%n;
}
function cardsHtml(it){
  var cs=it.cards||[],open=!!openIt[it.id],st=fc[it.id]||{i:0,flip:false};
  var h='<div class="card"><div class="qhead"><div style="min-width:0"><h3 dir="auto">'+esc(it.title)+'</h3><span class="by">Flashcards · '+cs.length+' cards · </span>'+metaLine(it)+'</div><div style="display:flex;gap:4px"><button class="add sm" data-a="toggle" data-id="'+esc(it.id)+'">'+(open?'Close':'Open')+'</button>'+doneBtn(it.id)+delBtn(it.id,'item')+'</div></div>';
  if(open&&cs.length){
    var c=cs[st.i%cs.length];
    h+='<div class="flash'+(st.flip?' back':'')+'" dir="auto" data-a="flip" data-id="'+esc(it.id)+'" role="button" tabindex="0"><div><small>'+(st.flip?'Back':'Front')+' · tap to flip</small>'+esc(st.flip?c.b:c.f)+'</div></div>'+
      '<div class="ctl"><button class="ghost" data-a="prev" data-id="'+esc(it.id)+'">Previous</button><span class="by">'+(st.i%cs.length+1)+' / '+cs.length+' · Mastered '+mastered(it)+'</span><button class="ghost" data-a="next" data-id="'+esc(it.id)+'">Next</button></div>'+
      (st.flip&&!isAdmin?'<div class="ctl"><button class="ghost" data-a="again" data-id="'+esc(it.id)+'">Again</button><button class="add sm" data-a="good" data-id="'+esc(it.id)+'">Got it</button></div>':'');
  }
  return h+'</div>';
}
function noteHtml(it){
  return '<div class="card"><div class="qhead"><div style="min-width:0"><h3 dir="auto">'+esc(it.title)+'</h3>'+metaLine(it)+'</div>'+doneBtn(it.id)+delBtn(it.id,'item')+'</div><p dir="auto" style="white-space:pre-wrap;margin:8px 0 0">'+esc(it.text)+'</p></div>';
}
function ytId(u){var m=String(u||'').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/))([\w-]{11})/);return m?m[1]:''}
function mediaHtml(it){
  if(it.tab==='Book'&&isPdf(it))return bookHtml(it);
  var u=/^https:\/\//.test(it.url||'')?it.url:'',t=it.fileType||'',h='<div class="card"><div class="qhead"><div style="min-width:0"><h3 dir="auto">'+esc(it.title)+'</h3>'+metaLine(it)+'</div>'+doneBtn(it.id)+delBtn(it.id,'item')+'</div>';
  if(it.text)h+='<p dir="auto" style="white-space:pre-wrap;margin:8px 0 0">'+esc(it.text)+'</p>';
  if(u){
    if(/^image\//.test(t))h+='<a href="'+esc(u)+'" target="_blank" rel="noopener"><img class="thumb" loading="lazy" src="'+esc(u)+'" alt="'+esc(it.title)+'"></a>';
    else if(/^video\//.test(t))h+='<video class="vid" controls preload="metadata" playsinline src="'+esc(u)+'"></video>';
    else h+='<a class="file" href="'+esc(u)+'" target="_blank" rel="noopener">Open '+esc(it.fileName||'file')+(it.size?' ('+fmt(it.size)+')':'')+'</a>';
    h+='<div class="row">'+pvBtn(it,1)+dlBtn(it,u)+ofBtn(u)+'</div>';
  }
  if(/^https:\/\//.test(it.link||'')){
    var y=ytId(it.link);
    if(y)h+='<iframe class="yt" loading="lazy" src="https://www.youtube-nocookie.com/embed/'+y+'" title="'+esc(it.title)+'" allowfullscreen></iframe>';
    else h+='<a class="file" href="'+esc(it.link)+'" target="_blank" rel="noopener">Open link</a>';
  }
  return h+'</div>';
}
function itemHtml(it){var h=it.kind==='quiz'?quizHtml(it):it.kind==='cards'?cardsHtml(it):it.kind==='media'?mediaHtml(it):noteHtml(it);return h+(exReady?noteBox(it):'')}

function ownerHtml(){
  var o=state.o,secs=secsFor(o.mod,o.tab);
  var h='<h1>Owner</h1><p class="sub">Add interactive content to any module, study tab and inner tab.</p>'+studentsHtml();
  h+='<div class="panel"><h2 style="margin-top:0">Add content</h2><form id="of"><div class="row3">'+
   '<select id="o-mod" aria-label="Module">'+opts(MODULES,o.mod)+'</select>'+
   '<select id="o-tab" aria-label="Study tab">'+opts(STUDY,o.tab)+'</select>'+
   '<select id="o-subj" aria-label="'+(isLec(o.mod)?'Lecture':'Subject')+'"><option value="">'+(isLec(o.mod)?'No lecture':'No subject')+'</option>'+opts(subjList(o.mod),o.subj)+'</select></div>'+
   '<div class="row3"><select id="o-sec" aria-label="Inner tab"><option value="">General (no inner tab)</option>'+secs.map(function(x){return'<option value="'+esc(x.id)+'"'+(o.sec===x.id?' selected':'')+'>'+esc(x.name)+'</option>'}).join('')+'<option value="__new"'+(o.sec==='__new'?' selected':'')+'>＋ New inner tab…</option></select>'+
   (o.sec==='__new'?'<input id="o-newsec" placeholder="Inner tab name" maxlength="60" dir="auto" value="'+esc(o.newSec)+'" required>':'')+
   '<select id="o-kind" aria-label="Content type">'+Object.keys(KINDS).map(function(k){return'<option value="'+k+'"'+(o.kind===k?' selected':'')+'>'+KINDS[k]+'</option>'}).join('')+'</select></div>'+
   '<input id="ti" placeholder="Title" required dir="auto" maxlength="140" value="'+esc(o.title)+'">'+
   '<div class="hint">'+esc(FORMAT[o.kind])+'</div>'+(o.kind==='quiz'?'<input id="o-min" type="number" min="0" max="300" inputmode="numeric" placeholder="Time limit in minutes (optional)" value="'+esc(o.minutes)+'">':'')+
   (o.kind==='media'?(storageOn?'<input id="o-file" type="file" accept="image/*,video/mp4,video/webm,application/pdf,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip" aria-label="File">':'')+'<input id="o-link" type="url" placeholder="https:// link (YouTube, Drive…)" dir="ltr" value="'+esc(o.link)+'">':'')+'<textarea id="tx" style="min-height:'+(o.kind==='media'?'70':'160')+'px" dir="auto"'+(o.kind==='media'?' placeholder="Caption (optional)"':' required')+'>'+esc(o.text)+'</textarea>'+
   '<div class="by" id="pv">'+esc(previewText())+'</div>'+
   '<button class="add" id="addb" type="submit">Add for the batch</button><div class="by" id="msg" role="status"></div></form></div>';
  var all=items.slice(0,40);
  h+='<div class="panel"><h2 style="margin-top:0">Latest items</h2>';
  if(!loaded)h+='<div class="empty"><span>Loading…</span></div>';
  else if(!all.length)h+='<div class="empty"><b>Nothing yet</b><span>Items you add appear here.</span></div>';
  all.forEach(function(it){
    var sn='';sections.forEach(function(x){if(x.id===it.sec)sn=' › '+x.name});
    h+='<div class="by" style="margin-top:10px">'+esc(it.mod)+' › '+esc(it.tab)+esc(sn)+(it.subj?' › '+esc(it.subj):'')+'</div>'+itemHtml(it)});
  return h+'</div>';
}
function msgHtml(m,mine){
  var can=m.id&&(isAdmin||m.from==='student');
  return '<div class="m'+(mine?' me':'')+'" dir="auto"><small>'+(m.from==='team'?'Team':'Student')+'</small>'+esc(m.text)+(can?'<button type="button" class="mdel" data-a="delmsg" data-id="'+esc(m.id)+'" aria-label="Delete message">Delete</button>':'')+'</div>'}
function dmHtml(){
  var h='<h1>Direct Messages</h1>';
  if(('Notification' in window)&&Notification.permission==='default')h+='<div class="row"><button class="ghost" data-a="alerts">🔔 Turn on alerts for new messages</button></div>';
  if(!db)return h+'<p class="sub">'+(failed?'Could not connect.':'Connecting…')+'</p>';
  if(!isAdmin){
    h+='<p class="sub">Write to the team. Replies appear here under "Team".</p><div class="panel"><div class="msgs" id="thread">';
    if(!msgs.length)h+='<div class="empty"><b>No messages yet</b><span>Send your first message below.</span></div>';
    msgs.forEach(function(m){h+=msgHtml(m,m.from!=='team')});
    return h+'</div><form id="dmf"><textarea id="dmt" placeholder="Your message" dir="auto" required></textarea><button class="add" type="submit">Send</button><div class="by" id="msg" role="status"></div></form></div>';
  }
  h+='<p class="sub">Replies go out as "Team". The student never sees who answered.</p><div class="panel"><h2 style="margin-top:0">Inbox</h2>';
  if(!threads.length)h+='<div class="empty"><b>No messages yet</b><span>Student messages will appear here.</span></div>';
  threads.forEach(function(t){
    h+='<button class="thr" data-a="thr" data-id="'+esc(t.id)+'" aria-pressed="'+(state.dmId===t.id)+'"><div style="min-width:0"><b>'+esc(t.u?'@'+t.u:(t.n||'Student'))+'</b>'+(t.n&&t.u?' <span>'+esc(t.n)+'</span>':'')+'<br><span dir="auto">'+esc((t.last||'').slice(0,80))+'</span></div>'+(t.lastFrom==='student'?'<span class="dot">New</span>':'')+'</button>'});
  h+='</div>';
  if(state.dmId){
    h+='<div class="panel"><h2 style="margin-top:0">'+esc((function(){var t=threads.filter(function(x){return x.id===state.dmId})[0];return t&&t.u?'@'+t.u:(names[state.dmId]||'Student')})())+'</h2><div class="msgs" id="thread">';
    msgs.forEach(function(m){h+=msgHtml(m,m.from==='team')});
    h+='</div><div class="row"><button type="button" class="ghost" data-a="delthread">Delete whole conversation</button></div><form id="dmf"><textarea id="dmt" placeholder="Reply as Team" dir="auto" required></textarea><button class="add" type="submit">Reply as Team</button><div class="by" id="msg" role="status"></div></form></div>';
  }
  return h;
}
function moduleHtml(){
  var h='<div class="head"><div><h1>'+esc(state.mod)+'</h1><p class="sub">Study tools and materials in this module</p></div><button class="home-btn" data-a="open" data-id="home">Home</button></div>';
  h+=contCard();
  h+=certCard();
  h+='<input id="hs" class="hsearch" type="search" placeholder="Search all questions, cards and notes" dir="auto" value="'+esc(sq)+'"><div id="sres">'+searchHtml(sq)+'</div>';
  h+='<h2>Study tabs</h2><div class="pills">';
  STUDY.forEach(function(t){h+='<button class="pill" data-a="tab" data-id="'+t+'" aria-pressed="'+(state.tab===t)+'">'+I.doc+t+'</button>'});
  var lec=isLec(state.mod),sl=subjList(state.mod);
  h+='</div><h2>'+(lec?'Lectures':'Subjects')+'</h2><div class="pills">';
  sl.forEach(function(s){h+='<button class="pill sub-pill" data-a="subj" data-id="'+esc(s)+'" aria-pressed="'+(state.subj===s)+'">'+esc(s)+'</button>'});
  h+='</div>';
  if(lec&&!sl.length)h+='<p class="sub" style="margin-top:8px">No lectures yet.'+(isAdmin?' Add the first one below.':'')+'</p>';
  if(lec&&isAdmin){
    h+='<form id="lf" class="inline"><input id="ln" placeholder="New lecture name" maxlength="60" dir="auto" required><button class="add sm" type="submit">＋ Lecture</button></form>';
    if(state.subj)h+='<div class="row"><button class="ghost" data-a="dellec" data-id="'+esc(state.subj)+'">Delete this lecture tab</button></div>';
  }
  if(!state.tab)return h+'<div class="panel"><div class="empty"><div class="ic">'+I.doc+'</div><b>Choose a study tab</b><span>Pick a tab above to open its quizzes, cards and notes.</span></div></div>'+drivePanel();
  if(state.tab==='Glossary')return h+glossaryHtml();
  var secs=secsFor(state.mod,state.tab);
  h+='<div class="panel"><h2 style="margin-top:0">'+esc(state.tab)+(state.subj?' · '+esc(state.subj):'')+'</h2>';
  h+='<div class="pills"><button class="pill sub-pill" data-a="sec" data-id="" aria-pressed="'+(state.sec==='')+'">General</button>';
  secs.forEach(function(x){h+='<button class="pill sub-pill" data-a="sec" data-id="'+esc(x.id)+'" aria-pressed="'+(state.sec===x.id)+'">'+esc(x.name)+'</button>'});
  h+='</div>';
  if(isAdmin){
    h+='<form id="sf" class="inline"><input id="sn" placeholder="New inner tab name" maxlength="60" dir="auto" required><button class="add sm" type="submit">＋ Inner tab</button></form>';
    h+='<div class="row"><button class="ghost" data-a="addhere">Add content here</button>'+(state.sec?'<button class="ghost" data-a="delsec" data-id="'+esc(state.sec)+'">Delete this inner tab</button>':'')+'</div>';
  }
  var list=cur();
  if(!loaded)h+='<div class="empty"><span>Loading shared material…</span></div>';
  else if(!list.length)h+='<div class="empty"><b>Nothing here yet</b><span>New quizzes, cards and notes will appear here.</span></div>';
  list.forEach(function(it){h+=itemHtml(it)});
  return h+'</div>';
}
/* ---------- offline ---------- */
var OFC='mediverse-files';
var ofKeys={},ofBytes=0,ofBusy='';
function lsGet(k){try{var s=localStorage.getItem('mv_'+k);return s?JSON.parse(s):null}catch(e){return null}}
function lsSet(k,v){try{localStorage.setItem('mv_'+k,JSON.stringify(v))}catch(e){}}
function canCache(){return typeof caches!=='undefined'&&!!caches}
function offNow(){return navigator.onLine===false}
function offBanner(){
  var b=document.getElementById('offl');
  if(!b)return;
  var w=document.querySelector('.wrap');
  if(offNow()){
    b.textContent='You are offline. Showing the last saved copy, and files you saved offline still open.';
    b.hidden=false;
    if(w)w.style.paddingBottom='104px';
  }else if(w&&w.style.paddingBottom)w.style.paddingBottom='';
}
function ofRefresh(){
  if(!canCache())return;
  caches.open(OFC).then(function(c){return c.keys()}).then(function(ks){
    ofKeys={};ks.forEach(function(r){ofKeys[r.url]=1});softRender();
  }).catch(function(){});
  if(navigator.storage&&navigator.storage.estimate)navigator.storage.estimate().then(function(e){ofBytes=(e&&e.usage)||0;softRender()}).catch(function(){});
}
function ofSave(u){
  if(!canCache()){alert('This browser cannot keep files offline. Use Download instead.');return}
  if(!u||ofBusy)return;
  ofBusy=u;render();
  fetch(u,{mode:'cors'}).then(function(res){
    if(!res||!res.ok)throw new Error('The file could not be downloaded'+(res?' ('+res.status+')':'')+'. Use Download instead.');
    var len=+(res.headers.get('Content-Length')||0);
    var est=(navigator.storage&&navigator.storage.estimate)?navigator.storage.estimate():Promise.resolve(null);
    return est.catch(function(){return null}).then(function(e){
      var free=e&&e.quota?(e.quota-(e.usage||0)):0;
      if(len>200*1048576)throw new Error('This file is '+fmt(len)+'. That is too big to keep on the phone, use Download instead.');
      if(free&&len&&len>free*0.85)throw new Error('Only about '+fmt(free)+' is free for the site on this device. Use Download instead.');
      return caches.open(OFC).then(function(c){return c.put(new Request(u),res)});
    });
  }).then(function(){
    ofBusy='';ofRefresh();render();
  }).catch(function(err){
    ofBusy='';render();
    alert((err&&err.message)||'Could not save this file offline. Use Download instead.');
  });
}
function ofDel(u){
  if(!canCache())return;
  caches.open(OFC).then(function(c){return c.delete(new Request(u))}).then(function(){ofRefresh();render()}).catch(function(){});
}
function ofClear(){
  if(!canCache())return;
  caches.delete(OFC).then(function(){ofRefresh();render()}).catch(function(){});
}
function ofBtn(u){
  if(!u||!canCache())return '';
  if(ofKeys[u])return '<button class="ghost" data-a="ofdel" data-u="'+esc(u)+'">Remove offline copy</button>';
  if(ofBusy===u)return '<button class="ghost" disabled style="opacity:.6">Saving&hellip;</button>';
  return '<button class="ghost" data-a="ofsave" data-u="'+esc(u)+'">Save offline</button>';
}
function offlinePanel(){
  var n=Object.keys(ofKeys).length;
  var h='<div class="panel"><h2 style="margin-top:0">Offline</h2><div class="by">'+(n?(n===1?'1 file':n+' files')+' saved on this device':'No files saved on this device yet')+(ofBytes?' &middot; about '+fmt(ofBytes)+' used by the site':'')+(offNow()?' &middot; you are offline now':'')+'</div>';
  h+='<div class="hint" style="margin-top:8px">The site opens without internet once you have visited it. Press "Save offline" on any file (the book, the portfolio) to keep a copy on this device, and remove it from here.</div>';
  if(n)h+='<div class="row"><button class="ghost" data-a="ofclear">Remove all saved files</button></div>';
  return h+'</div>';
}
/* ---------- notes (typed and handwritten) ---------- */
function ndBlank(keep){
  var c=keep?keep.color:'#1a1b2e',s=keep?keep.size:8;
  return {id:null,title:'',kind:'text',body:'',strokes:[],color:c,size:s,eraser:false,at:Date.now()};
}
function ndCopy(n,keep){
  return {id:n.id,title:n.title||'',kind:n.kind||'text',body:n.body||'',strokes:JSON.parse(JSON.stringify(n.strokes||[])),color:(keep&&keep.color)||'#1a1b2e',size:(keep&&keep.size)||8,eraser:false,at:n.at||Date.now()};
}
function ndNew(){ndFlush();nd=ndBlank(nd);render()}
function ndOpen(id){
  var n=(ex.nn||[]).filter(function(x){return x.id===id})[0];
  if(!n)return;
  ndFlush();nd=ndCopy(n,nd);render();
}
function ndSync(){
  if(!nd)return;
  var ti=document.getElementById('ntitle');if(ti)nd.title=ti.value;
  var bo=document.getElementById('nbody');if(bo)nd.body=bo.value;
}
function ndSave(silent){
  if(!exReady||!nd)return false;
  ndSync();
  var body=String(nd.body||'').slice(0,20000),st=nd.strokes||[];
  if(!body.trim()&&!st.length){if(!silent)setMsg('Write or draw something first.');return false}
  var id=nd.id||('n'+Date.now().toString(36));
  var rec={id:id,title:(String(nd.title||'').trim()||'Note '+fmtAt(Date.now())).slice(0,80),at:nd.at||Date.now(),kind:nd.kind||'text',body:body};
  if(st.length)rec.strokes=st;
  var arr=(ex.nn||[]).slice(),i=-1;
  for(var k=0;k<arr.length;k++)if(arr[k].id===id){i=k;break}
  if(i>=0)arr[i]=rec;else arr.unshift(rec);
  var probe=Object.assign({},ex,{nn:arr});
  if(JSON.stringify(probe).length>700000){if(!silent)setMsg('Your notes are full. Delete an old note, then save this one.');return false}
  ex.nn=arr;nd.id=id;nd.at=rec.at;
  saveEx();
  if(!silent)render();
  return true;
}
function ndFlush(){
  if(!nd||!exReady)return;
  if(!String(nd.body||'').trim()&&!(nd.strokes||[]).length)return;
  ndSave(true);
}
function ndDel(id){
  if(!ex.nn)return;
  ex.nn=ex.nn.filter(function(x){return x.id!==id});
  if(nd&&nd.id===id)nd=null;
  saveEx();render();
}
function ndStroke(g,st){
  var p=st.p||[];if(!p.length)return;
  g.save();
  g.globalCompositeOperation=st.e?'destination-out':'source-over';
  g.strokeStyle=st.c||'#1a1b2e';g.fillStyle=st.c||'#1a1b2e';
  g.lineWidth=st.w||8;g.lineCap='round';g.lineJoin='round';
  if(p.length<4){g.beginPath();g.arc(p[0],p[1],(st.w||8)/2,0,6.2832);g.fill()}
  else{g.beginPath();g.moveTo(p[0],p[1]);for(var i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.stroke()}
  g.restore();
}
function ndPaint(){
  var c=document.getElementById('ncanv');
  if(!c||!nd)return;
  var g=c.getContext('2d');
  g.clearRect(0,0,c.width,c.height);
  (nd.strokes||[]).forEach(function(st){ndStroke(g,st)});
}
function ndPt(e,c){
  var r=c.getBoundingClientRect();
  return[(e.clientX-r.left)*(c.width/(r.width||1)),(e.clientY-r.top)*(c.height/(r.height||1))];
}
function ndEditor(){
  var h='<div class="panel"><h2 style="margin-top:0">'+(nd.id?'Editing note':'New note')+'</h2>';
  h+='<input id="ntitle" placeholder="Note title" maxlength="80" dir="auto" value="'+esc(nd.title)+'">';
  h+='<div class="pills" style="margin-top:8px"><button class="pill sub-pill" data-a="nkind" data-v="text" aria-pressed="'+(nd.kind==='text')+'">'+I.doc+'Text</button><button class="pill sub-pill" data-a="nkind" data-v="draw" aria-pressed="'+(nd.kind==='draw')+'">'+I.pen+'Handwriting</button></div>';
  if(nd.kind==='text'){
    h+='<textarea id="nbody" dir="auto" placeholder="Write your note here" maxlength="20000" style="min-height:190px;margin-top:8px">'+esc(nd.body)+'</textarea>';
  }else{
    var cols=[['#1a1b2e','Black'],['#2b4fd8','Blue'],['#c0392b','Red'],['#1f8a5b','Green']];
    h+='<div class="row" style="align-items:center;gap:8px;margin-top:10px">'+cols.map(function(c){
      return '<button data-a="ncol" data-v="'+c[0]+'" aria-label="'+c[1]+' pen" aria-pressed="'+(nd.color===c[0])+'" style="width:30px;height:30px;padding:0;border-radius:50%;border:2px solid '+(nd.color===c[0]?'var(--accent)':'var(--line)')+';background:'+c[0]+'"></button>';
    }).join('')+'</div>';
    h+='<div class="row" style="margin-top:8px"><button class="pill sub-pill" data-a="nsize" data-v="5" aria-pressed="'+(nd.size===5)+'">Thin</button><button class="pill sub-pill" data-a="nsize" data-v="10" aria-pressed="'+(nd.size===10)+'">Medium</button><button class="pill sub-pill" data-a="nsize" data-v="18" aria-pressed="'+(nd.size===18)+'">Thick</button><button class="pill sub-pill" data-a="nerase" aria-pressed="'+!!nd.eraser+'">Eraser</button><button class="ghost" data-a="nundo">Undo</button><button class="ghost" data-a="nclear">Clear</button></div>';
    h+='<canvas id="ncanv" width="900" height="1200" style="width:100%;height:auto;display:block;margin-top:10px;border:1px solid var(--line);border-radius:12px;background:#fff;touch-action:none;-webkit-user-select:none;user-select:none"></canvas>';
    h+='<div class="hint" style="margin-top:8px">Draw with your finger or a stylus. Eraser, Undo and Clear work on the whole page.</div>';
  }
  h+='<div class="row"><button class="add" data-a="nsave">Save note</button>'+(nd.id?'<button class="del" data-a="ndel" data-id="'+esc(nd.id)+'">Delete</button>':'')+'<button class="ghost" data-a="nclose">Close</button></div><div class="by" id="msg" role="status"></div></div>';
  return h;
}
function notesHtml(){
  var h='<div class="head"><div><h1>Notes</h1><p class="sub">Your own notes, typed or handwritten. Only you can see them.</p></div><button class="home-btn" data-a="open" data-id="home">Home</button></div>';
  if(!exReady)return h+'<div class="panel"><div class="empty"><span>Loading your notes&hellip;</span></div></div>';
  if(exFail)h+='<div class="hint" style="color:#c0392b">Your notes could not be saved to the server. Check the Firestore rules for data/users.</div>';
  h+='<div class="row"><button class="add" data-a="nnew">+ New note</button><button class="ghost" data-a="nexport">Export all to PDF</button></div>';
  if(nd)h+=ndEditor();
  var list=(ex.nn||[]).slice().sort(function(a,b){return (b.at||0)-(a.at||0)});
  h+='<div class="panel"><h2 style="margin-top:0">Saved notes'+(list.length?' <span class="lvl">'+list.length+'</span>':'')+'</h2>';
  if(!list.length)h+='<div class="empty"><b>No notes yet</b><span>Press New note to write or draw one.</span></div>';
  list.forEach(function(n){
    h+='<div class="item"><div style="min-width:0"><h3 dir="auto">'+esc(n.title||'Untitled')+'</h3><p>'+esc(fmtAt(n.at))+' &middot; '+(n.kind==='draw'?'Handwritten':'Text')+(n.strokes&&n.strokes.length?' &middot; '+n.strokes.length+' stroke'+(n.strokes.length===1?'':'s'):'')+'</p></div><div style="display:flex;gap:4px;align-items:flex-start;flex:none"><button class="add sm" data-a="nopen" data-id="'+esc(n.id)+'">'+(nd&&nd.id===n.id?'Editing':'Open')+'</button><button class="del" data-a="ndel" data-id="'+esc(n.id)+'">Delete</button></div></div>';
  });
  return h+'</div>';
}

/* ---------- download a file to the device ---------- */
function absUrl(u){try{return new URL(u,location.href).href}catch(e){return String(u||'')}}
function sameOrigin(u){try{return new URL(u,location.href).origin===location.origin}catch(e){return false}}
function dlName(it){
  var n=String((it&&it.fileName)||'');
  if(!n){try{n=decodeURIComponent(absUrl((it&&it.url)||'').split('?')[0].split('/').pop()||'file')}catch(e){n='file'}}
  return n.replace(/[^\w.\-]+/g,'_')||'file';
}
function dlUrl(u){
  var s=absUrl(u);
  try{
    var x=new URL(s);
    if(/(^|\.)res\.cloudinary\.com$/.test(x.hostname)&&x.pathname.indexOf('/fl_attachment')<0){
      x.pathname=x.pathname.replace(/\/(image|raw|video)\/upload\//,'/$1/upload/fl_attachment/');
      return x.href;
    }
  }catch(e){}
  return s;
}
function dlBtn(it,u){
  if(!u)return '';
  if(isPdf(it)&&!isAdmin)return '<button class="ghost" data-a="pdl" data-id="'+esc(it.id)+'" data-u="'+esc(u)+'">Download</button>';
  var same=sameOrigin(u),href=same?absUrl(u):dlUrl(u),nm=dlName(it);
  return '<a class="ghost" href="'+esc(href)+'"'+(same?' download="'+esc(nm)+'"':' target="_blank" rel="noopener"')+' style="text-decoration:none;display:inline-flex;align-items:center">Download</a>';
}
/* ---------- announcements ---------- */
function annSeen(a){return !!(ex.ann&&a&&ex.ann[a.id])}
function unreadAnn(){if(isAdmin)return 0;return anns.filter(function(a){return !annSeen(a)}).length}
function annSorted(){var o=anns.slice().sort(function(a,b){return (b.at||0)-(a.at||0)});return o.filter(function(a){return !!a.pinned}).concat(o.filter(function(a){return !a.pinned}))}
function annLink(u){return /^https?:\/\/\S+$/i.test(String(u||''))?String(u):''}
function annCard(a){
  var open=!!openAnn[a.id],u=annLink(a.link),nw=!isAdmin&&!annSeen(a);
  var h='<div class="card"><div class="qhead"><div style="min-width:0"><h3 dir="auto">'+esc(a.title)+'</h3><span class="by">'+esc(fmtAt(a.at))+(a.pinned?' &middot; Pinned':'')+(nw?' &middot; <b style="color:var(--accent)">New</b>':'')+'</span></div><div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end"><button class="'+(open?'ghost':'add sm')+'" data-a="ann" data-id="'+esc(a.id)+'">'+(open?'Close':'Read')+'</button>'+(isAdmin?'<button class="del" data-a="anndel" data-id="'+esc(a.id)+'">Delete</button>':'')+'</div></div>';
  if(open){
    h+='<p dir="auto" style="white-space:pre-wrap;margin:8px 0 0">'+esc(a.body)+'</p>';
    if(u)h+='<div class="row"><a class="add sm" href="'+esc(u)+'" target="_blank" rel="noopener" style="text-decoration:none;display:inline-block">Open link</a></div>';
  }
  return h+'</div>';
}
function annHtml(){
  var h='<div class="head"><div><h1>Announcements</h1><p class="sub">News and updates from the team.</p></div><button class="home-btn" data-a="open" data-id="home">Home</button></div>';
  if(isAdmin){
    h+='<div class="panel"><h2 style="margin-top:0">New announcement</h2><form id="af">'+
      '<input id="atitle" placeholder="Title" maxlength="140" dir="auto" required>'+
      '<textarea id="abody" placeholder="What do you want to tell the batch?" maxlength="5000" dir="auto" style="min-height:110px" required></textarea>'+
      '<input id="alink" type="url" placeholder="Link (optional) https://&hellip;" dir="ltr">'+
      '<label class="by" style="display:flex;gap:8px;align-items:center"><input id="apin" type="checkbox" style="width:auto"> Pin to the top</label>'+
      '<button class="add" id="aadd" type="submit">Post announcement</button><div class="by" id="msg" role="status"></div></form></div>';
  }
  if(!annsReady)h+='<div class="panel"><div class="empty"><span>'+(annsErr?'Could not load announcements.':'Loading announcements&hellip;')+'</span></div></div>';
  else{
    var list=annSorted();
    if(!list.length)h+='<div class="panel"><div class="empty"><div class="ic">'+I.bell+'</div><b>Nothing yet</b><span>'+(isAdmin?'Post the first announcement above.':'Announcements from the team will appear here.')+'</span></div></div>';
    else list.forEach(function(a){h+=annCard(a)});
  }
  return h;
}
function addAnn(){
  if(!db||!me)return;
  var t=((document.getElementById('atitle')||{}).value||'').trim();
  var b=((document.getElementById('abody')||{}).value||'').trim();
  var l=((document.getElementById('alink')||{}).value||'').trim();
  if(!t){setMsg('Write a title.');return}
  if(!b){setMsg('Write the announcement text.');return}
  if(l&&!/^https?:\/\/\S+$/i.test(l)){setMsg('The link must start with https://');return}
  var btn=document.getElementById('aadd');if(btn)btn.disabled=true;
  setMsg('Saving&hellip;');
  db.collection('announcements').add({title:t.slice(0,140),body:b.slice(0,5000),link:l,pinned:!!(document.getElementById('apin')||{}).checked,at:Date.now(),by:me})
   .then(function(){render();setMsg('Posted.');pushSend('ann',{title:t.slice(0,80),text:b.slice(0,100)})})
   .catch(function(){if(btn)btn.disabled=false;setMsg('Could not save. Check that the Firestore rules are published.')});
}
/* ---------- book with notes on the page ---------- */
function isPdf(it){
  if(!it)return false;
  var t=String(it.fileType||''),n=String(it.fileName||''),u=String(it.url||it.link||'');
  return t.indexOf('pdf')>=0||/\.pdf($|[?#])/i.test(n)||/\.pdf($|[?#])/i.test(u);
}
function bookUrl(it){
  var u=String((it&&it.url)||''),l=String((it&&it.link)||'');
  if(/^https?:\/\/\S+$/i.test(u))return u;
  if(/^https?:\/\/\S+$/i.test(l))return l;
  return '';
}
function bookNotes(it){var b=ex.book&&ex.book[it.id];return (b&&typeof b==='object')?b:{}}
function bookPages(it){return Object.keys(bookNotes(it)).filter(function(k){return /^\d+$/.test(k)}).sort(function(a,b){return a-b})}
function bookPage(it){var p=parseInt(bkPage[it.id],10);return p>0?p:1}
function bookSrc(it,p){var u=bookUrl(it);if(!u)return '';return u+(u.indexOf('#')<0?'#':'&')+'page='+p+'&zoom=page-width'}
function bookSave(it){
  if(!exReady)return;
  if(!ex.book)ex.book={};
  if(!ex.book[it.id])ex.book[it.id]={};
  var p=String(bookPage(it)),el=document.getElementById('bnote-'+it.id),v=el?String(el.value||'').trim():'';
  if(!v)delete ex.book[it.id][p];
  else ex.book[it.id][p]=v.slice(0,2000);
  if(!Object.keys(ex.book[it.id]).length)delete ex.book[it.id];
  saveEx();render();
}
function bookDelPage(it,p){
  if(!exReady||!ex.book||!ex.book[it.id])return;
  delete ex.book[it.id][String(p)];
  if(!Object.keys(ex.book[it.id]).length)delete ex.book[it.id];
  saveEx();render();
}
function bookHtml(it){
  var open=!!openBook[it.id],u=bookUrl(it),p=bookPage(it),nb=bookNotes(it),keys=bookPages(it),cur=nb[String(p)]||'';
  var h='<div class="card"><div class="qhead"><div style="min-width:0"><h3 dir="auto">'+esc(it.title)+'</h3>'+metaLine(it)+(keys.length?'<br><span class="by">'+keys.length+' page note'+(keys.length===1?'':'s')+'</span>':'')+'</div><div style="display:flex;gap:4px"><button class="add sm" data-a="book" data-id="'+esc(it.id)+'">'+(open?'Close':'Open book')+'</button>'+doneBtn(it.id)+delBtn(it.id,'item')+'</div></div>';
  if(!u)return h+'<p class="by" style="margin:8px 0 0">No file link on this item. Add it again as a PDF file or a direct https:// link that ends in .pdf.</p></div>';
  if(!open)return h+(it.text?'<p dir="auto" style="white-space:pre-wrap;margin:8px 0 0">'+esc(it.text)+'</p>':'')+'</div>';
  h+='<div class="row" style="align-items:center;margin-top:10px"><button class="ghost" data-a="bgo" data-id="'+esc(it.id)+'" data-o="-1" aria-label="Previous page">&lsaquo;</button><input id="bpg-'+esc(it.id)+'" type="number" min="1" max="5000" inputmode="numeric" value="'+p+'" aria-label="Page number" style="width:84px;flex:none;text-align:center"><button class="ghost" data-a="bgo" data-id="'+esc(it.id)+'" data-o="1" aria-label="Next page">&rsaquo;</button><button class="ghost" data-a="bjump" data-id="'+esc(it.id)+'">Go to page</button>'+pvBtn(it,p)+'<a class="ghost" href="'+esc(u)+'" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center">Open in a new tab</a>'+dlBtn(it,u)+ofBtn(u)+'</div>';
  if(keys.length)h+='<div class="pills" style="margin-top:8px">'+keys.map(function(k){return '<button class="pill sub-pill" data-a="bedit" data-id="'+esc(it.id)+'" data-p="'+esc(k)+'" aria-pressed="'+(String(p)===k)+'">p. '+esc(k)+'</button>'}).join('')+'</div>';
  h+='<iframe style="width:100%;height:65vh;min-height:300px;border:1px solid var(--line);border-radius:10px;margin-top:10px;background:var(--chip)" src="'+esc(bookSrc(it,p))+'" title="'+esc(it.title)+'" loading="lazy"></iframe>';
  h+='<div class="hint" style="margin-top:8px">If the book does not show here, tap "Open in a new tab". You can still write notes below.</div>';
  if(isAdmin)return h+'<div class="by" style="margin-top:8px">Notes are saved per student, so the admin account has no notes here.</div></div>';
  h+='<div style="margin-top:14px;border-top:1px solid var(--line);padding-top:12px"><h2 style="margin-top:0">My notes on this book'+(keys.length?' <span class="lvl">'+keys.length+'</span>':'')+'</h2>';
  if(!exReady)return h+'<div class="by">Loading your notes&hellip;</div></div></div>';
  h+='<div class="hint">Put the page number above, write the note, and it stays with that page. Only you can see these notes.</div>'+
    '<textarea id="bnote-'+esc(it.id)+'" dir="auto" maxlength="2000" placeholder="Note on page '+p+'" style="min-height:78px">'+esc(cur)+'</textarea>'+
    '<div class="row"><button class="add sm" data-a="bsave" data-id="'+esc(it.id)+'">'+(cur?'Update note':'Save note')+'</button>'+(cur?'<button class="ghost" data-a="bdelp" data-id="'+esc(it.id)+'" data-p="'+p+'">Delete note on page '+p+'</button>':'')+'</div>';
  if(keys.length){
    h+=keys.map(function(k){
      return '<div style="border-top:1px solid var(--line);padding-top:8px;margin-top:8px"><div class="by" style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>Page '+esc(k)+'</b><span style="display:flex;gap:4px"><button class="ghost" data-a="bedit" data-id="'+esc(it.id)+'" data-p="'+esc(k)+'">Edit</button><button class="del" data-a="bdelp" data-id="'+esc(it.id)+'" data-p="'+esc(k)+'">Delete</button></span></div><div dir="auto" style="white-space:pre-wrap;font-size:13px;margin-top:4px">'+esc(nb[k])+'</div></div>';
    }).join('');
  }else h+='<div class="by" style="margin-top:10px">No notes yet.</div>';
  return h+'</div></div>';
}
/* ---------- PDF viewer: read files inside the site ---------- */
var pv={open:false,it:null,url:'',page:1,zoom:1,doc:null,pages:0,lib:0},pvQ=[];
function pvCan(it){return !!(it&&isPdf(it)&&bookUrl(it))}
function pvBtn(it,pg){
  if(!pvCan(it))return '';
  return '<button class="add sm" data-a="pview" data-id="'+esc(it.id)+'" data-p="'+(pg||1)+'">View</button>';
}
function pvLib(cb){
  if(window.pdfjsLib){cb(null);return}
  pvQ.push(cb);
  if(pv.lib)return;
  pv.lib=1;
  var s=document.createElement('script');
  s.src='pdf.min.js';
  s.onload=function(){
    pv.lib=2;
    try{window.pdfjsLib.GlobalWorkerOptions.workerSrc='pdf.worker.min.js'}catch(e){}
    var q=pvQ;pvQ=[];q.forEach(function(f){f(null)});
  };
  s.onerror=function(){pv.lib=3;var q=pvQ;pvQ=[];q.forEach(function(f){f('failed')})};
  document.head.appendChild(s);
}
function pvErr(msg){
  var w=document.getElementById('pvw');
  if(!w)return;
  w.innerHTML='<div class="panel" style="margin:8px;max-width:520px"><div class="by" dir="auto">'+esc(msg)+'</div><div class="row" style="margin-top:10px"><a class="add sm" href="'+esc(absUrl(pv.url))+'" target="_blank" rel="noopener" style="text-decoration:none;display:inline-block">Open the file</a><a class="ghost" href="'+esc(dlUrl(pv.url))+'" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center">Download</a></div></div>';
  var st=document.getElementById('pvs');if(st)st.textContent='Not shown here';
}
function pvStart(){
  pvLib(function(fail){
    if(fail){pvErr('The viewer could not start, so this file cannot be shown here. Use Download or open it in a new tab.');return}
    if(!pv.open)return;
    try{
      window.pdfjsLib.getDocument({url:pv.url,isEvalSupported:false}).promise.then(function(doc){
        if(!pv.open)return;
        pv.doc=doc;pv.pages=doc.numPages||0;pvDraw();
      }).catch(function(){pvErr('This file could not be opened in the viewer. Use Download or open it in a new tab.')});
    }catch(e){pvErr('This file could not be opened in the viewer. Use Download or open it in a new tab.')}
  });
}
function pvGo(n){
  if(!pv.open)return;
  var p=parseInt(n,10);if(!(p>0))p=1;
  if(pv.pages&&p>pv.pages)p=pv.pages;
  pv.page=p;
  if(pv.it)contSet(pv.it,p);
  var i=document.getElementById('pvpg');if(i)i.value=p;
  pvDraw();
}
function pvDraw(){
  if(!pv.open||!pv.doc)return;
  var p=pv.page;if(p<1)p=1;if(pv.pages&&p>pv.pages)p=pv.pages;pv.page=p;
  var inp=document.getElementById('pvpg');if(inp&&String(inp.value)!==String(p))inp.value=p;
  pv.doc.getPage(p).then(function(pg){
    var wrap=document.getElementById('pvw'),cv=document.getElementById('pvc');
    if(!wrap||!cv)return;
    var base=pg.getViewport({scale:1});
    var avail=Math.max(240,(wrap.clientWidth||360)-18);
    var dpr=Math.min(window.devicePixelRatio||1,2);
    var vp=pg.getViewport({scale:(avail/base.width)*pv.zoom*dpr});
    cv.width=Math.round(vp.width);cv.height=Math.round(vp.height);
    cv.style.width=Math.round(vp.width/dpr)+'px';cv.style.height=Math.round(vp.height/dpr)+'px';
    pvWm();
    var ctx=cv.getContext('2d');
    ctx.save();ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);ctx.restore();
    pg.render({canvasContext:ctx,viewport:vp}).promise.then(function(){
      var st=document.getElementById('pvs');
      if(st)st.textContent='Page '+p+' of '+pv.pages+' · '+Math.round(pv.zoom*100)+'%';
    }).catch(function(){});
  }).catch(function(){pvErr('This page could not be shown. Use Download instead.')});
}
function pvClose(keep){
  var d=document.getElementById('pv');
  if(d&&d.parentNode)d.parentNode.removeChild(d);
  document.body.style.overflow='';
  if(!keep){pv.open=false;pv.it=null;pv.doc=null;pv.pages=0}
}
function pvOpen(it,pg){
  if(!pvCan(it))return;
  pvClose(true);
  pv.open=true;pv.it=it;pv.url=bookUrl(it);pv.page=Math.max(1,parseInt(pg,10)||1);pv.zoom=1;pv.doc=null;pv.pages=0;
  contSet(it,pv.page);
  var d=document.createElement('div');
  d.id='pv';d.setAttribute('role','dialog');d.setAttribute('aria-label','File viewer');
  d.style.cssText='position:fixed;inset:0;z-index:60;background:var(--bg);display:flex;flex-direction:column';
  d.innerHTML='<div style="display:flex;align-items:center;gap:8px;padding:10px 12px;padding-top:calc(10px + env(safe-area-inset-top,0px));background:var(--card);border-bottom:1px solid var(--line)">'+
      '<button class="ghost" data-pv="close" aria-label="Close viewer" style="flex:none">&#10005;</button>'+
      '<div style="min-width:0;flex:1"><div id="pvt" dir="auto" style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(it.title)+'</div><div class="by" id="pvs">Loading&hellip;</div></div>'+
      '<button class="ghost" data-pv="dl" style="flex:none">Download</button>'+
    '</div>'+
    '<div id="pvw" style="flex:1;overflow:auto;-webkit-overflow-scrolling:touch;background:var(--chip);padding:8px;display:flex;justify-content:center;align-items:flex-start">'+
      '<div id="pvwc" style="position:relative;display:inline-block;line-height:0">'+
        '<canvas id="pvc" style="max-width:100%;background:#fff;border-radius:4px;box-shadow:0 2px 10px rgba(20,30,60,.14)"></canvas>'+
        '<div id="pvwm" style="position:absolute;inset:0;overflow:hidden;pointer-events:none"></div>'+
      '</div>'+
    '</div>'+
    '<div style="display:flex;align-items:center;gap:6px;padding:8px 12px;padding-bottom:calc(8px + env(safe-area-inset-bottom,0px));background:var(--card);border-top:1px solid var(--line)">'+
      '<button class="ghost" data-pv="prev" aria-label="Previous page" style="flex:none">&lsaquo;</button>'+
      '<input id="pvpg" type="number" min="1" inputmode="numeric" aria-label="Page number" style="width:62px;flex:none;text-align:center;padding:8px">'+
      '<button class="ghost" data-pv="next" aria-label="Next page" style="flex:none">&rsaquo;</button>'+
      '<span style="flex:1"></span>'+
      '<button class="ghost" data-pv="zo" aria-label="Zoom out" style="flex:none">&minus;</button>'+
      '<button class="ghost" data-pv="zi" aria-label="Zoom in" style="flex:none">+</button>'+
      '<button class="ghost" data-pv="fit" aria-label="Fit width" style="flex:none">Fit</button>'+
    '</div>';
  document.body.appendChild(d);
  document.body.style.overflow='hidden';
  d.addEventListener('click',function(e){
    var b=e.target.closest('[data-pv]');
    if(!b)return;
    var k=b.dataset.pv;
    if(k==='close')pvClose();
    else if(k==='prev')pvGo(pv.page-1);
    else if(k==='next')pvGo(pv.page+1);
    else if(k==='zi'){pv.zoom=Math.min(4,Math.round((pv.zoom+0.25)*100)/100);pvDraw()}
    else if(k==='zo'){pv.zoom=Math.max(0.5,Math.round((pv.zoom-0.25)*100)/100);pvDraw()}
    else if(k==='fit'){pv.zoom=1;pvDraw()}
    else if(k==='dl')wmSave(pv.it,pv.url)
  });
  var pi=document.getElementById('pvpg');
  if(pi)pi.addEventListener('change',function(){pvGo(pi.value)});
  pvStart();
}
/* ---------- files from Google Drive ---------- */
var drive={},driveReady=false;
function driveFor(mod){return (drive&&drive[mod])||[]}
function driveTag(){return '<span class="lvl" style="background:var(--accent-soft);color:var(--accent);font-size:11px;vertical-align:middle">Drive</span>'}
function loadDrive(){
  fetch('drive-files.json',{cache:'no-store'}).then(function(r){
    if(!r||!r.ok)throw new Error('no manifest');
    return r.json();
  }).then(function(d){
    if(d&&d.modules){drive=d.modules;lsSet('drive',drive)}
    driveReady=true;softRender();
  }).catch(function(){driveReady=true});
}
function drivePanel(){
  var list=driveFor(state.mod);
  if(!list.length)return '';
  var h='<div class="panel"><h2 style="margin-top:0">From Google Drive <span class="lvl">'+list.length+'</span></h2><div class="by">These files sit in the module folder on Drive. New files show up after the next sync.</div>';
  list.forEach(function(f){
    var pdf=/pdf/i.test(f.mime||'')||/\.pdf($|\?)/i.test(f.name||'');
    h+='<div class="item"><div style="min-width:0"><h3 dir="auto">'+esc(f.name||'file')+' '+driveTag()+'</h3><p>'+(f.modified?esc(fmtAt(Date.parse(f.modified))):'')+(f.size?' &middot; '+fmt(f.size):'')+'</p></div><div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;flex:none">'+
      (pdf?'<button class="add sm" data-a="dview" data-id="'+esc(f.id)+'">View</button>':'')+
      '<a class="ghost" href="'+esc(f.download||f.view||'')+'" target="_blank" rel="noopener" style="text-decoration:none;display:inline-flex;align-items:center">Download</a></div></div>';
  });
  return h+'</div>';
}
/* ---------- first-run tour ---------- */
var tourStep=-1,tourInit=false;
var TOUR=[
  {t:'Your modules',b:'Open a module to see its tabs. Each tab holds that module\u2019s files, quizzes and notes.'},
  {t:'Read files here',b:'Tap View on any PDF to read it inside the app: zoom, page numbers, and a download button if you want the file.'},
  {t:'Your notes',b:'In Notes you can write or draw with your finger. They stay on your account, and you can export all of them to one PDF.'},
  {t:'Ask the team',b:'Direct Messages goes straight to the team. Announcements and polls show up on the home page.'}
];
function tourSeen(){return !!(ex&&ex.tour)||!!lsGet('tour')}
function tourDone(){
  tourStep=-1;
  lsSet('tour',1);
  if(exReady){if(!ex.tour)ex.tour=Date.now();saveEx()}
  render();
}
function tourHtml(){
  if(tourStep<0||tourStep>=TOUR.length)return '';
  var st=TOUR[tourStep],last=tourStep===TOUR.length-1;
  return '<div id="tour" style="position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:58;max-width:520px;margin:0 auto;background:var(--card);border:1px solid var(--accent);border-radius:16px;box-shadow:0 12px 36px rgba(20,30,60,.24);padding:14px">'+
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span class="by">'+(tourStep+1)+' of '+TOUR.length+'</span><button class="ghost" data-a="tskip">Skip</button></div>'+
    '<b style="display:block;margin-top:6px;font-size:16px">'+esc(st.t)+'</b>'+
    '<div dir="auto" style="margin-top:4px">'+esc(st.b)+'</div>'+
    '<div class="row" style="margin-top:12px"><button class="add sm" data-a="tnext">'+(last?'Got it':'Next')+'</button></div></div>';
}
/* ---------- completion: done ticks and the module certificate ---------- */
function isDone(id){return !!(ex&&ex.done&&ex.done[id])}
function doneBtn(id){
  if(!exReady)return '';
  var d=isDone(id);
  return '<button class="ghost" data-a="done" data-id="'+esc(id)+'" aria-pressed="'+(d?'true':'false')+'">'+(d?'&#10003; Done':'Mark done')+'</button>';
}
function toggleDone(id){
  if(!exReady)return;
  if(!ex.done)ex.done={};
  if(ex.done[id])delete ex.done[id];else ex.done[id]=Date.now();
  saveEx();render();
}
function moduleDone(mod){
  var list=(items||[]).filter(function(x){return x.mod===mod}),done=0;
  list.forEach(function(x){if(isDone(x.id))done++});
  return {total:list.length,done:done,finished:list.length>0&&done===list.length};
}
function moduleAvg(mod){
  var qz=(items||[]).filter(function(x){return x.mod===mod&&x.kind==='quiz'}),n=0,sum=0;
  qz.forEach(function(q){var sc=scores[q.id];if(sc&&sc.total){n++;sum+=sc.best/sc.total}});
  return n?Math.round(sum/n*100):null;
}
function certCard(){
  if(!exReady)return '';
  var d=moduleDone(state.mod);
  if(!d.total)return '';
  if(!d.finished){
    if(!d.done)return '';
    return '<div class="by" style="margin-top:10px">'+d.done+' of '+d.total+' marked done. Tick every item to unlock the certificate.</div>';
  }
  return '<div class="panel" style="margin-top:12px"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><div style="min-width:0"><b>Module finished</b><div class="by" style="margin-top:2px">All '+d.total+' items are marked done. Your certificate is ready.</div></div><button class="add sm" data-a="cert" style="flex:none">Certificate</button></div></div>';
}
function certCanvas(mod){
  var W=1400,H=990,cv=document.createElement('canvas'),g=cv.getContext('2d');
  cv.width=W;cv.height=H;
  g.fillStyle='#ffffff';g.fillRect(0,0,W,H);
  g.strokeStyle='#144071';g.lineWidth=10;g.strokeRect(34,34,W-68,H-68);
  g.strokeStyle='#c8a44a';g.lineWidth=3;g.strokeRect(56,56,W-112,H-112);
  g.textAlign='center';
  g.fillStyle='#144071';g.font='700 30px system-ui,-apple-system,"Segoe UI",sans-serif';
  g.fillText('MEDIVERSE',W/2,140);
  g.fillStyle='#6c6f86';g.font='400 19px system-ui,sans-serif';
  g.fillText('Certificate of completion',W/2,182);
  g.fillStyle='#1a1b2e';g.font='400 20px system-ui,sans-serif';
  g.fillText('This certifies that',W/2,290);
  var nm=String(authName||'').trim()||(username?'@'+username:'Student');
  g.fillStyle='#144071';g.font='700 54px system-ui,-apple-system,"Segoe UI",sans-serif';
  g.fillText(nm.slice(0,40),W/2,368);
  g.strokeStyle='#c8a44a';g.lineWidth=2;g.beginPath();g.moveTo(W/2-320,398);g.lineTo(W/2+320,398);g.stroke();
  g.fillStyle='#1a1b2e';g.font='400 20px system-ui,sans-serif';
  g.fillText('has finished every item in',W/2,452);
  g.fillStyle='#1a1b2e';g.font='700 40px system-ui,-apple-system,"Segoe UI",sans-serif';
  g.fillText(String(mod),W/2,516);
  var d=moduleDone(mod),avg=moduleAvg(mod);
  g.fillStyle='#6c6f86';g.font='400 19px system-ui,sans-serif';
  g.fillText(d.total+' items marked done'+(avg!==null?' · average quiz score '+avg+'%':''),W/2,574);
  var now=new Date();
  var mo=['January','February','March','April','May','June','July','August','September','October','November','December'][now.getMonth()];
  g.fillStyle='#1a1b2e';g.font='400 21px system-ui,sans-serif';
  g.fillText(now.getDate()+' '+mo+' '+now.getFullYear(),W/2,690);
  g.strokeStyle='#dcd8ee';g.lineWidth=1;g.beginPath();g.moveTo(W/2-180,730);g.lineTo(W/2+180,730);g.stroke();
  g.fillStyle='#6c6f86';g.font='400 15px system-ui,sans-serif';
  g.fillText('Date',W/2,758);
  g.fillStyle='#9a9cb8';g.font='400 14px system-ui,sans-serif';
  g.fillText('Mediverse · study platform',W/2,900);
  return cv;
}
function showCert(mod){
  var cv=certCanvas(mod),url=cv.toDataURL('image/png');
  var old=document.getElementById('cert');if(old)old.remove();
  var d=document.createElement('div');
  d.id='cert';
  d.style.cssText='position:fixed;inset:0;z-index:60;background:rgba(10,14,30,.72);display:flex;align-items:center;justify-content:center;padding:14px';
  d.innerHTML='<div style="max-width:560px;width:100%;background:var(--card);border-radius:16px;padding:12px"><img src="'+url+'" alt="Certificate" style="width:100%;display:block;border-radius:10px"><div class="row" style="margin-top:10px"><button class="add sm" data-cert="pdf">Save as PDF</button><button class="ghost" data-cert="close">Close</button></div></div>';
  document.body.appendChild(d);
  d.addEventListener('click',function(e){
    var b=e.target.closest('[data-cert]');if(!b)return;
    if(b.dataset.cert==='close'){d.remove();return}
    certPdf(mod,cv);
  });
}
function certPdf(mod,cv){
  plLoad(function(fail){
    if(fail){alert('The PDF maker could not load. Check your connection and try again.');return}
    var P=window.PDFLib;
    P.PDFDocument.create().then(function(doc){
      return doc.embedPng(cv.toDataURL('image/png')).then(function(img){
        var pg=doc.addPage([842,595]);
        var sc=Math.min((842-56)/img.width,(595-56)/img.height);
        var w=img.width*sc,h=img.height*sc;
        pg.drawImage(img,{x:(842-w)/2,y:(595-h)/2,width:w,height:h});
        return doc.save();
      });
    }).then(function(bytes){
      var blob=new Blob([bytes],{type:'application/pdf'});
      var url=URL.createObjectURL(blob);
      var a=document.createElement('a');
      a.href=url;a.download='mediverse-certificate-'+String(mod)+'.pdf';
      document.body.appendChild(a);a.click();
      setTimeout(function(){URL.revokeObjectURL(url);a.remove()},10000);
    }).catch(function(){alert('Could not build the PDF. Try again.')});
  });
}
/* ---------- continue where you left off ---------- */
function contGet(mod){return (ex&&ex.cont&&ex.cont[mod])||null}
function contSet(it,page){
  if(!exReady||!it||!it.mod)return;
  if(!ex.cont)ex.cont={};
  var cur=ex.cont[it.mod];
  ex.cont[it.mod]={id:it.id,tab:it.tab||'',subj:it.subj||'',page:(page>0?page:null),at:Date.now()};
  saveEx();
}
function contNewest(mod){
  var n=0;(items||[]).forEach(function(x){if(x.mod===mod&&(x.at||0)>n)n=x.at||0});
  return n;
}
function contItem(mod){
  var c=contGet(mod);
  if(!c||!c.id)return null;
  var it=(items||[]).filter(function(x){return x.id===c.id})[0];
  if(!it)return null;
  return {c:c,it:it};
}
function contCard(){
  if(!exReady||!state.mod)return '';
  var o=contItem(state.mod);
  if(!o)return '';
  var newestIt=null,na=-1;(items||[]).forEach(function(x){if(x.mod===state.mod&&(x.at||0)>na){na=x.at||0;newestIt=x}});
  if(newestIt&&newestIt.id===o.it.id)return '';
  var it=o.it,pg=o.c.page||1;
  var what=it.tab==='Book'&&isPdf(it)?('page '+pg):(isPdf(it)&&it.kind==='media'?('page '+pg):(it.tab||''));
  return '<div class="panel" style="margin-top:12px;border:1px solid var(--accent)"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><div style="min-width:0"><div class="by">Continue where you left off</div><b dir="auto" style="display:block;margin-top:2px">'+esc(it.title||'')+'</b><div class="by" style="margin-top:2px">'+esc(what)+' &middot; '+esc(fmtAt(o.c.at))+'</div></div><button class="add sm" data-a="cont" data-id="'+esc(it.id)+'" style="flex:none">Continue</button></div></div>';
}
/* ---------- exam countdown ---------- */
var exams=[],examsReady=false;
function exDay(str){
  var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str||''));
  if(!m)return null;
  var d=new Date(+m[1],+m[2]-1,+m[3],0,0,0,0);
  if(isNaN(d.getTime()))return null;
  return d;
}
function exDays(e){
  var d=exDay(e&&e.date);if(!d)return null;
  var t=new Date();t.setHours(0,0,0,0);
  return Math.round((d.getTime()-t.getTime())/864e5);
}
function exFuture(){
  return exams.filter(function(e){var n=exDays(e);return n!==null&&n>=0})
    .sort(function(a,b){return exDays(a)-exDays(b)});
}
function exLabel(e){return String((e&&e.label)||'Exam')}
function exWhen(n){
  if(n===0)return 'today';
  if(n===1)return 'tomorrow';
  return n+' days left';
}
function exFmt(e){
  var d=exDay(e&&e.date);if(!d)return '';
  var mo=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()];
  return d.getDate()+' '+mo+' '+d.getFullYear();
}
function examCard(){
  var list=exFuture(),h='';
  if(!list.length&&!isAdmin)return '';
  h+='<div class="panel" style="margin-top:12px"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><b>Exams</b>'+(list.length?'<span class="by">soonest first</span>':'')+'</div>';
  if(!list.length){
    h+='<div class="by" style="margin-top:6px">No exam dates yet.</div>';
  }else{
    var first=list[0],n=exDays(first);
    h+='<div style="margin-top:10px;padding:12px;border-radius:12px;background:var(--accent-soft)"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div style="min-width:0"><b dir="auto">'+esc(exLabel(first))+'</b><div class="by" style="color:var(--accent)">'+esc(exFmt(first))+'</div></div><div style="text-align:right;flex:none"><b style="font-size:20px;color:var(--accent)">'+(n===0?'Today':n)+'</b><div class="by" style="color:var(--accent)">'+(n===0?'':'day'+(n===1?'':'s'))+'</div></div></div></div>';
    if(list.length>1){
      h+='<div class="pills" style="margin-top:8px">'+list.slice(1).map(function(e){return '<span class="pill sub-pill" style="cursor:default">'+esc(exLabel(e))+' &middot; '+exDays(e)+'d</span>'}).join('')+'</div>';
    }
    if(isAdmin)h+='<div class="row" style="margin-top:8px">'+list.map(function(e){return '<button class="ghost" data-a="exdel" data-id="'+esc(e.id)+'">Delete '+esc(exLabel(e)).slice(0,18)+'</button>'}).join('')+'</div>';
  }
  if(isAdmin){
    h+='<form id="exf" style="margin-top:10px"><input id="exl" placeholder="Exam name (e.g. HIC midterm)" maxlength="60" dir="auto" required><input id="exd" type="date" required><div class="row"><button class="add sm" type="submit">Add exam date</button>'+(list.length?'':'<button class="ghost" type="button" data-a="exseed">Add the HIC dates</button>')+'</div></form>';
  }
  return h+'</div>';
}
function addExam(){
  if(!db||!me||!isAdmin)return;
  var l=String((document.getElementById('exl')||{}).value||'').trim();
  var d=String((document.getElementById('exd')||{}).value||'').trim();
  if(!l||!exDay(d)){alert('Write the exam name and pick a date.');return}
  db.collection('exams').add({label:l.slice(0,60),date:d,by:me,at:Date.now()})
    .then(function(){render()})
    .catch(function(){alert('Could not save. Check that the Firestore rules for exams are published.')});
}
function delExam(id){
  if(!db||!isAdmin)return;
  db.doc('exams/'+id).delete().then(function(){render()}).catch(function(){alert('Could not delete. Check the Firestore rules for exams.')});
}
function seedExams(){
  if(!db||!me||!isAdmin)return;
  var want=[{label:'HIC midterm',date:'2027-02-14'},{label:'HIC final',date:'2027-02-17'}];
  var have={};exams.forEach(function(e){have[String(e.label||'').toLowerCase()+'|'+String(e.date||'')]=1});
  var add=want.filter(function(w){return !have[w.label.toLowerCase()+'|'+w.date]});
  if(!add.length)return;
  add.reduce(function(chain,w){
    return chain.then(function(){
      return db.collection('exams').add({label:w.label,date:w.date,by:me,at:Date.now()}).catch(function(){});
    });
  },Promise.resolve()).then(function(){render()});
}
/* ---------- home screen ---------- */
function greetWord(){
  var hr=new Date().getHours();
  if(hr<5)return 'Good night';
  return hr<12?'Good morning':hr<17?'Good afternoon':hr<22?'Good evening':'Good night';
}
function firstName(){
  var n=String(authName||'').trim();
  if(!n)return username?'@'+username:'';
  return n.split(/\s+/)[0];
}
function homeProgress(){
  var p=progress(),parts=[],wsum=0,val=0;
  if(p.tq&&p.done){parts.push({v:Math.min(100,Math.round(p.done/p.tq*100)),w:0.4,t:p.done+' of '+p.tq+' quiz'+(p.tq===1?'':'zes')});}
  if(p.done){parts.push({v:p.acc,w:0.3,t:p.acc+'% accuracy'});}
  var sk=streak();
  if(exReady&&sk){parts.push({v:Math.min(100,Math.round(sk/7*100)),w:0.2,t:sk+' day'+(sk===1?'':'s')+' in a row'});}
  var cm=0,ct=0;(items||[]).forEach(function(it){if(it.kind==='cards'&&it.cards&&it.cards.length){ct+=it.cards.length;cm+=mastered(it)}});
  if(ct){parts.push({v:Math.round(cm/ct*100),w:0.1,t:cm+' of '+ct+' cards mastered'});}
  parts.forEach(function(x){val+=x.v*x.w;wsum+=x.w});
  return {pct:wsum?Math.max(0,Math.min(100,Math.round(val/wsum))):0,stats:parts.map(function(x){return x.t}).join(' · ')};
}
function profileHtml(){
  var perm=('Notification' in window)?Notification.permission:'unsupported';
  var tm=themeMode(),sil=isSilent();
  function seg(a,val,lab,on){return '<button class="pill" data-a="'+a+'" data-id="'+val+'" aria-pressed="'+on+'">'+lab+'</button>'}
  var ini=((username||authName||authEmail||'?').replace(/^@/,'').charAt(0)||'?').toUpperCase();
  var h='<div class="panel" style="margin-top:16px;display:flex;gap:14px;align-items:center"><div style="width:56px;height:56px;border-radius:50%;background:var(--accent);color:#fff;display:grid;place-items:center;font-size:24px;font-weight:700;flex:none">'+esc(ini)+'</div><div style="min-width:0"><h1 style="margin:0;font-size:20px" dir="auto">'+(username?'@'+esc(username):esc(authName||'Your profile'))+'</h1><div class="by" dir="ltr" style="overflow-wrap:anywhere">'+esc(authEmail||'')+'</div><span class="lvl">'+(isAdmin?'Admin':'Student')+'</span></div></div>';
  h+='<div class="panel"><h2 style="margin-top:0">Appearance</h2><div class="by" style="margin-bottom:8px">Choose how Mediverse looks on this device.</div><div style="display:flex;gap:8px;flex-wrap:wrap">'+seg('ptheme','auto','Automatic',tm==='auto')+seg('ptheme','light','Light',tm==='light')+seg('ptheme','dark','Dark',tm==='dark')+'</div></div>';
  var st=perm==='granted'?'On':perm==='denied'?'Blocked':perm==='default'?'Off':'Not supported on this browser';
  h+='<div class="panel"><h2 style="margin-top:0">Notifications</h2><div class="by">Status: <b>'+st+'</b>'+(perm==='granted'?' (even when the app is closed)':'')+'</div>';
  if(perm==='default')h+='<div class="row" style="margin-top:10px"><button class="add" data-a="alerts">🔔 Turn on alerts</button></div>';
  if(perm==='denied')h+='<div class="by" style="margin-top:8px">Alerts are blocked. Open your browser settings → Site settings → Notifications, allow this site, then reload.</div>';
  h+='<div class="by" style="margin:12px 0 8px">Sound and vibration on this device:</div><div style="display:flex;gap:8px;flex-wrap:wrap">'+seg('psilent','0','🔔 With sound',!sil)+seg('psilent','1','🔕 Silent',sil)+'</div></div>';
  if(!isAdmin){var p=progress(),hp=homeProgress();
    h+='<div class="panel"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><h2 style="margin:0">My progress</h2><b style="color:var(--accent);font-size:19px">'+hp.pct+'%</b></div><div class="pbar" style="margin-top:8px"><i style="width:'+hp.pct+'%"></i></div><div class="by" style="margin-top:8px">'+(hp.stats||'Finish a quiz or a flashcard round to start your progress.')+'</div><div class="by" style="margin-top:6px">Level: <b>'+esc(p.lvl)+'</b> · Quizzes done '+p.done+' / '+p.tq+' · accuracy '+p.acc+'%'+(exReady?' · Streak '+streak()+' day'+(streak()===1?'':'s'):'')+'</div></div>';
  }
  h+='<div class="panel" style="display:grid;gap:10px"><button class="ghost" id="who">✏️ Change username</button><button class="add" id="signout" style="justify-self:stretch">Sign out</button></div>';
  return h;
}
function homeHtml(){
  var g=firstName(),p=homeProgress();
  var un=unreadAnn(),pu=pollsToVote(),dmn=unreadList().length;
  var sub=pu?(pu===1?'1 poll is open for you':pu+' polls are open for you'):(un?(un===1?'1 new announcement':un+' new announcements'):'Everything is up to date.');
  var h='<div style="margin:16px 2px 2px"><h1 style="margin:0;font-size:22px">'+esc(greetWord())+(g?', '+esc(g):'')+'</h1><p class="sub" style="margin:4px 0 0">'+esc(sub)+'</p></div>';
  h+='<div class="panel" style="margin-top:12px"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><b>Your progress</b><b style="color:var(--accent);font-size:19px">'+p.pct+'%</b></div><div class="pbar" style="margin-top:8px"><i style="width:'+p.pct+'%"></i></div><div class="by" style="margin-top:8px">'+(p.stats||'Finish a quiz or a flashcard round to start your progress.')+'</div></div>';
  h+='<button class="dm" data-a="open" data-id="dm" style="margin-top:12px">'+I.chat+'<div><b>Direct Messages'+(dmn?' <span class="bdg">'+dmn+' new</span>':'')+'</b><span>Message the team</span></div></button>';
  h+=examCard();
  h+='<div class="row" style="margin-top:10px">'+(!isAdmin?'<button class="ghost" data-a="open" data-id="mist">Mistakes'+(misCount()?' ('+misCount()+')':'')+'</button>':'')+'<button class="ghost" data-a="open" data-id="polls">Polls'+(pu?' ('+pu+')':'')+'</button><button class="ghost" data-a="open" data-id="ann">Announcements'+(un?' ('+un+')':'')+'</button>'+(isAdmin?'<button class="ghost" data-a="tshow">Show tour</button>':'')+'</div>';
  h+='<h2 style="margin-top:18px">Modules</h2><input id="hs" class="hsearch" type="search" placeholder="Search all questions, cards and notes" dir="auto" value="'+esc(sq)+'"><div id="sres">'+searchHtml(sq)+'</div><div class="grid">';
  MODULES.forEach(function(m){var n=count(m);
    h+='<button class="mod" data-a="open" data-id="'+m+'"><div class="t">'+m+I.doc+'</div><div class="n">'+(!loaded?(failed?'Not connected':'Loading…'):(n?n+(n===1?' item':' items'):'No items yet'))+'</div></button>'});
  h+='</div>'+offlinePanel();
  return h;
}
/* ---------- export all notes into one PDF ---------- */
function isAr(t){return /[\u0600-\u06FF]/.test(t)}
function wrapLines(g,text,maxW){
  var out=[],paras=String(text||'').split(/\n/);
  paras.forEach(function(par){
    var words=par.split(/\s+/),line='';
    words.forEach(function(w){
      var t=line?line+' '+w:w;
      if(g.measureText(t).width>maxW&&line){out.push(line);line=w}
      else line=t;
    });
    out.push(line);
  });
  return out;
}
function noteCanvas(n){
  var W=900,PAD=56,cv=document.createElement('canvas'),g=cv.getContext('2d');
  var head=140,foot=54;
  var body='';
  if(n.kind!=='draw')body=String(n.body||'');
  g.font='400 21px system-ui,-apple-system,"Segoe UI",sans-serif';
  var lines=body?wrapLines(g,body,W-PAD*2):[];
  var lh=32;
  var bodyH=lines.length?lines.length*lh+18:0;
  var drawH=n.kind==='draw'?Math.min(1150,Math.max(420,W-2*PAD)):0;
  var H=head+Math.max(bodyH,drawH,120)+foot;
  cv.width=W;cv.height=Math.round(H);
  g=cv.getContext('2d');
  g.fillStyle='#ffffff';g.fillRect(0,0,W,cv.height);
  g.fillStyle='#144071';g.fillRect(0,0,W,72);
  g.fillStyle='#ffffff';g.font='700 26px system-ui,-apple-system,"Segoe UI",sans-serif';
  g.textAlign='left';g.textBaseline='alphabetic';
  g.fillText(String(n.title||'Untitled').slice(0,60),PAD,46);
  g.fillStyle='#1a1b2e';g.font='400 15px system-ui,-apple-system,"Segoe UI",sans-serif';
  g.fillText(fmtAt(n.at||Date.now())+' · '+(n.kind==='draw'?'Handwritten':'Text'),PAD,106);
  g.strokeStyle='#dcd8ee';g.beginPath();g.moveTo(PAD,head-18);g.lineTo(W-PAD,head-18);g.stroke();
  if(n.kind==='draw'){
    var st=n.strokes||[],minX=1e9,minY=1e9,maxX=-1e9,maxY=-1e9;
    st.forEach(function(s){var pts=s.p||[];for(var i=0;i<pts.length;i+=2){minX=Math.min(minX,pts[i]);maxX=Math.max(maxX,pts[i]);minY=Math.min(minY,pts[i+1]);maxY=Math.max(maxY,pts[i+1])}});
    if(minX<1e8){
      var bw=Math.max(1,maxX-minX),bh=Math.max(1,maxY-minY);
      var availW=W-PAD*2,availH=cv.height-head-foot;
      var sc=Math.min(availW/bw,availH/bh,1.6);
      var ox=PAD+((availW-bw*sc)/2)-minX*sc, oy=head+((availH-bh*sc)/2)-minY*sc;
      g.save();g.translate(ox,oy);g.scale(sc,sc);
      st.forEach(function(s){ndStroke(g,s)});
      g.restore();
    }else{
      g.fillStyle='#6c6f86';g.font='400 18px system-ui,sans-serif';g.fillText('(empty handwriting)',PAD,head+40);
    }
  }else{
    g.fillStyle='#1a1b2e';g.font='400 21px system-ui,-apple-system,"Segoe UI",sans-serif';
    var y=head+18;
    lines.forEach(function(ln){
      var ar=isAr(ln);
      g.direction=ar?'rtl':'ltr';
      g.textAlign=ar?'right':'left';
      g.fillText(ln,ar?W-PAD:PAD,y);
      y+=lh;
    });
    g.direction='ltr';g.textAlign='left';
  }
  g.fillStyle='#6c6f86';g.font='400 13px system-ui,sans-serif';g.textAlign='left';
  g.fillText('Mediverse · '+(wmText()||'')+' · '+fmtAt(Date.now()),PAD,cv.height-22);
  return cv;
}
function exportNotes(){
  var list=(ex.nn||[]).slice().sort(function(a,b){return (a.at||0)-(b.at||0)});
  if(!list.length){alert('You have no notes yet.');return}
  if(!exReady){alert('Your notes are still loading.');return}
  plLoad(function(fail){
    if(fail){alert('The PDF maker could not load. Check your connection and try again.');return}
    var P=window.PDFLib;
    P.PDFDocument.create().then(function(doc){
      var A4=[595.28,841.89],W=A4[0],H=A4[1],M=28;
      return list.reduce(function(chain,n){
        return chain.then(function(){
          var cv=noteCanvas(n);
          return new Promise(function(res){
            cv.toBlob(function(b){
              var fr=new FileReader();
              fr.onload=function(){
                var png=fr.result;
                doc.embedPng(png).then(function(img){
                  var pg=doc.addPage([W,H]);
                  var availW=W-M*2,availH=H-M*2;
                  var sc=Math.min(availW/img.width,availH/img.height);
                  var iw=img.width*sc,ih=img.height*sc;
                  pg.drawImage(img,{x:M+(availW-iw)/2,y:H-M-ih,width:iw,height:ih});
                  res();
                }).catch(function(){res()});
              };
              fr.readAsDataURL(b);
            },'image/png');
          });
        });
      },Promise.resolve()).then(function(){return doc.save()});
    }).then(function(bytes){
      var blob=new Blob([bytes],{type:'application/pdf'});
      var url=URL.createObjectURL(blob);
      var a=document.createElement('a');
      var d=new Date();
      a.href=url;
      a.download='mediverse-notes-'+d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+'.pdf';
      document.body.appendChild(a);a.click();
      setTimeout(function(){URL.revokeObjectURL(url);a.remove()},10000);
    }).catch(function(e){try{window.__exErr=String((e&&e.stack)||e)}catch(x){}alert('Could not build the PDF. Try again.')});
  });
}
/* ---------- glossary: terms per module ---------- */
var gloss=[],gReady=false,gq='',gEdit=null,gpop=null,gImp='',gBusy=false;
(function(){
  if(document.getElementById('glcss'))return;
  var st=document.createElement('style');st.id='glcss';
  st.textContent='.gl{color:var(--accent);border-bottom:1px dashed var(--accent);cursor:pointer}.gl:active{background:var(--accent-soft)}';
  document.head.appendChild(st);
})();
function glossFor(mod){return gloss.filter(function(t){return t.mod===mod})}
function glossById(id){var a=gloss.filter(function(t){return t.id===id});return a.length?a[0]:null}
function glossSorted(mod){
  var q=String(gq||'').toLowerCase();
  var o=glossFor(mod).slice().sort(function(a,b){var x=String(a.en||'').toLowerCase(),y=String(b.en||'').toLowerCase();return x<y?-1:x>y?1:0});
  if(!q)return o;
  return o.filter(function(t){return (String(t.en||'')+' '+String(t.ar||'')+' '+String(t.page||'')).toLowerCase().indexOf(q)>=0});
}
function glossRow(t){
  var h='<div class="item"><div style="min-width:0"><h3 dir="auto">'+esc(t.en||'')+'</h3><div dir="auto" style="margin-top:3px">'+esc(t.ar||'')+'</div>'+(t.page?'<div class="by" style="margin-top:3px">Book page '+esc(t.page)+'</div>':'')+'</div>';
  if(isAdmin)h+='<div style="display:flex;gap:4px;flex:none"><button class="ghost" data-a="gedit" data-id="'+esc(t.id)+'">Edit</button><button class="del" data-a="gdel" data-id="'+esc(t.id)+'">Delete</button></div>';
  return h+'</div>';
}
function glossListHtml(){
  var list=glossSorted(state.mod);
  if(!gReady)return '<div class="by">Loading terms&hellip;</div>';
  if(!list.length)return '<div class="by">'+(gq?'No term matches your search.':(isAdmin?'No terms yet. Add the first one above.':'No terms in this module yet.'))+'</div>';
  return list.map(glossRow).join('');
}
function glossaryHtml(){
  var e=gEdit?glossById(gEdit):null;
  var h='<div class="panel glpanel"><h2 style="margin-top:0">Glossary'+(gEdit?' &middot; editing':'')+'</h2>';
  h+='<div class="by">Terms in this module with a short explanation. Tap a highlighted word in a lecture or a note to see it here.</div>';
  h+='<input id="gq" type="search" placeholder="Search terms" dir="auto" value="'+esc(gq)+'" style="margin-top:10px">';
  h+='<div id="glist" style="margin-top:10px">'+glossListHtml()+'</div>';
  if(isAdmin)h+='<div class="row" style="margin-top:10px"><button class="ghost" data-a="gimport"'+(gBusy?' disabled style="opacity:.6"':'')+'>Add starter terms</button>'+(gImp?'<span class="by" id="gimp">'+esc(gImp)+'</span>':'')+'</div>';
  if(isAdmin){
    h+='<form id="gf" style="margin-top:14px;border-top:1px solid var(--line);padding-top:12px">'+
      '<input id="gen" placeholder="English term" maxlength="80" dir="ltr" required value="'+esc(e?e.en:'')+'">'+
      '<input id="gar" placeholder="الشرح بالعربي" maxlength="400" dir="rtl" required value="'+esc(e?e.ar:'')+'">'+
      '<input id="gpg" type="number" min="1" max="5000" inputmode="numeric" placeholder="Book page (optional)" value="'+esc(e&&e.page?e.page:'')+'">'+
      '<div class="row"><button class="add sm" type="submit">'+(e?'Save changes':'Add term')+'</button>'+(e?'<button class="ghost" type="button" data-a="gcancel">Cancel</button>':'')+'</div></form>';
  }
  return h+'</div>';
}
function addTerm(){
  if(!db||!me||!isAdmin)return;
  var en=String((document.getElementById('gen')||{}).value||'').trim();
  var ar=String((document.getElementById('gar')||{}).value||'').trim();
  var pg=parseInt((document.getElementById('gpg')||{}).value,10);
  if(!en||!ar){alert('Write the term and its explanation.');return}
  var d={mod:state.mod,en:en.slice(0,80),ar:ar.slice(0,400),page:pg>0?pg:null,by:me,at:Date.now()};
  var pr=gEdit?db.doc('glossary/'+gEdit).set(d):db.collection('glossary').add(d);
  pr.then(function(){gEdit=null;render()}).catch(function(){alert('Could not save. Check that the Firestore rules for glossary are published.')});
}
function importGloss(){
  if(!db||!isAdmin||gBusy)return;
  var mod=state.mod;
  gBusy=true;gImp='Reading the list…';render();
  fetch('glossary-hic.json').then(function(r){
    if(!r||!r.ok)throw new Error('file');
    return r.json();
  }).then(function(arr){
    if(!arr||!arr.length)throw new Error('empty');
    var have={};
    glossFor(mod).forEach(function(t){have[String(t.en||'').toLowerCase()]=1});
    var add=[];
    arr.forEach(function(t){
      if((t.mod||'HIC')!==mod)return;
      var en=String(t.en||'').trim(),ar=String(t.ar||'').trim();
      if(!en||!ar)return;
      var k=en.toLowerCase();
      if(have[k])return;
      have[k]=1;
      add.push({en:en.slice(0,80),ar:ar.slice(0,400),page:(+t.page||null)});
    });
    if(!add.length){gBusy=false;gImp='Already there';render();return null}
    var done=0,failed=0;
    return add.reduce(function(chain,t){
      return chain.then(function(){
        return db.collection('glossary').add({mod:mod,en:t.en,ar:t.ar,page:t.page,by:me,at:Date.now()})
          .then(function(){done++;if(done%10===0){gImp=done+' of '+add.length+' added…';render()}})
          .catch(function(){failed++});
      });
    },Promise.resolve()).then(function(){
      gBusy=false;
      gImp=done+' added'+(failed?' · '+failed+' could not be added':'');
      render();
    });
  }).catch(function(){
    gBusy=false;gImp='Could not read glossary-hic.json. Upload it next to app.js.';
    render();
  });
}
function delTerm(id){
  if(!db||!isAdmin)return;
  db.doc('glossary/'+id).delete().then(function(){render()}).catch(function(){alert('Could not delete. Check the Firestore rules for glossary.')});
}
function glossPopHtml(){
  if(!gpop)return '';
  var t=glossById(gpop);if(!t)return '';
  return '<div id="gpop" style="position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:55;max-width:520px;margin:0 auto;max-height:62vh;overflow:auto;background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:0 10px 34px rgba(20,30,60,.2);padding:12px 14px">'+
    '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><b dir="auto">'+esc(t.en||'')+'</b><button class="ghost" data-a="gclose" aria-label="Close">&#10005;</button></div>'+
    '<div dir="auto" style="margin-top:6px">'+esc(t.ar||'')+'</div>'+
    (t.page?'<div class="by" style="margin-top:6px">Book page '+esc(t.page)+'</div>':'')+'</div>';
}
function glossify(){
  if(!gloss.length)return;
  var view=document.getElementById('view');if(!view)return;
  var terms=gloss.filter(function(t){return t.en&&String(t.en).length>2});
  if(!terms.length)return;
  terms=terms.slice().sort(function(a,b){return String(b.en).length-String(a.en).length});
  var map={};terms.forEach(function(t){map[String(t.en).toLowerCase()]=t});
  var rx=new RegExp('\\b('+terms.map(function(t){return String(t.en).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}).join('|')+')\\b','gi');
  var w=document.createTreeWalker(view,NodeFilter.SHOW_TEXT,{acceptNode:function(n){
    var p=n.parentNode;if(!p)return NodeFilter.FILTER_REJECT;
    var tg=p.nodeName;
    if(tg==='BUTTON'||tg==='SCRIPT'||tg==='STYLE'||tg==='TEXTAREA'||tg==='INPUT'||tg==='OPTION'||tg==='CANVAS')return NodeFilter.FILTER_REJECT;
    if(p.closest&&(p.closest('.gl')||p.closest('#gpop')||p.closest('.glpanel')))return NodeFilter.FILTER_REJECT;
    return NodeFilter.FILTER_ACCEPT;
  }});
  var nodes=[],n;while((n=w.nextNode()))nodes.push(n);
  nodes.forEach(function(node){
    var str=node.nodeValue;if(!str||str.length<3)return;
    rx.lastIndex=0;if(!rx.test(str))return;
    rx.lastIndex=0;
    var frag=document.createDocumentFragment(),last=0,m;
    while((m=rx.exec(str))){
      if(m.index>last)frag.appendChild(document.createTextNode(str.slice(last,m.index)));
      var t=map[m[1].toLowerCase()];
      if(t){
        var sp=document.createElement('span');
        sp.className='gl';sp.setAttribute('data-a','gterm');sp.setAttribute('data-id',t.id);
        sp.setAttribute('role','button');sp.setAttribute('tabindex','0');
        sp.textContent=m[0];
        frag.appendChild(sp);
      }else frag.appendChild(document.createTextNode(m[0]));
      last=m.index+m[0].length;
    }
    if(last<str.length)frag.appendChild(document.createTextNode(str.slice(last)));
    node.parentNode.replaceChild(frag,node);
  });
}
/* ---------- watermark: the student's name on what they read and keep ---------- */
var plLib=0,plQ=[];
function wmText(){
  var n=String(authName||'').replace(/[^\x20-\x7E]/g,' ').replace(/\s+/g,' ').trim();
  var u=String(username||'').replace(/[^\x20-\x7E]/g,' ').replace(/\s+/g,' ').trim();
  var t=n||u||'Mediverse';
  if(n&&u&&n.toLowerCase().indexOf(u.toLowerCase())<0)t=n+' (@'+u+')';
  return t.slice(0,60);
}
function pvStatus(t){var s=document.getElementById('pvs');if(s)s.textContent=t}
function pvWm(){
  var w=document.getElementById('pvwm'),cv=document.getElementById('pvc');
  if(!w||!cv)return;
  var txt=wmText(),ww=cv.clientWidth||0,hh=cv.clientHeight||0;
  if(!ww||!hh){w.innerHTML='';return}
  var h='',stepY=Math.max(72,Math.round(hh/7)),stepX=Math.max(150,Math.round(ww*0.62));
  for(var y=-30;y<hh+60;y+=stepY){
    for(var x=-40;x<ww+60;x+=stepX){
      h+='<span style="position:absolute;left:'+x+'px;top:'+y+'px;transform:rotate(-24deg);transform-origin:left top;font:600 12px/1 var(--font);color:rgba(43,79,216,.14);white-space:nowrap">'+esc(txt)+'</span>';
    }
  }
  w.innerHTML=h;
}
function plLoad(cb){
  if(window.PDFLib){cb(null);return}
  plQ.push(cb);
  if(plLib)return;
  plLib=1;
  var s=document.createElement('script');
  s.src='pdf-lib.min.js';
  s.onload=function(){plLib=2;var q=plQ;plQ=[];q.forEach(function(f){f(null)})};
  s.onerror=function(){plLib=3;var q=plQ;plQ=[];q.forEach(function(f){f('failed')})};
  document.head.appendChild(s);
}
function plainDl(u,nm){
  var a=document.createElement('a');
  a.href=dlUrl(u);a.download=nm||'file.pdf';a.target='_blank';a.rel='noopener';
  document.body.appendChild(a);a.click();
  setTimeout(function(){a.remove()},3000);
}
function wmSave(it,u){
  var nm=dlName(it)||'file.pdf';
  if(!u||!isPdf(it)||isAdmin){plainDl(u,nm);return}
  pvStatus('Preparing your copy&hellip;');
  plLoad(function(fail){
    if(fail){pvStatus('');plainDl(u,nm);return}
    fetch(u,{mode:'cors'}).then(function(r){if(!r||!r.ok)throw new Error('fetch');return r.arrayBuffer()}).then(function(buf){
      return window.PDFLib.PDFDocument.load(buf,{ignoreEncryption:true}).then(function(doc){
        return doc.embedFont(window.PDFLib.StandardFonts.Helvetica).then(function(font){
          var t=wmText();
          doc.getPages().forEach(function(pg){
            var W=pg.getWidth(),H=pg.getHeight();
            var size=Math.max(9,Math.min(18,W/34));
            var dy=Math.max(52,Math.round(size*5.6)),dx=Math.max(150,Math.round(size*10.5));
            for(var y=H-46;y>10;y-=dy){
              for(var x=-30;x<W;x+=dx){
                pg.drawText(t,{x:x,y:y,size:size,font:font,color:window.PDFLib.rgb(0.24,0.35,0.62),opacity:0.12,rotate:window.PDFLib.degrees(24)});
              }
            }
          });
          return doc.save();
        });
      });
    }).then(function(bytes){
      var blob=new Blob([bytes],{type:'application/pdf'});
      var url=URL.createObjectURL(blob);
      var a=document.createElement('a');
      a.href=url;a.download=nm.replace(/\.pdf$/i,'')+'-mediverse.pdf';
      document.body.appendChild(a);a.click();
      setTimeout(function(){URL.revokeObjectURL(url);a.remove()},10000);
      pvStatus('Saved with your name on every page.');
    }).catch(function(){pvStatus('');plainDl(u,nm)});
  });
}
/* ---------- polls ---------- */
function pollOpen(p){return !(p.closesAt&&p.closesAt<=Date.now())}
function pollMyVote(p){return (p.votes&&me&&Array.isArray(p.votes[me]))?p.votes[me]:[]}
function pollVoters(p){var v=p.votes||{},n=0;for(var k in v){if(v[k]&&v[k].length)n++}return n}
function pollTally(p){var t={},v=p.votes||{};(p.opts||[]).forEach(function(o){t[o.id]=0});for(var k in v){(v[k]||[]).forEach(function(x){if(x in t)t[x]++})}return t}
function pollsToVote(){return polls.filter(function(p){return pollOpen(p)&&!pollMyVote(p).length}).length}
function pollsSorted(){var o=polls.slice().sort(function(a,b){return (b.at||0)-(a.at||0)});return o.filter(pollOpen).concat(o.filter(function(p){return !pollOpen(p)}))}
function pollWatch(){
  if(pollT){clearTimeout(pollT);pollT=null}
  if(state.mod!=='polls')return;
  var now=Date.now(),next=0;
  polls.forEach(function(p){if(p.closesAt&&p.closesAt>now&&(!next||p.closesAt<next))next=p.closesAt});
  if(next)pollT=setTimeout(function(){render()},Math.min(next-now+800,2147483000));
}
function pollWhen(p){
  if(!pollOpen(p))return 'Closed';
  if(!p.closesAt)return 'Open';
  var m=Math.round((p.closesAt-Date.now())/60000);
  if(m<60)return 'Closes in '+Math.max(1,m)+' min';
  var h=Math.round(m/60);
  if(h<48)return 'Closes in '+h+' h';
  return 'Closes '+fmtAt(p.closesAt);
}
function pollBars(p){
  var t=pollTally(p),nv=pollVoters(p),mine=pollMyVote(p);
  return (p.opts||[]).map(function(o){
    var c=t[o.id]||0,pct=nv?Math.round(c/nv*100):0,my=mine.indexOf(o.id)>=0;
    return '<div style="margin-top:9px"><div class="by" style="display:flex;justify-content:space-between;gap:8px" dir="auto"><span>'+(my?'&#10003; ':'')+esc(o.text)+'</span><span style="white-space:nowrap">'+c+' &middot; '+pct+'%</span></div><div class="pbar"><i style="width:'+pct+'%"></i></div></div>';
  }).join('');
}
function pollOpts(p,sel){
  var mine=pollMyVote(p),h='';
  if(p.multi){
    (p.opts||[]).forEach(function(o){
      var on=sel.indexOf(o.id)>=0;
      h+='<button class="opt" dir="auto" aria-pressed="'+(on?'true':'false')+'" data-a="psel" data-id="'+esc(p.id)+'" data-o="'+esc(o.id)+'"'+(on?' style="border-color:var(--accent);background:var(--accent-soft)"':'')+'>'+(on?'&#10003; ':'')+esc(o.text)+'</button>';
    });
    h+='<div class="row"><button class="add sm" data-a="pvote" data-id="'+esc(p.id)+'"'+(sel.length?'':' disabled style="opacity:.55"')+'>Vote</button><span class="by" style="align-self:center">Choose one or more, then press Vote</span></div>';
  }else{
    (p.opts||[]).forEach(function(o){
      var on=mine.indexOf(o.id)>=0;
      h+='<button class="opt" dir="auto" data-a="pvote" data-id="'+esc(p.id)+'" data-o="'+esc(o.id)+'"'+(on?' style="border-color:var(--accent);background:var(--accent-soft)"':'')+'>'+esc(o.text)+'</button>';
    });
  }
  return h;
}
function pollCard(p){
  var open=pollOpen(p),mine=pollMyVote(p),voted=mine.length>0,nv=pollVoters(p),form=open&&(!voted||pv[p.id]);
  var h='<div class="card"><div class="qhead"><div style="min-width:0"><h3 dir="auto">'+esc(p.q)+'</h3><span class="by">'+(nv?(nv===1?'1 vote':nv+' votes'):'No votes yet')+' &middot; '+(p.multi?'More than one allowed &middot; ':'')+pollWhen(p)+'</span></div>';
  if(isAdmin)h+='<div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end">'+(open?'<button class="ghost" data-a="pclose" data-id="'+esc(p.id)+'">Close</button>':'')+'<button class="del" data-a="pdel" data-id="'+esc(p.id)+'">Delete</button></div>';
  h+='</div>';
  if(form)h+=pollOpts(p,psel[p.id]||[]);
  if(voted||!open)h+=pollBars(p);
  if(open&&voted&&!pv[p.id])h+='<div class="row"><button class="ghost" data-a="pchange" data-id="'+esc(p.id)+'">Change my vote</button></div>';
  return h+'</div>';
}
function pollsHtml(){
  var h='<div class="head"><div><h1>Polls</h1><p class="sub">Vote on the batch\'s polls. You can change your vote until a poll closes.</p></div><button class="home-btn" data-a="open" data-id="home">Home</button></div>';
  if(isAdmin){
    h+='<div class="panel"><h2 style="margin-top:0">New poll</h2><form id="pf">'+
      '<input id="pq" placeholder="Question" maxlength="300" dir="auto" required>'+
      '<div class="hint">Write 2 to 6 options. Leave the extra boxes empty.</div>';
    for(var i=1;i<=6;i++)h+='<input id="po'+i+'" placeholder="Option '+i+(i<3?'':' (optional)')+'" maxlength="120" dir="auto">';
    h+='<label class="by" style="display:flex;gap:8px;align-items:center"><input id="pmulti" type="checkbox" style="width:auto"> Allow choosing more than one</label>'+
      '<label class="by">Closes at (optional, empty means it stays open)<input id="pcl" type="datetime-local"></label>'+
      '<button class="add" id="padd" type="submit">Publish poll</button><div class="by" id="msg" role="status"></div></form></div>';
  }
  if(!pollsReady)h+='<div class="panel"><div class="empty"><span>'+(pollsErr?'Could not load polls.':'Loading polls&hellip;')+'</span></div></div>';
  else{
    var list=pollsSorted();
    if(!list.length)h+='<div class="panel"><div class="empty"><div class="ic">'+I.poll+'</div><b>No polls yet</b><span>'+(isAdmin?'Create the first poll above.':'Polls from the team will appear here.')+'</span></div></div>';
    else list.forEach(function(p){h+=pollCard(p)});
  }
  pollWatch();
  return h;
}
function addPoll(){
  if(!db||!me)return;
  var q=(document.getElementById('pq')||{}).value;
  q=(q||'').trim();
  if(!q){setMsg('Write the question.');return}
  var opts=[];
  for(var i=1;i<=6;i++){var el=document.getElementById('po'+i),v=el?(el.value||'').trim():'';if(v)opts.push({id:'o'+i,text:v.slice(0,120)})}
  if(opts.length<2){setMsg('Add at least two options.');return}
  var cl=document.getElementById('pcl'),closesAt=null;
  if(cl&&cl.value){var t=new Date(cl.value).getTime();if(!isNaN(t))closesAt=t}
  if(closesAt&&closesAt<=Date.now()){setMsg('The close time is in the past.');return}
  var btn=document.getElementById('padd');if(btn)btn.disabled=true;
  setMsg('Saving&hellip;');
  db.collection('polls').add({q:q.slice(0,300),opts:opts,multi:!!(document.getElementById('pmulti')||{}).checked,closesAt:closesAt,by:me,at:Date.now(),votes:{}})
   .then(function(){render();setMsg('Poll published.');pushSend('poll',{text:q.slice(0,100)})})
   .catch(function(){if(btn)btn.disabled=false;setMsg('Could not save. Check that the Firestore rules are published.')});
}
function pollSet(p,extra){
  var d={q:p.q,opts:p.opts,multi:!!p.multi,closesAt:(p.closesAt==null?null:p.closesAt),by:p.by||'',at:p.at||Date.now(),votes:Object.assign({},p.votes||{})};
  if(extra)for(var k in extra)d[k]=extra[k];
  return d;
}
function castVote(p,ids){
  if(!db||!me||!p||!pollOpen(p)||!ids||!ids.length)return;
  var d=pollSet(p);d.votes[me]=ids;
  db.doc('polls/'+p.id).set(d).then(function(){delete pv[p.id];delete psel[p.id];render()})
   .catch(function(){alert('Could not save your vote. Check that the Firestore rules are published.')});
}
function closePoll(p){
  if(!db||!p)return;
  db.doc('polls/'+p.id).set(pollSet(p,{closesAt:Date.now()})).then(function(){render()})
   .catch(function(){alert('Could not close the poll. Check that the Firestore rules are published.')});
}
function signinHtml(){
  var logo=document.querySelector('.logo');
  return '<div class="gate panel">'+(logo?'<img src="'+logo.src+'" alt="">':'')+'<h1 style="margin-top:12px">Mediverse</h1><p class="sub">Choose a username, then sign in. Returning students can leave the username empty.</p><input id="su" placeholder="Username (first time only)" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" dir="auto" style="width:100%;margin-bottom:10px"><button class="add" id="gsign" style="width:100%">Continue with Google</button><button class="ghost" id="ysign" style="width:100%;margin-top:8px">Continue with Yahoo</button><div class="by" style="margin-top:8px">No Google account? Use your Yahoo email.</div><div class="by" id="smsg" role="status" style="margin-top:8px"></div></div>';
}
function gateHtml(){
  var logo=document.querySelector('.logo');
  return '<div class="gate panel">'+(logo?'<img src="'+logo.src+'" alt="">':'')+'<h1 style="margin-top:12px">Welcome to Mediverse</h1><p class="sub">Choose a username. It is how the team sees you in messages.</p>'+
   '<form id="ug"><input id="un" placeholder="username" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" dir="auto" required value="'+esc(username)+'"><div class="by">3 to 20 characters: letters, numbers, dot or underscore.</div><button class="add" type="submit">Enter</button><div class="by" role="status" id="gmsg">'+esc(gateMsg)+'</div></form>'+
   (gateMsg&&/view-only/.test(gateMsg)?'<button class="ghost" style="margin-top:10px" data-a="skipgate">Continue as viewer</button>':'')+'</div>';
}
function render(){document.body.classList.toggle('booting',authState==='loading');
    var sob=document.getElementById('signout');if(sob)sob.hidden=authState!=='in';
  var wb=document.getElementById('who');if(wb){wb.hidden=!username;wb.textContent=username?'@'+username:''}
  if(authState==='loading'){document.getElementById('tabs').innerHTML='';document.getElementById('view').innerHTML='<div class="boot"><img src="icon-192.png" alt="" width="112" height="112"><b>Mediverse</b><div class="bar"><i></i></div></div>';return}
  if(blockedMe){document.getElementById('tabs').innerHTML='';document.getElementById('view').innerHTML='<div class="gate panel"><h1>Access removed</h1><p class="sub">The Mediverse team removed access for this account. If you think this is a mistake, contact the team.</p><button class="add" id="signout" style="width:100%">Sign out</button></div>';return}
  if(authState==='out'){document.getElementById('tabs').innerHTML='';document.getElementById('view').innerHTML=signinHtml();return}
  if(gate){document.getElementById('tabs').innerHTML='';document.getElementById('view').innerHTML=gateHtml();return}
  markSeen();nav();notifyNew();var v=document.getElementById('view'),h='';
  if(state.mod==='home')h=homeHtml();
  else if(state.mod==='owner'&&isAdmin)h=ownerHtml();
  else if(state.mod==='dm')h=dmHtml();
  else if(state.mod==='mist')h=mistHtml();
  else if(state.mod==='polls')h=pollsHtml();
  else if(state.mod==='ann')h=annHtml();
  else if(state.mod==='notes')h=notesHtml();
  else if(state.mod==='profile')h=profileHtml();
  else h=moduleHtml();
  if(exReady&&!tourSeen()&&!tourInit&&state.mod==='home'&&authState==='in'){tourInit=true;tourStep=0}
  if(gpop)h+=glossPopHtml();
  if(tourStep>=0)h+=tourHtml();
  v.innerHTML=h;
  if(state.mod!=='home'&&state.mod!=='polls'&&state.mod!=='ann'&&state.mod!=='dm'&&state.mod!=='mist'&&state.mod!=='owner'&&state.mod!=='profile')glossify();
  if(state.mod==='notes'&&nd&&nd.kind==='draw')ndPaint();
  offBanner();
}
function softRender(){var a=document.activeElement;if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&document.getElementById('view').contains(a))return;render()}
function go(m){if(nd)ndFlush();logAct('Opened '+(m==='dm'?'Direct Messages':m==='owner'?'Owner page':m==='mist'?'Mistakes notebook':m==='polls'?'Polls':m==='ann'?'Announcements':m==='notes'?'Notes':m==='profile'?'Profile':m));state.mod=m;state.tab=null;state.subj=null;state.sec='';if(m==='dm'&&!isAdmin&&me)watchThread(me);render();window.scrollTo(0,0)}

/* ---------- events ---------- */
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-a],[data-m],#theme,#who,#gsign,#signout');if(!b)return;
  if(b.dataset.m){go(b.dataset.m);return}
  if(b.id==='gsign'||b.id==='ysign'){
    var sm=document.getElementById('smsg'),su=document.getElementById('su'),pn=su?su.value.trim():'';
    if(pn&&!/^[\p{L}\p{N}_.]{3,20}$/u.test(pn)){sm.textContent='Use 3 to 20 letters, numbers, dots or underscores for the username.';return}
    try{if(pn)localStorage.setItem('mv_pend_un',pn);else localStorage.removeItem('mv_pend_un')}catch(e){}
    var yh=b.id==='ysign';sm.textContent=yh?'Opening Yahoo…':'Opening Google…';
    (yh?FB.signInYahoo():FB.signIn()).catch(function(err){sm.textContent=(yh&&err&&err.code==='auth/operation-not-allowed'?'Yahoo sign-in is not enabled yet. ':'Sign-in failed. ')+((err&&err.message)||'')});return}
  if(b.id==='signout'){if(confirm('Sign out of Mediverse?'))FB.signOut().then(function(){location.reload()}).catch(function(){location.reload()});return}
  if(b.id==='who'&&state.mod!=='profile'&&document.getElementById('who')===b){go('profile');return}
  if(b.id==='who'){gate=true;gateMsg='';render();var u=document.getElementById('un');if(u)u.focus();return}
  if(b.id==='theme'){var r=document.documentElement,dark=r.dataset.theme?r.dataset.theme==='dark':matchMedia('(prefers-color-scheme: dark)').matches;setTheme(dark?'light':'dark');return}
  var a=b.dataset.a,id=b.dataset.id;
  if(a==='skipgate'){gate=false;render()}
  else if(a==='open')go(id);
  else if(a==='tab'){state.tab=id;state.sec='';render()}
  else if(a==='subj'){state.subj=state.subj===id?null:id;render()}
  else if(a==='sec'){state.sec=id;render()}
  else if(a==='toggle'){openIt[id]=!openIt[id];if(openIt[id]){var ct0=items.filter(function(x){return x.id===id})[0];if(ct0)contSet(ct0,null);tmStart(id);var ti=items.filter(function(x){return x.id===id})[0];if(ti)logAct('Opened '+(ti.kind==='quiz'?'quiz':ti.kind==='cards'?'flashcards':'item')+': '+ti.title)}else delete tm[id];render()}
  else if(a==='stuact'){openAct[id]=!openAct[id];render()}
  else if(a==='again'||a==='good'){
    var ci=items.filter(function(x){return x.id===id})[0];if(!ci||!ci.cards)return;
    var f3=fc[id]=fc[id]||{i:0,flip:false},key=id+':'+(f3.i%ci.cards.length),bx=ex.box[key]||0;
    ex.box[key]=a==='good'?Math.min(3,bx+1):0;bump(1);saveEx();
    f3.i=nextCard(ci,f3.i%ci.cards.length);f3.flip=false;render();
  }
  else if(a==='goitem'){
    var gi=items.filter(function(x){return x.id===id})[0];if(!gi)return;
    state.mod=gi.mod;state.tab=gi.tab;state.subj=gi.subj||null;state.sec=gi.sec||'';openIt[id]=true;if(gi.kind==='quiz')tmStart(id);
    logAct('Opened '+(gi.kind==='quiz'?'quiz':'item')+': '+gi.title);sq='';render();window.scrollTo(0,0);
  }
  else if(a==='ofsave')ofSave(b.dataset.u)
  else if(a==='ofdel')ofDel(b.dataset.u)
  else if(a==='ofclear'){if(confirm('Remove all files saved on this device? The site itself stays available offline.'))ofClear()}
  else if(a==='nnew')ndNew()
  else if(a==='nexport')exportNotes()
  else if(a==='nopen')ndOpen(id)
  else if(a==='nclose'){ndFlush();nd=null;render()}
  else if(a==='nsave')ndSave(false)
  else if(a==='nkind'){if(nd){ndSync();nd.kind=b.dataset.v;render()}}
  else if(a==='ncol'){if(nd){ndSync();nd.color=b.dataset.v;nd.eraser=false;render()}}
  else if(a==='nsize'){if(nd){ndSync();nd.size=+b.dataset.v;render()}}
  else if(a==='nerase'){if(nd){ndSync();nd.eraser=!nd.eraser;render()}}
  else if(a==='nundo'){if(nd){ndSync();nd.strokes.pop();render()}}
  else if(a==='nclear'){if(nd){ndSync();nd.strokes=[];render()}}
  else if(a==='ndel'){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.dataset.label=b.textContent;b.textContent='Tap again';setTimeout(function(){if(b.isConnected){b.dataset.armed='';b.textContent=b.dataset.label}},3000);return}
    ndDel(id);
  }
  else if(a==='ann'){
    var aa=anns.filter(function(x){return x.id===id})[0];
    openAnn[id]=!openAnn[id];
    if(openAnn[id]&&aa&&exReady&&!annSeen(aa)){if(!ex.ann)ex.ann={};ex.ann[id]=Date.now();saveEx()}
    render();
  }
  else if(a==='anndel'){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.dataset.label=b.textContent;b.textContent='Tap again';setTimeout(function(){if(b.isConnected){b.dataset.armed='';b.textContent=b.dataset.label}},3000);return}
    if(!isAdmin||!db)return;
    db.doc('announcements/'+id).delete().then(function(){render()}).catch(function(){alert('Could not delete. Check that the Firestore rules are published.')});
  }
  else if(a==='book'){openBook[id]=!openBook[id];if(openBook[id]&&!bkPage[id])bkPage[id]=1;render()}
  else if(a==='bgo'){var bp0=parseInt(bkPage[id],10);if(!(bp0>0))bp0=1;bkPage[id]=Math.max(1,bp0+(+b.dataset.o||0));var bi0=items.filter(function(x){return x.id===id})[0];if(bi0)contSet(bi0,bkPage[id]);render()}
  else if(a==='bjump'){var jn=document.getElementById('bpg-'+id),jv=jn?parseInt(jn.value,10):1;bkPage[id]=(jv>0?jv:1);var bi1=items.filter(function(x){return x.id===id})[0];if(bi1)contSet(bi1,bkPage[id]);render()}
  else if(a==='bedit'){bkPage[id]=Math.max(1,parseInt(b.dataset.p,10)||1);render()}
  else if(a==='bsave'){var bi=items.filter(function(x){return x.id===id})[0];if(bi)bookSave(bi)}
  else if(a==='bdelp'){var bd=items.filter(function(x){return x.id===id})[0];if(bd)bookDelPage(bd,b.dataset.p)}
  else if(a==='pview'){var pi=items.filter(function(x){return x.id===id})[0];if(pi)pvOpen(pi,+b.dataset.p||1)}
  else if(a==='gterm'){gpop=id;render()}
  else if(a==='gclose'){gpop=null;render()}
  else if(a==='gedit'){gEdit=id;render()}
  else if(a==='gcancel'){gEdit=null;render()}
  else if(a==='gdel'){if(confirm('Delete this term?'))delTerm(id)}
  else if(a==='gimport')importGloss()
  else if(a==='exseed')seedExams()
  else if(a==='done')toggleDone(id)
  else if(a==='dview'){
    var df=driveFor(state.mod).filter(function(x){return x.id===id})[0];
    if(df){
      if(df.direct)pvOpen({id:'d'+df.id,title:df.name,fileType:df.mime||'application/pdf',fileName:df.name,url:df.direct},1);
      else window.open(df.view||df.download,'_blank','noopener');
    }
  }
  else if(a==='tnext'){if(tourStep>=TOUR.length-1)tourDone();else{tourStep++;render()}}
  else if(a==='tskip')tourDone()
  else if(a==='tshow'){tourStep=0;render()}
  else if(a==='cert')showCert(state.mod)
  else if(a==='cont'){
    var ci0=items.filter(function(x){return x.id===id})[0],cc0=contGet(state.mod);
    if(ci0){
      state.tab=ci0.tab||state.tab;state.subj=ci0.subj||null;
      if(isPdf(ci0)){render();pvOpen(ci0,(cc0&&cc0.page)||1)}
      else{openIt[ci0.id]=true;render()}
    }
  }
  else if(a==='exdel')delExam(id)
  else if(a==='pdl'){var wi=items.filter(function(x){return x.id===id})[0]||{id:id,url:b.dataset.u||'',fileType:'application/pdf'};wmSave(wi,b.dataset.u||bookUrl(wi))}
  else if(a==='pvote'){
    var pp=polls.filter(function(x){return x.id===id})[0];if(!pp)return;
    if(pp.multi)castVote(pp,(psel[id]||[]).slice());
    else if(b.dataset.o)castVote(pp,[b.dataset.o]);
  }
  else if(a==='psel'){
    var ps=polls.filter(function(x){return x.id===id})[0];if(!ps)return;
    var sl=(psel[id]||[]).slice(),oi=sl.indexOf(b.dataset.o);
    if(oi>=0)sl.splice(oi,1);else sl.push(b.dataset.o);
    psel[id]=sl;render();
  }
  else if(a==='pchange'){
    var pc=polls.filter(function(x){return x.id===id})[0];if(!pc)return;
    pv[id]=1;psel[id]=pollMyVote(pc).slice();render();
  }
  else if(a==='pclose'||a==='pdel'){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.dataset.label=b.textContent;b.textContent='Tap again';setTimeout(function(){if(b.isConnected){b.dataset.armed='';b.textContent=b.dataset.label}},3000);return}
    if(!isAdmin||!db)return;
    var pt=polls.filter(function(x){return x.id===id})[0];if(!pt)return;
    if(a==='pdel')db.doc('polls/'+id).delete().then(function(){render()}).catch(function(){alert('Could not delete. Check that the Firestore rules are published.')});
    else closePoll(pt);
  }
  else if(a==='misgot'){delete ex.mis[id];saveEx();render()}
  else if(a==='stublock'||a==='sturemove'){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.dataset.label=b.textContent;b.textContent='Tap again';setTimeout(function(){if(b.isConnected){b.dataset.armed='';b.textContent=b.dataset.label}},3000);return}
    if(!isAdmin||!db)return;
    if(a==='stublock'){var em=String(id).toLowerCase();(bl[em]?db.doc('blocked/'+em).delete():db.doc('blocked/'+em).set({at:Date.now()})).catch(function(){alert('Could not save. Check that the Firestore rules are published.')})}
    else{Promise.all([db.doc('profiles/'+id).delete(),db.doc('activity/'+id).delete(),db.doc('data/users/'+id+'/scores').delete()]).catch(function(){alert('Could not remove. Check that the Firestore rules are published.')})}
  }
  else if(a==='opt'){
    var it=items.filter(function(x){return x.id===id})[0];if(!it)return;
    var tt=tmState(it);if(tt&&tt.over)return;var st=qa[id]=qa[id]||{};var qn=+b.dataset.q,ch=+b.dataset.o;if(st[qn]!=null)return;st[qn]=ch;
    if(!isAdmin&&exReady){var mk=id+':'+qn;if(ch!==it.questions[qn].a)ex.mis[mk]={i:id,q:qn,at:Date.now()};else delete ex.mis[mk];bump(1)}
    var n=it.questions.length,done=0,right=0;
    it.questions.forEach(function(q,qi){if(st[qi]!=null){done++;if(st[qi]===q.a)right++}});
    if(done===n){saveScore(id,right,n);if(tm[id]&&!tm[id].end)tm[id].end=Date.now()}
    render();
  }
  else if(a==='reset'){qa[id]={};tmStart(id);render()}
  else if(a==='flip'){var f=fc[id]=fc[id]||{i:0,flip:false};f.flip=!f.flip;render()}
  else if(a==='next'||a==='prev'){var f2=fc[id]=fc[id]||{i:0,flip:false},it2=items.filter(function(x){return x.id===id})[0],n2=(it2&&it2.cards.length)||1;f2.i=(f2.i+(a==='next'?1:n2-1))%n2;f2.flip=false;render()}
  else if(a==='ptheme'){setTheme(b.dataset.id);render()}
  else if(a==='psilent'){setSilent(b.dataset.id==='1');render()}
  else if(a==='alerts'){try{Notification.requestPermission().then(function(){registerPush(true);render()})}catch(e){}}
  else if(a==='thr'){state.dmId=id;watchThread(id);render()}
  else if(a==='addhere'){state.o.mod=state.mod;state.o.tab=state.tab;state.o.subj=state.subj||'';state.o.sec=state.sec;go('owner')}
  else if(a==='dellec'){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.dataset.label=b.textContent;b.textContent='Tap again to delete';setTimeout(function(){if(b.isConnected){b.dataset.armed='';b.textContent=b.dataset.label}},3000);return}
    lectures.filter(function(x){return x.mod===state.mod&&x.name===id}).forEach(function(x){db.doc('lectures/'+x.id).delete().catch(function(){})});state.subj=null;
  }
  else if(a==='delmsg'||a==='delthread'){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.dataset.label=b.textContent;b.textContent='Tap again to delete';setTimeout(function(){if(b.isConnected){b.dataset.armed='';b.textContent=b.dataset.label}},3000);return}
    if(a==='delmsg')deleteMsg(id);else deleteThread();
  }
  else if(a==='del'||a==='delsec'){
    if(b.dataset.armed!=='1'){b.dataset.armed='1';b.dataset.label=b.textContent;b.textContent='Tap again to delete';setTimeout(function(){if(b.isConnected){b.dataset.armed='';b.textContent=b.dataset.label}},3000);return}
    if(!db)return;
    if(a==='del'){
      var di=items.filter(function(x){return x.id===id})[0];
      db.doc('items/'+id).delete().then(function(){if(di&&di.assetId&&assets)assets.delete(di.assetId).catch(function(){})}).catch(function(){});
    }
    else{
      items.filter(function(x){return x.sec===id}).forEach(function(x){db.doc('items/'+x.id).delete().catch(function(){})});
      db.doc('sections/'+id).delete().catch(function(){});state.sec='';
    }
  }
});
document.addEventListener('pointerdown',function(e){
  var c=e.target;
  if(!c||c.id!=='ncanv'||!nd||nd.kind!=='draw')return;
  e.preventDefault();
  try{c.setPointerCapture(e.pointerId)}catch(err){}
  var pt=ndPt(e,c);
  var st={c:nd.color,w:nd.eraser?Math.max(26,nd.size*2.4):nd.size,e:nd.eraser?1:0,p:[Math.round(pt[0]),Math.round(pt[1])]};
  (nd.strokes=nd.strokes||[]).push(st);
  ndDraw={st:st,lx:pt[0],ly:pt[1]};
  ndStroke(c.getContext('2d'),st);
});
document.addEventListener('pointermove',function(e){
  if(!ndDraw)return;
  var c=document.getElementById('ncanv');if(!c)return;
  e.preventDefault();
  var pt=ndPt(e,c),st=ndDraw.st;
  if(st.p.length>9000)return;
  st.p.push(Math.round(pt[0]),Math.round(pt[1]));
  var g=c.getContext('2d');
  g.save();g.globalCompositeOperation=st.e?'destination-out':'source-over';
  g.strokeStyle=st.c;g.lineWidth=st.w;g.lineCap='round';g.lineJoin='round';
  g.beginPath();g.moveTo(ndDraw.lx,ndDraw.ly);g.lineTo(pt[0],pt[1]);g.stroke();g.restore();
  ndDraw.lx=pt[0];ndDraw.ly=pt[1];
});
document.addEventListener('pointerup',function(){ndDraw=null});
document.addEventListener('pointercancel',function(){ndDraw=null});
document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.dataset&&e.target.dataset.a==='flip'){e.preventDefault();e.target.click()}});
document.addEventListener('change',function(e){
  var i=e.target.id,o=state.o;
  if(i==='o-mod'){o.mod=e.target.value;o.sec='';o.subj='';render()}
  else if(i==='o-file'){o.file=e.target.files[0]||null;var p=document.getElementById('pv');if(p)p.textContent=previewText()}
  else if(i==='o-tab'){o.tab=e.target.value;o.sec='';render()}
  else if(i==='o-subj')o.subj=e.target.value;
  else if(i==='o-sec'){o.sec=e.target.value;render()}
  else if(i==='o-kind'){o.kind=e.target.value;render()}
});
document.addEventListener('input',function(e){
  var i=e.target.id,o=state.o;
  if(i==='hs'){sq=e.target.value;var sr=document.getElementById('sres');if(sr)sr.innerHTML=searchHtml(sq);return}
  if(i==='gq'){gq=e.target.value;var gl=document.getElementById('glist');if(gl)gl.innerHTML=glossListHtml();return}
  if(e.target.dataset&&e.target.dataset.note){var nid=e.target.dataset.note,v=e.target.value;if(v.trim())ex.notes[nid]=v;else delete ex.notes[nid];saveEx();return}
  if(i==='o-min')o.minutes=e.target.value;
  else if(i==='ti')o.title=e.target.value;
  else if(i==='tx'){o.text=e.target.value;var p=document.getElementById('pv');if(p)p.textContent=previewText()}
  else if(i==='o-newsec')o.newSec=e.target.value;
  else if(i==='o-link'){o.link=e.target.value;var p2=document.getElementById('pv');if(p2)p2.textContent=previewText()}
  else if(i==='ntitle'){if(nd)nd.title=e.target.value}
  else if(i==='nbody'){if(nd)nd.body=e.target.value}
});
document.addEventListener('toggle',function(e){var d=e.target;if(d&&d.dataset&&d.dataset.nd)openNote[d.dataset.nd]=d.open},true);
document.addEventListener('submit',function(e){
  var id=e.target.id;e.preventDefault();
  if(id==='ug'){saveUsername();return}
  if(id==='dmf')sendDm();
  else if(id==='of')addContent();
  else if(id==='pf')addPoll();
  else if(id==='af')addAnn();
  else if(id==='gf')addTerm();
  else if(id==='exf')addExam();
  else if(id==='lf'){
    var ln=document.getElementById('ln').value.trim();if(!ln||!db)return;
    db.collection('lectures').add({mod:X(state.mod),name:ln,at:Date.now()}).then(function(){state.subj=ln;render()}).catch(function(){});
  }
  else if(id==='sf'){
    var n=document.getElementById('sn').value.trim();if(!n||!db)return;
    db.collection('sections').add({mod:X(state.mod),tab:state.tab,name:n,at:Date.now()}).then(function(r){state.sec=r.id;render()}).catch(function(){});
  }
});
function saveUsername(){
  var n=document.getElementById('un').value.trim(),m=document.getElementById('gmsg');
  if(!/^[\p{L}\p{N}_.]{3,20}$/u.test(n)){m.textContent='Use 3 to 20 letters, numbers, dots or underscores.';return}
  if(!db||!me){gateMsg='You are view-only here, so a username cannot be saved.';render();return}
  m.textContent='Saving…';
  db.doc('profiles/'+me).set({u:n,email:(authEmail||'').toLowerCase(),n:authName||'',at:profAt||Date.now(),seen:Date.now()}).then(function(){username=n;gate=false;gateMsg='';lastSync='';profAt=profAt||Date.now();render();syncProfile(true)})
   .catch(function(){gateMsg='You have view-only access, so a username cannot be saved.';render()});
}
function setMsg(t){var m=document.getElementById('msg');if(m)m.textContent=t}
function addContent(){
  var o=state.o,btn=document.getElementById('addb');if(!db)return;
  var doc={mod:X(o.mod),tab:o.tab,subj:o.subj||'',kind:o.kind,title:o.title.trim(),by:me||'',at:Date.now(),day:new Date().toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})};
  if(!doc.title){setMsg('Add a title.');return}
  if(o.kind==='quiz'){var r=parseQuiz(o.text);if(!r.qs.length){setMsg('No valid questions found. Check the format above.');return}doc.questions=r.qs;if(+o.minutes>0)doc.minutes=Math.min(300,Math.round(+o.minutes))}
  else if(o.kind==='cards'){var c=parseCards(o.text);if(!c.cs.length){setMsg('No valid cards found. Use "front :: back" on each line.');return}doc.cards=c.cs}
  else if(o.kind==='media'){
    var lk=(o.link||'').trim();
    if(!o.file&&!lk){setMsg('Choose a file or paste a link.');return}
    if(lk&&!/^https:\/\/\S+$/.test(lk)){setMsg('The link must start with https://');return}
    if(o.file&&!assets){setMsg('File uploads are switched off for this site. Paste a link instead.');return}
    if(lk)doc.link=lk;
    doc.text=o.text.trim();
  }
  else{if(!o.text.trim()){setMsg('Write the note text.');return}doc.text=o.text.trim()}
  btn.disabled=true;setMsg('Saving…');
  var secP=Promise.resolve(o.sec==='__new'?null:o.sec);
  if(o.sec==='__new'){
    var nm=(o.newSec||'').trim();if(!nm){setMsg('Name the new inner tab.');btn.disabled=false;return}
    secP=db.collection('sections').add({mod:X(o.mod),tab:o.tab,name:nm,at:Date.now()}).then(function(r){return r.id});
  }
  secP.then(function(sid){doc.sec=sid||'';o.sec=doc.sec;
    if(o.kind!=='media'||!o.file)return null;
    setMsg('Preparing file…');
    return shrinkImage(o.file).then(function(f){
      var lim=assets.maxBytes||32*1048576;if(f.size>lim)throw new Error('That file is '+fmt(f.size)+'. The limit here is '+fmt(lim)+'. For bigger files put them in the repo files folder and paste the link.');
      setMsg('Uploading '+fmt(f.size)+(f.size<o.file.size?' (shrunk from '+fmt(o.file.size)+')':'')+'…');
      return assets.upload(f).then(function(a){doc.assetId=a.id;doc.url=a.url;doc.fileName=f.name;doc.fileType=a.contentType||f.type||'';doc.size=f.size});
    });
  }).then(function(){return db.collection('items').add(doc)})
   .then(function(){pushSend('item',{mod:String(o.mod||'').slice(0,20),text:String(doc.title||'').slice(0,100)})})
   .then(function(){o.title='';o.minutes='';o.text='';o.newSec='';o.file=null;o.link='';render();setMsg('Added to '+o.mod+' › '+doc.tab+'.')})
   .catch(function(err){btn.disabled=false;setMsg((err&&err.message)||'Could not save. Check that you are an editor.')});
}
function shrinkImage(file){return new Promise(function(res){
  if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size<1.5*1048576)return res(file);
  var img=new Image(),u=URL.createObjectURL(file);
  img.onload=function(){
    var k=Math.min(1,1800/Math.max(img.width,img.height)),c=document.createElement('canvas');
    c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
    var x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);
    c.toBlob(function(b){res(b&&b.size<file.size?new File([b],file.name.replace(/\.\w+$/,'')+'.jpg',{type:'image/jpeg'}):file)},'image/jpeg',0.82);
  };
  img.onerror=function(){URL.revokeObjectURL(u);res(file)};img.src=u;
})}
function saveScore(id,right,total){
  if(!db||!me)return;
  var prev=scores[id],best=prev?Math.max(prev.best,right):right;
  scores[id]={best:best,total:total};
  var qi=items.filter(function(x){return x.id===id})[0];logAct('Finished quiz: '+(qi?qi.title:id)+' — '+right+'/'+total);
  var all={};for(var k in scores)all[k]=scores[k];
  db.doc('data/users/'+me+'/scores').set(all).catch(function(){});
  syncProfile();
}
function watchThread(id){
  if(msgsFor===id)return;
  if(unsubMsgs){try{unsubMsgs()}catch(e){}unsubMsgs=null}
  msgs=[];msgsFor=id;
  if(!db||!id)return;
  unsubMsgs=db.collection('threads/'+id+'/msgs').orderBy('at','asc').onSnapshot(function(snap){
    msgs=snap.docs.map(function(d){return Object.assign({},d.data(),{id:d.id})});softRender();
    var t=document.getElementById('thread');if(t)t.scrollTop=t.scrollHeight;
  },function(){});
}
function threadId(){return isAdmin?state.dmId:me}
function refreshThreadMeta(tid,left){
  if(!left.length)return db.doc('threads/'+tid).delete();
  var l=left[left.length-1],t=threads.filter(function(x){return x.id===tid})[0]||{};
  return db.doc('threads/'+tid).set({last:(l.text||'').slice(0,200),lastFrom:l.from,lastAt:l.at||Date.now(),n:isAdmin?(t.n||''):authName,u:isAdmin?(t.u||''):username});
}
function deleteMsg(mid){
  var tid=threadId();if(!db||!tid||!mid)return;
  var m=msgs.filter(function(x){return x.id===mid})[0];
  if(!m||(!isAdmin&&m.from!=='student'))return;
  var left=msgs.filter(function(x){return x.id!==mid});
  db.doc('threads/'+tid+'/msgs/'+mid).delete()
   .then(function(){return refreshThreadMeta(tid,left)})
   .then(function(){setMsg('Deleted.')})
   .catch(function(){setMsg('Could not delete.')});
}
function deleteThread(){
  var tid=threadId();if(!db||!tid||!isAdmin)return;
  var ids=msgs.map(function(x){return x.id}).filter(Boolean);
  Promise.all(ids.map(function(i){return db.doc('threads/'+tid+'/msgs/'+i).delete()}))
   .then(function(){return db.doc('threads/'+tid).delete()})
   .then(function(){state.dmId='';watchThread('');render()})
   .catch(function(){setMsg('Could not delete the conversation.')});
}
function sendDm(){
  logAct('Sent a message to the team');
  var ta=document.getElementById('dmt'),text=ta.value.trim();if(!text||!db)return;
  var id=isAdmin?state.dmId:me;if(!id)return;
  var from=isAdmin?'team':'student',now=Date.now();
  setMsg('Sending…');
  db.collection('threads/'+id+'/msgs').add({from:from,text:text,at:now})
   .then(function(){return db.doc('threads/'+id).set({last:text.slice(0,200),lastFrom:from,lastAt:now,n:from==='student'?authName:'',u:from==='student'?username:((threads.filter(function(t){return t.id===id})[0]||{}).u||'')})})
   .then(function(){ta.value='';setMsg('Sent.');if(isAdmin)pushSend('dm',{toUid:id,text:text.slice(0,100)});else pushSend('dm',{user:username||authName||'student',text:text.slice(0,100)})})
   .catch(function(){setMsg('Could not send. Check that you have permission to write.')});
}
function resolveNames(){return;
  if(!user||!user.profiles)return;
  var ids=[];threads.forEach(function(t){if(ids.indexOf(t.id)<0&&!(t.id in names))ids.push(t.id)});
  if(!ids.length)return;
  user.profiles(ids).then(function(p){var ch=false;ids.forEach(function(id){var n=p&&p[id]&&p[id].name;names[id]=n||'';if(n)ch=true});if(ch)softRender()}).catch(function(){});
}

render();
FB.start(async function(info){
  if(!info){authState='out';me=null;isAdmin=false;render();return}
  try{
    me=info.uid;authName=info.name||'';authEmail=info.email||'';loadSeen();isAdmin=info.admin;db=FB.db;assets=FB.storage;storageOn=!!assets;
    authState='in';
    var cIt=lsGet('items');if(cIt&&cIt.length){items=cIt;loaded=true}
    var cSe=lsGet('sections');if(cSe)sections=cSe;
    var cLe=lsGet('lectures');if(cLe)lectures=cLe;
    var cAn=lsGet('anns');if(cAn&&cAn.length){anns=cAn;annsReady=true}
    var cP=lsGet('polls');if(cP&&cP.length){polls=cP;pollsReady=true}
    var cG=lsGet('gloss');if(cG&&cG.length){gloss=cG;gReady=true}
    var cX=lsGet('exams');if(cX&&cX.length){exams=cX;examsReady=true}
    var cD=lsGet('drive');if(cD)drive=cD;
    ofRefresh();
    setTimeout(function(){registerPush(false)},2500);
    if(!isAdmin){try{var bs=await db.doc('blocked/'+(authEmail||'').toLowerCase()).get();if(bs.exists){blockedMe=true;render();return}}catch(e){}}
    try{var ps=await db.doc('profiles/'+me).get();if(ps.exists){profAt=ps.data().at||0;}if(ps.exists&&ps.data().u){username=ps.data().u;lsSet('un',username)}else{gate=true;var pu='';try{pu=localStorage.getItem('mv_pend_un')||''}catch(e){}if(/^[\p{L}\p{N}_.]{3,20}$/u.test(pu)){try{await db.doc('profiles/'+me).set({u:pu,email:(authEmail||'').toLowerCase(),n:authName||'',at:profAt||Date.now(),seen:Date.now()});username=pu;gate=false;profAt=profAt||Date.now();try{localStorage.removeItem('mv_pend_un')}catch(e){}}catch(e){}}}}catch(e){var cu=lsGet('un');if(cu)username=cu}
    render();
    var timer=setTimeout(function(){if(!loaded){failed=true;render()}},10000);
    db.collection('items').orderBy('at','desc').onSnapshot(function(snap){
      clearTimeout(timer);loaded=true;failed=false;
      items=snap.docs.map(XM);lsSet('items',items);softRender();syncProfile();
    },function(){clearTimeout(timer);failed=true;render()});
    db.collection('sections').orderBy('at','asc').onSnapshot(function(snap){sections=snap.docs.map(XM);lsSet('sections',sections);softRender()},function(){});
    db.collection('lectures').orderBy('at','asc').onSnapshot(function(snap){lectures=snap.docs.map(XM);lsSet('lectures',lectures);softRender()},function(){});
    db.doc('data/users/'+me+'/scores').onSnapshot(function(s){if(s.exists){var d=s.data();for(var k in d)scores[k]=d[k]}scoresReady=true;softRender();syncProfile()},function(){scoresReady=true});
    db.collection('announcements').orderBy('at','desc').onSnapshot(function(snap){
      anns=snap.docs.map(function(d){return Object.assign({},d.data(),{id:d.id})});annsReady=true;annsErr=false;lsSet('anns',anns);softRender();
    },function(){annsReady=true;annsErr=true;render()});
    loadDrive();
    db.collection('exams').onSnapshot(function(snap){
      exams=snap.docs.map(function(d){return Object.assign({},d.data(),{id:d.id})});examsReady=true;lsSet('exams',exams);softRender();
    },function(){examsReady=true;softRender()});
    db.collection('glossary').onSnapshot(function(snap){
      gloss=snap.docs.map(function(d){return Object.assign({},d.data(),{id:d.id})});gReady=true;lsSet('gloss',gloss);softRender();
    },function(){gReady=true;softRender()});
    db.collection('polls').orderBy('at','desc').onSnapshot(function(snap){
      polls=snap.docs.map(function(d){return Object.assign({},d.data(),{id:d.id})});pollsReady=true;pollsErr=false;lsSet('polls',polls);softRender();
    },function(){pollsReady=true;pollsErr=true;render()});
    if(!isAdmin)db.doc('threads/'+me).onSnapshot(function(s){myThread=s.exists?Object.assign({},s.data(),{id:me}):null;softRender()},function(){});
    initAct();
    loadEx();
    if(isAdmin)db.collection('blocked').onSnapshot(function(sn){bl={};sn.docs.forEach(function(d){bl[d.id]=1});softRender()},function(){});
    if(isAdmin)db.collection('activity').onSnapshot(function(sn){acts={};sn.docs.forEach(function(d){acts[d.id]=d.data()});softRender()},function(){});
    if(isAdmin)db.collection('profiles').onSnapshot(function(sn){profs=sn.docs.map(function(d){return Object.assign({},d.data(),{id:d.id})});softRender()},function(){});
    if(isAdmin){db.collection('threads').orderBy('lastAt','desc').onSnapshot(function(sn){threads=sn.docs.map(function(d){return Object.assign({},d.data(),{id:d.id})});softRender()},function(){})}
    render();
  }catch(e){failed=true;render()}
});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(function(){});
