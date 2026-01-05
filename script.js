/**
 * Grade Calculator App
 * 
 * Logic and Event Handling
 */

// State
let subjects = [];
let currentSubjectId = null;
let filterState = {
    search: '',
    sortField: 'updated', // updated, score, name
    sortDirection: 'desc' // asc, desc
};
let activeMenuSubjectId = null;
let isSortDropdownOpen = false;

// DOM Elements
const views = {
    dashboard: document.getElementById('dashboard-view'),
    calculator: document.getElementById('calculator-view')
};

// Initialization
document.addEventListener('DOMContentLoaded', () => {
    try {
        loadData();
        updateSortDropdownUI(); // Init UI state
        updateSortDirectionUI(); // Init UI state
        renderDashboard();
    } catch (e) {
        console.error('Initialization error:', e);
    }
    setupEventListeners();
});

function generateUUID() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

function setupEventListeners() {
    // Navigation
    document.getElementById('add-subject-btn').addEventListener('click', () => {
        createNewSubject();
    });

    document.getElementById('back-to-dashboard-btn').addEventListener('click', () => {
        switchView('dashboard');
        // Save on exit
        saveData();
        renderDashboard();
    });

    // Subject Editor Inputs
    document.getElementById('subject-name').addEventListener('input', (e) => {
        if (!currentSubjectId) return;
        updateSubjectField('name', e.target.value);
    });

    document.getElementById('subject-furigana').addEventListener('input', (e) => {
        if (!currentSubjectId) return;
        updateSubjectField('furigana', e.target.value);
    });

    // Toolbar Inputs
    document.getElementById('dashboard-search').addEventListener('input', (e) => {
        filterState.search = e.target.value.toLowerCase();
        renderDashboard();
    });

    // Custom Sort Dropdown Logic
    const sortSelect = document.getElementById('sort-select');
    const sortTrigger = sortSelect.querySelector('.select-trigger');
    const sortOptions = sortSelect.querySelector('.select-options');

    // Toggle Dropdown
    sortTrigger.addEventListener('click', (e) => {
        e.stopPropagation();
        isSortDropdownOpen = !isSortDropdownOpen;
        updateSortDropdownUI();
    });

    // Option Click
    sortOptions.querySelectorAll('.option').forEach(option => {
        option.addEventListener('click', (e) => {
            e.stopPropagation();
            const value = option.dataset.value;
            filterState.sortField = value;
            isSortDropdownOpen = false;
            updateSortDropdownUI();
            renderDashboard();
        });
    });

    // Direction Toggle
    document.getElementById('sort-direction-btn').addEventListener('click', () => {
        filterState.sortDirection = filterState.sortDirection === 'asc' ? 'desc' : 'asc';
        updateSortDirectionUI();
        renderDashboard();
    });

    // Close menus when clicking outside
    window.addEventListener('click', (e) => {
        if (!e.target.closest('.menu-trigger') && !e.target.closest('.menu-dropdown')) {
            closeAllMenus();
        }
        if (!e.target.closest('.custom-select')) {
            isSortDropdownOpen = false;
            updateSortDropdownUI();
        }
    });

    // Add Item Button
    document.getElementById('add-item-btn').addEventListener('click', () => {
        addEvaluationItem();
    });

    // Delete Subject Button (Footer)
    document.getElementById('delete-subject-btn').addEventListener('click', () => {
        if (confirm('本当にこの科目を削除しますか？')) {
            deleteSubject(currentSubjectId);
            switchView('dashboard');
        }
    });
}


function switchView(viewName) {
    Object.values(views).forEach(el => el.classList.add('hidden'));
    views[viewName].classList.remove('hidden');
    views[viewName].classList.add('active');
}

// Data Management
function loadData() {
    const data = localStorage.getItem('grade_calculator_subjects');
    if (data) {
        try {
            subjects = JSON.parse(data);
            if (!Array.isArray(subjects)) {
                subjects = [];
            }
        } catch (e) {
            console.error('Failed to load data:', e);
            subjects = [];
        }
    }
}

function saveData() {
    localStorage.setItem('grade_calculator_subjects', JSON.stringify(subjects));
}

function renderDashboard() {
    const list = document.getElementById('subject-list');
    list.innerHTML = '';

    if (subjects.length === 0) {
        list.innerHTML = `
            <div class="empty-state">
                <p>まだ科目が登録されていません。</p>
                <p>「科目を追加」ボタンから始めましょう。</p>
            </div>
        `;
        return;
    }

    // Filter
    let displaySubjects = subjects.filter(s => {
        if (!filterState.search) return true;
        const query = filterState.search;
        const name = (s.name || '').toLowerCase();
        const furigana = (s.furigana || '').toLowerCase();
        return name.includes(query) || furigana.includes(query);
    });

    // Sort
    displaySubjects.sort((a, b) => {
        // Pinned always top
        if ((a.isPinned || false) !== (b.isPinned || false)) {
            return (b.isPinned || false) ? 1 : -1;
        }

        const scoreA = calculateCurrentScore(a);
        const scoreB = calculateCurrentScore(b);
        const dateA = a.lastUpdated || 0;
        const dateB = b.lastUpdated || 0;

        let result = 0;
        switch (filterState.sortField) {
            case 'score':
                result = scoreA - scoreB;
                break;
            case 'name':
                const nameA = a.furigana || a.name || '';
                const nameB = b.furigana || b.name || '';
                result = nameA.localeCompare(nameB, 'ja');
                break;
            case 'updated':
            default:
                result = dateA - dateB;
                break;
        }

        // Apply direction (except for pinned logic which overrides)
        // Default sort logic was ASC for Name/Score, but generally users want High Score / Newest Date
        // Let's standardize:
        // 'asc' = Lower->Higher (A->Z, Old->New, 0->100)
        // 'desc' = Higher->Lower (Z->A, New->Old, 100->0)
        return filterState.sortDirection === 'asc' ? result : -result;
    });

    displaySubjects.forEach(subject => {
        const card = document.createElement('div');
        const isMenuOpen = activeMenuSubjectId === subject.id;
        card.className = `card subject-card ${subject.isPinned ? 'is-pinned' : ''} ${isMenuOpen ? 'menu-active' : ''}`;

        // Card Click (Navigate) - Avoid triggering when clicking menu
        card.onclick = (e) => {
            if (!e.target.closest('.menu-container')) {
                openSubject(subject.id);
            }
        };

        const currentScore = calculateCurrentScore(subject);
        const progress = subject.targetScore > 0 ? Math.min(100, (currentScore / subject.targetScore) * 100) : 0;

        const pinnedIcon = subject.isPinned ? `<div class="pinned-indicator">★</div>` : '';

        // Menu HTML
        const menuHtml = `
            <div class="menu-container">
                <button class="menu-trigger" onclick="toggleMenu(event, '${subject.id}')">︙</button>
                <div class="menu-dropdown ${isMenuOpen ? '' : 'hidden'}">
                    <button class="menu-item" onclick="togglePin(event, '${subject.id}')">
                        ${subject.isPinned ? 'ピン留めを外す' : 'ピン留め'}
                    </button>
                    <button class="menu-item" onclick="renameSubject(event, '${subject.id}')">名称変更</button>
                    <button class="menu-item" onclick="duplicateSubject(event, '${subject.id}')">複製</button>
                    <div class="divider" style="height:1px;background:var(--border);margin:0.25rem 0;"></div>
                    <button class="menu-item danger" onclick="deleteSubject(event, '${subject.id}')">削除</button>
                </div>
            </div>
        `;

        card.innerHTML = `
            ${pinnedIcon}
            ${menuHtml}
            <h3>${subject.name || '(名称未設定)'}</h3>
            <div class="details">
                <small>目標: ${subject.targetScore}点 / 現在: ${currentScore.toFixed(1)}点</small>
            </div>
            <div class="progression-bar">
                <div class="progression-fill" style="width: ${progress}%"></div>
            </div>
        `;
        list.appendChild(card);
    });
}

function createNewSubject() {
    const newSubject = {
        id: generateUUID(),
        name: '',
        furigana: '',
        targetScore: 60,
        items: [],
        lastUpdated: Date.now(),
        isPinned: false
    };
    subjects.push(newSubject);
    openSubject(newSubject.id);
}

function openSubject(id) {
    currentSubjectId = id;
    const subject = subjects.find(s => s.id === id);
    if (!subject) return;

    // Fill form
    document.getElementById('subject-name').value = subject.name || '';
    document.getElementById('subject-furigana').value = subject.furigana || '';
    document.getElementById('target-score').value = subject.targetScore;

    renderEvaluationItems();
    updateCalculationHelper();

    switchView('calculator');
}

function updateSubjectField(field, value) {
    const subject = subjects.find(s => s.id === currentSubjectId);
    if (subject) {
        subject[field] = value;
        subject.lastUpdated = Date.now();
        saveData();
    }
}


function renderEvaluationItems() {
    const subject = subjects.find(s => s.id === currentSubjectId);
    const list = document.getElementById('items-list');
    list.innerHTML = '';

    if (subject.items.length === 0) {
        list.innerHTML = '<div class="empty-state" style="padding: 1.5rem;">評価項目を追加してください<br><small>(例: 中間テスト 30%, 期末テスト 50%)</small></div>';
        return;
    }

    subject.items.forEach((item, index) => {
        const row = document.createElement('div');
        row.className = 'item-row';
        row.innerHTML = `
            <div class="form-group" style="margin-bottom:0">
                <input type="text" class="item-name-input" placeholder="項目名" value="${item.name}" onchange="updateItem('${item.id}', 'name', this.value)">
            </div>
            <div class="form-group" style="margin-bottom:0">
                <div class="score-input-group">
                    <input type="number" placeholder="配分" value="${item.percentage}" min="0" max="100" class="percentage-input" onchange="updateItem('${item.id}', 'percentage', this.value)">
                    <span>%</span>
                </div>
            </div>
             <div class="form-group" style="margin-bottom:0">
                 <div class="score-input-group">
                    <input type="number" placeholder="得点" value="${item.score !== null ? item.score : ''}" class="score-input" onchange="updateItem('${item.id}', 'score', this.value)">
                    <span>/</span>
                    <input type="number" placeholder="満点" value="${item.maxScore}" class="max-score-input" onchange="updateItem('${item.id}', 'maxScore', this.value)">
                </div>
            </div>
            <button class="btn btn-sm btn-ghost btn-danger" onclick="deleteItem('${item.id}')">×</button>
        `;
        list.appendChild(row);
    });
}

// Make these globally accessible for inline onclick handlers (simpler for Vanilla JS w/o complex binding)
window.updateItem = function (itemId, field, value) {
    const subject = subjects.find(s => s.id === currentSubjectId);
    const item = subject.items.find(i => i.id === itemId);

    if (field === 'score') {
        item.score = value === '' ? null : parseFloat(value);
    } else if (field === 'name') {
        item.name = value;
    } else {
        item[field] = parseFloat(value) || 0;
    }

    subject.lastUpdated = Date.now(); // Update timestamp
    saveData();
    updateCalculationHelper(); // re-calc on change
}

window.deleteItem = function (itemId) {
    const subject = subjects.find(s => s.id === currentSubjectId);
    subject.items = subject.items.filter(i => i.id !== itemId);
    saveData();
    renderEvaluationItems();
    updateCalculationHelper();
}

function addEvaluationItem() {
    const subject = subjects.find(s => s.id === currentSubjectId);
    if (!subject) return;

    subject.items.push({
        id: generateUUID(),
        name: '',
        percentage: 0,
        score: null, // null means not yet taken
        maxScore: 100
    });
    saveData();
    renderEvaluationItems();
}

// Menu Functions
window.toggleMenu = function (e, id) {
    e.stopPropagation();
    if (activeMenuSubjectId === id) {
        activeMenuSubjectId = null;
    } else {
        activeMenuSubjectId = id;
    }
    renderDashboard();
}

window.closeAllMenus = function () {
    if (activeMenuSubjectId !== null) {
        activeMenuSubjectId = null;
        renderDashboard();
    }
}

window.togglePin = function (e, id) {
    e.stopPropagation();
    const subject = subjects.find(s => s.id === id);
    if (subject) {
        subject.isPinned = !subject.isPinned;
        subject.lastUpdated = Date.now();
        saveData();
        renderDashboard();
    }
}

window.renameSubject = function (e, id) {
    e.stopPropagation();
    const subject = subjects.find(s => s.id === id);
    if (subject) {
        const newName = prompt('新しい科目名を入力してください:', subject.name);
        if (newName !== null) {
            subject.name = newName;
            subject.lastUpdated = Date.now();
            saveData();
            renderDashboard();
        }
    }
    activeMenuSubjectId = null;
    renderDashboard();
}

window.duplicateSubject = function (e, id) {
    e.stopPropagation();
    const original = subjects.find(s => s.id === id);
    if (original) {
        const copy = JSON.parse(JSON.stringify(original));
        copy.id = generateUUID();
        copy.name = copy.name + ' (コピー)';
        copy.lastUpdated = Date.now();
        copy.isPinned = false; // Don't pin the copy by default
        subjects.push(copy);
        saveData();
        renderDashboard();
    }
}

// UI Helpers
function updateSortDropdownUI() {
    const sortSelect = document.getElementById('sort-select');
    const label = document.getElementById('current-sort-label');
    const options = sortSelect.querySelectorAll('.option');
    const optionsContainer = sortSelect.querySelector('.select-options');

    // Toggle Visibility
    if (isSortDropdownOpen) {
        optionsContainer.classList.remove('hidden');
    } else {
        optionsContainer.classList.add('hidden');
    }

    // Update Label & Selection State
    let labelText = '更新順';
    options.forEach(opt => {
        if (opt.dataset.value === filterState.sortField) {
            opt.classList.add('selected');
            labelText = opt.textContent;
        } else {
            opt.classList.remove('selected');
        }
    });
    label.textContent = labelText;
}

function updateSortDirectionUI() {
    const btn = document.getElementById('sort-direction-btn');
    const icon = btn.querySelector('.icon');
    const label = btn.querySelector('.label');

    // SVG Icons
    const ascIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="M11 4h4"/><path d="M11 8h7"/><path d="M11 12h10"/></svg>`;
    const descIcon = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/><path d="M11 12h10"/><path d="M11 8h7"/><path d="M11 4h4"/></svg>`;

    if (filterState.sortDirection === 'asc') {
        icon.innerHTML = ascIcon;
        if (label) label.textContent = '昇順';
    } else {
        icon.innerHTML = descIcon;
        if (label) label.textContent = '降順';
    }
}

window.deleteSubject = function (e, id) {
    // Overloaded to handle both event (from dashboard) and direct call (from footer)
    // If event is present, stop propagation
    if (e && e.stopPropagation) e.stopPropagation();

    // If ID is passed, deletion from dashboard. 
    // If called from footer, id might be currentSubjectId or passed explicitly
    const targetId = id || currentSubjectId;

    if (confirm('本当にこの科目を削除しますか？')) {
        subjects = subjects.filter(s => s.id !== targetId);
        saveData();
        activeMenuSubjectId = null;

        // If we deleted the currently open subject, go back to dashboard
        if (currentSubjectId === targetId) {
            currentSubjectId = null;
            switchView('dashboard');
        } else {
            renderDashboard();
        }
    }
}

function calculateCurrentScore(subject) {
    let currentTotal = 0;
    subject.items.forEach(item => {
        if (item.score !== null && item.maxScore > 0) {
            // (Score / Max) * (Percentage / 100) * 100 (points) -> (Score / Max) * Percentage
            const itemPoints = (item.score / item.maxScore) * item.percentage;
            currentTotal += itemPoints;
        }
    });
    return currentTotal;
}

function updateCalculationHelper() {
    const subject = subjects.find(s => s.id === currentSubjectId);
    if (!subject) return;

    const currentTotal = calculateCurrentScore(subject);
    const target = subject.targetScore;

    // Calculate allocated percentage
    const totalAllocatedPercentage = subject.items.reduce((sum, item) => sum + item.percentage, 0);
    const remainingPercentage = 100 - totalAllocatedPercentage; // Based on 100% total
    // OR more accurately: "Non-scored percentage"
    // The user wants to know about FUTURE tests.
    // So we need to calculate: Total Percentage of Items that HAVE scores vs DO NOT have scores.

    const usedPercentage = subject.items
        .filter(item => item.score !== null)
        .reduce((sum, item) => sum + item.percentage, 0);

    const pendingPercentage = subject.items
        .filter(item => item.score === null)
        .reduce((sum, item) => sum + item.percentage, 0);

    // Update stats UI
    document.getElementById('current-total-score').textContent = currentTotal.toFixed(1);
    document.getElementById('remaining-percentage').textContent = pendingPercentage.toFixed(0);

    const messageEl = document.getElementById('prediction-message');
    messageEl.className = 'alert';

    // Validation
    if (totalAllocatedPercentage > 100) {
        messageEl.textContent = `⚠ 配分の合計が100%を超えています (${totalAllocatedPercentage}%)。調整してください。`;
        messageEl.classList.add('warning');
        return;
    }

    if (currentTotal >= target) {
        messageEl.textContent = `🎉 おめでとうございます！すでに合格ライン (${target}点) を超えています。`;
        messageEl.classList.add('success');
        return;
    }

    const pointsNeeded = target - currentTotal;

    if (pointsNeeded > 0) {
        messageEl.classList.remove('alert'); // Reset class

        let headerHtml = `<div class="alert danger">残り配分(${pendingPercentage}%)で合格は不可能です。(満点でも届きません)</div>`;
        let listHtml = '';

        if (pendingPercentage > 0) {
            // Need points
            const requiredScoreOn100Scale = (pointsNeeded / pendingPercentage) * 100;
            const isPossible = requiredScoreOn100Scale <= 100;

            const pendingItems = subject.items.filter(item => item.score === null);
            const itemsListHtml = pendingItems.map(item =>
                `<div class="calc-item-line">${item.name || '(名称未設定)'} (${item.percentage}%)</div>`
            ).join('');

            if (isPossible) {
                headerHtml = `<div class="alert info">
                    全体であと <strong>${pointsNeeded.toFixed(1)}点</strong> 必要です。<br>
                    
                    <div class="calc-details-list">
                        <strong>対象項目：</strong>
                        ${itemsListHtml}
                    </div>

                    <div class="calc-final-line">
                        上記評価項目（計 ${pendingPercentage}%）において 100点満点換算 平均 <strong>${requiredScoreOn100Scale.toFixed(1)}点</strong> 以上の取得が必要です。
                    </div>
                </div>`;
            } else {
                headerHtml = `<div class="alert danger">
                    <strong>厳しい状況です...</strong><br>
                    全体であと ${pointsNeeded.toFixed(1)}点 必要ですが、残りの配分(${pendingPercentage}%)では達成できません。<br>
                    <small>理論上の必要平均: ${requiredScoreOn100Scale.toFixed(1)}点</small>
                </div>`;
            }
        } else {
            // No pending items but points needed
            headerHtml = `<div class="alert danger">
                <strong>不合格</strong><br>
                残りの評価項目がありません。目標点に ${pointsNeeded.toFixed(1)}点 足りません。
            </div>`;
        }

        messageEl.innerHTML = headerHtml;
        messageEl.className = ''; // Classes are inside the HTML now for more control, or wrapper is plain
        // Actually messageEl IS the container.
        // Let's reset the container to be plain and put the alerts inside, OR just set the class on the container.
        // To support the new HTML structure with inner divs, let's make the container neutral.

    }
}
