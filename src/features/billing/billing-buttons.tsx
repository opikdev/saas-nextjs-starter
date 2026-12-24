'use client';

import { type ReactNode, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import type { PaidPlanId } from '@/lib/plans';
import { openPortal, startCheckout } from './actions';

interface StripeButtonProps {
  getUrl: () => Promise<string | undefined>;
  variant?: 'default' | 'outline';
  children: ReactNode;
}

function StripeButton({ getUrl, variant = 'default', children }: StripeButtonProps) {
  const [pending, startTransition] = useTransition();
  const open = () =>
    startTransition(async () => {
      const url = await getUrl();
      if (url) window.location.assign(url);
    });
  return (
    <Button variant={variant} disabled={pending} onClick={open}>
      {pending ? 'Opening Stripe…' : children}
    </Button>
  );
}

export function UpgradeButton(props: { team: string; plan: PaidPlanId; name: string }) {
  return (
    <StripeButton getUrl={() => startCheckout(props.team, props.plan)}>
      {`Upgrade to ${props.name}`}
    </StripeButton>
  );
}

export function ManageButton({ team }: { team: string }) {
  return (
    <StripeButton variant="outline" getUrl={() => openPortal(team)}>
      Manage payments and invoices
    </StripeButton>
  );
}
