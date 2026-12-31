import {FB} from './fb.js';

function X(m){return m==='HIC'?'SMU':m==='SMU'?'HIC':m}
function XM(d){var o=Object.assign({},d.data(),{id:d.id});if(o.mod)o.mod=X(o.mod);return o}
var MODULES=['HIC','GIT','CVS','IPC 3','IPC 2','RRS','SMU','HEM'];
var STUDY=['Exam','Flashcards','Progress','Mistakes','Transcripts','Explanations','Summaries','Doctor Notes','Book','Portfolio','Practical'];
var SUBJECTS=['Anatomy','Histology','Physiology','Biochemistry','Pathology','Microbiology','Parasitology','Pharmacology'];
var KINDS={quiz:'Interactive quiz',cards:'Flashcards',note:'Note card',media:'File / image / video / link'};
var LEC_MODS=['IPC 2','IPC 3','HIC'];
function isLec(m){return LEC_MODS.indexOf(m)>=0}
function fmt(n){return n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB'}
var I={
 doc:'<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
 home:'<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z"/></svg>',
 chat:'<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>'
};
var state={mod:'home',tab:null,subj:null,sec:'',dmId:null,o:{mod:'HIC',tab:'Exam',subj:'',sec:'',kind:'quiz',minutes:'',title:'',text:'',newSec:'',file:null,link:''}};
var authState='loading',storageOn=false,authName='',authEmail='',username='',gate=false,gateMsg='',items=[],sections=[],lectures=[],assets=null,loaded=false,failed=false,db=null,user=null,me=null,isAdmin=false,names={};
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
function notifyNew(){
  var u=unreadList(),n=u.length;
  try{document.title=(n?'('+n+') ':'')+'Mediverse'}catch(e){}
  if(!notifInit){notifInit=true;u.forEach(function(t){lastNotif=Math.max(lastNotif,t.lastAt||0)});return}
  u.forEach(function(t){
    if((t.lastAt||0)<=lastNotif)return;lastNotif=t.lastAt;
    if(state.mod==='dm'&&!document.hidden&&(!isAdmin||state.dmId===t.id))return;
    try{if('Notification' in window&&Notification.permission==='granted')new Notification(isAdmin?'New message from @'+(t.u||'student'):'New reply from the team',{body:(t.last||'').slice(0,100),icon:'icon-192.png'})}catch(e){}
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
window.addEventListener('pagehide',function(){if(actT){clearTimeout(actT);actT=null;saveAct()}});
function fmtAt(ts){try{return new Date(ts).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'})}catch(e){return ''}}
function myProgressHtml(){
  var p=progress();
  return '<div class="panel"><h2 style="margin-top:0">My progress <span class="lvl">'+esc(p.lvl)+'</span></h2><div class="by">Quizzes done '+p.done+' / '+p.tq+' · accuracy '+p.acc+'% · only you can see this<br>The team can see how often you visit and which sections you open.</div><div class="pbar"><i style="width:'+Math.min(100,p.pct)+'%"></i></div></div>';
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
    h+='<div class="stu" style="display:flex;gap:8px;align-items:flex-start;justify-content:space-between"><div style="min-width:0"><b dir="auto">'+(p.u?'@'+esc(p.u):'(no username yet)')+'</b><br><span class="by" dir="ltr">'+esc(p.email||'no email yet')+(p.n?' · '+esc(p.n):'')+'</span><br><span class="by">Last seen '+ago(p.seen)+' · '+((acts[p.id]&&acts[p.id].visits)||0)+' visits</span></div><button class="add sm" data-a="stuact" data-id="'+esc(p.id)+'">'+(openAct[p.id]?'Hide':'Activity')+'</button></div>'+(openAct[p.id]?actHtml(p.id):'');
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
  var list=[['home','Home',I.home],['dm','Direct Messages',I.chat]];
  if(isAdmin)list.push(['owner','Owner',I.doc]);
  list=list.concat(MODULES.map(function(m){return[m,m,I.doc]}));
  var un=unreadList().length;
  list.forEach(function(t){h+='<button data-m="'+t[0]+'"'+(state.mod===t[0]?' aria-current="page"':'')+'>'+t[2]+t[1]+(t[0]==='dm'&&un?'<span class="bdg" aria-label="'+un+' unread">'+un+'</span>':'')+'</button>'});
  var el=document.getElementById('tabs');el.innerHTML=h;
  var c=el.querySelector('[aria-current]');if(c&&c.scrollIntoView)c.scrollIntoView({inline:'center',block:'nearest'});
}
function delBtn(id,kind){return isAdmin?'<button class="del" data-a="del" data-kind="'+kind+'" data-id="'+esc(id)+'">Delete</button>':''}
function metaLine(it){return '<span class="by">'+(it.subj?esc(it.subj)+' · ':'')+esc(it.day||'')+'</span>'}
function quizHtml(it){
  var qs=it.questions||[],ans=(qa[it.id]||{}),open=!!openIt[it.id],best=scores[it.id],T=open?tmState(it):null;
  var h='<div class="card"><div class="qhead"><div style="min-width:0"><h3 dir="auto">'+esc(it.title)+'</h3><span class="by">Quiz · '+qs.length+' questions'+(+it.minutes?' · '+it.minutes+' min':'')+' · </span>'+metaLine(it)+(best?'<br><span class="by">Your best: '+best.best+' / '+best.total+'</span>':'')+'</div><div style="display:flex;gap:4px"><button class="add sm" data-a="toggle" data-id="'+esc(it.id)+'">'+(open?'Close':'Start')+'</button>'+delBtn(it.id,'item')+'</div></div>';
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
function cardsHtml(it){
  var cs=it.cards||[],open=!!openIt[it.id],st=fc[it.id]||{i:0,flip:false};
  var h='<div class="card"><div class="qhead"><div style="min-width:0"><h3 dir="auto">'+esc(it.title)+'</h3><span class="by">Flashcards · '+cs.length+' cards · </span>'+metaLine(it)+'</div><div style="display:flex;gap:4px"><button class="add sm" data-a="toggle" data-id="'+esc(it.id)+'">'+(open?'Close':'Open')+'</button>'+delBtn(it.id,'item')+'</div></div>';
  if(open&&cs.length){
    var c=cs[st.i%cs.length];
    h+='<div class="flash'+(st.flip?' back':'')+'" dir="auto" data-a="flip" data-id="'+esc(it.id)+'" role="button" tabindex="0"><div><small>'+(st.flip?'Back':'Front')+' · tap to flip</small>'+esc(st.flip?c.b:c.f)+'</div></div>'+
      '<div class="ctl"><button class="ghost" data-a="prev" data-id="'+esc(it.id)+'">Previous</button><span class="by">'+(st.i%cs.length+1)+' / '+cs.length+'</span><button class="ghost" data-a="next" data-id="'+esc(it.id)+'">Next</button></div>';
  }
  return h+'</div>';
}
function noteHtml(it){
  return '<div class="card"><div class="qhead"><div style="min-width:0"><h3 dir="auto">'+esc(it.title)+'</h3>'+metaLine(it)+'</div>'+delBtn(it.id,'item')+'</div><p dir="auto" style="white-space:pre-wrap;margin:8px 0 0">'+esc(it.text)+'</p></div>';
}
function ytId(u){var m=String(u||'').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/))([\w-]{11})/);return m?m[1]:''}
function mediaHtml(it){
  var u=/^https:\/\//.test(it.url||'')?it.url:'',t=it.fileType||'',h='<div class="card"><div class="qhead"><div style="min-width:0"><h3 dir="auto">'+esc(it.title)+'</h3>'+metaLine(it)+'</div>'+delBtn(it.id,'item')+'</div>';
  if(it.text)h+='<p dir="auto" style="white-space:pre-wrap;margin:8px 0 0">'+esc(it.text)+'</p>';
  if(u){
    if(/^image\//.test(t))h+='<a href="'+esc(u)+'" target="_blank" rel="noopener"><img class="thumb" loading="lazy" src="'+esc(u)+'" alt="'+esc(it.title)+'"></a>';
    else if(/^video\//.test(t))h+='<video class="vid" controls preload="metadata" playsinline src="'+esc(u)+'"></video>';
    else h+='<a class="file" href="'+esc(u)+'" target="_blank" rel="noopener">Open '+esc(it.fileName||'file')+(it.size?' ('+fmt(it.size)+')':'')+'</a>';
  }
  if(/^https:\/\//.test(it.link||'')){
    var y=ytId(it.link);
    if(y)h+='<iframe class="yt" loading="lazy" src="https://www.youtube-nocookie.com/embed/'+y+'" title="'+esc(it.title)+'" allowfullscreen></iframe>';
    else h+='<a class="file" href="'+esc(it.link)+'" target="_blank" rel="noopener">Open link</a>';
  }
  return h+'</div>';
}
function itemHtml(it){return it.kind==='quiz'?quizHtml(it):it.kind==='cards'?cardsHtml(it):it.kind==='media'?mediaHtml(it):noteHtml(it)}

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
  if(!state.tab)return h+'<div class="panel"><div class="empty"><div class="ic">'+I.doc+'</div><b>Choose a study tab</b><span>Pick a tab above to open its quizzes, cards and notes.</span></div></div>';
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
function signinHtml(){
  var logo=document.querySelector('.logo');
  return '<div class="gate panel">'+(logo?'<img src="'+logo.src+'" alt="">':'')+'<h1 style="margin-top:12px">Mediverse</h1><p class="sub">Sign in with your Google account to continue.</p><button class="add" id="gsign" style="width:100%">Continue with Google</button><div class="by" id="smsg" role="status" style="margin-top:8px"></div></div>';
}
function gateHtml(){
  var logo=document.querySelector('.logo');
  return '<div class="gate panel">'+(logo?'<img src="'+logo.src+'" alt="">':'')+'<h1 style="margin-top:12px">Welcome to Mediverse</h1><p class="sub">Choose a username. It is how the team sees you in messages.</p>'+
   '<form id="ug"><input id="un" placeholder="username" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" dir="auto" required value="'+esc(username)+'"><div class="by">3 to 20 characters: letters, numbers, dot or underscore.</div><button class="add" type="submit">Enter</button><div class="by" role="status" id="gmsg">'+esc(gateMsg)+'</div></form>'+
   (gateMsg&&/view-only/.test(gateMsg)?'<button class="ghost" style="margin-top:10px" data-a="skipgate">Continue as viewer</button>':'')+'</div>';
}
function render(){
  var sob=document.getElementById('signout');if(sob)sob.hidden=authState!=='in';
  var wb=document.getElementById('who');if(wb){wb.hidden=!username;wb.textContent=username?'@'+username:''}
  if(authState==='loading'){document.getElementById('tabs').innerHTML='';document.getElementById('view').innerHTML='<div class="empty" style="padding:60px 0"><span>Loading…</span></div>';return}
  if(authState==='out'){document.getElementById('tabs').innerHTML='';document.getElementById('view').innerHTML=signinHtml();return}
  if(gate){document.getElementById('tabs').innerHTML='';document.getElementById('view').innerHTML=gateHtml();return}
  markSeen();nav();notifyNew();var v=document.getElementById('view'),h='';
  if(state.mod==='home'){
    h='<h1>Mediverse</h1><p class="sub">Open a module to practise with the batch\'s quizzes and cards.</p><h2>Modules</h2><div class="grid">';
    MODULES.forEach(function(m){var n=count(m);
      h+='<button class="mod" data-a="open" data-id="'+m+'"><div class="t">'+m+I.doc+'</div><div class="n">'+(!loaded?(failed?'Not connected':'Loading…'):(n?n+(n===1?' item':' items'):'No items yet'))+'</div></button>'});
    h+='</div>'+(loaded&&scoresReady?myProgressHtml():'')+'<button class="dm" data-a="open" data-id="dm">'+'<svg viewBox="0 0 24 24"><path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z"/></svg>'+'<div><b>Direct Messages'+(unreadList().length?' <span class="bdg">'+unreadList().length+' new</span>':'')+'</b><span>Message the team</span></div></button>';
  }else if(state.mod==='owner'&&isAdmin)h=ownerHtml();
  else if(state.mod==='dm')h=dmHtml();
  else h=moduleHtml();
  v.innerHTML=h;
}
function softRender(){var a=document.activeElement;if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&document.getElementById('view').contains(a))return;render()}
function go(m){logAct('Opened '+(m==='dm'?'Direct Messages':m==='owner'?'Owner page':m));state.mod=m;state.tab=null;state.subj=null;state.sec='';if(m==='dm'&&!isAdmin&&me)watchThread(me);render();window.scrollTo(0,0)}

/* ---------- events ---------- */
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-a],[data-m],#theme,#who,#gsign,#signout');if(!b)return;
  if(b.dataset.m){go(b.dataset.m);return}
  if(b.id==='gsign'){var sm=document.getElementById('smsg');sm.textContent='Opening Google…';FB.signIn().catch(function(err){sm.textContent='Sign-in failed. '+((err&&err.message)||'')});return}
  if(b.id==='signout'){if(confirm('Sign out of Mediverse?'))FB.signOut().then(function(){location.reload()}).catch(function(){location.reload()});return}
  if(b.id==='who'){gate=true;gateMsg='';render();var u=document.getElementById('un');if(u)u.focus();return}
  if(b.id==='theme'){var r=document.documentElement,dark=r.dataset.theme?r.dataset.theme==='dark':matchMedia('(prefers-color-scheme: dark)').matches;r.dataset.theme=dark?'light':'dark';return}
  var a=b.dataset.a,id=b.dataset.id;
  if(a==='skipgate'){gate=false;render()}
  else if(a==='open')go(id);
  else if(a==='tab'){state.tab=id;state.sec='';render()}
  else if(a==='subj'){state.subj=state.subj===id?null:id;render()}
  else if(a==='sec'){state.sec=id;render()}
  else if(a==='toggle'){openIt[id]=!openIt[id];if(openIt[id]){tmStart(id);var ti=items.filter(function(x){return x.id===id})[0];if(ti)logAct('Opened '+(ti.kind==='quiz'?'quiz':ti.kind==='cards'?'flashcards':'item')+': '+ti.title)}else delete tm[id];render()}
  else if(a==='stuact'){openAct[id]=!openAct[id];render()}
  else if(a==='opt'){
    var it=items.filter(function(x){return x.id===id})[0];if(!it)return;
    var tt=tmState(it);if(tt&&tt.over)return;var st=qa[id]=qa[id]||{};st[+b.dataset.q]=+b.dataset.o;
    var n=it.questions.length,done=0,right=0;
    it.questions.forEach(function(q,qi){if(st[qi]!=null){done++;if(st[qi]===q.a)right++}});
    if(done===n){saveScore(id,right,n);if(tm[id]&&!tm[id].end)tm[id].end=Date.now()}
    render();
  }
  else if(a==='reset'){qa[id]={};tmStart(id);render()}
  else if(a==='flip'){var f=fc[id]=fc[id]||{i:0,flip:false};f.flip=!f.flip;render()}
  else if(a==='next'||a==='prev'){var f2=fc[id]=fc[id]||{i:0,flip:false},it2=items.filter(function(x){return x.id===id})[0],n2=(it2&&it2.cards.length)||1;f2.i=(f2.i+(a==='next'?1:n2-1))%n2;f2.flip=false;render()}
  else if(a==='alerts'){try{Notification.requestPermission().then(function(){render()})}catch(e){}}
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
  if(i==='o-min')o.minutes=e.target.value;
  else if(i==='ti')o.title=e.target.value;
  else if(i==='tx'){o.text=e.target.value;var p=document.getElementById('pv');if(p)p.textContent=previewText()}
  else if(i==='o-newsec')o.newSec=e.target.value;
  else if(i==='o-link'){o.link=e.target.value;var p2=document.getElementById('pv');if(p2)p2.textContent=previewText()}
});
document.addEventListener('submit',function(e){
  var id=e.target.id;e.preventDefault();
  if(id==='ug'){saveUsername();return}
  if(id==='dmf')sendDm();
  else if(id==='of')addContent();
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
   .then(function(){ta.value='';setMsg('Sent.')})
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
    try{var ps=await db.doc('profiles/'+me).get();if(ps.exists){profAt=ps.data().at||0;}if(ps.exists&&ps.data().u)username=ps.data().u;else gate=true}catch(e){}
    render();
    var timer=setTimeout(function(){if(!loaded){failed=true;render()}},10000);
    db.collection('items').orderBy('at','desc').onSnapshot(function(snap){
      clearTimeout(timer);loaded=true;failed=false;
      items=snap.docs.map(XM);softRender();syncProfile();
    },function(){clearTimeout(timer);failed=true;render()});
    db.collection('sections').orderBy('at','asc').onSnapshot(function(snap){sections=snap.docs.map(XM);softRender()},function(){});
    db.collection('lectures').orderBy('at','asc').onSnapshot(function(snap){lectures=snap.docs.map(XM);softRender()},function(){});
    db.doc('data/users/'+me+'/scores').onSnapshot(function(s){if(s.exists){var d=s.data();for(var k in d)scores[k]=d[k]}scoresReady=true;softRender();syncProfile()},function(){scoresReady=true});
    if(!isAdmin)db.doc('threads/'+me).onSnapshot(function(s){myThread=s.exists?Object.assign({},s.data(),{id:me}):null;softRender()},function(){});
    initAct();
    if(isAdmin)db.collection('activity').onSnapshot(function(sn){acts={};sn.docs.forEach(function(d){acts[d.id]=d.data()});softRender()},function(){});
    if(isAdmin)db.collection('profiles').onSnapshot(function(sn){profs=sn.docs.map(function(d){return Object.assign({},d.data(),{id:d.id})});softRender()},function(){});
    if(isAdmin){db.collection('threads').orderBy('lastAt','desc').onSnapshot(function(sn){threads=sn.docs.map(function(d){return Object.assign({},d.data(),{id:d.id})});softRender()},function(){})}
    render();
  }catch(e){failed=true;render()}
});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(function(){});
