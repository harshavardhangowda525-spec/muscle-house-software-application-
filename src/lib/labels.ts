export const ENQUIRY_STATUS_LABEL: Record<string, string> = {
  NEW: 'New enquiry', INTERESTED: 'Interested', FOLLOW_UP: 'Follow-up required', READY: 'Ready to join', CONVERTED: 'Converted', CLOSED: 'Closed',
};
export const MEMBERSHIP_STATUS_LABEL: Record<string, string> = {
  PENDING_PAYMENT: 'Pending payment', AWAITING_VERIFICATION: 'Awaiting verification', ACTIVE: 'Active', EXPIRED: 'Expired', CANCELLED: 'Cancelled',
};
export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  NOT_INITIATED: 'Not initiated', PENDING: 'Pending payment', AWAITING_VERIFICATION: 'Awaiting verification', VERIFIED: 'Verified', REJECTED: 'Rejected', CANCELLED: 'Cancelled',
};
const TONES: Record<string, [string, string]> = {
  NEW: ['#1A2440', '#9DB6F5'], INTERESTED: ['#1C2A2A', '#7FD6C6'], FOLLOW_UP: ['#2A2410', '#F2D36B'], READY: ['#24300F', '#C6F432'],
  CONVERTED: ['#23262A', '#C9CDD2'], CLOSED: ['#1B1C1E', '#8A9098'],
  PENDING_PAYMENT: ['#2A1F10', '#F5B36B'], PENDING: ['#2A1F10', '#F5B36B'], AWAITING_VERIFICATION: ['#2A2410', '#F2D36B'], ACTIVE: ['#24300F', '#C6F432'],
  VERIFIED: ['#24300F', '#C6F432'], EXPIRED: ['#23262A', '#C9CDD2'], CANCELLED: ['#1B1C1E', '#8A9098'], REJECTED: ['#2A1714', '#F59A8F'], NOT_INITIATED: ['#1B1C1E', '#8A9098'],
  DRAFT: ['#1A2440', '#9DB6F5'], PUBLISHED: ['#24300F', '#C6F432'], RETIRED: ['#1B1C1E', '#8A9098'],
};
export function tone(status: string): { background: string; color: string } {
  const t = TONES[status] ?? ['#23262A', '#C9CDD2'];
  return { background: t[0], color: t[1] };
}
