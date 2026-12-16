'use client';

import React, { useState, useCallback, useRef } from 'react';
import { useJsApiLoader, Autocomplete } from '@react-google-maps/api';
import { MapPin, Loader2 } from 'lucide-react';

const libraries: ("places")[] = ['places'];

interface GoogleAddressSearchProps {
  onAddressSelect: (data: {
    address: string;
    city: string;
    state: string;
    zipCode: string;
    lat: number;
    lng: number;
    neighborhood: string;
    street: string;
  }) => void;
  initialValue?: string;
  apiKey: string;
}

export default function GoogleAddressSearch({ onAddressSelect, initialValue = '', apiKey }: GoogleAddressSearchProps) {
  
  const { isLoaded, loadError } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: apiKey,
    libraries: libraries,
  });

  const [autocomplete, setAutocomplete] = useState<google.maps.places.Autocomplete | null>(null);
  const [inputValue, setInputValue] = useState(initialValue);

  const onLoad = useCallback((autocompleteInstance: google.maps.places.Autocomplete) => {
    setAutocomplete(autocompleteInstance);
  }, []);

  const onPlaceChanged = () => {
    if (autocomplete !== null) {
      const place = autocomplete.getPlace();
      
      if (!place.geometry || !place.geometry.location) {
        console.log("No geometry returned");
        return;
      }

      const lat = place.geometry.location.lat();
      const lng = place.geometry.location.lng();
      
      let address = place.formatted_address || place.name || '';
      let city = '';
      let state = '';
      let zipCode = '';
      
      let street = '';
      let number = '';
      let neighborhood = '';

      // Parse address components
      if (place.address_components) {
        // Build address without city/state for a cleaner 'address' field

        place.address_components.forEach(component => {
          const types = component.types;
          if (types.includes('route')) street = component.long_name;
          if (types.includes('street_number')) number = component.long_name;
          if (types.includes('sublocality_level_1') || types.includes('sublocality')) neighborhood = component.long_name;
          if (types.includes('administrative_area_level_2')) city = component.long_name;
          if (types.includes('administrative_area_level_1')) state = component.short_name;
          if (types.includes('postal_code')) zipCode = component.long_name;
        });
        
        address = `${street}${number ? `, ${number}` : ''}${neighborhood ? ` - ${neighborhood}` : ''}`.trim();
        if (!address) {
          address = place.name || '';
        }
      }

      setInputValue(place.formatted_address || address);
      
      onAddressSelect({
        address,
        city,
        state,
        zipCode,
        lat,
        lng,
        neighborhood,
        street: `${street}${number ? `, ${number}` : ''}`.trim()
      });
    }
  };

  if (!apiKey) {
    return (
      <div className="flex items-center gap-2 text-gray-400 font-bold text-sm">
        <Loader2 size={16} className="animate-spin" /> Aguardando chave do mapa...
      </div>
    );
  }

  if (loadError) {
    return <div className="text-red-500 text-sm font-bold">Erro ao carregar o Google Maps. Verifique a chave da API.</div>;
  }

  if (!isLoaded) {
    return (
      <div className="flex items-center gap-2 text-gray-400 font-bold text-sm">
        <Loader2 size={16} className="animate-spin" /> Carregando busca de endereços...
      </div>
    );
  }

  return (
    <div className="space-y-2 relative">
      <label className="text-[11px] font-black uppercase tracking-widest text-[#707a6f] ml-1">
        Busque seu Endereço (Google Maps)
      </label>
      <div className="relative">
        <MapPin size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-orange-500" />
        <Autocomplete
          onLoad={onLoad}
          onPlaceChanged={onPlaceChanged}
          options={{ componentRestrictions: { country: 'br' } }}
        >
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Digite o endereço da loja, rua, bairro..."
            className="w-full bg-white rounded-[16px] pl-11 pr-5 py-4 border border-[#efeee9] focus:border-[#fc6c29]/50 outline-none transition-all font-bold text-sm text-[#1b1c19] shadow-sm"
          />
        </Autocomplete>
      </div>
      <p className="text-xs text-gray-500 font-medium ml-1">
        Digite o endereço e selecione uma das opções da lista para capturar a localização exata no mapa.
      </p>
    </div>
  );
}
