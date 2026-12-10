import type { RequestStatus } from "../types/transfusion";

interface StatusBadgeProps {
  status: RequestStatus;
  isEmergency?: boolean;
  hasReaction?: boolean;
}

const STATUS_STYLES: Record<RequestStatus, string> = {
  Pending: "bg-amber-100 text-amber-900 border-amber-300",
  "Cross-Matching": "bg-blue-100 text-blue-900 border-blue-300",
  "Ready for Pickup": "bg-emerald-100 text-emerald-900 border-emerald-400",
  Issued: "bg-slate-200 text-slate-800 border-slate-400",
  Transfused: "bg-teal-100 text-teal-900 border-teal-400",
};

export default function StatusBadge({ status, isEmergency, hasReaction }: StatusBadgeProps) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      {isEmergency && (
        <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-[#c62828] text-white">
          * EMERGENCY
        </span>
      )}
      {hasReaction && (
        <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-red-900 text-white">
          REACTION
        </span>
      )}
      <span className={`px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide rounded border ${STATUS_STYLES[status]}`}>
        {status}
      </span>
    </div>
  );
}