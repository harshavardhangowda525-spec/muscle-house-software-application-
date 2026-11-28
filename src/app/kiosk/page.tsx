import type { Metadata } from 'next';
import KioskApp from '@/components/kiosk/KioskApp';

export const metadata: Metadata = { title: 'Welcome' };
export const dynamic = 'force-dynamic';

export default function KioskPage() {
  return <KioskApp />;
}
