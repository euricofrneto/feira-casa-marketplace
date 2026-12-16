export default function HomeLoading() {
  return (
    <div style={{ minHeight: '100vh', background: '#f8f9f8' }}>
      {/* Header skeleton */}
      <div style={{ height: 72, background: '#fff', borderBottom: '1px solid #eee', display: 'flex', alignItems: 'center', padding: '0 24px', gap: 16 }}>
        <div style={{ width: 120, height: 32, background: '#f0f0f0', borderRadius: 8 }} />
        <div style={{ flex: 1 }} />
        <div style={{ width: 200, height: 36, background: '#f0f0f0', borderRadius: 20 }} />
        <div style={{ width: 36, height: 36, background: '#f0f0f0', borderRadius: '50%' }} />
        <div style={{ width: 36, height: 36, background: '#f0f0f0', borderRadius: '50%' }} />
      </div>

      {/* Banner skeleton */}
      <div style={{ height: 280, background: 'linear-gradient(135deg, #e8ede8 0%, #d4ddd4 100%)', margin: '24px 24px 0', borderRadius: 20 }} />

      {/* Product sections skeletons */}
      <div style={{ padding: '32px 24px', display: 'flex', flexDirection: 'column', gap: 40 }}>
        {[1, 2, 3].map(section => (
          <div key={section}>
            <div style={{ height: 24, width: 220, background: '#ebebeb', borderRadius: 6, marginBottom: 20 }} />
            <div style={{ display: 'flex', gap: 16, overflowX: 'hidden' }}>
              {[1, 2, 3, 4].map(i => (
                <div key={i} style={{ minWidth: 180, flexShrink: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ height: 160, background: '#ebebeb', borderRadius: 16 }} />
                  <div style={{ height: 16, width: '70%', background: '#f0f0f0', borderRadius: 4 }} />
                  <div style={{ height: 14, width: '50%', background: '#f5f5f5', borderRadius: 4 }} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
