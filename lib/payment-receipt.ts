import { jsPDF } from 'jspdf';
import { formatINR, formatPaymentDate, purposeLabel, type PaymentRecord } from './payment-types';

export function downloadPaymentReceiptPdf(payment: PaymentRecord): void {
  if (payment.status !== 'SUCCESS' && payment.status !== 'REFUNDED') {
    throw new Error('Receipts are only available for verified successful or refunded payments.');
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(16, 35, 63); // Deep Navy #10233F
  doc.rect(0, 0, pageWidth, 34, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('VIDHATA FINANCE', 16, 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Official Digital Payment Receipt', 16, 23);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(payment.status === 'REFUNDED' ? 'REFUNDED' : 'PAYMENT VERIFIED', pageWidth - 16, 16, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(payment.receipt_number || payment.order_id, pageWidth - 16, 23, { align: 'right' });

  // Receipt Summary Strip
  doc.setFillColor(247, 249, 252);
  doc.roundedRect(16, 42, pageWidth - 32, 24, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(16, 42, pageWidth - 32, 24, 2, 2, 'S');

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  doc.text('AMOUNT PAID', 22, 50);
  doc.text('RECEIPT NUMBER', 85, 50);
  doc.text('PAYMENT DATE', 148, 50);

  doc.setTextColor(16, 35, 63);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(formatINR(payment.amount, payment.currency).replace('₹', 'INR '), 22, 59);
  doc.setFontSize(9.5);
  doc.text(payment.receipt_number || 'PENDING', 85, 59);
  doc.text(formatPaymentDate(payment.payment_timestamp || payment.server_verified_at || payment.created_at), 148, 59);

  // Key-value detail rows
  let y = 78;
  const drawSectionTitle = (title: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(16, 35, 63);
    doc.text(title, 16, y);
    y += 2;
    doc.setDrawColor(37, 99, 235);
    doc.setLineWidth(0.5);
    doc.line(16, y, 52, y);
    y += 7;
  };

  const drawRow = (label: string, value: string, bold = false) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(label, 16, y);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(value || '—', pageWidth - 16, y, { align: 'right' });
    y += 6.5;
    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.25);
    doc.line(16, y - 3, pageWidth - 16, y - 3);
  };

  drawSectionTitle('Customer Details');
  drawRow('Customer Name', payment.customer_name || '—', true);
  drawRow('Email Address', payment.customer_email || '—');
  drawRow('Mobile Number', payment.customer_mobile || '—');

  y += 5;
  drawSectionTitle('Transaction Details');
  drawRow('Order ID', payment.order_id, true);
  drawRow('Cashfree Payment ID', payment.cf_payment_id || '—');
  if (payment.bank_reference) drawRow('Bank Reference (UTR)', payment.bank_reference);
  drawRow('Payment Purpose', purposeLabel(payment.payment_purpose));
  if (payment.plan_slug) drawRow('Subscription Plan', payment.plan_slug.toUpperCase() + (payment.billing_cycle ? ` (${payment.billing_cycle})` : ''));
  drawRow('Payment Method', payment.payment_method || 'Online (Cashfree PG)');
  drawRow('Payment Status', payment.status, true);
  drawRow('Verification', payment.server_verified ? 'Verified via Cashfree server API' : 'Pending');

  if (payment.status === 'REFUNDED') {
    y += 5;
    drawSectionTitle('Refund Details');
    drawRow('Refund ID', payment.refund_id || '—');
    drawRow('Refund Amount', formatINR(payment.refund_amount ?? payment.amount, payment.currency).replace('₹', 'INR '), true);
    if (payment.refund_arn) drawRow('Refund ARN', payment.refund_arn);
    drawRow('Refunded Date', formatPaymentDate(payment.refunded_at));
  }

  y += 5;
  drawSectionTitle('Amount Summary');
  const baseAmt = payment.base_amount !== null && payment.base_amount !== undefined ? Number(payment.base_amount) : Number(payment.amount);
  const taxAmt = Number(payment.tax_amount || 0);
  drawRow('Base Amount', formatINR(baseAmt, payment.currency).replace('₹', 'INR '));
  if (taxAmt > 0) {
    drawRow(`Applicable Tax (${Number(payment.tax_pct || 0)}%)`, formatINR(taxAmt, payment.currency).replace('₹', 'INR '));
  }
  if (payment.coupon_code) drawRow('Coupon Applied', payment.coupon_code);
  drawRow('Total Amount Paid', formatINR(payment.amount, payment.currency).replace('₹', 'INR '), true);

  // Explicit legal notice (NOT a GST invoice)
  const footerY = 262;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(16, footerY - 6, pageWidth - 16, footerY - 6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Important Notice:', 16, footerY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text(
    'This document is a computer-generated payment receipt acknowledging receipt of payment via Cashfree Payments. It is NOT a GST Tax Invoice.',
    16,
    footerY + 4.5,
    { maxWidth: pageWidth - 32 }
  );
  doc.text(
    'For billing queries or formal tax invoicing requests, contact Vidhata Finance support quoting your Order ID.',
    16,
    footerY + 10.5,
    { maxWidth: pageWidth - 32 }
  );

  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`Generated ${new Date().toLocaleString('en-IN')} · Vidhata Finance`, pageWidth / 2, 286, { align: 'center' });

  doc.save(`Vidhata-Receipt-${(payment.receipt_number || payment.order_id).replace(/[^a-zA-Z0-9_-]/g, '')}.pdf`);
}
