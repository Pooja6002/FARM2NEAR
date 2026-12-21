import { MapContainer, Marker, Popup, TileLayer, Circle } from 'react-leaflet';
import L from 'leaflet';
import { CHENNAI_DEFAULT_CENTER } from '@farm2near/shared';
import { Link } from 'react-router-dom';

// Fix default Leaflet marker icons in Vite builds
const farmIcon = L.divIcon({
  className: 'custom-farm-marker',
  html: `<div style="width:28px;height:28px;border-radius:9999px;background:#2E7D32;border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:#fff;font-size:13px;font-weight:700;">F</div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

const centerIcon = L.divIcon({
  className: 'custom-center-marker',
  html: `<div style="width:16px;height:16px;border-radius:9999px;background:#E76F51;border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

export interface MapMarkerItem {
  id: string;
  title: string;
  subtitle?: string;
  lat: number;
  lng: number;
  distanceKm?: number | null;
  href?: string;
}

const TILE_URL =
  import.meta.env.VITE_MAP_TILE_URL?.trim() || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

export function FarmMap({
  center = CHENNAI_DEFAULT_CENTER,
  radiusKm,
  markers,
  heightClass = 'h-80',
}: {
  center?: { lat: number; lng: number };
  radiusKm?: number;
  markers: MapMarkerItem[];
  heightClass?: string;
}) {
  return (
    <div className={`overflow-hidden rounded-2xl border border-border-soft bg-surface shadow-sm ${heightClass}`}>
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={radiusKm && radiusKm <= 10 ? 12 : radiusKm && radiusKm <= 20 ? 11 : 10}
        className="h-full w-full z-0"
        scrollWheelZoom={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url={TILE_URL}
        />
        <Marker position={[center.lat, center.lng]} icon={centerIcon}>
          <Popup>Your selected location</Popup>
        </Marker>
        {radiusKm && (
          <Circle
            center={[center.lat, center.lng]}
            radius={radiusKm * 1000}
            pathOptions={{ color: '#2E7D32', fillColor: '#2E7D32', fillOpacity: 0.08, weight: 1.5 }}
          />
        )}
        {markers.map((m) => (
          <Marker key={m.id} position={[m.lat, m.lng]} icon={farmIcon}>
            <Popup>
              <div className="space-y-1 text-xs">
                <p className="font-bold text-farm-green-dark">{m.title}</p>
                {m.subtitle && <p className="text-ink-muted">{m.subtitle}</p>}
                {m.distanceKm !== null && m.distanceKm !== undefined && (
                  <p className="font-semibold text-accent-deep">{m.distanceKm} km away</p>
                )}
                {m.href && (
                  <Link to={m.href} className="inline-block font-semibold text-farm-green underline">
                    View details
                  </Link>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
