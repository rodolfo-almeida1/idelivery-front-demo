import {
  browserPrintFontSizePx,
  browserPrintPageWidthMm,
  type ThermalPaperWidth,
} from '@/lib/print/paper-width'

/**
 * Documento HTML mínimo para cupom térmico no navegador (USB / driver Windows).
 * Evita página A4 com cupom minúsculo no centro: força largura da bobina no @page.
 */
export function wrapThermalBrowserDocument(input: {
  title: string
  paperWidth: ThermalPaperWidth
  bodyHtml: string
}): string {
  const pageWidth = browserPrintPageWidthMm(input.paperWidth)
  const fontSize = browserPrintFontSizePx(input.paperWidth)
  const titleEsc = String(input.title)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=${pageWidth}, initial-scale=1" />
  <title>${titleEsc}</title>
  <style>
    :root {
      --paper-width: ${pageWidth}mm;
      --font-size: ${fontSize}px;
      --line-height: 1.45;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: var(--paper-width);
      max-width: var(--paper-width);
      margin: 0;
      padding: 0;
      background: #fff;
      color: #000;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body {
      font-family: 'Courier New', Courier, monospace;
      font-size: var(--font-size);
      line-height: var(--line-height);
      font-weight: 700;
      padding: 2mm 2mm 4mm;
    }
    .ticket {
      width: 100%;
      color: #000;
    }
    .ticket * {
      color: #000 !important;
      -webkit-text-fill-color: #000 !important;
      opacity: 1 !important;
      font-weight: inherit;
    }
    @media print {
      /* Chrome/Edge ignoram var() em @page — sem valor fixo o preview vira A4 */
      @page {
        size: ${pageWidth}mm auto;
        margin: 0;
      }
      html, body {
        width: var(--paper-width) !important;
        max-width: var(--paper-width) !important;
        margin: 0 !important;
        padding: 2mm !important;
        background: #fff !important;
      }
      .ticket {
        width: 100% !important;
        page-break-inside: avoid;
      }
    }
  </style>
</head>
<body>
  <main class="ticket">
    ${input.bodyHtml}
  </main>
</body>
</html>`
}
