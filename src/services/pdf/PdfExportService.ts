import { jsPDF } from 'jspdf';
import {
  buildShopifyVariantNumericId,
  buildVariantSku,
  getActiveModelVariant,
  getActiveSections,
  getSelectedChoice,
  getSelectedChoicesMulti,
} from '../../core/configHelpers';
import type {
  PricingQuote,
  ProductConfiguration,
  ProductDefinition,
  RenderedPreviews,
} from '../../core/types';
import { renderCanopyAtlas } from '../../engine/uvAtlasCompositor';

export interface GeneratedPdfResult {
  blob: Blob;
  fileName: string;
  metadata: {
    documentId: string;
    fileName: string;
    orderAttachmentKey: string;
    generatedAt: string;
  };
}

export function captureDieCutProofDataUrl(
  product: ProductDefinition,
  config: ProductConfiguration
): string {
  const modelVariant = getActiveModelVariant(product, config);
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  renderCanopyAtlas(canvas, product, config, modelVariant, {
    showGuides: true,
    showUvDebug: false,
  });
  return canvas.toDataURL('image/jpeg', 0.9);
}

export function buildProductionPdf(
  product: ProductDefinition,
  config: ProductConfiguration,
  quote: PricingQuote,
  previews: RenderedPreviews,
  triggerDownload = true
): GeneratedPdfResult {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentW = pageW - margin * 2;
  const generatedAt = new Date().toISOString();
  const documentId = `PDF-${config.designId}-${Date.now().toString(36).toUpperCase()}`;
  const sku = buildVariantSku(product, config);
  const variantId = buildShopifyVariantNumericId(product, config);
  const orderAttachmentKey = `shopify/orders/${config.designId}/${documentId}.pdf`;
  const fileName = `${config.designId}_Production_Summary.pdf`;

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 28, 'F');
  doc.setTextColor(241, 178, 65);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('CUSTOM CANOPY STUDIO · PRODUCTION SPECIFICATION SHEET', margin, 9);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(product.name, margin, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `Design ID: ${config.designId}   |   SKU: ${sku}   |   Variant ID: ${variantId}`,
    margin,
    23.5
  );

  let y = 35;

  // Order & Variant Summary Box
  const sizeChoice = getSelectedChoice(product, config, 'size');
  const frameChoice = getSelectedChoice(product, config, 'frame');
  const sideChoice = getSelectedChoice(product, config, 'sideWalls');
  const halfChoice = getSelectedChoice(product, config, 'halfWalls');
  const accessories = getSelectedChoicesMulti(product, config, 'accessories');

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentW, 38, 2, 2, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('1. Product Configuration & Variant Selections', margin + 4, y + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const leftSpecs = [
    `Size / 3D Model: ${sizeChoice?.label ?? 'N/A'}`,
    `Frame Package: ${frameChoice?.label ?? 'N/A'}`,
    `Side Walls: ${sideChoice?.label ?? 'None'}`,
    `Half Walls: ${halfChoice?.label ?? 'None'}`,
  ];
  leftSpecs.forEach((line, idx) => {
    doc.text(line, margin + 4, y + 13 + idx * 5.5);
  });

  const rightSpecs = [
    `Quantity: ${quote.quantity} unit(s)`,
    `Accessories: ${accessories.length > 0 ? accessories.map((a) => a.shortLabel).join(', ') : 'None'}`,
    `Generated: ${new Date(generatedAt).toLocaleString()}`,
    `Order Ref: ${orderAttachmentKey}`,
  ];
  rightSpecs.forEach((line, idx) => {
    doc.text(line, margin + contentW * 0.52, y + 13 + idx * 5.5);
  });

  y += 43;

  // Pricing Breakdown Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`2. Dynamic Pricing Quote (${quote.quoteId})`, margin, y + 4);
  y += 7;

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentW, 7, 'F');
  doc.setFontSize(8);
  doc.text('Line Item', margin + 3, y + 4.8);
  doc.text('Category', margin + 104, y + 4.8);
  doc.text('Unit', margin + 136, y + 4.8);
  doc.text('Line Total', margin + contentW - 3, y + 4.8, { align: 'right' });
  y += 7;

  doc.setFont('helvetica', 'normal');
  for (const item of quote.lineItems) {
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 6, margin + contentW, y + 6);
    doc.setTextColor(30, 41, 59);
    doc.text(item.label.slice(0, 56), margin + 3, y + 4.2);
    doc.setTextColor(100, 116, 139);
    doc.text(item.category.toUpperCase(), margin + 104, y + 4.2);
    doc.text(`$${item.unitAmount.toFixed(2)}`, margin + 136, y + 4.2);
    doc.setTextColor(15, 23, 42);
    doc.text(`$${item.totalAmount.toFixed(2)}`, margin + contentW - 3, y + 4.2, { align: 'right' });
    y += 6;
  }

  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y + 1, contentW, 8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`TOTAL (${quote.currency})`, margin + 3, y + 6.2);
  doc.setTextColor(241, 178, 65);
  doc.text(`$${quote.totalPrice.toFixed(2)}`, margin + contentW - 3, y + 6.2, { align: 'right' });
  y += 14;

  // Multi-angle 3D Previews
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('3. 3D Multi-Angle Render Previews', margin, y + 4);
  y += 7;

  const angles: Array<{ key: keyof RenderedPreviews['views3D']; label: string }> = [
    { key: 'hero', label: '3/4 Hero' },
    { key: 'front', label: 'Front' },
    { key: 'back', label: 'Back' },
    { key: 'left', label: 'Left' },
  ];

  const cardW = (contentW - 9) / 4;
  const cardH = 34;
  angles.forEach((ang, i) => {
    const x = margin + i * (cardW + 3);
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(x, y, cardW, cardH + 6, 1.5, 1.5, 'FD');
    const imgUrl = previews.views3D[ang.key];
    if (imgUrl) {
      doc.addImage(imgUrl, 'JPEG', x + 1, y + 1, cardW - 2, cardH - 2);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text(ang.label, x + cardW / 2, y + cardH + 3.5, { align: 'center' });
  });
  y += cardH + 12;

  if (config.designNotes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Customer Design Notes:', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.text(config.designNotes.slice(0, 180), margin, y + 4.5, { maxWidth: contentW });
  }

  // PAGE 2: 2D Die-Cut Proof & Per-Section Manufacturing Specs
  doc.addPage();
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 18, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`2D Print Die-Cut Proof & Section Specifications · ${config.designId}`, margin, 11.5);

  let y2 = 24;
  const dieCutUrl = previews.dieCut2DDataUrl || captureDieCutProofDataUrl(product, config);
  const proofSize = 95;
  doc.setDrawColor(203, 213, 225);
  doc.rect((pageW - proofSize) / 2, y2, proofSize, proofSize);
  doc.addImage(dieCutUrl, 'JPEG', (pageW - proofSize) / 2 + 1, y2 + 1, proofSize - 2, proofSize - 2);
  y2 += proofSize + 8;

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('4. Section-by-Section Customization Details', margin, y2);
  y2 += 5;

  const activeSections = getActiveSections(product, config);
  doc.setFontSize(7.8);

  for (const sec of activeSections) {
    if (y2 > 268) {
      doc.addPage();
      y2 = 16;
    }
    const state = config.sections[sec.id];
    if (!state) continue;

    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y2, contentW, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(
      `${sec.label}   |   Color: ${state.backgroundColor}${state.pantoneCode ? ` (${state.pantoneCode})` : ''}   |   Layers: ${state.layers.length}`,
      margin + 3,
      y2 + 4.4
    );
    y2 += 7;

    if (state.layers.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setTextColor(100, 116, 139);
      doc.text('Solid color panel (no text or uploaded artwork)', margin + 4, y2 + 3.5);
      y2 += 6;
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      for (const layer of state.layers) {
        if (y2 > 275) {
          doc.addPage();
          y2 = 16;
        }
        const desc =
          layer.type === 'text'
            ? `[TEXT] "${layer.text}" · Font: ${layer.fontFamily.split(',')[0].replace(/"/g, '')} · ${layer.fontSize}px · ${layer.color} · Pos(${Math.round(layer.x * 100)}%, ${Math.round(layer.y * 100)}%) · Rot ${layer.rotation}°`
            : `[ARTWORK] ${layer.fileName} (${layer.naturalWidth}×${layer.naturalHeight}px) · Size(${Math.round(layer.width * 100)}%×${Math.round(layer.height * 100)}%) · Pos(${Math.round(layer.x * 100)}%, ${Math.round(layer.y * 100)}%) · Rot ${layer.rotation}°`;
        doc.text(desc.slice(0, 112), margin + 4, y2 + 3.5);
        y2 += 5;
      }
    }
    y2 += 1.5;
  }

  // Shopify Attachment Footer
  doc.setFont('courier', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `SHOPIFY_ORDER_ATTACHMENT: ${JSON.stringify({
      documentId,
      orderAttachmentKey,
      designId: config.designId,
      sku,
      variantId,
      quoteId: quote.quoteId,
      totalPrice: quote.totalPrice,
    })}`,
    margin,
    287
  );

  const blob = doc.output('blob');
  if (triggerDownload) {
    doc.save(fileName);
  }

  return {
    blob,
    fileName,
    metadata: {
      documentId,
      fileName,
      orderAttachmentKey,
      generatedAt,
    },
  };
}
