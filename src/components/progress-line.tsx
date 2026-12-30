import { cn } from "@/lib/utils";

export function ProgressLine({
  acquired,
  total,
  label,
  className,
}: {
  acquired: number;
  total: number;
  label: string;
  className?: string;
}) {
  const share = total === 0 ? 0 : acquired / total;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={acquired}
      aria-valuetext={`${acquired} of ${total}`}
      className={cn("h-3 overflow-hidden rounded-full bg-band-track", className)}
    >
      <div
        className="h-full origin-left rounded-full bg-primary transition-transform duration-300 motion-reduce:transition-none"
        style={{ transform: `scaleX(${share})` }}
      />
    </div>
  );
}
