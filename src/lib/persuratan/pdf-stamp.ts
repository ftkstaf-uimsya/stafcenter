import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import QRCode from "qrcode";
import type { QrPosition } from "@/types/persuratan";

const POINTS_PER_MM = 72 / 25.4;
const CAPTION_FONT_SIZE = 6;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

// Posisi QR disimpan dalam persen dari pojok kiri atas halaman (sama dengan pratinjau di browser),
// sedangkan koordinat PDF dihitung dari pojok kiri bawah.
export async function stampQrIntoPdf(
  pdfBytes: Uint8Array,
  verificationUrl: string,
  token: string,
  position: QrPosition
): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(pdfBytes);
  const pageCount = pdf.getPageCount();
  const pageIndex = clamp(Math.round(position.page) - 1, 0, pageCount - 1);
  const page = pdf.getPage(pageIndex);
  const { width, height } = page.getSize();

  const qrPng = await QRCode.toBuffer(verificationUrl, {
    type: "png",
    errorCorrectionLevel: "M",
    margin: 1,
    width: 600,
  });
  const qrImage = await pdf.embedPng(qrPng);
  const font = await pdf.embedFont(StandardFonts.Helvetica);

  const size = clamp(position.size_mm, 15, 50) * POINTS_PER_MM;
  const x = clamp((position.x_percent / 100) * width, 0, width - size);
  const top = clamp((position.y_percent / 100) * height, 0, height - size - CAPTION_FONT_SIZE * 2);
  const y = height - top - size;

  page.drawImage(qrImage, { x, y, width: size, height: size });
  const caption = token;
  const captionWidth = font.widthOfTextAtSize(caption, CAPTION_FONT_SIZE);
  page.drawText(caption, {
    x: x + (size - captionWidth) / 2,
    y: y - CAPTION_FONT_SIZE - 1,
    size: CAPTION_FONT_SIZE,
    font,
    color: rgb(0.06, 0.09, 0.16),
  });

  return pdf.save();
}
