// Live Order Tracking Map Component with Mapbox GL
'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';

// Types
interface Coordinates {
  lat: number;
  lng: number;
}

interface TrackingMapProps {
  userLocation: Coordinates;
  restaurantLocation: Coordinates;
  courierLocation?: Coordinates;
  onMapLoad?: () => void;
}

export function TrackingMap({
  userLocation,
  restaurantLocation,
  courierLocation,
  onMapLoad,
}: TrackingMapProps) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const userMarker = useRef<mapboxgl.Marker | null>(null);
  const restaurantMarker = useRef<mapboxgl.Marker | null>(null);
  const courierMarker = useRef<mapboxgl.Marker | null>(null);
  const routeLine = useRef<string | null>(null);
  const [isMapLoaded, setIsMapLoaded] = useState(false);

  // Initialize map
  useEffect(() => {
    if (!mapContainer.current || map.current) return;

    // Get Mapbox token
    const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    if (!token) {
      console.error('Mapbox token not found');
      return;
    }

    mapboxgl.accessToken = token;

    // Calculate center between user and restaurant
    const centerLat = (userLocation.lat + restaurantLocation.lat) / 2;
    const centerLng = (userLocation.lng + restaurantLocation.lng) / 2;

    // Initialize map
    map.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: 'mapbox://styles/mapbox/dark-v11',
      center: [centerLng, centerLat],
      zoom: 14,
      pitch: 45,
      bearing: -17.6,
    });

    map.current.on('load', () => {
      setIsMapLoaded(true);
      onMapLoad?.();

      // Add route line source
      map.current?.addSource('route', {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: [
              [restaurantLocation.lng, restaurantLocation.lat],
              [userLocation.lng, userLocation.lat],
            ],
          },
        },
      });

      // Add route line layer
      map.current?.addLayer({
        id: 'route',
        type: 'line',
        source: 'route',
        layout: {
          'line-join': 'round',
          'line-cap': 'round',
        },
        paint: {
          'line-color': '#22C55E',
          'line-width': 4,
          'line-opacity': 0.8,
        },
      });

      routeLine.current = 'route';
    });

    // Add navigation controls
    map.current.addControl(new mapboxgl.NavigationControl(), 'bottom-right');

    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, [userLocation, restaurantLocation, onMapLoad]);

  // Create custom marker elements
  const createMarkerElement = useCallback((type: 'user' | 'restaurant' | 'courier') => {
    const el = document.createElement('div');
    el.className = 'custom-marker';
    
    const styles: Record<string, { bg: string; icon: string; size: string }> = {
      user: { bg: '#3B82F6', icon: '🏠', size: '40px' },
      restaurant: { bg: '#F59E0B', icon: '🍽️', size: '40px' },
      courier: { bg: '#22C55E', icon: '🛵', size: '48px' },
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
        font-size: ${type === 'courier' ? '24px' : '20px'};
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        border: 3px solid white;
        ${type === 'courier' ? 'animation: pulse 2s infinite;' : ''}
      ">
        ${icon}
      </div>
      ${type === 'courier' ? `
        <div style="
          position: absolute;
          bottom: -8px;
          left: 50%;
          transform: translateX(-50%);
          width: 0;
          height: 0;
          border-left: 8px solid transparent;
          border-right: 8px solid transparent;
          border-top: 8px solid ${bg};
        "></div>
      ` : ''}
    `;
    
    return el;
  }, []);

  // Add user marker
  useEffect(() => {
    if (!map.current || !isMapLoaded) return;

    if (userMarker.current) {
      userMarker.current.setLngLat([userLocation.lng, userLocation.lat]);
    } else {
      userMarker.current = new mapboxgl.Marker({
        element: createMarkerElement('user'),
        anchor: 'center',
      })
        .setLngLat([userLocation.lng, userLocation.lat])
        .setPopup(new mapboxgl.Popup().setHTML('<strong>Your Location</strong>'))
        .addTo(map.current);
    }
  }, [userLocation, isMapLoaded, createMarkerElement]);

  // Add restaurant marker
  useEffect(() => {
    if (!map.current || !isMapLoaded) return;

    if (restaurantMarker.current) {
      restaurantMarker.current.setLngLat([restaurantLocation.lng, restaurantLocation.lat]);
    } else {
      restaurantMarker.current = new mapboxgl.Marker({
        element: createMarkerElement('restaurant'),
        anchor: 'center',
      })
        .setLngLat([restaurantLocation.lng, restaurantLocation.lat])
        .setPopup(new mapboxgl.Popup().setHTML('<strong>Restaurant</strong>'))
        .addTo(map.current);
    }
  }, [restaurantLocation, isMapLoaded, createMarkerElement]);

  // Update courier marker
  useEffect(() => {
    if (!map.current || !isMapLoaded || !courierLocation) return;

    if (courierMarker.current) {
      courierMarker.current.setLngLat([courierLocation.lng, courierLocation.lat]);
    } else {
      courierMarker.current = new mapboxgl.Marker({
        element: createMarkerElement('courier'),
        anchor: 'center',
      })
        .setLngLat([courierLocation.lng, courierLocation.lat])
        .setPopup(new mapboxgl.Popup().setHTML('<strong>Your Courier</strong>'))
        .addTo(map.current);
    }

    // Pan to courier
    map.current.panTo([courierLocation.lng, courierLocation.lat], {
      duration: 1000,
    });
  }, [courierLocation, isMapLoaded, createMarkerElement]);

  return (
    <>
      <style jsx global>{`
        @keyframes pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.1); }
        }
      `}</style>
      <div ref={mapContainer} className="w-full h-full" />
    </>
  );
}
