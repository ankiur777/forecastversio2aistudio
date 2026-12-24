'use client';

import { AlertTriangle, CheckCircle2, Clock, ExternalLink, ShieldAlert, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { computeFreshnessStatus, safeExternalUrl, type FreshnessStatus } from '@/lib/bank-verification';

const STYLE: Record<FreshnessStatus, string> = {
  'Verified Today': 'border-emerald-200 bg-emerald-50 text-[#16875D] dark:text-[#2DBF91]',
  'Recently Verified': 'border-sky-200 bg-sky-50 text-sky-700',
  'Verification Required': 'border-amber-200 bg-amber-50 text-amber-800',
  Outdated: 'border-orange-200 bg-orange-50 text-orange-800',
  'Source Unavailable': 'border-red-200 bg-red-50 text-red-700',
};

export function FreshnessBadge({
  lastVerifiedAt,
  sourceUnavailable,
  linkBroken,
  compact,
}: {
  lastVerifiedAt?: string | null;
  sourceUnavailable?: boolean;
  linkBroken?: boolean;
  compact?: boolean;
}) {
  const status = computeFreshnessStatus(lastVerifiedAt, { sourceUnavailable, linkBroken });

  const Icon =
    status === 'Verified Today'
      ? CheckCircle2
      : status === 'Recently Verified'
      ? Clock
      : status === 'Source Unavailable'
      ? XCircle
      : status === 'Outdated'
      ? ShieldAlert
      : AlertTriangle;

  return (
    <Badge
      variant="outline"
      className={`inline-flex items-center gap-1 whitespace-nowrap font-medium ${STYLE[status]} ${compact ? 'px-1.5 py-0 text-[10px]' : 'text-[11px]'}`}
      title={lastVerifiedAt ? `Last verified: ${lastVerifiedAt}` : 'Not yet verified against official source'}
    >
      <Icon className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
      {status}
    </Badge>
  );
}

export function SafeExternalLink({
  href,
  label,
  className,
  fallbackText = 'Link unavailable',
  showIcon = true,
  broken = false,
}: {
  href?: string | null;
  label: string;
  className?: string;
  fallbackText?: string;
  showIcon?: boolean;
  broken?: boolean;
}) {
  const safe = safeExternalUrl(href);
  if (!safe || broken) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground" title={broken ? 'Link failed verification — update required' : 'No verified URL available'}>
        {broken ? <XCircle className="h-3 w-3 text-red-500" /> : null}
        {broken ? 'Link unavailable' : fallbackText}
      </span>
    );
  }
  return (
    <a
      href={safe}
      target="_blank"
      rel="noopener noreferrer"
      className={className || 'inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline'}
    >
      {label}
      {showIcon ? <ExternalLink className="h-3 w-3 shrink-0" /> : null}
    </a>
  );
}
