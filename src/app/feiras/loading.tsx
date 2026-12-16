export default function FeirasLoading() {
  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      {/* Map skeleton */}
      <div style={{ flex: 1, background: 'linear-gradient(135deg, #e8ede8 0%, #d4ddd4 100%)', position: 'relative' }}>
        <div style={{ position: 'absolute', top: 24, left: 24, right: 24, maxWidth: 400, background: '#fff', borderRadius: 16, padding: '12px 20px', boxShadow: '0 4px 20px rgba(0,0,0,0.1)', height: 48 }} />
      </div>
      {/* Sidebar skeleton */}
      <div style={{ width: 480, background: '#fff', borderLeft: '1px solid #eee', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '32px 24px 24px', borderBottom: '1px solid #eee' }}>
          <div style={{ height: 32, width: 160, background: '#f0f0f0', borderRadius: 8, marginBottom: 20 }} />
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <div style={{ flex: 1, height: 40, background: '#f5f5f5', borderRadius: 12 }} />
            <div style={{ flex: 1, height: 40, background: '#f5f5f5', borderRadius: 12 }} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(d => (
              <div key={d} style={{ height: 34, width: 44, background: '#f5f5f5', borderRadius: 999 }} />
            ))}
          </div>
        </div>
        <div style={{ flex: 1, padding: 24, display: 'flex', flexDirection: 'column', gap: 16, background: '#fafafa', overflowY: 'hidden' }}>
          {[1,2,3,4,5].map(i => (
            <div key={i} style={{ background: '#fff', borderRadius: 20, padding: 16, display: 'flex', gap: 16, border: '1px solid #eee' }}>
              <div style={{ width: 100, height: 100, borderRadius: 12, background: '#f0f0f0', flexShrink: 0 }} />
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ height: 20, width: '70%', background: '#f0f0f0', borderRadius: 6 }} />
                <div style={{ height: 14, width: '90%', background: '#f5f5f5', borderRadius: 6 }} />
                <div style={{ display: 'flex', gap: 8 }}>
                  <div style={{ height: 24, width: 100, background: '#fff8f5', borderRadius: 6 }} />
                  <div style={{ height: 24, width: 90, background: '#f5f5f5', borderRadius: 6 }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
