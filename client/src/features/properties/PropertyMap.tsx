import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Link } from 'react-router-dom';
import type { Property, PropertySearchParams } from '@shared';
import { Button, IconButton } from '@/components/ui';
import { ROUTES } from '@/App';
import { formatCurrency } from '@/utils/format';
import { cn } from '@/utils/classNames';
import { coverImage } from './PropertyCard';
import { PriceTag } from './PriceTag';

/**
 * Dependency-free map: an equirectangular projection of lat/lng onto the
 * container, drawn as an SVG "street grid" with HTML pins on top. Supports
 * drag-to-pan, wheel/button zoom, greedy pin clustering, hover sync with the
 * results list, and "search this area" (emits bounds).
 */

export type MapBounds = NonNullable<PropertySearchParams['bounds']>;

export interface PropertyMapProps {
  properties: Property[];
  selectedId?: string | null;
  highlightedId?: string | null;
  onSelect?: (id: string | null) => void;
  onHoverChange?: (id: string | null) => void;
  /** When provided, a "Search this area" button appears after the user pans/zooms. */
  onSearchArea?: (bounds: MapBounds) => void;
  height?: number | string;
  /** Static single-location map (detail page). */
  compact?: boolean;
  className?: string;
}

interface Viewport {
  lat: number;
  lng: number;
  /** Visible latitude span in degrees. */
  latSpan: number;
}

interface Size {
  width: number;
  height: number;
}

const MIN_LAT_SPAN = 0.002;
const MAX_LAT_SPAN = 60;
const CLUSTER_RADIUS = 34;

function cosLat(lat: number): number {
  return Math.max(0.2, Math.cos((lat * Math.PI) / 180));
}

/** Fit a viewport around a set of points with padding. */
export function fitViewport(points: Array<{ lat: number; lng: number }>, size: Size): Viewport {
  if (points.length === 0) return { lat: 39.5, lng: -98.35, latSpan: 30 };
  let north = -90;
  let south = 90;
  let east = -180;
  let west = 180;
  for (const p of points) {
    north = Math.max(north, p.lat);
    south = Math.min(south, p.lat);
    east = Math.max(east, p.lng);
    west = Math.min(west, p.lng);
  }
  const lat = (north + south) / 2;
  const lng = (east + west) / 2;
  const aspect = size.height > 0 ? size.width / size.height : 1.5;
  const latFromLng = ((east - west) * cosLat(lat)) / aspect;
  const latSpan = Math.min(MAX_LAT_SPAN, Math.max(MIN_LAT_SPAN * 4, (north - south) * 1.35, latFromLng * 1.35));
  return { lat, lng, latSpan: points.length === 1 ? 0.02 : latSpan };
}

export function viewportBounds(v: Viewport, size: Size): MapBounds {
  const aspect = size.height > 0 ? size.width / size.height : 1.5;
  const lngSpan = (v.latSpan * aspect) / cosLat(v.lat);
  return {
    north: v.lat + v.latSpan / 2,
    south: v.lat - v.latSpan / 2,
    east: v.lng + lngSpan / 2,
    west: v.lng - lngSpan / 2,
  };
}

export function project(lat: number, lng: number, b: MapBounds, size: Size): { x: number; y: number } {
  return {
    x: ((lng - b.west) / (b.east - b.west)) * size.width,
    y: ((b.north - lat) / (b.north - b.south)) * size.height,
  };
}

interface Cluster {
  key: string;
  x: number;
  y: number;
  members: Property[];
}

/** Greedy pixel-space clustering: each pin joins the first cluster within radius. */
export function clusterPins(items: Array<{ p: Property; x: number; y: number }>, radius = CLUSTER_RADIUS): Cluster[] {
  const clusters: Cluster[] = [];
  for (const item of items) {
    const hit = clusters.find((c) => Math.hypot(c.x - item.x, c.y - item.y) < radius);
    if (hit) {
      hit.members.push(item.p);
      const n = hit.members.length;
      hit.x = (hit.x * (n - 1) + item.x) / n;
      hit.y = (hit.y * (n - 1) + item.y) / n;
    } else {
      clusters.push({ key: item.p.id, x: item.x, y: item.y, members: [item.p] });
    }
  }
  return clusters;
}

/** Pick a "nice" grid step (in degrees) so roughly 6-12 lines are visible. */
function gridStep(span: number): number {
  const raw = span / 8;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / pow;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pow;
}

function MapBackground({ bounds, size }: { bounds: MapBounds; size: Size }) {
  const latStep = gridStep(bounds.north - bounds.south);
  const lngStep = gridStep(bounds.east - bounds.west);
  const lines: JSX.Element[] = [];
  const firstLat = Math.ceil(bounds.south / latStep) * latStep;
  for (let lat = firstLat, i = 0; lat <= bounds.north && i < 60; lat += latStep, i++) {
    const { y } = project(lat, bounds.west, bounds, size);
    const major = Math.round(lat / latStep) % 4 === 0;
    lines.push(
      <line key={`lat${i}`} x1={0} x2={size.width} y1={y} y2={y} className={cn('map__road', { 'map__road--major': major })} />,
    );
  }
  const firstLng = Math.ceil(bounds.west / lngStep) * lngStep;
  for (let lng = firstLng, i = 0; lng <= bounds.east && i < 60; lng += lngStep, i++) {
    const { x } = project(bounds.north, lng, bounds, size);
    const major = Math.round(lng / lngStep) % 4 === 0;
    lines.push(
      <line key={`lng${i}`} y1={0} y2={size.height} x1={x} x2={x} className={cn('map__road', { 'map__road--major': major })} />,
    );
  }
  // Decorative "parks": deterministic blocks anchored to the grid so they pan with it.
  const parks: JSX.Element[] = [];
  for (let lat = firstLat, i = 0; lat <= bounds.north && i < 30; lat += latStep, i++) {
    for (let lng = firstLng, j = 0; lng <= bounds.east && j < 30; lng += lngStep, j++) {
      const seed = Math.abs(Math.round(lat / latStep) * 31 + Math.round(lng / lngStep) * 17) % 11;
      if (seed !== 3) continue;
      const a = project(lat + latStep, lng, bounds, size);
      const b = project(lat, lng + lngStep, bounds, size);
      parks.push(
        <rect key={`park${i}-${j}`} x={a.x + 4} y={a.y + 4} width={Math.max(0, b.x - a.x - 8)} height={Math.max(0, b.y - a.y - 8)} rx={6} className="map__park" />,
      );
    }
  }
  return (
    <svg className="map__bg" width={size.width} height={size.height} aria-hidden="true">
      <rect width={size.width} height={size.height} className="map__land" />
      {parks}
      {lines}
    </svg>
  );
}

export function PropertyMap({
  properties,
  selectedId = null,
  highlightedId = null,
  onSelect,
  onHoverChange,
  onSearchArea,
  height = 480,
  compact = false,
  className,
}: PropertyMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [moved, setMoved] = useState(false);
  const [internalSelected, setInternalSelected] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; v: Viewport; dragged: boolean } | null>(null);

  const located = useMemo(
    () => properties.filter((p) => Number.isFinite(p.address.lat) && Number.isFinite(p.address.lng)),
    [properties],
  );
  const selected = selectedId ?? internalSelected;
  const select = useCallback(
    (id: string | null) => {
      setInternalSelected(id);
      onSelect?.(id);
    },
    [onSelect],
  );

  // Track container size.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Refit whenever the set of properties changes.
  const pointsKey = located.map((p) => p.id).join(',');
  const fit = useCallback(() => {
    if (size.width === 0) return;
    setViewport(fitViewport(located.map((p) => p.address), size));
    setMoved(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointsKey, size.width > 0]);
  useEffect(fit, [fit]);

  const zoomBy = useCallback((factor: number) => {
    setViewport((v) => (v ? { ...v, latSpan: Math.min(MAX_LAT_SPAN, Math.max(MIN_LAT_SPAN, v.latSpan / factor)) } : v));
    setMoved(true);
  }, []);

  // Native wheel listener so we can preventDefault (React's is passive).
  useEffect(() => {
    const el = containerRef.current;
    if (!el || compact) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.25 : 0.8);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomBy, compact]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (compact || !viewport || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, a')) return;
    drag.current = { x: e.clientX, y: e.clientY, v: viewport, dragged: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || size.height === 0) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.dragged && Math.hypot(dx, dy) < 4) return;
    d.dragged = true;
    const degPerPxLat = d.v.latSpan / size.height;
    const degPerPxLng = degPerPxLat / cosLat(d.v.lat);
    setViewport({ ...d.v, lat: d.v.lat + dy * degPerPxLat, lng: d.v.lng - dx * degPerPxLng });
    setMoved(true);
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    if (d && !d.dragged && !(e.target as HTMLElement).closest('button, a, .map__popup')) select(null);
  };

  const bounds = viewport && size.width > 0 ? viewportBounds(viewport, size) : null;

  const clusters = useMemo(() => {
    if (!bounds) return [];
    const projected = located.map((p) => ({ p, ...project(p.address.lat, p.address.lng, bounds, size) }));
    const visible = projected.filter((i) => i.x > -40 && i.x < size.width + 40 && i.y > -40 && i.y < size.height + 40);
    return compact ? visible.map((i) => ({ key: i.p.id, x: i.x, y: i.y, members: [i.p] })) : clusterPins(visible);
  }, [bounds, located, size, compact]);

  const selectedProperty = located.find((p) => p.id === selected) ?? null;
  const popupPos = selectedProperty && bounds ? project(selectedProperty.address.lat, selectedProperty.address.lng, bounds, size) : null;

  const zoomToCluster = (c: Cluster) => {
    if (!viewport) return;
    const fitted = fitViewport(c.members.map((m) => m.address), size);
    setViewport({ ...fitted, latSpan: Math.max(MIN_LAT_SPAN, Math.min(fitted.latSpan, viewport.latSpan / 2.5)) });
    setMoved(true);
  };

  return (
    <div
      ref={containerRef}
      className={cn('map', { 'map--compact': compact, 'map--dragging': !!drag.current?.dragged }, className)}
      style={{ height }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (drag.current = null)}
      role="region"
      aria-label="Property map"
    >
      {bounds && <MapBackground bounds={bounds} size={size} />}

      {clusters.map((c) => {
        if (c.members.length > 1) {
          return (
            <button
              key={`c-${c.key}`}
              type="button"
              className="map__cluster"
              style={{ left: c.x, top: c.y }}
              onClick={() => zoomToCluster(c)}
              aria-label={`${c.members.length} properties, zoom in`}
            >
              {c.members.length}
            </button>
          );
        }
        const p = c.members[0];
        const active = p.id === selected || p.id === highlightedId;
        return (
          <button
            key={p.id}
            type="button"
            className={cn('map__pin', { 'map__pin--active': active, 'map__pin--dot': compact })}
            style={{ left: c.x, top: c.y, zIndex: active ? 3 : 1 }}
            onClick={() => select(p.id === selected ? null : p.id)}
            onMouseEnter={() => onHoverChange?.(p.id)}
            onMouseLeave={() => onHoverChange?.(null)}
            onFocus={() => onHoverChange?.(p.id)}
            onBlur={() => onHoverChange?.(null)}
            aria-label={`${p.title}, ${formatCurrency(p.price)}`}
            aria-pressed={p.id === selected}
          >
            {compact ? <span className="map__pin-dot" /> : formatCurrency(p.price, { compact: true, maximumFractionDigits: 1 })}
          </button>
        );
      })}

      {selectedProperty && popupPos && !compact && (
        <div className="map__popup" style={{ left: popupPos.x, top: popupPos.y }}>
          <Link to={ROUTES.property(selectedProperty.slug)} className="map__popup-link">
            {coverImage(selectedProperty) && <img src={coverImage(selectedProperty)!} alt="" className="map__popup-image" />}
            <div className="map__popup-body">
              <PriceTag price={selectedProperty.price} listingType={selectedProperty.listingType} size="sm" />
              <strong className="map__popup-title">{selectedProperty.title}</strong>
              <span className="map__popup-meta">
                {selectedProperty.bedrooms} bd · {selectedProperty.bathrooms} ba · {selectedProperty.areaSqft.toLocaleString('en-US')} sqft
              </span>
            </div>
          </Link>
          <IconButton icon="close" label="Close" size="sm" variant="ghost" className="map__popup-close" onClick={() => select(null)} />
        </div>
      )}

      {!compact && (
        <div className="map__controls">
          <IconButton icon="plus" label="Zoom in" size="sm" variant="secondary" onClick={() => zoomBy(1.6)} />
          <IconButton icon="minus" label="Zoom out" size="sm" variant="secondary" onClick={() => zoomBy(1 / 1.6)} />
          <IconButton icon="home" label="Fit all properties" size="sm" variant="secondary" onClick={fit} />
        </div>
      )}

      {onSearchArea && moved && bounds && (
        <Button size="sm" className="map__search-area" leftIcon="search" onClick={() => {
          onSearchArea(bounds);
          setMoved(false);
        }}>
          Search this area
        </Button>
      )}

      {located.length === 0 && <div className="map__empty">No mappable locations</div>}
      <span className="map__attribution">Schematic map · not to scale</span>
    </div>
  );
}
