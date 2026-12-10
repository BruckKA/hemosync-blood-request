import { useEffect, useState } from "react";

interface DeadlineTimerProps {
  cutoffTime: string;
  editable?: boolean;
  onSaveCutoff?: (newCutoff: string) => Promise<void>;
}

interface CountdownState {
  statusText: string;
  timerText: string;
  toneClass: string;
}

function computeCountdown(cutoffTime: string): CountdownState {
  const [hourStr, minStr] = (cutoffTime || "14:00").split(":");
  const hour = Number(hourStr);
  const minute = Number(minStr);

  if (Number.isNaN(hour) || Number.isNaN(minute)) {
    return {
      statusText: "CUTOFF NOT SET",
      timerText: "--:--:--",
      toneClass: "bg-slate-800 border-slate-700 text-slate-200",
    };
  }

  const now = new Date();
  const target = new Date(now);
  target.setHours(hour, minute, 0, 0);

  const diffSeconds = Math.floor((target.getTime() - now.getTime()) / 1000);

  if (diffSeconds <= 0) {
    const pastSec = Math.abs(diffSeconds);
    const hrs = String(Math.floor(pastSec / 3600)).padStart(2, "0");
    const mins = String(Math.floor((pastSec % 3600) / 60)).padStart(2, "0");
    const secs = String(pastSec % 60).padStart(2, "0");
    return {
      statusText: "PAST DAILY PICKUP CUTOFF",
      timerText: `+${hrs}h ${mins}m ${secs}s elapsed`,
      toneClass: "bg-red-950 border-red-700 text-red-100",
    };
  }

  const hrs = String(Math.floor(diffSeconds / 3600)).padStart(2, "0");
  const mins = String(Math.floor((diffSeconds % 3600) / 60)).padStart(2, "0");
  const secs = String(diffSeconds % 60).padStart(2, "0");

  if (diffSeconds <= 1800) {
    return {
      statusText: "URGENT: CUTOFF APPROACHING",
      timerText: `${hrs}h ${mins}m ${secs}s remaining`,
      toneClass: "bg-amber-950 border-amber-600 text-amber-100",
    };
  }

  return {
    statusText: "ON SCHEDULE FOR DAILY PICKUP",
    timerText: `${hrs}h ${mins}m ${secs}s remaining`,
    toneClass: "bg-emerald-950 border-emerald-700 text-emerald-100",
  };
}

export default function DeadlineTimer({
  cutoffTime,
  editable = false,
  onSaveCutoff,
}: DeadlineTimerProps) {
  const [countdown, setCountdown] = useState<CountdownState>(() =>
    computeCountdown(cutoffTime)
  );
  const [editing, setEditing] = useState(false);
  const [draftTime, setDraftTime] = useState(cutoffTime);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraftTime(cutoffTime);
    setCountdown(computeCountdown(cutoffTime));
    const timer = setInterval(() => {
      setCountdown(computeCountdown(cutoffTime));
    }, 1000);
    return () => clearInterval(timer);
  }, [cutoffTime]);

  async function handleSave() {
    if (!onSaveCutoff || !draftTime) return;
    setSaving(true);
    try {
      await onSaveCutoff(draftTime);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className={`border rounded px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 ${countdown.toneClass}`}
    >
      <div className="flex flex-wrap items-center gap-4">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider opacity-80 block">
            Daily Blood Bank Pickup Cutoff
          </span>
          <span className="text-sm font-bold tracking-wide">
            {cutoffTime} — {countdown.statusText}
          </span>
        </div>

        <div className="border-l border-white/20 pl-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider opacity-80 block">
            Countdown
          </span>
          <span className="text-sm font-mono font-bold tabular-nums">
            {countdown.timerText}
          </span>
        </div>
      </div>

      {editable && onSaveCutoff && (
        <div className="flex items-center gap-2">
          {!editing ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="text-xs font-semibold px-3 py-1 rounded border border-white/30 hover:bg-white/10 cursor-pointer"
            >
              Adjust Cutoff Time
            </button>
          ) : (
            <>
              <input
                type="time"
                value={draftTime}
                onChange={(e) => setDraftTime(e.target.value)}
                className="text-xs px-2 py-1 rounded bg-white text-slate-900 font-semibold"
              />
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="text-xs font-semibold px-3 py-1 rounded bg-white text-slate-900 hover:bg-slate-200 cursor-pointer disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftTime(cutoffTime);
                  setEditing(false);
                }}
                className="text-xs font-semibold px-2 py-1 rounded border border-white/30 hover:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}