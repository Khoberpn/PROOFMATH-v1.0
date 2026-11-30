import { AlertTriangle, CheckCircle2, MinusCircle, XCircle } from 'lucide-react';
import { VerificationState } from '../schemas/types';

interface StatusBadgeProps {
  state: VerificationState;
  labelOverride?: string;
}

export function StatusBadge({ state, labelOverride }: StatusBadgeProps) {
  switch (state) {
    case 'VERIFIED':
      return (
        <span className="status-badge status-verified" role="status">
          <CheckCircle2 size={14} aria-hidden="true" />
          <span>{labelOverride ?? 'VERIFIED'}</span>
        </span>
      );
    case 'WARNING':
      return (
        <span className="status-badge status-warning" role="status">
          <AlertTriangle size={14} aria-hidden="true" />
          <span>{labelOverride ?? 'WARNING'}</span>
        </span>
      );
    case 'FAILED':
      return (
        <span className="status-badge status-failed" role="status">
          <XCircle size={14} aria-hidden="true" />
          <span>{labelOverride ?? 'FAILED'}</span>
        </span>
      );
    case 'NOT_APPLICABLE':
      return (
        <span className="status-badge status-na" role="status">
          <MinusCircle size={14} aria-hidden="true" />
          <span>{labelOverride ?? 'NOT APPLICABLE'}</span>
        </span>
      );
  }
}
