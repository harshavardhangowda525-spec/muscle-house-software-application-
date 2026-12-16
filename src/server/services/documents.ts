import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { prisma } from '../db';
import { audit } from '../audit';
import { notFound, AppError } from '../errors';
import { getSettings } from '../settings';
import { paths, safeJoin } from '../env';
import { ensureUploadOnDisk } from './uploads';
import { formatDate, formatDateTime, durationLabel } from '@/lib/dates';
import { formatINR } from '@/lib/money';
import { parseSnapshot, planTitle } from '@/lib/plan';
import { parseTerms } from '@/lib/terms-format';
import { genderLabel, type AppSettings } from '@/lib/settings-schema';

// Standard PDF fonts are used so documents render identically offline on any machine.
// They cannot draw the ₹ glyph, so amounts are printed as "INR 4,000.00".
const inr = (p: number) => formatINR(p, { symbol: 'INR ', decimals: true });

const A4 = { w: 595.28, h: 841.89 };
const M = 48;
const INK = '#16181B';
const MUTED = '#4A5058';
const LINE = '#D5D8DC';

type Doc = PDFKit.PDFDocument;

function hexOk(h: string) { return /^#[0-9a-fA-F]{6}$/.test(h) ? h : INK; }

function newDoc(title: string): Doc {
  return new PDFDocument({ size: 'A4', margins: { top: M, bottom: M + 24, left: M, right: M }, bufferPages: true, info: { Title: title, Producer: 'Infinity Gym OS', Creator: 'Infinity Gym OS' } });
}

function ensureSpace(doc: Doc, needed: number) {
  if (doc.y + needed > A4.h - M - 24) doc.addPage();
}

function header(doc: Doc, s: AppSettings, docTitle: string, ref: string, subRef?: string) {
  const top = M;
  let textX = M;
  if (s.logoFile) {
    try {
      const logo = safeJoin(paths.uploads, 'branding', s.logoFile);
      if (fs.existsSync(logo) && /\.(png|jpe?g)$/i.test(logo)) {
        doc.image(logo, M, top, { fit: [44, 44] });
        textX = M + 56;
      }
    } catch { /* ignore broken logo */ }
  }
  if (textX === M) {
    doc.roundedRect(M, top, 44, 44, 8).fill(INK);
    doc.fillColor(hexOk(s.primaryColor)).font('Helvetica-Bold').fontSize(16).text(initials(s.gymName), M, top + 14, { width: 44, align: 'center' });
    textX = M + 56;
  }
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(16).text(s.gymName.toUpperCase(), textX, top + 4, { width: 260 });
  const contact = [s.address, s.contactPhone, s.contactEmail].filter(Boolean).join('  ·  ');
  doc.fillColor(MUTED).font('Helvetica').fontSize(8.5).text(contact || ' ', textX, doc.y + 2, { width: 260 });

  const rx = A4.w - M - 200;
  doc.fillColor(MUTED).font('Helvetica').fontSize(8.5).text(docTitle.toUpperCase(), rx, top + 2, { width: 200, align: 'right', characterSpacing: 0.8 });
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(14).text(ref, rx, top + 15, { width: 200, align: 'right' });
  if (subRef) doc.fillColor(MUTED).font('Helvetica').fontSize(8.5).text(subRef, rx, top + 33, { width: 200, align: 'right' });

  const y = Math.max(doc.y, top + 50) + 10;
  doc.moveTo(M, y).lineTo(A4.w - M, y).lineWidth(2).strokeColor(INK).stroke();
  doc.y = y + 16;
  doc.x = M;
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'G';
}

function banner(doc: Doc, text: string, sub: string, tone: 'warn' | 'ok' | 'neutral') {
  const color = tone === 'warn' ? '#B3261E' : tone === 'ok' ? '#1E7A34' : MUTED;
  const y = doc.y;
  doc.roundedRect(M, y, A4.w - 2 * M, 34, 5).lineWidth(1.5).strokeColor(color).stroke();
  doc.fillColor(color).font('Helvetica-Bold').fontSize(10.5).text(text, M + 12, y + 11, { width: 300, characterSpacing: 0.6 });
  doc.fillColor(color).font('Helvetica').fontSize(8.5).text(sub, M + 300, y + 12, { width: A4.w - 2 * M - 312, align: 'right' });
  doc.y = y + 48;
  doc.x = M;
}

function sectionTitle(doc: Doc, title: string) {
  ensureSpace(doc, 60);
  doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(8.5).text(title.toUpperCase(), M, doc.y, { characterSpacing: 1 });
  doc.moveDown(0.4);
}

/** Two-column key/value grid with borders. */
function kvGrid(doc: Doc, rows: [string, string][]) {
  const colW = (A4.w - 2 * M) / 2;
  const pad = 8;
  for (let i = 0; i < rows.length; i += 2) {
    const pair = rows.slice(i, i + 2);
    const heights = pair.map(([, v]) => doc.font('Helvetica-Bold').fontSize(10).heightOfString(v || '—', { width: colW - 2 * pad }));
    const h = Math.max(...heights) + 26;
    ensureSpace(doc, h);
    const y = doc.y;
    pair.forEach(([k, v], j) => {
      const x = M + j * colW;
      doc.rect(x, y, colW, h).lineWidth(0.6).strokeColor(LINE).stroke();
      doc.fillColor(MUTED).font('Helvetica').fontSize(7.5).text(k, x + pad, y + 6, { width: colW - 2 * pad });
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(10).text(v || '—', x + pad, y + 17, { width: colW - 2 * pad });
    });
    if (pair.length === 1) doc.rect(M + colW, y, colW, h).lineWidth(0.6).strokeColor(LINE).stroke();
    doc.y = y + h;
  }
  doc.x = M;
  doc.moveDown(1);
}

function table(doc: Doc, rows: [string, string][], total?: [string, string]) {
  const w = A4.w - 2 * M;
  for (const [k, v] of rows) {
    ensureSpace(doc, 24);
    const y = doc.y;
    doc.rect(M, y, w, 22).lineWidth(0.6).strokeColor(LINE).stroke();
    doc.fillColor('#3A3F45').font('Helvetica').fontSize(9.5).text(k, M + 10, y + 7, { width: w / 2 });
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(9.5).text(v, M + w / 2, y + 7, { width: w / 2 - 10, align: 'right' });
    doc.y = y + 22;
  }
  if (total) {
    ensureSpace(doc, 30);
    const y = doc.y;
    doc.rect(M, y, w, 28).fill('#F2F3F5');
    doc.rect(M, y, w, 28).lineWidth(0.6).strokeColor(LINE).stroke();
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(10.5).text(total[0], M + 10, y + 9, { width: w / 2 });
    doc.fontSize(12.5).text(total[1], M + w / 2, y + 8, { width: w / 2 - 10, align: 'right' });
    doc.y = y + 28;
  }
  doc.x = M;
  doc.moveDown(1);
}

function termsPages(doc: Doc, t: { version: string; title: string; content: string; effectiveDate: string; isDemo: boolean }) {
  doc.addPage();
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(14).text(t.title, M, M);
  doc.fillColor(MUTED).font('Helvetica').fontSize(9).text(`Version ${t.version}  ·  Effective ${formatDate(t.effectiveDate)}  ·  Accepted terms attached to this record`);
  if (t.isDemo) doc.fillColor('#B3261E').font('Helvetica-Bold').fontSize(9).text('DEMONSTRATION TEXT — NOT THE GYM\'S OFFICIAL TERMS');
  doc.moveDown(0.8);
  const width = A4.w - 2 * M;
  for (const b of parseTerms(t.content)) {
    if (b.type === 'h1') { ensureSpace(doc, 40); doc.moveDown(0.4).fillColor(INK).font('Helvetica-Bold').fontSize(11.5).text(b.text, M, doc.y, { width }); doc.moveDown(0.3); }
    else if (b.type === 'h2') { ensureSpace(doc, 30); doc.fillColor(INK).font('Helvetica-Bold').fontSize(10).text(b.text, M, doc.y, { width }); doc.moveDown(0.2); }
    else if (b.type === 'clause') {
      ensureSpace(doc, 20);
      const y = doc.y;
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(9.5).text(b.number, M, y, { width: 34 });
      doc.font('Helvetica').text(b.text, M + 36, y, { width: width - 36, align: 'left' });
      doc.moveDown(0.35);
    } else if (b.type === 'bullet') {
      ensureSpace(doc, 20);
      const y = doc.y;
      doc.fillColor(INK).font('Helvetica').fontSize(9.5).text('•', M + 8, y, { width: 12 });
      doc.text(b.text, M + 22, y, { width: width - 22 });
      doc.moveDown(0.25);
    } else { ensureSpace(doc, 20); doc.fillColor(INK).font('Helvetica').fontSize(9.5).text(b.text, M, doc.y, { width }); doc.moveDown(0.45); }
    doc.x = M;
  }
}

function footers(doc: Doc, s: AppSettings) {
  const range = doc.bufferedPageRange();
  const generated = formatDateTime(new Date());
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    const y = A4.h - M + 2;
    doc.moveTo(M, y - 8).lineTo(A4.w - M, y - 8).lineWidth(0.6).strokeColor(LINE).stroke();
    const left = `Generated ${generated}  ·  Page ${i + 1} of ${range.count}${s.pdfFooterNote ? '  ·  ' + s.pdfFooterNote : ''}`;
    doc.fillColor('#5A6068').font('Helvetica').fontSize(7.5).text(left, M, y, { width: 380, lineBreak: false, height: 10 });
    doc.text('Powered by Infinity Web & Apps', A4.w - M - 160, y, { width: 160, align: 'right', lineBreak: false, height: 10 });
  }
}

async function writePdf(doc: Doc, file: string): Promise<void> {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  await new Promise<void>((resolve, reject) => {
    const out = fs.createWriteStream(tmp);
    out.on('finish', () => resolve());
    out.on('error', reject);
    doc.on('error', reject);
    doc.pipe(out);
    doc.end();
  });
  fs.renameSync(tmp, file);
}

const ENQ_STATUS: Record<string, string> = { NEW: 'New enquiry', INTERESTED: 'Interested', FOLLOW_UP: 'Follow-up required', READY: 'Ready to join', CONVERTED: 'Converted', CLOSED: 'Closed' };
const PAY_STATUS: Record<string, string> = { NOT_INITIATED: 'Not initiated', PENDING: 'Pending payment', AWAITING_VERIFICATION: 'Awaiting verification', VERIFIED: 'Verified', REJECTED: 'Rejected', CANCELLED: 'Cancelled' };

function customerRows(c: { fullName: string; phone: string; gender: string | null; email: string | null; dateOfBirth: string | null; address: string | null; emergencyContactName: string | null; emergencyContactPhone: string | null; emergencyContactRelation: string | null; createdAt: Date }): [string, string][] {
  const rows: [string, string][] = [['Full name', c.fullName], ['Mobile', '+91 ' + c.phone]];
  const gender = genderLabel(c.gender);
  if (gender) rows.push(['Gender', gender]);
  if (c.email) rows.push(['Email', c.email]);
  if (c.dateOfBirth) rows.push(['Date of birth', formatDate(c.dateOfBirth)]);
  if (c.emergencyContactName || c.emergencyContactPhone) {
    const who = [c.emergencyContactName, c.emergencyContactRelation ? `(${c.emergencyContactRelation})` : ''].filter(Boolean).join(' ');
    rows.push(['Emergency contact', [who, c.emergencyContactPhone ? '+91 ' + c.emergencyContactPhone : ''].filter(Boolean).join(' · ')]);
  }
  if (c.address) rows.push(['Address', c.address]);
  return rows;
}

export async function generateEnquiryPdf(enquiryId: string, adminId?: string) {
  const s = await getSettings();
  const e = await prisma.enquiry.findUnique({ where: { id: enquiryId }, include: { customer: true, termsAcceptances: { include: { termsVersion: true }, orderBy: { acceptedAt: 'desc' } } } });
  if (!e) throw notFound('Enquiry');
  const snap = parseSnapshot(e.interestedPlanSnapshot);
  await ensureUploadOnDisk('branding', s.logoFile);
  const doc = newDoc(`Enquiry ${e.enquiryReference}`);
  header(doc, s, 'Enquiry form', e.enquiryReference, `Enquiry date ${formatDate(e.createdAt.toISOString().slice(0, 10))}`);
  if (s.demoMode) banner(doc, 'DEMONSTRATION RECORD', 'Sample data — not a real customer', 'neutral');
  sectionTitle(doc, 'Customer information');
  kvGrid(doc, [...customerRows(e.customer), ['Enquiry status', ENQ_STATUS[e.status] ?? e.status]]);
  sectionTitle(doc, 'Requirement');
  kvGrid(doc, [
    ['Personal training', e.wantsPersonalTraining == null ? 'Not asked' : e.wantsPersonalTraining ? 'Yes - interested' : 'No'],
    ['How they heard about us', e.leadSource ?? 'Not given'],
    ...(e.comments ? [['Comments / requirements', e.comments] as [string, string]] : []),
  ]);
  sectionTitle(doc, 'Interested membership');
  if (snap) {
    table(doc, [
      ['Plan', snap.name], ['Duration', durationLabel(snap.duration, snap.durationUnit)],
      ['Price quoted at enquiry', inr(snap.breakdown.payableAmountPaise)],
    ]);
  } else {
    doc.fillColor(MUTED).font('Helvetica').fontSize(10).text('No specific plan selected.').moveDown(1);
  }
  sectionTitle(doc, 'Terms acceptance');
  const acc = e.termsAcceptances[0];
  if (acc) kvGrid(doc, [['Terms version', `${acc.termsVersion.version} (effective ${formatDate(acc.termsVersion.effectiveDate)})`], ['Accepted at', formatDateTime(acc.acceptedAt)]]);
  else doc.fillColor(MUTED).font('Helvetica').fontSize(10).text('Terms were not accepted with this enquiry. Acceptance is required before registration.').moveDown(1);
  doc.fillColor(MUTED).font('Helvetica').fontSize(8.5).text('This is an enquiry record only. It is not a membership, invoice or receipt.', M, doc.y + 6);
  if (acc) termsPages(doc, acc.termsVersion);
  footers(doc, s);

  const fileName = `${e.enquiryReference}.pdf`;
  const rel = path.posix.join('enquiries', fileName);
  await writePdf(doc, safeJoin(paths.documents, 'enquiries', fileName));
  const row = await upsertDocument({ customerId: e.customerId, enquiryId: e.id, type: 'ENQUIRY_FORM', fileName, rel, status: e.status, adminId });
  if (adminId) await audit({ adminId, action: 'PDF_GENERATED', entityType: 'Enquiry', entityId: e.id, summary: fileName });
  return row;
}

export async function generateMembershipPdf(membershipId: string, adminId?: string) {
  const s = await getSettings();
  const m = await prisma.membership.findUnique({
    where: { id: membershipId },
    include: { customer: true, enquiry: true, payments: { orderBy: { createdAt: 'desc' } }, termsAcceptances: { include: { termsVersion: true }, orderBy: { acceptedAt: 'desc' } } },
  });
  if (!m) throw notFound('Membership');
  const snap = parseSnapshot(m.planSnapshot);
  const verified = m.payments.find((p) => p.status === 'VERIFIED');
  const latest = m.payments[0];
  // Acceptance linked to this registration, else the customer's still-valid earlier acceptance.
  const acc = m.termsAcceptances[0] ?? (await prisma.termsAcceptance.findFirst({ where: { customerId: m.customerId }, orderBy: { acceptedAt: 'desc' }, include: { termsVersion: true } }));

  await ensureUploadOnDisk('branding', s.logoFile);
  const doc = newDoc(`Membership ${m.membershipReference}`);
  header(doc, s, 'Membership registration', m.membershipReference, m.enquiry ? `From enquiry ${m.enquiry.enquiryReference}` : `Registered ${formatDate(m.createdAt.toISOString().slice(0, 10))}`);
  if (m.membershipStatus === 'CANCELLED') banner(doc, 'CANCELLED', m.cancelReason ? `Reason: ${m.cancelReason}`.slice(0, 80) : 'This registration was cancelled', 'neutral');
  else if (verified) banner(doc, 'PAYMENT VERIFIED', `Verified ${formatDateTime(verified.verifiedAt)}`, 'ok');
  else banner(doc, 'PENDING PAYMENT — NOT A RECEIPT', 'Reissued once staff verify payment', 'warn');
  if (s.demoMode) banner(doc, 'DEMONSTRATION RECORD', 'Sample data — not a real customer', 'neutral');

  sectionTitle(doc, 'Member details');
  const rows = customerRows(m.customer);
  rows.push(['Registered', formatDate(m.createdAt.toISOString().slice(0, 10))]);
  if (m.guardianName) rows.push(['Guardian consent', `${m.guardianName} · +91 ${m.guardianPhone ?? ''} · ${formatDateTime(m.guardianConsentAt)}`]);
  kvGrid(doc, rows);

  sectionTitle(doc, 'Membership & charges');
  const pt = snap?.category === 'PERSONAL_TRAINING';
  const chargeRows: [string, string][] = [
    ['Plan', snap ? (pt ? `${snap.name} (personal training)` : snap.name) : '—'],
    [pt ? 'Validity' : 'Duration', snap ? durationLabel(snap.duration, snap.durationUnit) : '—'],
    ...(pt && snap?.sessions ? [['PT sessions included', String(snap.sessions)] as [string, string]] : []),
    ...(snap?.addOns ?? []).flatMap((a) => [
      ['Add-on package', `${a.name} (personal training) · ${durationLabel(a.duration, a.durationUnit)}${a.sessions ? ` · ${a.sessions} sessions` : ''}`] as [string, string],
    ]),
    ['Start date', formatDate(m.startDate)],
    ['Expiry date', formatDate(m.expiryDate)],
    [snap?.addOns?.length ? `Price (${planTitle(snap)})` : 'Membership price', inr(m.basePricePaise)],
  ];
  if (m.discountPaise) chargeRows.push(['Discount', '- ' + inr(m.discountPaise)]);
  chargeRows.push(['Registration fee', inr(m.registrationFeePaise)]);
  if (m.taxPaise) chargeRows.push([`Tax (${((snap?.taxBasisPoints ?? 0) / 100).toFixed(2).replace(/\.00$/, '')}%)`, inr(m.taxPaise)]);
  chargeRows.push(['Payment status', PAY_STATUS[latest?.status ?? 'NOT_INITIATED'] ?? '—']);
  if (verified) {
    chargeRows.push(['Payment method', verified.paymentMethod]);
    if (verified.transactionReference) chargeRows.push(['Payment reference', verified.transactionReference]);
  }
  table(doc, chargeRows, ['Final payable amount', inr(m.payableAmountPaise)]);

  const conditions = snap ? [...(snap.conditions ?? []), ...(snap.addOns ?? []).flatMap((a) => a.conditions ?? [])] : [];
  if (conditions.length) {
    sectionTitle(doc, 'Package terms');
    conditions.forEach((c, i) => {
      ensureSpace(doc, 20);
      doc.fillColor(INK).font('Helvetica').fontSize(9.5).text(`${i + 1}.  ${c}`, M, doc.y, { width: A4.w - 2 * M });
      doc.moveDown(0.3);
    });
    doc.moveDown(0.6);
  }

  sectionTitle(doc, 'Terms and conditions acceptance');
  if (acc) {
    kvGrid(doc, [
      ['Accepted terms version', `${acc.termsVersion.version} (effective ${formatDate(acc.termsVersion.effectiveDate)})`],
      ['Acceptance timestamp', formatDateTime(acc.acceptedAt)],
      ['Acceptance status', acc.acceptanceStatus === 'ACCEPTED' ? 'Accepted' : 'Superseded by a later version'],
      ['Accepted via', acc.context === 'ENQUIRY' ? 'Kiosk (with enquiry)' : 'Kiosk (registration)'],
    ]);
    doc.fillColor(MUTED).font('Helvetica').fontSize(8.5).text('The full text of the accepted terms is attached on the following page(s).');
  } else {
    doc.fillColor('#B3261E').font('Helvetica-Bold').fontSize(10).text('No terms acceptance is recorded for this registration.');
  }
  if (acc) termsPages(doc, acc.termsVersion);
  footers(doc, s);

  const fileName = `${m.membershipReference}.pdf`;
  const rel = path.posix.join('memberships', fileName);
  await writePdf(doc, safeJoin(paths.documents, 'memberships', fileName));
  const row = await upsertDocument({ customerId: m.customerId, membershipId: m.id, enquiryId: m.enquiryId ?? undefined, type: 'MEMBERSHIP_REGISTRATION', fileName, rel, status: latest?.status ?? m.membershipStatus, adminId });
  if (adminId) await audit({ adminId, action: 'PDF_GENERATED', entityType: 'Membership', entityId: m.id, summary: fileName });
  return row;
}

async function upsertDocument(a: { customerId: string; enquiryId?: string; membershipId?: string; type: string; fileName: string; rel: string; status: string; adminId?: string }) {
  const existing = await prisma.document.findFirst({ where: { documentType: a.type, fileName: a.fileName } });
  const data = { customerId: a.customerId, enquiryId: a.enquiryId ?? null, membershipId: a.membershipId ?? null, documentType: a.type, fileName: a.fileName, filePath: a.rel, statusAtGeneration: a.status, generatedById: a.adminId ?? null, generatedAt: new Date() };
  return existing ? prisma.document.update({ where: { id: existing.id }, data }) : prisma.document.create({ data });
}

/** Best-effort background generation (never fails the customer flow). */
export function generateInBackground(kind: 'enquiry' | 'membership', id: string): void {
  const run = kind === 'enquiry' ? generateEnquiryPdf(id) : generateMembershipPdf(id);
  run.catch(() => undefined);
}

export async function documentFile(id: string): Promise<{ abs: string; fileName: string }> {
  const d = await prisma.document.findUnique({ where: { id } });
  if (!d) throw notFound('Document');
  const abs = safeJoin(paths.documents, d.filePath);
  if (!fs.existsSync(abs)) {
    // Cloud preview has no persistent disk: rebuild the PDF from the database record.
    if (d.membershipId) await generateMembershipPdf(d.membershipId);
    else if (d.enquiryId) await generateEnquiryPdf(d.enquiryId);
    if (!fs.existsSync(abs)) throw new AppError('The PDF file is missing. Use Regenerate to create it again.', 404);
  }
  return { abs, fileName: d.fileName };
}

export async function listDocuments(q?: string, type?: string, page = 1) {
  const where = {
    ...(type && type !== 'ALL' ? { documentType: type } : {}),
    ...(q ? { OR: [{ fileName: { contains: q.toUpperCase() } }, { customer: { fullName: { contains: q, mode: 'insensitive' as const } } }] } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.document.count({ where }),
    prisma.document.findMany({ where, orderBy: { generatedAt: 'desc' }, skip: (page - 1) * 25, take: 25, include: { customer: true } }),
  ]);
  return { total, rows, page, pageSize: 25 };
}
