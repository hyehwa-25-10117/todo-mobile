/* ── 상수 ────────────────────────────────────────────────── */
const STORAGE_KEY      = 'my-tasks';
const THEME_KEY        = 'my-tasks-theme';
const SORT_KEY         = 'my-tasks-sort';
const PIG_VOUCHERS_KEY = 'my-tasks-pig-vouchers';
const CATEGORIES  = ['업무', '개인', '공부'];
const CAT_ICONS   = { 업무: '💼', 개인: '🏠', 공부: '📚' };
const MAX_TEXT    = 500;

/* ── 상태 ────────────────────────────────────────────────── */
let todos              = loadTodos();
let currentFilter      = '전체';
let currentSort        = localStorage.getItem(SORT_KEY) || 'newest';
let searchQuery        = '';
let pendingAddId       = null;
let undoItem           = null;   // { todo, idx }
let pendingConfirm     = null;
let duplicateConfirmed = false;
let duplicateTimer     = null;
let toastTimer         = null;

let pigVouchers  = parseInt(localStorage.getItem(PIG_VOUCHERS_KEY) || '0', 10);
let prevPigPct   = -1;
let pigLastMood  = 'init';
let pigBubbleText = '';

/* 캘린더 상태 */
let calYear     = new Date().getFullYear();
let calMonth    = new Date().getMonth(); // 0-indexed
let calSelected = null; // 'YYYY-MM-DD'

/* ── DOM ─────────────────────────────────────────────────── */
const input             = document.getElementById('todo-input');
const addBtn            = document.getElementById('add-btn');
const categorySelect    = document.getElementById('category-select');
const list              = document.getElementById('todo-list');
const emptyMsg          = document.getElementById('empty-msg');
const dashboard         = document.getElementById('dashboard');
const filterBtns        = document.querySelectorAll('.filter-btn');
const themeToggle       = document.getElementById('theme-toggle');
const themeIcon         = document.getElementById('theme-icon');
const searchInput       = document.getElementById('search-input');
const searchClear       = document.getElementById('search-clear');
const clearCompletedBtn = document.getElementById('clear-completed-btn');
const sortSelect        = document.getElementById('sort-select');
const exportBtn         = document.getElementById('export-btn');
const importBtn         = document.getElementById('import-btn');
const importFile        = document.getElementById('import-file');
const duplicateWarning  = document.getElementById('duplicate-warning');
const modal             = document.getElementById('confirm-modal');
const modalMsg          = document.getElementById('modal-msg');
const modalConfirmBtn   = document.getElementById('modal-confirm-btn');
const modalCancelBtn    = document.getElementById('modal-cancel-btn');
const toast             = document.getElementById('toast');
const toastMsg          = document.getElementById('toast-msg');
const toastActionBtn    = document.getElementById('toast-action-btn');
const toastCloseBtn     = document.getElementById('toast-close-btn');

const dueDateInput      = document.getElementById('due-date-input');
const calendarToggleBtn = document.getElementById('calendar-toggle');
const calendarSection   = document.getElementById('calendar-section');
const calPrevBtn        = document.getElementById('cal-prev-btn');
const calNextBtn        = document.getElementById('cal-next-btn');
const calTodayBtn       = document.getElementById('cal-today-btn');
const calMonthLabel     = document.getElementById('cal-month-label');
const calGrid           = document.getElementById('cal-grid');
const calDayPanel       = document.getElementById('cal-day-panel');
const calDayTitle       = document.getElementById('cal-day-title');
const calDayList        = document.getElementById('cal-day-list');
const calDayEmpty       = document.getElementById('cal-day-empty');
const calDayClose       = document.getElementById('cal-day-close');

const pigDisplayEl      = document.getElementById('pig-display');
const pigVoucherBadge   = document.getElementById('pig-voucher-badge');
const pigEventBtn       = document.getElementById('pig-event-btn');
const pigBubble         = document.getElementById('pig-bubble');
const pigEventModal     = document.getElementById('pig-event-modal');
const pigEventAnimEl    = document.getElementById('pig-event-anim');
const pigEventTitleEl   = document.getElementById('pig-event-title');
const pigEventDescEl    = document.getElementById('pig-event-desc');
const pigEventCloseBtn  = document.getElementById('pig-event-close-btn');

/* ── 데이터 ─────────────────────────────────────────────── */
function loadTodos() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!Array.isArray(raw)) return [];
    return raw.filter(t =>
      t && typeof t === 'object' &&
      typeof t.text === 'string' && t.text.trim() &&
      typeof t.id === 'number'
    );
  } catch {
    return [];
  }
}

function saveTodos() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
  } catch (err) {
    if (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED') {
      showToast('저장 공간이 부족합니다. 완료된 항목을 정리해주세요.', null, null, 'error');
    } else {
      showToast('저장에 실패했습니다. 브라우저 설정을 확인해주세요.', null, null, 'error');
    }
  }
}

/* ── 테마 ────────────────────────────────────────────────── */
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem(THEME_KEY, theme);
  if (typeof bgTheme !== 'undefined' && bgTheme === 'minions') updateMinions(currentFilter);
}

function toggleTheme() {
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
}

/* ── 모달 ────────────────────────────────────────────────── */
function showConfirm(message, onConfirm) {
  modalMsg.textContent = message;
  pendingConfirm = onConfirm;
  modal.removeAttribute('hidden');
  setTimeout(() => modalConfirmBtn.focus(), 50);
}

function closeModal(confirmed) {
  modal.setAttribute('hidden', '');
  if (confirmed && pendingConfirm) pendingConfirm();
  pendingConfirm = null;
}

/* ── 토스트 ──────────────────────────────────────────────── */
function showToast(message, actionLabel = null, actionFn = null, type = 'info') {
  clearTimeout(toastTimer);
  toastMsg.textContent = message;
  toast.dataset.type = type;

  if (actionLabel && actionFn) {
    toastActionBtn.textContent = actionLabel;
    toastActionBtn.removeAttribute('hidden');
    toastActionBtn.onclick = () => { hideToast(); actionFn(); };
  } else {
    toastActionBtn.setAttribute('hidden', '');
    toastActionBtn.onclick = null;
  }

  toast.removeAttribute('hidden');
  toastTimer = setTimeout(hideToast, type === 'error' ? 5000 : 4000);
}

function hideToast() {
  clearTimeout(toastTimer);
  toast.setAttribute('hidden', '');
}

/* ── CRUD ────────────────────────────────────────────────── */
function addTodo() {
  const text = input.value.trim();
  if (!text) {
    input.focus();
    return;
  }

  // 중복 확인 (미완료 항목 중 동일 텍스트)
  const isDuplicate = todos.some(
    t => t.text.trim().toLowerCase() === text.toLowerCase() && !t.completed
  );

  if (isDuplicate && !duplicateConfirmed) {
    duplicateConfirmed = true;
    clearTimeout(duplicateTimer);
    duplicateWarning.removeAttribute('hidden');
    duplicateTimer = setTimeout(() => {
      duplicateConfirmed = false;
      duplicateWarning.setAttribute('hidden', '');
    }, 3000);
    return;
  }

  // 중복 경고 상태 초기화
  duplicateConfirmed = false;
  clearTimeout(duplicateTimer);
  duplicateWarning.setAttribute('hidden', '');

  const id = Date.now();
  pendingAddId = id;

  todos.push({
    id,
    text: text.slice(0, MAX_TEXT),
    category: categorySelect.value,
    completed: false,
    createdAt: new Date().toISOString(),
    dueDate: dueDateInput.value || null,
  });

  saveTodos();
  render();
  input.value = '';
  dueDateInput.value = '';
  input.focus();
}

function toggleTodo(id) {
  const todo = todos.find(t => t.id === id);
  if (!todo) return;
  todo.completed = !todo.completed;
  saveTodos();
  render();
}

function deleteTodo(id) {
  const idx = todos.findIndex(t => t.id === id);
  if (idx === -1) return;

  const deleted = todos[idx];
  undoItem = { todo: { ...deleted }, idx };

  const li = list.querySelector(`[data-id="${id}"]`);
  if (li) {
    li.classList.add('leaving');
    setTimeout(() => {
      todos = todos.filter(t => t.id !== id);
      saveTodos();
      render();
    }, 250);
  } else {
    todos = todos.filter(t => t.id !== id);
    saveTodos();
    render();
  }

  const label = deleted.text.length > 22
    ? deleted.text.slice(0, 22) + '…'
    : deleted.text;
  showToast(`"${label}" 삭제됨`, '되돌리기', undoDelete);
}

function undoDelete() {
  if (!undoItem) return;
  const { todo, idx } = undoItem;
  todos.splice(Math.min(idx, todos.length), 0, todo);
  undoItem = null;
  pendingAddId = todo.id; // animate restored item
  saveTodos();
  render();
}

function updateTodo(id, newText) {
  const todo = todos.find(t => t.id === id);
  if (!todo) return;
  const trimmed = newText.trim().slice(0, MAX_TEXT);
  if (!trimmed) return;
  todo.text = trimmed;
  saveTodos();
  render();
}

function clearCompleted() {
  const count = todos.filter(t => t.completed).length;
  if (count === 0) return;
  showConfirm(`완료된 항목 ${count}개를 모두 삭제할까요?`, () => {
    todos = todos.filter(t => !t.completed);
    saveTodos();
    render();
    showToast(`완료된 항목 ${count}개를 삭제했습니다`);
  });
}

/* ── 내보내기 / 가져오기 ─────────────────────────────────── */
function exportTodos() {
  if (todos.length === 0) {
    showToast('내보낼 할 일이 없습니다', null, null, 'error');
    return;
  }
  try {
    const json = JSON.stringify(todos, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `my-tasks-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`${todos.length}개의 할 일을 내보냈습니다`);
  } catch {
    showToast('내보내기에 실패했습니다', null, null, 'error');
  }
}

function importTodos(file) {
  if (!file) return;
  if (!file.name.endsWith('.json') && file.type !== 'application/json') {
    showToast('JSON 파일만 가져올 수 있습니다', null, null, 'error');
    return;
  }

  const reader = new FileReader();

  reader.onload = (e) => {
    try {
      const raw = JSON.parse(e.target.result);
      if (!Array.isArray(raw)) throw new Error('올바른 JSON 배열 형식이 아닙니다');

      const valid = raw.filter(item =>
        item && typeof item === 'object' &&
        typeof item.text === 'string' && item.text.trim()
      );
      if (valid.length === 0) throw new Error('유효한 할 일 항목이 없습니다');

      const now = Date.now();
      const imported = valid.map((item, i) => ({
        id: now + i,
        text: String(item.text).trim().slice(0, MAX_TEXT),
        category: CATEGORIES.includes(item.category) ? item.category : '개인',
        completed: typeof item.completed === 'boolean' ? item.completed : false,
        createdAt: isValidDate(item.createdAt) ? item.createdAt : new Date().toISOString(),
        dueDate: (typeof item.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.dueDate))
          ? item.dueDate : null,
      }));

      const action = () => {
        todos = [...todos, ...imported];
        saveTodos();
        render();
        showToast(`${imported.length}개의 할 일을 추가했습니다`);
      };

      if (todos.length > 0) {
        showConfirm(
          `${imported.length}개의 할 일을 기존 목록에 추가할까요?`,
          action
        );
      } else {
        todos = imported;
        saveTodos();
        render();
        showToast(`${imported.length}개의 할 일을 불러왔습니다`);
      }
    } catch (err) {
      const msg = err instanceof SyntaxError
        ? 'JSON 형식이 올바르지 않습니다'
        : (err.message || '알 수 없는 오류');
      showToast(`가져오기 실패: ${msg}`, null, null, 'error');
    }
  };

  reader.onerror = () => showToast('파일을 읽을 수 없습니다', null, null, 'error');
  reader.readAsText(file, 'utf-8');
}

function isValidDate(str) {
  if (!str || typeof str !== 'string') return false;
  const d = new Date(str);
  return !isNaN(d.getTime());
}

/* ── 인라인 수정 ─────────────────────────────────────────── */
function startEdit(id, textSpan) {
  const todo = todos.find(t => t.id === id);
  if (!todo || todo.completed) return;

  const editInput = document.createElement('input');
  editInput.type       = 'text';
  editInput.className  = 'edit-input';
  editInput.value      = todo.text;
  editInput.maxLength  = MAX_TEXT;
  editInput.setAttribute('aria-label', `할 일 수정: ${todo.text}`);

  const hint = document.createElement('span');
  hint.className   = 'edit-hint';
  hint.textContent = 'Enter 저장 · ESC 취소';
  hint.setAttribute('aria-hidden', 'true');

  textSpan.replaceWith(editInput);
  editInput.parentElement.after(hint);
  editInput.focus();
  editInput.select();

  let settled = false;

  function commit(cancel) {
    if (settled) return;
    settled = true;
    hint.remove();
    const newText = editInput.value.trim();
    if (!cancel && newText && newText !== todo.text) {
      updateTodo(id, newText);
    } else {
      render();
    }
  }

  editInput.addEventListener('keydown', e => {
    if (e.key === 'Enter')  { e.preventDefault(); commit(false); }
    if (e.key === 'Escape') { commit(true); }
  });
  editInput.addEventListener('blur', () => commit(false));
}

/* ── 아기돼지 ────────────────────────────────────────────── */
const PIG_EVENTS = [
  { emoji: '🍎', name: '먹이 주기',       desc: '아기돼지에게 빨간 사과를 줬어요!\n아기돼지가 꿀꺽꿀꺽 맛있게 먹네요! 🍎' },
  { emoji: '🛁', name: '목욕 시키기',     desc: '아기돼지를 뽀송뽀송하게 씻겨줬어요!\n"꿀꿀~ 너무 시원해요!" ✨' },
  { emoji: '🎵', name: '자장가 불러주기', desc: '아기돼지에게 자장가를 불러줬어요!\n아기돼지가 스르르 잠들었어요 😴' },
  { emoji: '🌸', name: '꽃밭 산책',       desc: '아기돼지와 꽃밭을 함께 산책했어요!\n아기돼지가 코로 꽃향기를 맡으며 행복해해요! 🌸' },
  { emoji: '🫂', name: '꼭 안아주기',     desc: '아기돼지를 폭 안아줬어요!\n아기돼지가 꼬리를 살랑살랑 흔들어요 💕' },
  { emoji: '🎠', name: '같이 놀기',       desc: '아기돼지와 신나게 뛰어놀았어요!\n아기돼지가 방방 뛰며 좋아해요! 🎉' },
];

const PIG_BUBBLES_NORMAL = [
  '할 일을 모두 끝내면 선물권을 줄게요! 🎁',
  '오늘도 화이팅이에요! 꿀꿀~',
  '잘 하고 있어요! 조금만 더!',
  '저는 항상 응원하고 있어요! 🐷',
  '오늘 할 일을 다 끝내봐요!',
];
const PIG_BUBBLES_HAPPY = [
  '와~ 모두 완료했어요! 최고예요! 🎉',
  '선물권이 생겼어요! 저와 놀아요! 🎁',
  '100% 달성! 오늘 정말 대단해요! ✨',
  '꿀꿀! 선물권으로 저와 시간을 보내요! 💕',
  '완전 최고예요! 저도 기뻐요! 🐷',
];

function pigSVG(mood = 'normal', size = 80) {
  const isHappy = mood === 'happy';
  const eyeL = isHappy
    ? `<path d="M38 32 Q42 28 46 32" stroke="#3a1a2a" stroke-width="2.2" fill="none" stroke-linecap="round"/>`
    : `<circle cx="42" cy="33" r="3.5" fill="#3a1a2a"/><circle cx="43.5" cy="31.5" r="1" fill="white" opacity=".8"/>`;
  const eyeR = isHappy
    ? `<path d="M54 32 Q58 28 62 32" stroke="#3a1a2a" stroke-width="2.2" fill="none" stroke-linecap="round"/>`
    : `<circle cx="58" cy="33" r="3.5" fill="#3a1a2a"/><circle cx="59.5" cy="31.5" r="1" fill="white" opacity=".8"/>`;
  const mouth = isHappy
    ? `<path d="M42 50 Q50 57 58 50" stroke="#c05070" stroke-width="2.2" fill="none" stroke-linecap="round"/>`
    : `<path d="M44 51 Q50 55 56 51" stroke="#c05070" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
  const cheeks = isHappy
    ? `<circle cx="37" cy="44" r="5.5" fill="#ff8fa3" opacity="0.45"/>
       <circle cx="63" cy="44" r="5.5" fill="#ff8fa3" opacity="0.45"/>` : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">
    <path d="M76 64 Q87 57 83 67 Q79 77 72 69" stroke="#f0a0b8" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <ellipse cx="50" cy="65" rx="27" ry="21" fill="#ffb3c6"/>
    <circle  cx="50" cy="38" r="23" fill="#ffb3c6"/>
    <ellipse cx="31" cy="20" rx="10" ry="13" fill="#ffb3c6" transform="rotate(-12 31 20)"/>
    <ellipse cx="31" cy="20" rx="6"  ry="8"  fill="#ff8fa3" transform="rotate(-12 31 20)"/>
    <ellipse cx="69" cy="20" rx="10" ry="13" fill="#ffb3c6" transform="rotate(12 69 20)"/>
    <ellipse cx="69" cy="20" rx="6"  ry="8"  fill="#ff8fa3" transform="rotate(12 69 20)"/>
    ${eyeL}${eyeR}${cheeks}
    <ellipse cx="50" cy="47" rx="12" ry="9" fill="#ff8fa3"/>
    <circle cx="45.5" cy="48" r="2.8" fill="#c05070"/>
    <circle cx="54.5" cy="48" r="2.8" fill="#c05070"/>
    ${mouth}
    <ellipse cx="34" cy="84" rx="9" ry="7" fill="#ffb3c6"/>
    <ellipse cx="66" cy="84" rx="9" ry="7" fill="#ffb3c6"/>
  </svg>`;
}

function renderPig() {
  const hasVouchers = pigVouchers > 0;
  const mood = hasVouchers ? 'happy' : 'normal';

  if (mood !== pigLastMood) {
    const pool = hasVouchers ? PIG_BUBBLES_HAPPY : PIG_BUBBLES_NORMAL;
    pigBubbleText = pool[Math.floor(Math.random() * pool.length)];
    pigLastMood = mood;
  }
  if (!pigBubbleText) {
    pigBubbleText = PIG_BUBBLES_NORMAL[Math.floor(Math.random() * PIG_BUBBLES_NORMAL.length)];
  }

  pigDisplayEl.innerHTML = pigSVG(mood);
  pigVoucherBadge.textContent = hasVouchers ? `🎁 ×${pigVouchers}` : '';
  pigVoucherBadge.hidden = !hasVouchers;
  pigEventBtn.disabled = !hasVouchers;
  pigBubble.textContent = pigBubbleText;
}

function checkAndAwardPigVoucher(total, pct) {
  if (prevPigPct === -1) {
    prevPigPct = pct;
    renderPig();
    return;
  }
  if (total > 0 && pct === 100 && prevPigPct < 100) {
    pigVouchers++;
    localStorage.setItem(PIG_VOUCHERS_KEY, pigVouchers);
    prevPigPct = pct;
    renderPig();
    showToast('🎉 할 일 100% 완료! 아기돼지 선물권을 받았어요 🐷🎁');
    const pigSection = document.getElementById('pig-section');
    pigSection.classList.add('pig-reward');
    setTimeout(() => pigSection.classList.remove('pig-reward'), 1000);
  } else {
    prevPigPct = pct;
  }
}

function usePigVoucher() {
  if (pigVouchers <= 0) return;
  pigVouchers--;
  localStorage.setItem(PIG_VOUCHERS_KEY, pigVouchers);
  const ev = PIG_EVENTS[Math.floor(Math.random() * PIG_EVENTS.length)];
  pigEventAnimEl.innerHTML = `
    <div class="pig-event-emoji">${ev.emoji}</div>
    <div class="pig-event-pig">${pigSVG('happy', 90)}</div>
    <div class="pig-hearts">❤️ 💕 ❤️</div>
  `;
  pigEventTitleEl.textContent = ev.name;
  pigEventDescEl.textContent  = ev.desc;
  pigEventModal.removeAttribute('hidden');
  setTimeout(() => pigEventCloseBtn.focus(), 50);
  renderPig();
}

pigEventBtn.addEventListener('click', usePigVoucher);
pigEventCloseBtn.addEventListener('click', () => {
  pigEventModal.setAttribute('hidden', '');
  pigLastMood = 'init'; // refresh bubble on next renderPig
  renderPig();
});
pigEventModal.addEventListener('click', e => {
  if (e.target === pigEventModal) pigEventModal.setAttribute('hidden', '');
});

/* ── 대시보드 ────────────────────────────────────────────── */
function getEncouragingMessage(pct, total) {
  if (total === 0) return '오늘 할 일을 추가해보세요! 시작이 반이에요 ✨';
  if (pct === 100) return '모든 할 일 완료! 오늘도 정말 수고했어요! 🎉';
  if (pct >= 80)   return '거의 다 왔어요! 조금만 더 힘내봐요! 💪';
  if (pct >= 50)   return '절반 이상 완료! 훌륭하게 해내고 있어요! 👍';
  if (pct >= 20)   return '좋은 시작이에요! 하나씩 해결해봐요! 🚀';
  return '오늘도 화이팅! 첫 번째 항목을 완료해봐요! 💡';
}

function renderDashboard() {
  const total    = todos.length;
  const done     = todos.filter(t => t.completed).length;
  const totalPct = total === 0 ? 0 : Math.round((done / total) * 100);
  const message  = getEncouragingMessage(totalPct, total);

  checkAndAwardPigVoucher(total, totalPct);

  const catStats = CATEGORIES.map(cat => {
    const items   = todos.filter(t => t.category === cat);
    const catDone = items.filter(t => t.completed).length;
    const pct     = items.length === 0 ? 0 : Math.round((catDone / items.length) * 100);
    return { cat, total: items.length, done: catDone, pct };
  });

  dashboard.innerHTML = `
    <div class="dash-header">
      <span class="dash-label">전체 진행률</span>
      <span class="dash-count">${done} / ${total} 완료</span>
    </div>
    <div class="dash-bar-track"
      role="progressbar"
      aria-valuenow="${totalPct}" aria-valuemin="0" aria-valuemax="100"
      aria-label="전체 진행률 ${totalPct}퍼센트">
      <div class="dash-bar-fill" style="width:${totalPct}%"></div>
    </div>
    <div class="dash-pct" aria-hidden="true">${totalPct}%</div>
    <p class="dash-message" aria-live="polite">${message}</p>
    <div class="dash-cats">
      ${catStats.map(({ cat, total: ct, done: cd, pct }) => `
        <div>
          <div class="dash-cat-header">
            <span class="dash-cat-name">${CAT_ICONS[cat]} ${cat}</span>
            <span class="dash-cat-count" aria-hidden="true">${cd}/${ct}</span>
          </div>
          <div class="mini-bar-track"
            role="progressbar"
            aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"
            aria-label="${cat} 진행률 ${pct}퍼센트, ${cd}개 중 ${ct}개">
            <div class="mini-bar-fill cat-${cat}" style="width:${pct}%"></div>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

/* ── 정렬 + 필터 ─────────────────────────────────────────── */
function getFilteredTodos() {
  let base = currentFilter === '전체'
    ? [...todos]
    : todos.filter(t => t.category === currentFilter);

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    base = base.filter(t => t.text.toLowerCase().includes(q));
  }

  base.sort((a, b) => {
    // 미완료 항상 상단
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    // 같은 완료 상태 내에서 선택된 정렬 적용
    switch (currentSort) {
      case 'oldest':
        return new Date(a.createdAt) - new Date(b.createdAt);
      case 'category':
        return a.category.localeCompare(b.category, 'ko') ||
               new Date(b.createdAt) - new Date(a.createdAt);
      case 'status':
        return 0;
      default: // newest
        return new Date(b.createdAt) - new Date(a.createdAt);
    }
  });

  return base;
}

function timeAgo(isoString) {
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    const diff = Math.floor((Date.now() - d) / 1000);
    if (diff < 0)      return '방금 전';
    if (diff < 60)     return '방금 전';
    if (diff < 3600)   return `${Math.floor(diff / 60)}분 전`;
    if (diff < 86400)  return `${Math.floor(diff / 3600)}시간 전`;
    if (diff < 2592000) return `${Math.floor(diff / 86400)}일 전`;
    return d.toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

/* ── 렌더링 ─────────────────────────────────────────────── */
function render() {
  renderDashboard();
  if (!calendarSection.hidden) renderCalendar();
  clearCompletedBtn.disabled = !todos.some(t => t.completed);

  list.innerHTML = '';
  const filtered = getFilteredTodos();

  if (filtered.length === 0) {
    if (todos.length === 0) {
      emptyMsg.textContent = '할 일이 없습니다. 추가해보세요!';
    } else if (searchQuery) {
      emptyMsg.textContent = `"${searchQuery}"에 대한 검색 결과가 없습니다`;
    } else {
      emptyMsg.textContent = '이 카테고리에 할 일이 없습니다';
    }
    emptyMsg.classList.add('visible');
    return;
  }
  emptyMsg.classList.remove('visible');

  filtered.forEach(todo => {
    const li = document.createElement('li');
    li.className        = 'todo-item' + (todo.completed ? ' completed' : '');
    li.dataset.category = todo.category || '';
    li.dataset.id       = todo.id;
    li.setAttribute('role', 'listitem');

    if (todo.id === pendingAddId) {
      li.classList.add('entering');
      pendingAddId = null;
    }

    // 체크박스
    const checkbox = document.createElement('input');
    checkbox.type    = 'checkbox';
    checkbox.checked = todo.completed;
    checkbox.setAttribute('aria-label',
      `${todo.text} — ${todo.completed ? '완료됨. 클릭하면 미완료로 변경' : '미완료. 클릭하면 완료로 변경'}`
    );
    checkbox.addEventListener('change', () => toggleTodo(todo.id));

    // 본문
    const body = document.createElement('div');
    body.className = 'todo-body';

    const top = document.createElement('div');
    top.className = 'todo-top';

    const textSpan = document.createElement('span');
    textSpan.className   = 'todo-text';
    textSpan.textContent = todo.text;
    textSpan.setAttribute('aria-label', `할 일: ${todo.text}. 더블클릭하여 수정`);
    textSpan.title = '더블클릭하여 수정';
    textSpan.addEventListener('dblclick', () => startEdit(todo.id, textSpan));

    const badge = document.createElement('span');
    badge.className        = 'category-badge';
    badge.dataset.category = todo.category || '';
    badge.textContent      = todo.category || '';
    badge.setAttribute('aria-label', `카테고리: ${todo.category}`);

    top.appendChild(textSpan);
    top.appendChild(badge);

    const meta = document.createElement('div');
    meta.className = 'todo-meta';

    const timeSpan = document.createElement('span');
    timeSpan.className   = 'todo-time';
    timeSpan.textContent = timeAgo(todo.createdAt);
    timeSpan.setAttribute('aria-label', `등록: ${timeAgo(todo.createdAt)}`);
    meta.appendChild(timeSpan);

    if (todo.dueDate) {
      const today = new Date().toISOString().slice(0, 10);
      const [, dm, dd] = todo.dueDate.split('-').map(Number);
      const dueBadge = document.createElement('span');
      dueBadge.className = 'todo-due-badge';
      if (!todo.completed && todo.dueDate < today) dueBadge.classList.add('overdue');
      else if (!todo.completed && todo.dueDate === today) dueBadge.classList.add('due-today');
      dueBadge.textContent = `📅 ${dm}/${dd}`;
      dueBadge.setAttribute('aria-label', `마감일: ${dm}월 ${dd}일`);
      meta.appendChild(dueBadge);
    }

    body.appendChild(top);
    body.appendChild(meta);

    // 삭제 버튼
    const deleteBtn = document.createElement('button');
    deleteBtn.className   = 'delete-btn';
    deleteBtn.textContent = '✕';
    deleteBtn.setAttribute('aria-label', `"${todo.text}" 삭제`);
    deleteBtn.addEventListener('click', () => deleteTodo(todo.id));

    li.appendChild(checkbox);
    li.appendChild(body);
    li.appendChild(deleteBtn);
    list.appendChild(li);
  });
}

/* ── 캘린더 ─────────────────────────────────────────────── */
function renderCalendar() {
  const todayStr = new Date().toISOString().slice(0, 10);

  calMonthLabel.textContent = `${calYear}년 ${calMonth + 1}월`;

  const tasksByDate = {};
  todos.forEach(t => {
    if (!t.dueDate) return;
    if (!tasksByDate[t.dueDate]) tasksByDate[t.dueDate] = { total: 0, done: 0 };
    tasksByDate[t.dueDate].total++;
    if (t.completed) tasksByDate[t.dueDate].done++;
  });

  const firstDow  = new Date(calYear, calMonth, 1).getDay();
  const daysInMon = new Date(calYear, calMonth + 1, 0).getDate();

  calGrid.innerHTML = '';

  for (let i = 0; i < firstDow; i++) {
    const empty = document.createElement('div');
    empty.className = 'cal-cell cal-cell-empty';
    calGrid.appendChild(empty);
  }

  for (let d = 1; d <= daysInMon; d++) {
    const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const cell = document.createElement('button');
    cell.className = 'cal-cell';
    cell.setAttribute('aria-label', `${calYear}년 ${calMonth + 1}월 ${d}일`);

    if (dateStr === todayStr)   cell.classList.add('cal-today');
    if (dateStr === calSelected) cell.classList.add('cal-selected');

    const dow = new Date(calYear, calMonth, d).getDay();
    if (dow === 0) cell.classList.add('cal-sunday');
    if (dow === 6) cell.classList.add('cal-saturday');

    const numEl = document.createElement('span');
    numEl.className = 'cal-day-num';
    numEl.textContent = d;
    cell.appendChild(numEl);

    const info = tasksByDate[dateStr];
    if (info) {
      const dots = document.createElement('div');
      dots.className = 'cal-dots';
      const dot = document.createElement('span');
      dot.className = 'cal-dot' + (info.done === info.total ? ' cal-dot-done' : '');
      dots.appendChild(dot);
      if (info.total > 1) {
        dots.appendChild(Object.assign(document.createElement('span'), {
          className: 'cal-dot-count'
        }));
        dots.lastChild.textContent = info.total;
      }
      cell.appendChild(dots);
      cell.setAttribute('aria-label',
        `${calYear}년 ${calMonth + 1}월 ${d}일, 할 일 ${info.total}개`);
    }

    cell.addEventListener('click', () => selectCalDay(dateStr));
    calGrid.appendChild(cell);
  }

  if (calSelected) renderCalDayPanel();
}

function selectCalDay(dateStr) {
  if (calSelected === dateStr) {
    calSelected = null;
    calDayPanel.setAttribute('hidden', '');
    renderCalendar();
    return;
  }
  calSelected = dateStr;
  renderCalendar();
  renderCalDayPanel();
}

function renderCalDayPanel() {
  if (!calSelected) { calDayPanel.setAttribute('hidden', ''); return; }

  const [y, m, d] = calSelected.split('-').map(Number);
  calDayTitle.textContent = `${y}년 ${m}월 ${d}일`;

  const dayTodos = todos.filter(t => t.dueDate === calSelected);

  calDayList.innerHTML = '';
  if (dayTodos.length === 0) {
    calDayEmpty.removeAttribute('hidden');
  } else {
    calDayEmpty.setAttribute('hidden', '');
    dayTodos.forEach(todo => {
      const li = document.createElement('li');
      li.className = 'cal-task-item' + (todo.completed ? ' completed' : '');

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = todo.completed;
      cb.setAttribute('aria-label', todo.text);
      cb.addEventListener('change', () => { toggleTodo(todo.id); renderCalendar(); });

      const text = document.createElement('span');
      text.className = 'cal-task-text';
      text.textContent = todo.text;

      const badge = document.createElement('span');
      badge.className = 'category-badge';
      badge.dataset.category = todo.category;
      badge.textContent = todo.category;

      li.appendChild(cb);
      li.appendChild(text);
      li.appendChild(badge);
      calDayList.appendChild(li);
    });
  }

  calDayPanel.removeAttribute('hidden');
}

calPrevBtn.addEventListener('click', () => {
  if (--calMonth < 0) { calMonth = 11; calYear--; }
  renderCalendar();
});
calNextBtn.addEventListener('click', () => {
  if (++calMonth > 11) { calMonth = 0; calYear++; }
  renderCalendar();
});
calTodayBtn.addEventListener('click', () => {
  const t = new Date();
  calYear = t.getFullYear(); calMonth = t.getMonth();
  renderCalendar();
});
calDayClose.addEventListener('click', () => {
  calSelected = null;
  calDayPanel.setAttribute('hidden', '');
  renderCalendar();
});
calendarToggleBtn.addEventListener('click', () => {
  if (calendarSection.hidden) {
    calendarSection.removeAttribute('hidden');
    calendarToggleBtn.classList.add('active');
    renderCalendar();
  } else {
    calendarSection.setAttribute('hidden', '');
    calendarToggleBtn.classList.remove('active');
  }
});

/* ── 아쿠아리움 ─────────────────────────────────────────── */

function whaleSVG() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 110" width="180" height="90" aria-hidden="true">
    <ellipse cx="118" cy="58" rx="88" ry="36" fill="#4a9fd4" opacity="0.9"/>
    <ellipse cx="100" cy="44" rx="50" ry="18" fill="white" opacity="0.12"/>
    <path d="M33 52 C14 28,-14 26,-6 42 C0 54,26 54,33 52Z" fill="#4a9fd4" opacity="0.9"/>
    <path d="M33 64 C14 88,-14 90,-6 74 C0 62,26 62,33 64Z" fill="#4a9fd4" opacity="0.9"/>
    <path d="M95 80 C76 100,46 98,50 86 C54 74,88 74,95 80Z" fill="#3a8fc0" opacity="0.8"/>
    <circle cx="172" cy="48" r="6" fill="white" opacity="0.9"/>
    <circle cx="174" cy="48" r="3" fill="#0d2a45"/>
    <circle cx="175" cy="47" r="1.2" fill="white" opacity="0.7"/>
    <path d="M158 62 Q168 68 178 62" stroke="white" stroke-width="1.8" fill="none" opacity="0.4"/>
  </svg>`;
}

function jellyfishSVG(hue) {
  const bell  = `hsla(${hue},65%,78%,0.85)`;
  const inner = `hsla(${hue},55%,65%,0.55)`;
  const tent  = `hsla(${hue},50%,72%,0.55)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 130" width="60" height="98" aria-hidden="true">
    <path d="M10 40 Q10 6 40 6 Q70 6 70 40 Q70 56 40 60 Q10 56 10 40Z" fill="${bell}"/>
    <path d="M18 38 Q18 12 40 12 Q62 12 62 38 Q62 52 40 56 Q18 52 18 38Z" fill="${inner}"/>
    <ellipse cx="32" cy="26" rx="10" ry="7" fill="white" opacity="0.22"/>
    <path d="M28 60 C22 78,26 90,20 108" stroke="${tent}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M35 60 C32 80,35 94,30 112" stroke="${tent}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <path d="M40 60 C40 82,40 96,40 116" stroke="${tent}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M45 60 C48 80,45 94,50 112" stroke="${tent}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    <path d="M52 60 C58 78,54 90,60 108" stroke="${tent}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path d="M23 58 C16 76,20 96,14 118" stroke="${tent}" stroke-width="1.2" fill="none" opacity="0.55" stroke-linecap="round"/>
    <path d="M57 58 C64 76,60 96,66 118" stroke="${tent}" stroke-width="1.2" fill="none" opacity="0.55" stroke-linecap="round"/>
  </svg>`;
}

const FISH_COLORS = [
  ['#f7c948','#c8940f'],
  ['#e05c5c','#b02020'],
  ['#5ba8e5','#2468b0'],
  ['#5cc87a','#289048'],
  ['#e08845','#b84c10'],
];

function fishSVG(bodyColor, finColor) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 36" width="44" height="28" aria-hidden="true">
    <path d="M8 18 L-5 6 L-5 30Z" fill="${finColor}" opacity="0.9"/>
    <ellipse cx="28" cy="18" rx="23" ry="12" fill="${bodyColor}"/>
    <ellipse cx="26" cy="21" rx="14" ry="6" fill="white" opacity="0.18"/>
    <path d="M18 8 Q26 1 34 8" fill="${finColor}" opacity="0.85"/>
    <path d="M32 24 Q36 30 30 30 Q26 26 32 24Z" fill="${finColor}" opacity="0.75"/>
    <circle cx="44" cy="14" r="4" fill="white" opacity="0.9"/>
    <circle cx="45" cy="14" r="2" fill="#111"/>
    <circle cx="46" cy="13" r="0.9" fill="white"/>
    <path d="M24 11 Q28 9 32 11" stroke="${finColor}" stroke-width="0.8" fill="none" opacity="0.4"/>
    <path d="M20 16 Q24 14 28 16" stroke="${finColor}" stroke-width="0.8" fill="none" opacity="0.4"/>
  </svg>`;
}

function rnd(min, max) { return min + Math.random() * (max - min); }

function spawnWhale(layer, yPct, goRight, durationS, delaySec) {
  const wrap = document.createElement('div');
  wrap.style.cssText = `position:absolute;top:${yPct}%;width:100%;`;

  const swimmer = document.createElement('div');
  swimmer.style.cssText =
    `position:absolute;animation:${goRight ? 'aq-ltr' : 'aq-rtl'} ${durationS}s linear infinite -${delaySec}s;`;

  const bobDur = rnd(6, 10);
  const bob    = document.createElement('div');
  bob.style.animation = `aq-bob ${bobDur}s ease-in-out infinite -${rnd(0, bobDur).toFixed(1)}s`;

  const flipper = document.createElement('div');
  if (!goRight) flipper.style.transform = 'scaleX(-1)';
  flipper.innerHTML = whaleSVG();

  bob.appendChild(flipper);
  swimmer.appendChild(bob);
  wrap.appendChild(swimmer);
  layer.appendChild(wrap);
}

function spawnJellyfish(layer, xPct, durationS, delaySec, hue) {
  const outer = document.createElement('div');
  outer.style.cssText =
    `position:absolute;left:${xPct}%;animation:aq-rise ${durationS}s linear infinite -${delaySec}s;`;

  const swayDur = rnd(3, 6);
  const sway    = document.createElement('div');
  sway.style.animation = `aq-sway ${swayDur}s ease-in-out infinite -${rnd(0, swayDur).toFixed(1)}s`;

  const pulseDur = rnd(2.4, 3.6);
  const pulse    = document.createElement('div');
  pulse.style.cssText =
    `animation:aq-pulse ${pulseDur}s ease-in-out infinite -${rnd(0, pulseDur).toFixed(1)}s;transform-origin:center 35%;`;
  pulse.innerHTML = jellyfishSVG(hue);

  sway.appendChild(pulse);
  outer.appendChild(sway);
  layer.appendChild(outer);
}

function spawnFishSchool(layer, yPct, goRight, durationS, delaySec) {
  const count = 9;
  for (let i = 0; i < count; i++) {
    const fc      = FISH_COLORS[i % FISH_COLORS.length];
    const dur     = durationS + rnd(-5, 5);
    const del     = (delaySec + (i / count) * durationS * 0.75) % dur;
    const yOffset = Math.max(5, Math.min(88, yPct + rnd(-12, 12)));

    const wrap    = document.createElement('div');
    wrap.style.cssText = `position:absolute;top:${yOffset}%;width:100%;`;

    const swimmer = document.createElement('div');
    swimmer.style.cssText =
      `position:absolute;animation:${goRight ? 'aq-ltr' : 'aq-rtl'} ${dur}s linear infinite -${del.toFixed(1)}s;`;

    const bobDur  = rnd(2, 4);
    const bob     = document.createElement('div');
    bob.style.animation = `aq-bob ${bobDur}s ease-in-out infinite -${rnd(0, bobDur).toFixed(1)}s`;

    const flipper = document.createElement('div');
    if (!goRight) flipper.style.transform = 'scaleX(-1)';
    flipper.innerHTML = fishSVG(fc[0], fc[1]);

    bob.appendChild(flipper);
    swimmer.appendChild(bob);
    wrap.appendChild(swimmer);
    layer.appendChild(wrap);
  }
}

function initBubbles() {
  const container = document.getElementById('aq-bubbles');
  for (let i = 0; i < 20; i++) {
    const b   = document.createElement('div');
    b.className = 'aq-bubble';
    const sz  = rnd(4, 14);
    const dur = rnd(8, 22);
    b.style.cssText =
      `width:${sz}px;height:${sz}px;left:${rnd(2, 96)}%;animation-duration:${dur}s;animation-delay:-${rnd(0, dur).toFixed(1)}s;`;
    container.appendChild(b);
  }
}

function updateAquarium(filter) {
  const layer = document.getElementById('aq-creatures');
  layer.style.transition = 'opacity 0.5s ease';
  layer.style.opacity    = '0';
  setTimeout(() => {
    layer.innerHTML = '';

    if (filter === '전체' || filter === '업무') {
      const n = filter === '업무' ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const goRight = i % 2 === 0;
        const dur     = rnd(36, 56);
        spawnWhale(layer, rnd(12, 62), goRight, dur, rnd(0, dur));
      }
    }

    if (filter === '전체' || filter === '개인') {
      const n    = filter === '개인' ? 6 : 3;
      const hues = [185, 260, 200, 240, 170, 220];
      for (let i = 0; i < n; i++) {
        const dur = rnd(18, 30);
        spawnJellyfish(layer, rnd(4, 82), dur, rnd(0, dur), hues[i % hues.length]);
      }
    }

    if (filter === '전체' || filter === '공부') {
      const n = filter === '공부' ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const goRight = i % 2 === 0;
        const dur     = rnd(20, 34);
        spawnFishSchool(layer, rnd(25, 72), goRight, dur, rnd(0, dur));
      }
    }

    layer.style.opacity = '1';
  }, 500);
}

/* ── 미니언즈 테마 ───────────────────────────────────────── */
function minionSVG({ eyes = 1, item = null } = {}) {
  const ey1 = `<circle cx="35" cy="25" r="12.5" fill="white"/>
    <circle cx="35" cy="25" r="9.5" fill="#bedaf8"/>
    <circle cx="35" cy="25" r="6" fill="#111"/>
    <circle cx="32" cy="22" r="2" fill="white"/>
    <circle cx="37" cy="27" r="1" fill="white" opacity=".65"/>
    <circle cx="35" cy="25" r="11.8" fill="none" stroke="#aaa" stroke-width="1.5"/>`;
  const ey2 = `<circle cx="23" cy="25" r="10" fill="white"/>
    <circle cx="23" cy="25" r="7.5" fill="#bedaf8"/>
    <circle cx="23" cy="25" r="4.5" fill="#111"/>
    <circle cx="21" cy="23" r="1.6" fill="white"/>
    <circle cx="23" cy="25" r="9.3" fill="none" stroke="#aaa" stroke-width="1.5"/>
    <circle cx="47" cy="25" r="10" fill="white"/>
    <circle cx="47" cy="25" r="7.5" fill="#bedaf8"/>
    <circle cx="47" cy="25" r="4.5" fill="#111"/>
    <circle cx="45" cy="23" r="1.6" fill="white"/>
    <circle cx="47" cy="25" r="9.3" fill="none" stroke="#aaa" stroke-width="1.5"/>`;

  let top = '', rArm = `<path d="M57 70 Q65 66 67 72 Q65 78 57 77" fill="#FBDD30"/>`, floatie = '';

  if (item === 'hardhat') {
    top = `<ellipse cx="35" cy="11" rx="21" ry="8" fill="#FFD700"/>
      <rect x="14" y="9" width="42" height="6" rx="3" fill="#FFD700"/>
      <rect x="28" y="3" width="14" height="8" rx="5" fill="#FFD700"/>
      <rect x="12" y="13" width="46" height="5" rx="2.5" fill="#FFC200"/>`;
    rArm = `<path d="M57 65 Q67 57 69 63 Q68 70 58 72" fill="#FBDD30"/>
      <rect x="63" y="44" width="5" height="22" rx="2.5" fill="#888"/>
      <ellipse cx="65" cy="44" rx="5.5" ry="4.5" fill="#888"/>
      <ellipse cx="65" cy="66" rx="4.5" ry="3.5" fill="#888"/>`;
  } else if (item === 'guitar') {
    top = `<ellipse cx="35" cy="10" rx="10" ry="6" fill="#222" transform="rotate(-8 35 10)"/>`;
    rArm = `<path d="M56 68 Q63 60 66 66 Q65 73 57 74" fill="#FBDD30"/>
      <ellipse cx="70" cy="82" rx="8" ry="10" fill="#8B4513"/>
      <ellipse cx="68" cy="69" rx="5" ry="6.5" fill="#8B4513"/>
      <rect x="65" y="48" width="5" height="23" rx="2" fill="#6B3410"/>
      <line x1="67" y1="50" x2="67" y2="82" stroke="#ddd" stroke-width=".8"/>
      <line x1="69" y1="50" x2="69" y2="82" stroke="#ddd" stroke-width=".8"/>
      <circle cx="67" cy="78" r="3" fill="#5B2C0A"/>`;
  } else if (item === 'banana') {
    top = `<polygon points="35,1 21,18 49,18" fill="#E74C3C"/>
      <polygon points="35,1 21,18 49,18" fill="none" stroke="#F39C12" stroke-width="1.3" stroke-dasharray="3,2"/>
      <circle cx="35" cy="1" r="3" fill="#F39C12"/>
      <ellipse cx="35" cy="18" rx="14" ry="4.5" fill="#C0392B"/>`;
    rArm = `<path d="M57 67 Q65 58 67 64 Q66 71 57 73" fill="#FBDD30"/>
      <path d="M65 46 Q78 42 80 54 Q82 65 73 70 Q70 55 65 46Z" fill="#FFE135"/>
      <path d="M65 46 Q68 42 71 46" stroke="#7A5C10" stroke-width="1.5" fill="none" stroke-linecap="round"/>`;
  } else if (item === 'floatie') {
    top = `<ellipse cx="35" cy="25" rx="13" ry="8" fill="rgba(26,188,156,.7)"/>
      <line x1="22" y1="25" x2="48" y2="25" stroke="#1a1a1a" stroke-width="1.5"/>`;
    floatie = `<ellipse cx="35" cy="82" rx="25" ry="11" fill="none" stroke="#E74C3C" stroke-width="6" opacity=".82"/>
      <ellipse cx="35" cy="82" rx="25" ry="11" fill="none" stroke="#F1C40F" stroke-width="2.5" stroke-dasharray="9,9"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 108" width="60" height="81" aria-hidden="true">
    ${top}
    <ellipse cx="35" cy="70" rx="21" ry="27" fill="#FBDD30"/>
    <ellipse cx="35" cy="28" rx="21" ry="21" fill="#FBDD30"/>
    ${floatie}
    <path d="M16 66 Q14 92 35 94 Q56 92 54 66" fill="#3A72C8"/>
    <rect x="25" y="74" width="14" height="12" rx="2.5" fill="#2860B0"/>
    <rect x="22" y="48" width="7" height="20" rx="3.5" fill="#3A72C8"/>
    <rect x="41" y="48" width="7" height="20" rx="3.5" fill="#3A72C8"/>
    <rect x="14" y="19" width="42" height="9" rx="4.5" fill="#aaa"/>
    ${eyes === 1 ? ey1 : ey2}
    <path d="M26 43 Q35 50 44 43" stroke="#555" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <path d="M13 70 Q5 66 3 72 Q5 79 13 77" fill="#FBDD30"/>
    ${rArm}
    <ellipse cx="25" cy="92" rx="10" ry="7" fill="#FBDD30"/>
    <ellipse cx="45" cy="92" rx="10" ry="7" fill="#FBDD30"/>
    <ellipse cx="23" cy="98" rx="12" ry="5.5" fill="#1A0A04"/>
    <ellipse cx="47" cy="98" rx="12" ry="5.5" fill="#1A0A04"/>
  </svg>`;
}

function bananaPropSVG() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 28" width="38" height="21" aria-hidden="true">
    <path d="M5 20 Q16 2 36 4 Q47 7 46 14 Q36 18 5 20Z" fill="#FFE135"/>
    <path d="M5 20 Q8 16 10 19" stroke="#8B6914" stroke-width="1.5" fill="none" stroke-linecap="round"/>
    <path d="M36 4 Q38 2 41 4" stroke="#8B6914" stroke-width="1.5" fill="none" stroke-linecap="round"/>
  </svg>`;
}

function musicNoteSVG(sz, color) {
  const h = Math.round(sz || 32);
  const w = Math.round(h * 28 / 38);
  const c = color || '#FFD700';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 38" width="${w}" height="${h}" aria-hidden="true">
    <path d="M17 6 L17 28" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M17 6 L27 2 L27 14 L17 18Z" fill="${c}"/>
    <ellipse cx="13" cy="30" rx="7" ry="5" fill="${c}" transform="rotate(-20 13 30)"/>
  </svg>`;
}

function gearSVG() {
  const teeth = [0,45,90,135,180,225,270,315].map(a => {
    const r = a * Math.PI / 180;
    const x1 = (20 + 7 * Math.cos(r)).toFixed(1), y1 = (20 + 7 * Math.sin(r)).toFixed(1);
    const x2 = (20 + 15 * Math.cos(r)).toFixed(1), y2 = (20 + 15 * Math.sin(r)).toFixed(1);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#bbb" stroke-width="4" stroke-linecap="round"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="28" height="28" aria-hidden="true">
    ${teeth}
    <circle cx="20" cy="20" r="8" fill="none" stroke="#bbb" stroke-width="3"/>
    <circle cx="20" cy="20" r="4" fill="#bbb"/>
  </svg>`;
}

function beachBallSVG() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="30" height="30" aria-hidden="true">
    <circle cx="20" cy="20" r="18" fill="#E74C3C"/>
    <path d="M2 16 Q20 9 38 16 Q20 11 2 16Z" fill="white" opacity=".9"/>
    <path d="M2 24 Q20 17 38 24 Q20 19 2 24Z" fill="white" opacity=".9"/>
    <path d="M20 2 Q24 20 20 38 Q18 20 20 2Z" fill="white" opacity=".9"/>
    <path d="M7 6 Q18 20 9 34 Q14 20 7 6Z" fill="#F1C40F" opacity=".82"/>
    <path d="M33 6 Q22 20 31 34 Q26 20 33 6Z" fill="#3498DB" opacity=".82"/>
  </svg>`;
}

function spawnMinionWalker(layer, yPct, goRight, durationS, delaySec, cfg) {
  const wrap = document.createElement('div');
  wrap.style.cssText = `position:absolute;top:${yPct}%;width:100%;`;

  const swimmer = document.createElement('div');
  swimmer.style.cssText =
    `position:absolute;animation:${goRight ? 'aq-ltr' : 'aq-rtl'} ${durationS}s linear infinite -${delaySec}s;`;

  const danceDur = rnd(1.8, 3.2);
  const dance = document.createElement('div');
  dance.style.animation = `minion-dance ${danceDur.toFixed(1)}s ease-in-out infinite -${rnd(0, danceDur).toFixed(1)}s`;

  const flipper = document.createElement('div');
  if (!goRight) flipper.style.transform = 'scaleX(-1)';
  flipper.innerHTML = minionSVG(cfg);

  dance.appendChild(flipper);
  swimmer.appendChild(dance);
  wrap.appendChild(swimmer);
  layer.appendChild(wrap);
}

function spawnFloatingProp(layer, xPct, svgStr, durationS, delaySec) {
  const outer = document.createElement('div');
  outer.style.cssText =
    `position:absolute;left:${xPct}%;animation:aq-rise ${durationS}s linear infinite -${delaySec}s;`;
  const sway = document.createElement('div');
  const sd = rnd(2.5, 5);
  sway.style.animation = `aq-sway ${sd.toFixed(1)}s ease-in-out infinite -${rnd(0, sd).toFixed(1)}s`;
  sway.innerHTML = svgStr;
  outer.appendChild(sway);
  layer.appendChild(outer);
}

const MINION_BG = {
  '전체': ['#FFE234','#FFD700','#FFA800'],
  '업무': ['#FFD04A','#FF9C1A','#E06800'],
  '개인': ['#87CEEB','#4FB8EE','#E8CC40'],
  '공부': ['#9B59B6','#7D3C98','#4A235A'],
};
const MINION_BG_DARK = {
  '전체': ['#3A2800','#2C1E00','#1E1200'],
  '업무': ['#2A1800','#1E0E00','#140600'],
  '개인': ['#061828','#042030','#183810'],
  '공부': ['#12021E','#0C0016','#060010'],
};
const NOTE_COLORS = ['#FFD700','#FF69B4','#7FDBFF','#FFD700','#98FB98'];

function updateMinions(filter) {
  const isDark = document.documentElement.dataset.theme === 'dark';
  const pal = (isDark ? MINION_BG_DARK : MINION_BG)[filter] || (isDark ? MINION_BG_DARK : MINION_BG)['전체'];
  document.documentElement.style.setProperty('--aq-top', pal[0]);
  document.documentElement.style.setProperty('--aq-mid', pal[1]);
  document.documentElement.style.setProperty('--aq-bot', pal[2]);

  const layer = document.getElementById('aq-creatures');
  layer.style.transition = 'opacity 0.5s ease';
  layer.style.opacity = '0';

  setTimeout(() => {
    layer.innerHTML = '';

    if (filter === '전체') {
      [{e:1,it:'banana'},{e:2,it:'banana'},{e:1,it:null},{e:2,it:'banana'}].forEach((c,i) => {
        const gr = i%2===0, d=rnd(24,42);
        spawnMinionWalker(layer,rnd(15,64),gr,d,rnd(0,d),c);
      });
      for (let i=0;i<7;i++){const d=rnd(10,20);spawnFloatingProp(layer,rnd(4,92),bananaPropSVG(),d,rnd(0,d));}
    } else if (filter === '업무') {
      for (let i=0;i<3;i++){
        const gr=i%2===0,d=rnd(28,48);
        spawnMinionWalker(layer,rnd(20,65),gr,d,rnd(0,d),{eyes:i===1?2:1,item:'hardhat'});
      }
      for (let i=0;i<5;i++){const d=rnd(10,20);spawnFloatingProp(layer,rnd(4,92),gearSVG(),d,rnd(0,d));}
    } else if (filter === '개인') {
      for (let i=0;i<3;i++){
        const gr=i%2===0,d=rnd(26,44);
        spawnMinionWalker(layer,rnd(20,66),gr,d,rnd(0,d),{eyes:i===0?2:1,item:'floatie'});
      }
      for (let i=0;i<4;i++){const d=rnd(8,16);spawnFloatingProp(layer,rnd(4,92),beachBallSVG(),d,rnd(0,d));}
    } else if (filter === '공부') {
      for (let i=0;i<3;i++){
        const gr=i%2===0,d=rnd(28,46);
        spawnMinionWalker(layer,rnd(20,65),gr,d,rnd(0,d),{eyes:i===1?2:1,item:'guitar'});
      }
      for (let i=0;i<7;i++){
        const d=rnd(8,18);
        spawnFloatingProp(layer,rnd(4,92),musicNoteSVG(Math.round(rnd(22,38)),NOTE_COLORS[i%NOTE_COLORS.length]),d,rnd(0,d));
      }
    }
    layer.style.opacity = '1';
  }, 500);
}

const BG_THEME_KEY = 'my-tasks-bg-theme';
let bgTheme = localStorage.getItem(BG_THEME_KEY) || 'aquarium';
const bgToggleBtn  = document.getElementById('bg-theme-toggle');
const bgThemeIcon  = document.getElementById('bg-theme-icon');

function applyBgTheme(theme) {
  bgTheme = theme;
  localStorage.setItem(BG_THEME_KEY, theme);
  if (theme === 'aquarium') {
    bgThemeIcon.textContent = '🍌';
    bgToggleBtn.setAttribute('aria-label', '미니언즈 테마로 전환');
    bgToggleBtn.classList.remove('active');
    ['--aq-top','--aq-mid','--aq-bot'].forEach(p =>
      document.documentElement.style.removeProperty(p));
    updateAquarium(currentFilter);
  } else {
    bgThemeIcon.textContent = '🌊';
    bgToggleBtn.setAttribute('aria-label', '아쿠아리움 테마로 전환');
    bgToggleBtn.classList.add('active');
    updateMinions(currentFilter);
  }
}

bgToggleBtn.addEventListener('click', () =>
  applyBgTheme(bgTheme === 'aquarium' ? 'minions' : 'aquarium'));

/* ── 이벤트 바인딩 ───────────────────────────────────────── */
// 카테고리 필터
filterBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    filterBtns.forEach(b => {
      b.classList.remove('active');
      b.setAttribute('aria-pressed', 'false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-pressed', 'true');
    currentFilter = btn.dataset.filter;
    render();
    if (typeof bgTheme !== 'undefined' && bgTheme === 'minions') updateMinions(currentFilter);
    else updateAquarium(currentFilter);
  });
});

// 정렬
sortSelect.addEventListener('change', () => {
  currentSort = sortSelect.value;
  localStorage.setItem(SORT_KEY, currentSort);
  render();
});

// 입력
addBtn.addEventListener('click', addTodo);
input.addEventListener('keydown', e => { if (e.key === 'Enter') addTodo(); });

// 테마
themeToggle.addEventListener('click', toggleTheme);

// 검색
searchInput.addEventListener('input', () => {
  searchQuery        = searchInput.value.trim();
  searchClear.hidden = !searchQuery;
  render();
});
searchClear.addEventListener('click', () => {
  searchInput.value  = '';
  searchQuery        = '';
  searchClear.hidden = true;
  render();
  searchInput.focus();
});

// 완료 삭제
clearCompletedBtn.addEventListener('click', clearCompleted);

// 내보내기 / 가져오기
exportBtn.addEventListener('click', exportTodos);
importBtn.addEventListener('click', () => importFile.click());
importFile.addEventListener('change', () => {
  if (importFile.files.length > 0) {
    importTodos(importFile.files[0]);
    importFile.value = ''; // 같은 파일 재선택 허용
  }
});

// 모달
modalConfirmBtn.addEventListener('click', () => closeModal(true));
modalCancelBtn.addEventListener('click',  () => closeModal(false));
modal.addEventListener('click', e => { if (e.target === modal) closeModal(false); });

// 토스트
toastCloseBtn.addEventListener('click', hideToast);

// 키보드 단축키
document.addEventListener('keydown', e => {
  if (e.altKey && e.code === 'KeyN') {
    e.preventDefault();
    input.focus();
    input.select();
  }
  if (e.altKey && e.code === 'KeyD') {
    e.preventDefault();
    toggleTheme();
  }
  if (e.altKey && e.code === 'KeyC') {
    e.preventDefault();
    calendarToggleBtn.click();
  }
  if (e.key === 'Escape') {
    if (!pigEventModal.hidden) pigEventModal.setAttribute('hidden', '');
    else if (!modal.hidden) closeModal(false);
    else if (!toast.hidden) hideToast();
  }
});

// 시간 표시 갱신
setInterval(render, 60000);



/* ── 초기화 ─────────────────────────────────────────────── */
applyTheme(localStorage.getItem(THEME_KEY) || 'light');
sortSelect.value = currentSort;
filterBtns.forEach(btn =>
  btn.setAttribute('aria-pressed', btn.classList.contains('active') ? 'true' : 'false')
);
render();
initBubbles();
applyBgTheme(bgTheme);
