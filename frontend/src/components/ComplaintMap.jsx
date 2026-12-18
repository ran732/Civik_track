import { useEffect } from 'react';
import L from 'leaflet';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { Link } from 'react-router-dom';
import { StatusBadge } from './StatusBadge';

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

function RecenterMap({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.setView(center);
    }
  }, [center, map]);
  return null;
}

function ClickHandler({ onPick }) {
  useMapEvents({
    click(e) {
      if (onPick) {
        onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    },
  });
  return null;
}

export default function ComplaintMap({
  center = [28.613939, 77.209021],
  zoom = 14,
  height = '380px',
  complaints = [],
  pickedPosition = null,
  onPick = null,
  radiusMeters = null,
}) {
  return (
    <MapContainer center={center} zoom={zoom} style={{ height }} scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <RecenterMap center={center} />
      {onPick && <ClickHandler onPick={onPick} />}

      {pickedPosition && (
        <Marker position={pickedPosition}>
          <Popup>Selected Issue Location</Popup>
        </Marker>
      )}

      {radiusMeters && center && (
        <Circle
          center={center}
          radius={radiusMeters}
          pathOptions={{ color: '#1d5d9b', fillOpacity: 0.08 }}
        />
      )}

      {complaints.map((c) => (
        <Marker key={c.id} position={[Number(c.latitude), Number(c.longitude)]}>
          <Popup>
            <div className="small">
              <div className="fw-bold">{c.tracking_code}</div>
              <div className="mb-1">{c.title}</div>
              <div className="mb-2">
                <StatusBadge status={c.status} />
              </div>
              <Link to={`/complaints/${c.id}`} className="btn btn-primary btn-sm py-0 px-2">
                View Details
              </Link>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
