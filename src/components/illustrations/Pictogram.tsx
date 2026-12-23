import type { ReactNode } from 'react';

export type PictogramName =
  | 'agua'
  | 'alimentos'
  | 'medicina'
  | 'aseo'
  | 'cobijas'
  | 'ropa'
  | 'salvavidas'
  | 'donacion'
  | 'monitoreo'
  | 'camioneta'
  | 'radio'
  | 'lupa'
  | 'mascota'
  | 'gato'
  | 'persona'
  | 'apoyo'
  | 'olla'
  | 'via'
  | 'megafono'
  | 'noticia'
  | 'casa'
  | 'puente'
  | 'excavadora'
  | 'helicoptero';

/** Dibujos a dos tonos con la luz desde la izquierda. Siempre van junto a su nombre escrito. */
const SHAPES: Record<PictogramName, ReactNode> = {
  agua: (
    <>
      <path d="M27 14h18v9c0 4 8 6 8 15v27a5 5 0 0 1-5 5H24a5 5 0 0 1-5-5V38c0-9 8-11 8-15z" fill="#a9d3e2"/>
      <path d="M19 42h34v18H19z" fill="#1f6a86"/>
      <path d="M36 14h9v9c0 4 8 6 8 15v27a5 5 0 0 1-5 5h-8c4-20 2-36-4-56z" fill="#174f65" opacity=".25"/>
      <rect x="25" y="6" width="22" height="9" rx="3" fill="#1f6a86"/>
      <path d="M36 45c4 5 5 7 5 9a5 5 0 0 1-10 0c0-2 1-4 5-9z" fill="#fffdf9"/>
    </>
  ),
  alimentos: (
    <>
      <path d="M12 34h48l-5 34H17z" fill="#d9a441"/>
      <path d="M38 34h22l-5 34H38z" fill="#b98324"/>
      <path d="M20 34c0-12 4-20 9-20s8 8 8 20z" fill="#a1321f"/>
      <rect x="38" y="16" width="16" height="18" rx="2" fill="#2f5d4f"/>
      <rect x="38" y="21" width="16" height="7" fill="#cfe2d6"/>
      <path d="M12 42h47M14 52h43" stroke="#fffdf9" strokeWidth="2.5" opacity=".6"/>
    </>
  ),
  medicina: (
    <>
      <path d="M26 22v-6a6 6 0 0 1 6-6h8a6 6 0 0 1 6 6v6" fill="none" stroke="#7a2616" strokeWidth="5"/>
      <rect x="9" y="22" width="54" height="44" rx="7" fill="#c4442c"/>
      <path d="M36 22h20a7 7 0 0 1 7 7v30a7 7 0 0 1-7 7H36z" fill="#a1321f"/>
      <path d="M31 31h10v8h8v10h-8v8H31v-8h-8V39h8z" fill="#fffdf9"/>
    </>
  ),
  aseo: (
    <>
      <rect x="12" y="38" width="38" height="28" rx="8" fill="#cfe2d6"/>
      <path d="M31 38h11a8 8 0 0 1 8 8v12a8 8 0 0 1-8 8H31z" fill="#9fc4af"/>
      <path d="M20 50h22" stroke="#2f5d4f" strokeWidth="4" strokeLinecap="round"/>
      <path d="M56 26 48 66" stroke="#1f6a86" strokeWidth="6" strokeLinecap="round"/>
      <path d="m51 12 12 3-3 14-12-3z" fill="#a9d3e2"/>
      <circle cx="20" cy="26" r="7" fill="#a9d3e2"/>
      <circle cx="33" cy="18" r="5" fill="#a9d3e2"/>
    </>
  ),
  cobijas: (
    <>
      <path d="M12 26h42a8 8 0 0 1 8 8v32H20a8 8 0 0 1-8-8z" fill="#c4614a"/>
      <path d="M12 26h42a8 8 0 0 1 0 14H12z" fill="#e39a84"/>
      <path d="M12 48h50M12 57h50" stroke="#fffdf9" strokeWidth="3" opacity=".7"/>
      <path d="M54 40a8 8 0 0 0 8-6v32H50c4-8 5-16 4-26z" fill="#8c3323" opacity=".45"/>
    </>
  ),
  ropa: (
    <>
      <path d="M20 10h20v32c0 5 18 5 20 16v8H20z" fill="#d9a441"/>
      <path d="M32 10h8v32c0 5 18 5 20 16v1H36c-4-14-5-32-4-49z" fill="#b98324"/>
      <path d="M18 64h44v7H18z" fill="#4a3a20"/>
      <path d="M20 10h20v7H20z" fill="#4a3a20"/>
    </>
  ),
  salvavidas: (
    <>
      <circle cx="36" cy="36" r="30" fill="#fffdf9"/>
      <path d="M36 6a30 30 0 0 1 0 60z" fill="#eadfd0"/>
      <path d="M36 6a30 30 0 0 1 26 15L49 28a15 15 0 0 0-13-7zM62 51a30 30 0 0 1-26 15V51a15 15 0 0 0 13-7zM10 51 23 44a15 15 0 0 0 13 7v15a30 30 0 0 1-26-15zM10 21A30 30 0 0 1 36 6v15a15 15 0 0 0-13 7z" fill="#a1321f"/>
      <path d="M36 6v15M62 51 49 44M10 51l13-7" stroke="#fffdf9" strokeWidth="9"/>
      <circle cx="36" cy="36" r="13" fill="#f3cdbf"/>
    </>
  ),
  donacion: (
    <>
      <path d="M8 30h56v36H8z" fill="#c89a5b"/>
      <path d="M36 30h28v36H36z" fill="#a97c40"/>
      <path d="M8 30 2 20h30l4 10zM64 30l6-10H40l-4 10z" fill="#e0b97f"/>
      <path d="M36 26c-12-7-14-13-12-17 3-5 10-4 12 2 2-6 9-7 12-2 2 4 0 10-12 17z" fill="#a1321f"/>
      <path d="M29 44h14v12H29z" fill="#fffdf9"/>
    </>
  ),
  monitoreo: (
    <>
      <path d="M8 6h56v44H8z" fill="#fffdf9"/>
      <path d="M36 6h28v44H36z" fill="#e6eef0"/>
      <path d="M14 40c8 0 9-14 17-14s8 8 14 8 8-18 14-18" fill="none" stroke="#1f6a86" strokeWidth="5" strokeLinecap="round"/>
      <circle cx="58" cy="16" r="5.5" fill="#a1321f"/>
      <path d="M30 50h12l4 16H26z" fill="#17465a"/>
      <path d="M20 64h32v5H20z" fill="#17465a"/>
    </>
  ),
  camioneta: (
    <>
      <path d="M4 22h34v32H4z" fill="#c89a5b"/>
      <path d="M22 22h16v32H22z" fill="#a97c40"/>
      <path d="M4 22l5-9h24l5 9z" fill="#e0b97f"/>
      <path d="M38 28h16l13 14v14H38z" fill="#2f5d4f"/>
      <path d="M44 33h8l8 9H44z" fill="#a9d3e2"/>
      <path d="M2 52h66v6H2z" fill="#17465a"/>
      <circle cx="17" cy="59" r="8" fill="#2b2a26"/><circle cx="17" cy="59" r="3" fill="#eadfd0"/>
      <circle cx="53" cy="59" r="8" fill="#2b2a26"/><circle cx="53" cy="59" r="3" fill="#eadfd0"/>
    </>
  ),
  radio: (
    <>
      <path d="M46 4h6v22h-6z" fill="#17465a"/>
      <rect x="18" y="20" width="36" height="50" rx="7" fill="#1f6a86"/>
      <path d="M36 20h11a7 7 0 0 1 7 7v36a7 7 0 0 1-7 7H36z" fill="#174f65"/>
      <rect x="24" y="27" width="24" height="13" rx="2" fill="#a9d3e2"/>
      <path d="M26 48h20M26 54h20M26 60h20" stroke="#fffdf9" strokeWidth="3" strokeLinecap="round" opacity=".7"/>
      <path d="M12 12a14 14 0 0 0 0 18M5 7a24 24 0 0 0 0 28" stroke="#d9a441" strokeWidth="4" strokeLinecap="round" fill="none"/>
    </>
  ),
  lupa: (
    <>
      <path d="M10 6h36v50H10z" fill="#fffdf9"/>
      <path d="M28 6h18v50H28z" fill="#e6eef0"/>
      <path d="M16 15h22M16 23h24M16 31h12" stroke="#9fc4af" strokeWidth="4" strokeLinecap="round"/>
      <path d="m53 53 13 15" stroke="#6b4a26" strokeWidth="9" strokeLinecap="round"/>
      <circle cx="42" cy="42" r="17" fill="#a9d3e2"/>
      <circle cx="42" cy="42" r="17" fill="none" stroke="#2f5d4f" strokeWidth="6"/>
      <path d="m34 42 6 6 10-11" stroke="#17465a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
    </>
  ),
  mascota: (
    <>
      <path d="M16 70c-2-22 4-34 20-34s22 12 20 34z" fill="#c89a5b"/>
      <path d="M36 36c16 0 22 12 20 34H36z" fill="#a97c40"/>
      <path d="M18 26c0-12 7-18 18-18s18 6 18 18-7 18-18 18-18-6-18-18z" fill="#d9a860"/>
      <path d="M22 10C12 8 8 18 12 32c6 0 10-8 12-14zM50 10c10-2 14 8 10 22-6 0-10-8-12-14z" fill="#6b4a26"/>
      <ellipse cx="36" cy="32" rx="9" ry="7" fill="#f3e3c8"/>
      <circle cx="29" cy="23" r="2.6" fill="#2b2a26"/><circle cx="43" cy="23" r="2.6" fill="#2b2a26"/>
      <path d="M32 28h8l-4 5z" fill="#2b2a26"/>
      <path d="M23 42c8 5 18 5 26 0v6c-8 5-18 5-26 0z" fill="#a1321f"/>
      <circle cx="36" cy="51" r="4" fill="#f0c65a"/>
    </>
  ),
  persona: (
    <>
      <path d="M10 70c0-20 8-30 26-30s26 10 26 30z" fill="#c4614a"/>
      <path d="M36 40c18 0 26 10 26 30H36z" fill="#a1321f"/>
      <path d="M29 34h14v10a7 7 0 0 1-14 0z" fill="#8c5a36"/>
      <circle cx="36" cy="23" r="15" fill="#a66c42"/>
      <path d="M20 24C18 8 28 4 37 4s18 6 15 20c-4-2-6-6-7-10-6 5-15 6-21 5-1 2-2 4-4 5z" fill="#2b2a26"/>
      <circle cx="30.500" cy="25" r="2" fill="#2b2a26"/><circle cx="41.500" cy="25" r="2" fill="#2b2a26"/>
      <path d="M32 31c2 2 6 2 8 0" stroke="#2b2a26" strokeWidth="2" strokeLinecap="round" fill="none"/>
    </>
  ),
  apoyo: (
    <>
      <circle cx="23" cy="24" r="10" fill="#a66c42"/>
      <path d="M4 68c0-20 6-31 19-31s17 11 17 31z" fill="#2f5d4f"/>
      <circle cx="49" cy="26" r="10" fill="#6b4329"/>
      <path d="M32 68c0-20 5-29 17-29s19 9 19 29z" fill="#d9a441"/>
      <path d="M18 48c10 8 24 10 36 4" stroke="#a66c42" strokeWidth="7" strokeLinecap="round" fill="none"/>
      <path d="M36 14c-8-5-9-9-7-12 2-2 6-2 7 2 1-4 5-4 7-2 2 3 1 7-7 12z" fill="#a1321f"/>
    </>
  ),
  olla: (
    <>
      <path d="M26 20c-5-5 4-8 0-15M38 20c-5-5 4-8 0-15M50 20c-5-5 4-8 0-15" stroke="#a9d3e2" strokeWidth="4" strokeLinecap="round" fill="none"/>
      <path d="M12 32h48v24a12 12 0 0 1-12 12H24a12 12 0 0 1-12-12z" fill="#c4442c"/>
      <path d="M36 32h24v24a12 12 0 0 1-12 12H36z" fill="#a1321f"/>
      <path d="M8 26h56v8H8z" fill="#7a2616"/>
      <path d="M12 40H4v8h8M60 40h8v8h-8" stroke="#7a2616" strokeWidth="4" fill="none"/>
      <path d="M20 44v12" stroke="#fffdf9" strokeWidth="4" strokeLinecap="round" opacity=".6"/>
    </>
  ),
  via: (
    <>
      <path d="M0 34 24 14l14 12 14-10 20 18v36H0z" fill="#9fc4af"/>
      <path d="M52 16l20 18v36H44z" fill="#2f5d4f" opacity=".55"/>
      <path d="M28 34h16l18 36H10z" fill="#4a4a46"/>
      <path d="M36 38v5M36 60v8" stroke="#fffdf9" strokeWidth="4"/>
      <path d="M8 46h56v12H8z" fill="#fffdf9"/>
      <path d="M8 46h9l-7 12H8zM25 46h11l-7 12H18zM44 46h11l-7 12H37zM63 46h1v10l-1 2h-7z" fill="#a1321f"/>
      <path d="M14 58h5v10h-5zM53 58h5v10h-5z" fill="#6b4a26"/>
    </>
  ),
  megafono: (
    <>
      <path d="M12 30h16v20H12a6 6 0 0 1-6-6v-8a6 6 0 0 1 6-6z" fill="#7a2616"/>
      <path d="M26 30 54 14v52L26 50z" fill="#c4442c"/>
      <path d="M26 40h28v26L26 50z" fill="#a1321f"/>
      <path d="M52 12h6v56h-6z" fill="#eadfd0"/>
      <path d="M14 50h11l4 18H18z" fill="#4a3a20"/>
      <path d="m63 28 6-5M64 40h7M63 52l6 5" stroke="#d9a441" strokeWidth="4" strokeLinecap="round"/>
    </>
  ),
  noticia: (
    <>
      <path d="M54 22h12v38a7 7 0 0 1-12 0z" fill="#b98324"/>
      <path d="M8 8h48v52c0 4 2 7 5 7H15a7 7 0 0 1-7-7z" fill="#fffdf9"/>
      <path d="M36 8h20v52c0 4 2 7 5 7H36z" fill="#e6eef0"/>
      <path d="M15 16h34v9H15z" fill="#2f5d4f"/>
      <path d="M15 32h15v14H15z" fill="#a9d3e2"/>
      <path d="M36 34h13M36 42h13M15 53h34" stroke="#9aa9a4" strokeWidth="4" strokeLinecap="round"/>
    </>
  ),
  gato: (
    <>
      <path d="M50 60c14 2 18-8 14-18" stroke="#4a4a46" strokeWidth="6" strokeLinecap="round" fill="none"/>
      <path d="M22 68c0-16 5-25 14-25s14 9 14 25z" fill="#6f6d66"/>
      <path d="M17 32 16 8l13 9h14l13-9-1 24c0 9-9 15-19 15s-19-6-19-15z" fill="#6f6d66"/>
      <path d="m20 15 6 5-5 4zM52 15l-6 5 5 4z" fill="#e8a99a"/>
      <circle cx="28" cy="30" r="3" fill="#f0c75e"/><circle cx="44" cy="30" r="3" fill="#f0c75e"/>
      <circle cx="28" cy="30" r="1.500" fill="#2b2a26"/><circle cx="44" cy="30" r="1.500" fill="#2b2a26"/>
      <path d="m36 39-3-3h6z" fill="#e8a99a"/>
      <path d="M8 33l9 1M8 40l9-2M64 33l-9 1M64 40l-9-2" stroke="#4a4a46" strokeWidth="1.500" strokeLinecap="round"/>
      <path d="M31 50h10l-2 18h-6z" fill="#eadfd0"/>
    </>
  ),
  casa: (
    <>
      <path d="M12 32h48v36H12z" fill="#f0d9ae"/>
      <path d="M36 32h24v36H36z" fill="#d9b878"/>
      <path d="M4 36 36 8l32 28-6 5-26-22L10 41z" fill="#a1321f"/>
      <path d="M22 48h12v20H22z" fill="#6b4a26"/>
      <path d="m52 34-7 10 7 5-8 9 4 10" stroke="#4a3a20" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
    </>
  ),
  puente: (
    <>
      <path d="M0 52h72v16H0z" fill="#1f6a86"/>
      <path d="M4 60h14M28 62h18M54 60h12" stroke="#a9d3e2" strokeWidth="3" strokeLinecap="round"/>
      <path d="M0 26h30l-6 12H0zM72 26H46l6 12h20z" fill="#c89a5b"/>
      <path d="M8 38h8v18H8zM56 38h8v18h-8z" fill="#8c6637"/>
      <path d="M4 26V14M14 26V14M24 26V14M50 26V14M60 26V14M68 26V14M2 15h26M46 15h24" stroke="#6b4a26" strokeWidth="3"/>
      <path d="m33 40 8 5-5 8-7-5z" fill="#a97c40"/>
    </>
  ),
  excavadora: (
    <>
      <path d="M12 32h26v22H12z" fill="#d9a441"/>
      <path d="M28 18h14l4 36H28z" fill="#b98324"/>
      <path d="M31 23h8l1 12h-9z" fill="#a9d3e2"/>
      <path d="m42 40 12-26 10 18" stroke="#b98324" strokeWidth="6" strokeLinejoin="round" fill="none"/>
      <path d="M56 32h14c0 9-5 13-14 12z" fill="#4a4a46"/>
      <rect x="6" y="54" width="46" height="14" rx="7" fill="#2b2a26"/>
      <circle cx="14" cy="61" r="3.500" fill="#eadfd0"/><circle cx="29" cy="61" r="3.500" fill="#eadfd0"/><circle cx="44" cy="61" r="3.500" fill="#eadfd0"/>
    </>
  ),
  helicoptero: (
    <>
      <path d="M6 14h50M31 14v10" stroke="#17465a" strokeWidth="4" strokeLinecap="round"/>
      <path d="M12 40c0-12 9-18 20-18 13 0 18 8 18 16 0 10-8 16-19 16S12 49 12 40z" fill="#c4442c"/>
      <path d="M12 40c0-12 8-17 17-18v18z" fill="#a9d3e2"/>
      <path d="M46 32h20v-9h5v17l-22 4z" fill="#a1321f"/>
      <path d="M22 54v8M40 54v8M12 63h40" stroke="#2b2a26" strokeWidth="4" strokeLinecap="round"/>
      <path d="M35 33h6v5h5v6h-5v5h-6v-5h-5v-6h5z" fill="#fffdf9"/>
    </>
  ),
};

export default function Pictogram({ name, className }: { name: PictogramName; className?: string }) {
  return (
    <svg viewBox="0 0 72 74" className={className} aria-hidden="true" focusable="false">
      {SHAPES[name]}
    </svg>
  );
}
