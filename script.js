/* =========================================================================
   TASKFLOW — script.js
   Vanilla JavaScript only. No frameworks, no build step.
   Organised into small modules: Storage, Utils, State, Rendering, Tasks,
   Calendar, Charts, Theme, Notifications, Import/Export, Shortcuts, Init.
   ========================================================================= */

(function () {
  'use strict';

  /* -----------------------------------------------------------------------
     0. CONSTANTS
     ----------------------------------------------------------------------- */
  const STORAGE_KEYS = {
    tasks: 'taskflow.tasks',
    theme: 'taskflow.theme',
    calMonth: 'taskflow.calendarMonth',
  };

  const CATEGORY_ICONS = {
    Study: '📘',
    Coding: '💻',
    Work: '💼',
    Personal: '🌱',
    Other: '✨',
  };

  const RING_RADIUS = 60;
  const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

  /* -----------------------------------------------------------------------
     1. STATE
     ----------------------------------------------------------------------- */
  const state = {
    tasks: [],            // array of task objects, order = display order
    filter: 'all',         // 'all' | 'active' | 'completed'
    searchQuery: '',
    selectedDate: null,    // 'YYYY-MM-DD' when a calendar day is picked
    theme: 'dark',
    calendarDate: new Date(), // first-of-month currently shown
    draggedId: null,
  };

  /* -----------------------------------------------------------------------
     2. DOM REFERENCES
     ----------------------------------------------------------------------- */
  const $ = (id) => document.getElementById(id);

  const loader = $('loader');
  const toastContainer = $('toastContainer');

  const liveTime = $('liveTime');
  const liveDate = $('liveDate');

  const themeToggle = $('themeToggle');
  const notifBtn = $('notifBtn');
  const exportBtn = $('exportBtn');
  const importBtn = $('importBtn');
  const importFile = $('importFile');

  const addTaskForm = $('addTaskForm');
  const taskInput = $('taskInput');
  const taskPriority = $('taskPriority');
  const taskCategory = $('taskCategory');
  const taskDueDate = $('taskDueDate');

  const searchInput = $('searchInput');
  const filterTabs = $('filterTabs');
  const dateFilterChip = $('dateFilterChip');
  const dateFilterLabel = $('dateFilterLabel');
  const clearDateFilter = $('clearDateFilter');

  const pendingList = $('pendingList');
  const completedList = $('completedList');
  const pendingCount = $('pendingCount');
  const completedCount = $('completedCount');
  const pendingEmpty = $('pendingEmpty');
  const completedEmpty = $('completedEmpty');
  const pendingSection = pendingList.closest('.task-section');
  const completedSection = completedList.closest('.task-section');

  const statTotal = $('statTotal');
  const statCompleted = $('statCompleted');
  const statPending = $('statPending');
  const statPercent = $('statPercent');

  const ringFill = $('ringFill');
  const ringDot = $('ringDot');
  const ringPercent = $('ringPercent');

  const barTotal = $('barTotal');
  const barCompleted = $('barCompleted');
  const barPending = $('barPending');
  const barTotalVal = $('barTotalVal');
  const barCompletedVal = $('barCompletedVal');
  const barPendingVal = $('barPendingVal');

  const weekChart = $('weekChart');

  const calendarTitle = $('calendarTitle');
  const calendarGrid = $('calendarGrid');
  const prevMonthBtn = $('prevMonth');
  const nextMonthBtn = $('nextMonth');

  const taskTemplate = $('taskTemplate');

  /* -----------------------------------------------------------------------
     3. UTILITIES
     ----------------------------------------------------------------------- */
  function generateId() {
    return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  // Local (not UTC) YYYY-MM-DD key — avoids timezone day-shift bugs.
  function toDateKey(date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function formatDisplayDate(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return `${date.getDate()} ${date.toLocaleDateString('en-US', { month: 'short' })}`;
  }

  function isSameDay(a, b) { return toDateKey(a) === toDateKey(b); }

  function debounce(fn, delay) {
    let timer;
    return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); };
  }

  /* -----------------------------------------------------------------------
     4. STORAGE
     ----------------------------------------------------------------------- */
  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.tasks);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      console.warn('TaskFlow: could not read saved tasks, starting fresh.', e);
      return [];
    }
  }

  function saveTasks() {
    localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(state.tasks));
  }

  function loadTheme() { return localStorage.getItem(STORAGE_KEYS.theme); }
  function saveTheme(t) { localStorage.setItem(STORAGE_KEYS.theme, t); }

  function loadCalendarMonth() {
    const v = localStorage.getItem(STORAGE_KEYS.calMonth);
    if (!v) return new Date();
    const [y, m] = v.split('-').map(Number);
    if (!y || !m) return new Date();
    return new Date(y, m - 1, 1);
  }

  function saveCalendarMonth() {
    const d = state.calendarDate;
    localStorage.setItem(STORAGE_KEYS.calMonth, `${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  }

  function getSeedTasks() {
    // Friendly first-run examples so the dashboard, badges and charts
    // aren't empty on a brand-new install. Dates are relative to "today".
    const today = new Date();
    const key = (offset) => { const d = new Date(today); d.setDate(d.getDate() + offset); return toDateKey(d); };
    const iso = (offset) => { const d = new Date(today); d.setDate(d.getDate() + offset); return d.toISOString(); };
    return [
      { id: generateId(), text: 'Solve 3 array problems on LeetCode', completed: false, priority: 'high', category: 'Coding', dueDate: key(0), createdAt: iso(-1), completedAt: null },
      { id: generateId(), text: 'Revise System Design — load balancers', completed: false, priority: 'medium', category: 'Study', dueDate: key(2), createdAt: iso(-1), completedAt: null },
      { id: generateId(), text: 'Update resume with latest project', completed: false, priority: 'low', category: 'Work', dueDate: key(-1), createdAt: iso(-3), completedAt: null },
      { id: generateId(), text: 'Explore TaskFlow — try search, drag & edit', completed: true, priority: 'medium', category: 'Personal', dueDate: key(0), createdAt: iso(-2), completedAt: iso(-1) },
    ];
  }

  /* -----------------------------------------------------------------------
     5. TOASTS
     ----------------------------------------------------------------------- */
  function showToast(message, type = 'info', duration = 3000) {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('out');
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }

  /* -----------------------------------------------------------------------
     6. RIPPLE EFFECT (event delegation — works for dynamically added buttons)
     ----------------------------------------------------------------------- */
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.ripple');
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const circle = document.createElement('span');
    circle.className = 'ripple-circle';
    circle.style.width = circle.style.height = `${size}px`;
    circle.style.left = `${e.clientX - rect.left - size / 2}px`;
    circle.style.top = `${e.clientY - rect.top - size / 2}px`;
    btn.appendChild(circle);
    setTimeout(() => circle.remove(), 650);
  });

  /* -----------------------------------------------------------------------
     7. CLOCK / DATE
     ----------------------------------------------------------------------- */
  function updateClock() {
    const now = new Date();
    liveTime.textContent = now.toLocaleTimeString('en-US', { hour12: true });
    liveDate.textContent = now.toLocaleDateString('en-US', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    });
  }

  /* -----------------------------------------------------------------------
     8. THEME
     ----------------------------------------------------------------------- */
  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    themeToggle.textContent = theme === 'dark' ? '🌙' : '☀️';
    saveTheme(theme);
  }

  themeToggle.addEventListener('click', () => {
    applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  });

  /* -----------------------------------------------------------------------
     9. TASK CRUD
     ----------------------------------------------------------------------- */
  function addTask(text, priority, category, dueDate) {
    const task = {
      id: generateId(),
      text,
      completed: false,
      priority,
      category,
      dueDate: dueDate || '',
      createdAt: new Date().toISOString(),
      completedAt: null,
    };
    state.tasks.unshift(task);
    saveTasks();
    renderAll();
  }

  function toggleComplete(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    task.completed = !task.completed;
    task.completedAt = task.completed ? new Date().toISOString() : null;
    saveTasks();
    renderAll();
  }

  function updateTask(id, updates) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    Object.assign(task, updates);
    saveTasks();
    renderAll();
  }

  function deleteTask(id, liElement) {
    if (liElement) {
      liElement.classList.add('removing');
      setTimeout(() => {
        state.tasks = state.tasks.filter((t) => t.id !== id);
        saveTasks();
        renderAll();
      }, 280);
    } else {
      state.tasks = state.tasks.filter((t) => t.id !== id);
      saveTasks();
      renderAll();
    }
    showToast('Task deleted', 'info');
  }

  function reorderTasks(draggedId, targetId) {
    const fromIndex = state.tasks.findIndex((t) => t.id === draggedId);
    if (fromIndex === -1) return;
    const [dragged] = state.tasks.splice(fromIndex, 1);
    const toIndex = state.tasks.findIndex((t) => t.id === targetId);
    state.tasks.splice(toIndex === -1 ? state.tasks.length : toIndex, 0, dragged);
    saveTasks();
    renderTasks();
  }

  /* -----------------------------------------------------------------------
     10. TASK LIST RENDERING
     ----------------------------------------------------------------------- */
  function closeAllEditPanels() {
    document.querySelectorAll('.task-edit-panel').forEach((p) => p.setAttribute('hidden', ''));
  }

  function buildTaskItem(task, draggable) {
    const node = taskTemplate.content.firstElementChild.cloneNode(true);
    node.dataset.id = task.id;
    node.draggable = draggable;
    if (task.completed) node.classList.add('completed');

    const todayKey = toDateKey(new Date());
    const isOverdue = task.dueDate && task.dueDate < todayKey && !task.completed;
    if (isOverdue) node.classList.add('overdue');

    node.querySelector('.task-text').textContent = task.text;

    const pBadge = node.querySelector('.priority-badge');
    pBadge.textContent = task.priority.charAt(0).toUpperCase() + task.priority.slice(1);
    pBadge.classList.add(task.priority);

    const cBadge = node.querySelector('.category-badge');
    const icon = CATEGORY_ICONS[task.category] || '';
    cBadge.textContent = icon ? `${icon} ${task.category}` : task.category;

    const dBadge = node.querySelector('.due-badge');
    if (task.dueDate) {
      dBadge.textContent = `📅 ${formatDisplayDate(task.dueDate)}`;
      if (isOverdue) dBadge.classList.add('overdue');
      else if (task.dueDate === todayKey) dBadge.classList.add('today');
    } else {
      dBadge.remove();
    }

    // Checkbox
    node.querySelector('.task-check').addEventListener('click', () => toggleComplete(task.id));

    // Delete
    node.querySelector('.task-delete').addEventListener('click', () => deleteTask(task.id, node));

    // Edit panel
    const editPanel = node.querySelector('.task-edit-panel');
    const editBtn = node.querySelector('.task-edit');
    editBtn.addEventListener('click', () => {
      const wasHidden = editPanel.hasAttribute('hidden');
      closeAllEditPanels();
      if (wasHidden) {
        editPanel.removeAttribute('hidden');
        editPanel.querySelector('.edit-text-input').value = task.text;
        editPanel.querySelector('.edit-priority').value = task.priority;
        editPanel.querySelector('.edit-category').value = task.category;
        editPanel.querySelector('.edit-due').value = task.dueDate || '';
        editPanel.querySelector('.edit-text-input').focus();
      }
    });
    editPanel.querySelector('.btn-cancel').addEventListener('click', () => editPanel.setAttribute('hidden', ''));
    editPanel.querySelector('.btn-save').addEventListener('click', () => {
      const newText = editPanel.querySelector('.edit-text-input').value.trim();
      if (!newText) { showToast('Task text cannot be empty', 'error'); return; }
      updateTask(task.id, {
        text: newText,
        priority: editPanel.querySelector('.edit-priority').value,
        category: editPanel.querySelector('.edit-category').value,
        dueDate: editPanel.querySelector('.edit-due').value || '',
      });
      showToast('Task updated', 'success');
    });
    editPanel.querySelector('.edit-text-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); editPanel.querySelector('.btn-save').click(); }
      if (e.key === 'Escape') { e.preventDefault(); editPanel.setAttribute('hidden', ''); }
    });

    // Drag & drop reordering (pending list only)
    if (draggable) {
      node.addEventListener('dragstart', () => {
        state.draggedId = task.id;
        requestAnimationFrame(() => node.classList.add('dragging'));
      });
      node.addEventListener('dragend', () => {
        node.classList.remove('dragging');
        document.querySelectorAll('.drop-target').forEach((el) => el.classList.remove('drop-target'));
        state.draggedId = null;
      });
      node.addEventListener('dragover', (e) => { e.preventDefault(); node.classList.add('drop-target'); });
      node.addEventListener('dragleave', () => node.classList.remove('drop-target'));
      node.addEventListener('drop', (e) => {
        e.preventDefault();
        node.classList.remove('drop-target');
        if (state.draggedId && state.draggedId !== task.id) reorderTasks(state.draggedId, task.id);
      });
    }

    return node;
  }

  function getVisibleTasks() {
    let list = state.tasks.slice();
    if (state.selectedDate) list = list.filter((t) => t.dueDate === state.selectedDate);
    if (state.searchQuery) {
      const q = state.searchQuery.toLowerCase();
      list = list.filter((t) =>
        t.text.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.priority.toLowerCase().includes(q)
      );
    }
    return list;
  }

  function renderTasks() {
    const visible = getVisibleTasks();
    const pending = visible.filter((t) => !t.completed); // preserves state.tasks order
    const completed = visible.filter((t) => t.completed)
      .sort((a, b) => new Date(b.completedAt || 0) - new Date(a.completedAt || 0));

    const showPending = state.filter !== 'completed';
    const showCompleted = state.filter !== 'active';
    pendingSection.hidden = !showPending;
    completedSection.hidden = !showCompleted;

    pendingList.innerHTML = '';
    completedList.innerHTML = '';
    if (showPending) pending.forEach((t) => pendingList.appendChild(buildTaskItem(t, true)));
    if (showCompleted) completed.forEach((t) => completedList.appendChild(buildTaskItem(t, false)));

    pendingCount.textContent = pending.length;
    completedCount.textContent = completed.length;
    pendingEmpty.hidden = pending.length > 0;
    completedEmpty.hidden = completed.length > 0;

    dateFilterChip.hidden = !state.selectedDate;
    if (state.selectedDate) dateFilterLabel.textContent = formatDisplayDate(state.selectedDate);
  }

  /* -----------------------------------------------------------------------
     11. DASHBOARD: STATS + FLOW RING + BAR CHART
     ----------------------------------------------------------------------- */
  function positionRingDot(percent) {
    const angle = (percent / 100) * 2 * Math.PI;
    const cx = 70, cy = 70, r = RING_RADIUS;
    ringDot.setAttribute('cx', (cx + r * Math.cos(angle)).toFixed(2));
    ringDot.setAttribute('cy', (cy + r * Math.sin(angle)).toFixed(2));
    ringDot.style.opacity = percent > 0 ? '1' : '0';
  }

  function updateStats() {
    const total = state.tasks.length;
    const completed = state.tasks.filter((t) => t.completed).length;
    const pending = total - completed;
    const percent = total ? Math.round((completed / total) * 100) : 0;

    statTotal.textContent = total;
    statCompleted.textContent = completed;
    statPending.textContent = pending;
    statPercent.textContent = `${percent}%`;

    // Flow ring
    const offset = RING_CIRCUMFERENCE - (percent / 100) * RING_CIRCUMFERENCE;
    ringFill.style.strokeDashoffset = offset;
    ringPercent.textContent = `${percent}%`;
    positionRingDot(percent);

    // Breakdown bar chart
    const max = Math.max(total, 1);
    barTotal.style.height = `${(total / max) * 100}%`;
    barCompleted.style.height = `${(completed / max) * 100}%`;
    barPending.style.height = `${(pending / max) * 100}%`;
    barTotalVal.textContent = total;
    barCompletedVal.textContent = completed;
    barPendingVal.textContent = pending;
  }

  /* -----------------------------------------------------------------------
     12. WEEKLY ACTIVITY CHART
     ----------------------------------------------------------------------- */
  function renderWeekChart() {
    weekChart.innerHTML = '';
    const today = new Date();
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      days.push(d);
    }
    const counts = days.map((d) => {
      const key = toDateKey(d);
      return state.tasks.filter((t) => t.completed && t.completedAt && toDateKey(new Date(t.completedAt)) === key).length;
    });
    const max = Math.max(...counts, 1);

    days.forEach((d, i) => {
      const col = document.createElement('div');
      col.className = 'week-col';

      const track = document.createElement('div');
      track.className = 'week-bar-track';

      const bar = document.createElement('div');
      bar.className = 'week-bar' + (isSameDay(d, today) ? ' today-bar' : '');
      track.appendChild(bar);

      const count = document.createElement('span');
      count.className = 'week-count';
      count.textContent = counts[i];

      const label = document.createElement('label');
      label.textContent = d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2);

      col.append(track, count, label);
      weekChart.appendChild(col);

      requestAnimationFrame(() => { bar.style.height = `${(counts[i] / max) * 100}%`; });
    });
  }

  /* -----------------------------------------------------------------------
     13. CALENDAR
     ----------------------------------------------------------------------- */
  function renderCalendar() {
    const year = state.calendarDate.getFullYear();
    const month = state.calendarDate.getMonth();
    calendarTitle.textContent = state.calendarDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    const firstWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayKey = toDateKey(new Date());

    calendarGrid.innerHTML = '';

    for (let i = 0; i < firstWeekday; i++) {
      const pad = document.createElement('div');
      pad.className = 'cal-day pad';
      calendarGrid.appendChild(pad);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateObj = new Date(year, month, day);
      const key = toDateKey(dateObj);
      const cell = document.createElement('div');
      cell.className = 'cal-day';
      cell.textContent = day;

      const hasTask = state.tasks.some((t) => t.dueDate === key);
      if (hasTask) {
        cell.classList.add('has-task');
        const dot = document.createElement('span');
        dot.className = 'dot';
        cell.appendChild(dot);
        cell.title = 'Tasks due this day — click to filter';
      }
      if (key === todayKey) cell.classList.add('today');
      if (key === state.selectedDate) cell.classList.add('selected');

      cell.addEventListener('click', () => onCalendarDayClick(key, hasTask));
      calendarGrid.appendChild(cell);
    }
  }

  function onCalendarDayClick(key, hasTask) {
    if (!hasTask) return;
    state.selectedDate = state.selectedDate === key ? null : key;
    renderTasks();
    renderCalendar();
  }

  function switchMonth(direction) {
    state.calendarDate = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth() + direction, 1);
    saveCalendarMonth();
    renderCalendar();
    calendarGrid.classList.remove('slide-left', 'slide-right');
    void calendarGrid.offsetWidth; // force reflow so the animation replays
    calendarGrid.classList.add(direction > 0 ? 'slide-left' : 'slide-right');
  }

  prevMonthBtn.addEventListener('click', () => switchMonth(-1));
  nextMonthBtn.addEventListener('click', () => switchMonth(1));

  clearDateFilter.addEventListener('click', () => {
    state.selectedDate = null;
    renderTasks();
    renderCalendar();
  });

  /* -----------------------------------------------------------------------
     14. SEARCH + FILTER
     ----------------------------------------------------------------------- */
  searchInput.addEventListener('input', debounce(() => {
    state.searchQuery = searchInput.value.trim();
    renderTasks();
  }, 120));

  function setFilter(filter) {
    state.filter = filter;
    document.querySelectorAll('.filter-tab').forEach((b) => b.classList.toggle('active', b.dataset.filter === filter));
    renderTasks();
  }

  filterTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-tab');
    if (btn) setFilter(btn.dataset.filter);
  });

  /* -----------------------------------------------------------------------
     15. ADD TASK FORM
     ----------------------------------------------------------------------- */
  addTaskForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = taskInput.value.trim();
    if (!text) return;
    addTask(text, taskPriority.value, taskCategory.value, taskDueDate.value);
    taskInput.value = '';
    taskDueDate.value = '';
    taskInput.focus();
    showToast('Task added', 'success');
  });

  /* -----------------------------------------------------------------------
     16. NOTIFICATIONS FOR DUE TASKS
     ----------------------------------------------------------------------- */
  function checkDueTasks() {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const todayKey = toDateKey(new Date());
    let changed = false;
    state.tasks.forEach((t) => {
      if (!t.completed && t.dueDate === todayKey && t.lastNotified !== todayKey) {
        try { new Notification('TaskFlow — due today', { body: t.text }); } catch (err) { /* ignore */ }
        t.lastNotified = todayKey;
        changed = true;
      }
    });
    if (changed) saveTasks();
  }

  notifBtn.addEventListener('click', () => {
    if (!('Notification' in window)) { showToast('Notifications are not supported in this browser', 'error'); return; }
    if (Notification.permission === 'granted') { showToast('Due-date alerts are already on', 'info'); checkDueTasks(); return; }
    if (Notification.permission === 'denied') { showToast('Notifications are blocked in your browser settings', 'error'); return; }
    Notification.requestPermission().then((perm) => {
      if (perm === 'granted') { showToast('Due-date alerts enabled', 'success'); checkDueTasks(); }
      else { showToast('Notification permission denied', 'error'); }
    });
  });

  /* -----------------------------------------------------------------------
     17. IMPORT / EXPORT
     ----------------------------------------------------------------------- */
  exportBtn.addEventListener('click', () => {
    const dataStr = JSON.stringify(state.tasks, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `taskflow-export-${toDateKey(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported ${state.tasks.length} task${state.tasks.length === 1 ? '' : 's'}`, 'success');
  });

  importBtn.addEventListener('click', () => importFile.click());

  importFile.addEventListener('change', () => {
    const file = importFile.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!Array.isArray(parsed)) throw new Error('not an array');
        const imported = parsed
          .filter((t) => t && typeof t.text === 'string' && t.text.trim())
          .map((t) => ({
            id: generateId(),
            text: t.text,
            completed: !!t.completed,
            priority: ['low', 'medium', 'high'].includes(t.priority) ? t.priority : 'medium',
            category: CATEGORY_ICONS[t.category] ? t.category : 'Other',
            dueDate: typeof t.dueDate === 'string' ? t.dueDate : '',
            createdAt: t.createdAt || new Date().toISOString(),
            completedAt: t.completed ? (t.completedAt || new Date().toISOString()) : null,
          }));
        state.tasks = [...imported, ...state.tasks];
        saveTasks();
        renderAll();
        showToast(`Imported ${imported.length} task${imported.length === 1 ? '' : 's'}`, 'success');
      } catch (err) {
        showToast('Could not import — invalid JSON file', 'error');
      } finally {
        importFile.value = '';
      }
    };
    reader.readAsText(file);
  });

  /* -----------------------------------------------------------------------
     18. KEYBOARD SHORTCUTS
     ----------------------------------------------------------------------- */
  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;

    if (e.key === 'Escape') {
      if (document.activeElement === searchInput) searchInput.blur();
      closeAllEditPanels();
      return;
    }
    if (isTyping) return;

    if (e.key === 'n' || e.key === 'N') { e.preventDefault(); taskInput.focus(); }
    else if (e.key === '/') { e.preventDefault(); searchInput.focus(); }
    else if (['1', '2', '3'].includes(e.key)) {
      setFilter({ 1: 'all', 2: 'active', 3: 'completed' }[e.key]);
    }
  });

  /* -----------------------------------------------------------------------
     19. RENDER ORCHESTRATION
     ----------------------------------------------------------------------- */
  function renderAll() {
    renderTasks();
    updateStats();
    renderWeekChart();
    renderCalendar();
  }

  /* -----------------------------------------------------------------------
     20. INIT
     ----------------------------------------------------------------------- */
  function init() {
    // Theme: saved preference, else system preference, else dark (brand default)
    const savedTheme = loadTheme();
    const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
    applyTheme(savedTheme || (prefersLight ? 'light' : 'dark'));

    // Tasks
    state.tasks = loadTasks();
    if (state.tasks.length === 0) {
      state.tasks = getSeedTasks();
      saveTasks();
    }

    // Calendar month
    state.calendarDate = loadCalendarMonth();

    renderAll();
    updateClock();
    setInterval(updateClock, 1000);
    setInterval(checkDueTasks, 5 * 60 * 1000);
    checkDueTasks();

    // Hide the loading screen once everything is painted
    setTimeout(() => loader.classList.add('hide'), 850);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
