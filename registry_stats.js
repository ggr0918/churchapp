// registry_stats.js (HLC 교회 관리 v1.6.0)
// ==========================================
// 1. 성도 명부 관리 (Registry) 및 성명 클릭 상세 인적사항 모달 로직
// ==========================================
function escapeHtml(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function normalizeMemberRecord(m) {
    const name = String(m?.name || '').trim();
    const gender = String(m?.gender || '').trim();
    let role = String(m?.role || '').trim();
    if (!role) {
        role = isMinisterRole(m?.group || '', name) ? '사역자' : '성도';
    }
    const group = resolveMemberGroup(m?.group, role, name);
    return { name, gender, role, group };
}

function getGroupSelectHTML(selectedGroup, role = '', name = '') {
    const currentGroup = resolveMemberGroup(selectedGroup, role, name);
    const groupList = [...memberGroups];
    if (currentGroup && !groupList.includes(currentGroup)) {
        groupList.push(currentGroup);
    }
    const options = ['<option value="">미지정</option>'].concat(
        groupList.map(g => `<option value="${g}" ${currentGroup === g ? 'selected' : ''}>${g}</option>`)
    );
    return `<select class="reg-group border dark:border-slate-600 bg-transparent rounded px-2 py-1 outline-none text-sm focus:border-indigo-500 print:border-none print:appearance-none print:text-black">${options.join('')}</select>`;
}

function renderGroupFilterOptions() {
    const groups = loadMemberGroups();
    memberGroups = groups;

    const filterIds = ['regGroupFilter', 'filterGroup', 'receiptBatchFilterGroup'];
    filterIds.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const prev = el.value || 'all';
        const defaultLabel = id === 'regGroupFilter' ? '소속 전체' : '소속(전체)';
        el.innerHTML = `<option value="all">${defaultLabel}</option>` +
            groups.map(g => `<option value="${g}">${g}</option>`).join('');
        if ([...el.options].some(o => o.value === prev)) {
            el.value = prev;
        }
    });

    const newGroupEl = document.getElementById('newRegGroup');
    if (newGroupEl) {
        const prevNew = newGroupEl.value;
        newGroupEl.innerHTML = '<option value="">자동(사역자/성도)</option>' +
            groups.map(g => `<option value="${g}">${g}</option>`).join('');
        if ([...newGroupEl.options].some(o => o.value === prevNew)) {
            newGroupEl.value = prevNew;
        }
    }
}

function addCustomMemberGroupFromRegistry() {
    const input = document.getElementById('newRegCustomGroupInput');
    const name = input ? input.value.trim() : '';
    if (!name) return showMsg('입력 오류', '추가할 소속 이름을 입력해 주세요.');
    if (memberGroups.includes(name)) {
        return showMsg('중복 알림', `'${name}' 소속은 이미 등록되어 있습니다.`);
    }
    memberGroups.push(name);
    saveMemberGroupsToStorage();
    if (input) input.value = '';
    renderGroupFilterOptions();
    renderRegistry();
    if (typeof renderMemberGroupsManager === 'function') renderMemberGroupsManager();
    showMsg('추가 완료', `'${name}' 소속이 추가되었습니다.`);
}

function loadRegistry() {
    try {
        const raw = JSON.parse(localStorage.getItem('church_global_members')) || [];
        let needsSave = false;
        globalMembers = Array.isArray(raw)
            ? raw.map(item => {
                const normalized = normalizeMemberRecord(item);
                if (item.group !== normalized.group || item.role !== normalized.role) {
                    needsSave = true;
                }
                return normalized;
            }).filter(m => m.name)
            : [];
        if (needsSave) {
            localStorage.setItem('church_global_members', JSON.stringify(globalMembers));
        }
    } catch (e) {
        globalMembers = [];
    }
    renderGroupFilterOptions();
    renderRegistry();
}

function renderRegistry() {
    const tbody = document.getElementById('registryRows');
    if (!tbody) return;
    tbody.innerHTML = '';

    const selectedFilter = document.getElementById('regGroupFilter')?.value || 'all';
    const filtered = globalMembers
        .map((m, origIdx) => ({ ...normalizeMemberRecord(m), origIdx }))
        .filter(m => selectedFilter === 'all' || m.group === selectedFilter);

    if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="py-8 text-center text-slate-400">명부가 없습니다. 추가해주세요.</td></tr>';
    } else {
        filtered.forEach((m, idx) => appendRegistryRowDOM(m.name, m.gender, m.role, m.group, idx, m.origIdx));
    }

    const selectAllEl = document.getElementById('regSelectAll');
    if (selectAllEl) selectAllEl.checked = false;
}

function collectRegistryRowsFromDOM() {
    const rows = document.querySelectorAll('.registry-row');
    const collected = [];
    rows.forEach(row => {
        const name = row.querySelector('.reg-name')?.value.trim() || '';
        if (!name) return;
        const gender = row.querySelector('.reg-gender')?.value || '';
        const rawRole = row.querySelector('.reg-role')?.value.trim() || '';
        const rawGroup = row.querySelector('.reg-group')?.value.trim() || '';
        const role = rawRole || (isMinisterRole(rawGroup, name) ? '사역자' : '성도');
        const group = resolveMemberGroup(rawGroup, role, name);
        collected.push({ name, gender, role, group });
    });
    return collected;
}

function saveRegistry(silent = false) {
    const filterEl = document.getElementById('regGroupFilter');
    const isFiltered = filterEl && filterEl.value && filterEl.value !== 'all';
    const visibleItems = collectRegistryRowsFromDOM();

    if (!isFiltered) {
        globalMembers = visibleItems;
    } else {
        const currentFilter = filterEl.value;
        const remaining = globalMembers.filter(m => resolveMemberGroup(m.group, m.role, m.name) !== currentFilter);
        globalMembers = [...remaining, ...visibleItems];
    }

    localStorage.setItem('church_global_members', JSON.stringify(globalMembers));
    if (!silent) {
        showMsg('명부 저장 완료', '저장되었습니다.');
        renderRegistry();
    }
}

function registerNewMember() {
    const nameEl = document.getElementById('newRegName');
    const genderEl = document.getElementById('newRegGender');
    const roleEl = document.getElementById('newRegRole');
    const groupEl = document.getElementById('newRegGroup');

    const name = nameEl ? nameEl.value.trim() : '';
    if (!name) return showMsg('입력 오류', '이름을 입력해주세요.');

    const gender = genderEl ? genderEl.value : '남';
    const rawRole = roleEl ? roleEl.value.trim() : '';
    const rawGroup = groupEl ? groupEl.value.trim() : '';

    const role = rawRole || (isMinisterRole(rawGroup, name) ? '사역자' : '성도');
    const group = resolveMemberGroup(rawGroup, role, name);

    if (group && !memberGroups.includes(group)) {
        memberGroups.push(group);
        saveMemberGroupsToStorage();
        renderGroupFilterOptions();
    }

    saveRegistry(true);
    globalMembers.push({ name, gender, role, group });
    localStorage.setItem('church_global_members', JSON.stringify(globalMembers));

    if (nameEl) nameEl.value = '';
    if (genderEl) genderEl.value = '남';
    if (roleEl) roleEl.value = '';
    if (groupEl) groupEl.value = '';

    renderRegistry();
    if (nameEl) nameEl.focus();
}

function appendRegistryRowDOM(name, gender, role, group, idx, origIdx = idx) {
    const tbody = document.getElementById('registryRows');
    if (!tbody) return;
    if (tbody.querySelector('.text-slate-400')) tbody.innerHTML = '';

    const normalized = normalizeMemberRecord({ name, gender, role, group });
    const tr = document.createElement('tr');
    tr.className = 'registry-row hover:bg-slate-50 dark:hover:bg-slate-700 border-b border-slate-200 dark:border-slate-700 print:border-black transition-colors';
    tr.dataset.origIdx = origIdx;

    tr.innerHTML = `
        <td class="py-1 px-2 text-center no-print">
            <input type="checkbox" class="check-ui reg-row-check">
        </td>
        <td class="py-1 px-4 text-center text-slate-500 dark:text-slate-400 print:border print:border-black">${idx + 1}</td>
        <td class="py-1 px-4 print:border print:border-black">
            <div class="flex items-center justify-center gap-1.5">
                <input type="text" class="reg-name w-full border dark:border-slate-600 bg-transparent rounded px-2 py-1 outline-none focus:border-indigo-500 print:border-none print:text-center print:text-black" value="${escapeHtml(normalized.name)}">
                <button type="button" onclick="openMemberDetailModalFromRow(this)" class="shrink-0 px-2 py-1 text-[11px] font-bold rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/40 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700 transition-colors no-print" title="상세 인적사항 보기/수정">상세</button>
            </div>
        </td>
        <td class="py-1 px-4 text-center print:border print:border-black">${getGroupSelectHTML(normalized.group, normalized.role, normalized.name)}</td>
        <td class="py-1 px-4 text-center print:border print:border-black"><select class="reg-gender w-16 border dark:border-slate-600 bg-transparent rounded px-1 py-1 outline-none text-center focus:border-indigo-500 print:border-none print:appearance-none print:text-black"><option value=""></option><option value="남" ${normalized.gender === '남' ? 'selected' : ''}>남</option><option value="여" ${normalized.gender === '여' ? 'selected' : ''}>여</option></select></td>
        <td class="py-1 px-4 print:border print:border-black"><input type="text" class="reg-role w-full border dark:border-slate-600 bg-transparent rounded px-2 py-1 outline-none text-center focus:border-indigo-500 print:border-none print:text-black" value="${escapeHtml(normalized.role)}"></td>
        <td class="py-1 px-4 text-center no-print"><button onclick="this.closest('tr').remove()" class="text-rose-400 hover:text-white hover:bg-rose-500 font-bold px-2 py-1 rounded transition-colors">X</button></td>
    `;

    const nameInput = tr.querySelector('.reg-name');
    if (nameInput) {
        nameInput.title = '클릭하여 상세 인적사항 보기/수정';
        nameInput.classList.add('cursor-pointer', 'hover:text-indigo-700', 'dark:hover:text-indigo-300');
        nameInput.addEventListener('click', () => {
            openMemberDetailModalFromRow(nameInput);
        });
    }

    tbody.appendChild(tr);
}

function openMemberDetailModalFromRow(el) {
    const row = el?.closest('tr');
    if (!row) return;
    const name = row.querySelector('.reg-name')?.value.trim() || '';
    const gender = row.querySelector('.reg-gender')?.value || '';
    const role = row.querySelector('.reg-role')?.value.trim() || '';
    const group = row.querySelector('.reg-group')?.value.trim() || '';

    saveRegistry(true);
    let idx = globalMembers.findIndex(m =>
        m.name === name && (m.role || '') === role && (m.group || '') === group
    );
    if (idx < 0) {
        idx = globalMembers.findIndex(m => m.name === name);
    }
    if (idx < 0) {
        globalMembers.push(normalizeMemberRecord({ name, gender, role, group }));
        localStorage.setItem('church_global_members', JSON.stringify(globalMembers));
        idx = globalMembers.length - 1;
    }
    openMemberDetailModal(idx);
}

function openMemberDetailModal(memberIdx) {
    const m = globalMembers[memberIdx];
    if (!m) return;

    const normalized = normalizeMemberRecord(m);
    const detailsMap = loadMemberDetailsMap();
    const detail = detailsMap[normalized.name] || {};

    const idxInput = document.getElementById('detailMemberIndex');
    if (idxInput) idxInput.value = String(memberIdx);

    const titleEl = document.getElementById('memberDetailModalTitle');
    if (titleEl) titleEl.innerText = `🪪 ${normalized.name} · 성도 상세 인적사항`;

    const nameEl = document.getElementById('detailMemberName');
    if (nameEl) nameEl.value = normalized.name;

    const groupSel = document.getElementById('detailMemberGroup');
    if (groupSel) {
        const list = [...memberGroups];
        if (normalized.group && !list.includes(normalized.group)) list.push(normalized.group);
        groupSel.innerHTML = '<option value="">미지정</option>' +
            list.map(g => `<option value="${escapeHtml(g)}" ${normalized.group === g ? 'selected' : ''}>${escapeHtml(g)}</option>`).join('');
    }

    const genderEl = document.getElementById('detailMemberGender');
    if (genderEl) genderEl.value = normalized.gender || '';

    const roleEl = document.getElementById('detailMemberRole');
    if (roleEl) roleEl.value = normalized.role || '';

    if (document.getElementById('detailMemberPhone')) document.getElementById('detailMemberPhone').value = detail.phone || '';
    if (document.getElementById('detailMemberBirth')) document.getElementById('detailMemberBirth').value = detail.birth || '';
    if (document.getElementById('detailMemberRegDate')) document.getElementById('detailMemberRegDate').value = detail.regDate || '';
    if (document.getElementById('detailMemberBaptism')) document.getElementById('detailMemberBaptism').value = detail.baptism || '';
    if (document.getElementById('detailMemberAddress')) document.getElementById('detailMemberAddress').value = detail.address || '';
    if (document.getElementById('detailMemberMemo')) document.getElementById('detailMemberMemo').value = detail.memo || '';

    document.getElementById('memberDetailModal')?.classList.remove('hidden');
}

function closeMemberDetailModal() {
    document.getElementById('memberDetailModal')?.classList.add('hidden');
}

function saveMemberDetailFromModal() {
    const idx = parseInt(document.getElementById('detailMemberIndex')?.value || '-1', 10);
    const name = document.getElementById('detailMemberName')?.value.trim() || '';
    if (!name) return showMsg('입력 오류', '성명을 입력해 주세요.');

    const rawGroup = document.getElementById('detailMemberGroup')?.value.trim() || '';
    const gender = document.getElementById('detailMemberGender')?.value || '';
    const rawRole = document.getElementById('detailMemberRole')?.value.trim() || '';
    const role = rawRole || (isMinisterRole(rawGroup, name) ? '사역자' : '성도');
    const group = resolveMemberGroup(rawGroup, role, name);

    if (group && !memberGroups.includes(group)) {
        memberGroups.push(group);
        saveMemberGroupsToStorage();
        renderGroupFilterOptions();
    }

    const prevName = (idx >= 0 && globalMembers[idx]) ? globalMembers[idx].name : name;
    const updatedBasic = { name, gender, role, group };

    if (idx >= 0 && globalMembers[idx]) {
        globalMembers[idx] = updatedBasic;
    } else {
        globalMembers.push(updatedBasic);
    }
    localStorage.setItem('church_global_members', JSON.stringify(globalMembers));

    const detailsMap = loadMemberDetailsMap();
    if (prevName && prevName !== name && detailsMap[prevName]) {
        delete detailsMap[prevName];
    }
    detailsMap[name] = {
        phone: document.getElementById('detailMemberPhone')?.value.trim() || '',
        birth: document.getElementById('detailMemberBirth')?.value || '',
        regDate: document.getElementById('detailMemberRegDate')?.value || '',
        baptism: document.getElementById('detailMemberBaptism')?.value || '',
        address: document.getElementById('detailMemberAddress')?.value.trim() || '',
        memo: document.getElementById('detailMemberMemo')?.value.trim() || ''
    };
    saveMemberDetailsMap(detailsMap);

    renderRegistry();
    closeMemberDetailModal();
    showMsg('저장 완료', `'${name}' 성도의 명부 및 상세 인적사항이 저장되었습니다.`);
}

function toggleAllRegistry(checked) {
    document.querySelectorAll('.reg-row-check').forEach(cb => {
        cb.checked = checked;
    });
}

function deleteSelectedRegistry() {
    saveRegistry(true);
    const rows = document.querySelectorAll('.registry-row');
    const targetsToRemove = [];

    rows.forEach(row => {
        const cb = row.querySelector('.reg-row-check');
        if (cb && cb.checked) {
            targetsToRemove.push({
                name: row.querySelector('.reg-name')?.value.trim() || '',
                role: row.querySelector('.reg-role')?.value.trim() || '',
                group: row.querySelector('.reg-group')?.value.trim() || ''
            });
        }
    });

    if (targetsToRemove.length === 0) return showMsg('알림', '삭제할 성도를 선택해주세요.');
    if (!confirm(`선택한 ${targetsToRemove.length}명의 성도를 명부에서 삭제하시겠습니까?`)) return;

    const detailsMap = loadMemberDetailsMap();
    const usedIndices = new Set();
    globalMembers = globalMembers.filter(m => {
        const matchIdx = targetsToRemove.findIndex((t, tIdx) =>
            !usedIndices.has(tIdx) && t.name === m.name && t.role === m.role && t.group === m.group
        );
        if (matchIdx !== -1) {
            usedIndices.add(matchIdx);
            if (m.name && !globalMembers.some(other => other !== m && other.name === m.name)) {
                delete detailsMap[m.name];
            }
            return false;
        }
        return true;
    });

    localStorage.setItem('church_global_members', JSON.stringify(globalMembers));
    saveMemberDetailsMap(detailsMap);
    renderRegistry();
    showMsg('삭제 완료', '선택한 성도가 삭제되었습니다.');
}

function deleteAllRegistry() {
    if (globalMembers.length === 0) return;
    if (!confirm('정말 모든 성도 명부 및 인적사항을 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.')) return;

    globalMembers = [];
    localStorage.setItem('church_global_members', JSON.stringify(globalMembers));
    localStorage.removeItem(STORAGE_KEY_MEMBER_DETAILS);
    renderRegistry();
    showMsg('삭제 완료', '모든 성도 명부가 삭제되었습니다.');
}

function syncRegistryToCurrent(silent = false) {
    if (globalMembers.length === 0) return silent || showMsg('오류', '명부를 먼저 등록해주세요.');
    let added = 0, updated = 0;

    globalMembers.forEach((rawGm, idx) => {
        const gm = normalizeMemberRecord(rawGm);
        const exists = memberOfferings.find(mo => mo.name === gm.name);
        if (exists) {
            if (!exists.listNo) exists.listNo = idx + 1;
            if (exists.role !== gm.role || exists.group !== gm.group) {
                exists.role = gm.role;
                exists.group = gm.group;
                updated++;
            }
        } else {
            let maxNo = memberOfferings.reduce((max, m) => Math.max(max, m.listNo || 0), 0);
            memberOfferings.push({
                listNo: maxNo + 1,
                name: gm.name,
                group: gm.group,
                role: gm.role,
                memo: '',
                isMale: false,
                isFemale: false,
                isFace: false,
                isNonFace: false,
                isOnline: false,
                onlineByType: {}
            });
            added++;
        }
    });

    memberOfferings.sort((a, b) => (a.listNo || 0) - (b.listNo || 0));

    if (added > 0 || updated > 0) {
        if (typeof renderMemberRows === 'function') renderMemberRows();
        if (typeof calculateTotals === 'function') calculateTotals();
        if (!silent) showMsg('명단 수동 동기화', `${added}명 추가, ${updated}명 정보 갱신 완료`);
    } else {
        if (typeof renderMemberRows === 'function') renderMemberRows();
        if (!silent) showMsg('동기화 됨', '이미 명단과 100% 동일합니다.');
    }
}

function handleExcelUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();

    reader.onload = (e) => {
        try {
            const workbook = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
            const sheetName = workbook.SheetNames[0];
            const json = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1 });

            let count = 0;
            globalMembers = [];

            json.forEach((row, rowIndex) => {
                if (!row || row.length === 0) return;

                let colA = String(row[0] || '').trim();
                let colB = String(row[1] || '').trim();
                let colC = String(row[2] || '').trim();
                let colD = String(row[3] || '').trim();

                if (rowIndex === 0 && (colA.includes('이름') || colA.includes('성명') || colA === 'A' || colA.includes('순번') || colA.includes('이 름'))) return;

                let nameVal = colA;
                let groupVal = colB;
                let genderVal = colC;
                let roleVal = colD;

                if (!isNaN(parseInt(colA, 10)) && colB !== '') {
                    nameVal = colB;
                    groupVal = colC;
                    genderVal = colD;
                    roleVal = String(row[4] || '').trim();
                }

                if (groupVal === '남' || groupVal === '여') {
                    const tmpGender = groupVal;
                    groupVal = roleVal;
                    roleVal = genderVal;
                    genderVal = tmpGender;
                }

                if (nameVal && nameVal !== '') {
                    let finalGender = '';
                    if (genderVal.includes('남')) finalGender = '남';
                    else if (genderVal.includes('여')) finalGender = '여';

                    let finalRole = roleVal;
                    if (!finalRole) {
                        finalRole = isMinisterRole(groupVal, nameVal) ? '사역자' : '성도';
                    }

                    const finalGroup = resolveMemberGroup(groupVal, finalRole, nameVal);
                    if (finalGroup && !memberGroups.includes(finalGroup)) {
                        memberGroups.push(finalGroup);
                    }

                    globalMembers.push({
                        name: nameVal,
                        gender: finalGender,
                        role: finalRole,
                        group: finalGroup
                    });
                    count++;
                }
            });

            saveMemberGroupsToStorage();
            renderGroupFilterOptions();
            localStorage.setItem('church_global_members', JSON.stringify(globalMembers));
            renderRegistry();
            event.target.value = '';
            showMsg('완료', `${count}명의 성도가 추가되었습니다.\n목사·전도사 등 사역자는 [사역자] 소속으로 기본 지정되었습니다.`);
        } catch (error) {
            console.error(error);
            showMsg('실패', '엑셀 파일을 읽을 수 없습니다.\nA열: 성명, B열: 소속, C열: 성별, D열: 직분 형식인지 확인해 주세요.');
        }
    };
    reader.readAsArrayBuffer(file);
}

async function downloadRegistryTemplate() {
    try {
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet('성도명부업로드양식');

        worksheet.addRow(['성명', '소속', '성별', '직분']);
        worksheet.addRow(['홍길동', '사역자', '남', '담임목사']);
        worksheet.addRow(['김전도', '사역자', '여', '전도사']);
        worksheet.addRow(['이집사', '장년부(남자)', '남', '안수집사']);
        worksheet.addRow(['박권사', '여전도회', '여', '권사']);
        worksheet.addRow(['최성도', '청년부', '', '성도']);

        const headRow = worksheet.getRow(1);
        headRow.font = { bold: true, name: '맑은 고딕', size: 11 };
        headRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
        headRow.alignment = { vertical: 'middle', horizontal: 'center' };

        worksheet.getColumn(1).width = 15;
        worksheet.getColumn(2).width = 18;
        worksheet.getColumn(3).width = 12;
        worksheet.getColumn(4).width = 15;

        for (let rowNum = 2; rowNum <= 6; rowNum++) {
            worksheet.getRow(rowNum).eachCell(cell => {
                cell.alignment = { vertical: 'middle', horizontal: 'center' };
                cell.font = { name: '맑은 고딕', size: 11 };
            });
        }

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const cName = typeof getChurchName === 'function' ? getChurchName() : '우리교회';
        saveAs(blob, `${cName}_성도명부_업로드양식.xlsx`);

        showMsg('다운로드 완료', '작성용 엑셀 양식이 다운로드되었습니다.\n예시를 참고해 작성 후 업로드해주세요.');
    } catch (e) {
        console.error(e);
        showMsg('오류', '엑셀 양식 다운로드 중 문제가 발생했습니다.');
    }
}

// ==========================================
// 2. 비밀번호 AES-GCM 암호화 백업(.json) 및 항목 점검 기반 스마트 엑셀 복원
// ==========================================
async function deriveAesKeyFromPassword(password, saltBytes) {
    const enc = new TextEncoder();
    const keyMaterial = await window.crypto.subtle.importKey(
        'raw',
        enc.encode(password),
        { name: 'PBKDF2' },
        false,
        ['deriveKey']
    );
    return window.crypto.subtle.deriveKey(
        {
            name: 'PBKDF2',
            salt: saltBytes,
            iterations: 100000,
            hash: 'SHA-256'
        },
        keyMaterial,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
    );
}

function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
        bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin);
}

function base64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
}

async function exportAllData() {
    const allData = {};
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('church_') && key !== 'church_pre_excel_restore_snapshot') {
            allData[key] = localStorage.getItem(key);
        }
    }
    if (Object.keys(allData).length === 0) return showMsg('오류', '데이터가 없습니다.');

    const todayStr = typeof getLocalDateString === 'function' ? getLocalDateString() : new Date().toISOString().split('T')[0];
    const plainJson = JSON.stringify(allData);

    const useEncrypt = confirm('백업 파일을 비밀번호로 암호화하여 저장하시겠습니까?\n(외부 분석으로부터 성도 및 헌금 정보를 보호하려면 [확인]을 누르세요.)');
    let outputText = plainJson;

    if (useEncrypt) {
        if (!window.crypto || !window.crypto.subtle) {
            return showMsg('암호화 미지원', '현재 실행 환경에서는 브라우저 암호화 기능을 지원하지 않아 백업을 중단했습니다.');
        }
        const pw = prompt('백업 파일 암호화 비밀번호를 입력해 주세요.\n(복원 시 필요하므로 꼭 기억해 주세요.)');
        if (!pw || !pw.trim()) {
            return showMsg('취소됨', '비밀번호가 입력되지 않아 백업 저장을 취소했습니다.');
        }

        try {
            const salt = window.crypto.getRandomValues(new Uint8Array(16));
            const iv = window.crypto.getRandomValues(new Uint8Array(12));
            const key = await deriveAesKeyFromPassword(pw.trim(), salt);
            const cipherBuffer = await window.crypto.subtle.encrypt(
                { name: 'AES-GCM', iv },
                key,
                new TextEncoder().encode(plainJson)
            );

            outputText = JSON.stringify({
                encrypted: true,
                alg: 'AES-GCM-PBKDF2',
                createdAt: new Date().toISOString(),
                salt: bytesToBase64(salt),
                iv: bytesToBase64(iv),
                payload: bytesToBase64(new Uint8Array(cipherBuffer))
            });
        } catch (encErr) {
            console.error('백업 암호화 실패:', encErr);
            return showMsg('오류', '백업 파일 암호화 중 문제가 발생했습니다.');
        }
    }

    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([outputText], { type: 'application/json' }));
    a.download = `교회헌금백업_${todayStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

function normalizeRestoredOfferingPayload(rawVal) {
    if (typeof rawVal !== 'string') return rawVal;
    try {
        const parsed = JSON.parse(rawVal);
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.members)) {
            return rawVal;
        }

        const activeTypes = (Array.isArray(offeringTypes) && offeringTypes.length > 0)
            ? offeringTypes
            : [
                { id: 'sunday', name: '주정' },
                { id: 'tithing', name: '십일조' },
                { id: 'thanks', name: '감사헌금' },
                { id: 'serving', name: '섬김헌금' },
                { id: 'mission', name: '선교헌금' },
                { id: 'building', name: '건축헌금' },
                { id: 'thousand', name: '일천번제' },
                { id: 'special', name: '특별헌금' },
                { id: 'womens', name: '여전도헌금' }
            ];

        parsed.members = parsed.members.map((m, idx) => {
            const member = Object.assign({}, m);
            member.listNo = member.listNo || (idx + 1);
            member.name = String(member.name || '').trim();
            member.group = member.group || '성도';
            member.role = member.role || '';
            member.memo = member.memo || '';
            member.isMale = Boolean(member.isMale);
            member.isFemale = Boolean(member.isFemale);
            member.isFace = Boolean(member.isFace);
            member.isNonFace = Boolean(member.isNonFace);

            const memoOnline = member.memo.includes('온라인') || member.memo.includes('이체') || member.memo.includes('계좌');
            const rowOnline = Boolean(member.isOnline) || memoOnline;
            member.isOnline = rowOnline;

            const existingMap = (member.onlineByType && typeof member.onlineByType === 'object')
                ? Object.assign({}, member.onlineByType)
                : {};

            activeTypes.forEach(ot => {
                const rawAmt = member[ot.id];
                const numAmt = parseInt(rawAmt, 10) || 0;
                member[ot.id] = numAmt > 0 ? numAmt : '';
                if (typeof existingMap[ot.id] !== 'boolean') {
                    existingMap[ot.id] = numAmt > 0 ? rowOnline : false;
                }
            });

            member.onlineByType = existingMap;
            return member;
        });

        return JSON.stringify(parsed);
    } catch (e) {
        return rawVal;
    }
}

function importAllData(event) {
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            let parsed = JSON.parse(e.target.result);

            if (parsed && typeof parsed === 'object' && parsed.encrypted === true) {
                if (!window.crypto || !window.crypto.subtle) {
                    return showMsg('복호화 불가', '현재 실행 환경에서는 암호화된 백업 파일을 열 수 없습니다.');
                }
                const pw = prompt('암호화된 백업 파일입니다. 비밀번호를 입력해 주세요.');
                if (!pw || !pw.trim()) {
                    return showMsg('취소됨', '비밀번호가 입력되지 않아 복원을 취소했습니다.');
                }

                try {
                    const salt = base64ToBytes(parsed.salt);
                    const iv = base64ToBytes(parsed.iv);
                    const cipherBytes = base64ToBytes(parsed.payload);
                    const key = await deriveAesKeyFromPassword(pw.trim(), salt);
                    const plainBuffer = await window.crypto.subtle.decrypt(
                        { name: 'AES-GCM', iv },
                        key,
                        cipherBytes
                    );
                    parsed = JSON.parse(new TextDecoder().decode(plainBuffer));
                } catch (decErr) {
                    console.error('복호화 실패:', decErr);
                    return showMsg('복호화 실패', '비밀번호가 일치하지 않거나 손상된 암호화 백업 파일입니다.');
                }
            }

            const data = (parsed && typeof parsed === 'object' && parsed.data && typeof parsed.data === 'object')
                ? parsed.data
                : parsed;

            if (!data || typeof data !== 'object') {
                return showMsg('실패', '올바른 백업(.json) 파일이 아닙니다.');
            }

            try {
                localStorage.removeItem('church_pre_excel_restore_snapshot');
            } catch (_) {}

            if (typeof savePreRestoreSafetySnapshot === 'function') {
                savePreRestoreSafetySnapshot();
            }

            let restoredCount = 0;
            let skippedEmptyCount = 0;

            for (const key in data) {
                if (!Object.prototype.hasOwnProperty.call(data, key) || !key.startsWith('church_')) continue;
                if (key === 'church_pre_excel_restore_snapshot') continue;

                let val = data[key];
                if (typeof val !== 'string') {
                    val = JSON.stringify(val);
                }

                if (/^church_offering_\d{4}-\d{2}-\d{2}_.*$/.test(key)) {
                    try {
                        const obj = JSON.parse(val);
                        if (!obj || !Array.isArray(obj.members) || obj.members.length === 0) {
                            skippedEmptyCount++;
                            continue;
                        }
                    } catch (err) {}
                    val = normalizeRestoredOfferingPayload(val);
                }

                try {
                    localStorage.setItem(key, val);
                    restoredCount++;
                } catch (quotaErr) {
                    console.error('저장 용량 초과:', key, quotaErr);
                    return showMsg(
                        '저장 공간 부족',
                        `브라우저 저장소(localStorage) 용량이 가득 차서 일부 데이터가 저장되지 않았습니다. (복원된 항목: ${restoredCount}건)\n불필요한 이전 기록을 정리한 뒤 다시 시도해 주세요.`
                    );
                }
            }

            if (restoredCount === 0) {
                return showMsg('알림', '복원할 유효한 데이터가 없습니다.');
            }

            showMsg(
                '복원 완료',
                `총 ${restoredCount}건의 데이터를 복원했습니다.${skippedEmptyCount > 0 ? ` (빈 기록 ${skippedEmptyCount}건 제외)` : ''}\n잠시 후 새로고침 됩니다.`
            );
            setTimeout(() => window.location.reload(), 1300);
        } catch (err) {
            console.error(err);
            showMsg('실패', '올바른 백업(.json) 파일이 아닙니다.');
        }
    };
    if (event.target.files[0]) reader.readAsText(event.target.files[0]);
    event.target.value = '';
}

const EXCEL_FIELD_ALIASES = {
    name: ['성명', '이름', '성도명', '헌금자', '납부자', '성도'],
    group: ['소속', '구역', '속회', '목장', '부서', '기관', '그룹'],
    role: ['직분', '직책'],
    worshipType: ['예배구분', '예배순서', '예배', '예배명'],
    male: ['남자', '남', '남성', '남출석'],
    female: ['여자', '여', '여성', '여출석'],
    face: ['주일', '대면', '현장', '본당', '출석'],
    nonFace: ['비대면', '온라인출석', '영상'],
    cash: ['현금', '현금합계', '현금액'],
    online: ['온라인', '이체', '계좌이체', '온라인합계', '무통장'],
    memo: ['메모', '비고', '적요', '참고'],
    offeringTypeCol: ['헌금종류', '헌금항목', '항목', '헌금구분'],
    offeringAmountCol: ['금액', '헌금액', '납부액', '헌금금액']
};

const EXCEL_IGNORED_HEADERS = ['순번', '번호', 'no', 'no.', '소계', '합계', '총계', '헌금총합', '계'];

const OFFERING_NAME_ALIASES = {
    '주정헌금': '주정',
    '주일헌금': '주정',
    '주일': '주정',
    '십일조헌금': '십일조',
    '감사': '감사헌금',
    '주일감사': '감사헌금',
    '선교': '선교헌금',
    '건축': '건축헌금',
    '구제': '섬김헌금',
    '구제헌금': '섬김헌금',
    '절기': '특별헌금',
    '절기헌금': '특별헌금'
};

let pendingExcelRestoreInspection = null;

function normalizeHeaderToken(str) {
    return String(str || '').trim().replace(/\s+/g, '').toLowerCase();
}

function normalizeExcelDateValue(rawVal) {
    if (rawVal === null || rawVal === undefined || rawVal === '') return '';

    if (typeof rawVal === 'number' && Number.isFinite(rawVal) && rawVal > 20000) {
        const utcDays = Math.floor(rawVal - 25569);
        const dt = new Date(utcDays * 86400 * 1000);
        if (!Number.isNaN(dt.getTime())) {
            return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
        }
    }

    const str = String(rawVal).trim();
    const ymd8 = str.match(/^(\d{4})(\d{2})(\d{2})(?:[_-]\d+)?$/);
    if (ymd8) return `${ymd8[1]}-${ymd8[2]}-${ymd8[3]}`;

    const korMatch = str.match(/(\d{2,4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일?/);
    if (korMatch) {
        const y = korMatch[1].length === 2 ? `20${korMatch[1]}` : korMatch[1];
        return `${y}-${String(korMatch[2]).padStart(2, '0')}-${String(korMatch[3]).padStart(2, '0')}`;
    }

    const isoMatch = str.match(/(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})/);
    if (isoMatch) {
        return `${isoMatch[1]}-${String(isoMatch[2]).padStart(2, '0')}-${String(isoMatch[3]).padStart(2, '0')}`;
    }

    return '';
}

function extractDateFromSheetNameOrText(sheetName, rows) {
    const fromName = normalizeExcelDateValue(sheetName);
    if (fromName) return fromName;

    for (let r = 0; r < Math.min(8, rows.length); r++) {
        const cells = rows[r] || [];
        for (const c of cells) {
            const parsed = normalizeExcelDateValue(c);
            if (parsed) return parsed;
        }
        const joined = cells.map(v => String(v || '')).join(' ');
        const parsedLine = normalizeExcelDateValue(joined);
        if (parsedLine) return parsedLine;
    }
    return '';
}

function resolveWorshipTypeLabel(rawLabel) {
    const clean = String(rawLabel || '').trim();
    if (!clean) return '';
    const matched = worshipTypes.find(wt => normalizeHeaderLabel(wt) === normalizeHeaderLabel(clean));
    return matched || clean;
}

function detectWorshipTypeFromSheet(sheetName, rows) {
    const cleanSheet = String(sheetName || '').trim();
    for (const wt of worshipTypes) {
        if (cleanSheet.includes(wt)) return wt;
    }

    for (let r = 0; r < Math.min(8, rows.length); r++) {
        const cells = rows[r] || [];
        const line = cells.map(v => String(v || '').trim()).filter(Boolean).join(' ');
        if (!line) continue;

        for (const wt of worshipTypes) {
            if (line.includes(wt)) return wt;
        }

        const dotSplit = line.split('·');
        if (dotSplit.length >= 2) {
            const candidate = dotSplit[dotSplit.length - 1].trim();
            if (candidate && candidate.length <= 30 && !['재정부', '담임목사'].includes(candidate)) {
                return resolveWorshipTypeLabel(candidate);
            }
        }

        const labelMatch = line.match(/(?:예배\s*구분|예배\s*순서|예배명)\s*[:：]\s*([가-힣a-zA-Z0-9\s()_-]{2,30})/);
        if (labelMatch) {
            return resolveWorshipTypeLabel(labelMatch[1].trim());
        }
    }

    const sheetTail = cleanSheet
        .replace(/^\d{4}[-./]?\d{2}[-./]?\d{2}(?:[_-]\d+)?\s*/, '')
        .replace(/^\d{2}년\s*\d{1,2}월\s*\d{1,2}일?\s*/, '')
        .replace(/[()]/g, '')
        .trim();
    if (sheetTail && /(예배|기도회|집회|성회|부흥회)/.test(sheetTail)) {
        return resolveWorshipTypeLabel(sheetTail);
    }

    return worshipTypes[0] || '주일 2부 예배';
}

function parseNumericAmount(rawVal, warnings, contextLabel) {
    if (rawVal === null || rawVal === undefined || String(rawVal).trim() === '') return 0;
    if (typeof rawVal === 'number') {
        if (!Number.isFinite(rawVal)) return 0;
        if (rawVal < 0) {
            warnings.push(`${contextLabel}: 음수 금액(${rawVal})이 감지되어 0원으로 처리했습니다.`);
            return 0;
        }
        return Math.round(rawVal);
    }
    const cleaned = String(rawVal).replace(/[,원₩\s]/g, '');
    if (!cleaned || cleaned === '-') return 0;
    if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
        warnings.push(`${contextLabel}: 숫자가 아닌 값('${rawVal}')이 감지되어 0원으로 처리했습니다.`);
        return 0;
    }
    const num = Math.round(Number(cleaned));
    if (num < 0) {
        warnings.push(`${contextLabel}: 음수 금액(${num})이 감지되어 0원으로 처리했습니다.`);
        return 0;
    }
    return num;
}

function parseAttendanceFlag(rawVal) {
    if (rawVal === null || rawVal === undefined) return false;
    if (typeof rawVal === 'number') return rawVal === 1 || rawVal > 0;
    const s = String(rawVal).trim().toUpperCase();
    return ['1', 'O', 'Y', 'YES', 'V', '✔', '✓', '출석', 'TRUE'].includes(s);
}

function resolveInitialColumnTarget(rawHeader) {
    const norm = normalizeHeaderToken(rawHeader);
    if (!norm) return { target: 'ignore', status: 'ignored', label: '빈 열 (제외)' };

    if (EXCEL_IGNORED_HEADERS.includes(norm)) {
        return { target: 'ignore', status: 'ignored', label: '집계/순번 열 (자동 제외)' };
    }

    for (const [fieldKey, aliases] of Object.entries(EXCEL_FIELD_ALIASES)) {
        if (aliases.some(a => normalizeHeaderToken(a) === norm)) {
            return { target: `field:${fieldKey}`, status: 'matched', label: '기본 필드 일치' };
        }
    }

    const exactOffering = offeringTypes.find(ot => normalizeHeaderToken(ot.name) === norm);
    if (exactOffering) {
        return { target: `offering:${exactOffering.id}`, status: 'matched', label: '헌금 항목 일치' };
    }

    const aliasTargetName = OFFERING_NAME_ALIASES[String(rawHeader || '').trim()] || OFFERING_NAME_ALIASES[norm];
    if (aliasTargetName) {
        const aliasedOffering = offeringTypes.find(ot => normalizeHeaderToken(ot.name) === normalizeHeaderToken(aliasTargetName));
        if (aliasedOffering) {
            return { target: `offering:${aliasedOffering.id}`, status: 'aliased', label: `유사어 자동 연결 (${aliasedOffering.name})` };
        }
    }

    const fuzzyOffering = offeringTypes.find(ot => {
        const otNorm = normalizeHeaderToken(ot.name);
        return otNorm.length >= 2 && (norm.includes(otNorm) || otNorm.includes(norm));
    });
    if (fuzzyOffering) {
        return { target: `offering:${fuzzyOffering.id}`, status: 'aliased', label: `유사 항목 연결 (${fuzzyOffering.name})` };
    }

    return {
        target: `new_offering:${String(rawHeader || '').trim()}`,
        status: 'unmapped',
        label: '미등록 항목 (자동 추가 예정)'
    };
}

async function downloadRestoreExcelTemplate() {
    try {
        const churchName = typeof getChurchName === 'function' ? getChurchName() : '우리교회';
        const workbook = new ExcelJS.Workbook();
        workbook.creator = churchName;
        workbook.created = new Date();

        const today = new Date();
        const ymd = `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;

        const activeOfferings = (Array.isArray(offeringTypes) && offeringTypes.length > 0)
            ? offeringTypes
            : [{ id: 'sunday', name: '주정' }, { id: 'tithing', name: '십일조' }, { id: 'thanks', name: '감사헌금' }];

        const defaultWorship1 = worshipTypes[0] || '주일 1부 예배';
        const defaultWorship2 = worshipTypes[1] || worshipTypes[0] || '주일 2부 예배';

        const headers = [
            '예배구분', '성명', '남자', '여자', '주일', '비대면',
            ...activeOfferings.map(ot => ot.name),
            '현금', '온라인', '메모'
        ];

        const sheet1 = workbook.addWorksheet(`${ymd}_01`);
        sheet1.addRow(headers);

        const sampleRow1 = new Array(headers.length).fill('');
        sampleRow1[0] = defaultWorship1;
        sampleRow1[1] = '홍길동';
        sampleRow1[2] = 1;
        sampleRow1[6] = 20000;
        sampleRow1[headers.length - 3] = 20000;
        sampleRow1[headers.length - 1] = '1부 예배 예시 행';
        sheet1.addRow(sampleRow1);

        const sheet2 = workbook.addWorksheet(`${ymd}_02`);
        sheet2.addRow(headers);

        const sampleRow2 = new Array(headers.length).fill('');
        sampleRow2[0] = defaultWorship2;
        sampleRow2[1] = '김영희';
        sampleRow2[3] = 1;
        sampleRow2[activeOfferings.length > 1 ? 7 : 6] = 100000;
        sampleRow2[headers.length - 2] = 100000;
        sampleRow2[headers.length - 1] = '2부 예배 온라인 예시';
        sheet2.addRow(sampleRow2);

        [sheet1, sheet2].forEach(sheet => {
            const headRow = sheet.getRow(1);
            headRow.height = 24;
            headRow.font = { name: '맑은 고딕', size: 10, bold: true };
            headRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
            headRow.alignment = { vertical: 'middle', horizontal: 'center' };

            sheet.columns.forEach((col, idx) => {
                if (idx === 0) col.width = 18;
                else if (idx === 1) col.width = 14;
                else if (idx >= 2 && idx <= 5) col.width = 8;
                else if (idx === headers.length - 1) col.width = 22;
                else col.width = 13;
            });

            const dataRow = sheet.getRow(2);
            dataRow.font = { name: '맑은 고딕', size: 10 };
            for (let c = 7; c <= headers.length - 2; c++) {
                dataRow.getCell(c).numFmt = '#,##0';
            }
        });

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });
        saveAs(blob, `${churchName}_헌금정산_복구템플릿.xlsx`);
        showMsg(
            '복구 템플릿 다운로드 완료',
            '예배구분 열과 현재 설정된 기본 헌금 항목이 반영된 복구 템플릿이 다운로드되었습니다.\n같은 날짜의 예배라도 시트(YYYYMMDD_01, _02 등)를 나누고 각 행의 예배구분을 지정해 업로드해 주세요.'
        );
    } catch (e) {
        console.error(e);
        showMsg('오류', '복구 템플릿 생성 중 문제가 발생했습니다.');
    }
}

function savePreRestoreSafetySnapshot() {
    try {
        localStorage.removeItem('church_pre_excel_restore_snapshot');
        const snap = {};
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith('church_') && k !== 'church_offering_backup') {
                snap[k] = localStorage.getItem(k);
            }
        }
        localStorage.setItem('church_pre_excel_restore_snapshot', JSON.stringify({
            savedAt: new Date().toISOString(),
            data: snap
        }));
    } catch (e) {
        try {
            localStorage.removeItem('church_pre_excel_restore_snapshot');
        } catch (_) {}
        console.warn('복구 전 스냅샷 저장 공간 부족으로 건너뜀:', e);
    }
}

function restorePreExcelSnapshot() {
    const raw = localStorage.getItem('church_pre_excel_restore_snapshot');
    if (!raw) return showMsg('알림', '되돌릴 엑셀 복구 전 스냅샷이 없습니다.');
    if (!confirm('엑셀 복구 직전 상태로 되돌리시겠습니까? 화면이 새로고침 됩니다.')) return;
    try {
        const parsed = JSON.parse(raw);
        const snap = parsed.data || {};
        const toRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.startsWith('church_') && k !== 'church_pre_excel_restore_snapshot') {
                toRemove.push(k);
            }
        }
        toRemove.forEach(k => localStorage.removeItem(k));
        Object.entries(snap).forEach(([k, v]) => localStorage.setItem(k, v));
        showMsg('복구 완료', '엑셀 복구 이전 상태로 되돌렸습니다.');
        setTimeout(() => window.location.reload(), 1000);
    } catch (e) {
        showMsg('오류', '스냅샷 복원 중 오류가 발생했습니다.');
    }
}

function collectAutoAddedOfferingNames(columnMappings, evaluatedSheets) {
    const addedSet = new Set();

    (columnMappings || []).forEach(cm => {
        if (cm.target && cm.target.startsWith('new_offering:')) {
            const name = cm.target.slice('new_offering:'.length).trim();
            if (name && !offeringTypes.some(ot => normalizeHeaderToken(ot.name) === normalizeHeaderToken(name))) {
                addedSet.add(name);
            }
        }
    });

    (evaluatedSheets || []).filter(s => s.include).forEach(sheet => {
        Object.values(sheet.bucketsByWorship || {}).forEach(bucket => {
            (bucket.members || []).forEach(m => {
                (m._mappedOfferings || []).forEach(ov => {
                    if (ov.target && ov.target.startsWith('new_offering:')) {
                        const name = (ov.rawName || ov.target.slice('new_offering:'.length)).trim();
                        if (name && !offeringTypes.some(ot => normalizeHeaderToken(ot.name) === normalizeHeaderToken(name))) {
                            addedSet.add(name);
                        }
                    }
                });
            });
        });
    });

    return Array.from(addedSet);
}

function collectAutoAddedWorshipNames(evaluatedSheets) {
    const addedSet = new Set();
    (evaluatedSheets || []).filter(s => s.include).forEach(sheet => {
        Object.keys(sheet.bucketsByWorship || {}).forEach(wName => {
            const clean = String(wName || '').trim();
            if (clean && !worshipTypes.some(wt => normalizeHeaderLabel(wt) === normalizeHeaderLabel(clean))) {
                addedSet.add(clean);
            }
        });
    });
    return Array.from(addedSet);
}

async function handleExcelRestoreUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const progressEl = document.getElementById('excelRestoreProgressText');

    try {
        if (progressEl) progressEl.innerText = '엑셀 시트 및 항목 구조를 점검하는 중입니다...';
        const buf = await file.arrayBuffer();
        const workbook = XLSX.read(new Uint8Array(buf), { type: 'array' });

        const rawSheets = [];
        const uniqueHeaderMap = new Map();

        workbook.SheetNames.forEach(sheetName => {
            const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1 });
            if (!rows || rows.length <= 1) return;

            const isSummarySheet = /종합|요약|통계|집계/.test(sheetName);

            let headerRowIdx = -1;
            let bestScore = 0;
            for (let r = 0; r < Math.min(15, rows.length); r++) {
                const cells = (rows[r] || []).map(c => String(c || '').trim());
                let score = 0;
                cells.forEach(c => {
                    const norm = normalizeHeaderToken(c);
                    if (!norm) return;
                    if (EXCEL_FIELD_ALIASES.name.some(a => normalizeHeaderToken(a) === norm)) score += 5;
                    if (offeringTypes.some(ot => normalizeHeaderToken(ot.name) === norm)) score += 3;
                    if (Object.values(EXCEL_FIELD_ALIASES).flat().some(a => normalizeHeaderToken(a) === norm)) score += 2;
                });
                if (score > bestScore && score >= 5) {
                    bestScore = score;
                    headerRowIdx = r;
                }
            }

            if (headerRowIdx === -1) return;

            const headers = rows[headerRowIdx].map(h => String(h || '').trim());
            const bodyRows = rows.slice(headerRowIdx + 1);
            const detectedDate = extractDateFromSheetNameOrText(sheetName, rows);
            const detectedWorship = detectWorshipTypeFromSheet(sheetName, rows);

            headers.forEach((h, colIdx) => {
                if (!h) return;
                if (!uniqueHeaderMap.has(h)) {
                    let sampleVal = '';
                    for (let r = 0; r < Math.min(10, bodyRows.length); r++) {
                        const v = bodyRows[r]?.[colIdx];
                        if (v !== null && v !== undefined && String(v).trim() !== '') {
                            sampleVal = String(v).trim();
                            break;
                        }
                    }
                    const resolved = resolveInitialColumnTarget(h);
                    uniqueHeaderMap.set(h, {
                        rawHeader: h,
                        sampleVal,
                        target: resolved.target,
                        status: resolved.status,
                        statusLabel: resolved.label
                    });
                }
            });

            rawSheets.push({
                sheetName,
                include: !isSummarySheet && Boolean(detectedDate),
                date: detectedDate,
                worshipType: detectedWorship,
                headerRowIdx,
                headers,
                bodyRows,
                isSummarySheet
            });
        });

        if (rawSheets.length === 0) {
            if (progressEl) progressEl.innerText = '';
            return showMsg('점검 결과', '인식 가능한 헌금 정산 표(성명/이름 헤더가 포함된 시트)를 찾지 못했습니다.');
        }

        const defaultMode = document.getElementById('excelRestoreConflictMode')?.value || 'merge';
        const previewModeEl = document.getElementById('excelRestorePreviewConflictMode');
        if (previewModeEl) previewModeEl.value = defaultMode;

        pendingExcelRestoreInspection = {
            fileName: file.name,
            columnMappings: Array.from(uniqueHeaderMap.values()),
            sheets: rawSheets,
            evaluatedSheets: []
        };

        recalculateExcelRestoreInspection();

        const previewModal = document.getElementById('excelRestorePreviewModal');
        if (previewModal) {
            renderExcelRestorePreviewModal();
            previewModal.classList.remove('hidden');
            if (progressEl) progressEl.innerText = '';
        } else {
            confirmApplyExcelRestore();
        }
    } catch (err) {
        console.error(err);
        if (progressEl) progressEl.innerText = '';
        showMsg('점검 오류', '엑셀 파일을 분석하는 중 오류가 발생했습니다.');
    } finally {
        event.target.value = '';
    }
}

function recalculateExcelRestoreInspection() {
    if (!pendingExcelRestoreInspection) return;
    const { columnMappings, sheets } = pendingExcelRestoreInspection;
    const mappingByHeader = {};
    columnMappings.forEach(cm => {
        mappingByHeader[cm.rawHeader] = cm.target;
    });

    pendingExcelRestoreInspection.evaluatedSheets = sheets.map(sheet => {
        const warnings = [];
        const bucketsByWorship = {};
        const sheetWorshipSet = new Set();
        let memberCount = 0;
        let cashTotal = 0;
        let onlineTotal = 0;
        let skippedEmptyRows = 0;

        if (!sheet.date) {
            warnings.push(`[${sheet.sheetName}] 날짜를 자동 인식하지 못했습니다. 위 표에서 날짜를 직접 입력해 주세요.`);
        }

        const verticalTypeColIdx = sheet.headers.findIndex(h => mappingByHeader[h] === 'field:offeringTypeCol');
        const verticalAmtColIdx = sheet.headers.findIndex(h => mappingByHeader[h] === 'field:offeringAmountCol');

        sheet.bodyRows.forEach((r, rIdx) => {
            if (!r || r.length === 0) return;
            const excelRowNum = sheet.headerRowIdx + rIdx + 2;

            let name = '';
            let group = '';
            let role = '';
            let rowWorship = '';
            let memo = '';
            let isMale = false;
            let isFemale = false;
            let isFace = false;
            let isNonFace = false;
            let explicitCash = 0;
            let explicitOnline = 0;
            let hasExplicitOnlineFlag = false;
            const offeringValues = [];

            sheet.headers.forEach((h, colIdx) => {
                const target = mappingByHeader[h];
                if (!target || target === 'ignore') return;
                const cellVal = r[colIdx];

                if (target === 'field:name') name = String(cellVal || '').trim();
                else if (target === 'field:group') group = String(cellVal || '').trim();
                else if (target === 'field:role') role = String(cellVal || '').trim();
                else if (target === 'field:worshipType') rowWorship = resolveWorshipTypeLabel(cellVal);
                else if (target === 'field:memo') memo = String(cellVal || '').trim();
                else if (target === 'field:male') isMale = isMale || parseAttendanceFlag(cellVal);
                else if (target === 'field:female') isFemale = isFemale || parseAttendanceFlag(cellVal);
                else if (target === 'field:face') isFace = isFace || parseAttendanceFlag(cellVal);
                else if (target === 'field:nonFace') isNonFace = isNonFace || parseAttendanceFlag(cellVal);
                else if (target === 'field:cash') {
                    explicitCash += parseNumericAmount(cellVal, warnings, `${sheet.sheetName} ${excelRowNum}행(현금)`);
                } else if (target === 'field:online') {
                    const strV = String(cellVal || '').trim().toUpperCase();
                    if (['O', 'Y', 'YES', '온라인', '이체', 'TRUE'].includes(strV)) {
                        hasExplicitOnlineFlag = true;
                    } else {
                        explicitOnline += parseNumericAmount(cellVal, warnings, `${sheet.sheetName} ${excelRowNum}행(온라인)`);
                    }
                } else if (target.startsWith('offering:') || target.startsWith('new_offering:')) {
                    const amt = parseNumericAmount(cellVal, warnings, `${sheet.sheetName} ${excelRowNum}행(${h})`);
                    if (amt > 0) {
                        offeringValues.push({ target, rawName: h, amount: amt });
                    }
                }
            });

            if (verticalTypeColIdx >= 0 && verticalAmtColIdx >= 0) {
                const vTypeName = String(r[verticalTypeColIdx] || '').trim();
                const vAmt = parseNumericAmount(r[verticalAmtColIdx], warnings, `${sheet.sheetName} ${excelRowNum}행(금액)`);
                if (vTypeName && vAmt > 0) {
                    const foundOt = offeringTypes.find(ot => normalizeHeaderToken(ot.name) === normalizeHeaderToken(vTypeName));
                    offeringValues.push({
                        target: foundOt ? `offering:${foundOt.id}` : `new_offering:${vTypeName}`,
                        rawName: vTypeName,
                        amount: vAmt
                    });
                }
            }

            if (!name || ['소계', '총계', '합계', '헌금총합', '현금', '온라인', '계'].includes(normalizeHeaderToken(name))) {
                return;
            }

            const rowOfferingSum = offeringValues.reduce((s, item) => s + item.amount, 0);
            if (!isMale && !isFemale && !isFace && !isNonFace && rowOfferingSum === 0) {
                skippedEmptyRows++;
                return;
            }

            const effectiveWorship = rowWorship || resolveWorshipTypeLabel(sheet.worshipType) || worshipTypes[0] || '주일 2부 예배';
            sheetWorshipSet.add(effectiveWorship);

            if (!bucketsByWorship[effectiveWorship]) {
                bucketsByWorship[effectiveWorship] = {
                    date: sheet.date,
                    worshipType: effectiveWorship,
                    committee: '',
                    members: []
                };
            }

            const isRowOnline = hasExplicitOnlineFlag
                || (explicitOnline > 0 && (explicitCash === 0 || explicitOnline >= rowOfferingSum))
                || memo.includes('온라인')
                || memo.includes('이체');
            const knownMember = globalMembers.find(m => (m.name || '').trim() === name);

            let memberObj = bucketsByWorship[effectiveWorship].members.find(m => m.name === name);
            if (!memberObj) {
                memberObj = {
                    listNo: bucketsByWorship[effectiveWorship].members.length + 1,
                    name,
                    group: resolveMemberGroup(group || knownMember?.group, role || knownMember?.role, name),
                    role: role || knownMember?.role || '',
                    memo,
                    isMale,
                    isFemale,
                    isFace,
                    isNonFace,
                    isOnline: isRowOnline,
                    onlineByType: {},
                    _mappedOfferings: []
                };
                bucketsByWorship[effectiveWorship].members.push(memberObj);
                memberCount++;
            } else {
                memberObj.isMale = memberObj.isMale || isMale;
                memberObj.isFemale = memberObj.isFemale || isFemale;
                memberObj.isFace = memberObj.isFace || isFace;
                memberObj.isNonFace = memberObj.isNonFace || isNonFace;
                if (memo) memberObj.memo = memo;
            }

            offeringValues.forEach(ov => {
                memberObj._mappedOfferings.push({ ...ov, isOnline: isRowOnline });
                if (isRowOnline) onlineTotal += ov.amount;
                else cashTotal += ov.amount;
            });
        });

        if (skippedEmptyRows > 0) {
            warnings.push(`[${sheet.sheetName}] 출석과 헌금이 모두 없는 명단 행 ${skippedEmptyRows}건은 자동 제외됩니다.`);
        }

        const displayWorship = sheetWorshipSet.size === 1
            ? Array.from(sheetWorshipSet)[0]
            : (sheetWorshipSet.size > 1 ? Array.from(sheetWorshipSet).join(', ') : (sheet.worshipType || ''));

        return {
            sheetName: sheet.sheetName,
            include: sheet.include,
            date: sheet.date,
            worshipType: sheet.worshipType,
            displayWorship,
            memberCount,
            cashTotal,
            onlineTotal,
            grandTotal: cashTotal + onlineTotal,
            warnings,
            bucketsByWorship
        };
    });
}

function buildColumnTargetOptions(currentTarget, rawHeader) {
    const standardFields = [
        { val: 'ignore', label: '🚫 제외 (가져오지 않음)' },
        { val: 'field:name', label: '👤 기본: 성명 (이름)' },
        { val: 'field:group', label: '🏠 기본: 소속' },
        { val: 'field:role', label: '📛 기본: 직분' },
        { val: 'field:worshipType', label: '🙏 기본: 예배구분 (예배순서)' },
        { val: 'field:male', label: '☑️ 출석: 남자' },
        { val: 'field:female', label: '☑️ 출석: 여자' },
        { val: 'field:face', label: '☑️ 출석: 주일(대면)' },
        { val: 'field:nonFace', label: '☑️ 출석: 비대면' },
        { val: 'field:cash', label: '💵 구분: 현금' },
        { val: 'field:online', label: '🏦 구분: 온라인' },
        { val: 'field:memo', label: '📝 기본: 메모(비고)' },
        { val: 'field:offeringTypeCol', label: '📋 세로형: 헌금 종류 열' },
        { val: 'field:offeringAmountCol', label: '🔢 세로형: 헌금 금액 열' }
    ];

    const newVal = `new_offering:${rawHeader}`;
    let html = `<optgroup label="기본 필드 및 제외">`;
    standardFields.forEach(f => {
        html += `<option value="${f.val}" ${currentTarget === f.val ? 'selected' : ''}>${f.label}</option>`;
    });
    html += `</optgroup>`;

    html += `<optgroup label="기존 헌금 항목으로 연결">`;
    offeringTypes.forEach(ot => {
        const v = `offering:${ot.id}`;
        html += `<option value="${v}" ${currentTarget === v ? 'selected' : ''}>💰 헌금: ${escapeHtml(ot.name)}</option>`;
    });
    html += `</optgroup>`;

    html += `<optgroup label="새 헌금 항목 추가">`;
    html += `<option value="${escapeHtml(newVal)}" ${currentTarget === newVal ? 'selected' : ''}>➕ 신규 헌금 항목 자동 추가 (${escapeHtml(rawHeader)})</option>`;
    html += `</optgroup>`;
    return html;
}

function renderExcelRestorePreviewModal() {
    if (!pendingExcelRestoreInspection) return;
    const { fileName, columnMappings, evaluatedSheets } = pendingExcelRestoreInspection;

    const subEl = document.getElementById('excelRestoreFileSubtitle');
    if (subEl) subEl.innerText = `대상 파일: ${fileName} (총 ${evaluatedSheets.length}개 표 시트 감지)`;

    const activeSheets = evaluatedSheets.filter(s => s.include && s.date);
    const totalMembers = activeSheets.reduce((s, x) => s + x.memberCount, 0);
    const totalCash = activeSheets.reduce((s, x) => s + x.cashTotal, 0);
    const totalOnline = activeSheets.reduce((s, x) => s + x.onlineTotal, 0);
    const totalAmount = totalCash + totalOnline;

    const cardsEl = document.getElementById('excelRestoreSummaryCards');
    if (cardsEl) {
        cardsEl.innerHTML = `
            <div class="p-3 rounded-xl bg-slate-100 dark:bg-slate-700/60">
                <div class="text-[11px] text-slate-500 dark:text-slate-400">반영 대상 시트</div>
                <div class="text-base font-black mt-0.5">${activeSheets.length} / ${evaluatedSheets.length}개</div>
            </div>
            <div class="p-3 rounded-xl bg-slate-100 dark:bg-slate-700/60">
                <div class="text-[11px] text-slate-500 dark:text-slate-400">인식된 헌금·출석 인원</div>
                <div class="text-base font-black mt-0.5">${totalMembers.toLocaleString()}명</div>
            </div>
            <div class="p-3 rounded-xl bg-slate-100 dark:bg-slate-700/60">
                <div class="text-[11px] text-slate-500 dark:text-slate-400">현금 / 온라인 합계</div>
                <div class="text-xs font-extrabold mt-1">현금 ${totalCash.toLocaleString()}원<br>온라인 ${totalOnline.toLocaleString()}원</div>
            </div>
            <div class="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800">
                <div class="text-[11px] text-indigo-600 dark:text-indigo-300">검증 총 헌금액</div>
                <div class="text-base font-black text-indigo-700 dark:text-indigo-200 mt-0.5">${totalAmount.toLocaleString()}원</div>
            </div>
        `;
    }

    const colBody = document.getElementById('excelRestoreColumnMapBody');
    if (colBody) {
        colBody.innerHTML = columnMappings.map((cm, idx) => {
            const badgeClass = cm.status === 'matched'
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                : (cm.status === 'aliased'
                    ? 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200'
                    : (cm.status === 'unmapped'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-600 dark:text-slate-200'));
            return `
                <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                    <td class="p-2.5 font-bold">${escapeHtml(cm.rawHeader)}</td>
                    <td class="p-2.5 text-slate-500 dark:text-slate-400">${escapeHtml(cm.sampleVal || '-')}</td>
                    <td class="p-2.5 text-center"><span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${badgeClass}">${escapeHtml(cm.statusLabel)}</span></td>
                    <td class="p-2.5">
                        <select onchange="updateExcelRestoreColumnMapping(${idx}, this.value)" class="w-full border border-slate-300 dark:border-slate-600 rounded-lg px-2 py-1 text-xs bg-white dark:bg-slate-800">
                            ${buildColumnTargetOptions(cm.target, cm.rawHeader)}
                        </select>
                    </td>
                </tr>
            `;
        }).join('');
    }

    const sheetBody = document.getElementById('excelRestoreSheetSummaryBody');
    if (sheetBody) {
        sheetBody.innerHTML = evaluatedSheets.map((s, idx) => `
            <tr class="${s.include ? '' : 'opacity-50'} hover:bg-slate-50 dark:hover:bg-slate-700/40">
                <td class="p-2.5 text-center">
                    <input type="checkbox" class="check-ui" style="width:16px; height:16px;" ${s.include ? 'checked' : ''} onchange="updateExcelRestoreSheetField(${idx}, 'include', this.checked)">
                </td>
                <td class="p-2.5 font-bold">${escapeHtml(s.sheetName)}</td>
                <td class="p-2.5">
                    <input type="date" value="${s.date || ''}" onchange="updateExcelRestoreSheetField(${idx}, 'date', this.value)" class="border border-slate-300 dark:border-slate-600 rounded-lg px-2 py-1 text-xs bg-white dark:bg-slate-800">
                </td>
                <td class="p-2.5">
                    <input type="text" value="${escapeHtml(s.displayWorship || s.worshipType || '')}" onchange="updateExcelRestoreSheetField(${idx}, 'worshipType', this.value)" class="border border-slate-300 dark:border-slate-600 rounded-lg px-2 py-1 text-xs bg-white dark:bg-slate-800 w-36" title="행에 예배구분 열이 없으면 이 예배구분이 적용됩니다.">
                </td>
                <td class="p-2.5 text-right">${s.memberCount}명</td>
                <td class="p-2.5 text-right">${s.cashTotal.toLocaleString()}원</td>
                <td class="p-2.5 text-right">${s.onlineTotal.toLocaleString()}원</td>
                <td class="p-2.5 text-right font-extrabold">${s.grandTotal.toLocaleString()}원</td>
                <td class="p-2.5 text-center">
                    ${!s.date
                        ? '<span class="text-rose-600 font-bold">날짜 필요</span>'
                        : (s.warnings.length > 0
                            ? `<span class="text-amber-600 font-bold">주의 ${s.warnings.length}건</span>`
                            : '<span class="text-emerald-600 font-bold">정상</span>')}
                </td>
            </tr>
        `).join('');
    }

    const autoAddedOfferingNames = collectAutoAddedOfferingNames(columnMappings, evaluatedSheets);
    const autoAddedWorshipNames = collectAutoAddedWorshipNames(evaluatedSheets);
    const notices = [];
    if (autoAddedOfferingNames.length > 0) {
        notices.push(`자동 추가될 새 헌금 항목 (${autoAddedOfferingNames.length}개): ${autoAddedOfferingNames.join(', ')}`);
    }
    if (autoAddedWorshipNames.length > 0) {
        notices.push(`자동 추가될 새 예배구분 (${autoAddedWorshipNames.length}개): ${autoAddedWorshipNames.join(', ')}`);
    }
    evaluatedSheets.filter(s => s.include).forEach(s => {
        s.warnings.forEach(w => notices.push(w));
    });

    const warnBox = document.getElementById('excelRestoreWarningsBox');
    const warnList = document.getElementById('excelRestoreWarningsList');
    if (warnBox && warnList) {
        if (notices.length > 0) {
            warnBox.classList.remove('hidden');
            warnList.innerHTML = notices.map(w => `<li>${escapeHtml(w)}</li>`).join('');
        } else {
            warnBox.classList.add('hidden');
            warnList.innerHTML = '';
        }
    }
}

function updateExcelRestoreColumnMapping(colIdx, newTarget) {
    if (!pendingExcelRestoreInspection) return;
    const item = pendingExcelRestoreInspection.columnMappings[colIdx];
    if (!item) return;
    item.target = newTarget;
    item.status = newTarget === 'ignore' ? 'ignored' : (newTarget.startsWith('new_offering:') ? 'unmapped' : 'matched');
    item.statusLabel = newTarget === 'ignore' ? '사용자 제외' : (newTarget.startsWith('new_offering:') ? '자동 추가 예정' : '사용자 지정 연결');
    recalculateExcelRestoreInspection();
    renderExcelRestorePreviewModal();
}

function updateExcelRestoreSheetField(sheetIdx, field, val) {
    if (!pendingExcelRestoreInspection) return;
    const rawSheet = pendingExcelRestoreInspection.sheets[sheetIdx];
    if (!rawSheet) return;
    rawSheet[field] = val;
    recalculateExcelRestoreInspection();
    renderExcelRestorePreviewModal();
}

function closeExcelRestorePreviewModal() {
    document.getElementById('excelRestorePreviewModal')?.classList.add('hidden');
    pendingExcelRestoreInspection = null;
}

function confirmApplyExcelRestore() {
    if (!pendingExcelRestoreInspection) return;
    const { columnMappings, evaluatedSheets } = pendingExcelRestoreInspection;
    const targetSheets = evaluatedSheets.filter(s => s.include);

    if (targetSheets.length === 0) {
        pendingExcelRestoreInspection = null;
        return showMsg('선택 확인', '반영할 시트를 1개 이상 선택해 주세요.');
    }
    const missingDateSheet = targetSheets.find(s => !s.date);
    if (missingDateSheet) {
        return showMsg('날짜 누락', `[${missingDateSheet.sheetName}] 시트의 적용 날짜를 입력해 주세요.`);
    }

    const conflictMode = document.getElementById('excelRestorePreviewConflictMode')?.value
        || document.getElementById('excelRestoreConflictMode')?.value
        || 'merge';

    savePreRestoreSafetySnapshot();

    const newOfferingIdMap = {};
    const autoAddedOfferings = [];

    function registerAutoOffering(rawName, saltIdx = 0) {
        const cleanName = String(rawName || '').trim();
        if (!cleanName) return null;
        let existingOt = offeringTypes.find(ot => normalizeHeaderToken(ot.name) === normalizeHeaderToken(cleanName));
        if (!existingOt) {
            existingOt = { id: `custom_${Date.now()}_${saltIdx}_${Math.random().toString(36).slice(2, 5)}`, name: cleanName };
            offeringTypes.push(existingOt);
            if (!autoAddedOfferings.includes(cleanName)) {
                autoAddedOfferings.push(cleanName);
            }
        }
        return existingOt.id;
    }

    columnMappings.forEach((cm, idx) => {
        if (cm.target && cm.target.startsWith('new_offering:')) {
            const newName = cm.target.slice('new_offering:'.length).trim();
            const otId = registerAutoOffering(newName, idx);
            if (otId) newOfferingIdMap[cm.target] = otId;
        }
    });

    targetSheets.forEach((sheet, sIdx) => {
        Object.values(sheet.bucketsByWorship || {}).forEach((rawBucket, bIdx) => {
            (rawBucket.members || []).forEach((m, mIdx) => {
                (m._mappedOfferings || []).forEach((ov, oIdx) => {
                    if (ov.target && ov.target.startsWith('new_offering:')) {
                        const newName = (ov.rawName || ov.target.slice('new_offering:'.length)).trim();
                        const otId = registerAutoOffering(newName, `${sIdx}_${bIdx}_${mIdx}_${oIdx}`);
                        if (otId) newOfferingIdMap[ov.target] = otId;
                    }
                });
            });
        });
    });

    const autoAddedWorships = [];
    let savedSessions = 0;
    let skippedSessions = 0;

    targetSheets.forEach(sheet => {
        Object.values(sheet.bucketsByWorship).forEach(rawBucket => {
            if (!rawBucket.members || rawBucket.members.length === 0) return;

            const rawWorshipName = String(rawBucket.worshipType || '').trim();
            if (!rawWorshipName) return;

            const existingWt = worshipTypes.find(wt => normalizeHeaderLabel(wt) === normalizeHeaderLabel(rawWorshipName));
            const worshipType = existingWt || rawWorshipName;
            if (!existingWt) {
                worshipTypes.push(worshipType);
                if (!autoAddedWorships.includes(worshipType)) {
                    autoAddedWorships.push(worshipType);
                }
            }

            const finalizedMembers = rawBucket.members.map((m, idx) => {
                const cleanMember = {
                    listNo: idx + 1,
                    name: m.name,
                    group: m.group || '성도',
                    role: m.role || '',
                    memo: m.memo || '',
                    isMale: Boolean(m.isMale),
                    isFemale: Boolean(m.isFemale),
                    isFace: Boolean(m.isFace),
                    isNonFace: Boolean(m.isNonFace),
                    isOnline: Boolean(m.isOnline),
                    onlineByType: {}
                };

                offeringTypes.forEach(ot => {
                    cleanMember[ot.id] = '';
                    cleanMember.onlineByType[ot.id] = false;
                });

                (m._mappedOfferings || []).forEach(ov => {
                    const resolvedId = ov.target.startsWith('offering:')
                        ? ov.target.slice('offering:'.length)
                        : (newOfferingIdMap[ov.target] || offeringTypes.find(ot => normalizeHeaderToken(ot.name) === normalizeHeaderToken(ov.rawName))?.id);
                    if (!resolvedId) return;
                    const prev = parseInt(cleanMember[resolvedId], 10) || 0;
                    cleanMember[resolvedId] = prev + ov.amount;
                    if (ov.isOnline) {
                        cleanMember.onlineByType[resolvedId] = true;
                        cleanMember.isOnline = true;
                    }
                });

                return cleanMember;
            });

            const storageKey = `church_offering_${sheet.date}_${worshipType}`;
            const existingRaw = localStorage.getItem(storageKey);

            if (existingRaw && conflictMode === 'skip') {
                skippedSessions++;
                return;
            }

            let finalBucket = {
                date: sheet.date,
                worshipType,
                committee: rawBucket.committee || '',
                members: finalizedMembers
            };

            if (existingRaw && conflictMode === 'merge') {
                try {
                    const existingData = JSON.parse(existingRaw);
                    const mergedMembers = Array.isArray(existingData.members) ? [...existingData.members] : [];
                    finalizedMembers.forEach(incomingM => {
                        const foundIdx = mergedMembers.findIndex(em => (em.name || '').trim() === incomingM.name);
                        if (foundIdx >= 0) {
                            const targetM = mergedMembers[foundIdx];
                            targetM.isMale = targetM.isMale || incomingM.isMale;
                            targetM.isFemale = targetM.isFemale || incomingM.isFemale;
                            targetM.isFace = targetM.isFace || incomingM.isFace;
                            targetM.isNonFace = targetM.isNonFace || incomingM.isNonFace;
                            if (incomingM.memo) targetM.memo = incomingM.memo;
                            targetM.onlineByType = Object.assign({}, targetM.onlineByType || {}, incomingM.onlineByType || {});
                            offeringTypes.forEach(ot => {
                                const addAmt = parseInt(incomingM[ot.id], 10) || 0;
                                if (addAmt > 0) {
                                    targetM[ot.id] = (parseInt(targetM[ot.id], 10) || 0) + addAmt;
                                }
                            });
                            targetM.isOnline = offeringTypes.some(ot => (parseInt(targetM[ot.id], 10) || 0) > 0 && Boolean(targetM.onlineByType[ot.id]));
                        } else {
                            mergedMembers.push(incomingM);
                        }
                    });
                    finalBucket.members = mergedMembers;
                    if (!finalBucket.committee && existingData.committee) finalBucket.committee = existingData.committee;
                } catch (e) {}
            }

            localStorage.setItem(storageKey, JSON.stringify(finalBucket));
            savedSessions++;
        });
    });

    saveWorshipTypesToStorage();
    saveOfferingTypesToStorage();
    if (typeof updateSettingsBackupSummary === 'function') updateSettingsBackupSummary();
    closeExcelRestorePreviewModal();

    const notices = [];
    if (autoAddedOfferings.length > 0) {
        notices.push(`📌 자동 추가된 헌금 항목 (${autoAddedOfferings.length}개): ${autoAddedOfferings.join(', ')}`);
    }
    if (autoAddedWorships.length > 0) {
        notices.push(`🙏 자동 추가된 예배구분 (${autoAddedWorships.length}개): ${autoAddedWorships.join(', ')}`);
    }
    const extraMsg = notices.length > 0 ? `\n\n${notices.join('\n')}` : '';

    const progressEl = document.getElementById('excelRestoreProgressText');
    if (progressEl) {
        progressEl.innerText = `완료: 예배 ${savedSessions}건 복원 (중복 건너뜀 ${skippedSessions}건)`;
    }

    showMsg(
        '엑셀 스마트 복구 완료',
        `총 ${savedSessions}건의 예배 정산 기록이 반영되었습니다. (중복 건너뜀: ${skippedSessions}건)${extraMsg}\n\n화면을 새로고침하여 반영 결과를 표시합니다.`
    );
    setTimeout(() => window.location.reload(), 1800);
}

// ==========================================
// 3. 주간 / 월간 / 연간 헌금 결산 보고서 (헌금·출석 전용)
// ==========================================
function loadExpenseRecords() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_EXPENSE_RECORDS));
        return Array.isArray(raw) ? raw : [];
    } catch (e) {
        return [];
    }
}

function saveExpenseRecords(list) {
    localStorage.setItem(STORAGE_KEY_EXPENSE_RECORDS, JSON.stringify(list));
}

function deleteExpenseRecord(expId) {
    if (!confirm('이 내역을 삭제하시겠습니까?')) return;
    const list = loadExpenseRecords().filter(item => item.id !== expId);
    saveExpenseRecords(list);
    if (typeof updateSettingsBackupSummary === 'function') updateSettingsBackupSummary();
    if (typeof renderLedgerView === 'function') renderLedgerView();
}

function getMonthlyWeekNumber(dateStr) {
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3) return 1;
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    const firstDay = new Date(parts[0], parts[1] - 1, 1);
    return Math.floor((d.getDate() - 1 + firstDay.getDay()) / 7) + 1;
}

function toggleStatPeriodMode() {
    const mode = document.getElementById('statPeriodMode')?.value || 'month';
    const monthEl = document.getElementById('statMonth');
    const weekEl = document.getElementById('statWeek');
    const yearEl = document.getElementById('statYear');
    const annualSec = document.getElementById('annualReportSection');

    if (mode === 'year') {
        if (monthEl) monthEl.classList.add('hidden');
        if (weekEl) weekEl.classList.add('hidden');
        if (yearEl) yearEl.classList.remove('hidden');
        if (annualSec) annualSec.classList.remove('hidden');
    } else {
        if (monthEl) monthEl.classList.remove('hidden');
        if (weekEl) weekEl.classList.remove('hidden');
        if (yearEl) yearEl.classList.add('hidden');
        if (annualSec) annualSec.classList.add('hidden');
    }
    renderStats();
}

function renderStats() {
    const periodMode = document.getElementById('statPeriodMode')?.value || 'month';
    const monthStr = document.getElementById('statMonth')?.value;
    const weekFilter = document.getElementById('statWeek')?.value || 'all';
    const yearStr = document.getElementById('statYear')?.value || String(new Date().getFullYear());

    if (periodMode !== 'year' && !monthStr) return;

    const isWeeklyMode = (periodMode === 'month' && weekFilter !== 'all');
    let totalSum = 0, daysCount = 0, onlineSum = 0;
    const uniqueAttendees = new Set();
    let attendCheckSum = 0;

    const typeStats = {};
    offeringTypes.forEach(ot => {
        typeStats[ot.id] = { count: 0, sum: 0 };
    });

    const monthlySummary = Array.from({ length: 12 }, () => ({
        sessions: 0,
        attendSet: new Set(),
        cash: 0,
        online: 0,
        income: 0,
        byType: {}
    }));
    const groupStats = {};
    const worshipList = [];

    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        const match = key && key.match(/^church_offering_(\d{4}-\d{2}-\d{2})_(.*)$/);
        if (!match) continue;

        const dateStr = match[1];
        const wType = match[2];

        if (periodMode === 'year') {
            if (!dateStr.startsWith(String(yearStr))) continue;
        } else {
            if (!dateStr.startsWith(monthStr)) continue;
            if (weekFilter !== 'all') {
                const wNum = getMonthlyWeekNumber(dateStr);
                if (wNum.toString() !== weekFilter) continue;
            }
        }

        try {
            const data = JSON.parse(localStorage.getItem(key));
            if (!data || !Array.isArray(data.members)) continue;

            let isValidWorship = false;
            let worshipSum = 0;
            let worshipAttend = 0;
            const mIdx = parseInt(dateStr.substring(5, 7), 10) - 1;

            data.members.forEach(m => {
                const isChecked = !!(m.isMale || m.isFemale || m.isFace || m.isNonFace);
                let mRowSum = 0;
                let mRowOnline = 0;
                let mRowCash = 0;

                offeringTypes.forEach(ot => {
                    const amt = parseInt(m[ot.id], 10) || 0;
                    if (amt > 0) {
                        typeStats[ot.id].count++;
                        typeStats[ot.id].sum += amt;
                        totalSum += amt;
                        mRowSum += amt;

                        const isItemOnline = m.onlineByType ? Boolean(m.onlineByType[ot.id]) : Boolean(m.isOnline);
                        if (isItemOnline) mRowOnline += amt;
                        else mRowCash += amt;

                        if (mIdx >= 0 && mIdx < 12) {
                            monthlySummary[mIdx].byType[ot.id] = (monthlySummary[mIdx].byType[ot.id] || 0) + amt;
                        }
                    }
                });

                if (isChecked || mRowSum > 0) {
                    isValidWorship = true;
                }

                if (isChecked) {
                    attendCheckSum++;
                    worshipAttend++;
                    if (m.name) {
                        uniqueAttendees.add(m.name.trim());
                        if (mIdx >= 0 && mIdx < 12) monthlySummary[mIdx].attendSet.add(m.name.trim());
                    }
                }

                onlineSum += mRowOnline;
                worshipSum += mRowSum;

                if (mIdx >= 0 && mIdx < 12) {
                    monthlySummary[mIdx].cash += mRowCash;
                    monthlySummary[mIdx].online += mRowOnline;
                    monthlySummary[mIdx].income += mRowSum;
                }

                if (mRowSum > 0 || isChecked) {
                    const regMatch = globalMembers.find(gm => gm.name === m.name);
                    const grp = resolveMemberGroup(m.group || regMatch?.group, m.role || regMatch?.role, m.name);
                    if (!groupStats[grp]) {
                        groupStats[grp] = { members: new Set(), count: 0, sum: 0 };
                    }
                    if (m.name) groupStats[grp].members.add(m.name.trim());
                    if (mRowSum > 0) {
                        groupStats[grp].count++;
                        groupStats[grp].sum += mRowSum;
                    }
                }
            });

            if (isValidWorship) {
                daysCount++;
                if (mIdx >= 0 && mIdx < 12) monthlySummary[mIdx].sessions++;
                worshipList.push({
                    dateStr,
                    wType,
                    attend: worshipAttend,
                    sum: worshipSum
                });
            }
        } catch (e) {}
    }

    const attendDisplayCount = isWeeklyMode ? attendCheckSum : (uniqueAttendees.size > 0 ? uniqueAttendees.size : attendCheckSum);
    const periodLabel = periodMode === 'year'
        ? `${yearStr}년 연간`
        : `${monthStr} ${weekFilter === 'all' ? '전체' : weekFilter + '주차'}`;

    const printTitleEl = document.getElementById('printStatDateTitle');
    if (printTitleEl) {
        printTitleEl.innerText = `${periodMode === 'year' ? '연간' : '주간/월간'} 헌금 결산 보고서 (기준: ${periodLabel})`;
    }
    if (document.getElementById('statTotalSum')) document.getElementById('statTotalSum').innerText = formatCurrency(totalSum) + ' 원';
    if (document.getElementById('statDaysCount')) document.getElementById('statDaysCount').innerText = daysCount + ' 건';
    if (document.getElementById('statAttendCount')) document.getElementById('statAttendCount').innerText = formatCurrency(attendDisplayCount) + ' 명';
    if (document.getElementById('statOnlineSum')) document.getElementById('statOnlineSum').innerText = formatCurrency(onlineSum) + ' 원';

    const onlineRatioEl = document.getElementById('statOnlineRatioBadge');
    if (onlineRatioEl) {
        const ratio = totalSum > 0 ? Math.round((onlineSum / totalSum) * 100) : 0;
        onlineRatioEl.innerText = totalSum > 0 ? `전체 헌금의 ${ratio}%` : '';
    }

    const tbody = document.getElementById('statRows');
    if (tbody) {
        tbody.innerHTML = '';
        let totalCount = 0;
        offeringTypes.forEach(ot => {
            totalCount += typeStats[ot.id].count;
            const countText = isWeeklyMode ? `${formatCurrency(typeStats[ot.id].count)} 명` : '-';
            tbody.innerHTML += `<tr class="border-b dark:border-slate-700 transition-colors">
                <td class="py-2 px-4 text-center print:border print:border-black">${ot.name}</td>
                <td class="py-2 px-4 text-center print:border print:border-black">${countText}</td>
                <td class="py-2 px-4 text-right print:border print:border-black">${formatCurrency(typeStats[ot.id].sum)}</td>
            </tr>`;
        });
        if (document.getElementById('statTotalCountFoot')) {
            document.getElementById('statTotalCountFoot').innerText = isWeeklyMode ? `${formatCurrency(totalCount)} 명` : '-';
        }
        if (document.getElementById('statTotalSumFoot')) {
            document.getElementById('statTotalSumFoot').innerText = formatCurrency(totalSum);
        }
    }

    worshipList.sort((a, b) => a.dateStr.localeCompare(b.dateStr));
    const worshipListBody = document.getElementById('statWorshipListBody');
    if (worshipListBody) {
        if (worshipList.length === 0) {
            worshipListBody.innerHTML = `<tr><td colspan="5" class="py-6 text-center text-slate-400">조회된 예배 기록이 없습니다.</td></tr>`;
        } else {
            worshipListBody.innerHTML = worshipList.map(w => {
                const wk = typeof getKoreanWeekday === 'function' ? getKoreanWeekday(w.dateStr) : '';
                return `<tr class="cursor-pointer hover:bg-indigo-50 dark:hover:bg-slate-700/70 transition-colors" onclick="jumpToWorshipRecord('${w.dateStr}', '${w.wType}')">
                    <td class="py-2 px-4 text-center font-semibold">${w.dateStr} ${wk ? `(${wk})` : ''}</td>
                    <td class="py-2 px-4 text-center font-bold text-indigo-700 dark:text-indigo-300">${w.wType}</td>
                    <td class="py-2 px-4 text-center">${formatCurrency(w.attend)} 명</td>
                    <td class="py-2 px-4 text-right font-bold">${formatCurrency(w.sum)} 원</td>
                    <td class="py-2 px-4 text-center"><button type="button" class="px-2.5 py-1 bg-indigo-600 text-white text-xs font-bold rounded-lg">열기</button></td>
                </tr>`;
            }).join('');
        }
    }

    const printWorshipContainer = document.getElementById('statWorshipWeeklyPrintContainer');
    if (printWorshipContainer) {
        if (worshipList.length === 0) {
            printWorshipContainer.innerHTML = '';
        } else {
            printWorshipContainer.innerHTML = `
                <table class="w-full border-collapse border border-black text-xs">
                    <thead>
                        <tr class="bg-slate-100">
                            <th class="border border-black py-1.5 px-2">날짜</th>
                            <th class="border border-black py-1.5 px-2">예배 구분</th>
                            <th class="border border-black py-1.5 px-2">출석 인원</th>
                            <th class="border border-black py-1.5 px-2">헌금 합계 (원)</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${worshipList.map(w => `
                            <tr>
                                <td class="border border-black py-1 px-2 text-center">${w.dateStr}</td>
                                <td class="border border-black py-1 px-2 text-center">${w.wType}</td>
                                <td class="border border-black py-1 px-2 text-center">${formatCurrency(w.attend)} 명</td>
                                <td class="border border-black py-1 px-2 text-right font-bold">${formatCurrency(w.sum)}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `;
        }
    }

    if (periodMode === 'year') {
        const annualMonthlyBody = document.getElementById('annualMonthlyBody');
        if (annualMonthlyBody) {
            annualMonthlyBody.innerHTML = monthlySummary.map((ms, idx) => `
                <tr class="border-b dark:border-slate-700">
                    <td class="py-1.5 px-2 text-center font-bold">${idx + 1}월</td>
                    <td class="py-1.5 px-2 text-center">${ms.sessions}건</td>
                    <td class="py-1.5 px-2 text-center">${ms.attendSet.size}명</td>
                    <td class="py-1.5 px-2 text-right">${formatCurrency(ms.cash)}</td>
                    <td class="py-1.5 px-2 text-right">${formatCurrency(ms.online)}</td>
                    <td class="py-1.5 px-2 text-right font-bold text-indigo-700 dark:text-indigo-300">${formatCurrency(ms.income)}</td>
                </tr>
            `).join('');
        }

        const annualGroupBody = document.getElementById('annualGroupBody');
        if (annualGroupBody) {
            const orderedGroups = [...new Set([...memberGroups, ...Object.keys(groupStats)])];
            annualGroupBody.innerHTML = orderedGroups.map(grp => {
                const st = groupStats[grp] || { members: new Set(), count: 0, sum: 0 };
                return `<tr class="border-b dark:border-slate-700">
                    <td class="py-1.5 px-3 text-center font-bold">${grp}</td>
                    <td class="py-1.5 px-3 text-center">${st.members.size}명</td>
                    <td class="py-1.5 px-3 text-center">${st.count}건</td>
                    <td class="py-1.5 px-3 text-right font-bold">${formatCurrency(st.sum)}</td>
                </tr>`;
            }).join('');
        }

        const matrixHead = document.getElementById('annualMatrixHead');
        const matrixBody = document.getElementById('annualMatrixBody');
        if (matrixHead && matrixBody) {
            matrixHead.innerHTML = `<tr>
                <th class="py-2 px-2 text-center">월</th>
                ${offeringTypes.map(ot => `<th class="py-2 px-2 text-right whitespace-nowrap">${ot.name}</th>`).join('')}
                <th class="py-2 px-2 text-right font-bold">월 합계</th>
            </tr>`;
            matrixBody.innerHTML = monthlySummary.map((ms, idx) => `
                <tr class="border-b dark:border-slate-700">
                    <td class="py-1.5 px-2 text-center font-bold">${idx + 1}월</td>
                    ${offeringTypes.map(ot => `<td class="py-1.5 px-2 text-right">${formatCurrency(ms.byType[ot.id] || 0)}</td>`).join('')}
                    <td class="py-1.5 px-2 text-right font-extrabold text-indigo-700 dark:text-indigo-300">${formatCurrency(ms.income)}</td>
                </tr>
            `).join('');
        }
    }

    const chartCanvas = document.getElementById('statsChart');
    if (chartCanvas && typeof Chart !== 'undefined') {
        if (statsChartInstance) statsChartInstance.destroy();
        if (periodMode === 'year') {
            statsChartInstance = new Chart(chartCanvas, {
                type: 'bar',
                data: {
                    labels: ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'],
                    datasets: [{
                        label: '월별 헌금 합계',
                        data: monthlySummary.map(m => m.income),
                        backgroundColor: '#4f46e5'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } }
                }
            });
        } else {
            statsChartInstance = new Chart(chartCanvas, {
                type: 'bar',
                data: {
                    labels: offeringTypes.map(ot => ot.name),
                    datasets: [{
                        label: '총액',
                        data: offeringTypes.map(ot => typeStats[ot.id].sum),
                        backgroundColor: '#4f46e5'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } }
                }
            });
        }
    }
}

// ==========================================
// 3-2. 교회 가계부 (지출 내역 · 헌금 사용내역 관리)
// ==========================================
function populateLedgerOfferingSelects() {
    const sourceSel = document.getElementById('ledgerSourceOfferingInput');
    if (sourceSel) {
        const prev = sourceSel.value;
        sourceSel.innerHTML = `<option value="">일반 재원(미지정)</option>` +
            offeringTypes.map(ot => `<option value="${escapeHtml(ot.id)}">${escapeHtml(ot.name)}</option>`).join('');
        if ([...sourceSel.options].some(o => o.value === prev)) sourceSel.value = prev;
    }

    const filterSel = document.getElementById('ledgerFilterOffering');
    if (filterSel) {
        const prevFilter = filterSel.value || 'all';
        filterSel.innerHTML = `<option value="all">헌금 항목(전체)</option>` +
            offeringTypes.map(ot => `<option value="${escapeHtml(ot.id)}">${escapeHtml(ot.name)}</option>`).join('');
        if ([...filterSel.options].some(o => o.value === prevFilter)) filterSel.value = prevFilter;
    }
}

function clearLedgerMonthFilter() {
    const mEl = document.getElementById('ledgerMonthFilter');
    if (mEl) mEl.value = '';
    renderLedgerView();
}

function addLedgerEntry() {
    const dateVal = document.getElementById('ledgerDateInput')?.value || '';
    const usageType = document.getElementById('ledgerUsageTypeInput')?.value || '일반지출';
    const sourceOfferingId = document.getElementById('ledgerSourceOfferingInput')?.value || '';
    const sourceOfferingObj = offeringTypes.find(ot => ot.id === sourceOfferingId);
    const sourceOfferingName = sourceOfferingObj ? sourceOfferingObj.name : '';
    const categoryVal = document.getElementById('ledgerCategoryInput')?.value || expenseCategories[0] || '기타';
    const methodVal = document.getElementById('ledgerMethodInput')?.value || '계좌이체';
    const descVal = document.getElementById('ledgerDescInput')?.value.trim() || '';
    const amtVal = parseInt(document.getElementById('ledgerAmountInput')?.value || '0', 10) || 0;

    if (!dateVal) return showMsg('입력 오류', '일자를 선택해 주세요.');
    if (amtVal <= 0) return showMsg('입력 오류', '금액을 0원보다 크게 입력해 주세요.');

    const list = loadExpenseRecords();
    list.push({
        id: 'exp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        date: dateVal,
        usageType: usageType === '헌금사용' || sourceOfferingId ? '헌금사용' : '일반지출',
        sourceOfferingId,
        sourceOfferingName,
        category: categoryVal,
        desc: descVal,
        method: methodVal,
        amount: amtVal
    });
    saveExpenseRecords(list);

    if (document.getElementById('ledgerDescInput')) document.getElementById('ledgerDescInput').value = '';
    if (document.getElementById('ledgerAmountInput')) document.getElementById('ledgerAmountInput').value = '';
    if (typeof updateSettingsBackupSummary === 'function') updateSettingsBackupSummary();
    renderLedgerView();
}

function collectLedgerPeriodData(monthFilter = '') {
    let incomeTotal = 0;
    const incomeByOffering = {};
    offeringTypes.forEach(ot => { incomeByOffering[ot.id] = 0; });

    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        const match = key && key.match(/^church_offering_(\d{4}-\d{2}-\d{2})_(.*)$/);
        if (!match) continue;
        const dateStr = match[1];
        if (monthFilter && !dateStr.startsWith(monthFilter)) continue;

        try {
            const data = JSON.parse(localStorage.getItem(key));
            (data?.members || []).forEach(m => {
                offeringTypes.forEach(ot => {
                    const amt = parseInt(m[ot.id], 10) || 0;
                    if (amt > 0) {
                        incomeTotal += amt;
                        incomeByOffering[ot.id] = (incomeByOffering[ot.id] || 0) + amt;
                    }
                });
            });
        } catch (e) {}
    }

    const periodEntries = loadExpenseRecords()
        .filter(exp => !monthFilter || (exp.date && exp.date.startsWith(monthFilter)))
        .map(exp => {
            let resolvedOfferingId = exp.sourceOfferingId || '';
            let resolvedOfferingName = exp.sourceOfferingName || '';
            if (!resolvedOfferingId && resolvedOfferingName) {
                const matched = offeringTypes.find(ot => ot.name === resolvedOfferingName);
                if (matched) resolvedOfferingId = matched.id;
            } else if (resolvedOfferingId && !resolvedOfferingName) {
                const matched = offeringTypes.find(ot => ot.id === resolvedOfferingId);
                if (matched) resolvedOfferingName = matched.name;
            }
            const usageType = exp.usageType || (resolvedOfferingId ? '헌금사용' : '일반지출');
            return {
                ...exp,
                usageType,
                sourceOfferingId: resolvedOfferingId,
                sourceOfferingName: resolvedOfferingName,
                amount: parseInt(exp.amount, 10) || 0
            };
        })
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const expenseTotal = periodEntries.reduce((sum, e) => sum + e.amount, 0);
    const offeringUsedTotal = periodEntries
        .filter(e => e.usageType === '헌금사용' || e.sourceOfferingId)
        .reduce((sum, e) => sum + e.amount, 0);

    const usedByOffering = {};
    offeringTypes.forEach(ot => { usedByOffering[ot.id] = 0; });
    periodEntries.forEach(e => {
        if (e.sourceOfferingId) {
            usedByOffering[e.sourceOfferingId] = (usedByOffering[e.sourceOfferingId] || 0) + e.amount;
        }
    });

    return {
        incomeTotal,
        incomeByOffering,
        periodEntries,
        expenseTotal,
        offeringUsedTotal,
        usedByOffering,
        balanceTotal: incomeTotal - expenseTotal
    };
}

function renderLedgerView() {
    populateLedgerOfferingSelects();
    const monthFilter = document.getElementById('ledgerMonthFilter')?.value || '';
    const filterUsage = document.getElementById('ledgerFilterUsageType')?.value || 'all';
    const filterOffering = document.getElementById('ledgerFilterOffering')?.value || 'all';
    const keyword = (document.getElementById('ledgerSearchKeyword')?.value || '').trim().toLowerCase();

    const data = collectLedgerPeriodData(monthFilter);

    if (document.getElementById('ledgerIncomeTotal')) {
        document.getElementById('ledgerIncomeTotal').innerText = formatCurrency(data.incomeTotal) + ' 원';
    }
    if (document.getElementById('ledgerExpenseTotal')) {
        document.getElementById('ledgerExpenseTotal').innerText = formatCurrency(data.expenseTotal) + ' 원';
    }
    if (document.getElementById('ledgerOfferingUsedTotal')) {
        document.getElementById('ledgerOfferingUsedTotal').innerText = formatCurrency(data.offeringUsedTotal) + ' 원';
    }
    if (document.getElementById('ledgerBalanceTotal')) {
        document.getElementById('ledgerBalanceTotal').innerText = (data.balanceTotal >= 0 ? '+' : '') + formatCurrency(data.balanceTotal) + ' 원';
    }

    const usageBody = document.getElementById('ledgerOfferingUsageBody');
    if (usageBody) {
        usageBody.innerHTML = offeringTypes.map(ot => {
            const inc = data.incomeByOffering[ot.id] || 0;
            const used = data.usedByOffering[ot.id] || 0;
            const diff = inc - used;
            return `<tr class="hover:bg-slate-50 dark:hover:bg-slate-700/50">
                <td class="py-2 px-3 text-center font-bold">${escapeHtml(ot.name)}</td>
                <td class="py-2 px-3 text-right text-indigo-700 dark:text-indigo-300 font-semibold">${formatCurrency(inc)}</td>
                <td class="py-2 px-3 text-right text-amber-700 dark:text-amber-300 font-semibold">${formatCurrency(used)}</td>
                <td class="py-2 px-3 text-right font-extrabold ${diff < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-300'}">${diff >= 0 ? '+' : ''}${formatCurrency(diff)}</td>
            </tr>`;
        }).join('');
    }

    const filteredRows = data.periodEntries.filter(item => {
        if (filterUsage !== 'all' && item.usageType !== filterUsage) return false;
        if (filterOffering !== 'all' && item.sourceOfferingId !== filterOffering) return false;
        if (keyword) {
            const hay = `${item.category || ''} ${item.desc || ''} ${item.sourceOfferingName || ''} ${item.method || ''}`.toLowerCase();
            if (!hay.includes(keyword)) return false;
        }
        return true;
    });

    const entriesBody = document.getElementById('ledgerEntriesBody');
    if (entriesBody) {
        if (filteredRows.length === 0) {
            entriesBody.innerHTML = `<tr><td colspan="8" class="py-8 text-center text-slate-400 text-xs">조건에 맞는 지출 또는 헌금 사용내역이 없습니다.</td></tr>`;
        } else {
            entriesBody.innerHTML = filteredRows.map(item => {
                const badgeClass = item.usageType === '헌금사용'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200';
                const usageLabel = item.usageType === '헌금사용' ? '헌금 사용' : '일반 지출';
                return `<tr class="hover:bg-slate-50 dark:hover:bg-slate-700/50">
                    <td class="py-2 px-3 text-center font-semibold">${escapeHtml(item.date || '')}</td>
                    <td class="py-2 px-3 text-center"><span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${badgeClass}">${usageLabel}</span></td>
                    <td class="py-2 px-3 text-center text-xs font-bold text-indigo-700 dark:text-indigo-300">${escapeHtml(item.sourceOfferingName || '-')}</td>
                    <td class="py-2 px-3 text-center font-bold">${escapeHtml(item.category || '-')}</td>
                    <td class="py-2 px-3 text-left">${escapeHtml(item.desc || '-')}</td>
                    <td class="py-2 px-3 text-center text-xs text-slate-500 dark:text-slate-400">${escapeHtml(item.method || '-')}</td>
                    <td class="py-2 px-3 text-right font-extrabold text-rose-600 dark:text-rose-400">${formatCurrency(item.amount)}</td>
                    <td class="py-2 px-3 text-center">
                        <button type="button" onclick="deleteExpenseRecord('${item.id}')" class="text-rose-500 hover:text-rose-700 font-bold text-xs">삭제</button>
                    </td>
                </tr>`;
            }).join('');
        }
    }

    const filteredSum = filteredRows.reduce((s, x) => s + x.amount, 0);
    if (document.getElementById('ledgerFilteredTotalFoot')) {
        document.getElementById('ledgerFilteredTotalFoot').innerText = formatCurrency(filteredSum);
    }
}

async function exportLedgerToExcel() {
    const monthFilter = document.getElementById('ledgerMonthFilter')?.value || '';
    const data = collectLedgerPeriodData(monthFilter);
    if (data.periodEntries.length === 0 && data.incomeTotal === 0) {
        return showMsg('알림', '내보낼 가계부 내역이 없습니다.');
    }

    try {
        const cName = typeof getChurchName === 'function' ? getChurchName() : '우리교회';
        const periodLabel = monthFilter || '전체기간';
        const workbook = new ExcelJS.Workbook();
        workbook.creator = cName;

        const sheet1 = workbook.addWorksheet('지출_헌금사용내역');
        sheet1.addRow(['일자', '내역 구분', '사용 헌금', '지출 항목', '적요', '결제 수단', '금액 (원)']);
        data.periodEntries.forEach(item => {
            const row = sheet1.addRow([
                item.date || '',
                item.usageType === '헌금사용' ? '헌금 사용' : '일반 지출',
                item.sourceOfferingName || '-',
                item.category || '-',
                item.desc || '-',
                item.method || '-',
                item.amount || 0
            ]);
            row.getCell(7).numFmt = '#,##0';
        });
        sheet1.columns = [
            { width: 14 }, { width: 14 }, { width: 16 }, { width: 16 },
            { width: 32 }, { width: 12 }, { width: 16 }
        ];

        const sheet2 = workbook.addWorksheet('헌금항목별_수입_사용');
        sheet2.addRow(['헌금 항목', '기간 헌금 수입 (원)', '지정 사용액 (원)', '항목 대비 차액 (원)']);
        offeringTypes.forEach(ot => {
            const inc = data.incomeByOffering[ot.id] || 0;
            const used = data.usedByOffering[ot.id] || 0;
            const row = sheet2.addRow([ot.name, inc, used, inc - used]);
            [2, 3, 4].forEach(c => { row.getCell(c).numFmt = '#,##0'; });
        });
        sheet2.columns = [{ width: 18 }, { width: 20 }, { width: 20 }, { width: 20 }];

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        saveAs(blob, `${cName}_교회_지출_헌금사용내역_${periodLabel}.xlsx`);
    } catch (e) {
        console.error(e);
        showMsg('오류', '가계부 엑셀 다운로드 중 문제가 발생했습니다.');
    }
}

async function exportStatsToExcel() {
    const periodMode = document.getElementById('statPeriodMode')?.value || 'month';
    const monthEl = document.getElementById('statMonth');
    const weekEl = document.getElementById('statWeek');
    const yearEl = document.getElementById('statYear');

    const m = monthEl ? monthEl.value : '';
    const w = weekEl && weekEl.value !== 'all' ? `${weekEl.value}주차` : '전체';
    const y = yearEl ? yearEl.value : String(new Date().getFullYear());

    if (periodMode !== 'year' && !m) return showMsg('오류', '조회할 연도와 월을 선택하세요.');

    const periodTitle = periodMode === 'year' ? `${y}년 연간` : `${m} (${w})`;
    showMsg('다운로드 중', '결산 보고서 엑셀 파일을 생성하고 있습니다...');

    try {
        const cName = typeof getChurchName === 'function' ? getChurchName() : '우리교회';
        const workbook = new ExcelJS.Workbook();
        workbook.creator = cName;
        workbook.subject = '결산 보고서';
        workbook.created = new Date();

        const worksheet = workbook.addWorksheet('결산보고서');
        worksheet.pageSetup = {
            paperSize: 9,
            orientation: 'portrait',
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 1,
            margins: { left: 0.5, right: 0.5, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 }
        };

        const thinBorder = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
        };
        const numberFormat = '#,##0';
        const headFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };
        const valFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        const headFont = { name: '맑은 고딕', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
        const valFont = { name: '맑은 고딕', size: 11, bold: true };

        const getSafeNumFromText = (value) => {
            const digits = String(value == null ? '' : value).replace(/[^0-9-]/g, '');
            const num = Number.parseInt(digits, 10);
            return Number.isFinite(num) ? num : 0;
        };
        const getSafeNum = (id) => {
            const el = document.getElementById(id);
            return el ? getSafeNumFromText(el.innerText) : 0;
        };

        const daysNum = getSafeNum('statDaysCount');
        const attendNum = getSafeNum('statAttendCount');
        const onlineNum = getSafeNum('statOnlineSum');
        const totalSumNum = getSafeNum('statTotalSum');

        const titleRow = worksheet.addRow([`${cName} 결산 보고서`, '', '', '']);
        titleRow.height = 45;

        const spacer1 = worksheet.addRow(['', '', '', '']);
        spacer1.height = 12;

        const meta1 = worksheet.addRow(['조회 기간', periodTitle, '총 예배 건수', daysNum]);
        const meta2 = worksheet.addRow(['총 출석 인원', attendNum, '온라인 입금 총액', onlineNum]);
        const meta3 = worksheet.addRow(['총 헌금 합계', totalSumNum, '', '']);
        [meta1, meta2, meta3].forEach(row => { row.height = 28; });

        const spacer2 = worksheet.addRow(['', '', '', '']);
        spacer2.height = 12;

        const headRow = worksheet.addRow(['No.', '헌금 종류', '참여 인원 (명)', '결산 금액 (원)']);
        headRow.height = 25;

        const dataRows = document.querySelectorAll('#statRows tr');
        let index = 1;
        dataRows.forEach(tr => {
            const typeName = tr.cells[0] ? tr.cells[0].innerText.trim() : '';
            const countText = tr.cells[1] ? tr.cells[1].innerText.trim() : '-';
            const amount = tr.cells[2] ? getSafeNumFromText(tr.cells[2].innerText) : 0;
            const row = worksheet.addRow([index++, typeName, countText, amount]);
            row.height = 22;
        });

        const footTotalCountText = document.getElementById('statTotalCountFoot')?.innerText.trim() || '-';
        const footTotalSum = getSafeNum('statTotalSumFoot');
        const footRow = worksheet.addRow(['결산 총계', '', footTotalCountText, footTotalSum]);
        footRow.height = 25;

        worksheet.getColumn(1).width = 15;
        worksheet.getColumn(2).width = 25;
        worksheet.getColumn(3).width = 20;
        worksheet.getColumn(4).width = 30;

        worksheet.mergeCells('A1:D1');
        worksheet.mergeCells('B5:D5');
        worksheet.mergeCells(`A${footRow.number}:B${footRow.number}`);

        const titleCell = worksheet.getCell('A1');
        titleCell.font = { name: '맑은 고딕', size: 20, bold: true };
        titleCell.alignment = { vertical: 'middle', horizontal: 'center' };

        [meta1, meta2].forEach(row => {
            for (let col = 1; col <= 4; col++) {
                const cell = row.getCell(col);
                cell.border = thinBorder;
                cell.alignment = { vertical: 'middle', horizontal: 'center' };
                if (col === 1 || col === 3) {
                    cell.fill = headFill;
                    cell.font = headFont;
                } else {
                    cell.fill = valFill;
                    cell.font = valFont;
                }
            }
        });
        meta1.getCell(2).alignment = { vertical: 'middle', horizontal: 'left' };
        meta1.getCell(4).numFmt = numberFormat;
        meta1.getCell(4).alignment = { vertical: 'middle', horizontal: 'right' };
        meta2.getCell(2).numFmt = numberFormat;
        meta2.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };
        meta2.getCell(4).numFmt = numberFormat;
        meta2.getCell(4).alignment = { vertical: 'middle', horizontal: 'right' };

        const meta3Label = meta3.getCell(1);
        meta3Label.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } };
        meta3Label.font = headFont;
        meta3Label.border = thinBorder;
        meta3Label.alignment = { vertical: 'middle', horizontal: 'center' };

        const meta3Value = meta3.getCell(2);
        meta3Value.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF08A' } };
        meta3Value.font = { name: '맑은 고딕', size: 13, bold: true, color: { argb: 'FFB91C1C' } };
        meta3Value.border = thinBorder;
        meta3Value.numFmt = numberFormat;
        meta3Value.alignment = { vertical: 'middle', horizontal: 'right' };

        meta3.getCell(3).border = thinBorder;
        meta3.getCell(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF08A' } };
        meta3.getCell(4).border = thinBorder;
        meta3.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF08A' } };

        headRow.eachCell(cell => {
            cell.font = { name: '맑은 고딕', size: 11, bold: true };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            cell.border = thinBorder;
        });

        for (let rowNo = headRow.number + 1; rowNo < footRow.number; rowNo++) {
            const row = worksheet.getRow(rowNo);
            row.eachCell((cell, colNum) => {
                cell.font = { name: '맑은 고딕', size: 11 };
                cell.border = thinBorder;
                cell.alignment = {
                    vertical: 'middle',
                    horizontal: colNum === 4 ? 'right' : 'center'
                };
                if (colNum === 4) cell.numFmt = numberFormat;
            });
        }

        const footLabel = footRow.getCell(1);
        footLabel.font = { name: '맑은 고딕', size: 11, bold: true };
        footLabel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF08A' } };
        footLabel.border = thinBorder;
        footLabel.alignment = { vertical: 'middle', horizontal: 'center' };

        const footHidden = footRow.getCell(2);
        footHidden.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF08A' } };
        footHidden.border = thinBorder;

        [3, 4].forEach(colNum => {
            const cell = footRow.getCell(colNum);
            cell.font = { name: '맑은 고딕', size: 11, bold: true };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF08A' } };
            cell.border = thinBorder;
            cell.alignment = { vertical: 'middle', horizontal: colNum === 4 ? 'right' : 'center' };
            if (colNum === 4) cell.numFmt = numberFormat;
        });

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });
        const fileName = periodMode === 'year'
            ? `${cName}_연간결산_${y}년.xlsx`
            : `${cName}_결산_${m}_${w.replace('주차', '주')}.xlsx`;
        saveAs(blob, fileName);
        if (typeof closeMessage === 'function') closeMessage();
    } catch (error) {
        console.error('결산 엑셀 생성 오류:', error);
        showMsg('오류', '엑셀 다운로드 중 문제가 발생했습니다.');
    }
}

// ==========================================
// 4. 헌금 기부 확인증(영수증) — 월별 총합 출력 & 상세 내역 엑셀 저장
// ==========================================
function loadReceiptIssuedMap() {
    try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY_RECEIPT_ISSUED));
        return raw && typeof raw === 'object' ? raw : {};
    } catch (e) {
        return {};
    }
}

function toggleReceiptIssued(year, name, checked) {
    const map = loadReceiptIssuedMap();
    const key = `${year}_${name}`;
    if (checked) map[key] = true;
    else delete map[key];
    localStorage.setItem(STORAGE_KEY_RECEIPT_ISSUED, JSON.stringify(map));
    renderReceiptBatchList();
}

function updateReceiptPurposeDisplay() {
    const purpose = document.getElementById('receiptPurpose')?.value.trim() || '연말정산용(세무서제출)';
    const disp = document.getElementById('receiptPurposeDisplay');
    if (disp) disp.innerText = purpose;
}

function getAnnualDonorsForYear(year) {
    const donorMap = {};
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        const match = key && key.match(/^church_offering_(\d{4}-\d{2}-\d{2})_(.*)$/);
        if (!match || !match[1].startsWith(String(year))) continue;

        try {
            const parsed = JSON.parse(localStorage.getItem(key));
            (parsed?.members || []).forEach(m => {
                const name = (m.name || '').trim();
                if (!name) return;
                let rowAmt = 0;
                let rowCount = 0;
                offeringTypes.forEach(ot => {
                    const amt = parseInt(m[ot.id], 10) || 0;
                    if (amt > 0) {
                        rowAmt += amt;
                        rowCount++;
                    }
                });
                if (rowAmt <= 0) return;

                if (!donorMap[name]) {
                    const regMatch = globalMembers.find(gm => gm.name === name);
                    const role = m.role || regMatch?.role || '성도';
                    const group = resolveMemberGroup(m.group || regMatch?.group, role, name);
                    donorMap[name] = { name, group, role, count: 0, total: 0 };
                }
                donorMap[name].count += rowCount;
                donorMap[name].total += rowAmt;
            });
        } catch (e) {}
    }
    return Object.values(donorMap);
}

function renderReceiptBatchList() {
    const year = document.getElementById('searchYear')?.value || String(new Date().getFullYear());
    const yearTitle = document.getElementById('receiptBatchYearTitle');
    if (yearTitle) yearTitle.innerText = year;

    const filterName = (document.getElementById('receiptBatchFilterName')?.value || '').trim().toLowerCase();
    const filterGroup = document.getElementById('receiptBatchFilterGroup')?.value || 'all';
    const sortBy = document.getElementById('receiptBatchSortBy')?.value || 'name';
    const onlyUnissued = document.getElementById('receiptBatchOnlyUnissued')?.checked || false;

    const issuedMap = loadReceiptIssuedMap();
    const allDonors = getAnnualDonorsForYear(year);
    const issuedCount = allDonors.filter(d => Boolean(issuedMap[`${year}_${d.name}`])).length;

    const badge = document.getElementById('receiptBatchStatsBadge');
    if (badge) {
        badge.innerText = `대상 ${allDonors.length}명 · 발급완료 ${issuedCount}명`;
    }

    let filtered = allDonors.filter(d => {
        if (filterName && !d.name.toLowerCase().includes(filterName)) return false;
        if (filterGroup !== 'all' && d.group !== filterGroup) return false;
        if (onlyUnissued && issuedMap[`${year}_${d.name}`]) return false;
        return true;
    });

    if (sortBy === 'amount_desc') {
        filtered.sort((a, b) => b.total - a.total);
    } else if (sortBy === 'amount_asc') {
        filtered.sort((a, b) => a.total - b.total);
    } else {
        filtered.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    }

    const tbody = document.getElementById('receiptBatchBody');
    if (!tbody) return;

    if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="py-6 text-center text-slate-400">조회된 연간 헌금자가 없습니다.</td></tr>`;
        return;
    }

    tbody.innerHTML = filtered.map((d, idx) => {
        const isIssued = Boolean(issuedMap[`${year}_${d.name}`]);
        return `<tr class="hover:bg-slate-50 dark:hover:bg-slate-700/60">
            <td class="py-2 px-3 text-center text-slate-500">${idx + 1}</td>
            <td class="py-2 px-3 text-center font-bold text-slate-800 dark:text-slate-100">${d.name}</td>
            <td class="py-2 px-3 text-center text-xs font-semibold text-indigo-700 dark:text-indigo-300">${d.group}</td>
            <td class="py-2 px-3 text-center text-slate-600 dark:text-slate-300">${d.role}</td>
            <td class="py-2 px-3 text-center">${d.count}건</td>
            <td class="py-2 px-3 text-right font-bold">${formatCurrency(d.total)}</td>
            <td class="py-2 px-3 text-center">
                <input type="checkbox" ${isIssued ? 'checked' : ''} class="check-ui" onchange="toggleReceiptIssued('${year}', '${d.name}', this.checked)">
            </td>
            <td class="py-2 px-3 text-center">
                <button type="button" onclick="openReceiptForDonor('${d.name}')" class="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg">조회</button>
            </td>
        </tr>`;
    }).join('');
}

function openReceiptForDonor(donorName) {
    const nameInput = document.getElementById('searchName');
    if (nameInput) nameInput.value = donorName;
    searchMemberHistory();
    document.getElementById('receiptPrintArea')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function exportReceiptBatchSummaryToExcel() {
    const year = document.getElementById('searchYear')?.value || String(new Date().getFullYear());
    const donors = getAnnualDonorsForYear(year).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    if (donors.length === 0) return showMsg('알림', '내보낼 연간 헌금자 명단이 없습니다.');

    try {
        const cName = typeof getChurchName === 'function' ? getChurchName() : '우리교회';
        const issuedMap = loadReceiptIssuedMap();
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet(`${year}년_헌금자명단`);

        sheet.addRow(['No.', '성명', '소속', '직분', '헌금 건수', '연간 총 기부액 (원)', '발급 여부']);
        donors.forEach((d, idx) => {
            const row = sheet.addRow([
                idx + 1,
                d.name,
                d.group,
                d.role,
                d.count,
                d.total,
                issuedMap[`${year}_${d.name}`] ? '발급완료' : '미발급'
            ]);
            row.getCell(6).numFmt = '#,##0';
        });

        sheet.columns = [
            { width: 8 },
            { width: 15 },
            { width: 16 },
            { width: 14 },
            { width: 12 },
            { width: 20 },
            { width: 14 }
        ];

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        saveAs(blob, `${cName}_${year}년_기부확인증_대상자명단.xlsx`);
    } catch (e) {
        console.error(e);
        showMsg('오류', '대상자 명단 엑셀 생성 중 오류가 발생했습니다.');
    }
}

function collectMemberMonthlyTotals(year, name) {
    const monthBuckets = Array.from({ length: 12 }, (_, idx) => ({
        monthNum: idx + 1,
        monthLabel: `${idx + 1}월`,
        total: 0,
        count: 0,
        offeringNames: new Set()
    }));

    let grandTotal = 0;

    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        const match = key && key.match(/^church_offering_(\d{4})-(\d{2})-(\d{2})_(.*)$/);
        if (!match || match[1] !== String(year)) continue;

        const monthIdx = parseInt(match[2], 10) - 1;
        if (monthIdx < 0 || monthIdx > 11) continue;

        try {
            const parsed = JSON.parse(localStorage.getItem(key));
            const m = parsed?.members?.find(x => (x.name || '').trim() === name);
            if (!m) continue;

            offeringTypes.forEach(ot => {
                const amt = parseInt(m[ot.id], 10) || 0;
                if (amt > 0) {
                    monthBuckets[monthIdx].total += amt;
                    monthBuckets[monthIdx].count += 1;
                    monthBuckets[monthIdx].offeringNames.add(ot.name);
                    grandTotal += amt;
                }
            });
        } catch (e) {}
    }

    const monthlyRows = monthBuckets
        .filter(b => b.total > 0)
        .map(b => ({
            monthNum: b.monthNum,
            monthLabel: b.monthLabel,
            summaryTitle: '월별 헌금 총합',
            total: b.total,
            note: `${b.count}건 (${Array.from(b.offeringNames).join(', ')})`
        }));

    return { monthlyRows, grandTotal };
}

function searchMemberHistory() {
    const yearEl = document.getElementById('searchYear') || document.getElementById('receiptYearInput');
    const nameEl = document.getElementById('searchName') || document.getElementById('receiptMemberNameInput');
    const year = yearEl?.value?.trim();
    const name = nameEl?.value?.trim();
    if (!year || !name) return showMsg('오류', '연도와 성도 이름을 입력해주세요.');

    const { monthlyRows, grandTotal } = collectMemberMonthlyTotals(year, name);
    if (!monthlyRows.length || grandTotal <= 0) {
        return showMsg('결과 없음', '조회된 헌금 내역이 없습니다.');
    }

    const regMatch = globalMembers.find(gm => (gm.name || '').trim() === name);
    const memberRole = regMatch?.role || '성도';

    applyChurchNameUI();
    updateReceiptPurposeDisplay();
    if (document.getElementById('receiptUserName')) document.getElementById('receiptUserName').innerText = name;
    if (document.getElementById('receiptUserRole')) document.getElementById('receiptUserRole').innerText = memberRole;
    if (document.getElementById('receiptTargetYear')) document.getElementById('receiptTargetYear').innerText = year;
    if (document.getElementById('receiptTotalAmount')) document.getElementById('receiptTotalAmount').innerText = formatCurrency(grandTotal);

    const todayStr = typeof getLocalDateString === 'function' ? getLocalDateString() : new Date().toISOString().slice(0, 10);
    const [yy, mm, dd] = todayStr.split('-');
    if (document.getElementById('receiptIssuedDate')) {
        document.getElementById('receiptIssuedDate').innerText = `${yy}년 ${Number(mm)}월 ${Number(dd)}일`;
    }

    const tb = document.getElementById('receiptTableBody');
    if (tb) {
        tb.innerHTML = '';
        monthlyRows.forEach(row => {
            tb.innerHTML += `<tr>
                <td class="py-2 px-3 border-r border-black text-center font-bold">${row.monthLabel}</td>
                <td class="py-2 px-4 border-r border-black text-center font-semibold">${row.summaryTitle}</td>
                <td class="py-2 px-4 border-r border-black text-right font-extrabold">${formatCurrency(row.total)}</td>
                <td class="py-2 px-4 text-center text-xs text-slate-700">${row.note}</td>
            </tr>`;
        });
    }

    document.getElementById('receiptPrintArea')?.classList.remove('hidden');
    document.getElementById('receiptActionButtons')?.classList.remove('hidden');
}

async function exportMemberAnnualDetailToExcel() {
    const yearEl = document.getElementById('searchYear') || document.getElementById('receiptYearInput');
    const nameEl = document.getElementById('searchName') || document.getElementById('receiptMemberNameInput');
    const year = yearEl?.value?.trim();
    const name = nameEl?.value?.trim();
    if (!year || !name) return showMsg('알림', '연도와 성도 이름을 입력해 주세요.');

    const rows = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        const match = key && key.match(/^church_offering_(\d{4}-\d{2}-\d{2})_(.*)$/);
        if (!match || !match[1].startsWith(year)) continue;
        try {
            const parsed = JSON.parse(localStorage.getItem(key));
            const m = parsed?.members?.find(x => (x.name || '').trim() === name);
            if (!m) continue;
            offeringTypes.forEach(ot => {
                const amt = parseInt(m[ot.id], 10) || 0;
                if (amt > 0) {
                    const isOnline = m.onlineByType ? Boolean(m.onlineByType[ot.id]) : Boolean(m.isOnline);
                    rows.push({
                        date: match[1],
                        worship: match[2],
                        type: ot.name,
                        method: isOnline ? '온라인' : '현금',
                        amount: amt,
                        memo: m.memo || ''
                    });
                }
            });
        } catch (e) {}
    }

    if (rows.length === 0) return showMsg('알림', '해당 연도에 내보낼 헌금 내역이 없습니다.');
    rows.sort((a, b) => a.date.localeCompare(b.date));

    const cName = typeof getChurchName === 'function' ? getChurchName() : '우리교회';
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(`${name}_${year}년_상세내역`);
    sheet.addRow(['일자', '예배 구분', '헌금 종류', '납부 구분', '금액 (원)', '메모']);
    rows.forEach(r => {
        const row = sheet.addRow([r.date, r.worship, r.type, r.method, r.amount, r.memo]);
        row.getCell(5).numFmt = '#,##0';
    });
    sheet.columns = [{ width: 14 }, { width: 18 }, { width: 16 }, { width: 12 }, { width: 16 }, { width: 22 }];

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    saveAs(blob, `${cName}_${name}_${year}년_예배별헌금내역.xlsx`);
}

async function exportReceiptToExcel() {
    const yearEl = document.getElementById('searchYear') || document.getElementById('receiptYearInput');
    const nameEl = document.getElementById('searchName') || document.getElementById('receiptMemberNameInput');
    const year = yearEl?.value?.trim();
    const name = nameEl?.value?.trim();
    if (!year || !name || document.getElementById('receiptPrintArea')?.classList.contains('hidden')) {
        return showMsg('오류', '먼저 헌금 내역을 조회해 주세요.');
    }

    try {
        const { monthlyRows, grandTotal } = collectMemberMonthlyTotals(year, name);
        const cName = typeof getChurchName === 'function' ? getChurchName() : '우리교회';
        const pName = typeof getPastorName === 'function' ? getPastorName() : '';
        const purpose = document.getElementById('receiptPurpose')?.value.trim() || '연말정산용(세무서제출)';
        const regMatch = globalMembers.find(gm => (gm.name || '').trim() === name);
        const memberRole = regMatch?.role || '성도';

        const workbook = new ExcelJS.Workbook();
        workbook.creator = cName;
        const worksheet = workbook.addWorksheet('헌금기부확인증');
        worksheet.pageSetup = {
            paperSize: 9,
            orientation: 'portrait',
            fitToPage: true,
            fitToWidth: 1,
            fitToHeight: 1,
            margins: { left: 0.6, right: 0.6, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 }
        };

        const thinBorder = {
            top: { style: 'thin', color: { argb: 'FF334155' } },
            left: { style: 'thin', color: { argb: 'FF334155' } },
            bottom: { style: 'thin', color: { argb: 'FF334155' } },
            right: { style: 'thin', color: { argb: 'FF334155' } }
        };

        worksheet.getColumn(1).width = 16;
        worksheet.getColumn(2).width = 22;
        worksheet.getColumn(3).width = 20;
        worksheet.getColumn(4).width = 30;

        const titleRow = worksheet.addRow(['헌 금 기 부 확 인 증', '', '', '']);
        titleRow.height = 42;
        worksheet.mergeCells('A1:D1');
        titleRow.getCell(1).font = { name: '맑은 고딕', size: 20, bold: true };
        titleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

        const subRow = worksheet.addRow([`귀속 연도: ${year}년 (월별 총합)`, '', '', '']);
        worksheet.mergeCells('A2:D2');
        subRow.getCell(1).font = { name: '맑은 고딕', size: 10, bold: true };
        subRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

        const infoRow1 = worksheet.addRow(['성 명', name, '직 분', memberRole]);
        infoRow1.height = 26;
        infoRow1.eachCell((cell, colNum) => {
            cell.border = thinBorder;
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
            cell.font = { name: '맑은 고딕', size: 11, bold: true };
            if (colNum === 1 || colNum === 3) {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
            }
        });

        const infoRow2 = worksheet.addRow(['기부교회', cName, '', '']);
        infoRow2.height = 26;
        worksheet.mergeCells('B4:D4');
        infoRow2.eachCell((cell, colNum) => {
            cell.border = thinBorder;
            cell.alignment = { vertical: 'middle', horizontal: colNum === 1 ? 'center' : 'left' };
            cell.font = { name: '맑은 고딕', size: 11, bold: true };
            if (colNum === 1) {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
            }
        });

        const headRow = worksheet.addRow(['구 분', '헌금 종류', '금 액', '비 고']);
        headRow.height = 26;
        headRow.eachCell(cell => {
            cell.border = thinBorder;
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
            cell.font = { name: '맑은 고딕', size: 11, bold: true };
            cell.alignment = { vertical: 'middle', horizontal: 'center' };
        });

        monthlyRows.forEach(rowData => {
            const r = worksheet.addRow([rowData.monthLabel, rowData.summaryTitle, rowData.total, rowData.note]);
            r.height = 22;
            r.eachCell((cell, colNum) => {
                cell.border = thinBorder;
                cell.font = { name: '맑은 고딕', size: 10.5, bold: colNum === 1 || colNum === 3 };
                cell.alignment = {
                    vertical: 'middle',
                    horizontal: colNum === 3 ? 'right' : 'center'
                };
                if (colNum === 3) cell.numFmt = '#,##0';
            });
        });

        const totalRow = worksheet.addRow(['합 계', '', grandTotal, '단위 : 원']);
        totalRow.height = 28;
        worksheet.mergeCells(`A${totalRow.number}:B${totalRow.number}`);
        totalRow.eachCell((cell, colNum) => {
            cell.border = thinBorder;
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
            cell.font = { name: '맑은 고딕', size: 11, bold: true };
            cell.alignment = { vertical: 'middle', horizontal: colNum === 3 ? 'right' : 'center' };
            if (colNum === 3) cell.numFmt = '#,##0';
        });

        const purposeRow = worksheet.addRow([`용도 : ${purpose}`, '', '', '']);
        purposeRow.height = 26;
        worksheet.mergeCells(`A${purposeRow.number}:D${purposeRow.number}`);
        purposeRow.getCell(1).font = { name: '맑은 고딕', size: 11, bold: true };
        purposeRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

        worksheet.addRow(['', '', '', '']).height = 14;

        const certRow = worksheet.addRow(['위의 사실을 증명합니다.', '', '', '']);
        certRow.height = 26;
        worksheet.mergeCells(`A${certRow.number}:D${certRow.number}`);
        certRow.getCell(1).font = { name: '맑은 고딕', size: 12, bold: true };
        certRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

        const pastorDisplay = pName ? `${cName} 담임목사 ${pName} (직인)` : `${cName} 담임목사 (직인)`;
        const stampRow = worksheet.addRow([pastorDisplay, '', '', '']);
        stampRow.height = 34;
        worksheet.mergeCells(`A${stampRow.number}:D${stampRow.number}`);
        stampRow.getCell(1).font = { name: '맑은 고딕', size: 14, bold: true };
        stampRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };

        const todayStr = typeof getLocalDateString === 'function' ? getLocalDateString() : new Date().toISOString().slice(0, 10);
        const [yy, mm, dd] = todayStr.split('-');
        const dateSignRow = worksheet.addRow([`${yy}년 ${Number(mm)}월 ${Number(dd)}일`, '', '', '']);
        dateSignRow.height = 24;
        worksheet.mergeCells(`A${dateSignRow.number}:D${dateSignRow.number}`);
        dateSignRow.getCell(1).font = { name: '맑은 고딕', size: 11, bold: true };
        dateSignRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'right' };

        const buffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([buffer], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });
        saveAs(blob, `${cName}_헌금기부확인증_${name}_${year}_월별총합.xlsx`);
    } catch (error) {
        console.error('확인증 엑셀 생성 오류:', error);
        showMsg('오류', '헌금 기부 확인증 엑셀 생성 중 문제가 발생했습니다.');
    }
}