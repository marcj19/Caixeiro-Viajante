# TSP — Caixeiro Viajante em Globo 3D & Mapa 2D

Visualização interativa do **Problema do Caixeiro Viajante** (TSP) com 15 capitais
brasileiras. Mostra, lado a lado, uma **heurística rápida** e a **solução exata**,
explicando cada cálculo e o raciocínio.

![vistas](https://img.shields.io/badge/views-3D%20globe%20%2B%202D%20map-4ea2ff)

## Como rodar (localhost)

O projeto é 100% estático (HTML/CSS/JS com módulos ES) — **não precisa de build**.
Só precisa de um servidor HTTP local porque os módulos `import` exigem `http://`
(abrir o arquivo direto com `file://` não funciona).

Escolha **uma** opção, dentro da pasta `tsp-globe`:

```bash
# Opção A — Python (já vem no Windows/macOS/Linux)
python -m http.server 8000

# Opção B — Node
npx serve .

# Opção C — extensão "Live Server" do VS Code: botão direito no index.html → Open with Live Server
```

Depois abra: **http://localhost:8000**

> Requer internet na primeira carga (Three.js, Leaflet, mapa e textura da Terra
> vêm de CDN).

## O que dá para fazer

- **🌐 Globo 3D / 🗺️ Mapa 2D** — alterne a mesma análise entre o globo (Three.js)
  e o mapa real (Leaflet + OpenStreetMap). As rotas são geodésicas curvas nas duas.
- **▶ Otimizar** — roda Vizinho Mais Próximo + 2-opt **passo a passo**, com a rota
  encolhendo e o log explicando cada troca.
- **★ Solução exata** — Held-Karp (programação dinâmica) prova o ótimo global e
  mostra o *gap* da heurística.
- **Velocidade** — controla o ritmo da animação.

## Estrutura

```
tsp-globe/
├── index.html        layout, abas, HUD e painel de explicação
├── styles.css        tema escuro
├── README.md
└── js/
    ├── data.js       cidades (lat/long reais)
    ├── tsp.js        NÚCLEO matemático (puro, sem UI):
    │                 Haversine · NN · 2-opt · Held-Karp · geodésicas
    ├── globe3d.js    vista 3D (Three.js) + rótulos sem sobreposição
    ├── map2d.js      vista 2D (Leaflet)
    └── app.js        orquestra UI, animação, métricas e log
```

## Os cálculos (resumo)

| Etapa | Técnica | Complexidade | Papel |
|-------|---------|--------------|-------|
| Distância | Haversine (grande círculo) | O(1) | Métrica correta na esfera |
| Construção | Vizinho Mais Próximo | O(n²) | Rota inicial rápida |
| Refinamento | 2-opt | O(n²) por passada | Remove cruzamentos |
| Exato | Held-Karp (DP) | O(2ⁿ·n²) | Prova o ótimo global (n ≤ 16) |

Para 15 cidades há **(15−1)!/2 ≈ 43,5 bilhões** de rotas — daí a necessidade de
heurísticas. A comparação heurística × exato mede o **gap de optimalidade**.

## Personalizar

- **Outras cidades**: edite `js/data.js` (qualquer lat/long do mundo).
- **Mais de 16 cidades**: a heurística continua; o botão exato é desativado pelo
  limite de memória 2ⁿ do Held-Karp.
