import React, { useEffect, useRef } from 'react';

interface GlobePoint {
  x: number;
  y: number;
  z: number;
  size: number;
  alpha: number;
  isLand: boolean;
}

interface NetworkArc {
  startLat: number;
  startLon: number;
  endLat: number;
  endLon: number;
  progress: number;
  speed: number;
}

interface AmbientParticle {
  angle: number;
  radius: number;
  yOffset: number;
  size: number;
  speed: number;
  alpha: number;
}

// Simplified continent bounding boxes (lat, lon ranges) to form recognizable digital landmasses
const LAND_REGIONS: ReadonlyArray<[number, number, number, number]> = [
  // North America
  [25, 68, -145, -62],
  [14, 30, -110, -82],
  [50, 72, -165, -125],
  // Greenland
  [60, 80, -52, -20],
  // South America
  [-52, 10, -78, -36],
  // Europe
  [36, 70, -10, 42],
  // Africa
  [-34, 35, -16, 50],
  // Asia
  [12, 72, 42, 142],
  [5, 28, 72, 108],
  // Japan / Southeast Asia islands
  [30, 44, 130, 145],
  [-8, 6, 98, 135],
  // Australia
  [-39, -12, 114, 153],
];

function isLandCoordinate(lat: number, lon: number): boolean {
  for (const [minLat, maxLat, minLon, maxLon] of LAND_REGIONS) {
    if (lat >= minLat && lat <= maxLat && lon >= minLon && lon <= maxLon) {
      // Deterministic organic shoreline noise so continents don't look blocky
      const wave =
        Math.sin(lat * 0.24 + lon * 0.17) +
        Math.cos(lat * 0.13 - lon * 0.21) * 0.6;
      if (wave > -0.48) {
        return true;
      }
    }
  }
  return false;
}

function latLonToCartesian(latDeg: number, lonDeg: number): [number, number, number] {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  const x = Math.cos(lat) * Math.sin(lon);
  const y = -Math.sin(lat);
  const z = Math.cos(lat) * Math.cos(lon);
  return [x, y, z];
}

function generateGlobePoints(): GlobePoint[] {
  const points: GlobePoint[] = [];

  for (let lat = -78; lat <= 78; lat += 4.5) {
    const stepLon = Math.max(4.5, 4.5 / Math.max(0.25, Math.cos((lat * Math.PI) / 180)));
    for (let lon = -180; lon < 180; lon += stepLon) {
      const land = isLandCoordinate(lat, lon);
      if (!land && ((Math.abs(Math.round(lat + lon)) % 7) !== 0)) {
        continue;
      }
      const [x, y, z] = latLonToCartesian(lat, lon);
      points.push({
        x,
        y,
        z,
        size: land ? 1.75 : 0.85,
        alpha: land ? 0.92 : 0.24,
        isLand: land,
      });
    }
  }

  return points;
}

const INITIAL_ARCS: NetworkArc[] = [
  { startLat: 38, startLon: -95, endLat: 51, endLon: 0, progress: 0.1, speed: 0.0045 },
  { startLat: 51, startLon: 0, endLat: 25, endLon: 55, progress: 0.35, speed: 0.0052 },
  { startLat: 25, startLon: 55, endLat: 35, endLon: 139, progress: 0.65, speed: 0.0048 },
  { startLat: -23, startLon: -46, endLat: 40, endLon: -74, progress: 0.5, speed: 0.0042 },
  { startLat: 1, startLon: 103, endLat: -33, endLon: 151, progress: 0.8, speed: 0.0055 },
  { startLat: 48, startLon: 12, endLat: 22, endLon: 78, progress: 0.22, speed: 0.005 },
];

export const AiGlobeVisual: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext('2d');
    } catch {
      return;
    }
    if (!ctx) {
      return;
    }

    const points = generateGlobePoints();
    const arcs: NetworkArc[] = INITIAL_ARCS.map((arc) => ({ ...arc }));
    const particles: AmbientParticle[] = Array.from({ length: 34 }, (_, idx) => ({
      angle: (idx / 34) * Math.PI * 2,
      radius: 1.08 + ((idx * 17) % 10) * 0.032,
      yOffset: ((idx % 9) - 4) * 0.16,
      size: 1.1 + (idx % 3) * 0.7,
      speed: 0.002 + (idx % 5) * 0.0008,
      alpha: 0.35 + (idx % 4) * 0.16,
    }));

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rotation = -0.65;
    let animationFrameId = 0;

    const renderFrame = () => {
      if (!ctx) {
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const displayWidth = canvas.clientWidth || 440;
      const displayHeight = canvas.clientHeight || 440;

      if (
        canvas.width !== Math.round(displayWidth * dpr) ||
        canvas.height !== Math.round(displayHeight * dpr)
      ) {
        canvas.width = Math.round(displayWidth * dpr);
        canvas.height = Math.round(displayHeight * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, displayWidth, displayHeight);

      const cx = displayWidth / 2;
      const cy = displayHeight / 2;
      const radius = Math.min(displayWidth, displayHeight) * 0.38;

      // Outer atmospheric halo
      const outerGlow = ctx.createRadialGradient(
        cx,
        cy,
        radius * 0.6,
        cx,
        cy,
        radius * 1.38,
      );
      outerGlow.addColorStop(0, 'rgba(85, 181, 255, 0.22)');
      outerGlow.addColorStop(0.55, 'rgba(18, 100, 216, 0.26)');
      outerGlow.addColorStop(1, 'rgba(18, 100, 216, 0)');
      ctx.fillStyle = outerGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.38, 0, Math.PI * 2);
      ctx.fill();

      // Core dark-blue holographic sphere base
      const sphereGrad = ctx.createRadialGradient(
        cx - radius * 0.25,
        cy - radius * 0.25,
        radius * 0.1,
        cx,
        cy,
        radius,
      );
      sphereGrad.addColorStop(0, 'rgba(32, 126, 240, 0.42)');
      sphereGrad.addColorStop(0.65, 'rgba(14, 58, 128, 0.72)');
      sphereGrad.addColorStop(1, 'rgba(12, 32, 68, 0.92)');
      ctx.fillStyle = sphereGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // Rim highlight
      ctx.strokeStyle = 'rgba(85, 181, 255, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      const cosR = Math.cos(rotation);
      const sinR = Math.sin(rotation);
      const tilt = 0.22;
      const cosT = Math.cos(tilt);
      const sinT = Math.sin(tilt);

      const project = (px: number, py: number, pz: number) => {
        const rx = px * cosR - pz * sinR;
        const rz = px * sinR + pz * cosR;
        const ry = py * cosT - rz * sinT;
        const fz = py * sinT + rz * cosT;
        return {
          sx: cx + rx * radius,
          sy: cy + ry * radius,
          depth: fz,
        };
      };

      // Subtle wireframe meridians
      ctx.strokeStyle = 'rgba(85, 181, 255, 0.14)';
      ctx.lineWidth = 0.75;
      for (let lon = -150; lon <= 180; lon += 30) {
        ctx.beginPath();
        let started = false;
        for (let lat = -85; lat <= 85; lat += 10) {
          const [x, y, z] = latLonToCartesian(lat, lon);
          const p = project(x, y, z);
          if (p.depth > -0.05) {
            if (!started) {
              ctx.moveTo(p.sx, p.sy);
              started = true;
            } else {
              ctx.lineTo(p.sx, p.sy);
            }
          } else {
            started = false;
          }
        }
        ctx.stroke();
      }

      // Digital landmass & grid dots
      for (const pt of points) {
        const p = project(pt.x, pt.y, pt.z);
        if (p.depth < -0.15) {
          continue;
        }
        const visibility = Math.max(0.15, (p.depth + 0.15) / 1.15);
        const alpha = pt.alpha * visibility;
        ctx.fillStyle = pt.isLand
          ? `rgba(170, 228, 255, ${alpha.toFixed(2)})`
          : `rgba(85, 181, 255, ${(alpha * 0.7).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, pt.size * (0.7 + visibility * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }

      // Network arcs & pulsing data packets
      for (const arc of arcs) {
        const [x1, y1, z1] = latLonToCartesian(arc.startLat, arc.startLon);
        const [x2, y2, z2] = latLonToCartesian(arc.endLat, arc.endLon);
        const p1 = project(x1, y1, z1);
        const p2 = project(x2, y2, z2);

        if (p1.depth > -0.25 && p2.depth > -0.25) {
          const midX = (x1 + x2) * 0.5;
          const midY = (y1 + y2) * 0.5;
          const midZ = (z1 + z2) * 0.5;
          const midLen = Math.hypot(midX, midY, midZ) || 1;
          const lift = 1.28;
          const pm = project(
            (midX / midLen) * lift,
            (midY / midLen) * lift,
            (midZ / midLen) * lift,
          );

          ctx.strokeStyle = 'rgba(85, 181, 255, 0.42)';
          ctx.lineWidth = 1.15;
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy);
          ctx.quadraticCurveTo(pm.sx, pm.sy, p2.sx, p2.sy);
          ctx.stroke();

          // Traveling pulse dot along quadratic curve
          const t = arc.progress;
          const oneMinusT = 1 - t;
          const dotX =
            oneMinusT * oneMinusT * p1.sx +
            2 * oneMinusT * t * pm.sx +
            t * t * p2.sx;
          const dotY =
            oneMinusT * oneMinusT * p1.sy +
            2 * oneMinusT * t * pm.sy +
            t * t * p2.sy;

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(dotX, dotY, 2.3, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(85, 181, 255, 0.55)';
          ctx.beginPath();
          ctx.arc(dotX, dotY, 5, 0, Math.PI * 2);
          ctx.fill();
        }

        if (!prefersReducedMotion) {
          arc.progress = (arc.progress + arc.speed) % 1;
        }
      }

      // Ambient orbiting particles
      for (const particle of particles) {
        const px = Math.cos(particle.angle) * particle.radius * radius;
        const py = particle.yOffset * radius + Math.sin(particle.angle * 2) * 8;
        const pz = Math.sin(particle.angle) * particle.radius;
        if (pz > -0.45) {
          ctx.fillStyle = `rgba(175, 228, 255, ${particle.alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(cx + px, cy + py, particle.size, 0, Math.PI * 2);
          ctx.fill();
        }
        if (!prefersReducedMotion) {
          particle.angle += particle.speed;
        }
      }

      ctx.restore();

      if (!prefersReducedMotion) {
        rotation += 0.0032;
        animationFrameId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      if (animationFrameId) {
        window.cancelAnimationFrame(animationFrameId);
      }
    };
  }, []);

  return (
    <section className="bgg-globe-section" aria-label="AI Global Connectivity Visualization">
      <div className="bgg-globe-stage">
        {/* Orbital rings */}
        <div className="bgg-orbit-ring bgg-orbit-ring-one" aria-hidden="true" />
        <div className="bgg-orbit-ring bgg-orbit-ring-two" aria-hidden="true" />

        {/* Interactive 3D digital globe canvas */}
        <canvas
          ref={canvasRef}
          className="bgg-globe-canvas"
          aria-hidden="true"
        />

        {/* Central AI Chip & Core Overlay */}
        <div className="bgg-ai-centerpiece">
          <div className="bgg-ai-chip-reticle" aria-hidden="true">
            <svg viewBox="0 0 120 120" className="bgg-ai-chip-svg">
              <circle
                cx="60"
                cy="60"
                r="50"
                fill="none"
                stroke="rgba(85, 181, 255, 0.35)"
                strokeWidth="1"
                strokeDasharray="6 4"
              />
              <rect
                x="28"
                y="28"
                width="64"
                height="64"
                rx="14"
                fill="rgba(18, 100, 216, 0.2)"
                stroke="rgba(85, 181, 255, 0.52)"
                strokeWidth="1.2"
              />
              {/* Microchip pins */}
              <path
                d="M44 18V28 M60 16V28 M76 18V28 M44 92V102 M60 92V104 M76 92V102 M18 44H28 M16 60H28 M18 76H28 M92 44H102 M92 60H104 M92 76H102"
                stroke="rgba(85, 181, 255, 0.55)"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div className="bgg-ai-letters">AI</div>
          <p className="bgg-ai-caption">
            Smarter Decisions.
            <br />A Stronger Tomorrow.
          </p>
        </div>

        {/* Holographic Tech Pedestal Base */}
        <div className="bgg-globe-pedestal" aria-hidden="true">
          <div className="bgg-pedestal-core-glow" />
          <div className="bgg-pedestal-ring bgg-pedestal-ring-inner" />
          <div className="bgg-pedestal-ring bgg-pedestal-ring-mid" />
          <div className="bgg-pedestal-ring bgg-pedestal-ring-outer" />
        </div>
      </div>
    </section>
  );
};
