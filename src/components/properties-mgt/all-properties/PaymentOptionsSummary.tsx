"use client";

import { Icon } from "@iconify/react/dist/iconify.js";
import { FUNDING_WINDOW_HOURS } from "@/src/lib/flexPayments";
import {
  IInstalmentConfig,
  IInviteFriendsConfig,
} from "@/src/lib/types/flexPayments";

interface Props {
  instalment?: IInstalmentConfig | null;
  inviteFriends?: IInviteFriendsConfig | null;
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <span className="text-zinc-500">{label}</span>
      <span className="font-semibold text-zinc-800 text-right">{value}</span>
    </div>
  );
}

function OptionCard({
  icon,
  title,
  description,
  enabled,
  children,
}: {
  icon: string;
  title: string;
  description: string;
  enabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-zinc-100 rounded-xl p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="font-bold text-zinc-800 text-sm flex items-center gap-2">
            <Icon icon={icon} className="text-base text-primary" />
            {title}
          </h4>
          <p className="text-xs text-zinc-500 mt-1">{description}</p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
            enabled
              ? "bg-emerald-50 text-emerald-700"
              : "bg-zinc-100 text-zinc-500"
          }`}
        >
          {enabled ? "On" : "Off"}
        </span>
      </div>
      {enabled && (
        <div className="mt-3 pt-3 border-t border-zinc-100">{children}</div>
      )}
    </div>
  );
}

function deadlineLabel(days: number): string {
  if (days === 0) return "At check-in";
  return `${days} day${days === 1 ? "" : "s"} before check-in`;
}

function splitLabel(cfg: IInviteFriendsConfig): string {
  if (cfg.allow_equal_split && cfg.allow_custom_split) {
    return "Equal shares or custom amounts";
  }
  return cfg.allow_equal_split ? "Equal shares only" : "Custom amounts only";
}

/**
 * Read-only view of a listing's other payment options (instalments and
 * invite-friends), for the property page. The owner sees here what was set,
 * including anything the property's agent switched on while listing; changes
 * are made on the edit form's Payments & Discounts step.
 */
export default function PaymentOptionsSummary({
  instalment,
  inviteFriends,
}: Props) {
  const instOn = !!instalment?.enabled;
  const inviteOn = !!inviteFriends?.enabled;

  return (
    <section>
      <h3 className="text-base font-bold text-zinc-500 uppercase tracking-widest mb-1 flex items-center gap-2">
        <Icon icon="solar:card-2-bold-duotone" className="text-base text-primary" />
        Other payment options
      </h3>
      <p className="text-xs text-zinc-400 mb-4">
        {instOn || inviteOn
          ? "Ways guests can pay for this listing besides paying in full. A guest picks one per booking."
          : "Guests pay in full when they book. No other payment options are on for this listing."}
      </p>

      <div className="grid gap-3 md:grid-cols-2">
        <OptionCard
          icon="solar:card-transfer-bold-duotone"
          title="Instalment payment"
          description="The guest pays part now and the balance later."
          enabled={instOn}
        >
          {instalment && (
            <>
              <Row
                label="Paid at booking"
                value={`${instalment.initial_percentage}%`}
              />
              <Row
                label="Balance"
                value={`${Math.max(0, 100 - instalment.initial_percentage)}%`}
              />
              <Row
                label="Balance due"
                value={deadlineLabel(
                  instalment.balance_deadline_days_before_checkin,
                )}
              />
              <p className="text-[11px] text-zinc-400 mt-2">
                The booking is confirmed on the first payment. The guest
                can&apos;t check in until the balance is paid; unpaid by the
                deadline, the booking is cancelled.
              </p>
            </>
          )}
        </OptionCard>

        <OptionCard
          icon="solar:users-group-rounded-bold-duotone"
          title="Invite friends to pay"
          description="The guest and friends each pay their own share of one booking."
          enabled={inviteOn}
        >
          {inviteFriends && (
            <>
              <Row
                label="People sharing"
                value={`${inviteFriends.min_contributors} to ${inviteFriends.max_contributors}`}
              />
              <Row label="How they split" value={splitLabel(inviteFriends)} />
              <Row
                label="Time to pay"
                value={`${FUNDING_WINDOW_HOURS} hours`}
              />
              <p className="text-[11px] text-zinc-400 mt-2">
                The dates are held while friends pay. If the booking isn&apos;t
                fully paid in time it is released and everyone is refunded.
              </p>
            </>
          )}
        </OptionCard>
      </div>
    </section>
  );
}
