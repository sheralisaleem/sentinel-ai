import { useLayoutEffect, useRef, useState } from 'react';
import type { DistrictMap } from './model';
import type { MapViewport } from './map-viewport';
import type { orbitCity } from './city-scene';


export function Orbit({ map, view, angle, tilt, failed }: {
  map: DistrictMap; view: MapViewport; angle: number; tilt:number; failed: (value: boolean) => void;
}) {
  const target = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<ReturnType<typeof orbitCity>>();
  const { x,y,width,height } = view;
  useLayoutEffect(() => {
    let city: ReturnType<typeof orbitCity> | undefined;
    let revision = 0;

    const rebuild = async () => {
      const id = ++revision;
      try {
        const { orbitCity, loadFootprints } = await import('./city-scene');
        const buildings = await loadFootprints();
        if (id !== revision) return;
        city?.dispose();
        city = orbitCity(map, true, buildings);
        setScene(city);
      } catch { if (id === revision) failed(true); }
    };
    void rebuild();
    return () => { revision++; city?.dispose(); };
  }, [map, failed]);
  useLayoutEffect(() => {
    const ctx = target.current?.getContext('2d');
    if (!scene || !ctx) return;
    try {
      const frame = scene.draw(x,y,width,height,angle,tilt);
      ctx.clearRect(0,0,frame.width,frame.height);
      ctx.drawImage(frame,0,0);
    } catch { failed(true); }
  }, [scene,x,y,width,height,angle,tilt,failed]);
  return <div className="perspective-city" aria-hidden="true">
    <canvas ref={target} width={map.width*2} height={map.height*2} style={{width:'100%',height:'100%'}}/>
    {!scene && <span className="orbit-loading">Building 3D map…</span>}
  </div>;
}
