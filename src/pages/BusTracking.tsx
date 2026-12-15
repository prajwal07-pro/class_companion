import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import { Icon, LatLngExpression } from 'leaflet';
import { Clock, MapPin } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { COLLECTIONS } from '@/schema/constants';
import { getCampusCenter } from '@/lib/config';
import { toSafeDate } from '@/schema/normalize';
import 'leaflet/dist/leaflet.css';

interface BusData {
  id: string;
  busNumber: string;
  route: string;
  currentLocation?: { lat: number; lng: number } | null;
  status: string;
  eta?: string | null;
  driverName?: string;
  driver?: string;
  lastLocationUpdate?: unknown;
}

const campusCenter: LatLngExpression = getCampusCenter(import.meta.env);

const hasValidCoords = (bus: BusData | null): bus is BusData & { currentLocation: { lat: number; lng: number } } =>
  Boolean(
    bus?.currentLocation &&
      typeof bus.currentLocation.lat === 'number' &&
      typeof bus.currentLocation.lng === 'number' &&
      Number.isFinite(bus.currentLocation.lat) &&
      Number.isFinite(bus.currentLocation.lng)
  );

const createBusIcon = (status: string) => {
  const isMoving = String(status).toUpperCase() === 'MOVING';
  const color = isMoving ? '#22c55e' : '#f59e0b';
  return new Icon({
    iconUrl: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${color}" width="32" height="32"><rect x="3" y="4" width="18" height="14" rx="2" fill="${color}"/><circle cx="7" cy="18" r="2" fill="#333"/><circle cx="17" cy="18" r="2" fill="#333"/></svg>`)}`,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -32],
  });
};

function MapUpdater({ selectedBus }: { selectedBus: BusData | null }) {
  const map = useMap();
  useEffect(() => {
    if (hasValidCoords(selectedBus)) {
      map.flyTo([selectedBus.currentLocation.lat, selectedBus.currentLocation.lng], 16);
    }
  }, [selectedBus, map]);
  return null;
}

export default function BusTracking() {
  const [buses, setBuses] = useState<BusData[]>([]);
  const [selectedBus, setSelectedBus] = useState<BusData | null>(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, COLLECTIONS.BUSES), (snapshot) => {
      const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as BusData));
      setBuses(list);
      setSelectedBus((prev) => (prev ? list.find((b) => b.id === prev.id) || null : null));
    });
    return () => unsubscribe();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Bus Tracking</h1>
          <p className="text-muted-foreground">Real-time GPS location of campus buses</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2 overflow-hidden">
          <CardContent className="p-0">
            <div className="h-[400px] lg:h-[500px]">
              <MapContainer center={campusCenter} zoom={15} className="h-full w-full">
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution={'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'} />
                <MapUpdater selectedBus={selectedBus} />
                {buses.filter(hasValidCoords).map((bus) => (
                  <Marker
                    key={bus.id}
                    position={[bus.currentLocation.lat, bus.currentLocation.lng]}
                    icon={createBusIcon(bus.status)}
                  >
                    <Popup>
                      <strong>{bus.busNumber}</strong>
                      <p>{bus.route}</p>
                      <p className="text-xs">Status: {String(bus.status).toUpperCase()}</p>
                    </Popup>
                  </Marker>
                ))}
              </MapContainer>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <h2 className="font-semibold text-foreground">Available Buses</h2>
          {buses.length === 0 ? (
            <Card>
              <CardContent className="pt-4 text-sm text-muted-foreground">
                No buses are registered yet.
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {buses.map((bus) => {
                const updatedAt = toSafeDate(bus.lastLocationUpdate);
                const isStale = !updatedAt || Date.now() - updatedAt.getTime() > 5 * 60_000;
                const statusUpper = String(bus.status || 'STOPPED').toUpperCase();

                return (
                  <Card
                    key={bus.id}
                    className={`cursor-pointer ${selectedBus?.id === bus.id ? 'ring-2 ring-primary' : ''}`}
                    onClick={() => setSelectedBus(bus)}
                  >
                    <CardContent className="pt-4 space-y-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <h3 className="font-semibold">{bus.busNumber}</h3>
                          <p className="text-xs text-muted-foreground">{bus.route}</p>
                        </div>
                        <Badge variant={!isStale && statusUpper === 'MOVING' ? 'default' : 'secondary'}>
                          {isStale ? 'GPS STALE' : statusUpper}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {hasValidCoords(bus) ? (isStale ? 'Last known GPS' : 'GPS Active') : 'GPS Unavailable'}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {updatedAt
                            ? `${updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${isStale ? ' (Stale)' : ''}`
                            : 'No signal yet'}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
