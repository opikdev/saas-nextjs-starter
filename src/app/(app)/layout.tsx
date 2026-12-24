import Link from 'next/link';
import type { ReactNode } from 'react';
import { SignOutButton } from '@/features/auth/components';
import { KeepSignedIn } from '@/features/auth/keep-signed-in';
import { appName } from '@/lib/app';

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl px-4">
      <KeepSignedIn />
      <header className="flex items-center justify-between gap-4 border-b border-border py-4">
        <Link href="/teams" className="font-semibold">
          {appName}
        </Link>
        <nav aria-label="Main" className="flex items-center gap-4 text-sm">
          <Link href="/teams" className="underline-offset-4 hover:underline">
            Teams
          </Link>
          <Link href="/settings" className="underline-offset-4 hover:underline">
            Settings
          </Link>
          <SignOutButton />
        </nav>
      </header>
      <main className="space-y-10 py-10">{children}</main>
    </div>
  );
}
