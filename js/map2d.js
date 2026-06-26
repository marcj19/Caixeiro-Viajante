// =====================================================================
//  map2d.js — Visualização 2D em mapa real (Leaflet + OpenStreetMap)
//  As rotas são geodésicas curvas (greatCirclePoints), iguais às do globo.
//  Usa o global `L` carregado via <script> no index.html.
// =====================================================================
import { greatCirclePoints } from './tsp.js';

export class Map2D {
  constructor(container) {
    this.map = L.map(container, { zoomControl: true, attributionControl: true })
      .setView([-15, -47], 4);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO', maxZoom: 19, subdomains: 'abcd'
    }).addTo(this.map);

    this.cityLayer = L.layerGroup().addTo(this.map);
    this.routeLayer = L.layerGroup().addTo(this.map);
    this.cities = [];
  }

  setCities(cities) {
    this.cities = cities;
    this.cityLayer.clearLayers();
    const bounds = [];
    cities.forEach((c, i) => {
      const isStart = i === 0;
      bounds.push([c.lat, c.lon]);
      L.circleMarker([c.lat, c.lon], {
        radius: isStart ? 9 : 6,
        color: isStart ? '#ffd35e' : '#ff6184',
        fillColor: isStart ? '#ffd35e' : '#ff6184',
        fillOpacity: 0.9, weight: 2
      }).bindTooltip(c.n, { permanent: true, direction: 'right', className: 'map-tip', offset: [8, 0] })
        .addTo(this.cityLayer);
    });
    this.map.fitBounds(bounds, { padding: [50, 50] });
  }

  drawRoute(order, colorHex) {
    this.routeLayer.clearLayers();
    const css = '#' + colorHex.toString(16).padStart(6, '0');
    const n = order.length;
    for (let i = 0; i < n; i++) {
      const a = this.cities[order[i]], b = this.cities[order[(i + 1) % n]];
      L.polyline(greatCirclePoints(a, b, 48), {
        color: css, weight: 3, opacity: 0.9
      }).addTo(this.routeLayer);
    }
  }

  startMarker() {/* o mapa 2D não anima marcador móvel */}
  clearMarker() {}
  resize() { setTimeout(() => this.map.invalidateSize(), 50); }
}
