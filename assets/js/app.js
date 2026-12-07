/* Take Your Meds — interactive front-end demo
   Data is stored in this browser with localStorage. No medical recommendations are generated. */
(() => {
  'use strict';

  const STORAGE_KEY = 'takeYourMedsDemo_v1';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  };
  const dateOffset = (days) => {
    const d = new Date(); d.setDate(d.getDate() - days);
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  };
  const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2,7)}`;
  const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const fmtDate = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
  const fmtTime = (time) => {
    const [h,m] = time.split(':').map(Number); const d = new Date(); d.setHours(h,m,0,0);
    return d.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
  };
  const nowTime = () => { const d=new Date(); return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`; };
  const timeToDate = (date, time) => new Date(`${date}T${time}:00`);
  const dayName = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined,{weekday:'short'});
  const iconFor = (medicine) => medicine.icon || 'pill';
  const iconMarkup = (medicine, extra='') => `<span class="medicine-mark ${escapeHTML(iconFor(medicine))} ${extra}">${({pill:'◒',capsule:'▰',drop:'♢',sun:'☼'})[iconFor(medicine)] || '◒'}</span>`;

  function makeSeedData() {
    const courses = [
      {id:'course-a',name:'Daily Wellness Plan',startDate:dateOffset(4),duration:21,createdAt:new Date().toISOString()},
      {id:'course-b',name:'Vitamin Routine',startDate:dateOffset(2),duration:30,createdAt:new Date().toISOString()}
    ];
    const medicines = [
      {id:'med-a',courseId:'course-a',name:'Vitamin C',dosage:'500 mg',times:['08:30','20:00'],instructions:'Take with a glass of water.',icon:'capsule'},
      {id:'med-b',courseId:'course-a',name:'Daily Supplement',dosage:'1 tablet',times:['09:00'],instructions:'Follow the instructions on your prescription.',icon:'pill'},
      {id:'med-c',courseId:'course-b',name:'Omega 3',dosage:'1 softgel',times:['13:00'],instructions:'Take with food, as prescribed.',icon:'drop'},
      {id:'med-d',courseId:'course-b',name:'Vitamin D',dosage:'1 capsule',times:['19:00'],instructions:'Use the schedule provided by your clinician.',icon:'sun'}
    ];
    const history = [];
    const add = (daysAgo, medId, time, status) => {
      const med=medicines.find(m=>m.id===medId), course=courses.find(c=>c.id===med.courseId);
      const date=dateOffset(daysAgo);
      history.push({id:uid(),date,time,medicineId:med.id,medicineName:med.name,courseName:course.name,status,actionAt:new Date(`${date}T${time}:00`).toISOString()});
    };
    add(0,'med-a','08:30','taken');
    add(1,'med-a','08:30','taken'); add(1,'med-c','13:00','taken');
    add(2,'med-a','08:30','taken'); add(2,'med-d','19:00','skipped');
    add(3,'med-b','09:00','taken'); add(3,'med-c','13:00','taken');
    add(4,'med-a','08:30','taken'); add(4,'med-d','19:00','taken');
    add(5,'med-b','09:00','skipped'); add(5,'med-c','13:00','taken');
    add(6,'med-a','08:30','taken');
    return {courses,medicines,history,snoozes:{}};
  }

  function loadState() {
    try {
      const raw=localStorage.getItem(STORAGE_KEY);
      if (!raw) return makeSeedData();
      const parsed=JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.courses) || !Array.isArray(parsed.medicines) || !Array.isArray(parsed.history)) return makeSeedData();
      return {...parsed,snoozes:parsed.snoozes || {}};
    } catch (error) {
      console.warn('Could not load demo data; using fresh sample data.', error);
      return makeSeedData();
    }
  }
  let state=loadState();
  let currentPage='dashboard';
  let toastTimer;
  const notifiedKeys=new Set();

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY,JSON.stringify(state)); }
    catch (error) { showToast('Storage is unavailable. Your changes may not persist.'); console.error(error); }
  }
  const getCourse = (id) => state.courses.find(c=>c.id===id);
  const getMedicine = (id) => state.medicines.find(m=>m.id===id);
  function courseEnd(course) {
    const end=new Date(`${course.startDate}T12:00:00`); end.setDate(end.getDate()+Number(course.duration)-1); return end;
  }
  function courseIsActive(course, reference=new Date()) {
    if (!course) return false;
    const start=new Date(`${course.startDate}T00:00:00`), end=courseEnd(course); end.setHours(23,59,59,999);
    return reference>=start && reference<=end;
  }
  function doseKey(date,medId,time) { return `${date}|${medId}|${time}`; }
  function doseStatus(date,medId,time) {
    const key=doseKey(date,medId,time);
    const finalAction=[...state.history].reverse().find(h=>h.date===date && h.medicineId===medId && h.time===time && ['taken','skipped'].includes(h.status));
    if (finalAction) return finalAction.status;
    const snoozeUntil=state.snoozes[key];
    if (snoozeUntil && Number(snoozeUntil)>Date.now()) return 'snoozed';
    const scheduled=timeToDate(date,time);
    const effectiveTime=snoozeUntil ? new Date(Number(snoozeUntil)) : scheduled;
    if (new Date()>new Date(effectiveTime.getTime()+60*60*1000)) return 'missed';
    return 'pending';
  }
  function getTodayDoses() {
    const date=todayISO(), doses=[];
    state.medicines.forEach(med=>{
      const course=getCourse(med.courseId);
      if (!courseIsActive(course) || !med.times?.length) return;
      med.times.forEach(time=>doses.push({date,time,medicine:med,course,status:doseStatus(date,med.id,time),key:doseKey(date,med.id,time)}));
    });
    return doses.sort((a,b)=>a.time.localeCompare(b.time)||a.medicine.name.localeCompare(b.medicine.name));
  }
  function showToast(message, symbol='✓') {
    const region=$('#toast-region'); const item=document.createElement('div'); item.className='toast'; item.innerHTML=`<span>${symbol}</span><div>${escapeHTML(message)}</div>`; region.appendChild(item);
    setTimeout(()=>item.remove(),3400);
  }
  function statusPill(status) {
    const labels={taken:'Taken',pending:'Pending',missed:'Missed',skipped:'Skipped',snoozed:'Snoozed'};
    return `<span class="status-pill status-${status}">${labels[status]||status}</span>`;
  }
  function navigate(page) {
    if (!$('#page-'+page)) return;
    currentPage=page;
    $$('.page').forEach(el=>el.classList.toggle('active',el.id==='page-'+page));
    $$('.nav-item').forEach(el=>el.classList.toggle('active',el.dataset.page===page));
    const label={dashboard:'Dashboard',medicines:'My medicines',reminders:'Reminders',history:'Medication history',reports:'Reports & insights'}[page]||'Dashboard';
    $('#breadcrumb-current').textContent=label;
    $('#sidebar').classList.remove('open');
    renderAll();
    window.scrollTo({top:0,behavior:'smooth'});
  }
  function updateHeader() {
    const date=new Date();
    $('#today-label').textContent=date.toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'});
    const hour=date.getHours(); $('#greeting').textContent=`${hour<12?'GOOD MORNING':hour<17?'GOOD AFTERNOON':'GOOD EVENING'}, JORDAN`;
  }

  function renderDashboard() {
    const doses=getTodayDoses();
    const medicines=state.medicines.filter(m=>courseIsActive(getCourse(m.courseId)));
    const count=(s)=>doses.filter(d=>d.status===s).length;
    const taken=count('taken'),pending=count('pending'),missed=count('missed'),skipped=count('skipped'),snoozed=count('snoozed');
    const attention=pending+missed+snoozed;
    $('#stat-medicines').textContent=medicines.length;
    $('#stat-scheduled').textContent=doses.length;
    $('#stat-taken').textContent=taken;
    $('#stat-attention').textContent=attention;
    $('#taken-percent').textContent=`${doses.length?Math.round(taken/doses.length*100):0}%`;
    $('#schedule-completed').textContent=taken+skipped;
    $('#schedule-total').textContent=doses.length;
    $('#schedule-progress').style.width=`${doses.length?Math.round((taken+skipped)/doses.length*100):0}%`;
    $('#adherence-value').textContent=`${doses.length?Math.round(taken/doses.length*100):0}%`;
    $('#adherence-donut').style.setProperty('--taken',`${doses.length?taken/doses.length*100:0}%`);
    $('#legend-taken').textContent=taken;
    $('#legend-pending').textContent=pending+snoozed;
    $('#legend-skipped').textContent=skipped+missed;
    $('#adherence-insight').textContent=doses.length===0?'Add your first medicine to start tracking your routine.':taken===doses.length?'Wonderful consistency — all scheduled doses are marked complete.':`${taken} of ${doses.length} scheduled doses are marked as taken. Keep following your prescribed routine.`;
    $('#reminder-nav-count').textContent=pending+missed+snoozed;
    $('#dashboard-empty').hidden=doses.length>0;
    $('#today-schedule').innerHTML=doses.slice(0,6).map(d=>{
      const quick=d.status==='pending'||d.status==='missed'?`<button class="dose-action-mini" data-dose-action="taken" data-key="${escapeHTML(d.key)}">Mark taken</button>`:statusPill(d.status);
      return `<div class="dose-row"><div class="dose-time">${fmtTime(d.time)}</div>${iconMarkup(d.medicine)}<div class="dose-info"><strong>${escapeHTML(d.medicine.name)}</strong><small>${escapeHTML(d.medicine.dosage)} · ${escapeHTML(d.course.name)}</small></div>${quick}</div>`;
    }).join('');
    $('#course-grid').innerHTML=state.courses.length?state.courses.slice(0,4).map(c=>{
      const meds=state.medicines.filter(m=>m.courseId===c.id).length;
      const active=courseIsActive(c);
      const elapsed=Math.max(0,Math.min(100,Math.round((Date.now()-new Date(`${c.startDate}T00:00:00`).getTime())/(Number(c.duration)*86400000)*100)));
      return `<div class="course-card"><span class="course-symbol">✚</span><div class="course-info"><strong>${escapeHTML(c.name)}</strong><small>${meds} medicine${meds===1?'':'s'} · ${active?'Active':'Not active'} · Ends ${fmtDate(new Date(courseEnd(c)).toISOString().slice(0,10))}</small></div><span class="course-progress">${active?`${elapsed}%`:'—'}</span></div>`;
    }).join(''):'<div class="empty-state"><span>✧</span><strong>No courses yet</strong><p>Create a course to organise your medicines.</p></div>';
  }

  function renderCourseOptions(selected='') {
    return state.courses.map(c=>`<option value="${escapeHTML(c.id)}" ${c.id===selected?'selected':''}>${escapeHTML(c.name)}</option>`).join('');
  }
  function renderMedicines() {
    const search=$('#medicine-search').value.trim().toLowerCase();
    const courseFilter=$('#course-filter').value;
    const activeFilter=$('#medicine-status-filter').value;
    const visible=state.medicines.filter(m=>{
      const course=getCourse(m.courseId); const matchesSearch=[m.name,m.dosage,m.instructions,course?.name].join(' ').toLowerCase().includes(search);
      return matchesSearch&&(courseFilter==='all'||m.courseId===courseFilter)&&(activeFilter==='all'||courseIsActive(course));
    });
    $('#medicine-grid').innerHTML=visible.length?visible.map(m=>{
      const course=getCourse(m.courseId); const times=[...m.times].sort();
      return `<article class="medicine-card"><div class="medicine-card-top">${iconMarkup(m)}<div class="medicine-title"><h3>${escapeHTML(m.name)}</h3><p>${escapeHTML(m.dosage)} · ${times.length} time${times.length===1?'':'s'} daily</p></div><button class="card-more" data-edit-medicine="${escapeHTML(m.id)}" aria-label="Edit ${escapeHTML(m.name)}">···</button></div><div class="medicine-tags">${times.map(t=>`<span class="soft-tag">◷ ${fmtTime(t)}</span>`).join('')}<span class="soft-tag">${courseIsActive(course)?'Active course':'Inactive course'}</span></div><div class="medicine-instruction">${escapeHTML(m.instructions||'No additional instructions added.')}</div><div class="medicine-card-bottom"><span class="medicine-course-label">${escapeHTML(course?.name||'Unassigned course')}</span><div class="card-actions"><button class="mini-action" data-edit-medicine="${escapeHTML(m.id)}">Edit</button><button class="mini-action" data-delete-medicine="${escapeHTML(m.id)}">Delete</button></div></div></article>`;
    }).join(''):'<div class="empty-state" style="grid-column:1/-1"><span>▤</span><strong>No medicines found</strong><p>Add a medicine or adjust your search and filters.</p><button class="text-button" data-open-medicine>Add medicine →</button></div>';
    $('#course-filter').innerHTML='<option value="all">All courses</option>'+renderCourseOptions(courseFilter==='all'?'':courseFilter);
    $('#course-table-wrap').innerHTML=state.courses.length?`<div class="table-scroll"><table class="course-table"><thead><tr><th>COURSE NAME</th><th>START DATE</th><th>DURATION</th><th>MEDICINES</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>${state.courses.map(c=>{const n=state.medicines.filter(m=>m.courseId===c.id).length;return `<tr><td>${escapeHTML(c.name)}</td><td>${fmtDate(c.startDate)}</td><td>${c.duration} days</td><td>${n}</td><td><span class="status-pill ${courseIsActive(c)?'status-taken':'status-pending'}">${courseIsActive(c)?'Active':'Not active'}</span></td><td><div class="table-actions"><button data-edit-course="${escapeHTML(c.id)}">Edit</button><button data-delete-course="${escapeHTML(c.id)}">Delete</button></div></td></tr>`;}).join('')}</tbody></table></div>`:'<div class="empty-state"><span>✚</span><strong>No courses created</strong><p>Create a course before adding a medicine.</p></div>';
  }

  function renderReminders() {
    const doses=getTodayDoses();
    const counts={pending:0,taken:0,missed:0}; doses.forEach(d=>{if(counts[d.status]!==undefined)counts[d.status]++;});
    $('#reminder-pending').textContent=counts.pending+doses.filter(d=>d.status==='snoozed').length;
    $('#reminder-taken').textContent=counts.taken;
    $('#reminder-missed').textContent=counts.missed;
    $('#reminder-date-pill').textContent=new Date().toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}).toUpperCase();
    $('#reminder-list').innerHTML=doses.length?doses.map(d=>{
      const actions=(d.status==='pending'||d.status==='missed')?`<div class="reminder-actions"><button class="action-take" data-dose-action="taken" data-key="${escapeHTML(d.key)}">✓ Taken</button><button class="action-skip" data-dose-action="skipped" data-key="${escapeHTML(d.key)}">Skip</button><button class="action-snooze" data-dose-action="snooze" data-key="${escapeHTML(d.key)}">+10 min</button></div>`:statusPill(d.status);
      const snoozed=d.status==='snoozed'?' · Snoozed for 10 minutes':'';
      return `<div class="reminder-item"><div class="reminder-time">${fmtTime(d.time)}</div>${iconMarkup(d.medicine)}<div class="reminder-details"><strong>${escapeHTML(d.medicine.name)}</strong><small>${escapeHTML(d.medicine.dosage)} · ${escapeHTML(d.course.name)}${snoozed}</small></div>${actions}</div>`;
    }).join(''):'<div class="empty-state"><span>◷</span><strong>No reminders scheduled</strong><p>Add a medicine with at least one daily time to see reminders here.</p><button class="text-button" data-open-medicine>Add medicine →</button></div>';
  }

  function renderHistory() {
    const search=$('#history-search').value.trim().toLowerCase();
    const status=$('#history-status').value;
    const range=$('#history-range').value;
    const minDate=range==='all'?null:dateOffset(Number(range)-1);
    const rows=[...state.history].filter(h=>{
      return (!minDate||h.date>=minDate)&&(status==='all'||h.status===status)&&[h.medicineName,h.courseName].join(' ').toLowerCase().includes(search);
    }).sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));
    $('#history-count-label').textContent=`${rows.length} record${rows.length===1?'':'s'} found`;
    $('#history-empty').hidden=rows.length>0;
    $('#history-table-body').innerHTML=rows.map(h=>{
      const med=getMedicine(h.medicineId)||{name:h.medicineName,icon:'pill'};
      return `<tr><td><div class="history-med">${iconMarkup(med)}<div><strong>${escapeHTML(h.medicineName)}</strong><small>${escapeHTML(h.medicineId===med.id?med.dosage:'Medication')}</small></div></div></td><td>${fmtDate(h.date)}<br><span style="color:#a0adb5;font-size:9px">${fmtTime(h.time)}</span></td><td>${escapeHTML(h.courseName||'—')}</td><td>${statusPill(h.status)}</td></tr>`;
    }).join('');
  }

  function renderReports() {
    const dates=Array.from({length:7},(_,i)=>dateOffset(6-i));
    const week=state.history.filter(h=>dates.includes(h.date));
    const taken=week.filter(h=>h.status==='taken').length, skipped=week.filter(h=>h.status==='skipped').length, snoozed=week.filter(h=>h.status==='snoozed').length;
    const total=taken+skipped, adherence=total?Math.round(taken/total*100):0;
    $('#weekly-adherence').textContent=`${adherence}%`;
    $('#weekly-meter').style.width=`${adherence}%`;
    $('#report-taken').textContent=taken; $('#report-skipped').textContent=skipped; $('#report-snoozed').textContent=snoozed;
    $('#weekly-trend').textContent=total?`${total} ACTION${total===1?'':'S'} LOGGED`:'NO ACTIVITY YET';
    $('#report-insight').textContent=total?`You marked ${taken} of ${total} recorded doses as taken during the last 7 days. Keep building a routine that follows your prescribed instructions.`:'Your report will become more useful as you record medication activity.';
    const values=dates.map(date=>({date,taken:week.filter(h=>h.date===date&&h.status==='taken').length,skipped:week.filter(h=>h.date===date&&h.status==='skipped').length}));
    const max=Math.max(3,...values.map(v=>v.taken+v.skipped));
    $('#weekly-chart').innerHTML=values.map(v=>{
      const takenHeight=v.taken/max*100,skipHeight=v.skipped/max*100;
      return `<div class="bar-column"><span class="bar-value">${v.taken+v.skipped||''}</span><div class="bar-stack"><div class="bar-skipped" style="height:${skipHeight}%"></div><div class="bar-taken" style="height:${takenHeight}%"></div></div><span class="bar-label">${dayName(v.date)}</span></div>`;
    }).join('');
  }

  function renderAll() {
    updateHeader();
    renderDashboard();
    renderMedicines();
    renderReminders();
    renderHistory();
    renderReports();
  }

  function showModal(title, eyebrow, content) {
    $('#modal-title').textContent=title;
    $('#modal-eyebrow').textContent=eyebrow;
    $('#modal-content').innerHTML=content;
    $('#modal-backdrop').hidden=false;
    document.body.style.overflow='hidden';
  }
  function closeModal() { $('#modal-backdrop').hidden=true; document.body.style.overflow=''; }
  function showFormError(message) {
    const old=$('#modal-error'); if(old) old.remove();
    const box=document.createElement('div'); box.id='modal-error'; box.className='form-error'; box.textContent=message;
    $('#modal-content').prepend(box);
  }

  function openMedicineForm(medicineId='') {
    if (!state.courses.length) { openCourseForm(); showToast('Create a medication course first.','!'); return; }
    const med=medicineId?getMedicine(medicineId):null;
    const content=`<form id="medicine-form" novalidate><div class="form-grid">
      <div class="form-field full"><label for="med-name">Medicine name *</label><input id="med-name" name="name" maxlength="70" required placeholder="e.g. Vitamin C" value="${escapeHTML(med?.name||'')}" /></div>
      <div class="form-field"><label for="med-dosage">Dosage / strength *</label><input id="med-dosage" name="dosage" maxlength="40" required placeholder="e.g. 500 mg" value="${escapeHTML(med?.dosage||'')}" /></div>
      <div class="form-field"><label for="med-course">Medication course *</label><select id="med-course" name="courseId" required>${renderCourseOptions(med?.courseId||state.courses[0].id)}</select></div>
      <div class="form-field full"><label for="med-times">Daily reminder times *</label><input id="med-times" name="times" required placeholder="08:00, 14:00, 20:00" value="${escapeHTML(med?.times.join(', ')||'')}" /><span class="form-hint">Enter one or more 24-hour times separated by commas (example: 08:00, 20:30).</span></div>
      <div class="form-field full"><label for="med-instructions">Instructions (optional)</label><textarea id="med-instructions" name="instructions" maxlength="180" placeholder="Enter instructions from your prescription">${escapeHTML(med?.instructions||'')}</textarea></div>
    </div><div class="modal-actions"><button type="button" class="button button-muted" data-close-modal>Cancel</button><button type="submit" class="button button-primary">${med?'Save changes':'Add medicine'}</button></div></form>`;
    showModal(med?'Edit medicine':'Add a medicine','MEDICINE DETAILS',content);
    $('#medicine-form').addEventListener('submit',event=>{
      event.preventDefault();
      const name=$('#med-name').value.trim(),dosage=$('#med-dosage').value.trim(),courseId=$('#med-course').value,instructions=$('#med-instructions').value.trim();
      const rawTimes=$('#med-times').value.split(',').map(t=>t.trim()).filter(Boolean);
      if(!name||!dosage||!courseId||!rawTimes.length){showFormError('Please complete all required fields.');return;}
      if(!rawTimes.every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t))){showFormError('Enter valid 24-hour times, such as 08:00 or 19:30.');return;}
      const times=[...new Set(rawTimes)].sort();
      const duplicate=state.medicines.some(m=>m.id!==medicineId&&m.courseId===courseId&&m.name.toLowerCase()===name.toLowerCase());
      if(duplicate){showFormError('A medicine with this name already exists in the selected course.');return;}
      if(med){Object.assign(med,{name,dosage,courseId,times,instructions});}
      else state.medicines.push({id:uid(),name,dosage,courseId,times,instructions,icon:['pill','capsule','drop','sun'][state.medicines.length%4]});
      saveState();closeModal();renderAll();showToast(med?'Medicine details updated.':'Medicine added to your plan.');
    });
  }

  function openCourseForm(courseId='') {
    const course=courseId?getCourse(courseId):null;
    const content=`<form id="course-form" novalidate><div class="form-grid"><div class="form-field full"><label for="course-name">Course name *</label><input id="course-name" maxlength="70" required placeholder="e.g. Daily Wellness Plan" value="${escapeHTML(course?.name||'')}" /></div><div class="form-field"><label for="course-start">Start date *</label><input id="course-start" type="date" required value="${escapeHTML(course?.startDate||todayISO())}" /></div><div class="form-field"><label for="course-duration">Duration (days) *</label><input id="course-duration" type="number" min="1" max="3650" required value="${escapeHTML(course?.duration||14)}" /></div></div><div class="modal-actions"><button type="button" class="button button-muted" data-close-modal>Cancel</button><button type="submit" class="button button-primary">${course?'Save course':'Create course'}</button></div></form>`;
    showModal(course?'Edit medication course':'Create a course','COURSE DETAILS',content);
    $('#course-form').addEventListener('submit',event=>{
      event.preventDefault();
      const name=$('#course-name').value.trim(),startDate=$('#course-start').value,duration=Number($('#course-duration').value);
      if(!name||!startDate||!Number.isInteger(duration)||duration<1||duration>3650){showFormError('Enter a course name, a valid start date and a duration from 1 to 3650 days.');return;}
      if(startDate>'2100-12-31'){showFormError('Please enter a valid start date.');return;}
      if(course)Object.assign(course,{name,startDate,duration});
      else state.courses.push({id:uid(),name,startDate,duration,createdAt:new Date().toISOString()});
      saveState();closeModal();renderAll();showToast(course?'Course updated.':'Medication course created.');
    });
  }

  function deleteMedicine(id) {
    const med=getMedicine(id); if(!med)return;
    if(!window.confirm(`Delete ${med.name}? Its past history will be kept for your records.`))return;
    state.medicines=state.medicines.filter(m=>m.id!==id); saveState(); renderAll(); showToast('Medicine removed from your plan.');
  }
  function deleteCourse(id) {
    const course=getCourse(id);if(!course)return;
    const n=state.medicines.filter(m=>m.courseId===id).length;
    if(!window.confirm(`Delete “${course.name}” and its ${n} medicine${n===1?'':'s'}? Past history will be kept.`))return;
    const ids=state.medicines.filter(m=>m.courseId===id).map(m=>m.id);
    state.courses=state.courses.filter(c=>c.id!==id);state.medicines=state.medicines.filter(m=>m.courseId!==id);
    Object.keys(state.snoozes).forEach(key=>{if(ids.some(mid=>key.includes(`|${mid}|`)))delete state.snoozes[key];});
    saveState();renderAll();showToast('Course and its medicines were deleted.');
  }

  function recordDose(dose, status) {
    if(!dose)return;
    const already=state.history.some(h=>h.date===dose.date&&h.medicineId===dose.medicine.id&&h.time===dose.time&&['taken','skipped'].includes(h.status));
    if(already){showToast('This dose already has a recorded action.','!');return;}
    const course=dose.course||getCourse(dose.medicine.courseId);
    state.history.push({id:uid(),date:dose.date,time:dose.time,medicineId:dose.medicine.id,medicineName:dose.medicine.name,courseName:course?.name||'Medication course',status,actionAt:new Date().toISOString()});
    delete state.snoozes[dose.key||doseKey(dose.date,dose.medicine.id,dose.time)];
    saveState();renderAll();showToast(status==='taken'?'Dose marked as taken.':'Dose marked as skipped.',status==='taken'?'✓':'!');
  }
  function snoozeDose(dose) {
    if(!dose)return;
    const key=dose.key||doseKey(dose.date,dose.medicine.id,dose.time);
    state.snoozes[key]=Date.now()+10*60*1000;
    state.history.push({id:uid(),date:dose.date,time:dose.time,medicineId:dose.medicine.id,medicineName:dose.medicine.name,courseName:dose.course?.name||getCourse(dose.medicine.courseId)?.name||'Medication course',status:'snoozed',actionAt:new Date().toISOString()});
    saveState();renderAll();showToast(`${dose.medicine.name} reminder snoozed for 10 minutes.`,'◷');
  }
  function findDose(key) { return getTodayDoses().find(d=>d.key===key); }

  function openTestReminder() {
    const med=state.medicines.find(m=>courseIsActive(getCourse(m.courseId)));
    if(!med){showToast('Add an active medicine before testing a reminder.','!');return;}
    const course=getCourse(med.courseId);
    showModal('It’s time for your medicine','TEST REMINDER',`<div class="reminder-modal-med">${iconMarkup(med)}<div><strong>${escapeHTML(med.name)}</strong><small>${escapeHTML(med.dosage)} · Demo notification</small></div></div><p class="reminder-modal-copy">This is a simulated reminder for your project demonstration. No real medication schedule is changed by testing this alert.</p><div class="modal-actions"><button class="button button-muted" data-close-modal>Close</button><button class="button button-secondary" id="test-notification">Try browser notification</button><button class="button button-primary" id="acknowledge-test">Got it</button></div>`);
    $('#acknowledge-test').addEventListener('click',()=>{closeModal();showToast('Test reminder acknowledged. Your real schedule was not changed.');});
    $('#test-notification').addEventListener('click',async()=>{
      if(!('Notification' in window)){showToast('This browser does not support notifications.','!');return;}
      try{const permission=await Notification.requestPermission();if(permission==='granted'){new Notification('Take Your Meds',{body:`Test reminder: ${med.name} · ${med.dosage}`});showToast('Browser test notification sent.');}else showToast('Notification permission was not granted.','!');}
      catch(error){showToast('Could not show a browser notification.','!');}
    });
  }

  function checkReminders() {
    const now=Date.now();
    getTodayDoses().forEach(d=>{
      if(d.status!=='pending')return;
      const schedule=state.snoozes[d.key]?Number(state.snoozes[d.key]):timeToDate(d.date,d.time).getTime();
      if(schedule<=now && now-schedule<60000 && !notifiedKeys.has(d.key)){
        notifiedKeys.add(d.key);showToast(`Reminder: ${d.medicine.name} is due.`, '◷');
        if('Notification' in window && Notification.permission==='granted')new Notification('Medication reminder',{body:`${d.medicine.name} · ${d.medicine.dosage}`});
      }
    });
  }

  // Event delegation keeps dynamically rendered controls functional.
  document.addEventListener('click',event=>{
    const nav=event.target.closest('[data-page]');if(nav){navigate(nav.dataset.page);return;}
    const navLink=event.target.closest('[data-navigate]');if(navLink){navigate(navLink.dataset.navigate);return;}
    if(event.target.closest('[data-open-medicine]')){openMedicineForm();return;}
    if(event.target.closest('[data-close-modal]')){closeModal();return;}
    if(event.target.closest('[data-edit-medicine]')){openMedicineForm(event.target.closest('[data-edit-medicine]').dataset.editMedicine);return;}
    if(event.target.closest('[data-delete-medicine]')){deleteMedicine(event.target.closest('[data-delete-medicine]').dataset.deleteMedicine);return;}
    if(event.target.closest('[data-edit-course]')){openCourseForm(event.target.closest('[data-edit-course]').dataset.editCourse);return;}
    if(event.target.closest('[data-delete-course]')){deleteCourse(event.target.closest('[data-delete-course]').dataset.deleteCourse);return;}
    if(event.target.closest('[data-dose-action]')){
      const btn=event.target.closest('[data-dose-action]'),dose=findDose(btn.dataset.key);
      if(btn.dataset.doseAction==='snooze')snoozeDose(dose);else recordDose(dose,btn.dataset.doseAction);return;
    }
  });

  $$('.nav-item').forEach(btn=>btn.addEventListener('click',()=>navigate(btn.dataset.page)));
  $('#mobile-menu').addEventListener('click',()=>$('#sidebar').classList.toggle('open'));
  $('#modal-close').addEventListener('click',closeModal);
  $('#modal-backdrop').addEventListener('click',event=>{if(event.target===$('#modal-backdrop'))closeModal();});
  $('#add-course-inline').addEventListener('click',()=>openCourseForm());
  $('#add-course-button').addEventListener('click',()=>openCourseForm());
  $('#test-reminder').addEventListener('click',openTestReminder);
  $('#top-test-reminder').addEventListener('click',openTestReminder);
  $('#quick-tip').addEventListener('click',()=>showModal('A gentle reminder','DAILY HEALTH TIP','<p class="reminder-modal-copy">Try linking your medication routine to a consistent daily habit, such as breakfast or brushing your teeth. Always follow the timing and instructions given by your healthcare professional.</p><div class="modal-actions"><button class="button button-primary" data-close-modal>Got it</button></div>'));
  $('#dismiss-notice').addEventListener('click',()=>$('.demo-notice').remove());
  $('#reset-demo').addEventListener('click',()=>{if(!confirm('Reset all demo changes and restore the sample data?'))return;state=makeSeedData();saveState();renderAll();showToast('Demo data has been reset.');});
  ['medicine-search','course-filter','medicine-status-filter'].forEach(id=>$('#'+id).addEventListener(id==='medicine-search'?'input':'change',renderMedicines));
  ['history-search','history-status','history-range'].forEach(id=>$('#'+id).addEventListener(id==='history-search'?'input':'change',renderHistory));
  $('#history-range').value='7';

  renderAll();
  setInterval(checkReminders,15000);
  checkReminders();
})();
