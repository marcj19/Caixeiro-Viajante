// =====================================================================
//  app.js — Orquestração: UI, troca 3D/2D, execução dos algoritmos,
//  animação passo a passo, métricas e log de raciocínio.
// =====================================================================
import { CITIES } from './data.js';
import {
  buildMatrix, tourLength, nearestNeighbor, twoOpt, heldKarp, permutationCount
} from './tsp.js';
import { Globe3D } from './globe3d.js';
import { Map2D } from './map2d.js';

const COLOR_NN  = 0xc08a2d; // âmbar — rota inicial (vizinho mais próximo)
const COLOR_OPT = 0x2f9e6f; // verde — após 2-opt
const COLOR_EXACT = 0x3f7fbf; // azul — ótimo exato (Held–Karp)

// ---- estado ----
const D = buildMatrix(CITIES);
let view3d = null, map2d = null, active = '3d';
let snaps = [], idx = 0, timer = null, baseLen = 0, mode = 'heuristic';

// ---- elementos ----
const el = id => document.getElementById(id);
const elLen = el('m-len'), elBase = el('m-base'), elGap = el('m-gap'),
      elPhase = el('m-phase'), elSwap = el('m-swap'), logEl = el('log');

// ---- inicializa vistas ----
function ensure3d() {
  if (!view3d) { view3d = new Globe3D(el('view-3d')); view3d.setCities(CITIES); view3d.start(); }
}
function ensure2d() {
  if (!map2d) { map2d = new Map2D(el('view-2d')); map2d.setCities(CITIES); }
}
ensure3d();

function activeView() { return active === '3d' ? view3d : map2d; }

// ---- log de raciocínio ----
function log(msg, cls = '') {
  const p = document.createElement('div');
  p.className = 'log-line ' + cls;
  p.innerHTML = msg;
  logEl.appendChild(p);
  logEl.scrollTop = logEl.scrollHeight;
}
function clearLog() { logEl.innerHTML = ''; }

// ---- métricas ----
function setMetrics(len, phase, swapText) {
  elLen.textContent = Math.round(len).toLocaleString('pt-BR') + ' km';
  elBase.textContent = Math.round(baseLen).toLocaleString('pt-BR') + ' km';
  const gap = ((baseLen - len) / baseLen * 100);
  elGap.textContent = (gap >= 0 ? '−' : '+') + Math.abs(gap).toFixed(1) + '%';
  elGap.style.color = gap >= 0 ? '#37d67a' : '#ff6184';
  elPhase.textContent = phase;
  elSwap.textContent = swapText || '—';
}

// ---- animação dos snapshots ----
function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }

function playSnaps() {
  stopTimer();
  idx = 0;
  const speed = +el('speed').value; // ms por passo
  const v = activeView();
  v.clearMarker();
  const first = snaps[0];
  v.drawRoute(first.order, COLOR_NN);
  setMetrics(first.len, 'Construção (vizinho mais próximo)', '—');
  log(`[t₀] Solução construtiva: L = <b>${Math.round(first.len).toLocaleString('pt-BR')} km</b>.`, 'amber');

  timer = setInterval(() => {
    idx++;
    if (idx >= snaps.length) {
      stopTimer();
      const f = snaps[snaps.length - 1];
      const saved = baseLen - f.len;
      setMetrics(f.len, mode === 'exact' ? 'Ótimo global (Held–Karp)' : 'Ótimo local (2-opt)', `${snaps.length - 1} trocas`);
      activeView().startMarker(COLOR_OPT);
      log(`Convergência atingida. L* = <b>${Math.round(f.len).toLocaleString('pt-BR')} km</b> — redução de <b>${Math.round(saved).toLocaleString('pt-BR')} km</b> (${(saved/baseLen*100).toFixed(1)}%) sobre a construtiva.`, 'green');
      return;
    }
    const s = snaps[idx];
    activeView().drawRoute(s.order, COLOR_OPT);
    const gain = baseLen - s.len;
    setMetrics(s.len, 'Refinamento (2-opt)', s.swap ? `inverte segmento ${s.swap[0]}↔${s.swap[1]}` : '—');
    log(`Troca ${idx}: L = <b>${Math.round(s.len).toLocaleString('pt-BR')} km</b> (−${(gain/baseLen*100).toFixed(1)}%).`);
  }, speed);
}

// ---- executar heurística ----
function runHeuristic() {
  stopTimer(); clearLog(); mode = 'heuristic';
  const nn = nearestNeighbor(D, 0);
  baseLen = tourLength(nn, D);
  log(`Instância: n = ${CITIES.length}, espaço de busca (n−1)!/2 = <b>${permutationCount(CITIES.length).toLocaleString('pt-BR')}</b> tours. Enumeração total descartada.`, 'muted');
  log(`Procedimento: (i) construção por vizinho mais próximo; (ii) refinamento local 2-opt até ótimo local.`, 'muted');
  snaps = twoOpt(nn, D);
  playSnaps();
}

// ---- executar exato ----
function runExact() {
  stopTimer(); clearLog(); mode = 'exact';
  log(`Método exato: Held–Karp, programação dinâmica em O(2ⁿ·n²). Optimalidade global garantida.`, 'muted');
  const nn = nearestNeighbor(D, 0);
  baseLen = tourLength(nn, D);
  const { order, len } = heldKarp(D);
  snaps = [
    { order: nn, len: baseLen, swap: null },
    { order, len, swap: null }
  ];
  // anima direto: inicial -> ótimo
  idx = 0;
  const v = activeView(); v.clearMarker();
  v.drawRoute(nn, COLOR_NN);
  setMetrics(baseLen, 'Construtiva (referência)', '—');
  log(`Referência construtiva: L = <b>${Math.round(baseLen).toLocaleString('pt-BR')} km</b>.`, 'amber');
  setTimeout(() => {
    v.drawRoute(order, COLOR_EXACT);
    setMetrics(len, 'Ótimo global (Held–Karp)', 'optimalidade provada');
    v.startMarker(COLOR_EXACT);
    log(`Ótimo global L* = <b>${Math.round(len).toLocaleString('pt-BR')} km</b>. Gap da heurística δ = ${((baseLen-len)/len*100).toFixed(1)}%.`, 'green');
  }, +el('speed').value * 3);
}

// ---- redesenha resultado atual ao trocar de vista ----
function redrawCurrent() {
  if (!snaps.length) return;
  const s = snaps[Math.min(idx, snaps.length - 1)];
  const color = (idx === 0) ? COLOR_NN : (mode === 'exact' ? COLOR_EXACT : COLOR_OPT);
  activeView().drawRoute(s.order, color);
}

// ---- troca de aba ----
function switchView(target) {
  if (target === active) return;
  active = target;
  el('view-3d').classList.toggle('hidden', target !== '3d');
  el('view-2d').classList.toggle('hidden', target !== '2d');
  el('tab-3d').classList.toggle('on', target === '3d');
  el('tab-2d').classList.toggle('on', target === '2d');
  if (target === '3d') { ensure3d(); view3d.resize(); }
  else { ensure2d(); map2d.resize(); }
  redrawCurrent();
}

// ---- eventos ----
el('btn-heuristic').addEventListener('click', runHeuristic);
el('btn-exact').addEventListener('click', runExact);
el('btn-reset').addEventListener('click', () => {
  stopTimer(); clearLog(); snaps = []; idx = 0;
  view3d && view3d.routeGroup.clear(); view3d && view3d.clearMarker();
  map2d && map2d.routeLayer.clearLayers();
  setMetrics(0, 'aguardando', '—');
});
el('tab-3d').addEventListener('click', () => switchView('3d'));
el('tab-2d').addEventListener('click', () => switchView('2d'));

// estado inicial
setMetrics(0, 'aguardando', '—');
log('Selecione um método: heurística (NN + 2-opt) para acompanhar o refinamento passo a passo, ou Held–Karp para o ótimo provado.', 'muted');
