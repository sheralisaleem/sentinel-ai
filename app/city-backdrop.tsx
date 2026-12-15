'use client';

import { memo, useEffect, useRef, useState } from 'react';
import { DistrictArtwork } from './district-art';
import type { DistrictMap } from './model';

export const CityBackdrop = memo(function CityBackdrop({ map, night }: { map: DistrictMap; night?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [rendered, setRendered] = useState<DistrictMap>();
  const ready = rendered === map;

  useEffect(() => {
    const target = canvas.current;
    const context = target?.getContext('2d');
    if (!target || !context) return;
    const root = document.documentElement;
    const preference = matchMedia('(prefers-color-scheme: dark)');
    let active = true;
    let frame = 0;
    const draw = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        void import('./city-scene').then(async ({ renderCity, loadFootprints }) => {
          const detected = await loadFootprints();
          if (!active) return;
          const theme = root.dataset.theme;
          const surface = renderCity(map, night || theme === 'dark' || (theme !== 'light' && preference.matches), detected);
          context.clearRect(0, 0, target.width, target.height);
          context.drawImage(surface, 0, 0);
          setRendered(map);
        }).catch(() => { if (active) setRendered(undefined); });
      });
    };

    draw();
    const observer = new MutationObserver(draw);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    preference.addEventListener('change', draw);
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      preference.removeEventListener('change', draw);
    };
  }, [map, night]);

  return <g data-terrain={ready ? 'threejs' : 'svg'}>
    {!ready && <svg width={map.width} height={map.height} overflow="hidden" aria-hidden="true"><DistrictArtwork map={map}/></svg>}
    <foreignObject className="city-render-layer" width={map.width} height={map.height} aria-hidden="true" visibility={ready ? 'visible' : 'hidden'}>
      <canvas ref={canvas} width={map.width * 2} height={map.height * 2}/>
    </foreignObject>
  </g>;
});
