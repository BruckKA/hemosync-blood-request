import { useEffect, useRef, useState } from "react";

interface SignaturePadProps {
  label: string;
  value: string;
  onChange: (base64Jpeg: string) => void;
  required?: boolean;
}

export default function SignaturePad({
  label,
  value,
  onChange,
  required = false,
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const [hasSigned, setHasSigned] = useState(Boolean(value));

  function fillWhiteBackground() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle clinical signature guide line
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(16, canvas.height - 26);
    ctx.lineTo(canvas.width - 16, canvas.height - 26);
    ctx.stroke();
  }

  useEffect(() => {
    fillWhiteBackground();
  }, []);

  useEffect(() => {
    if (!value && hasStrokeRef.current) {
      hasStrokeRef.current = false;
      setHasSigned(false);
      fillWhiteBackground();
    }
  }, [value]);

  function getPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const { x, y } = getPoint(e);

    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    hasStrokeRef.current = true;
  }

  function handlePointerUp() {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokeRef.current) return;

    const jpegDataUrl = canvas.toDataURL("image/jpeg", 0.65);
    setHasSigned(true);
    onChange(jpegDataUrl);
  }

  function handleClear() {
    hasStrokeRef.current = false;
    setHasSigned(false);
    fillWhiteBackground();
    onChange("");
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-700">
          {label} {required && <span className="text-red-700">*</span>}
        </label>
        <div className="flex items-center gap-3">
          <span
            className={`text-xs font-medium ${
              hasSigned ? "text-emerald-700" : "text-slate-500"
            }`}
          >
            {hasSigned ? "Signature Captured" : "Draw signature below"}
          </span>
          <button
            type="button"
            onClick={handleClear}
            className="text-xs font-semibold px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={520}
        height={130}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="w-full h-28 border border-slate-300 rounded bg-white touch-none cursor-crosshair"
      />
    </div>
  );
}