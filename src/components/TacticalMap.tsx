import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { RefreshCw, CalendarClock } from 'lucide-react';
import { Incident, TerritorySelection } from '../types';
import { filterIncidentsByTerritory } from '../services/correlationEngine';
import { formatIncidentDateTime, formatParisTime } from '../services/customWatchService';

type GoogleMapStyle = 'dark' | 'roadmap' | 'hybrid';

interface GeoFeature {
  type: 'Feature';
  properties: { level: string; code: string; regionCode?: string; name?: string };
  geometry:
    | { type: 'Polygon'; coordinates: number[][][] }
    | { type: 'MultiPolygon'; coordinates: number[][][][] };
}

interface GeoCollection {
  type: 'FeatureCollection';
  features: GeoFeature[];
}

interface TacticalMapProps {
  incidents: Incident[];
  territory: TerritorySelection;
  selectedIncidentId: string | null;
  onSelectIncident: (incident: Incident) => void;
  geojson: GeoCollection | null;
  heightClass?: string;
  mapRefreshNonce?: number;
  mapLastRefreshedAt?: string | null;
  nextMapRefreshLabel?: string;
  mapWindowBadge?: string;
  archivedCount?: number;
  onShowAllHistory?: () => void;
  onManualMapRefresh?: () => void;
}

const WORLD_RING: L.LatLngExpression[] = [
  [85, -180],
  [85, 180],
  [-85, 180],
  [-85, -180],
  [85, -180]
];

function extractRingsLatLng(feature: GeoFeature): L.LatLngExpression[][] {
  const rings: L.LatLngExpression[][] = [];
  if (feature.geometry.type === 'Polygon') {
    const outer = feature.geometry.coordinates[0];
    if (outer && outer.length >= 3) {
      rings.push(outer.map(([lng, lat]) => [lat, lng]));
    }
  } else if (feature.geometry.type === 'MultiPolygon') {
    for (const poly of feature.geometry.coordinates) {
      const outer = poly[0];
      if (outer && outer.length >= 3) {
        rings.push(outer.map(([lng, lat]) => [lat, lng]));
      }
    }
  }
  return rings;
}

function severityColor(severity: Incident['severity']): { fill: string; border: string; glow: string } {
  if (severity === 'critique') {
    return { fill: '#EF4444', border: '#FCA5A5', glow: 'rgba(239, 68, 68, 0.55)' };
  }
  if (severity === 'vigilance') {
    return { fill: '#F59E0B', border: '#FDE68A', glow: 'rgba(245, 158, 11, 0.5)' };
  }
  return { fill: '#10B981', border: '#A7F3D0', glow: 'rgba(16, 185, 129, 0.45)' };
}

export const TacticalMap: React.FC<TacticalMapProps> = ({
  incidents,
  territory,
  selectedIncidentId,
  onSelectIncident,
  geojson,
  heightClass = 'h-[540px]',
  mapRefreshNonce = 0,
  mapLastRefreshedAt = null,
  nextMapRefreshLabel = 'Dimanche à 23h00 (FR)',
  mapWindowBadge,
  archivedCount = 0,
  onShowAllHistory,
  onManualMapRefresh
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectIncident);
  onSelectRef.current = onSelectIncident;
  const [mapStyle, setMapStyle] = useState<GoogleMapStyle>('dark');

  // Initialisation unique de Leaflet avec Google Maps
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [46.6, 2.3],
      zoom: 6,
      minZoom: 3,
      maxZoom: 19,
      zoomControl: true,
      zoomAnimation: false,
      fadeAnimation: false
    });

    overlayLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.stop();
      map.off();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
    };
  }, []);

  // Couche de tuiles Google Maps (Sombre tactique, Plan Google Maps, Satellite Hybride)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    const lyrs = mapStyle === 'hybrid' ? 'y' : 'm';
    const tileLayer = L.tileLayer(
      `https://mt{s}.google.com/vt/lyrs=${lyrs}&x={x}&y={y}&z={z}&hl=fr&nc=${mapRefreshNonce}`,
      {
        subdomains: ['0', '1', '2', '3'],
        maxZoom: 20,
        attribution: '&copy; Google Maps | Noctua IE',
        className: mapStyle === 'dark' ? 'noctua-dark-tiles' : ''
      }
    );

    tileLayer.addTo(map);
    tileLayer.bringToBack();
    tileLayerRef.current = tileLayer;
  }, [mapStyle, mapRefreshNonce]);

  // Mise à jour du focus cartographique avec effet projecteur / mise en grisé hors périmètre
  useEffect(() => {
    const map = mapRef.current;
    const overlay = overlayLayerRef.current;
    if (!map || !overlay || !geojson) return;

    overlay.clearLayers();

    // Dessin discret de la grille départementale en fond lorsque l'on est sur France ou Région
    if (territory.level === 'national' || territory.level === 'region' || territory.level === 'department') {
      const deptFeatures = geojson.features.filter((f) => f.properties.level === 'department');
      for (const df of deptFeatures) {
        const rings = extractRingsLatLng(df);
        for (const ring of rings) {
          L.polygon(ring, {
            color: '#1E3A5F',
            weight: 0.7,
            opacity: 0.45,
            fillOpacity: 0,
            interactive: false
          }).addTo(overlay);
        }
      }
    }

    const activeFeature = geojson.features.find(
      (f) => f.properties.level === territory.level && f.properties.code === territory.code
    );

    if (activeFeature) {
      const holeRings = extractRingsLatLng(activeFeature);
      if (holeRings.length > 0) {
        // Masque inversé (Monde entier grisé SAUF le périmètre actif qui reste net et lumineux)
        const maskRings: L.LatLngExpression[][] = [WORLD_RING, ...holeRings];
        L.polygon(maskRings, {
          color: 'transparent',
          weight: 0,
          fillColor: '#03060E',
          fillOpacity: 0.74,
          interactive: false
        }).addTo(overlay);

        // Contour lumineux bleu électrique / cyan autour de la zone sélectionnée
        const focusGroup = L.featureGroup();
        for (const ring of holeRings) {
          L.polygon(ring, {
            color: '#00E5FF',
            weight: 2.6,
            opacity: 0.95,
            fillColor: '#00E5FF',
            fillOpacity: 0.05,
            interactive: false
          }).addTo(focusGroup);
        }
        focusGroup.addTo(overlay);

        const bounds = focusGroup.getBounds();
        if (bounds.isValid()) {
          map.fitBounds(bounds, {
            padding: territory.level === 'department' ? [65, 65] : [40, 40],
            maxZoom: territory.level === 'department' ? 9 : territory.level === 'region' ? 7 : 6,
            animate: false
          });
        }
      }
    }
  }, [territory, geojson]);

  // Mise à jour des signets enrichis
  useEffect(() => {
    const map = mapRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();

    const inScopeIds = new Set(
      filterIncidentsByTerritory(incidents, territory).map((i) => i.id)
    );
    const latestTs = incidents.reduce(
      (max, inc) => Math.max(max, new Date(inc.detectedAt).getTime()),
      0
    );

    for (const inc of incidents) {
      const inScope = inScopeIds.has(inc.id);
      const isSelected = inc.id === selectedIncidentId;
      const isRecent24h = latestTs - new Date(inc.detectedAt).getTime() <= 36 * 60 * 60 * 1000;
      const colors = severityColor(inc.severity);

      const size = isSelected ? 34 : inScope ? 26 : 18;
      const opacity = inScope || isSelected ? 1 : 0.32;

      const html = `
        <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;opacity:${opacity};">
          ${
            inScope && isRecent24h
              ? `<span class="noctua-marker-pulse" style="position:absolute;inset:-4px;border-radius:9999px;border:2px solid ${colors.fill};"></span>`
              : ''
          }
          <div style="
            width:${size}px;
            height:${size}px;
            border-radius:9999px;
            background:${colors.fill};
            border:${isSelected ? '3px solid #00E5FF' : `2px solid ${colors.border}`};
            box-shadow:0 0 ${isSelected ? '18px #00E5FF' : `10px ${colors.glow}`};
            display:flex;
            align-items:center;
            justify-content:center;
            color:#ffffff;
            font-size:${inScope ? '10px' : '8px'};
            font-weight:800;
          ">${inc.sensitivityScore}</div>
        </div>
      `;

      const icon = L.divIcon({
        html,
        className: 'noctua-div-marker',
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2]
      });

      const marker = L.marker([inc.location.lat, inc.location.lng], {
        icon,
        interactive: true,
        bubblingMouseEvents: false,
        zIndexOffset: isSelected ? 1000 : inScope ? 500 : 10
      });

      marker.bindTooltip(
        `<div style="min-width:190px;">
          <div style="font-weight:800;color:${inc.isCustomWatchedSource ? '#FCA5A5' : '#00E5FF'};font-size:11px;">${inc.targetCompany}</div>
          <div style="font-size:10px;color:#93C5FD;margin-top:1px;">${formatIncidentDateTime(inc)}</div>
          <div style="font-size:11px;color:#F8FAFC;margin-top:2px;">${inc.threatType}</div>
          <div style="font-size:10px;color:#CBD5E1;margin-top:2px;">${inc.location.departmentName} · Indice ${inc.sensitivityScore}/100</div>
          <div style="font-size:10px;color:#94A3B8;margin-top:3px;">Cliquer pour ouvrir le signet détaillé</div>
        </div>`,
        { direction: 'top', offset: [0, -10], className: 'noctua-tooltip' }
      );

      marker.on('click', () => {
        onSelectRef.current(inc);
      });

      marker.addTo(markersLayer);
    }
  }, [incidents, territory, selectedIncidentId]);

  return (
    <div className="relative isolate z-0 overflow-hidden rounded-xl border-2 border-slate-700 bg-obsidian-950">
      <div ref={containerRef} className={`w-full ${heightClass}`} />

      {/* Bandeau supérieur gauche : fenêtre temporelle active sur la carte (anti-surcharge dim. 23h FR) */}
      {mapWindowBadge && (
        <div className="absolute left-12 top-3 z-[400] flex flex-wrap items-center gap-2 rounded-lg border-2 border-cyan-electric/70 bg-obsidian-900/95 px-2.5 py-1 text-[11px] font-bold text-slate-100 shadow-lg backdrop-blur-sm">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>{mapWindowBadge}</span>
          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-cyan-200">
            {incidents.length} signet(s)
          </span>
          {archivedCount > 0 && onShowAllHistory && (
            <button
              type="button"
              onClick={onShowAllHistory}
              className="rounded border border-amber-400/80 bg-amber-950/60 px-2 py-0.5 text-[10px] font-extrabold text-amber-200 hover:bg-amber-800/60 cursor-pointer"
              title="Réafficher aussi les faits antérieurs au dernier dimanche 23h (ou utilisez la barre Période Du/Au)"
            >
              +{archivedCount} archivé(s) · Voir
            </button>
          )}
        </div>
      )}

      {/* Sélecteur de fond Google Maps (Plan Sombre / Plan Standard / Satellite Hybride) */}
      <div className="absolute right-3 top-3 z-[400] flex items-center gap-1 rounded-lg border-2 border-slate-600 bg-obsidian-900/95 p-1 shadow-lg backdrop-blur-sm">
        {(
          [
            { id: 'dark', label: 'Google Sombre' },
            { id: 'roadmap', label: 'Google Plan' },
            { id: 'hybrid', label: 'Google Satellite' }
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setMapStyle(opt.id)}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-extrabold transition-all ${
              mapStyle === opt.id
                ? 'border-cyan-electric bg-cyan-500/20 text-white'
                : 'border-transparent bg-transparent text-slate-300 hover:border-slate-500 hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Légende tactique + Statut rafraîchissement automatique Dimanche 23h heure française */}
      <div className="absolute bottom-3 left-3 right-3 z-[400] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-lg border border-slate-600/90 bg-obsidian-900/92 px-3 py-1.5 text-[11px] font-semibold text-slate-100 backdrop-blur-sm">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full border border-red-200 bg-red-500" />
            Critique / Source veillée
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full border border-amber-200 bg-amber-500" />
            Vigilance
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full border border-emerald-200 bg-emerald-500" />
            Confirmé / Suivi
          </span>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-lg border border-cyan-electric/60 bg-obsidian-900/95 px-2.5 py-1 text-[11px] font-bold text-slate-100 backdrop-blur-sm">
          <CalendarClock className="w-3.5 h-3.5 text-cyan-electric shrink-0" />
          <span>
            Purge visuelle auto : <strong className="text-cyan-electric">{nextMapRefreshLabel}</strong>
            {mapLastRefreshedAt ? ` · Sync : ${formatParisTime(mapLastRefreshedAt)}` : ''}
          </span>
          {onManualMapRefresh && (
            <button
              type="button"
              onClick={onManualMapRefresh}
              className="inline-flex items-center gap-1 rounded border border-cyan-electric/80 bg-cyan-500/20 px-2 py-0.5 text-[10px] font-extrabold text-white hover:bg-cyan-500/35 cursor-pointer"
              title="Rafraîchir immédiatement les tuiles Google Maps et les marqueurs"
            >
              <RefreshCw className="w-3 h-3 text-cyan-electric" />
              Rafraîchir Maps
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
