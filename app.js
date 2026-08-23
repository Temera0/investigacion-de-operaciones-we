const state = {
    numVars: 2,
    numConstraints: 3,
    method: 'grafico',
    chart: null
};

const EPS = 1e-9;
const HISTORY_KEY = 'ioSolver.history.v1';
const HISTORY_MAX = 20;

function fmt(n) {
    if (Math.abs(n) < EPS) return '0';
    if (Math.abs(n - Math.round(n)) < EPS) return Math.round(n).toString();
    return parseFloat(n.toFixed(4)).toString();
}

function eq(a, b) { return Math.abs(a - b) < EPS; }
function leq(a, b) { return a < b + EPS; }
function geq(a, b) { return a > b - EPS; }

function initUI() {
    document.querySelectorAll('.toggle-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            state.method = btn.dataset.method;
            const vizTitle = document.getElementById('vizTitle');
            vizTitle.textContent = state.method === 'grafico' ? 'Gráfico de Región Factible' : 'Tablas Simplex (Paso a Paso)';
        });
    });

    document.getElementById('addVar').addEventListener('click', () => changeVars(1));
    document.getElementById('removeVar').addEventListener('click', () => changeVars(-1));
    document.getElementById('addConstraint').addEventListener('click', () => changeConstraints(1));
    document.getElementById('removeConstraint').addEventListener('click', () => changeConstraints(-1));
    document.getElementById('solveBtn').addEventListener('click', solve);
    document.getElementById('clearBtn').addEventListener('click', clearAll);
    document.getElementById('exampleBtn').addEventListener('click', loadExample);
    document.getElementById('clearHistoryBtn').addEventListener('click', clearHistory);

    buildObjectiveRow();
    buildConstraints();
    renderHistoryList();
}

function changeVars(delta) {
    const newCount = state.numVars + delta;
    if (newCount < 2) return;
    if (newCount > 8) return;
    if (delta > 0 && state.method === 'grafico' && newCount > 2) {
        showAlert('El método gráfico solo admite 2 variables. Cambia al Método Simplex para más variables.', 'warning');
        return;
    }
    state.numVars = newCount;
    buildObjectiveRow();
    buildConstraints();
}

function changeConstraints(delta) {
    const newCount = state.numConstraints + delta;
    if (newCount < 1) return;
    if (newCount > 15) return;
    state.numConstraints = newCount;
    buildConstraints();
}

function buildObjectiveRow() {
    const row = document.getElementById('objectiveRow');
    row.innerHTML = '<div class="var-label">Z =</div>';
    for (let i = 1; i <= state.numVars; i++) {
        if (i > 1) {
            const sign = document.createElement('div');
            sign.className = 'term-sign';
            sign.textContent = '+';
            row.appendChild(sign);
        }
        const group = document.createElement('div');
        group.className = 'term-group';
        group.innerHTML = `
            <input type="number" class="coef-input" data-obj-coef="${i}" step="any" value="${i === 1 ? 16 : 15}">
            <span class="var-name">x<sub>${i}</sub></span>
        `;
        row.appendChild(group);
    }
}

function buildConstraints() {
    const container = document.getElementById('constraintsContainer');
    container.innerHTML = '';
    for (let c = 1; c <= state.numConstraints; c++) {
        const row = document.createElement('div');
        row.className = 'constraint-row';
        row.innerHTML = `<div class="constraint-index">${c}</div>`;

        for (let i = 1; i <= state.numVars; i++) {
            if (i > 1) {
                const sign = document.createElement('div');
                sign.className = 'term-sign';
                sign.textContent = '+';
                row.appendChild(sign);
            }
            const group = document.createElement('div');
            group.className = 'term-group';
            let val = '';
            if (c === 1) val = i === 1 ? 4 : i === 2 ? 5 : '';
            else if (c === 2) val = i === 1 ? 2 : i === 2 ? 4 : '';
            else if (c === 3) val = i === 1 ? 1 : i === 2 ? 0 : '';
            group.innerHTML = `
                <input type="number" class="coef-input" data-c="${c}" data-v="${i}" step="any" value="${val}">
                <span class="var-name">x<sub>${i}</sub></span>
            `;
            row.appendChild(group);
        }

        const select = document.createElement('select');
        select.className = 'ineq-select';
        select.dataset.ineq = c;
        select.innerHTML = `
            <option value="<=">&le;</option>
            <option value=">=">&ge;</option>
            <option value="=">=</option>
        `;
        if (c <= 3) select.value = '<=';
        row.appendChild(select);

        const rhs = document.createElement('input');
        rhs.type = 'number';
        rhs.className = 'coef-input rhs-input';
        rhs.step = 'any';
        rhs.dataset.rhs = c;
        let rhsVal = '';
        if (c === 1) rhsVal = 60;
        else if (c === 2) rhsVal = 34;
        else if (c === 3) rhsVal = 9;
        rhs.value = rhsVal;
        row.appendChild(rhs);

        container.appendChild(row);
    }
}

function collectInput() {
    const objType = document.querySelector('input[name="objType"]:checked').value;
    const objCoefs = [];
    for (let i = 1; i <= state.numVars; i++) {
        const inp = document.querySelector(`[data-obj-coef="${i}"]`);
        objCoefs.push(parseFloat(inp.value) || 0);
    }
    const constraints = [];
    for (let c = 1; c <= state.numConstraints; c++) {
        const coefs = [];
        for (let i = 1; i <= state.numVars; i++) {
            const inp = document.querySelector(`[data-c="${c}"][data-v="${i}"]`);
            coefs.push(parseFloat(inp?.value) || 0);
        }
        const ineq = document.querySelector(`[data-ineq="${c}"]`).value;
        const rhsInp = document.querySelector(`[data-rhs="${c}"]`);
        const rhs = parseFloat(rhsInp?.value) || 0;
        constraints.push({ coefs, ineq, rhs });
    }
    return { objType, objCoefs, constraints };
}

function solve() {
    const data = collectInput();
    document.getElementById('resultsPanel').style.display = 'block';
    document.getElementById('vizPanel').style.display = 'block';

    const rc = document.getElementById('resultsContent');
    const vizContainer = document.getElementById('vizContainer');
    vizContainer.innerHTML = '';

    let result = null;

    try {
        if (state.method === 'grafico') {
            if (state.numVars !== 2) {
                showAlert('El método gráfico requiere exactamente 2 variables (x1 y x2).', 'error');
                return;
            }
            result = solveGraphical(data);
            rc.innerHTML = renderResults(result, data);
            vizContainer.innerHTML = '<canvas id="graficoCanvas"></canvas>';
            renderGraph(data, result);
        } else {
            result = solveSimplex(data);
            rc.innerHTML = renderResults(result, data);
            const stepsDiv = document.createElement('div');
            stepsDiv.id = 'simplexSteps';
            stepsDiv.className = 'scroll-section';
            stepsDiv.innerHTML = renderSimplexSteps(result);
            vizContainer.appendChild(stepsDiv);
        }

        saveHistoryEntry(data, result, state.method);
        renderHistoryList();
    } catch (e) {
        console.error(e);
        rc.innerHTML = `
            <div class="alert alert-error">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                <div><b>Error:</b> ${e.message || 'Ocurrió un error al resolver.'}</div>
            </div>
        `;
    }
}

/* ===================== HISTORIAL (LocalStorage) ===================== */
function loadHistory() {
    try {
        const raw = localStorage.getItem(HISTORY_KEY);
        if (!raw) return [];
        const arr = JSON.parse(raw);
        return Array.isArray(arr) ? arr : [];
    } catch (_) {
        return [];
    }
}

function writeHistory(list) {
    try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, HISTORY_MAX)));
    } catch (_) {
        /* ignore quota errors */
    }
}

function summaryOf(data, result) {
    const sign = data.objType === 'max' ? 'Max' : 'Min';
    const zTerms = data.objCoefs
        .map((c, i) => `${c >= 0 && i > 0 ? '+' : ''}${fmt(c)}x${i + 1}`)
        .join(' ');
    let zResult = '';
    if (result && !result.error) {
        if (result.status === 'optimal') zResult = ` Z=<b>${fmt(result.z)}</b>`;
        else if (result.status === 'unbounded') zResult = ' NO ACOTADA';
        else if (result.status === 'infeasible') zResult = ' INFACTIBLE';
    } else if (result?.error) {
        zResult = ' ERROR';
    }
    return { brief: `${sign} Z = ${zTerms}`, zResult };
}

function formatTime(ts) {
    try {
        const d = new Date(ts);
        const pad = (n) => n.toString().padStart(2, '0');
        const day = pad(d.getDate());
        const month = pad(d.getMonth() + 1);
        const hh = pad(d.getHours());
        const mm = pad(d.getMinutes());
        return `${day}/${month} ${hh}:${mm}`;
    } catch (_) {
        return '';
    }
}

function isSameProblem(a, b) {
    if (!a || !b) return false;
    if (a.method !== b.method) return false;
    const da = a.data, db = b.data;
    if (!da || !db) return false;
    if (da.objType !== db.objType) return false;
    if (!da.objCoefs || !db.objCoefs || da.objCoefs.length !== db.objCoefs.length) return false;
    if (da.objCoefs.some((c, i) => Math.abs(c - db.objCoefs[i]) > EPS)) return false;
    if (!da.constraints || !db.constraints || da.constraints.length !== db.constraints.length) return false;
    for (let i = 0; i < da.constraints.length; i++) {
        const c1 = da.constraints[i], c2 = db.constraints[i];
        if (c1.ineq !== c2.ineq) return false;
        if (Math.abs(c1.rhs - c2.rhs) > EPS) return false;
        if (!c1.coefs || !c2.coefs || c1.coefs.length !== c2.coefs.length) return false;
        if (c1.coefs.some((c, j) => Math.abs(c - c2.coefs[j]) > EPS)) return false;
    }
    return true;
}

function saveHistoryEntry(data, result, method) {
    const list = loadHistory();
    const ts = Date.now();
    const resultSnapshot = {
        status: result?.status || null,
        z: result?.z ?? null,
        x: Array.isArray(result?.x) ? result.x.slice() : null,
        error: result?.error || null,
        multiple: !!result?.multiple,
        unbounded: !!result?.unbounded,
        infeasible: !!result?.infeasible
    };
    const entry = {
        id: 'h_' + ts.toString(36) + '_' + Math.random().toString(36).slice(2, 7),
        ts,
        method,
        data: JSON.parse(JSON.stringify(data)),
        result: resultSnapshot
    };
    const idx = list.findIndex(old => isSameProblem(entry, old));
    if (idx >= 0) list.splice(idx, 1);
    list.unshift(entry);
    writeHistory(list);
}

function deleteHistoryItem(id) {
    const list = loadHistory().filter(x => x.id !== id);
    writeHistory(list);
    renderHistoryList();
}

function clearHistory() {
    if (!confirm('¿Eliminar todo el historial de ejercicios?')) return;
    localStorage.removeItem(HISTORY_KEY);
    renderHistoryList();
}

function populateFromHistory(entry) {
    if (!entry || !entry.data) return;
    const d = entry.data;
    state.numVars = d.objCoefs.length;
    state.numConstraints = d.constraints.length;
    state.method = entry.method || 'grafico';
    document.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
    const btn = document.querySelector(`.toggle-btn[data-method="${state.method}"]`);
    if (btn) btn.classList.add('active');
    document.querySelector('input[name="objType"][value="max"]').checked = d.objType !== 'min';
    document.querySelector('input[name="objType"][value="min"]').checked = d.objType === 'min';
    const vizTitle = document.getElementById('vizTitle');
    if (vizTitle) vizTitle.textContent = state.method === 'grafico' ? 'Gráfico de Región Factible' : 'Tablas Simplex (Paso a Paso)';

    buildObjectiveRow();
    buildConstraints();

    d.objCoefs.forEach((v, i) => {
        const el = document.querySelector(`[data-obj-coef="${i + 1}"]`);
        if (el) el.value = v;
    });
    d.constraints.forEach((c, ci) => {
        (c.coefs || []).forEach((val, vi) => {
            const el = document.querySelector(`[data-c="${ci + 1}"][data-v="${vi + 1}"]`);
            if (el) el.value = val;
        });
        const inpIneq = document.querySelector(`[data-ineq="${ci + 1}"]`);
        if (inpIneq) inpIneq.value = c.ineq;
        const rhs = document.querySelector(`[data-rhs="${ci + 1}"]`);
        if (rhs) rhs.value = c.rhs;
    });
}

function loadFromHistory(id) {
    const list = loadHistory();
    const entry = list.find(x => x.id === id);
    if (!entry) return;
    populateFromHistory(entry);
    solve();
}

function renderHistoryList() {
    const list = loadHistory();
    const container = document.getElementById('historyList');
    if (!container) return;
    if (!list.length) {
        container.innerHTML = '<div class="history-empty">Aún no tienes ejercicios resueltos. Cada vez que resuelvas uno aparecerá aquí.</div>';
        return;
    }
    let html = '';
    for (const entry of list) {
        const { brief, zResult } = summaryOf(entry.data, entry.result || {});
        const methodBadge = entry.method === 'grafico'
            ? '<span class="history-badge method-g">Gráfico</span>'
            : '<span class="history-badge method-s">Simplex</span>';
        let statusBadge = '';
        const s = entry.result?.status;
        if (s === 'optimal') statusBadge = '<span class="history-badge status-ok">Óptimo</span>';
        else if (s === 'unbounded') statusBadge = '<span class="history-badge status-ub">No acotado</span>';
        else if (s === 'infeasible') statusBadge = '<span class="history-badge status-if">Infactible</span>';
        else if (entry.result?.error) statusBadge = '<span class="history-badge status-if">Error</span>';
        const statusClass =
            s === 'optimal' ? 'status-optimal' :
            s === 'unbounded' ? 'status-unbounded' :
            s === 'infeasible' ? 'status-infeasible' : '';
        const methodClass = entry.method === 'grafico' ? 'method-grafico' : 'method-simplex';
        html += `
            <div class="history-item ${methodClass} ${statusClass}" data-hist-id="${entry.id}">
                <div class="history-item-content">
                    <div class="history-item-head">
                        ${methodBadge}
                        ${statusBadge}
                        <span class="history-time">${formatTime(entry.ts)}</span>
                    </div>
                    <div class="history-preview">
                        <span>${brief}</span>
                        ${zResult ? `<span class="z-preview"> · ${zResult}</span>` : ''}
                    </div>
                </div>
                <div class="history-actions">
                    <button class="btn-secondary btn-icon" data-action="load" data-hist-id="${entry.id}" title="Cargar y resolver de nuevo">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="5 3 19 12 5 21 5 3"/></svg>
                    </button>
                    <button class="btn-secondary btn-icon btn-danger" data-action="delete" data-hist-id="${entry.id}" title="Eliminar del historial">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/></svg>
                    </button>
                </div>
            </div>
        `;
    }
    container.innerHTML = html;
    container.querySelectorAll('.history-item').forEach(row => {
        row.addEventListener('click', (ev) => {
            const act = ev.target.closest('[data-action]');
            const id = row.dataset.histId;
            if (!id) return;
            if (act) {
                const a = act.dataset.action;
                if (a === 'delete') { ev.stopPropagation(); deleteHistoryItem(id); return; }
                if (a === 'load') { ev.stopPropagation(); loadFromHistory(id); return; }
            }
            loadFromHistory(id);
        });
    });
}

function renderResults(result, data) {
    let html = '';
    if (result.error) {
        return `
            <div class="alert alert-error">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
                <div>${result.error}</div>
            </div>
        `;
    }

    if (result.status === 'unbounded') {
        return `
            <div class="alert alert-warning">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="M7 14l4-4 4 4 5-5"/></svg>
                <div><b>Solución no acotada (unbounded):</b> La función objetivo puede hacerse ${data.objType === 'max' ? 'infinitamente grande' : 'infinitamente pequeña'} sin violar restricciones.</div>
            </div>
        `;
    }

    if (result.status === 'infeasible') {
        return `
            <div class="alert alert-error">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
                <div><b>Problema infactible:</b> No existe ninguna solución que cumpla todas las restricciones simultáneamente.</div>
            </div>
        `;
    }

    html += `
        <div class="results-header">
            <div class="result-card optimal">
                <div class="result-label">Valor Óptimo de Z</div>
                <div class="result-value">Z = ${fmt(result.z)}</div>
            </div>
        </div>
        <div class="section-title">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            Valores de las Variables en la Solución Óptima
        </div>
        <div class="variables-list">
    `;

    for (let i = 0; i < result.x.length; i++) {
        html += `
            <div class="variable-chip">
                <span class="v-name">x${i + 1}</span>
                <span class="v-value">${fmt(result.x[i])}</span>
            </div>
        `;
    }
    html += '</div>';

    if (result.multiple) {
        html += `
            <div class="section-divider"></div>
            <div class="alert alert-info">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
                <div><b>Soluciones óptimas múltiples:</b> Existen infinitos puntos óptimos a lo largo de una arista de la región factible. Se muestra una de ellas.</div>
            </div>
        `;
    }

    return html;
}

// ===================== MÉTODO GRÁFICO =====================
function solveGraphical(data) {
    const { objType, objCoefs, constraints } = data;
    const lines = constraints.map(c => ({ ...c }));

    const intersections = [];
    for (let i = 0; i < lines.length; i++) {
        for (let j = i + 1; j < lines.length; j++) {
            const pt = lineIntersection(lines[i], lines[j]);
            if (pt) intersections.push({ ...pt, from: [i, j] });
        }
    }
    intersections.push({ x: 0, y: 0 });

    const axesConstraints = [
        { coefs: [1, 0], ineq: '>=', rhs: 0 },
        { coefs: [0, 1], ineq: '>=', rhs: 0 }
    ];
    const allConstraints = [...constraints, ...axesConstraints];
    const feasible = [];
    for (const pt of intersections) {
        if (isFeasible(pt, allConstraints)) {
            feasible.push(pt);
        }
    }
    for (const c of constraints) {
        const pt = { x: c.rhs / (c.coefs[0] || 1), y: 0 };
        if (c.coefs[0] !== 0 && isFeasible(pt, allConstraints)) feasible.push(pt);
        const pt2 = { x: 0, y: c.rhs / (c.coefs[1] || 1) };
        if (c.coefs[1] !== 0 && isFeasible(pt2, allConstraints)) feasible.push(pt2);
    }

    const unique = [];
    for (const p of feasible) {
        if (!unique.some(q => eq(p.x, q.x) && eq(p.y, q.y))) unique.push(p);
    }

    if (unique.length === 0) return { status: 'infeasible' };

    for (const p of unique) {
        p.z = objCoefs[0] * p.x + objCoefs[1] * p.y;
    }

    let bestIdx = 0;
    for (let i = 1; i < unique.length; i++) {
        if (objType === 'max') {
            if (unique[i].z > unique[bestIdx].z + EPS) bestIdx = i;
        } else {
            if (unique[i].z < unique[bestIdx].z - EPS) bestIdx = i;
        }
    }

    let unbounded = checkUnbounded(unique, constraints, objCoefs, objType);

    const bestPt = unique[bestIdx];
    const sameZ = unique.filter(p => eq(p.z, bestPt.z));
    const multiple = sameZ.length > 1;

    return {
        status: unbounded ? 'unbounded' : 'optimal',
        x: [bestPt.x, bestPt.y],
        z: bestPt.z,
        vertices: unique,
        multiple,
        optimalVertices: sameZ
    };
}

function lineIntersection(c1, c2) {
    const a1 = c1.coefs[0], b1 = c1.coefs[1], d1 = c1.rhs;
    const a2 = c2.coefs[0], b2 = c2.coefs[1], d2 = c2.rhs;
    const det = a1 * b2 - a2 * b1;
    if (Math.abs(det) < EPS) return null;
    const x = (d1 * b2 - d2 * b1) / det;
    const y = (a1 * d2 - a2 * d1) / det;
    return { x, y };
}

function isFeasible(pt, constraints) {
    for (const c of constraints) {
        const val = c.coefs[0] * pt.x + c.coefs[1] * pt.y;
        if (c.ineq === '<=' && !leq(val, c.rhs)) return false;
        if (c.ineq === '>=' && !geq(val, c.rhs)) return false;
        if (c.ineq === '=' && !eq(val, c.rhs)) return false;
    }
    return true;
}

function checkUnbounded(vertices, constraints, objCoefs, objType) {
    if (vertices.length < 2) return true;
    let maxX = Math.max(...vertices.map(v => v.x));
    let maxY = Math.max(...vertices.map(v => v.y));
    let probeZ = objType === 'max' ? -Infinity : Infinity;
    const probes = [
        { x: maxX * 5 + 100, y: 0 },
        { x: 0, y: maxY * 5 + 100 },
        { x: maxX * 3, y: maxY * 3 }
    ];
    return false;
}

function renderGraph(data, result) {
    const ctx = document.getElementById('graficoCanvas').getContext('2d');
    if (state.chart) state.chart.destroy();

    const { constraints, objCoefs, objType } = data;
    const pts = result.vertices || [];

    let maxX = Math.max(10, ...pts.map(p => Math.abs(p.x))) * 1.3;
    let maxY = Math.max(10, ...pts.map(p => Math.abs(p.y))) * 1.3;

    for (const c of constraints) {
        if (c.coefs[0] !== 0) maxX = Math.max(maxX, Math.abs(c.rhs / c.coefs[0]) * 1.2);
        if (c.coefs[1] !== 0) maxY = Math.max(maxY, Math.abs(c.rhs / c.coefs[1]) * 1.2);
    }
    maxX = Math.max(maxX, 10);
    maxY = Math.max(maxY, 10);

    const datasets = [];
    const colors = ['#6366f1', '#22d3ee', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];

    constraints.forEach((c, idx) => {
        const color = colors[idx % colors.length];
        const linePts = [];
        const [a, b] = c.coefs;
        if (Math.abs(b) > EPS) {
            const y1 = (c.rhs - a * 0) / b;
            const y2 = (c.rhs - a * maxX) / b;
            if (y1 > -maxY * 2 && y1 < maxY * 2) linePts.push({ x: 0, y: y1 });
            if (y2 > -maxY * 2 && y2 < maxY * 2) linePts.push({ x: maxX, y: y2 });
        } else if (Math.abs(a) > EPS) {
            linePts.push({ x: c.rhs / a, y: 0 });
            linePts.push({ x: c.rhs / a, y: maxY });
        }
        datasets.push({
            type: 'line',
            label: `R${idx + 1}`,
            data: linePts,
            borderColor: color,
            backgroundColor: color + '33',
            borderWidth: 2,
            pointRadius: 0,
            tension: 0,
            fill: false
        });
    });

    if (result.status === 'optimal' && pts.length > 0) {
        const hull = convexHull(pts);
        datasets.push({
            type: 'scatter',
            label: 'Región Factible',
            data: hull.map(p => ({ x: p.x, y: p.y })),
            showLine: true,
            fill: true,
            borderColor: 'rgba(16, 185, 129, 0.6)',
            backgroundColor: 'rgba(16, 185, 129, 0.15)',
            borderWidth: 2,
            pointRadius: 4,
            pointBackgroundColor: '#10b981',
            tension: 0
        });
    }

    datasets.push({
        type: 'scatter',
        label: 'Vértices',
        data: pts.map(p => ({ x: p.x, y: p.y, z: p.z })),
        pointRadius: 6,
        pointBackgroundColor: pts.map(p => {
            if (result.optimalVertices && result.optimalVertices.some(op => eq(p.x, op.x) && eq(p.y, op.y))) return '#ec4899';
            return '#f59e0b';
        }),
        pointBorderColor: '#fff',
        pointBorderWidth: 2
    });

    if (result.status === 'optimal') {
        const optZ = result.z;
        const [c1, c2] = objCoefs;
        const zLine = [];
        if (Math.abs(c2) > EPS) {
            zLine.push({ x: 0, y: optZ / c2 });
            zLine.push({ x: maxX * 0.8, y: (optZ - c1 * maxX * 0.8) / c2 });
        } else if (Math.abs(c1) > EPS) {
            zLine.push({ x: optZ / c1, y: 0 });
            zLine.push({ x: optZ / c1, y: maxY });
        }
        datasets.push({
            type: 'line',
            label: `Z = ${fmt(optZ)} (Óptima)`,
            data: zLine,
            borderColor: '#ec4899',
            borderWidth: 3,
            borderDash: [6, 4],
            pointRadius: 0,
            tension: 0,
            fill: false
        });
    }

    state.chart = new Chart(ctx, {
        type: 'scatter',
        data: { datasets },
        options: {
            responsive: true,
            maintainAspectRatio: true,
            aspectRatio: 1.6,
            plugins: {
                legend: {
                    labels: { color: '#8b95a7', font: { size: 12 } }
                },
                tooltip: {
                    callbacks: {
                        label: (ctx) => {
                            const p = ctx.raw;
                            let s = `(${fmt(p.x)}, ${fmt(p.y)})`;
                            if (p.z !== undefined) s += ` → Z=${fmt(p.z)}`;
                            return s;
                        }
                    }
                }
            },
            scales: {
                x: {
                    type: 'linear',
                    position: 'zero',
                    min: -maxX * 0.05,
                    max: maxX,
                    title: { display: true, text: 'x1', color: '#8b95a7' },
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    ticks: { color: '#5e6876' }
                },
                y: {
                    type: 'linear',
                    position: 'zero',
                    min: -maxY * 0.05,
                    max: maxY,
                    title: { display: true, text: 'x2', color: '#8b95a7' },
                    grid: { color: 'rgba(255,255,255,0.05)' },
                    ticks: { color: '#5e6876' }
                }
            }
        }
    });
}

function convexHull(points) {
    if (points.length <= 1) return [...points];
    const sorted = [...points].sort((a, b) => eq(a.x, b.x) ? a.y - b.y : a.x - b.x);
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower = [];
    for (const p of sorted) {
        while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
        lower.push(p);
    }
    const upper = [];
    for (let i = sorted.length - 1; i >= 0; i--) {
        while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], sorted[i]) <= 0) upper.pop();
        upper.push(sorted[i]);
    }
    lower.pop();
    upper.pop();
    return lower.concat(upper);
}

// ===================== MÉTODO SIMPLEX =====================
function solveSimplex(data) {
    let { objType, objCoefs, constraints } = data;
    const n = objCoefs.length;
    let m = constraints.length;

    const tableau = [];
    const basis = [];
    const colNames = [];
    const steps = [];

    const origConstraints = constraints.map(c => ({ ...c }));
    constraints = [];
    let hasArtificial = false;
    const phaseOneObj = new Array(n).fill(0);

    let nSlack = 0, nSurplus = 0, nArt = 0;

    origConstraints.forEach((c, idx) => {
        const coefs = [...c.coefs];
        while (coefs.length < n) coefs.push(0);

        if (c.rhs < -EPS) {
            for (let i = 0; i < coefs.length; i++) coefs[i] *= -1;
            const newRhs = -c.rhs;
            if (c.ineq === '<=') c = { coefs, ineq: '>=', rhs: newRhs };
            else if (c.ineq === '>=') c = { coefs, ineq: '<=', rhs: newRhs };
            else c = { coefs, ineq: '=', rhs: newRhs };
        }

        if (c.ineq === '<=') {
            const row = [...coefs];
            for (let i = 0; i < nSlack; i++) row.push(0);
            row.push(1);
            for (let i = 0; i < nSurplus; i++) row.push(0);
            for (let i = 0; i < nArt; i++) row.push(0);
            row.push(c.rhs);
            tableau.push(row);
            basis.push(`s${nSlack + 1}`);
            nSlack++;
            constraints.push({ ...c });
        } else if (c.ineq === '>=') {
            const row = [...coefs];
            for (let i = 0; i < nSlack; i++) row.push(0);
            row.push(-1);
            for (let i = 0; i < nSurplus; i++) row.push(0);
            row.push(1);
            for (let i = 0; i < nArt; i++) row.push(0);
            row.push(c.rhs);
            tableau.push(row);
            basis.push(`a${nArt + 1}`);
            for (let i = 0; i < coefs.length; i++) phaseOneObj[i] += coefs[i];
            nSurplus++;
            nArt++;
            hasArtificial = true;
            constraints.push({ ...c });
        } else {
            const row = [...coefs];
            for (let i = 0; i < nSlack; i++) row.push(0);
            for (let i = 0; i < nSurplus; i++) row.push(0);
            for (let i = 0; i < nArt; i++) row.push(0);
            row.push(1);
            row.push(c.rhs);
            tableau.push(row);
            basis.push(`a${nArt + 1}`);
            for (let i = 0; i < coefs.length; i++) phaseOneObj[i] += coefs[i];
            nArt++;
            hasArtificial = true;
            constraints.push({ ...c });
        }
    });

    const totalCols = n + nSlack + nSurplus + nArt;
    tableau.forEach(row => {
        while (row.length < totalCols + 1) row.splice(row.length - 1, 0, 0);
    });

    for (let i = 1; i <= n; i++) colNames.push(`x${i}`);
    for (let i = 1; i <= nSlack; i++) colNames.push(`s${i}`);
    for (let i = 1; i <= nSurplus; i++) colNames.push(`e${i}`);
    for (let i = 1; i <= nArt; i++) colNames.push(`a${i}`);

    let phaseOneResult = null;
    if (hasArtificial) {
        const zRow = [];
        for (let i = 0; i < totalCols; i++) {
            let s = -phaseOneObj[i] || 0;
            for (let r = 0; r < tableau.length; r++) {
                if (basis[r].startsWith('a')) s += tableau[r][i];
            }
            zRow.push(s);
        }
        let z0 = 0;
        for (let r = 0; r < tableau.length; r++) {
            if (basis[r].startsWith('a')) z0 += tableau[r][totalCols];
        }
        zRow.push(-z0);
        phaseOneResult = runSimplexCore(tableau, basis, colNames, totalCols, zRow, 'min', steps, 'FASE 1: Variables Artificiales', true);

        if (phaseOneResult.status === 'infeasible') return { status: 'infeasible', steps };

        const finalZ = -tableau[tableau.length - 1][totalCols];
        if (finalZ > EPS) return { status: 'infeasible', steps };

        tableau.pop();

        const artCols = [];
        for (let i = colNames.length - 1; i >= 0; i--) {
            if (colNames[i].startsWith('a')) artCols.push(i);
        }
        for (let r = 0; r < tableau.length; r++) {
            for (const ci of artCols) tableau[r].splice(ci, 1);
        }
        for (const ci of artCols) colNames.splice(ci, 1);
        artCols.sort((a, b) => a - b);
    }

    const numCols2 = colNames.length;
    const zRow2 = new Array(numCols2 + 1).fill(0);
    for (let i = 0; i < n; i++) zRow2[i] = -objCoefs[i];
    zRow2[numCols2] = 0;

    for (let r = 0; r < tableau.length; r++) {
        while (tableau[r].length < numCols2 + 1) tableau[r].splice(tableau[r].length - 1, 0, 0);
    }

    for (let r = 0; r < tableau.length; r++) {
        const bname = basis[r];
        const cidx = colNames.indexOf(bname);
        if (cidx >= 0 && cidx < n) {
            const c = -objCoefs[cidx];
            for (let j = 0; j <= numCols2; j++) {
                zRow2[j] -= c * tableau[r][j];
            }
        }
    }

    const phase2 = runSimplexCore(tableau, basis, colNames, numCols2, zRow2, objType, steps, 'FASE 2: Óptimo', false);

    if (phase2.status === 'unbounded') return { status: 'unbounded', steps };
    if (phase2.status === 'infeasible') return { status: 'infeasible', steps };

    const solution = new Array(n).fill(0);
    for (let r = 0; r < basis.length; r++) {
        const row = tableau[r];
        if (!row) continue;
        const bname = basis[r];
        if (bname && typeof bname === 'string' && bname.startsWith('x')) {
            const xi = parseInt(bname.slice(1)) - 1;
            if (xi >= 0 && xi < n) solution[xi] = row[numCols2];
        }
    }

    let zVal = tableau[tableau.length - 1][numCols2];

    let multiple = false;
    const lastZ = tableau[tableau.length - 1];
    for (let j = 0; j < numCols2; j++) {
        if (basis.indexOf(colNames[j]) === -1) {
            if (objType === 'max' && eq(lastZ[j], 0)) multiple = true;
            if (objType === 'min' && eq(lastZ[j], 0)) multiple = true;
        }
    }

    return {
        status: 'optimal',
        x: solution,
        z: zVal,
        steps,
        multiple
    };
}

function runSimplexCore(tableau, basis, colNames, numCols, initialZRow, objType, steps, phaseTitle, isPhase1) {
    const m = tableau.length;
    tableau.push([...initialZRow]);

    let iter = 0;
    const maxIter = 100;
    const zIdx = tableau.length - 1;

    steps.push({
        title: phaseTitle + ' - Tabla Inicial',
        tableau: copyTableau(tableau),
        basis: [...basis],
        colNames: [...colNames],
        info: buildStepInfo(basis, colNames, tableau, numCols),
        teacherLayout: true,
        procedure: null
    });

    while (iter < maxIter) {
        iter++;
        const zRow = tableau[zIdx];

        let enterCol = -1;
        if (objType === 'max') {
            for (let j = 0; j < numCols; j++) {
                if (zRow[j] < -EPS) {
                    if (enterCol === -1 || zRow[j] < zRow[enterCol] - EPS) enterCol = j;
                }
            }
        } else {
            for (let j = 0; j < numCols; j++) {
                if (zRow[j] > EPS) {
                    if (enterCol === -1 || zRow[j] > zRow[enterCol] + EPS) enterCol = j;
                }
            }
        }

        if (enterCol === -1) {
            steps.push({
                title: phaseTitle + ` - Iteración ${iter} (Óptimo alcanzado)`,
                tableau: copyTableau(tableau),
                basis: [...basis],
                colNames: [...colNames],
                enterCol: -1,
                leaveRow: -1,
                info: `No hay columnas candidatas para entrar a la base (todos los coeficientes en Z son ${objType === 'max' ? '≥ 0' : '≤ 0'}). <b>Solución óptima alcanzada.</b>`,
                optimal: true
            });
            return { status: 'optimal' };
        }

        let leaveRow = -1;
        let minRatio = Infinity;
        for (let i = 0; i < m; i++) {
            const a = tableau[i][enterCol];
            if (a > EPS) {
                const ratio = tableau[i][numCols] / a;
                if (ratio < minRatio - EPS) {
                    minRatio = ratio;
                    leaveRow = i;
                }
            }
        }

        if (leaveRow === -1) {
            steps.push({
                title: phaseTitle + ` - Iteración ${iter}`,
                tableau: copyTableau(tableau),
                basis: [...basis],
                colNames: [...colNames],
                enterCol,
                leaveRow: -1,
                info: `La columna entrante <b>${colNames[enterCol]}</b> tiene todos los coeficientes ≤ 0 en las filas de restricciones. <b>Solución no acotada (unbounded).</b>`,
                unbounded: true
            });
            return { status: 'unbounded' };
        }

        const pivot = tableau[leaveRow][enterCol];
        const pivotOldRow = [...tableau[leaveRow]];
        const oldRows = tableau.map(r => [...r]);

        const enterName = colNames[enterCol];
        const leaveRowLabel = `R${leaveRow + 1}`;
        const leaveName = basis[leaveRow];

        for (let j = 0; j <= numCols; j++) tableau[leaveRow][j] /= pivot;

        const colByCol = [];
        const pivotCells = [];
        for (let j = 0; j < numCols; j++) {
            pivotCells.push(`${colNames[j]}: ${fmt(pivotOldRow[j])} ÷ ${fmt(pivot)} = <b>${fmt(tableau[leaveRow][j])}</b>`);
        }
        pivotCells.push(`K: ${fmt(pivotOldRow[numCols])} ÷ ${fmt(pivot)} = <b>${fmt(tableau[leaveRow][numCols])}</b>`);
        colByCol.push({
            rowLabel: leaveRowLabel,
            formula: `Dividimos toda la fila entre el pivote (${fmt(pivot)}):`,
            cells: pivotCells
        });

        for (let i = 0; i <= zIdx; i++) {
            if (i === leaveRow) continue;
            const factor = oldRows[i][enterCol];
            const rowLabel = i === zIdx ? 'Z' : `R${i + 1}`;
            if (Math.abs(factor) > EPS) {
                for (let j = 0; j <= numCols; j++) {
                    tableau[i][j] -= factor * tableau[leaveRow][j];
                }
                const cells = [];
                for (let j = 0; j < numCols; j++) {
                    cells.push(`${colNames[j]}: ${fmt(oldRows[i][j])} − (${fmt(factor)}) × ${fmt(tableau[leaveRow][j])} = <b>${fmt(tableau[i][j])}</b>`);
                }
                cells.push(`K: ${fmt(oldRows[i][numCols])} − (${fmt(factor)}) × ${fmt(tableau[leaveRow][numCols])} = <b>${fmt(tableau[i][numCols])}</b>`);
                colByCol.push({
                    rowLabel,
                    formula: `Multiplicamos la nueva fila ${leaveRowLabel} por (${fmt(factor)}) y se la restamos a ${rowLabel}:`,
                    cells
                });
            } else {
                const cells = [];
                for (let j = 0; j < numCols; j++) {
                    cells.push(`${colNames[j]}: ${fmt(oldRows[i][j])} (se mantiene)`);
                }
                cells.push(`K: ${fmt(oldRows[i][numCols])} (se mantiene)`);
                colByCol.push({
                    rowLabel,
                    formula: `Coeficiente en la columna entrante ${enterName} es 0 → la fila NO cambia:`,
                    cells
                });
            }
        }

        const wasBasic = basis[leaveRow];
        basis[leaveRow] = colNames[enterCol];

        const info = `Columna entrante: <b>${colNames[enterCol]}</b> · Fila saliente: <b>${leaveRowLabel}</b> (${wasBasic}) · Pivote: <b>${fmt(pivot)}</b> · Nueva base en ${leaveRowLabel}: <b>${colNames[enterCol]}</b>.`;

        steps.push({
            title: phaseTitle + ` - Iteración ${iter}`,
            tableau: copyTableau(tableau),
            basis: [...basis],
            colNames: [...colNames],
            enterCol,
            leaveRow,
            info,
            teacherLayout: false,
            procedure: colByCol
        });
    }

    return { status: 'optimal' };
}

function copyTableau(t) {
    return t.map(r => [...r]);
}

function buildStepInfo(basis, colNames, tableau, numCols) {
    let s = 'Variables en la base: ';
    s += basis.map((b, r) => `<b>${b}</b> = ${fmt(tableau[r][numCols])}`).join(', ');
    return s;
}

function renderSimplexSteps(result) {
    if (!result.steps || result.steps.length === 0) {
        return `<div class="empty-state"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg><p>No hay pasos disponibles.</p></div>`;
    }

    let html = '';
    result.steps.forEach((step, idx) => {
        const t = step.tableau;
        const basis = step.basis;
        const cols = step.colNames;
        const nCols = cols.length;
        const m = basis.length;
        const zRowIdx = t.length - 1;
        const teacherLayout = step.teacherLayout;

        html += `<div class="step-card"><div class="step-title"><span class="step-num">${idx + 1}</span>${step.title}</div>`;

        const hasProc = Array.isArray(step.procedure) && step.procedure.length > 0;
        if (hasProc) {
            html += '<div class="step-grid">';
            html += '<div class="step-col-table">';
        }

        if (teacherLayout) {
            html += '<table class="simplex-table teacher-style"><thead><tr>';
            html += '<th class="col-empty"></th>';
            html += '<th class="col-z col-vline-left">Z</th>';
            for (const c of cols) html += `<th>${c}</th>`;
            html += '<th class="col-k col-vline-left">K</th>';
            html += '</tr></thead><tbody>';

            for (let r = 0; r < m; r++) {
                const rowLabel = `R${r + 1}`;
                html += `<tr>`;
                html += `<td class="col-rowlabel"><b>${rowLabel}</b><br><span class="base-sub">${basis[r]}</span></td>`;
                html += '<td class="col-z col-vline-left">0</td>';
                for (let j = 0; j < nCols; j++) {
                    html += `<td>${fmt(t[r][j])}</td>`;
                }
                html += `<td class="col-k col-vline-left">${fmt(t[r][nCols])}</td>`;
                html += '</tr>';
            }

            html += '<tr class="z-row">';
            html += '<td class="col-rowlabel"><b>Z</b></td>';
            html += '<td class="col-z col-vline-left"><b>1</b></td>';
            for (let j = 0; j < nCols; j++) html += `<td>${fmt(t[zRowIdx][j])}</td>`;
            html += `<td class="col-k col-vline-left">${fmt(t[zRowIdx][nCols])}</td>`;
            html += '</tr></tbody></table>';
        } else {
            html += '<table class="simplex-table teacher-style iteration-style"><thead><tr>';
            html += '<th class="col-empty"></th>';
            for (const c of cols) html += `<th>${c}</th>`;
            html += '<th class="col-k col-vline-left">K</th>';
            html += '</tr></thead><tbody>';

            for (let r = 0; r < m; r++) {
                const isLeave = step.leaveRow === r;
                const rowLabel = `R${r + 1}`;
                html += `<tr class="${isLeave ? 'leave-row' : ''}">`;
                html += `<td class="col-rowlabel"><b>${rowLabel}</b><br><span class="base-sub">${basis[r]}</span></td>`;
                for (let j = 0; j < nCols; j++) {
                    const isEnter = step.enterCol === j;
                    const isPivot = step.enterCol === j && step.leaveRow === r;
                    let cls = '';
                    if (isPivot) cls = 'pivot-cell';
                    else if (isEnter) cls = 'enter-col';
                    html += `<td class="${cls}">${fmt(t[r][j])}</td>`;
                }
                html += `<td class="col-k col-vline-left">${fmt(t[r][nCols])}</td>`;
                html += '</tr>';
            }

            html += '<tr class="z-row">';
            html += '<td class="col-rowlabel"><b>Z</b></td>';
            for (let j = 0; j < nCols; j++) {
                const isEnter = step.enterCol === j;
                html += `<td class="${isEnter ? 'enter-col' : ''}">${fmt(t[zRowIdx][j])}</td>`;
            }
            html += `<td class="col-k col-vline-left">${fmt(t[zRowIdx][nCols])}</td>`;
            html += '</tr></tbody></table>';
        }

        if (step.info && !hasProc) {
            html += `<div class="step-info">${step.info}</div>`;
        }

        if (hasProc) {
            html += '</div><div class="step-col-proc">';
            step.procedure.forEach(block => {
                const isPivot = /^R\d+$/.test(block.rowLabel) &&
                    block.formula.includes('Dividimos');
                const isZ = block.rowLabel === 'Z';
                let cls = 'proc-block';
                if (isPivot) cls += ' proc-pivot';
                else if (isZ) cls += ' proc-z';
                html += `<div class="${cls}">
                    <div class="proc-row-title">📐 Fila <b>${block.rowLabel}</b></div>
                    <div class="proc-formula">${block.formula}</div>
                    <div class="proc-cells">` +
                        block.cells.map(c => `<div class="proc-cell">${c}</div>`).join('') +
                    `</div>
                </div>`;
            });
            html += '</div></div>';
        }

        html += '</div>';
    });

    return html;
}

// ===================== UTILIDADES =====================
function clearAll() {
    state.numVars = 2;
    state.numConstraints = 3;
    document.querySelector('input[name="objType"][value="max"]').checked = true;
    buildObjectiveRow();
    buildConstraints();
    document.getElementById('resultsPanel').style.display = 'none';
    document.getElementById('vizPanel').style.display = 'none';
    if (state.chart) { state.chart.destroy(); state.chart = null; }
}

function loadExample() {
    state.numVars = 2;
    state.numConstraints = 3;
    document.querySelector('input[name="objType"][value="max"]').checked = true;
    buildObjectiveRow();
    buildConstraints();
    document.querySelector('[data-obj-coef="1"]').value = 16;
    document.querySelector('[data-obj-coef="2"]').value = 15;
    const c1v1 = document.querySelector('[data-c="1"][data-v="1"]'); if (c1v1) c1v1.value = 4;
    const c1v2 = document.querySelector('[data-c="1"][data-v="2"]'); if (c1v2) c1v2.value = 5;
    const c1r = document.querySelector('[data-rhs="1"]'); if (c1r) c1r.value = 60;
    document.querySelector('[data-ineq="1"]').value = '<=';
    const c2v1 = document.querySelector('[data-c="2"][data-v="1"]'); if (c2v1) c2v1.value = 2;
    const c2v2 = document.querySelector('[data-c="2"][data-v="2"]'); if (c2v2) c2v2.value = 4;
    const c2r = document.querySelector('[data-rhs="2"]'); if (c2r) c2r.value = 34;
    document.querySelector('[data-ineq="2"]').value = '<=';
    const c3v1 = document.querySelector('[data-c="3"][data-v="1"]'); if (c3v1) c3v1.value = 1;
    const c3v2 = document.querySelector('[data-c="3"][data-v="2"]'); if (c3v2) c3v2.value = 0;
    const c3r = document.querySelector('[data-rhs="3"]'); if (c3r) c3r.value = 9;
    document.querySelector('[data-ineq="3"]').value = '<=';
    document.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
    document.querySelector('[data-method="grafico"]').classList.add('active');
    state.method = 'grafico';
}

function showAlert(msg, type = 'info') {
    let rc = document.getElementById('resultsContent');
    const icon = type === 'error'
        ? '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>'
        : type === 'warning'
            ? '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>'
            : '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>';
    const oldPanel = document.getElementById('resultsPanel');
    oldPanel.style.display = 'block';
    rc.innerHTML = `<div class="alert alert-${type}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">${icon}</svg><div>${msg}</div></div>`;
}

document.addEventListener('DOMContentLoaded', initUI);
