import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { appName } from '@/lib/app';
import './globals.css';

export const metadata: Metadata = {
  title: { default: appName, template: `%s · ${appName}` },
  description: 'Notes your whole team can find.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
