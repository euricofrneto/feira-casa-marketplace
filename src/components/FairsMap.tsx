'use client';

import React, { useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, Circle } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import Link from 'next/link';
import { slugify } from '@/lib/slugify';

const iconUrl = 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png';
const iconRetinaUrl = 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png';
const shadowUrl = 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png';

const DefaultIcon = L.icon({
  iconUrl,
  iconRetinaUrl,
  shadowUrl,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  tooltipAnchor: [16, -28],
  shadowSize: [41, 41],
});
L.Marker.prototype.options.icon = DefaultIcon;

const UserIcon = L.divIcon({
  className: '',
  html: `<div style="width:16px;height:16px;border-radius:50%;background:#3b82f6;border:3px solid #fff;box-shadow:0 0 0 2px #3b82f6"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

const StoreIcon = L.divIcon({
  className: '',
  html: `<div style="width:20px;height:20px;border-radius:50%;background:#fc6c29;border:3px solid #fff;box-shadow:0 0 0 2px #fc6c29"></div>`,
  iconSize: [20, 20],
  iconAnchor: [10, 10],
});

export interface FairMarkerInfo {
  id: string;
  lat: number;
  lng: number;
  name: string;
  address: string;
  type: 'feira' | 'loja_fisica';
}

interface FairsMapProps {
  fairs: FairMarkerInfo[];
  centerLat?: number;
  centerLng?: number;
  userLat?: number | null;
  userLng?: number | null;
  /** true quando cidade ou estado está selecionado — enquadra apenas as feiras, sem a posição do usuário */
  hasFilter?: boolean;
}

function MapController({
  fairs,
  centerLat,
  centerLng,
  hasFilter,
}: {
  fairs: FairMarkerInfo[];
  centerLat: number;
  centerLng: number;
  hasFilter: boolean;
}) {
  const map = useMap();

  useEffect(() => {
    if (fairs.length === 0) {
      map.flyTo([centerLat, centerLng], hasFilter ? 11 : 13);
    } else if (fairs.length === 1) {
      map.flyTo([fairs[0].lat, fairs[0].lng], 14);
    } else if (hasFilter) {
      // Filtro de cidade/estado ativo → enquadra só as feiras da região escolhida
      const bounds = L.latLngBounds(fairs.map(f => [f.lat, f.lng] as [number, number]));
      map.fitBounds(bounds, { padding: [60, 60], maxZoom: 14 });
    } else {
      // Sem filtro → inclui a localização do usuário nos bounds para mostrar contexto
      const allPoints: [number, number][] = [
        [centerLat, centerLng],
        ...fairs.map(f => [f.lat, f.lng] as [number, number]),
      ];
      const bounds = L.latLngBounds(allPoints);
      map.fitBounds(bounds, { padding: [60, 60], maxZoom: 14 });
    }
  }, [fairs, map, centerLat, centerLng, hasFilter]);

  return null;
}

const FairsMap: React.FC<FairsMapProps> = ({
  fairs,
  centerLat = -15.7975,
  centerLng = -47.8919,
  userLat,
  userLng,
  hasFilter = false,
}) => {
  return (
    <div style={{ width: '100%', height: '100%', zIndex: 1 }}>
      <MapContainer
        center={[centerLat, centerLng]}
        zoom={13}
        style={{ height: '100%', width: '100%' }}
        zoomControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* User location marker */}
        {userLat != null && userLng != null && (
          <>
            <Marker position={[userLat, userLng]} icon={UserIcon}>
              <Popup>Sua localização</Popup>
            </Marker>
            <Circle
              center={[userLat, userLng]}
              radius={500}
              pathOptions={{ color: '#3b82f6', fillColor: '#3b82f6', fillOpacity: 0.08, weight: 1 }}
            />
          </>
        )}

        {fairs.map(fair => (
          <Marker 
            key={fair.id} 
            position={[fair.lat, fair.lng]}
            icon={fair.type === 'loja_fisica' ? StoreIcon : DefaultIcon}
          >
            <Popup>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: '150px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ 
                    fontSize: '10px', 
                    fontWeight: 800, 
                    textTransform: 'uppercase', 
                    color: fair.type === 'loja_fisica' ? '#fc6c29' : '#0b612e',
                    backgroundColor: fair.type === 'loja_fisica' ? '#fff0e6' : '#e6f2ec',
                    padding: '2px 6px',
                    borderRadius: '4px'
                  }}>
                    {fair.type === 'loja_fisica' ? 'Loja Física' : 'Feira Livre'}
                  </span>
                </div>
                <strong style={{ fontSize: '14px', color: '#1b1c19', lineHeight: 1.2 }}>{fair.name}</strong>
                <span style={{ fontSize: '12px', color: '#707a6f', lineHeight: 1.4 }}>{fair.address}</span>
                <Link
                  href={fair.type === 'loja_fisica' ? `/feirantes/${slugify(fair.name)}` : `/feiras/${slugify(fair.name)}`}
                  style={{
                    marginTop: '4px',
                    display: 'block',
                    textAlign: 'center',
                    background: fair.type === 'loja_fisica' ? '#fc6c29' : '#0b612e',
                    color: 'white',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    textDecoration: 'none',
                    fontWeight: 600,
                    fontSize: '12px'
                  }}
                >
                  {fair.type === 'loja_fisica' ? 'Ver loja' : 'Ir para a feira'}
                </Link>
              </div>
            </Popup>
          </Marker>
        ))}

        {/* Legend */}
        <div style={{
          position: 'absolute',
          bottom: 20,
          right: 20,
          backgroundColor: 'white',
          padding: '12px',
          borderRadius: '12px',
          boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
          zIndex: 1000,
          display: 'flex',
          flexDirection: 'column',
          gap: '8px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: '#0b612e' }}></div>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#1b1c19' }}>Feira Livre</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: '#fc6c29' }}></div>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#1b1c19' }}>Loja Física / Ponto Fixo</span>
          </div>
        </div>

        <MapController fairs={fairs} centerLat={centerLat} centerLng={centerLng} hasFilter={hasFilter} />
      </MapContainer>
    </div>
  );
};

export default FairsMap;
