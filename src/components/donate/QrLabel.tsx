import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Download, Printer, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDeliveryCode } from '../../lib/donation';
import type { DonationLot } from '../../types/sitedeck';

interface QrPayload {
  folio: string;
  short_url: string;
  qr_svg: string;
  donation: DonationLot;
}

/** El servidor genera el SVG; aun así se quitan scripts y eventos antes de insertarlo. */
function cleanSvg(svg: string): string {
  return svg.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+="[^"]*"/gi, '');
}

/** Etiqueta para la caja. Lleva el código de entrega, así que solo se muestra a quien ya lo tiene. */
export default function QrLabel({ folio, code }: { folio: string; code: string }) {
  const [label, setLabel] = useState<QrPayload | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setFailed(false);
      try {
        const res = await fetch(`/api/v1/donations/${encodeURIComponent(folio)}/qr`, {
          headers: { 'X-Delivery-Code': code },
          signal,
        });
        const body = (await res.json()) as QrPayload;
        if (!res.ok || !body.qr_svg) throw new Error(`HTTP ${res.status}`);
        setLabel(body);
      } catch {
        if (!signal?.aborted) setFailed(true);
      }
    },
    [folio, code]
  );

  useEffect(() => {
    const controller = new AbortController();
    setLabel(null);
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const copy = async () => {
    if (!label) return;
    try {
      await navigator.clipboard.writeText(label.short_url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Sin permiso para copiar, el seguimiento también se abre escribiendo el folio.
    }
  };

  const download = () => {
    if (!label) return;
    const url = URL.createObjectURL(new Blob([label.qr_svg], { type: 'image/svg+xml;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `etiqueta-${label.folio}.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-label={`Etiqueta QR de ${folio}`}>
      {/* Fondo y tinta fijos: el código debe leerse igual en tema oscuro y en papel. */}
      <div data-print-label className="rounded-2xl bg-[#ffffff] p-6 text-center text-[#23211c]">
        {label ? (
          <div
            role="img"
            aria-label="Código QR para seguir la donación"
            className="mx-auto size-52 [&>svg]:size-full"
            dangerouslySetInnerHTML={{ __html: cleanSvg(label.qr_svg) }}
          />
        ) : (
          <div role="status" className="mx-auto grid size-52 place-items-center rounded-xl bg-[#efece4] p-4 text-sm font-medium">
            {failed ? 'No se pudo cargar el QR. Copia el folio y el código en la caja.' : 'Preparando el QR…'}
          </div>
        )}
        <p className="mt-3 text-lg font-extrabold tabular-nums tracking-tight">{folio}</p>
        <p className="mt-1 text-sm">
          Código de entrega: <strong className="text-base font-extrabold tracking-wide">{formatDeliveryCode(code)}</strong>
        </p>
        {label && (
          <>
            <p className="mt-2 text-sm font-semibold leading-snug">{label.donation.target_center_name}</p>
            <p className="mt-1 text-sm leading-snug">{label.donation.item_description}</p>
          </>
        )}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
        El código sirve para confirmar la recepción. No publiques fotos de la etiqueta; para compartir, usa el enlace.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {failed ? (
          <Button variant="outline" className="h-11 cursor-pointer px-4" onClick={() => void load()}>
            <RefreshCw aria-hidden="true" />
            Reintentar
          </Button>
        ) : (
          <>
            <Button className="h-11 cursor-pointer px-4" disabled={!label} onClick={() => window.print()}>
              <Printer aria-hidden="true" />
              Imprimir
            </Button>
            <Button variant="outline" className="h-11 cursor-pointer px-4" disabled={!label} onClick={() => void copy()}>
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              <span aria-live="polite">{copied ? 'Copiado' : 'Copiar enlace'}</span>
            </Button>
            <Button variant="outline" className="h-11 cursor-pointer px-4" disabled={!label} onClick={download}>
              <Download aria-hidden="true" />
              Descargar
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
