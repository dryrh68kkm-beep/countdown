const firebaseConfig = {
  apiKey: "AIzaSyCBTiiZ14d9Ig6n1l90L1TU5n7lt1mHjxM",
  authDomain: "count-down-41ec0.firebaseapp.com",
  projectId: "count-down-41ec0",
  storageBucket: "count-down-41ec0.firebasestorage.app",
  messagingSenderId: "262870324894",
  appId: "1:262870324894:web:1200facddf266b4e510d8f"
};

let db=null, auth=null, USER=null;
let CFG={year:'',brand:'',groups:[]};
let TASKS=[];
let done={};
let ready={cfg:false,tasks:false};

const MS=86400000;
function d(s){const[y,m,dd]=s.split('-').map(Number);return new Date(y,m-1,dd);}
function diff(a,b){return Math.round((d(a)-d(b))/MS);}
function iso(t){return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');}
function shift(s,n){return iso(new Date(d(s).getTime()+n*MS));}
const THM=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const THD=['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'];
function thai(s){const t=d(s);return THD[t.getDay()]+' '+t.getDate()+' '+THM[t.getMonth()]+' '+(t.getFullYear()+543);}
function sd(s){const t=d(s);return t.getDate()+' '+THM[t.getMonth()];}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
function getActualToday(){ return iso(new Date()); } // real device date, read fresh every call — never mutated by UI
let actualToday=getActualToday();
let selectedDate=actualToday; // date the UI is currently showing — moves independently of actualToday
let followingToday=true; // becomes false once the user manually picks/navigates to a date

function checkDateRollover(){
  const now=getActualToday();
  if(now===actualToday)return;
  actualToday=now;
  if(!followingToday)return;
  selectedDate=actualToday;
  document.getElementById('todayLabel').textContent=thai(selectedDate);
  document.getElementById('datePick').value=selectedDate;
  build();
}
setInterval(checkDateRollover,60000);
document.addEventListener('visibilitychange',()=>{ if(!document.hidden)checkDateRollover(); });

let manualGroupId=null; // group id picked via the Home group selector; null = follow resolveActiveGroup()

function setSelectedDate(newDate){
  followingToday=(newDate===actualToday);
  selectedDate=newDate;
  document.getElementById('todayLabel').textContent=thai(selectedDate);
  document.getElementById('datePick').value=selectedDate;
  build();
}

function derive(g){
  return {d0:g.d0,d1:shift(g.d0,1),apply:shift(g.d0,2),chk:shift(g.d0,-1),
          banFrom:g.banFrom||shift(g.d0,-5),banTo:shift(g.d0,1)};
}
function setSync(ok,msg){
  const b=document.getElementById('syncBar');
  b.className='sync'+(ok?'':' off');
  document.getElementById('syncTxt').textContent=msg;
  document.getElementById('syncWho').textContent=USER?USER.email:'';
  const hb=document.getElementById('homeSyncBar');
  hb.className='homeSync'+(ok?'':' off');
  document.getElementById('homeSyncTxt').textContent=msg;
}

async function saveDone(){
  try{ await db.collection('stockcount').doc('progress').set({done:done}); }
  catch(e){ setSync(false,'บันทึกไม่สำเร็จ'); }
}
async function saveCfg(){
  try{ await db.collection('stockcount').doc('config').set(CFG); }
  catch(e){ setSync(false,'บันทึกไม่สำเร็จ'); }
}

function build(){
  if(!ready.cfg||!ready.tasks)return;
  document.getElementById('yearLabel').textContent='ตรวจนับประจำปี '+esc(CFG.year||'');
  document.getElementById('brandLine').textContent=CFG.brand||'';

  const alerts=[],today=[],over=[],soon=[];
  let gHTML='';

  (CFG.groups||[]).forEach(g=>{
    if(!g.d0)return;
    const D=derive(g), off=diff(selectedDate,D.d0), toCount=-off;

    if(diff(selectedDate,D.banFrom)>=0&&diff(selectedDate,D.banTo)<=0)
      alerts.push({h:'ห้าม RTV และ Transfer',s:g.id+' · '+sd(D.banFrom)+' ถึง '+sd(D.banTo)});
    if(selectedDate===D.apply)
      alerts.push({h:'ห้ามใช้ Adjust Code 22 และ 23',s:g.id+' · วัน Apply Stock'});
    if(selectedDate===D.chk)
      alerts.push({h:'ส่ง Checklist ก่อน 09.00 น.',s:g.id+' · ต้องผ่าน 95% ไม่งั้นรายงาน LP_StockTake ทันที'});

    let badge='',sub='',cls='';
    if(off<-15){badge='<span class="sml">เริ่มอีก</span><span class="big">'+(toCount-15)+'</span><span class="sml">วัน</span>';sub='Countdown เริ่ม '+sd(shift(D.d0,-15));cls='off';}
    else if(off<0){badge='<span class="sml">อีก</span><span class="big">'+toCount+'</span><span class="sml">วัน</span>';sub='นับ '+sd(D.d0)+' · Apply '+sd(D.apply);if(toCount<=5)cls='hot';}
    else if(off===0){badge='<span class="big">D1</span><span class="sml">วันนับ</span>';sub='นับ Stock room, Top stock, ลิ้นชัก';cls='now';}
    else if(off===1){badge='<span class="big">D2</span><span class="sml">วันนับ</span>';sub='นับ Sale floor, Loading, Transit';cls='now';}
    else if(off===2){badge='<span class="big">AP</span><span class="sml">Apply</span>';sub='Reconcile ก่อน 12.00 · Apply ก่อน 15.00';cls='now';}
    else{badge='<span class="big">✓</span><span class="sml">จบแล้ว</span>';sub='Apply '+sd(D.apply);cls='off';}

    gHTML+='<div class="gcard '+(cls==='off'?'off':'')+'">'+
      '<div class="gbadge '+(cls==='hot'?'hot':cls==='now'?'now':'')+'">'+badge+'</div>'+
      '<div class="ginfo"><div class="gname">'+esc(g.id)+' — '+esc(g.name)+'</div>'+
      '<div class="gsub">'+sub+'</div></div></div>';

    if(off>=-16&&off<=2){
      TASKS.forEach(t=>{
        const k=(CFG.year||'')+'|'+g.id+'#'+t.n, rec=done[k];
        const it={g:g.id,t:t,k:k,rec:rec,from:shift(D.d0,t.f),to:shift(D.d0,t.t)};
        if(off>=t.f&&off<=t.t)today.push(it);
        else if(off>t.t&&!rec)over.push(it);
        else if(t.f>off&&t.f<=off+3)soon.push(it);
      });
    }
  });

  document.getElementById('alerts').innerHTML=
    alerts.map(a=>'<div class="alert"><div class="h">'+a.h+'</div><div class="s">'+a.s+'</div></div>').join('');
  document.getElementById('groups').innerHTML=gHTML;
  paint('today',today,'ไม่มีงานตามกำหนดวันนี้');
  paint('over',over,'ไม่มีงานค้าง');
  paint('soon',soon,'ยังไม่มีงานใน 3 วันข้างหน้า');
  cnt('cToday',today);cnt('cOver',over);cnt('cSoon',soon);
  if(over.length)document.getElementById('secOver').open=true;
  renderHome();
}

function cnt(id,a){
  const dn=a.filter(i=>i.rec).length;
  document.getElementById(id).textContent=a.length?dn+' / '+a.length:'0';
}

function paint(id,arr,msg){
  const el=document.getElementById(id);
  if(!arr.length){el.innerHTML='<div class="empty">'+msg+'</div>';return;}
  el.innerHTML=arr.map(i=>{
    const t=i.t;
    let c='task';
    if(i.rec)c+=' done';
    else if(id==='over')c+=' late';
    else if(t.hard&&id==='today')c+=' must';
    const range=i.from===i.to?sd(i.from):sd(i.from)+' – '+sd(i.to);
    let by='';
    if(i.rec&&i.rec.by){
      const w=i.rec.at?new Date(i.rec.at):null;
      by='<div class="by">✓ '+esc(i.rec.by)+(w?' · '+w.getDate()+' '+THM[w.getMonth()]+' '+
         String(w.getHours()).padStart(2,'0')+':'+String(w.getMinutes()).padStart(2,'0'):'')+'</div>';
    }
    return '<div class="'+c+'" data-k="'+esc(i.k)+'" role="checkbox" aria-checked="'+(i.rec?'true':'false')+'" tabindex="0" aria-label="ทำเครื่องหมายว่าทำแล้ว: '+esc(t.x)+'">'+
      '<div class="box">✓</div><div class="tbody">'+
      '<div class="meta"><b>'+esc(i.g)+'</b> · ข้อ '+esc(t.n)+' · '+range+'</div>'+
      '<div class="txt">'+esc(t.x)+'</div>'+
      (t.note?'<div class="note '+(t.hard?'hard':'')+'">'+esc(t.note)+'</div>':'')+by+
      '</div></div>';
  }).join('');
}

/* ================= Countdown Home (Phase 2 — static) ================= */

/**
 * เลือกกลุ่มหลักที่ควรแสดง countdown บนหน้า Home
 * Priority: (1) กลุ่มที่ selectedDate อยู่ในช่วง D-15..Apply โดยเลือกกลุ่มที่ D1 ใกล้ selectedDate ที่สุด
 *           (2) ถ้าไม่มีกลุ่มไหน active ให้เลือก D1 ในอนาคตที่ใกล้ที่สุด
 *           (3) ถ้าทุกกลุ่มจบแล้ว ให้เลือกกลุ่มที่เพิ่งจบล่าสุด
 *           (4) ไม่มีกลุ่มที่มี d0 เลย → null
 */
function resolveActiveGroup(groups,selectedDate){
  const withD0=(groups||[]).filter(g=>g.d0);
  if(!withD0.length)return null;
  let inRange=null,inRangeAbs=Infinity;
  let upcoming=null,upcomingDiff=Infinity;
  let pastDone=null,pastDiff=Infinity;
  withD0.forEach(g=>{
    const D=derive(g), off=diff(selectedDate,D.d0);
    if(off>=-15&&off<=2){
      if(Math.abs(off)<inRangeAbs){inRange=g;inRangeAbs=Math.abs(off);}
    }else if(off<-15){
      if(-off<upcomingDiff){upcoming=g;upcomingDiff=-off;}
    }else{
      if(off<pastDiff){pastDone=g;pastDiff=off;}
    }
  });
  return inRange||upcoming||pastDone;
}

/**
 * คำนวณ countdown state ของ 1 กลุ่ม ณ selectedDate
 * stage: before | countdown | d1 | d2 | apply | completed
 */
function getCountdownState(group,selectedDate){
  if(!group)return null;
  const D=derive(group), off=diff(selectedDate,D.d0), toCount=-off;
  let stage,daysRemaining,label,targetDate=D.d0;
  if(off<-15){stage='before';daysRemaining=toCount-15;label='เริ่มนับอีก '+daysRemaining+' วัน';}
  else if(off<0){stage='countdown';daysRemaining=toCount;label='เหลืออีก '+daysRemaining+' วัน';}
  else if(off===0){stage='d1';daysRemaining=0;label='วันนับ D1';}
  else if(off===1){stage='d2';daysRemaining=0;label='วันนับ D2';targetDate=D.d1;}
  else if(off===2){stage='apply';daysRemaining=0;label='วัน Apply Stock';targetDate=D.apply;}
  else{stage='completed';daysRemaining=0;label='จบรอบแล้ว';targetDate=D.apply;}
  return {stage,daysRemaining,label,targetDate,selectedDate,group,D,off};
}

function renderGroupSelect(groups,activeId){
  const wrap=document.getElementById('groupSelectWrap');
  const sel=document.getElementById('groupSelect');
  if(groups.length<2){ wrap.classList.add('hide'); return; }
  wrap.classList.remove('hide');
  sel.innerHTML=groups.map(g=>
    '<option value="'+esc(g.id)+'"'+(g.id===activeId?' selected':'')+'>'+esc(g.id)+' — '+esc(g.name||'')+'</option>'
  ).join('');
}

function renderHome(){
  document.getElementById('homeYear').textContent='ตรวจนับประจำปี '+esc(CFG.year||'');
  document.getElementById('homeBrand').textContent=CFG.brand||'';

  const groups=CFG.groups||[];
  const resolved=resolveActiveGroup(groups,selectedDate);
  const manual=manualGroupId?groups.find(x=>x.id===manualGroupId&&x.d0):null;
  const g=manual||resolved;

  const empty=document.getElementById('homeEmpty');
  const dayNavRow=document.querySelector('.dayNavRow');
  const cta=document.getElementById('openToday');
  const backRow=document.getElementById('backTodayRow');

  backRow.classList.toggle('hide',selectedDate===actualToday);

  if(!g){
    empty.classList.remove('hide');
    dayNavRow.classList.add('hide');
    cta.classList.add('hide');
    document.getElementById('homeMsg').textContent='';
    document.getElementById('groupSelectWrap').classList.add('hide');
    return;
  }
  empty.classList.add('hide');
  dayNavRow.classList.remove('hide');
  cta.classList.remove('hide');
  renderGroupSelect(groups.filter(x=>x.d0),g.id);

  const st=getCountdownState(g,selectedDate);
  const big=(st.stage==='countdown'||st.stage==='before')?String(st.daysRemaining)
    :st.stage==='d1'?'D1':st.stage==='d2'?'D2':st.stage==='apply'?'AP':'✓';
  document.getElementById('calNumber').textContent=big;
  document.getElementById('calPhaseLabel').textContent=g.id+' — '+(g.name||'');
  document.getElementById('calDateSub').textContent=thai(selectedDate);
  document.getElementById('homeMsg').textContent=st.label;

  const b1=document.getElementById('calBehindNum1'),b2=document.getElementById('calBehindNum2');
  if(st.stage==='countdown'&&st.daysRemaining>1){
    b1.textContent=st.daysRemaining-1;
    b2.textContent=st.daysRemaining>2?st.daysRemaining-2:'';
  }else{
    b1.textContent='';b2.textContent='';
  }
}

function openSetupScreen(){
  renderSetup();document.getElementById('setup').classList.add('on');window.scrollTo(0,0);
}
document.getElementById('homeSettingsBtn').addEventListener('click',openSetupScreen);
document.getElementById('groupSelect').addEventListener('change',e=>{
  manualGroupId=e.target.value||null;
  renderHome();
});
document.getElementById('prevDay').addEventListener('click',()=>{
  setSelectedDate(shift(selectedDate,-1));
});
document.getElementById('nextDay').addEventListener('click',()=>{
  setSelectedDate(shift(selectedDate,1));
});
document.getElementById('backToday').addEventListener('click',()=>{
  setSelectedDate(actualToday);
});

document.getElementById('openToday').addEventListener('click',()=>{
  document.getElementById('home').classList.add('hide');
  document.getElementById('main').classList.remove('hide');
  document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('on',x.dataset.view==='Today'));
  document.getElementById('viewToday').classList.remove('hide');
  document.getElementById('viewFlow').classList.add('hide');
  window.scrollTo(0,0);
});
document.getElementById('backHome').addEventListener('click',()=>{
  document.getElementById('main').classList.add('hide');
  document.getElementById('home').classList.remove('hide');
  window.scrollTo(0,0);
});

function renderSetup(){
  document.getElementById('fYear').value=CFG.year||'';
  document.getElementById('fBrand').value=CFG.brand||'';
  document.getElementById('setupGroups').innerHTML=(CFG.groups||[]).map((g,i)=>{
    const D=g.d0?derive(g):null;
    return '<div class="srow"><h3>กลุ่มที่ '+(i+1)+'</h3>'+
      '<div class="fld"><label>รหัสกลุ่ม</label><input data-i="'+i+'" data-k="id" value="'+esc(g.id)+'"></div>'+
      '<div class="fld"><label>แผนกที่นับ</label><input data-i="'+i+'" data-k="name" value="'+esc(g.name)+'"></div>'+
      '<div class="fld"><label>วันนับ Day 1</label><input type="date" data-i="'+i+'" data-k="d0" value="'+esc(g.d0)+'"></div>'+
      '<div class="fld"><label>วันเริ่มห้าม RTV และ Transfer</label><input type="date" data-i="'+i+'" data-k="banFrom" value="'+esc(D?D.banFrom:(g.banFrom||''))+'"></div>'+
      (D?'<div class="calc">คำนวณอัตโนมัติ · Day 2 = '+sd(D.d1)+' · Apply = '+sd(D.apply)+
        ' · ส่ง Checklist = '+sd(D.chk)+' · Countdown เริ่ม '+sd(shift(D.d0,-15))+'</div>'
       :'<div class="calc">ยังไม่ได้ตั้งวันนับ Day 1</div>')+
      '<button class="del" data-del="'+i+'">ลบกลุ่มนี้</button></div>';
  }).join('');
}

document.getElementById('setup').addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset.k!==undefined&&t.dataset.i!==undefined){
    CFG.groups[+t.dataset.i][t.dataset.k]=t.value;
    if(t.dataset.k==='d0')renderSetup();
  }
  if(t.id==='fYear')CFG.year=t.value;
  if(t.id==='fBrand')CFG.brand=t.value;
});
document.getElementById('setup').addEventListener('click',e=>{
  const del=e.target.dataset.del;
  if(del!==undefined){CFG.groups.splice(+del,1);renderSetup();}
});
document.getElementById('addGroup').addEventListener('click',()=>{
  const last=CFG.groups.length?CFG.groups[CFG.groups.length-1]:null;
  const base=(last&&last.d0)?last.d0:iso(new Date());
  CFG.groups.push({id:'G'+(CFG.groups.length+1),name:'ระบุแผนก',d0:shift(base,14),banFrom:shift(base,9)});
  renderSetup();
});
document.getElementById('openSetup').addEventListener('click',openSetupScreen);
document.getElementById('saveSetup').addEventListener('click',async()=>{
  await saveCfg();document.getElementById('setup').classList.remove('on');build();window.scrollTo(0,0);
});

function cleanJson(raw){
  let s=String(raw);
  s=s.replace(/[“”„‟″]/g,'"');   // อัญประกาศคู่โค้ง
  s=s.replace(/[‘’‚‛′]/g,"'");   // อัญประกาศเดี่ยวโค้ง
  s=s.replace(/[‐-―−]/g,'-');              // ขีดยาวและลบ
  s=s.replace(/[   ﻿]/g,' ');         // ช่องว่างพิเศษ
  s=s.trim();
  const a=s.indexOf('['), o=s.indexOf('{');
  let start=-1;
  if(a>=0&&o>=0)start=Math.min(a,o); else start=Math.max(a,o);
  if(start>0)s=s.slice(start);
  const la=s.lastIndexOf(']'), lo=s.lastIndexOf('}');
  const end=Math.max(la,lo);
  if(end>=0&&end<s.length-1)s=s.slice(0,end+1);
  return s;
}

/* ================= tabs + flow ================= */
let FLOW=null;

document.querySelectorAll('.tab').forEach(b=>{
  b.addEventListener('click',()=>{
    document.querySelectorAll('.tab').forEach(x=>x.classList.remove('on'));
    b.classList.add('on');
    document.getElementById('viewToday').classList.toggle('hide',b.dataset.view!=='Today');
    document.getElementById('viewFlow').classList.toggle('hide',b.dataset.view!=='Flow');
    window.scrollTo(0,0);
  });
});

function renderFlow(){
  const el=document.getElementById('flowBody');
  if(!FLOW){
    el.innerHTML='<div class="empty">ยังไม่มีข้อมูลผังงาน ให้ผู้ดูแลนำเข้าก่อน</div>';
    return;
  }
  let h='';
  if(FLOW.intro) h+='<p class="lead" style="margin:16px 0 0">'+esc(FLOW.intro)+'</p>';

  if(Array.isArray(FLOW.roles)&&FLOW.roles.length){
    h+='<div class="fsec"><h2>ใครทำอะไร</h2><p class="lead">'+
       esc(FLOW.rolesLead||'')+'</p>';
    FLOW.roles.forEach((r,i)=>{
      h+='<div class="role"><div class="rn">'+(i+1)+'</div><div>'+
         '<div class="rt">'+esc(r.name)+'</div>'+
         '<div class="rd">'+esc(r.do)+'</div></div></div>';
    });
    h+='</div>';
  }

  if(Array.isArray(FLOW.steps)&&FLOW.steps.length){
    h+='<div class="fsec"><h2>ลำดับงาน</h2><p class="lead">'+
       esc(FLOW.stepsLead||'')+'</p>';
    FLOW.steps.forEach((s,i)=>{
      h+='<div class="step">'+
         '<div class="sh"><div class="sn">'+esc(s.n!==undefined?s.n:(i+1))+'</div>'+
         '<div class="st">'+esc(s.title)+'</div></div>'+
         (s.who?'<div class="sw">'+esc(s.who)+'</div>':'')+
         '<div class="sd">'+esc(s.detail||'')+'</div>'+
         (s.warn?'<div class="sx warn">'+esc(s.warn)+'</div>':'')+
         (s.stop?'<div class="sx stop">'+esc(s.stop)+'</div>':'')+
         '</div>';
      if(i<FLOW.steps.length-1) h+='<div class="arrowdown">▼</div>';
    });
    h+='</div>';
  }

  if(Array.isArray(FLOW.numbers)&&FLOW.numbers.length){
    h+='<div class="fsec"><h2>ตัวเลขที่ต้องจำ</h2><p class="lead">'+
       esc(FLOW.numbersLead||'')+'</p>';
    FLOW.numbers.forEach(n=>{
      h+='<div class="fnum"><div class="k">'+esc(n.k)+'</div>'+
         '<div class="v">'+esc(n.v)+'</div>'+
         (n.n?'<div class="n">'+esc(n.n)+'</div>':'')+'</div>';
    });
    h+='</div>';
  }
  el.innerHTML=h;
}

document.getElementById('btnImport').addEventListener('click',async()=>{
  const el=document.getElementById('taskJson');
  const msg=document.getElementById('importMsg');
  const raw=el.value;
  if(!raw.trim()){
    msg.style.color='var(--danger)';
    msg.textContent='ยังไม่ได้วางข้อความ';
    return;
  }
  let obj;
  try{ obj=JSON.parse(cleanJson(raw)); }
  catch(e){
    const m=/position (\d+)/.exec(e.message);
    let hint='';
    if(m){
      const p=+m[1], s=cleanJson(raw);
      hint=' ใกล้ตัวอักษรที่ '+p+' คือ ... '+s.slice(Math.max(0,p-25),p+25)+' ...';
    }
    msg.style.color='var(--danger)';
    msg.textContent='อ่านข้อความไม่ได้'+hint;
    return;
  }
  msg.style.color='var(--body)';
  msg.textContent='กำลังนำเข้า';
  try{
    if(Array.isArray(obj)){
      obj.forEach(t=>{ if(t.n===undefined||t.f===undefined||t.t===undefined||!t.x)throw new Error('bad'); });
      await db.collection('stockcount').doc('tasks').set({items:obj});
      msg.style.color='#15803D';
      msg.textContent='นำเข้ารายการงานสำเร็จ '+obj.length+' ข้อ';
    }else if(obj&&Array.isArray(obj.groups)){
      obj.groups.forEach(g=>{ if(!g.id||!g.d0)throw new Error('bad'); });
      CFG={year:obj.year||CFG.year||'',brand:obj.brand||CFG.brand||'',groups:obj.groups};
      await db.collection('stockcount').doc('config').set(CFG);
      renderSetup();
      msg.style.color='#15803D';
      msg.textContent='นำเข้าการตั้งค่าสำเร็จ '+obj.groups.length+' กลุ่ม';
    }else if(obj&&(Array.isArray(obj.steps)||Array.isArray(obj.roles))){
      await db.collection('stockcount').doc('flow').set(obj);
      msg.style.color='#15803D';
      msg.textContent='นำเข้าผังงานสำเร็จ';
    }else{
      throw new Error('unknown');
    }
    el.value='';
  }catch(e){
    msg.style.color='var(--danger)';
    msg.textContent=(e.message==='bad'||e.message==='unknown')
      ? 'รูปแบบข้อมูลไม่ถูกต้อง ต้องเป็นรายการงาน หรือการตั้งค่าที่มี groups'
      : ('นำเข้าไม่สำเร็จ '+(e.code||e.message));
  }
});

document.getElementById('main').addEventListener('click',async e=>{
  const el=e.target.closest('.task');
  if(!el)return;
  const k=el.dataset.k;
  if(done[k])delete done[k];
  else done[k]={by:USER?USER.email.split('@')[0]:'',at:Date.now()};
  build();await saveDone();
});
document.getElementById('main').addEventListener('keydown',e=>{
  if(e.key!=='Enter'&&e.key!==' ')return;
  const el=e.target.closest('.task');
  if(!el)return;
  e.preventDefault();
  el.click();
});
document.getElementById('datePick').addEventListener('change',e=>{
  if(!e.target.value)return;
  setSelectedDate(e.target.value);
});
document.getElementById('resetBtn').addEventListener('click',async()=>{
  if(!confirm('ล้างเครื่องหมายทั้งหมดของทุกคน ยืนยันหรือไม่'))return;
  done={};build();await saveDone();
});
document.getElementById('btnLogout').addEventListener('click',async()=>{
  try{await auth.signOut();}catch(e){}
  location.reload();
});

function showErr(m){
  const e=document.getElementById('loginErr');
  e.textContent=m;e.classList.remove('hide');
}

if(typeof firebase==='undefined'){
  document.getElementById('btnLogin').disabled=true;
  showErr('โหลดระบบไม่สำเร็จ ตรวจสอบอินเทอร์เน็ต');
}else{
  firebase.initializeApp(firebaseConfig);
  auth=firebase.auth();
  db=firebase.firestore();
  try{ db.enablePersistence({synchronizeTabs:true}).catch(()=>{}); }catch(e){}

  document.getElementById('btnLogin').addEventListener('click',async()=>{
    const em=document.getElementById('inEmail').value.trim();
    const pw=document.getElementById('inPass').value;
    if(!em||!pw){showErr('กรอกอีเมลและรหัสผ่านให้ครบ');return;}
    document.getElementById('loginErr').classList.add('hide');
    document.getElementById('btnLogin').disabled=true;
    try{ await auth.signInWithEmailAndPassword(em,pw); }
    catch(err){
      const m={'auth/invalid-credential':'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
               'auth/invalid-email':'รูปแบบอีเมลไม่ถูกต้อง',
               'auth/user-not-found':'ไม่พบผู้ใช้นี้',
               'auth/wrong-password':'รหัสผ่านไม่ถูกต้อง',
               'auth/too-many-requests':'ลองผิดหลายครั้ง รอสักครู่แล้วลองใหม่',
               'auth/unauthorized-domain':'โดเมนนี้ยังไม่ได้อนุญาต ให้ผู้ดูแลเพิ่มใน Authorized domains',
               'auth/network-request-failed':'เชื่อมต่อเครือข่ายไม่ได้'}[err.code];
      showErr(m||('เข้าสู่ระบบไม่สำเร็จ '+err.code));
      document.getElementById('btnLogin').disabled=false;
    }
  });
  document.getElementById('inPass').addEventListener('keydown',e=>{
    if(e.key==='Enter')document.getElementById('btnLogin').click();
  });

  auth.onAuthStateChanged(u=>{
    if(!u)return;
    USER=u;
    document.getElementById('login').classList.add('hide');
    document.getElementById('home').classList.remove('hide');
    document.getElementById('todayLabel').textContent=thai(selectedDate);
    document.getElementById('datePick').value=selectedDate;
    setSync(true,'ซิงค์กับทีมแล้ว');

    db.collection('stockcount').doc('tasks').onSnapshot(s=>{
      TASKS=(s.exists&&s.data().items)?s.data().items:[];
      ready.tasks=true;
      if(!TASKS.length)setSync(false,'ยังไม่มีข้อมูลงาน ให้ผู้ดูแลนำเข้าก่อน');
      else setSync(true,'ซิงค์กับทีมแล้ว');
      build();
    },()=>setSync(false,'อ่านข้อมูลงานไม่ได้ ตรวจสอบ Rules'));

    db.collection('stockcount').doc('config').onSnapshot(s=>{
      if(s.exists)CFG=s.data();
      ready.cfg=true;build();
    },()=>setSync(false,'อ่านการตั้งค่าไม่ได้ ตรวจสอบ Rules'));

    db.collection('stockcount').doc('flow').onSnapshot(s=>{
      FLOW = s.exists ? s.data() : null;
      renderFlow();
    },()=>{ FLOW=null; renderFlow(); });

    db.collection('stockcount').doc('progress').onSnapshot(s=>{
      done=(s.exists?(s.data()||{}).done:null)||{};
      build();
      if(TASKS.length)setSync(true,'ซิงค์กับทีมแล้ว');
    },()=>setSync(false,'อ่านความคืบหน้าไม่ได้'));
  });
}
