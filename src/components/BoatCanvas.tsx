import { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';
import { OceanScene } from '../pixi/OceanScene';
import type { ApproverData } from '../utils/types';

interface BoatCanvasProps {
  approvers: ApproverData[];
  onBoatClick?: (name: string) => void;
}

export interface BoatCanvasHandle {
  triggerConfetti: () => void;
}

const BoatCanvas = forwardRef<BoatCanvasHandle, BoatCanvasProps>(
  ({ approvers, onBoatClick }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const sceneRef = useRef<OceanScene | null>(null);
    const approversRef = useRef(approvers);
    approversRef.current = approvers;

    const onBoatClickRef = useRef(onBoatClick);
    onBoatClickRef.current = onBoatClick;

    useImperativeHandle(ref, () => ({
      triggerConfetti() {
        const scene = sceneRef.current;
        if (!scene) return;
        // Burst confetti from center-top of the canvas
        scene.triggerConfetti(scene.app.screen.width / 2, 60);
      },
    }));

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const canvas = document.createElement('canvas');
      canvas.style.width = '100%';
      canvas.style.display = 'block';
      canvas.style.height = '420px';
      container.appendChild(canvas);

      const scene = new OceanScene();
      sceneRef.current = scene;

      scene.init(canvas, (name: string) => onBoatClickRef.current?.(name));
      scene.updateBoats(approversRef.current);

      const handleResize = () => {
        const w = container.clientWidth;
        if (w) scene.resize(w);
      };
      window.addEventListener('resize', handleResize);

      return () => {
        window.removeEventListener('resize', handleResize);
        scene.destroy();
        sceneRef.current = null;
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      };
    }, []);

    useEffect(() => {
      sceneRef.current?.updateBoats(approvers);
    }, [approvers]);

    return (
      <div
        ref={containerRef}
        className="relative w-full border-b border-slate-700 overflow-hidden"
        style={{ background: '#0a1628' }}
      />
    );
  },
);

export default BoatCanvas;
