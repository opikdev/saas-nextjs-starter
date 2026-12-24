import Link from 'next/link';
import { type ReactNode, Suspense } from 'react';
import { requireMember } from '@/features/teams/member';

const link = 'underline-offset-4 hover:underline';

async function TeamNav({ params }: { params: Promise<{ team: string }> }) {
  const { team } = await requireMember((await params).team);
  return (
    <>
      <p className="min-w-0 font-medium break-words">{team.name}</p>
      <nav aria-label="Team" className="flex flex-wrap gap-4 text-sm">
        <Link href={`/t/${team.id}/notes`} className={link}>
          Notes
        </Link>
        <Link href={`/t/${team.id}/members`} className={link}>
          Members
        </Link>
        <Link href={`/t/${team.id}/billing`} className={link}>
          Billing
        </Link>
      </nav>
    </>
  );
}

export default function TeamLayout(props: {
  children: ReactNode;
  params: Promise<{ team: string }>;
}) {
  return (
    <>
      <div className="flex min-h-6 flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <Suspense>
          <TeamNav params={props.params} />
        </Suspense>
      </div>
      {props.children}
    </>
  );
}
