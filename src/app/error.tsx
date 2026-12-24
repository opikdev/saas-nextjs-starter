'use client';

import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-16">
      <PageHeading>Something went wrong</PageHeading>
      <p>Nothing you did caused this. Try again in a moment.</p>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
