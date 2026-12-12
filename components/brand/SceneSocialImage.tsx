import { SceneAppIcon } from './SceneAppIcon';

/** Public sharing artwork uses the same supplied brand mark as the site icons. */
export function SceneSocialImage() {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '52px 64px', background: '#f4f2e9', color: '#14130f', fontFamily: 'sans-serif', border: '12px solid #14130f' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <SceneAppIcon size={94} />
          <span style={{ fontSize: 88, fontWeight: 700, letterSpacing: -5 }}>scene</span>
        </div>
        <span style={{ fontSize: 22, letterSpacing: 3 }}>FIND YOUR PEOPLE</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <span style={{ fontSize: 82, fontWeight: 700, letterSpacing: -4, lineHeight: 1.12 }}>Find your next scene.</span>
        <span style={{ fontSize: 39, lineHeight: 1.3 }}>Events in Chennai &amp; across India.</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '3px solid #14130f', paddingTop: 24 }}>
        <span style={{ fontSize: 24 }}>Tech · Startups · Workshops · Arts</span>
        <span style={{ background: '#e0301f', color: '#fff6ee', fontSize: 26, fontWeight: 700, padding: '14px 22px' }}>scene044.in →</span>
      </div>
    </div>
  );
}
