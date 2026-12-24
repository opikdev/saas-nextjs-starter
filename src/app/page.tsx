import Link from 'next/link';
import { Suspense } from 'react';
import { buttonVariants } from '@/components/ui/button-variants';
import { getUser } from '@/features/auth/user';
import { appName } from '@/lib/app';
import { formatPrice, plans } from '@/lib/plans';

const plainLink = 'underline-offset-4 hover:underline';

function SignedOutLinks() {
  return (
    <Link href="/sign-in" className={plainLink}>
      Sign in
    </Link>
  );
}

async function AccountLinks() {
  if (!(await getUser())) return <SignedOutLinks />;
  return (
    <Link href="/start" prefetch={false} className={plainLink}>
      Open the app
    </Link>
  );
}

function Plan(props: { name: string; price: number; description: string }) {
  return (
    <li className="space-y-4 rounded-lg border border-border p-6">
      <h3 className="font-semibold">{props.name}</h3>
      <p>
        <span className="text-3xl font-semibold tracking-tight">{formatPrice(props.price)}</span>
        <span className="text-muted-foreground"> a month per team</span>
      </p>
      <p>{props.description}</p>
    </li>
  );
}

export default function HomePage() {
  return (
    <div className="mx-auto max-w-4xl px-4">
      <header className="flex items-center justify-between py-4">
        <p className="font-semibold">{appName}</p>
        <nav aria-label="Main" className="flex gap-4 text-sm">
          <Link href="#pricing" className={plainLink}>
            Pricing
          </Link>
          <Suspense fallback={<SignedOutLinks />}>
            <AccountLinks />
          </Suspense>
        </nav>
      </header>
      <main>
        <section className="space-y-6 py-24 sm:py-32">
          <h1 className="max-w-xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Notes your whole team can find
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground">
            Write something down once, and everyone on the team has it.
          </p>
          <Link href="/sign-up" className={buttonVariants({ size: 'lg' })}>
            Create account
          </Link>
        </section>
        <section id="pricing" aria-labelledby="pricing-heading" className="space-y-6 pb-24">
          <h2 id="pricing-heading" className="text-2xl font-semibold tracking-tight">
            Pricing
          </h2>
          <p>Every team starts on Free. An owner can upgrade at any time.</p>
          <ul className="grid gap-4 sm:grid-cols-2">
            <Plan
              name={plans.free.name}
              price={plans.free.price}
              description={`Up to ${plans.free.maxNotes} notes, with as many people as you like.`}
            />
            <Plan
              name={plans.pro.name}
              price={plans.pro.price}
              description="As many notes and people as you like."
            />
          </ul>
        </section>
      </main>
    </div>
  );
}
