import { Boat, Palm, StiltHouse } from './RiverScene';

const BOAT_X = [28, 208, 388, 562];

/** La canoa avanza por el río según la etapa (0 a 3). Es decorativa: las etapas van escritas debajo. */
export default function DeliveryRiver({ stage, className }: { stage: number; className?: string }) {
  return (
    <svg viewBox="0 0 720 220" className={className} aria-hidden="true" focusable="false">
      <path d="M0 0h720v220H0z" fill="var(--scene-sky)" />
      <path d="M0 96c90-40 190-34 290-14s180-44 270-22 110 8 160 0v90H0z" fill="var(--scene-hill-far)" />
      <path d="M0 122c120-34 230-8 350-6s250-30 370-4v60H0z" fill="var(--scene-hill)" />
      <StiltHouse x={44} y={74} scale={0.72} wall="#f0d9ae" roof="#a1321f" />
      <Palm x={150} y={66} scale={0.72} />
      <Palm x={556} y={62} scale={0.76} />
      <StiltHouse x={592} y={62} scale={0.86} wall="#cfe2d6" roof="#2f5d4f" />
      <path d="M0 146c120-12 240-6 360-2s240-8 360 0v76H0z" fill="var(--scene-water)" />
      <path d="M0 184c120-10 240 2 360 4s240-10 360 0v32H0z" fill="var(--scene-water-deep)" opacity="0.6" />
      <g
        className="transition-transform duration-1000 ease-out motion-reduce:transition-none"
        style={{ transform: `translate(${BOAT_X[stage] ?? BOAT_X[0]}px, 152px) scale(0.72)` }}
      >
        <Boat />
      </g>
    </svg>
  );
}
