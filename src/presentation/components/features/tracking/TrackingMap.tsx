// Live Order Tracking Map Component (Memoized Mapbox GL + Directions API + Non-Token Fallback)
'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { Store, Home, Bike, ExternalLink, MapPin } from 'lucide-react';

export interface Coordinates {
  lat: number;
  lng: number;
}

interface TrackingMapProps {
  userLocation: Coordinates;
  restaurantLocation: Coordinates;
  courierLocation?: Coordinates | null;
  restaurantName?: string;
  deliveryAddress?: string;
  deliveryType?: 'DELIVERY' | 'PICKUP';
  onMapLoad?: () => void;
}

export function TrackingMap({
  userLocation,
  restaurantLocation,
  courierLocation,
  restaurantName = 'Restaurant',
  deliveryAddress,
  deliveryType = 'DELIVERY',
  onMapLoad,
}: TrackingMapProps) {
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN?.trim() || '';
  const hasToken = Boolean(token);

  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const userMarker = useRef<mapboxgl.Marker | null>(null);
  const restaurantMarker = useRef<mapboxgl.Marker | null>(null);
  const courierMarker = useRef<mapboxgl.Marker | null>(null);
  const initialCoordsRef = useRef({ userLocation, restaurantLocation });
  const onMapLoadRef = useRef(onMapLoad);

  const [isMapLoaded, setIsMapLoaded] = useState(!hasToken);

  useEffect(() => {
    onMapLoadRef.current = onMapLoad;
  }, [onMapLoad]);

  // Notify parent immediately if rendering non-token fallback
  useEffect(() => {
    if (!hasToken) {
      onMapLoadRef.current?.();
    }
  }, [hasToken]);

  const createMarkerElement = useCallback((type: 'user' | 'restaurant' | 'courier') => {
    const el = document.createElement('div');
    el.className = 'replate-tracking-marker';

    const styles: Record<string, { bg: string; icon: string; size: string }> = {
      user: { bg: '#3B82F6', icon: '🏠', size: '40px' },
      restaurant: { bg: '#F59E0B', icon: '🍽️', size: '40px' },
      courier: { bg: '#16A34A', icon: '🛵', size: '46px' },
    };

    const { bg, icon, size } = styles[type];
    el.innerHTML = `
      <div style="
        width: ${size};
        height: ${size};
        background: ${bg};
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: ${type === 'courier' ? '22px' : '18px'};
        box-shadow: 0 4px 14px rgba(0,0,0,0.35);
        border: 3px solid white;
      ">
        ${icon}
      </div>
    `;
    return el;
  }, []);

  // Initialize Mapbox GL ONCE per mount — never recreate WebGL on coordinate updates!
  useEffect(() => {
    if (!hasToken || !mapContainer.current || mapRef.current) return;

    mapboxgl.accessToken = token;
    const { userLocation: u, restaurantLocation: r } = initialCoordsRef.current;
    const centerLat = (u.lat + r.lat) / 2;
    const centerLng = (u.lng + r.lng) / 2;

    const map = new mapboxgl.Map({
      container: mapContainer.current,
      style: 'mapbox://styles/mapbox/dark-v11',
      center: [centerLng, centerLat],
      zoom: 13.5,
      pitch: 35,
    });

    map.on('load', () => {
      setIsMapLoaded(true);
      onMapLoadRef.current?.();

      map.addSource('route', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: [
              [r.lng, r.lat],
              [u.lng, u.lat],
            ],
          },
        },
      });

      map.addLayer({
        id: 'route',
        type: 'line',
        source: 'route',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: {
          'line-color': '#22C55E',
          'line-width': 4.5,
          'line-opacity': 0.88,
        },
      });
    });

    map.addControl(new mapboxgl.NavigationControl(), 'bottom-right');
    mapRef.current = map;

    return () => {
      userMarker.current?.remove();
      restaurantMarker.current?.remove();
      courierMarker.current?.remove();
      userMarker.current = null;
      restaurantMarker.current = null;
      courierMarker.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [hasToken, token]);

  // Fetch real Mapbox Directions road geometry whenever origin/destination change
  const restLat = restaurantLocation.lat;
  const restLng = restaurantLocation.lng;
  const userLat = userLocation.lat;
  const userLng = userLocation.lng;

  useEffect(() => {
    if (!hasToken || !isMapLoaded || !mapRef.current || deliveryType === 'PICKUP') return;
    let active = true;

    const fetchDirections = async () => {
      try {
        const res = await fetch(
          `https://api.mapbox.com/directions/v5/mapbox/driving/${restLng},${restLat};${userLng},${userLat}?geometries=geojson&access_token=${encodeURIComponent(
            token
          )}`
        );
        if (!res.ok || !active) return;
        const data = await res.json();
        const geometry = data.routes?.[0]?.geometry;
        const source = mapRef.current?.getSource('route') as mapboxgl.GeoJSONSource | undefined;
        if (geometry && source) {
          source.setData({
            type: 'Feature',
            properties: {},
            geometry,
          });
        }
      } catch {
        // Retain straight fallback line
      }
    };

    fetchDirections();
    return () => {
      active = false;
    };
  }, [hasToken, token, isMapLoaded, restLat, restLng, userLat, userLng, deliveryType]);

  // Sync user marker
  useEffect(() => {
    if (!hasToken || !mapRef.current || !isMapLoaded || deliveryType === 'PICKUP') return;
    if (userMarker.current) {
      userMarker.current.setLngLat([userLng, userLat]);
    } else {
      userMarker.current = new mapboxgl.Marker({
        element: createMarkerElement('user'),
        anchor: 'center',
      })
        .setLngLat([userLng, userLat])
        .setPopup(new mapboxgl.Popup().setHTML('<strong>Delivery Address</strong>'))
        .addTo(mapRef.current);
    }
  }, [hasToken, isMapLoaded, userLat, userLng, deliveryType, createMarkerElement]);

  // Sync restaurant marker
  useEffect(() => {
    if (!hasToken || !mapRef.current || !isMapLoaded) return;
    if (restaurantMarker.current) {
      restaurantMarker.current.setLngLat([restLng, restLat]);
    } else {
      restaurantMarker.current = new mapboxgl.Marker({
        element: createMarkerElement('restaurant'),
        anchor: 'center',
      })
        .setLngLat([restLng, restLat])
        .setPopup(new mapboxgl.Popup().setHTML(`<strong>${restaurantName}</strong>`))
        .addTo(mapRef.current);
    }
  }, [hasToken, isMapLoaded, restLat, restLng, restaurantName, createMarkerElement]);

  // Sync live courier GPS marker
  const courierLat = courierLocation?.lat;
  const courierLng = courierLocation?.lng;

  useEffect(() => {
    if (
      !hasToken ||
      !mapRef.current ||
      !isMapLoaded ||
      courierLat === undefined ||
      courierLng === undefined
    ) {
      return;
    }

    if (courierMarker.current) {
      courierMarker.current.setLngLat([courierLng, courierLat]);
    } else {
      courierMarker.current = new mapboxgl.Marker({
        element: createMarkerElement('courier'),
        anchor: 'center',
      })
        .setLngLat([courierLng, courierLat])
        .setPopup(new mapboxgl.Popup().setHTML('<strong>Your Courier (Live GPS)</strong>'))
        .addTo(mapRef.current);
    }

    mapRef.current.panTo([courierLng, courierLat], { duration: 900 });
  }, [hasToken, isMapLoaded, courierLat, courierLng, createMarkerElement]);

  // Clean dark visual route canvas when Mapbox token is not configured (never stuck loading!)
  if (!hasToken) {
    const mapsHref =
      deliveryType === 'PICKUP'
        ? `https://www.google.com/maps/search/?api=1&query=${restLat},${restLng}`
        : `https://www.google.com/maps/dir/?api=1&origin=${restLat},${restLng}&destination=${userLat},${userLng}`;

    return (
      <div className="w-full h-full bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 flex flex-col items-center justify-center p-6 pb-72 text-white relative overflow-hidden">
        <div className="absolute inset-0 opacity-15 pointer-events-none">
          <div className="absolute top-16 left-12 w-64 h-64 rounded-full bg-emerald-500 blur-3xl" />
          <div className="absolute bottom-32 right-12 w-72 h-72 rounded-full bg-blue-500 blur-3xl" />
        </div>

        <div className="relative z-10 w-full max-w-lg bg-white/10 backdrop-blur-md border border-white/15 rounded-3xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-amber-500 flex items-center justify-center flex-shrink-0 shadow-lg">
                <Store className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-wider text-emerald-200 font-semibold">
                  Kitchen
                </p>
                <p className="font-bold text-sm truncate">{restaurantName}</p>
              </div>
            </div>

            {deliveryType === 'DELIVERY' && (
              <>
                <div className="flex-1 border-t-2 border-dashed border-emerald-400/60 relative mx-2">
                  {courierLocation && (
                    <div className="absolute -top-4 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-green-500 border-2 border-white flex items-center justify-center shadow-lg">
                      <Bike className="w-4 h-4 text-white" />
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 min-w-0">
                  <div className="text-right min-w-0">
                    <p className="text-[11px] uppercase tracking-wider text-blue-200 font-semibold">
                      Destination
                    </p>
                    <p className="font-bold text-sm truncate max-w-[140px]">
                      {deliveryAddress || 'Your Address'}
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-2xl bg-blue-500 flex items-center justify-center flex-shrink-0 shadow-lg">
                    <Home className="w-5 h-5 text-white" />
                  </div>
                </div>
              </>
            )}
          </div>

          {courierLocation && (
            <div className="flex items-center justify-center gap-2 text-xs text-emerald-200 bg-emerald-500/20 px-3 py-2 rounded-xl">
              <MapPin className="w-3.5 h-3.5" />
              Live Courier GPS: {courierLocation.lat.toFixed(4)}, {courierLocation.lng.toFixed(4)}
            </div>
          )}

          <div className="text-center">
            <a
              href={mapsHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-white/15 hover:bg-white/25 rounded-xl text-xs font-semibold text-white transition-colors"
            >
              Open Route in Google Maps
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  return <div ref={mapContainer} className="w-full h-full" />;
}
