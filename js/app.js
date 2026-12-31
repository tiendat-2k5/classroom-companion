import { ANIMALS, RARITIES, getAnimal, rollAnimal } from './animals.js';
import {
  loadState, saveState, freshState, putAvatar, getAvatar, deleteAvatar,
  exportBackup, importBackup, downloadBlob, downloadText
} from './storage.js';
import {
  initialiseFirebase, signIn, signUp, signOut, saveClassToCloud,
  deleteClassFromCloud, firebaseIsConfigured, isCloudSignedIn
} from './firebase-sync.js';

const app = document.querySelector('#app');
const modalRoot = document.querySelector('#modal-root');
let state = loadState();
let route = 'home';
let currentClassId = null;
let classTab = 'students';
let selectedLessonNo = 1;
let selectedGalleryStudent = '';
let cloudStatus = { configured: false, signedIn: false, message: 'Chế độ cục bộ.' };
let avatarUrls = new Map();
let toastTimer = null;

const ATTITUDE_LABELS = { good: 'Ngoan', bad: 'Chưa ngoan' };
const ASSEMBLY_LABELS = { incomplete: 'Chưa hoàn thành mô hình', complete: 'Hoàn thành mô hình', creative: 'Hoàn thành và có sáng tạo thêm' };
const PROGRAMMING_LABELS = ['Chưa hiểu lệnh', 'Nhớ lệnh', 'Hiểu lệnh', 'Áp dụng vào bài học tốt', 'Sử dụng lệnh thành thạo'];

function uid() { return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`; }
function esc(value = '') { return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])); }
function todayISO() { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
function formatDate(iso) { if (!iso) return 'Chưa chọn ngày'; const [y,m,d] = iso.split('-').map(Number); return new Intl.DateTimeFormat('vi-VN', { day:'2-digit', month:'2-digit', year:'numeric' }).format(new Date(y,m-1,d)); }
function addDays(iso, days) { const [y,m,d] = iso.split('-').map(Number); const date = new Date(y,m-1,d,12); date.setDate(date.getDate()+days); return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
function slug(value) { return String(value || 'lop-hoc').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'lop-hoc'; }
function currentClass() { return state.classes.find(c => c.id === currentClassId) || null; }
function studentById(cls, id) { return (cls?.students || []).find(s => s.id === id) || null; }
function recordKey(sessionNo, studentId) { return `${sessionNo}__${studentId}`; }
function getRecord(cls, sessionNo, studentId) { return cls.evaluations?.[recordKey(sessionNo, studentId)] || null; }
function isLessonPast(cls, lessonNo) { return getSessionDate(cls, lessonNo) < todayISO(); }
function getSessionDate(cls, lessonNo) {
  const extra = (cls.holidays || []).filter(h => Number(h.afterSession) < lessonNo).length;
  return addDays(cls.startDate || todayISO(), ((lessonNo - 1) + extra) * 7);
}
function getHolidayDate(cls, holiday) {
  const before = (cls.holidays || []).filter(h => Number(h.afterSession) < Number(holiday.afterSession) || (h.afterSession === holiday.afterSession && h.id !== holiday.id && (cls.holidays.indexOf(h) < cls.holidays.indexOf(holiday)))).length;
  return addDays(getSessionDate(cls, Number(holiday.afterSession)), (before + 1) * 7);
}
function scoreOf(cls, record) {
  if (!record) return 0;
  const attitude = record.attitude === 'good' ? 1 : 0;
  const programming = Math.max(0, Math.min(4, Number(record.programming) || 0)) / 4;
  if (cls.type === 'robotic') {
    const assembly = record.assembly === 'incomplete' ? 0 : 1;
    return (attitude + assembly + programming) / 3;
  }
  return (attitude + programming) / 2;
}
function maxCriteria(cls) { return cls.type === 'robotic' ? 3 : 2; }
function scoreLabel(score) { return `${Math.round(score * 100)}%`; }
function ticketExists(cls, studentId, sessionNo) { return (cls.rewards || []).some(t => t.studentId === studentId && t.sessionNo === sessionNo && !t.claimed); }
function persist({ sync = true, rerender = true } = {}) {
  saveState(state);
  if (sync && isCloudSignedIn()) syncAllClasses();
  if (rerender) render();
}
let syncQueue = Promise.resolve();
function syncAllClasses() {
  syncQueue = syncQueue.then(async () => {
    for (const cls of state.classes) await saveClassToCloud(cls);
  }).catch(error => { console.error(error); showToast(`Không đồng bộ được: ${error.message}`, 'error'); });
}

function showToast(message, type = 'success') {
  const el = document.querySelector('#toast');
  if (!el) return;
  el.textContent = message;
  el.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 3300);
}

function icon(name, cls = '') {
  const paths = {
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    gift: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M2 8h20v4H2zM12 8H7.5a2.5 2.5 0 1 1 2.4-3.2C10.5 6.1 12 8 12 8Zm0 0h4.5a2.5 2.5 0 1 0-2.4-3.2C13.5 6.1 12 8 12 8Z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a8 8 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a8 8 0 0 1 0 2Z" transform="translate(-1 -1)"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    sparkles: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 14l1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1 1-2.5ZM5 2l.7 1.8L7.5 4.5l-1.8.7L5 7l-.7-1.8-1.8-.7 1.8-.7L5 2Z"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2m3 0-1 15H6L5 6m4 4v7m6-7v7"/>',
    camera: '<path d="M14 4h-4L8 6H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    volume: '<path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>',
    lock: '<rect x="3" y="11" width="18" height="10" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    close: '<path d="m18 6-12 12M6 6l12 12"/>'
  };
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ''}</svg>`;
}

function avatarMarkup(student, cls) {
  const key = student.avatarKey || `${cls.id}_${student.id}`;
  return `<div class="avatar"><img data-avatar="${esc(key)}" alt="Ảnh ${esc(student.name)}"/><span>${esc((student.name || '?').trim().slice(0,1).toUpperCase())}</span></div>`;
}
function rarityBadge(rarity) {
  const tier = RARITIES.find(r => r.id === rarity) || RARITIES[0];
  return `<span class="rarity-badge" style="--rarity:${tier.color}">${tier.label}</span>`;
}
function classTypeLabel(cls) { return cls.type === 'robotic' ? 'Robotic' : 'Coding'; }

function render() {
  document.body.dataset.route = route;
  document.body.dataset.theme = state.settings.darkMode ? 'dark' : 'light';
  app.innerHTML = `
    <aside class="sidebar">
      <div class="brand"><div class="brand-mark">✦</div><div><b>Lớp Học Vui</b><small>CLASSROOM COMPANION</small></div></div>
      <div class="sidebar-label">Không gian làm việc</div>
      <nav class="main-nav">
        <button class="nav-item ${route==='home'?'active':''}" data-action="navigate" data-view="home">${icon('home')}<span>Tổng quan</span></button>
        <button class="nav-item ${route==='settings'?'active':''}" data-action="navigate" data-view="settings">${icon('settings')}<span>Cài đặt & dữ liệu</span></button>
      </nav>
      <div class="sidebar-bottom">
        <div class="sync-mini"><span class="sync-dot ${cloudStatus.signedIn?'online':''}"></span><div><b>${cloudStatus.signedIn?'Đã kết nối đám mây':'Lưu trên thiết bị'}</b><small>${cloudStatus.signedIn?'Firebase Sync':'Có thể sao lưu thủ công'}</small></div></div>
        <div class="sidebar-foot">Made for curious minds <span>✦</span></div>
      </div>
    </aside>
    <main class="main-shell">
      <header class="topbar">
        <div class="mobile-brand"><span class="brand-mark">✦</span><b>Lớp Học Vui</b></div>
        <div class="breadcrumb">${route === 'class' && currentClass() ? `<button data-action="navigate" data-view="home">Lớp học</button>${icon('chevron')}<b>${esc(currentClass().name)}</b>` : `<span>${routeTitle()}</span>`}</div>
        <div class="top-actions">
          <button class="btn btn-quiet quick-entry" data-action="quick-entry">${icon('edit')}<span>Nhập nhận xét</span></button>
          <button class="btn btn-primary" data-action="create-class">${icon('plus')}<span>Tạo lớp mới</span></button>
        </div>
      </header>
      <section class="page-content">${renderPage()}</section>
      <footer class="mobile-nav">
        <button class="${route==='home'?'active':''}" data-action="navigate" data-view="home">${icon('home')}<span>Lớp học</span></button>
        <button class="${route==='settings'?'active':''}" data-action="navigate" data-view="settings">${icon('settings')}<span>Cài đặt</span></button>
      </footer>
    </main>`;
  hydrateAvatarImages();
  activateAnimalVideos();
}

function routeTitle() { return ({ home:'Tổng quan lớp học', rewards:'Góc phần thưởng', settings:'Cài đặt & dữ liệu' })[route] || 'Lớp Học Vui'; }
function pendingRewardCount() { return state.classes.reduce((n,c)=>n+(c.rewards||[]).filter(t=>!t.claimed).length,0); }

function renderPage() {
  if (route === 'home') return renderHome();
  if (route === 'class') return renderClassPage();
  if (route === 'rewards') return renderRewards();
  if (route === 'settings') return renderSettings();
  return renderHome();
}

function renderHome() {
  const totalStudents = state.classes.reduce((n,c)=>n+c.students.length,0);
  const robotic = state.classes.filter(c=>c.type==='robotic').length;
  const coding = state.classes.filter(c=>c.type==='coding').length;
  return `
    <div class="hero-row">
      <div><div class="eyebrow">BẢNG ĐIỀU KHIỂN</div><h1>Chào mừng trở lại! <span class="wave">✦</span></h1><p class="muted">Theo dõi lớp học, ghi nhận tiến bộ và lưu giữ những khoảnh khắc đáng nhớ.</p></div>
      <div class="hero-illustration"><span class="hero-orbit orbit-one"></span><span class="hero-orbit orbit-two"></span><div class="hero-star">✧</div><div class="hero-book">📚</div><div class="hero-pencil">✏️</div></div>
    </div>
    <div class="stats-grid">
      <div class="stat-card"><span class="stat-icon purple">${icon('book')}</span><div><small>Tổng số lớp</small><strong>${state.classes.length}</strong></div><span class="stat-decoration">✦</span></div>
      <div class="stat-card"><span class="stat-icon mint">${icon('users')}</span><div><small>Học sinh</small><strong>${totalStudents}</strong></div><span class="stat-decoration">✧</span></div>
      <div class="stat-card"><span class="stat-icon orange">⚙</span><div><small>Lớp Robotic</small><strong>${robotic}</strong></div><span class="stat-decoration">✦</span></div>
      <div class="stat-card"><span class="stat-icon blue">⌘</span><div><small>Lớp Coding</small><strong>${coding}</strong></div><span class="stat-decoration">✧</span></div>
    </div>
    <div class="section-heading"><div><div class="eyebrow">DANH SÁCH CỦA BẠN</div><h2>Các lớp học <span class="count-pill">${state.classes.length}</span></h2></div><button class="btn btn-outline" data-action="create-class">${icon('plus')}Tạo lớp</button></div>
    ${state.classes.length ? `<div class="class-grid">${state.classes.map(renderClassCard).join('')}</div>` : `<div class="empty-state"><div class="empty-art">📘<span>✦</span></div><h3>Bắt đầu tạo lớp đầu tiên</h3><p>Tạo lớp Robotic hoặc Coding để quản lý học sinh, nhận xét và phần thưởng tại đây.</p><button class="btn btn-primary" data-action="create-class">${icon('plus')}Tạo lớp học</button></div>`}
    <div class="home-note"><span class="note-icon">✧</span><div><b>Một tuần học, một bước tiến mới</b><p>Nhập đánh giá sau mỗi buổi. Học sinh đạt trên 2/3 điểm sẽ nhận được một lượt quay trứng.</p></div><span class="text-link">Mở trứng trong thẻ học sinh</span></div>`;
}

function renderClassCard(cls) {
  const next = Array.from({length:13},(_,i)=>i+1).find(n=>getSessionDate(cls,n)>=todayISO()) || 14;
  const count = cls.students.length;
  const progress = Object.keys(cls.evaluations || {}).length;
  return `<article class="class-card ${cls.type}" data-action="open-class" data-id="${esc(cls.id)}">
    <div class="class-card-top"><span class="type-chip ${cls.type}">${cls.type==='robotic'?'⚙ ROBOTIC':'⌘ CODING'}</span><button class="icon-button" data-action="class-menu" data-id="${esc(cls.id)}" aria-label="Tùy chọn">•••</button></div>
    <div class="class-emblem">${cls.type==='robotic'?'🤖':'💻'}</div>
    <h3>${esc(cls.name)}</h3><p>${count} học sinh <span>·</span> ${progress} lượt đánh giá</p>
    <div class="class-card-foot"><div><small>Buổi tiếp theo</small><b>${next===14?'Tuần kiểm tra':`Buổi ${next} · ${formatDate(getSessionDate(cls,next))}`}</b></div><span class="circle-arrow">${icon('chevron')}</span></div>
  </article>`;
}

function renderClassPage() {
  const cls = currentClass();
  if (!cls) { route='home'; return renderHome(); }
  const tabs = [
    ['students','users','Học sinh'],['assessment','edit','Đánh giá'],['schedule','calendar','Lịch học'],['collection','sparkles','Sổ sưu tập']
  ];
  return `
    <div class="class-header ${cls.type}">
      <div class="class-header-icon">${cls.type==='robotic'?'🤖':'💻'}</div>
      <div class="class-header-copy"><div class="eyebrow">${classTypeLabel(cls).toUpperCase()} CLASS</div><h1>${esc(cls.name)}</h1><p>${cls.students.length} học sinh <span>·</span> Bắt đầu ${formatDate(cls.startDate)}</p></div>
      <div class="class-header-actions"><button class="btn btn-outline" data-action="edit-class" data-id="${esc(cls.id)}">${icon('edit')}Sửa thông tin</button><button class="btn btn-primary" data-action="quick-class-eval" data-id="${esc(cls.id)}">${icon('plus')}Nhập đánh giá</button><button class="btn btn-danger" data-action="delete-class" data-id="${esc(cls.id)}">${icon('trash')}Xóa lớp</button></div>
    </div>
    <div class="tab-bar">${tabs.map(([id,ico,label])=>`<button class="tab-button ${classTab===id?'active':''}" data-action="class-tab" data-tab="${id}">${icon(ico)}${label}${id==='students'?`<span class="tab-count">${cls.students.length}</span>`:''}</button>`).join('')}</div>
    <div class="tab-content">${classTab==='students'?renderStudentsTab(cls):classTab==='assessment'?renderAssessmentTab(cls):classTab==='schedule'?renderScheduleTab(cls):renderCollectionTab(cls)}</div>`;
}

function renderStudentsTab(cls) {
  return `<div class="section-heading compact"><div><div class="eyebrow">DANH SÁCH LỚP</div><h2>Học sinh <span class="count-pill">${cls.students.length}</span></h2><p class="muted">Thêm ảnh chân dung ngay hoặc cập nhật sau.</p></div><button class="btn btn-primary" data-action="add-student">${icon('plus')}Thêm học sinh</button></div>
  ${cls.students.length ? `<div class="student-grid">${cls.students.map(s=>{
    const collection = cls.collections?.[s.id] || { animalIds:[], shards:0, rolls:0 };
    const eggs=(cls.rewards||[]).filter(ticket=>ticket.studentId===s.id&&!ticket.claimed).length;
    return `<article class="student-card"><div class="student-top">${avatarMarkup(s,cls)}<div class="student-actions"><button class="icon-button" data-action="edit-student" data-id="${esc(s.id)}" title="Sửa học sinh">${icon('edit')}</button><button class="icon-button danger" data-action="delete-student" data-id="${esc(s.id)}" title="Xóa học sinh">${icon('trash')}</button></div></div><h3>${esc(s.name)}</h3><p>${collection.animalIds.length}/${ANIMALS.length} thú · ${collection.shards||0} mảnh sao</p><div class="student-egg-row ${eggs?'has-eggs':''}"><span>🥚 ${eggs} trứng chờ mở</span>${eggs?`<button class="tiny-action egg-open-button" data-action="open-student-eggs" data-id="${esc(s.id)}">Mở trứng</button>`:''}</div><div class="student-card-bottom"><button class="text-link" data-action="open-gallery-student" data-id="${esc(s.id)}">Xem sưu tập ${icon('chevron')}</button><button class="tiny-action" data-action="quick-student-eval" data-id="${esc(s.id)}">+ Nhận xét</button></div></article>`;
  }).join('')}</div>` : `<div class="empty-state small"><div class="empty-art">🧒</div><h3>Chưa có học sinh nào</h3><p>Thêm tên học sinh trước. Ảnh chân dung có thể bổ sung sau.</p><button class="btn btn-primary" data-action="add-student">${icon('plus')}Thêm học sinh</button></div>`}`;
}

function renderAssessmentTab(cls) {
  const lesson = Math.max(1,Math.min(13,Number(selectedLessonNo)||1));
  const date = getSessionDate(cls,lesson);
  const cancelled = (cls.cancelledSessions||[]).includes(lesson);
  return `<div class="section-heading compact"><div><div class="eyebrow">NHẬN XÉT & CHẤM ĐIỂM</div><h2>Đánh giá buổi học</h2><p class="muted">Mỗi tiêu chí có trọng số ngang nhau. Điểm thưởng yêu cầu trên 2/3 tổng điểm.</p></div><button class="btn btn-outline" data-action="export-comments" data-session="${lesson}">${icon('download')}Xuất nhận xét TXT</button></div>
    <div class="lesson-selector"><div><label for="lesson-select">Buổi học</label><select id="lesson-select" data-action="select-lesson">${Array.from({length:13},(_,i)=>i+1).map(n=>`<option value="${n}" ${n===lesson?'selected':''}>Buổi ${n} · ${formatDate(getSessionDate(cls,n))}</option>`).join('')}</select></div><div class="lesson-date"><small>Ngày học</small><b>${formatDate(date)}</b><span class="${isLessonPast(cls,lesson)?'date-past':'date-future'}">${isLessonPast(cls,lesson)?'Đã đến hạn':'Chưa đến ngày'}</span></div><div class="lesson-tools"><button class="btn btn-quiet" data-action="ai-comments" data-session="${lesson}">✦ Viết lại bằng Gemini</button><button class="btn btn-quiet" data-action="export-comments" data-session="${lesson}">${icon('download')}TXT</button></div></div>
    ${cancelled ? `<div class="alert info"><b>Buổi này đã được đánh dấu nghỉ.</b><span>Không tính điểm và không phát lượt quay.</span><button class="text-link" data-action="toggle-cancel-session" data-session="${lesson}">Khôi phục buổi học</button></div>` : `<div class="grading-legend"><span><i class="legend-dot done"></i>Đã đánh giá</span><span><i class="legend-dot pending"></i>Chưa nhập</span><span><i class="legend-dot reward"></i>Đủ điều kiện quay</span><span class="legend-note">${cls.type==='robotic'?'3 tiêu chí · tối đa 3 điểm':'2 tiêu chí · tối đa 2 điểm'}</span></div>
    ${cls.students.length ? `<div class="assessment-list">${cls.students.map(student=>{
      const record=getRecord(cls,lesson,student.id); const score=record?scoreOf(cls,record):(isLessonPast(cls,lesson)?0:null); const qualified=record&&score>2/3; const ticket=(cls.rewards||[]).find(t=>t.studentId===student.id&&t.sessionNo===lesson);
      return `<div class="assessment-row"><div class="assessment-person">${avatarMarkup(student,cls)}<div><b>${esc(student.name)}</b><small>${record?'Đã lưu đánh giá':isLessonPast(cls,lesson)?'Chưa nhập · mặc định 0 điểm':'Chưa đánh giá'}</small></div></div><div class="assessment-score">${score===null?'<span class="score-empty">—</span>':`<strong class="${qualified?'score-qualified':''}">${scoreLabel(score)}</strong>`}${qualified?`<span class="qualify-label">Đủ điều kiện</span>`:''}</div><div class="assessment-summary">${record?`<span>${ATTITUDE_LABELS[record.attitude]||'—'}</span><span>${cls.type==='robotic'?ASSEMBLY_LABELS[record.assembly]||'—':''}</span><span>${PROGRAMMING_LABELS[Number(record.programming)]||'—'}</span>`:'<span class="muted">Chưa có nhận xét</span>'}</div><div class="assessment-action">${ticket?.claimed?'<span class="used-label">Đã quay</span>':ticket?'<span class="reward-label">Có lượt quay</span>':''}<button class="btn btn-small ${record?'btn-outline':'btn-primary'}" data-action="evaluate" data-student="${esc(student.id)}" data-session="${lesson}">${record?'Sửa':'Đánh giá'}</button></div></div>`;
    }).join('')}</div>` : `<div class="empty-state small"><h3>Hãy thêm học sinh trước</h3><button class="btn btn-primary" data-action="add-student">${icon('plus')}Thêm học sinh</button></div>`}
    <div class="session-bottom"><div><b>Chưa nhập nhận xét sẽ tính 0 điểm khi buổi học đã qua.</b><p>Muốn hủy tính điểm cho cả lớp, đánh dấu buổi học là nghỉ.</p></div><button class="btn btn-outline" data-action="toggle-cancel-session" data-session="${lesson}">Đánh dấu cả lớp nghỉ</button></div>`}`;
}

function renderScheduleTab(cls) {
  const holidays=(cls.holidays||[]).slice().sort((a,b)=>a.afterSession-b.afterSession);
  const cards=[];
  for(let n=1;n<=14;n++){
    cards.push(`<div class="schedule-item ${n===14?'exam':''} ${(cls.cancelledSessions||[]).includes(n)?'cancelled':''}"><div class="schedule-number">${n===14?'★':String(n).padStart(2,'0')}</div><div class="schedule-copy"><span class="schedule-tag">${n===14?'KIỂM TRA CUỐI KHÓA':'BUỔI HỌC'}</span><b>${n===14?'Tuần 14 · Kiểm tra':`Buổi ${n}`}</b><small>${formatDate(getSessionDate(cls,n))}</small></div><div class="schedule-status">${n===14?'<span class="status-exam">Không chấm nhận xét</span>':(cls.cancelledSessions||[]).includes(n)?'<span class="status-cancelled">Đã nghỉ</span>':`<span class="status-normal">${isLessonPast(cls,n)?'Đã đến hạn':'Sắp tới'}</span>`}</div>${n<=13?`<button class="icon-button" data-action="toggle-cancel-session" data-session="${n}" title="Đánh dấu nghỉ">${icon('calendar')}</button>`:''}</div>`);
    holidays.filter(h=>Number(h.afterSession)===n).forEach(h=>cards.push(`<div class="holiday-item"><div class="holiday-symbol">☁</div><div><span class="schedule-tag">TUẦN NGHỈ BỔ SUNG</span><b>${esc(h.note||'Tuần nghỉ')}</b><small>${formatDate(getHolidayDate(cls,h))} · sau buổi ${n}</small></div><button class="icon-button danger" data-action="delete-holiday" data-id="${esc(h.id)}" title="Xóa tuần nghỉ">${icon('trash')}</button></div>`));
  }
  return `<div class="section-heading compact"><div><div class="eyebrow">KẾ HOẠCH 14 TUẦN</div><h2>Lịch học của lớp</h2><p class="muted">Chọn ngày buổi 1; các buổi tiếp theo tự cách nhau một tuần. Tuần nghỉ sẽ đẩy lịch các buổi sau thêm 7 ngày.</p></div><button class="btn btn-primary" data-action="add-holiday">${icon('plus')}Thêm tuần nghỉ</button></div>
    <div class="schedule-start"><div><span class="schedule-tag">NGÀY BẮT ĐẦU</span><b>${formatDate(cls.startDate)}</b><small>Thay đổi ngày bắt đầu sẽ tính lại toàn bộ lịch.</small></div><button class="btn btn-outline btn-small" data-action="edit-start-date">${icon('edit')}Đổi ngày</button></div>
    <div class="schedule-list">${cards.join('')}</div>
    <div class="alert info"><b>Quy tắc tính điểm</b><span>Buổi 1–13 được đánh giá. Buổi 14 là tuần kiểm tra, không cần nhận xét và không phát lượt quay.</span></div>`;
}

function renderCollectionTab(cls) {
  if(!cls.students.length) return `<div class="empty-state small"><h3>Chưa có học sinh</h3><p>Thêm học sinh để tạo sổ sưu tập riêng.</p></div>`;
  const sid=studentById(cls,selectedGalleryStudent)?selectedGalleryStudent:cls.students[0].id;
  const student=studentById(cls,sid); const collection=cls.collections?.[sid]||{animalIds:[],shards:0,rolls:0,premiumPity:0};
  return `<div class="section-heading compact"><div><div class="eyebrow">DEX / GALLERY</div><h2>Sổ sưu tập</h2><p class="muted">Mỗi học sinh có bộ sưu tập riêng. Thú trùng được đổi thành mảnh sao.</p></div><select class="student-picker" data-action="select-gallery-student">${cls.students.map(s=>`<option value="${s.id}" ${s.id===sid?'selected':''}>${esc(s.name)}</option>`).join('')}</select></div>
    <div class="collection-summary"><div class="collection-avatar">${avatarMarkup(student,cls)}</div><div><b>${esc(student.name)}</b><p>Đã mở khóa <strong>${collection.animalIds.length}/${ANIMALS.length}</strong> thú · <strong>${collection.shards||0}</strong> mảnh sao</p></div><div class="collection-progress"><div class="progress-track"><i style="width:${collection.animalIds.length/ANIMALS.length*100}%"></i></div><small>${Math.round(collection.animalIds.length/ANIMALS.length*100)}% hoàn thành Dex</small></div></div>
    <div class="dex-grid">${ANIMALS.map(animal=>{const unlocked=collection.animalIds.includes(animal.id);return `<div class="dex-item ${unlocked?'unlocked':'locked'}" style="--rarity:${animal.rarityColor}"><div class="dex-art">${unlocked?animalMediaMarkup(animal):'<span>?</span>'}</div><b>${unlocked?esc(animal.name):'Chưa khám phá'}</b>${rarityBadge(animal.rarity)}</div>`}).join('')}</div>`;
}

function renderRewards() {
  const pending=[];
  for(const cls of state.classes) for(const t of cls.rewards||[]) if(!t.claimed) { const student=studentById(cls,t.studentId); if(student) pending.push({cls,t,student}); }
  const used=state.classes.reduce((n,c)=>n+(c.rewards||[]).filter(t=>t.claimed).length,0);
  return `<div class="rewards-hero"><div><div class="eyebrow">GÓC PHẦN THƯỞNG</div><h1>Mở trứng kỳ diệu <span>✦</span></h1><p>Mỗi lượt quay là một bất ngờ. Các lượt chưa dùng sẽ được giữ lại đến khi học sinh sẵn sàng mở.</p></div><div class="egg-showcase"><div class="egg-glow"></div><div class="egg-large">🥚</div><span class="egg-spark s1">✦</span><span class="egg-spark s2">✧</span></div></div>
    <div class="reward-stats"><div><small>Lượt chờ mở</small><b>${pending.length}</b></div><div><small>Lượt đã mở</small><b>${used}</b></div><div><small>Tổng số lớp</small><b>${state.classes.length}</b></div></div>
    <div class="section-heading compact"><div><div class="eyebrow">ĐANG CHỜ KHÁM PHÁ</div><h2>Học sinh có lượt quay <span class="count-pill">${pending.length}</span></h2><p class="muted">Điều kiện: điểm buổi học lớn hơn 2/3 tổng điểm.</p></div></div>
    ${pending.length?`<div class="reward-list">${pending.map(({cls,t,student})=>`<div class="reward-row"><div class="egg-mini">🥚</div><div class="reward-row-copy"><b>${esc(student.name)}</b><small>${esc(cls.name)} · Buổi ${t.sessionNo} · ${formatDate(getSessionDate(cls,t.sessionNo))}</small></div><span class="ticket-pill">1 lượt quay</span><button class="btn btn-primary" data-action="roll-egg" data-class="${esc(cls.id)}" data-student="${esc(student.id)}" data-ticket="${esc(t.id)}">Mở trứng ${icon('sparkles')}</button></div>`).join('')}</div>`:`<div class="empty-state"><div class="empty-art egg-empty">🥚<span>✧</span></div><h3>Chưa có lượt quay nào</h3><p>Khi học sinh đạt trên 2/3 điểm ở một buổi học, lượt quay sẽ xuất hiện tại đây.</p><button class="btn btn-outline" data-action="navigate" data-view="home">Quay lại lớp học</button></div>`}
    <div class="pity-card"><div class="pity-icon">🛡️</div><div><b>Bảo hiểm nhóm cao cấp</b><p>Từ lượt 5, mỗi lượt chưa ra Epic, Legendary hoặc Mythic sẽ cộng thêm 12% cơ hội nhóm cao cấp. Lượt 10 chắc chắn ra nhóm cao cấp theo tỉ lệ Epic 55%, Legendary 33%, Mythic 12%.</p></div></div>`;
}

function renderSettings() {
  return `<div class="settings-intro"><div class="eyebrow">THIẾT LẬP & BẢO MẬT</div><h1>Cài đặt dữ liệu</h1><p class="muted">Quản lý bản sao lưu, đồng bộ giữa các thiết bị và phần viết nhận xét bằng AI.</p></div>
    <div class="settings-grid">
      <section class="settings-card"><div class="settings-card-heading"><span class="settings-icon purple">${icon('download')}</span><div><h3>Sao lưu & khôi phục</h3><p>Giữ an toàn danh sách lớp, đánh giá và ảnh chân dung.</p></div></div><div class="settings-actions"><button class="btn btn-primary" data-action="export-backup">${icon('download')}Tải bản sao lưu JSON</button><label class="btn btn-outline file-button">Khôi phục từ JSON<input type="file" accept="application/json,.json" id="import-backup-file" hidden></label></div><div class="helper-box">Bản sao lưu bao gồm ảnh học sinh. Nên sao lưu sau mỗi vài buổi học và lưu ở nơi riêng tư.</div></section>
      <section class="settings-card"><div class="settings-card-heading"><span class="settings-icon mint">${icon('volume')}</span><div><h3>Âm thanh hiệu ứng</h3><p>Âm thanh lắc trứng, nở trứng và chúc mừng.</p></div></div><label class="switch-row"><span>Bật âm thanh khi quay trứng</span><input type="checkbox" data-action="toggle-sound" ${state.settings.sound?'checked':''}><i class="switch"></i></label></section>
      <section class="settings-card"><div class="settings-card-heading"><span class="settings-icon blue">☾</span><div><h3>Giao diện ban đêm</h3><p>Giảm độ sáng khi sử dụng vào buổi tối.</p></div></div><label class="switch-row"><span>Bật chế độ ban đêm</span><input type="checkbox" data-action="toggle-dark-mode" ${state.settings.darkMode?'checked':''}><i class="switch"></i></label></section>
      <section class="settings-card wide"><div class="settings-card-heading"><span class="settings-icon blue">${icon('users')}</span><div><h3>Đồng bộ điện thoại & laptop</h3><p>GitHub Pages chỉ host giao diện. Firebase lưu dữ liệu để cùng một tài khoản xem được trên nhiều thiết bị.</p></div></div>
        <div class="cloud-status"><span class="sync-dot ${cloudStatus.signedIn?'online':''}"></span><b>${esc(cloudStatus.message)}</b>${cloudStatus.email?`<small>${esc(cloudStatus.email)}</small>`:''}</div>
        ${!firebaseIsConfigured()?`<div class="helper-box warning">Chưa có cấu hình Firebase. Điền thông tin trong <code>firebase-config.js</code> theo hướng dẫn README, sau đó bật Email/Password Authentication và tạo Firestore Database.</div>`:`<form id="cloud-auth-form" class="cloud-form"><label>Email<input name="email" type="email" autocomplete="username" placeholder="email@example.com" required></label><label>Mật khẩu<input name="password" type="password" minlength="6" autocomplete="current-password" placeholder="Ít nhất 6 ký tự" required></label><div class="form-actions"><button class="btn btn-primary" type="submit" data-auth-mode="login">Đăng nhập</button><button class="btn btn-outline" type="submit" data-auth-mode="register">Tạo tài khoản</button>${cloudStatus.signedIn?`<button class="btn btn-quiet" type="button" data-action="cloud-signout">Đăng xuất</button>`:''}</div></form>`}
        <div class="helper-box">Ảnh chân dung được lưu trong bộ nhớ riêng của thiết bị và nằm trong tệp sao lưu; dữ liệu lớp, học sinh, nhận xét và lượt quay được đồng bộ qua Firestore. Khi đổi thiết bị, hãy nhập tệp sao lưu để khôi phục ảnh.</div>
      </section>
      <section class="settings-card wide"><div class="settings-card-heading"><span class="settings-icon orange">✦</span><div><h3>Gemini hỗ trợ viết nhận xét</h3><p>AI sẽ diễn đạt lại nhận xét bằng tiếng Việt, khen trước và nêu cách giáo viên hỗ trợ sau.</p></div></div>
        <form id="gemini-settings-form" class="gemini-form"><label>Worker endpoint<input name="endpoint" type="url" value="${esc(state.settings.geminiEndpoint)}" placeholder="https://your-worker.your-subdomain.workers.dev"></label><label>Mã truy cập Worker<input name="token" type="password" value="${esc(state.settings.geminiToken)}" placeholder="APP_TOKEN đã cấu hình trên Worker"></label><div class="form-actions"><button class="btn btn-primary" type="submit">Lưu thiết lập Gemini</button><span class="muted form-hint">Mặc định model: gemini-3.1-flash-lite</span></div></form>
        <div class="helper-box warning">Chỉ gửi các dữ liệu nhận xét cần thiết, không gửi ảnh học sinh. Khi bật AI, tên học sinh và nội dung nhận xét sẽ được gửi đến Worker và Google Gemini. Không đặt Gemini API key trực tiếp trong mã nguồn GitHub Pages.</div>
      </section>
      <section class="settings-card wide developer-preview-card"><div class="settings-card-heading"><span class="settings-icon purple">✦</span><div><h3>Xem trước thú dành cho nhà phát triển</h3><p>Xem toàn bộ ảnh thú, kể cả thú chưa mở khóa. Video chỉ phát sau khi mở trứng.</p></div></div><button class="btn btn-outline" data-action="preview-animals">Mở bảng xem trước</button></section>
      <section class="settings-card wide danger-zone"><div><h3>Xóa toàn bộ dữ liệu trên thiết bị này</h3><p>Chỉ dùng khi đã có bản sao lưu. Thao tác này không tự xóa dữ liệu đã đồng bộ trên Firebase.</p></div><button class="btn btn-danger" data-action="clear-local">Xóa dữ liệu cục bộ</button></section>
    </div>`;
}

function openAnimalPreview() {
  const randomEggEntry = `<div class="developer-gacha-entry"><div><b>Mở trứng gacha ngẫu nhiên</b><small>Thử như học sinh, nhưng không lưu kết quả và không áp dụng bảo hiểm.</small></div><button class="btn btn-primary" data-action="preview-random-egg">Mở trứng ${icon('sparkles')}</button></div>`;
  setTimeout(() => modalRoot.querySelector('.developer-preview-grid')?.insertAdjacentHTML('beforebegin', randomEggEntry), 0);

  modal(`${modalHeader('Xem trước toàn bộ thú','Bấm vào một con thú để chạy thử hiệu ứng mở trứng với đúng con đã chọn.')}
    <div class="developer-preview-grid">${ANIMALS.map(animal=>`<article class="dex-item unlocked" data-action="preview-animal" data-id="${esc(animal.id)}" title="Bấm để xem mở trứng"><div class="dex-art">${animalMediaMarkup(animal)}</div><b>${esc(animal.name)}</b>${rarityBadge(animal.rarity)}</article>`).join('')}</div>`, 'developer-preview-modal');
}

function animalMediaMarkup(animal, { animate = false, withSound = true } = {}) {
  const number = animal.id.match(/\d+$/)?.[0]?.padStart(2, '0') || '';
  const imagePath = animal.image || (number ? `./assets/animals/animal_${number}.webp` : '');
  const video = animate ? (animal.video || '') : '';
  const image = imagePath ? `<img src="${esc(imagePath)}" alt="${esc(animal.name)}">` : '';
  return `<div class="animal-media" data-animal-media data-video-sound="${withSound?'true':'false'}" data-video-src="${esc(video)}">${image}<video playsinline preload="auto" aria-label="${esc(animal.name)}"></video></div>`;
}

function preloadAnimalVideo(animal) {
  if (!animal?.video) return;
  const video = document.createElement('video');
  video.preload = 'auto';
  video.muted = true;
  video.playsInline = true;
  video.src = animal.video;
  video.load();
}

function waitForGachaStart(overlay) {
  return new Promise(resolve => {
    let started = false;
    const start = event => {
      if (started || (event.type === 'pointerdown' && event.button !== 0)) return;
      started = true;
      overlay.removeEventListener('pointerdown', start);
      overlay.removeEventListener('click', start);
      resolve();
    };
    overlay.addEventListener('pointerdown', start);
    overlay.addEventListener('click', start);
  });
}

function activateAnimalVideos(root = document) {
  root.querySelectorAll?.('[data-animal-media]').forEach(media => {
    if (media.dataset.videoReady) return;
    media.dataset.videoReady = 'true';
    const video = media.querySelector('video');
    const image = media.querySelector('img');
    const src = media.dataset.videoSrc;
    if (!video || !src) return;
    video.muted = media.dataset.videoSound !== 'true';
    video.src = src;
    let videoShown = false;
    const showVideo = () => {
      if (videoShown) return;
      videoShown = true;
      media.classList.add('has-video');
      applyAnimalGlow(video, media.closest('.gacha-overlay') || media);
      video.play().catch(() => {
        video.muted = true;
        video.play().catch(() => {});
      });
    };
    video.addEventListener('canplay', showVideo, { once: true });
    video.addEventListener('timeupdate', () => {
      if (!Number.isFinite(video.duration) || video.duration <= 0) return;
      const loopStart = Math.min(6, Math.max(0, video.duration - 4));
      const loopEnd = Math.min(10, video.duration);
      if (video.currentTime >= loopEnd - .08) {
        video.currentTime = loopStart;
        video.play().catch(() => {});
      }
    });
    video.addEventListener('error', () => {
      media.classList.remove('has-video');
      media.classList.add('video-fallback');
    }, { once: true });
    if (image?.complete) applyAnimalGlow(image, media.closest('.gacha-overlay') || media);
  });
}

function openDeveloperGachaPreview(animal = null) {
  const rolled = animal ? { animal, guaranteed: false } : rollAnimal({ premiumPity: 0, suppressSoftPity: true });
  animal = rolled.animal;
  const overlay=document.createElement('div'); overlay.className='gacha-overlay developer-gacha-preview'; overlay.id='gacha-overlay';
  overlay.innerHTML=`<div class="gacha-stage"><div class="gacha-kicker">DEVELOPER PREVIEW</div><h2>Xem thử ${esc(animal.name)}</h2><div class="egg-stage"><div class="egg-halo"></div><svg class="egg-cracks" viewBox="0 0 150 190" aria-hidden="true"><path d="M72 28 61 61 75 79 62 104 78 119 66 157M62 61 42 75M75 79 101 67M78 119 105 137M66 157 48 168"/><path d="M82 35 94 58 84 83 99 101 88 126 98 158M94 58 111 49M84 83 62 78M88 126 114 116"/></svg><div class="egg-object">🥚</div><div class="egg-particles">✦　✧　✦</div></div><p class="gacha-message">Trứng đã sẵn sàng. Chạm vào bất kỳ đâu để ấp nở!</p><div class="gacha-progress"><i></i></div></div>`;
  overlay.addEventListener('click',event=>{if(event.target.closest('[data-action="close-preview"]')) overlay.remove();});
  document.body.appendChild(overlay);
  preloadAnimalVideo(animal);
  waitForGachaStart(overlay).then(() => {
    if(state.settings.sound) playShakeSound();
    setTimeout(()=>{
    const eggStage=overlay.querySelector('.egg-stage');
    overlay.classList.add(`rarity-${animal.rarity}`); eggStage.classList.add(`rarity-${animal.rarity}`,'cracked');
    overlay.querySelector('.gacha-message').textContent=`Vết nứt đang phát sáng… ${animal.rarity.toUpperCase()}`;
    if(state.settings.sound) playCrackSound(animal.rarity);
    setTimeout(()=>{
      overlay.querySelector('.egg-object').textContent='💥'; eggStage.classList.remove('cracked'); eggStage.classList.add('burst');
      overlay.querySelector('.gacha-message').textContent='TING! Một người bạn mới xuất hiện!';
      if(state.settings.sound) playPopSound(animal.rarity);
      setTimeout(()=>{
        overlay.innerHTML=`<div class="gacha-stage result-stage rarity-${animal.rarity}"><div class="result-aura"></div><div class="gacha-kicker">DEVELOPER PREVIEW</div><h2>Đã chọn ${esc(animal.name)}</h2><div class="result-animal">${animalMediaMarkup(animal,{animate:true})}</div>${rarityBadge(animal.rarity)}<h3>${esc(animal.name)}</h3><p>${esc(animal.description)}</p><button class="btn btn-primary result-button" data-action="close-preview">Đóng xem thử ${icon('sparkles')}</button></div>`;
        activateAnimalVideos(overlay);
        if(state.settings.sound) playCelebrateSound(animal.rarity);
      },850);
    },1000);
    },2700);
  });
}

async function hydrateAvatarImages() {
  const images = [...document.querySelectorAll('img[data-avatar]')];
  for (const img of images) {
    const key = img.dataset.avatar;
    if (avatarUrls.has(key)) { img.src = avatarUrls.get(key); img.closest('.avatar')?.classList.add('has-photo'); continue; }
    try {
      const blob = await getAvatar(key);
      if (!blob) continue;
      const url = URL.createObjectURL(blob);
      avatarUrls.set(key,url);
      if (img.isConnected) { img.src=url; img.closest('.avatar')?.classList.add('has-photo'); }
    } catch (error) { console.warn('Không tải được ảnh chân dung', error); }
  }
}

function navigate(view) { route=view; if(view!=='class') currentClassId=null; render(); window.scrollTo({top:0,behavior:'smooth'}); }
function openClass(classId) { currentClassId=classId; classTab='students'; selectedLessonNo=1; route='class'; render(); window.scrollTo({top:0,behavior:'smooth'}); }

function modal(content, className='') {
  modalRoot.innerHTML = `<div class="modal-backdrop"><div class="modal ${className}" role="dialog" aria-modal="true">${content}</div></div>`;
}
function closeModal() { modalRoot.innerHTML=''; }
function modalHeader(title, subtitle='') { return `<div class="modal-header"><div><h2>${title}</h2>${subtitle?`<p>${subtitle}</p>`:''}</div><button class="icon-button" type="button" data-action="close-modal">${icon('close')}</button></div>`; }

function openCreateClassModal(cls=null) {
  const editing=Boolean(cls);
  modal(`${modalHeader(editing?'Sửa thông tin lớp':'Tạo lớp học mới', 'Chọn loại lớp và thiết lập ngày bắt đầu khóa học.')}
  <form id="class-form" class="modal-form"><input type="hidden" name="id" value="${esc(cls?.id||'')}"><label>Tên lớp<input name="name" value="${esc(cls?.name||'')}" placeholder="Ví dụ: Robotic KID 01" maxlength="60" required autofocus></label><label>Loại lớp<select name="type"><option value="robotic" ${cls?.type!=='coding'?'selected':''}>Robotic · Có lắp ráp và lập trình</option><option value="coding" ${cls?.type==='coding'?'selected':''}>Coding · Chỉ đánh giá lập trình</option></select></label><label>Ngày học buổi 1<input name="startDate" type="date" value="${esc(cls?.startDate||todayISO())}" required></label><div class="form-actions"><button class="btn btn-quiet" type="button" data-action="close-modal">Hủy</button><button class="btn btn-primary" type="submit">${editing?'Lưu thay đổi':'Tạo lớp'}</button></div></form>`);
}

function openStudentModal(cls, student=null) {
  const editing=Boolean(student);
  modal(`${modalHeader(editing?'Chỉnh sửa học sinh':'Thêm học sinh mới','Ảnh chân dung không bắt buộc, có thể thêm sau.')}
  <form id="student-form" class="modal-form"><input type="hidden" name="studentId" value="${esc(student?.id||'')}"><label>Họ và tên<input name="name" value="${esc(student?.name||'')}" maxlength="70" placeholder="Nhập tên học sinh" required autofocus></label><div class="photo-field"><div class="photo-preview">${avatarMarkup(student||{id:'new',name:'?',avatarKey:''},cls)}</div><label class="file-button btn btn-outline">${icon('camera')} Chọn ảnh chân dung<input name="photo" type="file" accept="image/*" hidden></label><small>Ảnh sẽ được thu nhỏ để tiết kiệm dung lượng.</small></div><div class="form-actions"><button class="btn btn-quiet" type="button" data-action="close-modal">Hủy</button><button class="btn btn-primary" type="submit">${editing?'Lưu học sinh':'Thêm học sinh'}</button></div></form>`);
  hydrateAvatarImages();
}

function openEvaluationModal(cls, sessionNo, studentId) {
  const student=studentById(cls,studentId); if(!student) return;
  const record=getRecord(cls,sessionNo,studentId)||{attitude:'good',attitudeReason:'',assembly:'complete',assemblyReason:'',programming:2,programmingReason:'',note:''};
  const date=formatDate(getSessionDate(cls,sessionNo));
  modal(`${modalHeader(`Đánh giá · ${esc(student.name)}`,`Buổi ${sessionNo} · ${date} · ${classTypeLabel(cls)}`)}
    <form id="evaluation-form" class="modal-form"><input type="hidden" name="sessionNo" value="${sessionNo}"><input type="hidden" name="studentId" value="${esc(studentId)}">
      <div class="criterion-block"><div class="criterion-title"><span class="criterion-number">01</span><div><b>Thái độ</b><small>Đánh giá thái độ trong buổi học</small></div></div><div class="choice-row"><label class="choice-card ${record.attitude==='good'?'selected':''}"><input type="radio" name="attitude" value="good" ${record.attitude==='good'?'checked':''}><span>😊</span><b>Ngoan</b></label><label class="choice-card ${record.attitude==='bad'?'selected':''}"><input type="radio" name="attitude" value="bad" ${record.attitude==='bad'?'checked':''}><span>📝</span><b>Chưa ngoan</b></label></div><div class="reason-field" data-reason-for="attitude" ${record.attitude==='bad'?'':'hidden'}><label>Con chưa ngoan ở điểm nào? <em>*</em><textarea name="attitudeReason" rows="2" placeholder="Ví dụ: Chưa chú ý nghe hướng dẫn, chưa hỗ trợ bạn dọn dẹp...">${esc(record.attitudeReason)}</textarea></label></div></div>
      ${cls.type==='robotic'?`<div class="criterion-block"><div class="criterion-title"><span class="criterion-number">02</span><div><b>Lắp ráp mô hình</b><small>Chọn mức hoàn thành cao nhất trong buổi</small></div></div><div class="choice-row three"><label class="choice-card ${record.assembly==='incomplete'?'selected':''}"><input type="radio" name="assembly" value="incomplete" ${record.assembly==='incomplete'?'checked':''}><span>🧩</span><b>Chưa hoàn thành</b></label><label class="choice-card ${record.assembly==='complete'?'selected':''}"><input type="radio" name="assembly" value="complete" ${record.assembly==='complete'?'checked':''}><span>✅</span><b>Hoàn thành</b></label><label class="choice-card ${record.assembly==='creative'?'selected':''}"><input type="radio" name="assembly" value="creative" ${record.assembly==='creative'?'checked':''}><span>💡</span><b>Có sáng tạo</b></label></div><div class="reason-field" data-reason-for="assembly" ${record.assembly==='incomplete'?'':'hidden'}><label>Lý do chưa hoàn thành <em>*</em><textarea name="assemblyReason" rows="2" placeholder="Ví dụ: Chưa lắp xong phần truyền động...">${esc(record.assemblyReason)}</textarea></label></div></div>`:''}
      <div class="criterion-block"><div class="criterion-title"><span class="criterion-number">${cls.type==='robotic'?'03':'02'}</span><div><b>Lập trình</b><small>Mức được chọn bao hàm các mức thấp hơn</small></div></div><div class="level-list">${PROGRAMMING_LABELS.map((label,i)=>`<label class="level-option ${Number(record.programming)===i?'selected':''}"><input type="radio" name="programming" value="${i}" ${Number(record.programming)===i?'checked':''}><span class="level-index">${i}</span><b>${label}</b>${i>=3?'<span class="level-good">Tốt</span>':''}</label>`).join('')}</div><div class="reason-field" data-reason-for="programming" ${Number(record.programming)<3?'':'hidden'}><label>Con cần cải thiện điều gì? <em>*</em><textarea name="programmingReason" rows="2" placeholder="Ví dụ: Con còn nhầm lẫn giữa lệnh lặp và lệnh điều kiện...">${esc(record.programmingReason)}</textarea></label></div></div>
      <label>Ghi chú thêm (không bắt buộc)<textarea name="note" rows="2" placeholder="Ghi nhận điểm nổi bật khác...">${esc(record.note||'')}</textarea></label>
      <div class="scoring-hint"><span>✦</span><div><b>Điểm được tính tự động</b><small>${cls.type==='robotic'?'Thái độ, lắp ráp và lập trình có trọng số bằng nhau.':'Thái độ và lập trình có trọng số bằng nhau.'} Đạt trên 66,67% sẽ có 1 lượt quay.</small></div></div>
      <div class="form-actions"><button class="btn btn-quiet" type="button" data-action="close-modal">Hủy</button><button class="btn btn-primary" type="submit">Lưu đánh giá</button></div>
    </form>`,'evaluation-modal');
  refreshConditionalFields();
}

function refreshConditionalFields() {
  const form=document.querySelector('#evaluation-form'); if(!form) return;
  const attitude=form.querySelector('[name="attitude"]:checked')?.value;
  const assembly=form.querySelector('[name="assembly"]:checked')?.value;
  const programming=Number(form.querySelector('[name="programming"]:checked')?.value??0);
  const conditions={attitude:attitude==='bad',assembly:assembly==='incomplete',programming:programming<3};
  for(const [name,visible] of Object.entries(conditions)){
    const box=form.querySelector(`[data-reason-for="${name}"]`); if(!box) continue;
    box.hidden=!visible;
    const textarea=box.querySelector('textarea'); if(textarea) textarea.required=visible;
  }
  form.querySelectorAll('.choice-card').forEach(label=>label.classList.toggle('selected',Boolean(label.querySelector('input:checked'))));
  form.querySelectorAll('.level-option').forEach(label=>label.classList.toggle('selected',Boolean(label.querySelector('input:checked'))));
}

function openHolidayModal(cls) {
  modal(`${modalHeader('Thêm tuần nghỉ','Các buổi phía sau sẽ tự động lùi thêm một tuần.')}
    <form id="holiday-form" class="modal-form"><label>Nghỉ sau buổi<select name="afterSession">${Array.from({length:13},(_,i)=>i+1).map(n=>`<option value="${n}">Sau buổi ${n} · ${formatDate(getSessionDate(cls,n))}</option>`).join('')}</select></label><label>Ghi chú<input name="note" maxlength="70" placeholder="Ví dụ: Nghỉ lễ, nghỉ Tết..."></label><div class="alert info"><b>Lưu ý</b><span>Tuần nghỉ không chấm 0 điểm; lịch của buổi tiếp theo và tuần kiểm tra sẽ lùi thêm 7 ngày.</span></div><div class="form-actions"><button class="btn btn-quiet" type="button" data-action="close-modal">Hủy</button><button class="btn btn-primary" type="submit">Thêm tuần nghỉ</button></div></form>`);
}

function openQuickEntryModal(preselectedClass=null, preselectedStudent=null) {
  const available=state.classes;
  if(!available.length){ showToast('Hãy tạo lớp trước khi nhập nhận xét.','error'); return; }
  const selected=available.find(c=>c.id===preselectedClass)||available[0];
  modal(`${modalHeader('Nhập nhận xét nhanh','Chọn lớp, buổi học và học sinh cần đánh giá.')}
    <form id="quick-entry-form" class="modal-form"><label>Lớp học<select name="classId">${available.map(c=>`<option value="${esc(c.id)}" ${c.id===selected.id?'selected':''}>${esc(c.name)} · ${classTypeLabel(c)}</option>`).join('')}</select></label><label>Buổi học<select name="sessionNo"></select></label><label>Học sinh<select name="studentId">${selected.students.map(s=>`<option value="${esc(s.id)}" ${s.id===preselectedStudent?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label><div class="form-actions"><button class="btn btn-quiet" type="button" data-action="close-modal">Hủy</button><button class="btn btn-primary" type="submit">Tiếp tục đánh giá ${icon('chevron')}</button></div></form>`);
  const form=document.querySelector('#quick-entry-form');
  const refreshSessions=()=>{
    const cls=state.classes.find(c=>c.id===form.querySelector('[name="classId"]').value); if(!cls)return;
    const studentId=form.querySelector('[name="studentId"]').value;
    const sessionSelect=form.querySelector('[name="sessionNo"]');
    const previous=sessionSelect.value||'1';
    sessionSelect.innerHTML=Array.from({length:13},(_,i)=>i+1).map(n=>{
      const done=Boolean(studentId&&getRecord(cls,n,studentId));
      return `<option value="${n}" class="${done?'session-done':''}">${done?'✓ ':''}Buổi ${n} · ${formatDate(getSessionDate(cls,n))}${done?' · Đã nhận xét':''}</option>`;
    }).join('');
    sessionSelect.value=[...sessionSelect.options].some(option=>option.value===previous)?previous:'1';
  };
  refreshSessions();
  form?.querySelector('[name="classId"]')?.addEventListener('change',e=>{
    const cls=state.classes.find(c=>c.id===e.target.value); if(!cls)return;
    const studentSelect=form.querySelector('[name="studentId"]'); studentSelect.innerHTML=cls.students.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
    refreshSessions();
  });
  form?.querySelector('[name="studentId"]')?.addEventListener('change',refreshSessions);
}

function openChangeStartDateModal(cls) {
  modal(`${modalHeader('Đổi ngày bắt đầu','Ngày các buổi học sẽ được tính lại theo ngày mới.')}
    <form id="start-date-form" class="modal-form"><label>Ngày buổi 1<input type="date" name="startDate" value="${esc(cls.startDate)}" required></label><div class="form-actions"><button class="btn btn-quiet" type="button" data-action="close-modal">Hủy</button><button class="btn btn-primary" type="submit">Lưu ngày</button></div></form>`);
}

function openGachaAnimation(cls, student, ticket, returnToClass=false) {
  const overlay=document.createElement('div'); overlay.className='gacha-overlay'; overlay.id='gacha-overlay';
  overlay.innerHTML=`<div class="gacha-stage"><div class="gacha-kicker">A LITTLE SURPRISE FOR YOU</div><h2>${esc(student.name)} ơi, cùng mở trứng nhé!</h2><div class="egg-stage"><div class="egg-halo"></div><svg class="egg-cracks" viewBox="0 0 150 190" aria-hidden="true"><path d="M72 28 61 61 75 79 62 104 78 119 66 157M62 61 42 75M75 79 101 67M78 119 105 137M66 157 48 168"/><path d="M82 35 94 58 84 83 99 101 88 126 98 158M94 58 111 49M84 83 62 78M88 126 114 116"/></svg><div class="egg-object">🥚</div><div class="egg-particles">✦　✧　✦</div></div><p class="gacha-message">Trứng đã sẵn sàng. Chạm vào bất kỳ đâu để ấp nở!</p><div class="gacha-progress"><i></i></div></div>`;
  overlay.addEventListener('click', event => {
    const button=event.target.closest('[data-action="close-gacha"]');
    if (button) { overlay.remove(); currentClassId=button.dataset.class||currentClassId; route=button.dataset.returnView==='class'?'class':'rewards'; classTab='students'; render(); }
  });
  document.body.appendChild(overlay);
  waitForGachaStart(overlay).then(() => {
    if(state.settings.sound) playShakeSound();
    const result=completeRoll(cls,student,ticket);
    preloadAnimalVideo(result.animal);
    setTimeout(()=>{
    const animal=result.animal;
    const eggStage=overlay.querySelector('.egg-stage');
    overlay.classList.add(`rarity-${animal.rarity}`);
    eggStage.classList.add(`rarity-${animal.rarity}`,'cracked');
    overlay.querySelector('.gacha-message').textContent=`Vết nứt đang phát sáng… ${animal.rarity.toUpperCase()}`;
    if(state.settings.sound) playCrackSound(animal.rarity);
    setTimeout(()=>{
      overlay.querySelector('.egg-object').textContent='💥';
      eggStage.classList.remove('cracked');
      eggStage.classList.add('burst');
      overlay.querySelector('.gacha-message').textContent='TING! Một người bạn mới xuất hiện!';
      if(state.settings.sound) playPopSound(animal.rarity);
      setTimeout(()=>{
      overlay.innerHTML=`<div class="gacha-stage result-stage rarity-${animal.rarity}"><div class="result-aura"></div><div class="gacha-kicker">${result.guaranteed?'BẢO HIỂM ĐÃ KÍCH HOẠT':'YOU GOT A NEW FRIEND'}</div><h2>${result.duplicate?'Trùng thú! Nhận mảnh sao':'Chúc mừng bạn!'}</h2><div class="result-animal">${animalMediaMarkup(animal,{animate:true})}</div>${rarityBadge(animal.rarity)}<h3>${esc(animal.name)}</h3><p>${esc(animal.description)}</p><div class="duplicate-note">${result.duplicate?`Thú này đã có trong bộ sưu tập. Bạn nhận được +${result.shards} mảnh sao.`:'Đã thêm vào sổ sưu tập của bạn!'}</div><button class="btn btn-primary result-button" data-action="close-gacha" data-return-view="${returnToClass?'class':'rewards'}" data-class="${esc(cls.id)}">${returnToClass?'Về lớp học':'Tuyệt vời!'} ${icon('sparkles')}</button></div>`;
      activateAnimalVideos(overlay);
      if(state.settings.sound) playCelebrateSound(animal.rarity);
      persist({rerender:false});
      },850);
    },1000);
    },2700);
  });
}

function completeRoll(cls, student, ticket) {
  cls.collections ||= {};
  const collection=cls.collections[student.id] ||= {animalIds:[],shards:0,rolls:0,premiumPity:0};
  const highResultThisSession=(cls.rewards||[]).some(t=>t.claimed&&t.sessionNo===ticket.sessionNo&&['legendary','mythic'].includes(getAnimal(t.animalId)?.rarity));
  const rolled=rollAnimal({premiumPity:collection.premiumPity||0,suppressSoftPity:highResultThisSession});
  const animal=rolled.animal;
  const duplicate=collection.animalIds.includes(animal.id);
  const tier=RARITIES.find(r=>r.id===animal.rarity);
  const shards=duplicate?(tier?.shards||1):0;
  if(duplicate) collection.shards=(collection.shards||0)+shards;
  else collection.animalIds.push(animal.id);
  collection.rolls=(collection.rolls||0)+1;
  if (animal.rarity==='legendary'||animal.rarity==='mythic') collection.premiumPity=0;
  else if (animal.rarity==='epic') collection.premiumPity=Math.floor((collection.premiumPity||0)/2);
  else collection.premiumPity=(collection.premiumPity||0)+1;
  const found=cls.rewards.find(t=>t.id===ticket.id); if(found){found.claimed=true;found.animalId=animal.id;found.duplicate=duplicate;found.shards=shards;found.claimedAt=new Date().toISOString();}
  return {animal,duplicate,shards,guaranteed:rolled.guaranteed};
}

function applyAnimalGlow(image, target) {
  try {
    const canvas=document.createElement('canvas'); canvas.width=32; canvas.height=32;
    const ctx=canvas.getContext('2d',{willReadFrequently:true}); ctx.drawImage(image,0,0,32,32);
    const pixels=ctx.getImageData(0,0,32,32).data; let red=0,green=0,blue=0,weight=0;
    for(let i=0;i<pixels.length;i+=4){
      const alpha=pixels[i+3]/255; if(alpha<.2) continue;
      const max=Math.max(pixels[i],pixels[i+1],pixels[i+2]); const min=Math.min(pixels[i],pixels[i+1],pixels[i+2]);
      if(max-min<12 && max>225) continue;
      red+=pixels[i]*alpha; green+=pixels[i+1]*alpha; blue+=pixels[i+2]*alpha; weight+=alpha;
    }
    if(!weight) return;
    const color=[red/weight,green/weight,blue/weight].map(value=>Math.round(Math.min(255,value*1.12)));
    target.style.setProperty('--animal-glow',`rgba(${color.join(',')},.82)`);
  } catch(error) { console.debug('Không lấy được màu quầng sáng của thú:',error); }
}

function playTone(frequency,duration,type='sine',gain=.07,delay=0){
  try{const AudioCtx=window.AudioContext||window.webkitAudioContext;if(!AudioCtx)return;const ctx=new AudioCtx();const osc=ctx.createOscillator();const vol=ctx.createGain();const peak=Math.min(gain*1.7,.18);osc.type=type;osc.frequency.setValueAtTime(frequency,ctx.currentTime+delay);vol.gain.setValueAtTime(peak,ctx.currentTime+delay);vol.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+delay+duration);osc.connect(vol);vol.connect(ctx.destination);osc.start(ctx.currentTime+delay);osc.stop(ctx.currentTime+delay+duration);osc.onended=()=>ctx.close();}catch(e){console.debug(e);}
}
function playShakeSound(){[0,1,2,3,4].forEach(i=>playTone(180+Math.random()*80,.11,'triangle',.035,i*.16));}
function playCrackSound(rarity){const base={common:260,uncommon:300,rare:350,epic:430,legendary:520,mythic:640}[rarity]||320;playTone(base,.18,'square',.06);playTone(base*1.5,.22,'triangle',.045,.08);}
function playPopSound(rarity){const base={common:480,uncommon:540,rare:620,epic:720,legendary:860,mythic:1080}[rarity]||560;playTone(110,.25,'sawtooth',.07);playTone(base,.32,'sine',.055,.12);playTone(base*1.35,.38,'sine',.045,.28);}
function playCelebrateSound(rarity){const melodies={common:[440,554,659],uncommon:[494,622,740],rare:[523,659,784,880],epic:[587,740,880,988],legendary:[659,831,988,1175],mythic:[784,988,1175,1568]};(melodies[rarity]||melodies.common).forEach((f,i)=>playTone(f,.34,'sine',.045,i*.13));}

function buildDefaultComment(cls, student, record) {
  if(!record) return `${student.name}: Hôm nay con chưa có thông tin đánh giá trong buổi học này.`;
  const positive=[]; const improvements=[];
  if(record.attitude==='good') positive.push('con có thái độ ngoan và hợp tác trong buổi học');
  if(cls.type==='robotic'&&record.assembly!=='incomplete') positive.push(record.assembly==='creative'?'con đã hoàn thành mô hình và có thêm ý tưởng sáng tạo':'con đã hoàn thành mô hình');
  const level=Number(record.programming)||0;
  if(level>0) positive.push(`con đã ${['','nhớ các lệnh đã học','hiểu các lệnh cơ bản','áp dụng lệnh vào bài học tốt','sử dụng lệnh thành thạo'][level]}`);
  if(positive.length===0) positive.push('con đã tham gia buổi học và có cơ hội rèn luyện thêm');
  let text=`Hôm nay, ${student.name} ${positive.join(', ')}.`;
  if(record.attitude==='bad') improvements.push(`Con cần cải thiện thái độ ở điểm: ${record.attitudeReason.trim()}. Giáo viên sẽ nhắc con tham gia tích cực hơn và hướng dẫn con cách phối hợp với các bạn.`);
  if(cls.type==='robotic'&&record.assembly==='incomplete') improvements.push(`Con chưa hoàn thành mô hình do ${record.assemblyReason.trim()}. Trong buổi tới, giáo viên sẽ chia nhỏ các bước lắp ráp và hỗ trợ con hoàn thiện từng phần.`);
  if(level<3) improvements.push(`Ở phần lập trình, con cần luyện thêm nội dung: ${record.programmingReason.trim()}. Giáo viên sẽ kèm con thêm và đặt câu hỏi gợi mở để con hiểu, nhớ và áp dụng lệnh tốt hơn.`);
  if(record.note?.trim()) improvements.push(`Ghi nhận thêm: ${record.note.trim()}.`);
  if(improvements.length) text+=` ${improvements.join(' ')}`;
  text+=positive.length>0&&improvements.length===0?' Giáo viên ghi nhận sự tiến bộ của con, hãy tiếp tục phát huy nhé!':' Giáo viên tin rằng con sẽ tiến bộ từng bước trong những buổi học tiếp theo.';
  return text;
}

function buildSessionText(cls, sessionNo, comments={}) {
  const lines=[`LỚP: ${cls.name} (${classTypeLabel(cls)})`,`BUỔI: ${sessionNo} · ${formatDate(getSessionDate(cls,sessionNo))}`,'',...cls.students.map((student,index)=>`${index+1}. ${comments[student.id]||buildDefaultComment(cls,student,getRecord(cls,sessionNo,student.id))}`)];
  return lines.join('\n');
}

async function requestGeminiComments(cls, sessionNo) {
  const endpoint=state.settings.geminiEndpoint.trim(); const token=state.settings.geminiToken.trim();
  if(!endpoint||!token){showToast('Hãy cấu hình Worker endpoint và mã truy cập trong Cài đặt.','error');return;}
  const button=document.querySelector(`[data-action="ai-comments"][data-session="${sessionNo}"]`); if(button){button.disabled=true;button.dataset.oldText=button.textContent;button.textContent='Đang viết…';}
  const students=cls.students.flatMap(student=>{
    const record=getRecord(cls,sessionNo,student.id);
    if(!record) return [];
    return {studentId:student.id,name:student.name,attitude:record?.attitude||'not_assessed',attitudeReason:record?.attitudeReason||'',assembly:cls.type==='robotic'?(record?.assembly||'not_assessed'):'not_applicable',assemblyReason:record?.assemblyReason||'',programming:record?PROGRAMMING_LABELS[Number(record.programming)]:'not_assessed',programmingReason:record?.programmingReason||'',note:record?.note||''};
  });
  if(!students.length){
    showToast('Chưa có học sinh nào có dữ liệu đánh giá ở buổi này.','error');
    if(button){button.disabled=false;button.textContent='✦ Viết lại bằng Gemini';}
    return;
  }
  try{
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','x-app-token':token},body:JSON.stringify({className:cls.name,sessionNo,date:getSessionDate(cls,sessionNo),classType:cls.type,students})});
    const data=await response.json(); if(!response.ok) throw new Error(data.error||`HTTP ${response.status}`);
    const map={}; for(const item of data.comments||[]) if(item.studentId&&item.comment) map[item.studentId]=item.comment;
    if(!Object.keys(map).length) throw new Error('Gemini không trả về nhận xét hợp lệ.');
    cls.aiComments ||= {}; cls.aiComments[sessionNo]=map; persist(); showToast('Đã tạo nhận xét bằng Gemini. Bạn vẫn nên đọc lại trước khi gửi.');
  }catch(error){showToast(`Không gọi được Gemini: ${error.message}`,'error');}
  finally{const b=document.querySelector(`[data-action="ai-comments"][data-session="${sessionNo}"]`);if(b){b.disabled=false;b.textContent='✦ Viết lại bằng Gemini';}}
}

async function exportSessionComments(cls, sessionNo) {
  const comments=cls.aiComments?.[sessionNo]||{};
  const text=buildSessionText(cls,sessionNo,comments);
  downloadText(text,`${slug(cls.name)}-buoi-${sessionNo}-nhan-xet.txt`);
  showToast('Đã xuất file nhận xét TXT.');
}

async function doExportBackup() {
  try {const data=await exportBackup(state);downloadBlob(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),`lop-hoc-vui-backup-${todayISO()}.json`);showToast('Đã tạo bản sao lưu, hãy cất ở nơi riêng tư.');}
  catch(error){showToast(`Không sao lưu được: ${error.message}`,'error');}
}

function handleClassForm(form) {
  const fd=new FormData(form); const id=fd.get('id'); const name=String(fd.get('name')||'').trim(); const type=String(fd.get('type')); const startDate=String(fd.get('startDate'));
  if(!name||!startDate)return;
  let cls=state.classes.find(c=>c.id===id);
  if(cls){cls.name=name;cls.type=type;cls.startDate=startDate;showToast('Đã cập nhật lớp học.');}
  else{cls={id:uid(),name,type,startDate,students:[],holidays:[],cancelledSessions:[],evaluations:{},rewards:[],collections:{},aiComments:{}};state.classes.unshift(cls);currentClassId=cls.id;classTab='students';route='class';showToast('Đã tạo lớp mới.');}
  closeModal();persist();
}

async function handleStudentForm(form) {
  const cls=currentClass(); if(!cls)return;
  const fd=new FormData(form); const id=String(fd.get('studentId')||''); const name=String(fd.get('name')||'').trim(); const file=fd.get('photo'); if(!name)return;
  if(file instanceof File&&file.size>0&&!file.type.startsWith('image/')){showToast('Vui lòng chọn tệp ảnh.','error');return;}
  const wasEditing=Boolean(studentById(cls,id));
  let student=studentById(cls,id);
  if(student) student.name=name;
  else {student={id:uid(),name,avatarKey:`${cls.id}_${uid()}`};cls.students.push(student);}
  if(file instanceof File&&file.size>0){
    const blob=await resizeImage(file); await putAvatar(student.avatarKey,blob);
    const old=avatarUrls.get(student.avatarKey); if(old)URL.revokeObjectURL(old); avatarUrls.delete(student.avatarKey);
  }
  closeModal();persist();showToast(wasEditing?'Đã lưu thông tin học sinh.':'Đã thêm học sinh.');
}

function resizeImage(file) {
  return new Promise((resolve,reject)=>{
    const image=new Image(); const url=URL.createObjectURL(file);
    image.onload=()=>{const max=420;const scale=Math.min(1,max/Math.max(image.width,image.height));const canvas=document.createElement('canvas');canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,canvas.width,canvas.height);URL.revokeObjectURL(url);canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Không xử lý được ảnh.')),'image/jpeg',.76);};
    image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('Không đọc được tệp ảnh.'));}; image.src=url;
  });
}

function handleEvaluationForm(form) {
  const cls=currentClass(); if(!cls)return;
  const fd=new FormData(form); const sessionNo=Number(fd.get('sessionNo')); const studentId=String(fd.get('studentId'));
  const record={attitude:String(fd.get('attitude')),attitudeReason:String(fd.get('attitudeReason')||'').trim(),assembly:cls.type==='robotic'?String(fd.get('assembly')):'not_applicable',assemblyReason:String(fd.get('assemblyReason')||'').trim(),programming:Number(fd.get('programming')),programmingReason:String(fd.get('programmingReason')||'').trim(),note:String(fd.get('note')||'').trim(),updatedAt:new Date().toISOString()};
  if(record.attitude==='bad'&&!record.attitudeReason){showToast('Hãy ghi rõ lý do thái độ chưa ngoan.','error');return;}
  if(cls.type==='robotic'&&record.assembly==='incomplete'&&!record.assemblyReason){showToast('Hãy ghi rõ lý do chưa hoàn thành mô hình.','error');return;}
  if(record.programming<3&&!record.programmingReason){showToast('Hãy ghi rõ nội dung lập trình cần cải thiện.','error');return;}
  const key=recordKey(sessionNo,studentId);cls.evaluations ||= {};cls.evaluations[key]=record;
  cls.rewards ||= [];
  const score=scoreOf(cls,record);const existing=cls.rewards.find(t=>t.studentId===studentId&&t.sessionNo===sessionNo);
  if(score>2/3&&!(cls.cancelledSessions||[]).includes(sessionNo)){
    if(!existing)cls.rewards.push({id:uid(),studentId,sessionNo,claimed:false,createdAt:new Date().toISOString()});
  }else if(existing&&!existing.claimed){cls.rewards=cls.rewards.filter(t=>t.id!==existing.id);}
  closeModal();persist();showToast(score>2/3?'Đã lưu. Học sinh đủ điều kiện nhận 1 lượt quay!':'Đã lưu đánh giá.');
}

async function handleDeleteClass(cls) {
  if(!confirm(`Bạn có chắc muốn xóa lớp “${cls.name}”? Toàn bộ học sinh, đánh giá, lịch học và phần thưởng của lớp sẽ bị xóa.`)) return;
  try {
    await deleteClassFromCloud(cls.id);
    for(const student of cls.students||[]) if(student.avatarKey) deleteAvatar(student.avatarKey);
    state.classes=state.classes.filter(item=>item.id!==cls.id);
    currentClassId=null;
    route='home';
    classTab='students';
    persist({sync:false});
    showToast('Đã xóa lớp học.');
  } catch(error) {
    showToast(`Không xóa được lớp: ${error.message}`,'error');
  }
}

function updateSessionCancel(cls, sessionNo) {
  cls.cancelledSessions ||= [];
  if(cls.cancelledSessions.includes(sessionNo)){
    cls.cancelledSessions=cls.cancelledSessions.filter(n=>n!==sessionNo);
    for (const student of cls.students) {
      const record=getRecord(cls,sessionNo,student.id);
      if(record && scoreOf(cls,record)>2/3 && !cls.rewards.some(t=>t.studentId===student.id && t.sessionNo===sessionNo)) {
        cls.rewards.push({id:uid(),studentId:student.id,sessionNo,claimed:false,createdAt:new Date().toISOString()});
      }
    }
    showToast(`Đã khôi phục buổi ${sessionNo}.`);
  }else{
    cls.cancelledSessions.push(sessionNo);
    cls.rewards=(cls.rewards||[]).filter(t=>!(t.sessionNo===sessionNo&&!t.claimed));
    showToast(`Đã đánh dấu buổi ${sessionNo} nghỉ.`, 'success');
  }
  persist();
}

function handleAction(action, el) {
  const cls=currentClass();
  switch(action){
    case 'navigate': navigate(el.dataset.view); break;
    case 'create-class': openCreateClassModal(); break;
    case 'open-class': openClass(el.dataset.id); break;
    case 'class-menu': {const c=state.classes.find(x=>x.id===el.dataset.id);if(c)openCreateClassModal(c);break;}
    case 'edit-class': if(cls)openCreateClassModal(cls);break;
    case 'delete-class': if(cls)handleDeleteClass(cls);break;
    case 'class-tab': classTab=el.dataset.tab; render(); break;
    case 'add-student': if(cls)openStudentModal(cls);break;
    case 'edit-student': if(cls)openStudentModal(cls,studentById(cls,el.dataset.id));break;
    case 'delete-student': if(cls&&confirm('Xóa học sinh này cùng các đánh giá và sưu tập liên quan?')){const id=el.dataset.id;const s=studentById(cls,id);cls.students=cls.students.filter(x=>x.id!==id);Object.keys(cls.evaluations||{}).forEach(k=>{if(k.endsWith(`__${id}`))delete cls.evaluations[k];});cls.rewards=(cls.rewards||[]).filter(t=>t.studentId!==id);delete cls.collections?.[id];deleteAvatar(s?.avatarKey);if(s?.avatarKey&&avatarUrls.has(s.avatarKey)){URL.revokeObjectURL(avatarUrls.get(s.avatarKey));avatarUrls.delete(s.avatarKey);}persist();showToast('Đã xóa học sinh.');}break;
    case 'evaluate': if(cls)openEvaluationModal(cls,Number(el.dataset.session),el.dataset.student);break;
    case 'quick-entry': openQuickEntryModal(); break;
    case 'quick-class-eval': if(cls)openQuickEntryModal(cls.id);break;
    case 'quick-student-eval': if(cls)openQuickEntryModal(cls.id,el.dataset.id);break;
    case 'open-student-eggs': {
      const student=cls&&studentById(cls,el.dataset.id);
      const ticket=student&&(cls.rewards||[]).find(item=>item.studentId===student.id&&!item.claimed);
      if(cls&&student&&ticket)openGachaAnimation(cls,student,ticket,true);
      break;
    }
    case 'quick-entry-open': openQuickEntryModal();break;
    case 'export-comments': if(cls)exportSessionComments(cls,Number(el.dataset.session));break;
    case 'ai-comments': if(cls)requestGeminiComments(cls,Number(el.dataset.session));break;
    case 'toggle-cancel-session': if(cls)updateSessionCancel(cls,Number(el.dataset.session));break;
    case 'add-holiday': if(cls)openHolidayModal(cls);break;
    case 'delete-holiday': if(cls){cls.holidays=cls.holidays.filter(h=>h.id!==el.dataset.id);persist();showToast('Đã xóa tuần nghỉ.');}break;
    case 'edit-start-date': if(cls)openChangeStartDateModal(cls);break;
    case 'open-gallery-student': selectedGalleryStudent=el.dataset.id;classTab='collection';render();break;
    case 'roll-egg': {const c=state.classes.find(x=>x.id===el.dataset.class);const s=studentById(c,el.dataset.student);const t=c?.rewards?.find(x=>x.id===el.dataset.ticket);if(c&&s&&t&&!t.claimed)openGachaAnimation(c,s,t);break;}
    case 'close-gacha': document.querySelector('#gacha-overlay')?.remove();route='rewards';render();break;
    case 'close-modal': closeModal();break;
    case 'export-backup': doExportBackup();break;
    case 'preview-animals': openAnimalPreview();break;
    case 'preview-animal': {const animal=ANIMALS.find(item=>item.id===el.dataset.id);if(animal)openDeveloperGachaPreview(animal);break;}
    case 'preview-random-egg': openDeveloperGachaPreview();break;
    case 'cloud-signout': signOut().then(()=>showToast('Đã đăng xuất Firebase.')).catch(e=>showToast(e.message,'error'));break;
    case 'clear-local': if(confirm('Xóa toàn bộ dữ liệu đang lưu trên thiết bị này? Hãy chắc chắn bạn đã sao lưu.')){localStorage.removeItem('lop-hoc-vui-state-v1');state=freshState();avatarUrls.forEach(u=>URL.revokeObjectURL(u));avatarUrls.clear();closeModal();persist({sync:false});showToast('Đã xóa dữ liệu cục bộ.');}break;
  }
}

app.addEventListener('click', event => {
  const target=event.target.closest('[data-action]');if(!target)return;
  const action=target.dataset.action;
  if(action==='open-class'&&event.target.closest('button'))return;
  handleAction(action,target);
});
modalRoot.addEventListener('click', event => {
  if(event.target.classList.contains('modal-backdrop')) { closeModal(); return; }
  const target=event.target.closest('[data-action]');if(target)handleAction(target.dataset.action,target);
});
app.addEventListener('change', event => {
  const target=event.target;
  if(target.matches('[data-action="select-lesson"]')){selectedLessonNo=Number(target.value);render();}
  if(target.matches('[data-action="select-gallery-student"]')){selectedGalleryStudent=target.value;render();}
  if(target.matches('[data-action="toggle-sound"]')){state.settings.sound=target.checked;persist();showToast(target.checked?'Đã bật âm thanh.':'Đã tắt âm thanh.');}
  if(target.matches('[data-action="toggle-dark-mode"]')){state.settings.darkMode=target.checked;persist({sync:false});showToast(target.checked?'Đã bật chế độ ban đêm.':'Đã tắt chế độ ban đêm.');}
});
modalRoot.addEventListener('change', event => { if(event.target.closest('#evaluation-form'))refreshConditionalFields(); });

modalRoot.addEventListener('submit', async event => {
  event.preventDefault();const form=event.target;const formId=form.getAttribute('id');
  if(formId==='class-form')handleClassForm(form);
  if(formId==='student-form')await handleStudentForm(form);
  if(formId==='evaluation-form')handleEvaluationForm(form);
  if(formId==='holiday-form'){
    const cls=currentClass();const fd=new FormData(form);if(cls){cls.holidays.push({id:uid(),afterSession:Number(fd.get('afterSession')),note:String(fd.get('note')||'').trim()||'Tuần nghỉ'});cls.holidays.sort((a,b)=>a.afterSession-b.afterSession);closeModal();persist();showToast('Đã thêm tuần nghỉ và cập nhật lịch.');}
  }
  if(formId==='quick-entry-form'){
    const fd=new FormData(form);const c=state.classes.find(x=>x.id===fd.get('classId'));if(c){currentClassId=c.id;route='class';classTab='assessment';selectedLessonNo=Number(fd.get('sessionNo'));closeModal();render();openEvaluationModal(c,selectedLessonNo,String(fd.get('studentId')));}
  }
  if(formId==='start-date-form'){
    const cls=currentClass();if(cls){cls.startDate=String(new FormData(form).get('startDate'));closeModal();persist();showToast('Đã cập nhật lịch học.');}
  }
});

app.addEventListener('submit', async event => {
  if(event.target.id==='cloud-auth-form'){
    event.preventDefault();const fd=new FormData(event.target);const mode=event.submitter?.dataset.authMode||'login';
    try{if(mode==='register')await signUp(String(fd.get('email')),String(fd.get('password')));else await signIn(String(fd.get('email')),String(fd.get('password')));showToast(mode==='register'?'Đã tạo tài khoản và đăng nhập.':'Đăng nhập thành công.');}
    catch(error){showToast(error.message,'error');}
  }
  if(event.target.id==='gemini-settings-form'){
    event.preventDefault();const fd=new FormData(event.target);state.settings.geminiEndpoint=String(fd.get('endpoint')||'').trim();state.settings.geminiToken=String(fd.get('token')||'').trim();persist();showToast('Đã lưu thiết lập Gemini.');
  }
});

app.addEventListener('change', async event => {
  if(event.target.id==='import-backup-file'){
    const file=event.target.files?.[0];if(!file)return;
    try{const data=JSON.parse(await file.text());if(!confirm('Khôi phục sẽ thay thế dữ liệu đang lưu trên thiết bị. Bạn đã sao lưu dữ liệu hiện tại chưa?'))return;state=await importBackup(data);avatarUrls.forEach(url=>URL.revokeObjectURL(url));avatarUrls.clear();persist();showToast('Đã khôi phục dữ liệu và ảnh học sinh.');}
    catch(error){showToast(`Không khôi phục được: ${error.message}`,'error');}
    finally{event.target.value='';}
  }
});

async function handleFirebaseRemoteClasses(remote) {
  const local=state.classes;
  const remoteIds=new Set(remote.map(c=>c.id));
  const localOnly=local.filter(c=>!remoteIds.has(c.id));
  state.classes=[...remote,...localOnly];
  saveState(state);
  render();
  if(localOnly.length&&isCloudSignedIn()) for(const cls of localOnly) await saveClassToCloud(cls);
}

render();
initialiseFirebase({remoteClasses:handleFirebaseRemoteClasses,status:status=>{cloudStatus=status;const active=document.querySelector('.sync-mini');if(active){const oldRoute=route;render();route=oldRoute;}}});
if('serviceWorker' in navigator && (location.protocol==='https:' || location.hostname==='localhost')) {
  window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(error=>console.warn('PWA registration failed',error)));
}
