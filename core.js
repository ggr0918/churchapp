// core.js (HLC 교회 관리 v1.6.0)
const DEFAULT_OFFERING_TYPES = [
    { id: 'sunday', name: '주정' }, { id: 'tithing', name: '십일조' }, { id: 'thanks', name: '감사헌금' },
    { id: 'serving', name: '섬김헌금' }, { id: 'mission', name: '선교헌금' }, { id: 'building', name: '건축헌금' },
    { id: 'thousand', name: '일천번제' }, { id: 'special', name: '특별헌금' }, { id: 'womens', name: '여전도헌금' }
];

const DEFAULT_WORSHIP_TYPES = [
    '주일 1부 예배', '주일 2부 예배', '주일 3부 예배', '주일 오후 예배',
    '수요 예배', '금요 철야', '새벽 기도회', '특별 집회'
];

const DEFAULT_MEMBER_GROUPS = [
    '사역자',
    '청년부',
    '장년부(남자)',
    '장년부(여자)',
    '여전도회',
    '남전도회',
    '성도'
];

const DEFAULT_EXPENSE_CATEGORIES = [
    '목회활동비',
    '선교·구제비',
    '관리·공과금',
    '교육부서비',
    '예배·찬양비',
    '비품·소모품',
    '예비비·기타'
];

const MINISTER_ROLE_KEYWORDS = ['목사', '전도사', '강도사', '사역자'];

const STORAGE_KEY_CHURCH_NAME = 'church_setting_name';
const STORAGE_KEY_PASTOR_NAME = 'church_setting_pastor';
const STORAGE_KEY_FINANCE_COMMITTEE = 'church_setting_finance_committee';
const STORAGE_KEY_EXPENSE_CATEGORIES = 'church_expense_categories';
const STORAGE_KEY_EXPENSE_RECORDS = 'church_expense_records';
const STORAGE_KEY_RECEIPT_ISSUED = 'church_receipt_issued_map';
const STORAGE_KEY_MEMBER_DETAILS = 'church_member_details';

function loadMemberDetailsMap() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_MEMBER_DETAILS));
        return raw && typeof raw === 'object' ? raw : {};
    } catch (e) {
        return {};
    }
}

function saveMemberDetailsMap(mapObj) {
    localStorage.setItem(STORAGE_KEY_MEMBER_DETAILS, JSON.stringify(mapObj || {}));
}

function isMinisterRole(role = '', name = '') {
    const target = `${role || ''} ${name || ''}`.trim();
    return MINISTER_ROLE_KEYWORDS.some(keyword => target.includes(keyword));
}

function resolveMemberGroup(groupVal = '', roleVal = '', nameVal = '') {
    const trimmedGroup = String(groupVal || '').trim();
    if (trimmedGroup) return trimmedGroup;
    if (isMinisterRole(roleVal, nameVal)) return '사역자';
    return '성도';
}

function loadOfferingTypes() {
    try {
        const saved = JSON.parse(localStorage.getItem('church_offering_types'));
        if (Array.isArray(saved) && saved.length > 0) {
            return saved;
        }
    } catch (e) {}
    return DEFAULT_OFFERING_TYPES.map(item => ({ ...item }));
}

function loadWorshipTypes() {
    try {
        const saved = JSON.parse(localStorage.getItem('church_worship_types'));
        if (Array.isArray(saved) && saved.length > 0) {
            return saved;
        }
    } catch (e) {}
    return [...DEFAULT_WORSHIP_TYPES];
}

function loadMemberGroups() {
    try {
        const saved = JSON.parse(localStorage.getItem('church_member_groups'));
        if (Array.isArray(saved) && saved.length > 0) {
            if (!saved.includes('사역자')) {
                return ['사역자', ...saved];
            }
            return saved;
        }
    } catch (e) {}
    return [...DEFAULT_MEMBER_GROUPS];
}

function loadExpenseCategories() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_EXPENSE_CATEGORIES));
        if (Array.isArray(saved) && saved.length > 0) {
            return saved;
        }
    } catch (e) {}
    return [...DEFAULT_EXPENSE_CATEGORIES];
}

let offeringTypes = loadOfferingTypes();
let worshipTypes = loadWorshipTypes();
let memberGroups = loadMemberGroups();
let expenseCategories = loadExpenseCategories();

let memberOfferings = [], globalMembers = [];
let activeDateStr = '', activeWorshipType = '';
let statsChartInstance = null;
let sortCol = null, sortAsc = null, currentPage = 1, pageSize = 'all';
let pendingResetScope = null;

// ==========================================
// 지출 항목 관리 로직
// ==========================================
function saveExpenseCategoriesToStorage() {
    localStorage.setItem(STORAGE_KEY_EXPENSE_CATEGORIES, JSON.stringify(expenseCategories));
}

function renderExpenseCategoryOptions() {
    const targets = ['ledgerCategoryInput'];
    targets.forEach(id => {
        const sel = document.getElementById(id);
        if (!sel) return;
        const prev = sel.value;
        sel.innerHTML = expenseCategories.map(cat => `<option value="${cat}">${cat}</option>`).join('');
        if (prev && expenseCategories.includes(prev)) sel.value = prev;
    });
}

function renderExpenseCategoriesManager() {
    const container = document.getElementById('expenseCategoriesManageList');
    if (!container) return;
    container.innerHTML = '';

    expenseCategories.forEach((cat, idx) => {
        const row = document.createElement('div');
        row.className = 'flex items-center justify-between px-3.5 py-2 text-sm hover:bg-slate-100/80 dark:hover:bg-slate-700/60 transition-colors';
        row.innerHTML = `
            <div class="flex items-center gap-2.5">
                <span class="text-xs font-bold text-slate-400 w-5 text-center">${idx + 1}</span>
                <span class="font-bold text-slate-800 dark:text-slate-100">${cat}</span>
            </div>
            <div class="flex items-center gap-1">
                <button type="button" onclick="moveExpenseCategory(${idx}, -1)" ${idx === 0 ? 'disabled' : ''} class="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-30 transition-colors" title="위로 이동">▲</button>
                <button type="button" onclick="moveExpenseCategory(${idx}, 1)" ${idx === expenseCategories.length - 1 ? 'disabled' : ''} class="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-30 transition-colors" title="아래로 이동">▼</button>
                <button type="button" onclick="removeCustomExpenseCategory(${idx})" class="ml-1 px-2.5 py-1 text-xs font-bold bg-rose-500 hover:bg-rose-600 text-white rounded transition-colors">삭제</button>
            </div>
        `;
        container.appendChild(row);
    });
}

function addCustomExpenseCategory() {
    const input = document.getElementById('newExpenseCategoryInput');
    const name = input ? input.value.trim() : '';
    if (!name) return showMsg('입력 오류', '추가할 지출 항목 이름을 입력해 주세요.');
    if (expenseCategories.includes(name)) {
        return showMsg('중복 알림', `'${name}' 항목은 이미 목록에 있습니다.`);
    }
    expenseCategories.push(name);
    saveExpenseCategoriesToStorage();
    if (input) input.value = '';
    renderExpenseCategoryOptions();
    renderExpenseCategoriesManager();
    if (typeof renderLedgerView === 'function' && !document.getElementById('ledgerView')?.classList.contains('hidden')) {
        renderLedgerView();
    }
    showMsg('추가 완료', `'${name}' 지출 항목이 추가되었습니다.`);
}

function removeCustomExpenseCategory(index) {
    if (expenseCategories.length <= 1) {
        return showMsg('삭제 불가', '최소 1개 이상의 지출 항목은 유지되어야 합니다.');
    }
    const target = expenseCategories[index];
    if (!confirm(`'${target}' 지출 항목을 목록에서 삭제하시겠습니까?\n(기존에 저장된 지출·사용 내역은 그대로 유지됩니다.)`)) {
        return;
    }
    expenseCategories.splice(index, 1);
    saveExpenseCategoriesToStorage();
    renderExpenseCategoryOptions();
    renderExpenseCategoriesManager();
    if (typeof renderLedgerView === 'function' && !document.getElementById('ledgerView')?.classList.contains('hidden')) {
        renderLedgerView();
    }
}

function moveExpenseCategory(index, direction) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= expenseCategories.length) return;
    const temp = expenseCategories[index];
    expenseCategories[index] = expenseCategories[targetIndex];
    expenseCategories[targetIndex] = temp;
    saveExpenseCategoriesToStorage();
    renderExpenseCategoryOptions();
    renderExpenseCategoriesManager();
}

function resetDefaultExpenseCategories() {
    if (!confirm('지출 항목 목록을 기본 항목으로 되돌리시겠습니까?')) return;
    expenseCategories = [...DEFAULT_EXPENSE_CATEGORIES];
    saveExpenseCategoriesToStorage();
    renderExpenseCategoryOptions();
    renderExpenseCategoriesManager();
    showMsg('복원 완료', '지출 항목 목록이 기본 설정으로 복원되었습니다.');
}

// ==========================================
// 소속(그룹) 관리 로직
// ==========================================
function saveMemberGroupsToStorage() {
    localStorage.setItem('church_member_groups', JSON.stringify(memberGroups));
}

function renderMemberGroupsManager() {
    const container = document.getElementById('memberGroupsManageList');
    if (!container) return;
    container.innerHTML = '';

    memberGroups.forEach((grp, idx) => {
        const isLocked = grp === '사역자';
        const row = document.createElement('div');
        row.className = 'flex items-center justify-between px-3.5 py-2 text-sm hover:bg-slate-100/80 dark:hover:bg-slate-700/60 transition-colors';
        row.innerHTML = `
            <div class="flex items-center gap-2.5">
                <span class="text-xs font-bold text-slate-400 w-5 text-center">${idx + 1}</span>
                <span class="font-bold text-slate-800 dark:text-slate-100">${grp}</span>
                ${isLocked ? '<span class="text-[11px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300 font-semibold">기본</span>' : ''}
            </div>
            <div class="flex items-center gap-1">
                <button type="button" onclick="moveMemberGroup(${idx}, -1)" ${idx === 0 ? 'disabled' : ''} class="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-30 transition-colors" title="위로 이동">▲</button>
                <button type="button" onclick="moveMemberGroup(${idx}, 1)" ${idx === memberGroups.length - 1 ? 'disabled' : ''} class="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-30 transition-colors" title="아래로 이동">▼</button>
                <button type="button" onclick="removeCustomMemberGroup(${idx})" ${isLocked ? 'disabled' : ''} class="ml-1 px-2.5 py-1 text-xs font-bold bg-rose-500 hover:bg-rose-600 disabled:opacity-30 text-white rounded transition-colors">삭제</button>
            </div>
        `;
        container.appendChild(row);
    });
}

function addCustomMemberGroupFromSettings() {
    const input = document.getElementById('settingsNewGroupNameInput');
    const name = input ? input.value.trim() : '';
    if (!name) return showMsg('입력 오류', '추가할 소속 이름을 입력해 주세요.');
    if (memberGroups.includes(name)) {
        return showMsg('중복 알림', `'${name}' 소속은 이미 목록에 있습니다.`);
    }
    memberGroups.push(name);
    saveMemberGroupsToStorage();
    if (input) input.value = '';
    if (typeof renderGroupFilterOptions === 'function') renderGroupFilterOptions();
    if (typeof renderRegistry === 'function') renderRegistry();
    renderMemberGroupsManager();
    showMsg('추가 완료', `'${name}' 소속이 추가되었습니다.`);
}

function removeCustomMemberGroup(index) {
    const target = memberGroups[index];
    if (!target || target === '사역자') {
        return showMsg('삭제 불가', "'사역자' 기본 소속은 삭제할 수 없습니다.");
    }
    if (memberGroups.length <= 1) {
        return showMsg('삭제 불가', '최소 1개 이상의 소속은 유지되어야 합니다.');
    }
    if (!confirm(`'${target}' 소속을 목록에서 삭제하시겠습니까?\n(기존 성도에게 지정된 소속명은 유지됩니다.)`)) {
        return;
    }
    memberGroups.splice(index, 1);
    saveMemberGroupsToStorage();
    if (typeof renderGroupFilterOptions === 'function') renderGroupFilterOptions();
    if (typeof renderRegistry === 'function') renderRegistry();
    renderMemberGroupsManager();
}

function moveMemberGroup(index, direction) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= memberGroups.length) return;
    const temp = memberGroups[index];
    memberGroups[index] = memberGroups[targetIndex];
    memberGroups[targetIndex] = temp;
    saveMemberGroupsToStorage();
    if (typeof renderGroupFilterOptions === 'function') renderGroupFilterOptions();
    if (typeof renderRegistry === 'function') renderRegistry();
    renderMemberGroupsManager();
}

function resetDefaultMemberGroups() {
    if (!confirm('소속 목록을 기본 소속(사역자, 청년부, 장년부, 여전도회, 남전도회, 성도)으로 되돌리시겠습니까?')) return;
    memberGroups = [...DEFAULT_MEMBER_GROUPS];
    saveMemberGroupsToStorage();
    if (typeof renderGroupFilterOptions === 'function') renderGroupFilterOptions();
    if (typeof renderRegistry === 'function') renderRegistry();
    renderMemberGroupsManager();
    showMsg('복원 완료', '소속 목록이 기본 설정으로 복원되었습니다.');
}

// ==========================================
// 예배 구분 관리 로직
// ==========================================
function saveWorshipTypesToStorage() {
    localStorage.setItem('church_worship_types', JSON.stringify(worshipTypes));
}

function renderWorshipTypesDropdown(selectedValue = null) {
    const select = document.getElementById('worshipType');
    if (!select) return;
    const targetVal = selectedValue || activeWorshipType || select.value || worshipTypes[0];
    select.innerHTML = '';

    worshipTypes.forEach(wt => {
        const opt = document.createElement('option');
        opt.value = wt;
        opt.textContent = wt;
        select.appendChild(opt);
    });

    if (targetVal && !worshipTypes.includes(targetVal)) {
        const extraOpt = document.createElement('option');
        extraOpt.value = targetVal;
        extraOpt.textContent = `${targetVal} (삭제됨)`;
        select.appendChild(extraOpt);
    }

    select.value = targetVal || worshipTypes[0];
    if (typeof updateWorshipTypeDropdownIndicators === 'function' && activeDateStr) {
        updateWorshipTypeDropdownIndicators(activeDateStr);
    }
}

function renderWorshipTypesManager() {
    const container = document.getElementById('worshipTypesManageList');
    if (!container) return;
    container.innerHTML = '';

    worshipTypes.forEach((wt, idx) => {
        const row = document.createElement('div');
        row.className = 'flex items-center justify-between px-3.5 py-2 text-sm hover:bg-slate-100/80 dark:hover:bg-slate-700/60 transition-colors';
        row.innerHTML = `
            <div class="flex items-center gap-2.5">
                <span class="text-xs font-bold text-slate-400 w-5 text-center">${idx + 1}</span>
                <span class="font-bold text-slate-800 dark:text-slate-100">${wt}</span>
            </div>
            <div class="flex items-center gap-1">
                <button type="button" onclick="moveWorshipType(${idx}, -1)" ${idx === 0 ? 'disabled' : ''} class="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-30 transition-colors" title="위로 이동">▲</button>
                <button type="button" onclick="moveWorshipType(${idx}, 1)" ${idx === worshipTypes.length - 1 ? 'disabled' : ''} class="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-30 transition-colors" title="아래로 이동">▼</button>
                <button type="button" onclick="removeCustomWorshipType(${idx})" class="ml-1 px-2.5 py-1 text-xs font-bold bg-rose-500 hover:bg-rose-600 text-white rounded transition-colors">삭제</button>
            </div>
        `;
        container.appendChild(row);
    });
}

function addCustomWorshipType() {
    const input = document.getElementById('newWorshipNameInput');
    const name = input ? input.value.trim() : '';
    if (!name) return showMsg('입력 오류', '추가할 예배 이름을 입력해 주세요.');
    if (worshipTypes.includes(name)) {
        return showMsg('중복 알림', `'${name}' 예배는 이미 목록에 있습니다.`);
    }

    worshipTypes.push(name);
    saveWorshipTypesToStorage();
    if (input) input.value = '';
    renderWorshipTypesDropdown(activeWorshipType);
    renderWorshipTypesManager();
    showMsg('추가 완료', `'${name}' 예배가 목록에 추가되었습니다.`);
}

function removeCustomWorshipType(index) {
    if (worshipTypes.length <= 1) {
        return showMsg('삭제 불가', '최소 1개 이상의 예배 구분은 유지되어야 합니다.');
    }
    const target = worshipTypes[index];
    if (!confirm(`'${target}' 항목을 예배 목록에서 삭제하시겠습니까?\n(기존에 저장된 헌금 기록은 삭제되지 않고 예배 기록 목록에서 그대로 확인할 수 있습니다.)`)) {
        return;
    }
    worshipTypes.splice(index, 1);
    saveWorshipTypesToStorage();
    renderWorshipTypesDropdown(activeWorshipType);
    renderWorshipTypesManager();
}

function moveWorshipType(index, direction) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= worshipTypes.length) return;
    const temp = worshipTypes[index];
    worshipTypes[index] = worshipTypes[targetIndex];
    worshipTypes[targetIndex] = temp;
    saveWorshipTypesToStorage();
    renderWorshipTypesDropdown(activeWorshipType);
    renderWorshipTypesManager();
}

function resetDefaultWorshipTypes() {
    if (!confirm('예배 구분 목록을 기본 8개 항목(주일 1부~특별 집회)으로 되돌리시겠습니까?')) return;
    worshipTypes = [...DEFAULT_WORSHIP_TYPES];
    saveWorshipTypesToStorage();
    renderWorshipTypesDropdown(activeWorshipType);
    renderWorshipTypesManager();
    showMsg('복원 완료', '예배 구분 목록이 기본 8개 항목으로 복원되었습니다.');
}

// ==========================================
// 헌금 항목 관리 로직
// ==========================================
function saveOfferingTypesToStorage() {
    localStorage.setItem('church_offering_types', JSON.stringify(offeringTypes));
}

function refreshAllViewsAfterOfferingTypeChange() {
    if (typeof initMemberTable === 'function') initMemberTable();
    if (typeof renderMemberRows === 'function') renderMemberRows();
    if (typeof renderOfferingRows === 'function') renderOfferingRows();
    if (typeof calculateTotals === 'function') calculateTotals();
    if (typeof renderStats === 'function' && (document.getElementById('statMonth')?.value || document.getElementById('statYear')?.value)) {
        renderStats();
    }
    if (typeof renderLedgerView === 'function' && !document.getElementById('ledgerView')?.classList.contains('hidden')) {
        renderLedgerView();
    }
    renderOfferingTypesManager();
}

function renderOfferingTypesManager() {
    const container = document.getElementById('offeringTypesManageList');
    if (!container) return;
    container.innerHTML = '';

    offeringTypes.forEach((ot, idx) => {
        const row = document.createElement('div');
        row.className = 'flex items-center justify-between px-3.5 py-2 text-sm hover:bg-slate-100/80 dark:hover:bg-slate-700/60 transition-colors';
        row.innerHTML = `
            <div class="flex items-center gap-2.5">
                <span class="text-xs font-bold text-slate-400 w-5 text-center">${idx + 1}</span>
                <span class="font-bold text-slate-800 dark:text-slate-100">${ot.name}</span>
            </div>
            <div class="flex items-center gap-1">
                <button type="button" onclick="moveOfferingType(${idx}, -1)" ${idx === 0 ? 'disabled' : ''} class="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-30 transition-colors" title="위로 이동">▲</button>
                <button type="button" onclick="moveOfferingType(${idx}, 1)" ${idx === offeringTypes.length - 1 ? 'disabled' : ''} class="px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-30 transition-colors" title="아래로 이동">▼</button>
                <button type="button" onclick="removeCustomOfferingType(${idx})" class="ml-1 px-2.5 py-1 text-xs font-bold bg-rose-500 hover:bg-rose-600 text-white rounded transition-colors">삭제</button>
            </div>
        `;
        container.appendChild(row);
    });
}

function addCustomOfferingType() {
    const input = document.getElementById('newOfferingNameInput');
    const name = input ? input.value.trim() : '';
    if (!name) return showMsg('입력 오류', '추가할 헌금 이름을 입력해 주세요.');
    if (offeringTypes.some(ot => ot.name === name)) {
        return showMsg('중복 알림', `'${name}' 항목은 이미 목록에 있습니다.`);
    }

    const newId = 'custom_' + Date.now();
    offeringTypes.push({ id: newId, name });
    saveOfferingTypesToStorage();
    if (input) input.value = '';
    refreshAllViewsAfterOfferingTypeChange();
    showMsg('추가 완료', `'${name}' 헌금 항목이 추가되었습니다.`);
}

function removeCustomOfferingType(index) {
    if (offeringTypes.length <= 1) {
        return showMsg('삭제 불가', '최소 1개 이상의 헌금 항목은 유지되어야 합니다.');
    }
    const target = offeringTypes[index];
    if (!confirm(`'${target.name}' 항목을 헌금 목록에서 삭제하시겠습니까?\n(기존에 저장된 금액 데이터 자체는 백업에 보존되며, 화면과 출력 양식에서 해당 열이 제외됩니다.)`)) {
        return;
    }
    offeringTypes.splice(index, 1);
    saveOfferingTypesToStorage();
    refreshAllViewsAfterOfferingTypeChange();
}

function moveOfferingType(index, direction) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= offeringTypes.length) return;
    const temp = offeringTypes[index];
    offeringTypes[index] = offeringTypes[targetIndex];
    offeringTypes[targetIndex] = temp;
    saveOfferingTypesToStorage();
    refreshAllViewsAfterOfferingTypeChange();
}

function resetDefaultOfferingTypes() {
    if (!confirm('헌금 항목 목록을 기본 9개 항목(주정~여전도헌금)으로 되돌리시겠습니까?')) return;
    offeringTypes = DEFAULT_OFFERING_TYPES.map(item => ({ ...item }));
    saveOfferingTypesToStorage();
    refreshAllViewsAfterOfferingTypeChange();
    showMsg('복원 완료', '헌금 목록이 기본 9개 항목으로 복원되었습니다.');
}

// ==========================================
// 교회 기본 정보 (교회 이름, 담임목사, 재정위원) 관리
// ==========================================
function getChurchName() {
    const saved = localStorage.getItem(STORAGE_KEY_CHURCH_NAME);
    return (saved && saved.trim() !== '') ? saved.trim() : '우리교회';
}

function getPastorName() {
    const saved = localStorage.getItem(STORAGE_KEY_PASTOR_NAME);
    return saved ? saved.trim() : '';
}

function getFinanceCommittee() {
    const raw = localStorage.getItem(STORAGE_KEY_FINANCE_COMMITTEE);
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return raw.split(/[,|\n]/).map(s => s.trim()).filter(Boolean);
    }
}

function getFinanceCommitteeText(separator = ', ') {
    return getFinanceCommittee().join(separator);
}

function populateBasicSettingsForm() {
    const churchInput = document.getElementById('settingChurchNameInput');
    const pastorInput = document.getElementById('settingPastorNameInput');
    const committeeInput = document.getElementById('settingFinanceCommitteeInput');

    if (churchInput) churchInput.value = localStorage.getItem(STORAGE_KEY_CHURCH_NAME) || '';
    if (pastorInput) pastorInput.value = getPastorName();
    if (committeeInput) committeeInput.value = getFinanceCommitteeText(', ');
}

function applyChurchNameUI() {
    const cName = getChurchName();
    const pName = getPastorName();
    const isCustom = localStorage.getItem(STORAGE_KEY_CHURCH_NAME) && localStorage.getItem(STORAGE_KEY_CHURCH_NAME).trim() !== '';

    const badge = document.getElementById('headerChurchBadge');
    if (badge) badge.innerText = isCustom ? cName : '';

    const cardTitle = document.getElementById('tableCardChurchName');
    if (cardTitle) cardTitle.innerText = cName;

    const receiptChurchCell = document.getElementById('receiptChurchNameCell');
    if (receiptChurchCell) receiptChurchCell.innerText = cName;

    const receiptChurch = document.getElementById('receiptChurchName');
    if (receiptChurch) receiptChurch.innerText = cName;

    const receiptBottomChurch = document.getElementById('receiptBottomChurchName');
    if (receiptBottomChurch) receiptBottomChurch.innerText = cName;

    const receiptSignChurch = document.getElementById('receiptSignChurchName');
    if (receiptSignChurch) receiptSignChurch.innerText = pName ? `${cName} 담임목사 ${pName}` : `${cName} 담임목사`;

    const printHeaderTitle = document.getElementById('printHeaderChurchTitle');
    if (printHeaderTitle) {
        const year = activeDateStr ? activeDateStr.substring(0, 4) : new Date().getFullYear();
        printHeaderTitle.innerText = `${cName} ${year}년도 헌금(수입) 현황`;
    }
}

function getLocalDateString() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function getKoreanWeekday(dateStr) {
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3) return '';
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return days[d.getDay()] || '';
}

window.onload = function() {
    initDarkMode();
    applyChurchNameUI();

    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (/^church_offering_\d{4}-\d{2}-\d{2}$/.test(key) || /^church_offering_\d{4}-\d{2}-\d{2}_.*$/.test(key)) {
            try {
                const data = JSON.parse(localStorage.getItem(key));
                let wType = data.worshipType || '주일 2부 예배';
                let modified = false;
                if (data.members) {
                    data.members.forEach(m => {
                        if (m.isFace === undefined && m.attendType !== undefined) { m.isFace = (m.attendType === 'face'); m.isNonFace = (m.attendType === 'nonface'); modified = true; }
                        else if (m.isFace === undefined && m.attend !== undefined) { m.isFace = m.attend; m.isNonFace = false; modified = true; }
                        if (m.isMale === undefined && m.gender !== undefined) { m.isMale = (m.gender === '남'); m.isFemale = (m.gender === '여'); modified = true; }
                        if (m.isOnline === undefined) { m.isOnline = (m.memo && (m.memo.includes('온라인') || m.memo.includes('계좌') || m.memo.includes('이체'))) || false; modified = true; }
                        if (m.isSunday !== undefined) { m.isFace = m.isSunday; delete m.isSunday; modified = true; }
                    });
                }
                if (modified || !key.includes('_' + wType)) {
                    localStorage.setItem(`church_offering_${data.date}_${wType}`, JSON.stringify(data));
                    if (!key.includes('_' + wType)) localStorage.removeItem(key);
                }
            } catch (e) {}
        }
    }

    loadRegistry();
    renderWorshipTypesDropdown();
    renderExpenseCategoryOptions();
    initDate();

    const today = getLocalDateString();
    document.getElementById('calcDate').value = today;

    initMemberTable();
    renderOfferingRows();
    loadFromLocalStorage(today, null);

    const committeeEl = document.getElementById('committeeNames');
    if (committeeEl) {
        if (!committeeEl.value.trim()) {
            const defaultCommittee = getFinanceCommitteeText(', ');
            if (defaultCommittee) committeeEl.value = defaultCommittee;
        }
        committeeEl.addEventListener('input', updateSignatures);
        updateSignatures();
    }
};

// ==========================================
// 환경 설정 탭 전환 및 4종 구분 초기화(복구 파일 다운로드 확인 포함)
// ==========================================
function switchSettingsTab(tabId) {
    const tabs = ['basic', 'groups', 'worships', 'offerings', 'expenses', 'backup', 'reset'];
    tabs.forEach(t => {
        const panel = document.getElementById(`settings-panel-${t}`);
        const btn = document.getElementById(`settings-tab-${t}`);
        if (panel) panel.classList.toggle('hidden', t !== tabId);
        if (btn) {
            if (t === tabId) {
                btn.className = (t === 'reset')
                    ? 'py-2 px-3.5 rounded-lg text-xs sm:text-sm font-bold bg-rose-600 text-white transition whitespace-nowrap'
                    : 'py-2 px-3.5 rounded-lg text-xs sm:text-sm font-bold bg-indigo-600 text-white transition whitespace-nowrap';
            } else {
                btn.className = (t === 'reset')
                    ? 'py-2 px-3.5 rounded-lg text-xs sm:text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition whitespace-nowrap'
                    : 'py-2 px-3.5 rounded-lg text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition whitespace-nowrap';
            }
        }
    });

    if (tabId === 'basic') populateBasicSettingsForm();
    if (tabId === 'groups') renderMemberGroupsManager();
    if (tabId === 'worships') renderWorshipTypesManager();
    if (tabId === 'offerings') renderOfferingTypesManager();
    if (tabId === 'expenses') renderExpenseCategoriesManager();
    if (tabId === 'backup') updateSettingsBackupSummary();
}

function updateSettingsBackupSummary() {
    let recordCount = 0;
    for (let i = 0; i < localStorage.length; i++) {
        if (/^church_offering_\d{4}-\d{2}-\d{2}_.*$/.test(localStorage.key(i))) {
            recordCount++;
        }
    }
    let expenseCount = 0;
    try {
        const expList = JSON.parse(localStorage.getItem(STORAGE_KEY_EXPENSE_RECORDS)) || [];
        expenseCount = Array.isArray(expList) ? expList.length : 0;
    } catch (e) {}

    const summaryEl = document.getElementById('backupStatusSummary');
    if (summaryEl) {
        summaryEl.innerText = `명부 ${globalMembers.length}명 / 정산 ${recordCount}건 / 가계부 ${expenseCount}건`;
    }
}

function openSettingsModal(initialTab = 'basic') {
    populateBasicSettingsForm();
    renderMemberGroupsManager();
    renderWorshipTypesManager();
    renderOfferingTypesManager();
    renderExpenseCategoriesManager();
    updateSettingsBackupSummary();
    switchSettingsTab(initialTab);
    document.getElementById('settingsModal').classList.remove('hidden');
}

function closeSettingsModal() {
    document.getElementById('settingsModal').classList.add('hidden');
}

function saveChurchNameSetting() {
    const inputVal = document.getElementById('settingChurchNameInput').value.trim();
    const pastorVal = document.getElementById('settingPastorNameInput')?.value.trim() || '';
    const committeeRaw = document.getElementById('settingFinanceCommitteeInput')?.value || '';
    const committeeList = committeeRaw.split(/[,|\n]/).map(s => s.trim()).filter(Boolean);

    if (inputVal) {
        localStorage.setItem(STORAGE_KEY_CHURCH_NAME, inputVal);
    } else {
        localStorage.removeItem(STORAGE_KEY_CHURCH_NAME);
    }

    if (pastorVal) {
        localStorage.setItem(STORAGE_KEY_PASTOR_NAME, pastorVal);
    } else {
        localStorage.removeItem(STORAGE_KEY_PASTOR_NAME);
    }

    localStorage.setItem(STORAGE_KEY_FINANCE_COMMITTEE, JSON.stringify(committeeList));

    const committeeSignInput = document.getElementById('committeeNames');
    if (committeeSignInput && !committeeSignInput.value.trim() && committeeList.length > 0) {
        committeeSignInput.value = committeeList.join(', ');
        if (typeof updateSignatures === 'function') updateSignatures();
    }

    applyChurchNameUI();
    showMsg('설정 저장 완료', `교회 이름(${getChurchName()}), 담임목사, 재정위원 정보가 저장되었습니다.`);
}

function getResetScopeMeta(scope) {
    switch (scope) {
        case 'settings':
            return {
                title: '💾 세팅 값 초기화 전 복구 파일 저장',
                desc: '초기화 전 현재 세팅 및 데이터 복구 파일(.json)을 다운로드하시겠습니까?\n취소를 누르셔도 복구 파일 저장 없이 그대로 [세팅 값 초기화]가 진행됩니다.'
            };
        case 'registry':
            return {
                title: '💾 성도명부 초기화 전 복구 파일 저장',
                desc: '초기화 전 현재 데이터 복구 파일(.json)을 다운로드하시겠습니까?\n취소를 누르셔도 복구 파일 저장 없이 그대로 [성도명부 초기화]가 진행됩니다.'
            };
        case 'records':
            return {
                title: '💾 헌금 및 예배 내역 초기화 전 복구 파일 저장',
                desc: '초기화 전 현재 데이터 복구 파일(.json)을 다운로드하시겠습니까?\n취소를 누르셔도 복구 파일 저장 없이 그대로 [헌금 및 예배 내역 초기화]가 진행됩니다.'
            };
        case 'all':
        default:
            return {
                title: '💾 전체 초기화 전 복구 파일 저장',
                desc: '전체 초기화 전 현재 데이터 복구 파일(.json)을 다운로드하시겠습니까?\n취소를 누르셔도 복구 파일 저장 없이 그대로 [전체 초기화]가 진행됩니다.'
            };
    }
}

function requestResetWithBackup(scope) {
    pendingResetScope = scope;
    const meta = getResetScopeMeta(scope);
    const titleEl = document.getElementById('resetBackupModalTitle');
    const descEl = document.getElementById('resetBackupModalDesc');
    if (titleEl) titleEl.innerText = meta.title;
    if (descEl) descEl.innerText = meta.desc;
    document.getElementById('resetBackupConfirmModal')?.classList.remove('hidden');
}

function closeResetBackupConfirmModal() {
    document.getElementById('resetBackupConfirmModal')?.classList.add('hidden');
}

function downloadBackupAndProceedReset() {
    const scope = pendingResetScope;
    closeResetBackupConfirmModal();
    if (typeof exportAllData === 'function') {
        exportAllData();
    }
    setTimeout(() => {
        executeScopedReset(scope);
    }, 250);
}

function proceedResetWithoutBackup() {
    const scope = pendingResetScope;
    closeResetBackupConfirmModal();
    executeScopedReset(scope);
}

function executeScopedReset(scope) {
    pendingResetScope = null;
    if (!scope) return;

    if (scope === 'settings') {
        if (!confirm('[세팅 값 초기화] 헌금 목록, 예배 순서(구분), 소속 관리, 지출 항목, 교회 기본 정보를 기본값으로 되돌리시겠습니까?\n(성도 명부 및 헌금·예배·가계부 기록은 유지됩니다.)')) {
            return;
        }
        offeringTypes = DEFAULT_OFFERING_TYPES.map(item => ({ ...item }));
        worshipTypes = [...DEFAULT_WORSHIP_TYPES];
        memberGroups = [...DEFAULT_MEMBER_GROUPS];
        expenseCategories = [...DEFAULT_EXPENSE_CATEGORIES];

        saveOfferingTypesToStorage();
        saveWorshipTypesToStorage();
        saveMemberGroupsToStorage();
        saveExpenseCategoriesToStorage();
        localStorage.removeItem(STORAGE_KEY_CHURCH_NAME);
        localStorage.removeItem(STORAGE_KEY_PASTOR_NAME);
        localStorage.removeItem(STORAGE_KEY_FINANCE_COMMITTEE);

        populateBasicSettingsForm();
        renderMemberGroupsManager();
        renderWorshipTypesManager();
        renderOfferingTypesManager();
        renderExpenseCategoriesManager();
        if (typeof renderGroupFilterOptions === 'function') renderGroupFilterOptions();
        renderWorshipTypesDropdown(activeWorshipType);
        renderExpenseCategoryOptions();
        applyChurchNameUI();
        if (typeof initMemberTable === 'function') initMemberTable();
        if (typeof renderMemberRows === 'function') renderMemberRows();
        if (typeof renderOfferingRows === 'function') renderOfferingRows();
        if (typeof calculateTotals === 'function') calculateTotals();
        if (typeof renderRegistry === 'function') renderRegistry();
        if (typeof renderLedgerView === 'function' && !document.getElementById('ledgerView')?.classList.contains('hidden')) {
            renderLedgerView();
        }
        updateSettingsBackupSummary();
        showMsg('세팅 값 초기화 완료', '헌금 목록, 예배 순서, 소속 관리, 지출 항목 및 교회 기본 정보가 기본값으로 초기화되었습니다.');
        return;
    }

    if (scope === 'registry') {
        if (!confirm(`[성도명부 초기화] 저장된 성도 명부(${globalMembers.length}명) 및 인적사항을 모두 삭제하시겠습니까?\n(세팅 값 및 헌금·예배·가계부 기록은 유지됩니다.)`)) {
            return;
        }
        globalMembers = [];
        localStorage.setItem('church_global_members', JSON.stringify(globalMembers));
        localStorage.removeItem(STORAGE_KEY_MEMBER_DETAILS);
        if (typeof renderGroupFilterOptions === 'function') renderGroupFilterOptions();
        if (typeof renderRegistry === 'function') renderRegistry();
        updateSettingsBackupSummary();
        showMsg('성도명부 초기화 완료', '저장된 성도 명부 및 인적사항이 초기화되었습니다.');
        return;
    }

    if (scope === 'records') {
        const offeringKeys = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('church_offering_')) {
                offeringKeys.push(key);
            }
        }
        const recordCount = offeringKeys.filter(k => /^church_offering_\d{4}-\d{2}-\d{2}_.*$/.test(k)).length;
        let expenseCount = 0;
        try {
            const expArr = JSON.parse(localStorage.getItem(STORAGE_KEY_EXPENSE_RECORDS)) || [];
            expenseCount = Array.isArray(expArr) ? expArr.length : 0;
        } catch (e) {}

        if (!confirm(`[헌금 및 예배 내역 초기화] 저장된 모든 헌금(${recordCount}건) 및 지출·사용(${expenseCount}건) 기록을 삭제하시겠습니까?\n(세팅 값 및 성도 명부는 유지됩니다.)`)) {
            return;
        }

        offeringKeys.forEach(key => localStorage.removeItem(key));
        localStorage.removeItem(STORAGE_KEY_EXPENSE_RECORDS);
        localStorage.removeItem('church_offering_last_date');
        localStorage.removeItem('church_offering_last_type');
        memberOfferings = [];

        if (document.getElementById('committeeNames')) {
            document.getElementById('committeeNames').value = getFinanceCommitteeText(', ');
        }
        if (typeof updateSignatures === 'function') updateSignatures();
        if (typeof renderMemberRows === 'function') renderMemberRows();
        if (typeof calculateTotals === 'function') calculateTotals();
        if (typeof updateWorshipTypeDropdownIndicators === 'function') updateWorshipTypeDropdownIndicators(activeDateStr);
        if (typeof renderStats === 'function' && (document.getElementById('statMonth')?.value || document.getElementById('statYear')?.value)) {
            renderStats();
        }
        if (typeof renderLedgerView === 'function' && !document.getElementById('ledgerView')?.classList.contains('hidden')) {
            renderLedgerView();
        }
        if (document.getElementById('receiptPrintArea')) {
            document.getElementById('receiptPrintArea').classList.add('hidden');
        }
        if (document.getElementById('receiptActionButtons')) {
            document.getElementById('receiptActionButtons').classList.add('hidden');
        }
        updateSettingsBackupSummary();
        showMsg('헌금 및 예배 내역 초기화 완료', '모든 헌금·예배 및 지출·사용 내역이 초기화되었습니다.');
        return;
    }

    if (scope === 'all') {
        if (!confirm('[전체 초기화] 세팅 값, 성도 명부·인적사항, 헌금 및 예배·가계부 기록 등 모든 교회 데이터를 초기화하시겠습니까?\n이 작업은 되돌릴 수 없습니다.')) {
            return;
        }

        const keysToRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith('church_') && k !== 'church_pre_excel_restore_snapshot') {
                keysToRemove.push(k);
            }
        }
        keysToRemove.forEach(k => localStorage.removeItem(k));
        localStorage.removeItem(STORAGE_KEY_RECEIPT_ISSUED);

        offeringTypes = DEFAULT_OFFERING_TYPES.map(item => ({ ...item }));
        worshipTypes = [...DEFAULT_WORSHIP_TYPES];
        memberGroups = [...DEFAULT_MEMBER_GROUPS];
        expenseCategories = [...DEFAULT_EXPENSE_CATEGORIES];
        globalMembers = [];
        memberOfferings = [];

        const today = getLocalDateString();
        activeDateStr = today;
        activeWorshipType = worshipTypes[0] || '주일 1부 예배';
        if (document.getElementById('calcDate')) document.getElementById('calcDate').value = today;
        if (document.getElementById('committeeNames')) document.getElementById('committeeNames').value = '';

        populateBasicSettingsForm();
        renderMemberGroupsManager();
        renderWorshipTypesManager();
        renderOfferingTypesManager();
        renderExpenseCategoriesManager();
        if (typeof renderGroupFilterOptions === 'function') renderGroupFilterOptions();
        renderWorshipTypesDropdown(activeWorshipType);
        renderExpenseCategoryOptions();
        applyChurchNameUI();
        if (typeof renderRegistry === 'function') renderRegistry();
        if (typeof initMemberTable === 'function') initMemberTable();
        if (typeof renderOfferingRows === 'function') renderOfferingRows();
        if (typeof renderMemberRows === 'function') renderMemberRows();
        if (typeof calculateTotals === 'function') calculateTotals();
        if (typeof renderStats === 'function' && (document.getElementById('statMonth')?.value || document.getElementById('statYear')?.value)) {
            renderStats();
        }
        if (typeof renderLedgerView === 'function' && !document.getElementById('ledgerView')?.classList.contains('hidden')) {
            renderLedgerView();
        }
        if (document.getElementById('receiptPrintArea')) {
            document.getElementById('receiptPrintArea').classList.add('hidden');
        }
        if (document.getElementById('receiptActionButtons')) {
            document.getElementById('receiptActionButtons').classList.add('hidden');
        }
        updateSettingsBackupSummary();
        showMsg('전체 초기화 완료', '세팅 값, 성도 명부, 헌금 및 예배·가계부 기록이 모두 초기화되었습니다.');
    }
}

function resetAllOfferingRecords() {
    requestResetWithBackup('records');
}

function initDarkMode() {
    if (localStorage.getItem('church_dark_mode') === 'true') { document.documentElement.classList.add('dark'); document.getElementById('themeIcon').innerText = '☀️'; }
}
function toggleDarkMode() {
    const html = document.documentElement;
    if (html.classList.contains('dark')) { html.classList.remove('dark'); localStorage.setItem('church_dark_mode', 'false'); document.getElementById('themeIcon').innerText = '🌙'; }
    else { html.classList.add('dark'); localStorage.setItem('church_dark_mode', 'true'); document.getElementById('themeIcon').innerText = '☀️'; }
}

function switchTab(tabId) {
    ['calc', 'registry', 'stats', 'ledger', 'receipt'].forEach(t => {
        document.getElementById(t + 'View')?.classList.toggle('hidden', t !== tabId);
        const tabBtn = document.getElementById('tab-' + t);
        if (tabBtn) {
            tabBtn.className = (t === tabId)
                ? 'py-3 px-4 border-b-2 border-indigo-600 dark:border-indigo-400 font-bold text-indigo-700 dark:text-indigo-400 transition whitespace-nowrap'
                : 'py-3 px-4 border-b-2 border-transparent font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition whitespace-nowrap';
        }
    });

    if (tabId === 'calc') {
        if (typeof renderGroupFilterOptions === 'function') renderGroupFilterOptions();
    } else if (tabId === 'registry') {
        if (typeof renderGroupFilterOptions === 'function') renderGroupFilterOptions();
        renderRegistry();
    } else if (tabId === 'stats') {
        const d = new Date();
        if (!document.getElementById('statMonth').value) {
            document.getElementById('statMonth').value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        }
        if (document.getElementById('statYear') && !document.getElementById('statYear').value) {
            document.getElementById('statYear').value = d.getFullYear();
        }
        renderStats();
    } else if (tabId === 'ledger') {
        const d = new Date();
        const ledgerMonthEl = document.getElementById('ledgerMonthFilter');
        if (ledgerMonthEl && !ledgerMonthEl.value) {
            ledgerMonthEl.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        }
        const ledgerDateEl = document.getElementById('ledgerDateInput');
        if (ledgerDateEl && !ledgerDateEl.value) {
            ledgerDateEl.value = getLocalDateString();
        }
        renderExpenseCategoryOptions();
        if (typeof populateLedgerOfferingSelects === 'function') populateLedgerOfferingSelects();
        if (typeof renderLedgerView === 'function') renderLedgerView();
    } else if (tabId === 'receipt') {
        if (!document.getElementById('searchYear').value) {
            document.getElementById('searchYear').value = new Date().getFullYear();
        }
        if (typeof renderGroupFilterOptions === 'function') renderGroupFilterOptions();
        document.getElementById('nameOptions').innerHTML = '';
        globalMembers.forEach(m => document.getElementById('nameOptions').appendChild(new Option(m.name)));
        applyChurchNameUI();
        if (typeof renderReceiptBatchList === 'function') renderReceiptBatchList();
    }
}

function showMsg(title, content) {
    document.getElementById('msgTitle').innerText = title; document.getElementById('msgContent').innerText = content;
    const box = document.getElementById('messageBox'); box.classList.remove('hidden');
    setTimeout(() => box.firstElementChild.classList.remove('scale-95'), 10);
}
function closeMessage() {
    document.getElementById('messageBox').firstElementChild.classList.add('scale-95');
    setTimeout(() => document.getElementById('messageBox').classList.add('hidden'), 150);
}
function formatCurrency(num) { return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
function getSortIcon(col) {
    if (sortCol !== col || sortAsc === null) return '';
    return sortAsc
        ? '<span class="text-indigo-600 dark:text-indigo-400 text-[10px] ml-1 no-print">▲</span>'
        : '<span class="text-indigo-600 dark:text-indigo-400 text-[10px] ml-1 no-print">▼</span>';
}