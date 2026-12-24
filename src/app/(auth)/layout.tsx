import Link from 'next/link';
import type { ReactNode } from 'react';
import { appName } from '@/lib/app';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-8 px-4 py-16">
      <header>
        <Link href="/" className="font-semibold">
          {appName}
        </Link>
      </header>
      <main className="space-y-6">{children}</main>
    </div>
  );
}
