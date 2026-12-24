/** UPI payment links and QR codes (NPCI "upi://pay" format). Works offline. */
import qrcode from 'qrcode-generator';

const UPI_ID = /^[a-z0-9._-]{2,256}@[a-z][a-z0-9]{1,63}$/;

/** "Ramesh@OKSBI " -> "ramesh@oksbi", or null when it is not a UPI ID. */
export function normalizeUpiId(text: string): string | null {
  const id = text.trim().toLowerCase();
  return UPI_ID.test(id) ? id : null;
}

export function upiLink(p: { upiId: string; name: string; amount: number; note?: string }): string {
  const parts = [
    ['pa', p.upiId],
    ['pn', p.name],
    ['am', p.amount.toFixed(2)],
    ['cu', 'INR'],
    ['tn', p.note ?? ''],
  ].filter(([, v]) => v);
  // "@" stays as it is: some UPI apps do not read %40.
  return `upi://pay?${parts
    .map(([k, v]) => `${k}=${encodeURIComponent(v as string).replace(/%40/g, '@')}`)
    .join('&')}`;
}

/** QR code as one SVG path in a `size` x `size` box, one unit per square. */
export function qrPath(text: string): { size: number; d: string } {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  let d = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  }
  return { size, d };
}
