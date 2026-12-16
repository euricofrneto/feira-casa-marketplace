'use client';
import dynamic from 'next/dynamic';

const FairsMap = dynamic(() => import('@/components/FairsMap'), {
  ssr: false,
  loading: () => (
    <div style={{ width: '100%', height: '100%', background: '#e0e0e0', borderRadius: 12 }} />
  ),
});

export default FairsMap;
