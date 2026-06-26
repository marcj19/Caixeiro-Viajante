// =====================================================================
//  tsp.js — Núcleo matemático do Caixeiro Viajante (independente de UI)
//
//  Conteúdo:
//   1. Geometria esférica .... Haversine (distância de grande círculo)
//   2. latLonToVec3 .......... projeção geográfica -> cartesiana 3D
//   3. greatCirclePoints ..... geodésica para desenhar arcos no mapa 2D
//   4. nearestNeighbor ....... heurística construtiva (gulosa)
//   5. twoOpt ................ refinamento local (registra cada melhoria)
//   6. heldKarp .............. solução EXATA por programação dinâmica
//
//  Todas as funções são puras: recebem dados, devolvem resultados.
// =====================================================================

const R_EARTH = 6371; // raio médio da Terra (km)
const rad = d => d * Math.PI / 180;
const deg = r => r * 180 / Math.PI;

// ---- 1. Distância de grande círculo (Haversine) --------------------
// A menor distância entre dois pontos sobre uma esfera. É a métrica
// fisicamente correta para deslocamento na superfície do planeta.
export function haversine(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const la1 = rad(a.lat), la2 = rad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 +
            Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.sqrt(h));
}

// ---- 2. Geográfica -> cartesiana (para o globo 3D) -----------------
export function latLonToVec3(lat, lon, radius, THREE) {
  const phi = rad(90 - lat);
  const theta = rad(lon + 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
     radius * Math.cos(phi),
     radius * Math.sin(phi) * Math.sin(theta)
  );
}

// ---- 3. Pontos de uma geodésica (para arcos curvos no mapa 2D) -----
export function greatCirclePoints(a, b, seg = 48) {
  const la1 = rad(a.lat), lo1 = rad(a.lon);
  const la2 = rad(b.lat), lo2 = rad(b.lon);
  const d = 2 * Math.asin(Math.sqrt(
    Math.sin((la2 - la1) / 2) ** 2 +
    Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2));
  const out = [];
  if (d < 1e-9) return [[a.lat, a.lon], [b.lat, b.lon]];
  for (let i = 0; i <= seg; i++) {
    const f = i / seg;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(la1) * Math.cos(lo1) + B * Math.cos(la2) * Math.cos(lo2);
    const y = A * Math.cos(la1) * Math.sin(lo1) + B * Math.cos(la2) * Math.sin(lo2);
    const z = A * Math.sin(la1) + B * Math.sin(la2);
    out.push([deg(Math.atan2(z, Math.hypot(x, y))), deg(Math.atan2(y, x))]);
  }
  return out;
}

// ---- Matriz de distâncias (simétrica, custo O(n²)) -----------------
export function buildMatrix(cities) {
  const n = cities.length;
  const D = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      D[i][j] = D[j][i] = haversine(cities[i], cities[j]);
  return D;
}

export function tourLength(order, D) {
  let s = 0;
  const n = order.length;
  for (let i = 0; i < n; i++) s += D[order[i]][order[(i + 1) % n]];
  return s;
}

// ---- 4. Vizinho Mais Próximo (construção gulosa) -------------------
// A cada passo vai para a cidade não visitada mais próxima.
// Rápido (O(n²)), mas tipicamente 20–25% acima do ótimo.
export function nearestNeighbor(D, start = 0) {
  const n = D.length;
  const visited = new Array(n).fill(false);
  const order = [start];
  visited[start] = true;
  for (let k = 1; k < n; k++) {
    const last = order[order.length - 1];
    let best = -1, bd = Infinity;
    for (let j = 0; j < n; j++)
      if (!visited[j] && D[last][j] < bd) { bd = D[last][j]; best = j; }
    order.push(best);
    visited[best] = true;
  }
  return order;
}

// ---- 5. Refinamento 2-opt ------------------------------------------
// Para cada par de arestas (a-b) e (c-d), testa trocá-las invertendo
// o trecho entre elas. Aplica a troca sempre que encurta a rota.
// Repete até nenhuma troca melhorar (ótimo local). Retorna o histórico
// de cada melhoria, para a animação passo a passo.
export function twoOpt(order0, D) {
  const n = order0.length;
  let order = order0.slice();
  const snaps = [{ order: order.slice(), len: tourLength(order, D), swap: null }];
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < n - 1; i++) {
      for (let k = i + 1; k < n; k++) {
        const a = order[(i - 1 + n) % n], b = order[i];
        const c = order[k], d = order[(k + 1) % n];
        if (a === c || b === d) continue;
        const delta = (D[a][c] + D[b][d]) - (D[a][b] + D[c][d]);
        if (delta < -1e-6) {
          let lo = i, hi = k;
          while (lo < hi) { [order[lo], order[hi]] = [order[hi], order[lo]]; lo++; hi--; }
          improved = true;
          snaps.push({ order: order.slice(), len: tourLength(order, D), swap: [b, c] });
        }
      }
    }
  }
  return snaps;
}

// ---- 6. Held-Karp (solução EXATA, programação dinâmica) ------------
// dp[mask][u] = menor custo de um caminho que parte de 0, visita
// exatamente o conjunto `mask` e termina em `u`. Complexidade
// O(2ⁿ·n²) em tempo e O(2ⁿ·n) em memória — viável até ~16 cidades.
export function heldKarp(D) {
  const n = D.length;
  if (n > 16) throw new Error('Held-Karp inviável para n > 16 (memória 2ⁿ).');
  const FULL = 1 << n;
  const dp = Array.from({ length: FULL }, () => new Float64Array(n).fill(Infinity));
  const par = Array.from({ length: FULL }, () => new Int16Array(n).fill(-1));
  dp[1][0] = 0;
  for (let mask = 1; mask < FULL; mask++) {
    if (!(mask & 1)) continue;
    for (let u = 0; u < n; u++) {
      if (!(mask & (1 << u))) continue;
      const cur = dp[mask][u];
      if (cur === Infinity) continue;
      for (let v = 1; v < n; v++) {
        if (mask & (1 << v)) continue;
        const nm = mask | (1 << v);
        const nd = cur + D[u][v];
        if (nd < dp[nm][v]) { dp[nm][v] = nd; par[nm][v] = u; }
      }
    }
  }
  const full = FULL - 1;
  let best = Infinity, last = -1;
  for (let u = 1; u < n; u++) {
    const c = dp[full][u] + D[u][0];
    if (c < best) { best = c; last = u; }
  }
  const order = [];
  let mask = full, u = last;
  while (u !== -1) { order.push(u); const p = par[mask][u]; mask ^= (1 << u); u = p; }
  order.reverse();
  return { order, len: best };
}

// Nº de rotas distintas para n cidades: (n-1)!/2  (referência didática)
export function permutationCount(n) {
  let f = 1n;
  for (let i = 2n; i <= BigInt(n - 1); i++) f *= i;
  return f / 2n;
}
