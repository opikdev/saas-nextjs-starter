import Link from 'next/link';
import { PageHeading } from '@/components/page-heading';

export default function NotFound() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-16">
      <PageHeading>Page not found</PageHeading>
      <p>It may have been deleted, or the address may be wrong.</p>
      <Link href="/" className="underline underline-offset-4">
        Go to the home page
      </Link>
    </main>
  );
}
