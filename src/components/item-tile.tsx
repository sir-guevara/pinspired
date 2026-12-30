import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const TILTS = ["-rotate-12", "rotate-6", "-rotate-6", "rotate-12"];

function tiltFor(id: string): string {
  let sum = 0;
  for (const letter of id) sum += letter.charCodeAt(0);
  return TILTS[sum % TILTS.length] ?? "-rotate-12";
}

function Stamp({ id, date }: { id: string; date: string | null }) {
  return (
    <span className="absolute inset-0 grid place-items-center">
      <span className="animate-stamp motion-reduce:animate-none">
        <span
          className={cn(
            "grid size-24 place-items-center rounded-full bg-stamp text-stamp-foreground shadow-lg sm:size-28",
            tiltFor(id),
          )}
        >
          <span className="grid size-[86%] place-items-center rounded-full border-2 border-current">
            <span className="text-center font-display leading-none font-extrabold">
              <span className="block text-xl sm:text-2xl">Got it</span>
              {date ? (
                <span className="mt-1 block font-sans text-xs font-semibold">{date}</span>
              ) : null}
            </span>
          </span>
        </span>
      </span>
    </span>
  );
}

/** One pin: tap the picture to stamp it as acquired, tap again to undo. */
export function ItemTile({
  id,
  title,
  imageUrl,
  color,
  acquired,
  acquiredLabel = null,
  onToggle,
  eager = false,
  children,
}: {
  id: string;
  title: string;
  imageUrl: string;
  color?: string | null;
  acquired: boolean;
  acquiredLabel?: string | null;
  onToggle: () => void;
  eager?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <button
        type="button"
        aria-pressed={acquired}
        aria-label={`Got it: ${title}`}
        onClick={onToggle}
        className="group relative block aspect-[4/5] w-full cursor-pointer overflow-hidden rounded-lg bg-muted focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ring"
        style={color ? { backgroundColor: color } : undefined}
      >
        <img
          src={imageUrl}
          alt=""
          width={474}
          height={593}
          loading={eager ? "eager" : "lazy"}
          className={cn(
            "size-full object-cover transition-[opacity,filter] duration-200 motion-reduce:transition-none",
            acquired && "opacity-45 saturate-50",
          )}
        />
        {acquired ? (
          <Stamp id={id} date={acquiredLabel} />
        ) : (
          <span className="absolute bottom-2 left-2 grid size-9 place-items-center rounded-full border-2 border-stamp bg-card/90 text-stamp shadow-sm transition-colors group-hover:bg-stamp group-hover:text-stamp-foreground">
            <Check
              aria-hidden
              className="size-4 opacity-0 transition-opacity group-hover:opacity-100"
            />
          </span>
        )}
      </button>
      {children}
    </div>
  );
}
