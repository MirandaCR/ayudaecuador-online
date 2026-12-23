/** Casa sobre pilotes de la Costa. La sombra cae a la derecha. */
export function StiltHouse({ x, y, scale, wall, roof }: { x: number; y: number; scale: number; wall: string; roof: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M8 62v44M34 62v44M60 62v44M86 62v44" stroke="#5a4326" strokeWidth="5" />
      <path d="M4 22h88v42H4z" fill={wall} />
      <path d="M50 22h42v42H50z" fill="#000" opacity="0.12" />
      <path d="M-6 26 24-8h50l28 34z" fill={roof} />
      <path d="M50-8h24l28 34H50z" fill="#000" opacity="0.14" />
      <path d="M18 34h16v30H18z" fill="#5a4326" />
      <path d="M60 34h18v14H60z" fill="#f7dc93" />
      <path d="M-2 64h100v5H-2z" fill="#5a4326" />
    </g>
  );
}

export function Palm({ x, y, scale }: { x: number; y: number; scale: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M0 0c6 30 4 70-4 110" stroke="#6b5230" strokeWidth="7" fill="none" />
      <path
        d="M0 0c-14-20-36-20-50-4 20-4 34 0 50 4zM0 0c-6-24-24-34-42-30 18 6 30 14 42 30zM0 0c4-24 22-34 42-28C24-24 12-14 0 0zM0 0c16-16 40-14 52 4C34-4 18-4 0 0zM0 0c-16 6-28 20-28 36C-20 20-12 10 0 0zM0 0c16 6 26 20 26 36C20 20 12 10 0 0z"
        fill="var(--scene-palm)"
      />
    </g>
  );
}

/** Canoa con dos personas y cajas de ayuda. */
export function Boat() {
  return (
    <>
      <path d="M0 26h170c-10 24-24 32-44 32H42C22 58 8 48 0 26z" fill="#6b4a26" />
      <path d="M0 26h170l-4 9H4z" fill="#8c6637" />
      <path d="M52 4h26v22H52zM80-6h30v32H80z" fill="#d9a860" />
      <path d="M95-6h15v32H95zM66 4h12v22H66z" fill="#b98540" />
      <circle cx="28" cy="-18" r="9" fill="#7a4e2d" />
      <path d="M14 26c0-22 4-34 14-34s15 12 15 34z" fill="#a1321f" />
      <circle cx="138" cy="-18" r="9" fill="#5c3a20" />
      <path d="M123 26c0-22 5-34 15-34s15 12 15 34z" fill="#f0c65a" />
      <path d="M150-30 166 60" stroke="#5a4326" strokeWidth="4" />
    </>
  );
}

const RAIN =
  'M560 92l-7 20M643 139l-7 20M726 186l-7 20M809 233l-7 20M892 130l-7 20M975 177l-7 20M1058 224l-7 20M1141 121l-7 20M584 168l-7 20M667 215l-7 20M750 112l-7 20M833 159l-7 20M916 206l-7 20M999 103l-7 20M1082 150l-7 20M1165 197l-7 20M608 94l-7 20M691 141l-7 20M774 188l-7 20M857 235l-7 20M940 132l-7 20M1023 179l-7 20M1106 226l-7 20M1189 123l-7 20M632 170l-7 20M715 217l-7 20M798 114l-7 20M881 161l-7 20M964 208l-7 20M1047 105l-7 20M1130 152l-7 20M573 199l-7 20M656 96l-7 20M739 143l-7 20M822 190l-7 20M905 237l-7 20M988 134l-7 20M1071 181l-7 20M1154 228l-7 20M597 125l-7 20M680 172l-7 20M763 219l-7 20M846 116l-7 20M929 163l-7 20M1012 210l-7 20M1095 107l-7 20';

/**
 * Costa, Sierra y río en una sola escena. Es decorativa: el texto de la portada dice lo mismo.
 * Los colores del paisaje salen de los tokens --scene-* para que el tema oscuro sea de noche.
 */
export default function RiverScene({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1200 560"
      preserveAspectRatio="xMidYMax slice"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="escena-cielo" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--scene-sky)" />
          <stop offset="0.7" stopColor="var(--scene-horizon)" />
        </linearGradient>
        <linearGradient id="escena-agua" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--scene-water)" />
          <stop offset="1" stopColor="var(--scene-water-deep)" />
        </linearGradient>
      </defs>
      <path d="M0 0h1200v560H0z" fill="url(#escena-cielo)" />

      <path d="M600 330 815 128q15-12 30 0l235 202z" fill="var(--scene-mountain)" />
      <path d="M830 122q8 0 15 6l235 202H870c-10-70 0-140-40-208z" fill="var(--scene-mountain-shade)" />
      <path
        d="M752 187 815 128q15-12 30 0l72 62-26-8-18 20-22-22-20 24-22-20-24 16z"
        fill="var(--scene-cloud)"
      />
      <path d="M0 330c120-70 220-60 330-20s200-70 330-30 220 40 300 0 160-30 240-10v200H0z" fill="var(--scene-hill-far)" />
      <path d="M0 380c160-60 300-20 430-10s260-60 420-20 230 20 350-10v170H0z" fill="var(--scene-hill)" />

      <g fill="var(--scene-cloud)">
        <path d="M700 92a34 34 0 0 1 62-20 44 44 0 0 1 80 6 30 30 0 0 1 8 58H716a26 26 0 0 1-16-44z" />
        <path d="M960 70a28 28 0 0 1 52-16 38 38 0 0 1 70 6 26 26 0 0 1 6 50H972a22 22 0 0 1-12-40z" />
      </g>
      <path d={RAIN} stroke="var(--scene-rain)" strokeWidth="3" strokeLinecap="round" opacity="0.55" />

      <path d="M0 425c200-24 420-10 620-4s400-20 580 0v139H0z" fill="url(#escena-agua)" />
      <Palm x={596} y={318} scale={0.95} />
      <StiltHouse x={660} y={328} scale={0.95} wall="#f0d9ae" roof="#a1321f" />
      <StiltHouse x={800} y={340} scale={0.8} wall="#cfe2d6" roof="#2f5d4f" />
      <Palm x={930} y={336} scale={0.8} />
      <StiltHouse x={985} y={326} scale={1} wall="#f6e7cb" roof="#b98324" />
      <Palm x={1130} y={316} scale={1} />
      <path d="M0 438c200-20 400-4 620 2s400-20 580 0v122H0z" fill="var(--scene-water)" opacity="0.45" />

      <g transform="translate(380 432)">
        <Boat />
      </g>
      <path
        d="M60 480h90M210 510h60M640 486h110M820 512h70M960 478h80M330 500h40M1080 516h70"
        stroke="var(--scene-cloud)"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}
