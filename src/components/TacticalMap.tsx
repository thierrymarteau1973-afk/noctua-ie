import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  RefreshCw,
  CalendarClock,
  Download,
  FileText,
  Layers,
  Plus,
  MapPin,
  Trash2,
  Eye,
  EyeOff,
  Pencil,
  Check,
  X,
  Info,
  Search
} from 'lucide-react';
import { CustomMapPin, CustomMapTab, Incident, TerritorySelection } from '../types';
import { filterIncidentsByTerritory } from '../services/correlationEngine';
import { formatIncidentDateTime, formatParisTime } from '../services/customWatchService';
import {
  CUSTOM_PIN_CATEGORIES,
  CUSTOM_TAB_COLORS,
  geocodeFrenchLocation,
  loadCustomMapTabs,
  resolveSourceCategory,
  saveCustomMapTabs
} from '../services/customMapTabsService';
import { exportTacticalMap } from '../services/mapExportService';

type GoogleMapStyle = 'dark' | 'roadmap' | 'hybrid' | 'carto-hd';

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
  userKey?: string;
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

function markerStyleForIncident(inc: Incident): { fill: string; border: string; glow: string } {
  const cat = resolveSourceCategory(inc);
  if (inc.isCustomWatchedSource) {
    return { fill: '#DC2626', border: '#FECACA', glow: 'rgba(239, 68, 68, 0.65)' };
  }
  if (cat === 'claim') {
    return { fill: '#C026D3', border: '#F5D0FE', glow: 'rgba(217, 70, 239, 0.6)' };
  }
  if (cat === 'blog') {
    return { fill: '#7C3AED', border: '#DDD6FE', glow: 'rgba(139, 92, 246, 0.55)' };
  }
  if (inc.severity === 'critique') {
    return { fill: '#EF4444', border: '#FCA5A5', glow: 'rgba(239, 68, 68, 0.55)' };
  }
  if (inc.severity === 'vigilance') {
    return { fill: '#F59E0B', border: '#FDE68A', glow: 'rgba(245, 158, 11, 0.5)' };
  }
  return { fill: '#10B981', border: '#A7F3D0', glow: 'rgba(16, 185, 129, 0.45)' };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const TacticalMap: React.FC<TacticalMapProps> = ({
  userKey,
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
  const exportWrapRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const customPinsLayerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectIncident);
  onSelectRef.current = onSelectIncident;

  const [mapStyle, setMapStyle] = useState<GoogleMapStyle>('dark');
  const [legendExpanded, setLegendExpanded] = useState<boolean>(true);
  const [exporting, setExporting] = useState<'png' | 'pdf' | null>(null);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  // Onglets personnalisés de l'enquêteur (stockage isolé par session)
  const [customTabs, setCustomTabs] = useState<CustomMapTab[]>(() =>
    userKey ? loadCustomMapTabs(userKey) : []
  );
  const [activeMapTabId, setActiveMapTabId] = useState<string>('main-osint');
  const [showNewTabForm, setShowNewTabForm] = useState(false);
  const [newTabName, setNewTabName] = useState('');
  const [newTabColor, setNewTabColor] = useState(CUSTOM_TAB_COLORS[4].hex);
  const [newTabShowOsint, setNewTabShowOsint] = useState(true);

  const [renamingTabId, setRenamingTabId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Placement / édition d'un repère enquêteur sur l'onglet actif
  const [placingPinMode, setPlacingPinMode] = useState(false);
  const [pinDraft, setPinDraft] = useState<{
    lat: number;
    lng: number;
    title: string;
    category: CustomMapPin['category'];
    notes: string;
  } | null>(null);
  const [geocodeQuery, setGeocodeQuery] = useState('');
  const [geocoding, setGeocoding] = useState(false);

  const placingPinModeRef = useRef(placingPinMode);
  placingPinModeRef.current = placingPinMode;

  useEffect(() => {
    if (!userKey) return;
    setCustomTabs(loadCustomMapTabs(userKey));
    setActiveMapTabId('main-osint');
  }, [userKey]);

  useEffect(() => {
    if (!userKey) return;
    saveCustomMapTabs(userKey, customTabs);
  }, [customTabs, userKey]);

  const activeCustomTab = useMemo(
    () => customTabs.find((t) => t.id === activeMapTabId) ?? null,
    [customTabs, activeMapTabId]
  );

  const showOsintMarkers = !activeCustomTab || activeCustomTab.showOsintBackground;

  // Initialisation unique de Leaflet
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
    customPinsLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (!placingPinModeRef.current) return;
      setPinDraft({
        lat: e.latlng.lat,
        lng: e.latlng.lng,
        title: '',
        category: 'Site sensible / OIV',
        notes: ''
      });
      setPlacingPinMode(false);
    });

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

  // Couche de tuiles (Google Sombre / Plan / Satellite + Carto HD CORS-exportable)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }

    let tileLayer: L.TileLayer;
    if (mapStyle === 'carto-hd') {
      tileLayer = L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
        {
          subdomains: ['a', 'b', 'c', 'd'],
          maxZoom: 19,
          crossOrigin: 'anonymous',
          attribution: '&copy; OpenStreetMap &copy; CARTO | Noctua IE'
        }
      );
    } else {
      const lyrs = mapStyle === 'hybrid' ? 'y' : 'm';
      tileLayer = L.tileLayer(
        `https://mt{s}.google.com/vt/lyrs=${lyrs}&x={x}&y={y}&z={z}&hl=fr&nc=${mapRefreshNonce}`,
        {
          subdomains: ['0', '1', '2', '3'],
          maxZoom: 20,
          attribution: '&copy; Google Maps | Noctua IE',
          className: mapStyle === 'dark' ? 'noctua-dark-tiles' : ''
        }
      );
    }

    tileLayer.addTo(map);
    tileLayer.bringToBack();
    tileLayerRef.current = tileLayer;
  }, [mapStyle, mapRefreshNonce]);

  // Focus cartographique + mise en grisé hors périmètre
  useEffect(() => {
    const map = mapRef.current;
    const overlay = overlayLayerRef.current;
    if (!map || !overlay || !geojson) return;

    overlay.clearLayers();

    if (
      territory.level === 'national' ||
      territory.level === 'region' ||
      territory.level === 'department'
    ) {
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
        const maskRings: L.LatLngExpression[][] = [WORLD_RING, ...holeRings];
        L.polygon(maskRings, {
          color: 'transparent',
          weight: 0,
          fillColor: '#03060E',
          fillOpacity: 0.74,
          interactive: false
        }).addTo(overlay);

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

  // Signets OSINT
  useEffect(() => {
    const map = mapRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();
    if (!showOsintMarkers) return;

    const inScopeIds = new Set(filterIncidentsByTerritory(incidents, territory).map((i) => i.id));
    const latestTs = incidents.reduce(
      (max, inc) => Math.max(max, new Date(inc.detectedAt).getTime()),
      0
    );

    for (const inc of incidents) {
      const inScope = inScopeIds.has(inc.id);
      const isSelected = inc.id === selectedIncidentId;
      const isRecent24h = latestTs - new Date(inc.detectedAt).getTime() <= 36 * 60 * 60 * 1000;
      const colors = markerStyleForIncident(inc);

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
        title: `${inc.targetCompany} — ${inc.threatType} (${inc.location.departmentName})`,
        interactive: true,
        bubblingMouseEvents: false,
        zIndexOffset: isSelected ? 1000 : inScope ? 500 : 10
      });

      marker.bindTooltip(
        `<div style="min-width:190px;">
          <div style="font-weight:800;color:${inc.isCustomWatchedSource ? '#FCA5A5' : '#00E5FF'};font-size:11px;">${escapeHtml(inc.targetCompany)}</div>
          <div style="font-size:10px;color:#93C5FD;margin-top:1px;">${formatIncidentDateTime(inc)}</div>
          <div style="font-size:11px;color:#F8FAFC;margin-top:2px;">${escapeHtml(inc.threatType)}</div>
          <div style="font-size:10px;color:#CBD5E1;margin-top:2px;">${escapeHtml(inc.location.departmentName)} · Indice ${inc.sensitivityScore}/100</div>
          <div style="font-size:10px;color:#94A3B8;margin-top:3px;">Cliquer pour ouvrir le signet détaillé</div>
        </div>`,
        { direction: 'top', offset: [0, -10], className: 'noctua-tooltip' }
      );

      marker.on('click', () => {
        onSelectRef.current(inc);
      });

      marker.addTo(markersLayer);
    }
  }, [incidents, territory, selectedIncidentId, showOsintMarkers]);

  // Repères personnalisés de l'enquêteur (losanges colorés ★)
  useEffect(() => {
    const customLayer = customPinsLayerRef.current;
    if (!customLayer) return;
    customLayer.clearLayers();

    if (!activeCustomTab) return;

    for (const pin of activeCustomTab.pins) {
      const html = `
        <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
          <div style="
            width:22px;
            height:22px;
            transform:rotate(45deg);
            background:${activeCustomTab.color};
            border:2.5px solid #ffffff;
            box-shadow:0 0 14px ${activeCustomTab.color};
            border-radius:4px;
            display:flex;
            align-items:center;
            justify-content:center;
          ">
            <span style="transform:rotate(-45deg);color:#050a16;font-size:11px;font-weight:900;">★</span>
          </div>
        </div>
      `;

      const icon = L.divIcon({
        html,
        className: 'noctua-div-marker',
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      });

      const marker = L.marker([pin.lat, pin.lng], {
        icon,
        title: `Repère enquêteur : ${pin.title} (${pin.category})`,
        interactive: true,
        zIndexOffset: 1200
      });

      marker.bindTooltip(
        `<div style="min-width:190px;">
          <div style="font-weight:800;color:${activeCustomTab.color};font-size:11px;">★ ${escapeHtml(pin.title)}</div>
          <div style="font-size:10px;color:#93C5FD;margin-top:1px;">${escapeHtml(pin.category)} · Onglet « ${escapeHtml(activeCustomTab.name)} »</div>
          ${pin.notes ? `<div style="font-size:11px;color:#F8FAFC;margin-top:3px;white-space:normal;max-width:240px;">${escapeHtml(pin.notes)}</div>` : ''}
          <div style="font-size:10px;color:#94A3B8;margin-top:3px;">GPS : ${pin.lat.toFixed(4)}, ${pin.lng.toFixed(4)}</div>
        </div>`,
        { direction: 'top', offset: [0, -12], className: 'noctua-tooltip' }
      );

      marker.addTo(customLayer);
    }
  }, [activeCustomTab]);

  // Actions sur les onglets personnalisés de l'enquêteur
  const handleCreateCustomTab = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTabName.trim();
    if (!clean) return;
    const created: CustomMapTab = {
      id: `maptab-${Date.now()}`,
      name: clean,
      color: newTabColor,
      showOsintBackground: newTabShowOsint,
      createdAt: new Date().toISOString(),
      pins: []
    };
    setCustomTabs((prev) => [...prev, created]);
    setActiveMapTabId(created.id);
    setNewTabName('');
    setShowNewTabForm(false);
  };

  const handleRenameTab = (tabId: string) => {
    const clean = renameDraft.trim();
    if (!clean) {
      setRenamingTabId(null);
      return;
    }
    setCustomTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, name: clean } : t)));
    setRenamingTabId(null);
  };

  const handleDeleteTab = (tabId: string) => {
    setCustomTabs((prev) => prev.filter((t) => t.id !== tabId));
    if (activeMapTabId === tabId) setActiveMapTabId('main-osint');
    setPlacingPinMode(false);
    setPinDraft(null);
  };

  const handleToggleOsintBackground = (tabId: string) => {
    setCustomTabs((prev) =>
      prev.map((t) =>
        t.id === tabId ? { ...t, showOsintBackground: !t.showOsintBackground } : t
      )
    );
  };

  const handleSavePinDraft = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomTab || !pinDraft || !pinDraft.title.trim()) return;
    const newPin: CustomMapPin = {
      id: `pin-${Date.now()}`,
      title: pinDraft.title.trim(),
      category: pinDraft.category,
      notes: pinDraft.notes.trim(),
      lat: pinDraft.lat,
      lng: pinDraft.lng,
      createdAt: new Date().toISOString()
    };
    setCustomTabs((prev) =>
      prev.map((t) => (t.id === activeCustomTab.id ? { ...t, pins: [newPin, ...t.pins] } : t))
    );
    setPinDraft(null);
    mapRef.current?.setView([newPin.lat, newPin.lng], Math.max(mapRef.current.getZoom(), 9), {
      animate: false
    });
  };

  const handleDeletePin = (tabId: string, pinId: string) => {
    setCustomTabs((prev) =>
      prev.map((t) =>
        t.id === tabId ? { ...t, pins: t.pins.filter((p) => p.id !== pinId) } : t
      )
    );
  };

  const handleGeocodePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!geocodeQuery.trim()) return;
    setGeocoding(true);
    try {
      const hit = await geocodeFrenchLocation(geocodeQuery);
      if (hit) {
        setPinDraft({
          lat: hit.lat,
          lng: hit.lng,
          title: hit.label,
          category: 'Site sensible / OIV',
          notes: ''
        });
        setGeocodeQuery('');
        mapRef.current?.setView([hit.lat, hit.lng], 10, { animate: false });
      }
    } finally {
      setGeocoding(false);
    }
  };

  // Export PNG / PDF haute résolution (avec bascule automatique tuiles CORS Carto HD pour un rendu complet)
  const handleExport = async (format: 'png' | 'pdf') => {
    if (!exportWrapRef.current || exporting) return;
    setExporting(format);
    setExportMessage(null);
    const prevStyle = mapStyle;
    try {
      // Pour que html2canvas capture aussi le fond de carte routier/géographique sans blocage CORS Google
      if (prevStyle !== 'carto-hd') {
        setMapStyle('carto-hd');
        await new Promise((r) => setTimeout(r, 950));
      }
      await exportTacticalMap({
        element: exportWrapRef.current,
        format,
        tabTitle: activeCustomTab ? activeCustomTab.name : 'Carte OSINT principale',
        territory,
        incidentCount: showOsintMarkers ? incidents.length : 0,
        customTab: activeCustomTab,
        windowBadge: mapWindowBadge
      });
      setExportMessage(`Carte exportée en ${format.toUpperCase()} avec sa légende.`);
      setTimeout(() => setExportMessage(null), 4000);
    } catch {
      setExportMessage("Échec temporaire de l'export — réessayez en mode Carto HD.");
      setTimeout(() => setExportMessage(null), 4500);
    } finally {
      if (prevStyle !== 'carto-hd') {
        setMapStyle(prevStyle);
      }
      setExporting(null);
    }
  };

  return (
    <div className="space-y-2">
      {/* Barre d'onglets personnalisés de l'enquêteur + Boutons Export Carte PNG/PDF */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-slate-700 bg-[#0A1324] px-2.5 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setActiveMapTabId('main-osint');
              setPlacingPinMode(false);
              setPinDraft(null);
            }}
            data-voice-text="Onglet carte principale OSINT : affiche tous les signets collectés."
            className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-xs font-extrabold transition-all cursor-pointer ${
              activeMapTabId === 'main-osint'
                ? 'border-cyan-electric bg-cyan-500/20 text-white'
                : 'border-slate-600 bg-obsidian-900 text-slate-300 hover:border-cyan-400'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-cyan-electric" />
            <span>Carte OSINT</span>
          </button>

          {userKey &&
            customTabs.map((tab) => {
              const active = activeMapTabId === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveMapTabId(tab.id);
                    setPlacingPinMode(false);
                    setPinDraft(null);
                  }}
                  data-voice-text={`Onglet carte personnalisé ${tab.name}, ${tab.pins.length} repères enregistrés.`}
                  className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-xs font-extrabold transition-all cursor-pointer ${
                    active
                      ? 'border-white bg-slate-800 text-white shadow-md'
                      : 'border-slate-600 bg-obsidian-900 text-slate-200 hover:border-cyan-400'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rotate-45 rounded-[2px] border border-white/80"
                    style={{ backgroundColor: tab.color }}
                  />
                  <span>{tab.name}</span>
                  <span className="rounded bg-slate-700/90 px-1 text-[10px] font-mono text-slate-200">
                    {tab.pins.length}
                  </span>
                </button>
              );
            })}

          {userKey && (
            <button
              type="button"
              onClick={() => setShowNewTabForm((v) => !v)}
              data-voice-text="Créer un nouvel onglet personnalisé sur la carte et le nommer."
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-cyan-electric/80 bg-cyan-950/40 px-2.5 py-1 text-xs font-extrabold text-cyan-200 hover:bg-cyan-900/50 cursor-pointer"
              title="Ajouter un onglet de carte personnalisé que vous nommez librement"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nouvel onglet carte</span>
            </button>
          )}
        </div>

        {/* Boutons Export PNG & PDF */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => handleExport('png')}
            data-voice-text="Exporter la carte affichée en image PNG avec sa légende."
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/80 bg-emerald-950/60 px-2.5 py-1 text-[11px] font-extrabold text-emerald-100 hover:bg-emerald-800/70 disabled:opacity-50 cursor-pointer"
            title="Exporter cette carte (avec légende et repères) en image PNG haute résolution"
          >
            <Download className="w-3.5 h-3.5 text-emerald-300" />
            <span>{exporting === 'png' ? 'Export...' : 'Export PNG'}</span>
          </button>
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => handleExport('pdf')}
            data-voice-text="Exporter la carte affichée en document PDF paysage avec sa légende et la liste des repères."
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-electric/80 bg-cyan-950/60 px-2.5 py-1 text-[11px] font-extrabold text-cyan-100 hover:bg-cyan-800/70 disabled:opacity-50 cursor-pointer"
            title="Exporter cette carte en PDF A4 paysage (avec légende et inventaire des repères enquêteur)"
          >
            <FileText className="w-3.5 h-3.5 text-cyan-electric" />
            <span>{exporting === 'pdf' ? 'Export...' : 'Export PDF'}</span>
          </button>
        </div>
      </div>

      {exportMessage && (
        <div className="rounded-lg border border-emerald-400 bg-emerald-950/70 px-3 py-1.5 text-xs font-bold text-emerald-100">
          {exportMessage}
        </div>
      )}

      {/* Formulaire de création d'un nouvel onglet cartographique enquêteur */}
      {showNewTabForm && (
        <form
          onSubmit={handleCreateCustomTab}
          className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-cyan-electric/70 bg-[#081224] p-3 text-xs"
        >
          <input
            type="text"
            required
            value={newTabName}
            onChange={(e) => setNewTabName(e.target.value)}
            placeholder="Nom de votre onglet carte (ex. Sites Seveso 64, Survols drones, Enquête Alpha)..."
            className="stitch-input flex-1 min-w-[220px] py-1.5 text-xs"
          />
          <div className="flex items-center gap-1">
            {CUSTOM_TAB_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                onClick={() => setNewTabColor(c.hex)}
                title={c.label}
                className={`h-6 w-6 rounded-full border-2 cursor-pointer ${
                  newTabColor === c.hex ? 'border-white scale-110' : 'border-slate-600'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
          <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={newTabShowOsint}
              onChange={(e) => setNewTabShowOsint(e.target.checked)}
              className="accent-cyan-400"
            />
            Fond OSINT visible
          </label>
          <button type="submit" className="stitch-btn-primary py-1.5 px-3 text-xs">
            Créer l&apos;onglet
          </button>
          <button
            type="button"
            onClick={() => setShowNewTabForm(false)}
            className="stitch-btn py-1.5 px-2.5 text-xs"
          >
            Annuler
          </button>
        </form>
      )}

      {/* Barre d'outils de l'onglet personnalisé actif (placement de points, géocodage, renommage, suppression) */}
      {activeCustomTab && (
        <div className="space-y-2 rounded-xl border-2 border-slate-600 bg-[#0B1528] p-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="h-3 w-3 rotate-45 rounded-[2px] border border-white"
                style={{ backgroundColor: activeCustomTab.color }}
              />
              {renamingTabId === activeCustomTab.id ? (
                <div className="inline-flex items-center gap-1">
                  <input
                    type="text"
                    value={renameDraft}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    className="stitch-input py-0.5 px-2 text-xs w-48"
                  />
                  <button
                    type="button"
                    onClick={() => handleRenameTab(activeCustomTab.id)}
                    className="rounded border border-emerald-400 bg-emerald-950/70 p-1 text-emerald-200 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRenamingTabId(null)}
                    className="rounded border border-slate-500 bg-slate-800 p-1 text-slate-300 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <strong className="text-white">Onglet enquêteur : {activeCustomTab.name}</strong>
              )}

              <button
                type="button"
                onClick={() => setPlacingPinMode((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border-2 px-2.5 py-1 text-[11px] font-extrabold cursor-pointer ${
                  placingPinMode
                    ? 'border-amber-400 bg-amber-600/35 text-amber-100 animate-pulse'
                    : 'border-cyan-electric bg-cyan-500/20 text-white hover:bg-cyan-500/35'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                {placingPinMode
                  ? 'Cliquez sur la carte pour poser le repère...'
                  : '+ Placer un point sur la carte'}
              </button>

              <form onSubmit={handleGeocodePin} className="inline-flex items-center gap-1">
                <input
                  type="text"
                  value={geocodeQuery}
                  onChange={(e) => setGeocodeQuery(e.target.value)}
                  placeholder="Ou placer par ville / adresse..."
                  className="stitch-input py-1 px-2 text-[11px] w-44"
                />
                <button
                  type="submit"
                  disabled={geocoding}
                  className="rounded-lg border border-slate-500 bg-obsidian-900 px-2 py-1 text-[11px] font-bold text-cyan-200 hover:border-cyan-electric cursor-pointer"
                >
                  <Search className="w-3 h-3" />
                </button>
              </form>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleToggleOsintBackground(activeCustomTab.id)}
                className="inline-flex items-center gap-1 rounded border border-slate-500 bg-obsidian-900 px-2 py-1 text-[11px] font-bold text-slate-200 hover:border-cyan-electric cursor-pointer"
                title="Afficher ou masquer les signets OSINT automatiques sur cet onglet"
              >
                {activeCustomTab.showOsintBackground ? (
                  <Eye className="w-3 h-3 text-cyan-electric" />
                ) : (
                  <EyeOff className="w-3 h-3 text-slate-400" />
                )}
                Fond OSINT
              </button>
              <button
                type="button"
                onClick={() => {
                  setRenamingTabId(activeCustomTab.id);
                  setRenameDraft(activeCustomTab.name);
                }}
                className="rounded border border-slate-500 bg-obsidian-900 p-1 text-slate-200 hover:border-cyan-electric cursor-pointer"
                title="Renommer cet onglet"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteTab(activeCustomTab.id)}
                className="rounded border border-red-500/80 bg-red-950/60 p-1 text-red-200 hover:bg-red-800 cursor-pointer"
                title="Supprimer cet onglet personnalisé"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Formulaire rapide de saisie d'un repère enquêteur */}
          {pinDraft && (
            <form
              onSubmit={handleSavePinDraft}
              className="grid grid-cols-1 gap-2 rounded-lg border border-cyan-electric/60 bg-[#071020] p-2.5 sm:grid-cols-12"
            >
              <input
                type="text"
                required
                value={pinDraft.title}
                onChange={(e) => setPinDraft({ ...pinDraft, title: e.target.value })}
                placeholder="Libellé du point (ex. Site Safran Bordes, Observation drone 23h)..."
                className="stitch-input py-1 text-xs sm:col-span-4"
              />
              <select
                value={pinDraft.category}
                onChange={(e) =>
                  setPinDraft({
                    ...pinDraft,
                    category: e.target.value as CustomMapPin['category']
                  })
                }
                className="stitch-input py-1 text-xs sm:col-span-3"
              >
                {CUSTOM_PIN_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat} className="bg-obsidian-900">
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={pinDraft.notes}
                onChange={(e) => setPinDraft({ ...pinDraft, notes: e.target.value })}
                placeholder="Note d'enquête / observation..."
                className="stitch-input py-1 text-xs sm:col-span-3"
              />
              <div className="flex items-center gap-1 sm:col-span-2">
                <button type="submit" className="stitch-btn-primary flex-1 py-1 text-xs">
                  Poser
                </button>
                <button
                  type="button"
                  onClick={() => setPinDraft(null)}
                  className="stitch-btn py-1 px-2 text-xs"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          )}

          {/* Liste compacte des repères placés sur cet onglet */}
          {activeCustomTab.pins.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {activeCustomTab.pins.map((pin) => (
                <span
                  key={pin.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-obsidian-900 px-2 py-0.5 text-[11px] text-slate-100"
                >
                  <button
                    type="button"
                    onClick={() => mapRef.current?.setView([pin.lat, pin.lng], 11, { animate: false })}
                    className="font-bold hover:text-cyan-electric cursor-pointer"
                    title={`${pin.category} · ${pin.notes || 'Centrer la carte sur ce repère'}`}
                  >
                    ★ {pin.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePin(activeCustomTab.id, pin.id)}
                    className="text-red-300 hover:text-red-100 cursor-pointer"
                    title="Retirer ce repère"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Conteneur capturé lors de l'export PNG / PDF */}
      <div
        ref={exportWrapRef}
        className={`relative isolate z-0 overflow-hidden rounded-xl border-2 border-slate-700 bg-obsidian-950 ${
          placingPinMode ? 'ring-2 ring-amber-400 cursor-crosshair' : ''
        }`}
      >
        <div ref={containerRef} className={`w-full ${heightClass}`} />

        {/* Bandeau supérieur gauche : fenêtre temporelle active */}
        {mapWindowBadge && (
          <div className="absolute left-12 top-3 z-[400] flex flex-wrap items-center gap-2 rounded-lg border-2 border-cyan-electric/70 bg-obsidian-900/95 px-2.5 py-1 text-[11px] font-bold text-slate-100 shadow-lg backdrop-blur-sm">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{activeCustomTab ? `${activeCustomTab.name} · ` : ''}{mapWindowBadge}</span>
            <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-cyan-200">
              {showOsintMarkers ? `${incidents.length} OSINT` : 'Fond OSINT masqué'}
              {activeCustomTab ? ` · ${activeCustomTab.pins.length} repère(s)` : ''}
            </span>
            {archivedCount > 0 && onShowAllHistory && showOsintMarkers && (
              <button
                type="button"
                data-export-ignore="true"
                onClick={onShowAllHistory}
                className="rounded border border-amber-400/80 bg-amber-950/60 px-2 py-0.5 text-[10px] font-extrabold text-amber-200 hover:bg-amber-800/60 cursor-pointer"
                title="Réafficher aussi les faits antérieurs au dernier dimanche 23h"
              >
                +{archivedCount} archivé(s) · Voir
              </button>
            )}
          </div>
        )}

        {/* Sélecteur de fond de carte (ignoré lors de l'export image) */}
        <div
          data-export-ignore="true"
          className="absolute right-3 top-3 z-[400] flex items-center gap-1 rounded-lg border-2 border-slate-600 bg-obsidian-900/95 p-1 shadow-lg backdrop-blur-sm"
        >
          {(
            [
              { id: 'dark', label: 'Google Sombre' },
              { id: 'roadmap', label: 'Google Plan' },
              { id: 'hybrid', label: 'Satellite' },
              { id: 'carto-hd', label: 'Carto HD' }
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMapStyle(opt.id)}
              className={`rounded-md border px-2 py-1 text-[11px] font-extrabold transition-all cursor-pointer ${
                mapStyle === opt.id
                  ? 'border-cyan-electric bg-cyan-500/20 text-white'
                  : 'border-transparent bg-transparent text-slate-300 hover:border-slate-500 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Légende complète explicative + Statut rafraîchissement Dimanche 23h FR */}
        <div className="absolute bottom-3 left-3 right-3 z-[400] flex flex-wrap items-end justify-between gap-2 pointer-events-none">
          <div className="pointer-events-auto max-w-md rounded-xl border-2 border-slate-600/95 bg-obsidian-900/95 px-3 py-2 text-[11px] text-slate-100 shadow-xl backdrop-blur-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-cyan-electric">
                <Info className="w-3.5 h-3.5" />
                Légende de la carte
              </span>
              <button
                type="button"
                data-export-ignore="true"
                onClick={() => setLegendExpanded((v) => !v)}
                className="text-[10px] font-bold text-slate-300 underline hover:text-white cursor-pointer"
              >
                {legendExpanded ? 'Réduire' : 'Déplier'}
              </button>
            </div>

            {legendExpanded && (
              <div className="mt-1.5 grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 text-[10.5px]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 shrink-0 rounded-full border border-red-200 bg-red-500" />
                  <span><strong>Critique</strong> / Source veillée (chiffre = sensibilité /100)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 shrink-0 rounded-full border border-amber-200 bg-amber-500" />
                  <span><strong>Vigilance</strong> (signal à recouper)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 shrink-0 rounded-full border border-emerald-200 bg-emerald-500" />
                  <span><strong>Confirmé</strong> / Bulletin officiel</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 shrink-0 rounded-full border border-violet-200 bg-violet-600" />
                  <span><strong>Blog IE</strong> (BITD, Cyber, OSINT)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 shrink-0 rounded-full border border-fuchsia-200 bg-fuchsia-600" />
                  <span><strong>Revendication</strong> (rançongiciel / site)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-3 w-3 shrink-0 rotate-45 rounded-[2px] border border-white"
                    style={{ backgroundColor: activeCustomTab?.color || '#00E5FF' }}
                  />
                  <span>
                    <strong>Repère enquêteur</strong>
                    {activeCustomTab ? ` (${activeCustomTab.name})` : ' (onglets perso)'}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 sm:col-span-2 text-slate-300 pt-0.5 border-t border-slate-700/80">
                  <span className="inline-block h-2.5 w-4 shrink-0 rounded border-2 border-cyan-electric bg-cyan-500/15" />
                  <span>
                    Contour cyan = périmètre focalisé · Zone grisée = hors périmètre · Halo pulsant = fait récent (&lt;36 h)
                  </span>
                </span>
              </div>
            )}
          </div>

          <div
            data-export-ignore="true"
            className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-lg border border-cyan-electric/60 bg-obsidian-900/95 px-2.5 py-1 text-[11px] font-bold text-slate-100 backdrop-blur-sm"
          >
            <CalendarClock className="w-3.5 h-3.5 text-cyan-electric shrink-0" />
            <span>
              Purge auto : <strong className="text-cyan-electric">{nextMapRefreshLabel}</strong>
              {mapLastRefreshedAt ? ` · Sync : ${formatParisTime(mapLastRefreshedAt)}` : ''}
            </span>
            {onManualMapRefresh && (
              <button
                type="button"
                onClick={onManualMapRefresh}
                className="inline-flex items-center gap-1 rounded border border-cyan-electric/80 bg-cyan-500/20 px-2 py-0.5 text-[10px] font-extrabold text-white hover:bg-cyan-500/35 cursor-pointer"
                title="Rafraîchir immédiatement les tuiles et les marqueurs"
              >
                <RefreshCw className="w-3 h-3 text-cyan-electric" />
                Rafraîchir Maps
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
