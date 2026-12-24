import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageHeading } from '@/components/page-heading';
import { Alert } from '@/components/ui/alert';
import { ManageButton, UpgradeButton } from '@/features/billing/billing-buttons';
import { getBilling } from '@/features/billing/data';
import { formatPrice, plans } from '@/lib/plans';

export const metadata: Metadata = { title: 'Billing' };

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' });

async function Billing({ params }: Pick<PageProps<'/t/[team]/billing'>, 'params'>) {
  const { team } = await params;
  const billing = await getBilling(team);
  const plan = plans[billing.plan];
  const isFree = billing.plan === 'free';
  return (
    <>
      {billing.status === 'past_due' && (
        <Alert variant="destructive">
          The last payment failed. Update the card to keep your plan.
        </Alert>
      )}
      <section aria-labelledby="plan-heading" className="space-y-2">
        <h2 id="plan-heading" className="text-lg font-semibold">{`${plan.name} plan`}</h2>
        <p>
          {isFree
            ? `Up to ${plan.maxNotes} notes. Pro has no limit, for ${formatPrice(plans.pro.price)} a month.`
            : 'As many notes as you like.'}
        </p>
        {!isFree && billing.cancelsAt && (
          <p>{`Ends on ${dateFormat.format(billing.cancelsAt)}. After that, your team is on the Free plan.`}</p>
        )}
        {!isFree && !billing.cancelsAt && billing.renewsAt && (
          <p>{`Renews on ${dateFormat.format(billing.renewsAt)}.`}</p>
        )}
      </section>
      {!billing.enabled ? (
        <p className="text-muted-foreground">Payments aren’t set up yet.</p>
      ) : billing.isOwner ? (
        <div className="flex flex-wrap gap-3">
          {isFree && <UpgradeButton team={team} plan="pro" name={plans.pro.name} />}
          {billing.hasHistory && <ManageButton team={team} />}
        </div>
      ) : (
        <p className="text-muted-foreground">Only an owner can change the plan.</p>
      )}
    </>
  );
}

export default function BillingPage({ params }: PageProps<'/t/[team]/billing'>) {
  return (
    <>
      <PageHeading>Billing</PageHeading>
      <Suspense fallback={<p role="status">Loading your plan…</p>}>
        <Billing params={params} />
      </Suspense>
    </>
  );
}
