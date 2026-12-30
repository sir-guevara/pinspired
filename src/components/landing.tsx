import { useState } from "react";
import { SignInControls } from "@/components/auth-controls";
import { ItemTile } from "@/components/item-tile";
import { ProgressLine } from "@/components/progress-line";
import { SITE_NAME } from "@/lib/site";
import bedding from "@/assets/demo/bedding.webp";
import chair from "@/assets/demo/chair.webp";
import lamp from "@/assets/demo/lamp.webp";
import mirror from "@/assets/demo/mirror.webp";
import moka from "@/assets/demo/moka.webp";
import mugs from "@/assets/demo/mugs.webp";
import rug from "@/assets/demo/rug.webp";
import vase from "@/assets/demo/vase.webp";

const SAMPLES = [
  { id: "lamp", title: "Mushroom lamp", imageUrl: lamp },
  { id: "chair", title: "Blue lounge chair", imageUrl: chair },
  { id: "vase", title: "Wavy glass vase", imageUrl: vase },
  { id: "moka", title: "Moka pot", imageUrl: moka },
  { id: "rug", title: "Checkerboard rug", imageUrl: rug },
  { id: "mugs", title: "Stoneware mugs", imageUrl: mugs },
  { id: "mirror", title: "Wavy mirror", imageUrl: mirror },
  { id: "bedding", title: "Striped bedding", imageUrl: bedding },
];

const STEPS = [
  {
    title: "Copy your board's link",
    text: "On Pinterest, open the board and copy its link. The board can't be set to secret.",
  },
  {
    title: "Paste it here",
    text: "Every pin we can see on the board becomes an item, with its picture and shop link.",
  },
  {
    title: "Tap what you've got",
    text: "Each tap stamps an item. Pin more later and check the board again to add them.",
  },
];

export function Landing({ signInError }: { signInError: string | null }) {
  const [found, setFound] = useState<ReadonlySet<string>>(new Set(["vase", "moka", "mugs"]));

  function toggle(id: string) {
    setFound((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  return (
    <main>
      <section className="bg-band text-band-foreground">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 pt-6 pb-12 sm:px-6 lg:grid-cols-[5fr_7fr] lg:items-center lg:gap-14 lg:pt-8 lg:pb-16">
          <div>
            <h1 className="text-5xl leading-[0.98] font-extrabold tracking-tight sm:text-6xl xl:text-7xl">
              Your Pinterest board, ticked off.
            </h1>
            <p className="mt-5 max-w-md text-lg leading-relaxed">
              Paste a board link and every pin becomes something to find. Stamp each one when it's
              yours.
            </p>
            {signInError ? (
              <p
                role="alert"
                className="mt-6 max-w-md rounded-lg bg-card p-4 text-sm text-card-foreground"
              >
                Sign-in didn't finish. {signInError} You can start it again below.
              </p>
            ) : null}
            <div className="mt-8">
              <SignInControls />
            </div>
          </div>

          <div>
            <div className="mb-4 flex items-center gap-4">
              <p
                className="shrink-0 font-display text-lg font-bold tabular-nums"
                aria-live="polite"
              >
                {found.size} of {SAMPLES.length} found
              </p>
              <ProgressLine
                acquired={found.size}
                total={SAMPLES.length}
                label="Sample board progress"
                className="flex-1"
              />
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {SAMPLES.map((item) => (
                <li key={item.id}>
                  <ItemTile
                    {...item}
                    eager
                    acquired={found.has(item.id)}
                    onToggle={() => toggle(item.id)}
                  >
                    <p className="mt-1.5 truncate text-sm font-medium">{item.title}</p>
                  </ItemTile>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm">This is a sample board. Tap a picture to try it.</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
        <h2 className="text-3xl font-bold tracking-tight">Start with a board you already have</h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3 md:gap-10">
          {STEPS.map((step, index) => (
            <li key={step.title} className="border-t-2 border-primary pt-4">
              <h3 className="text-xl font-bold">
                {index + 1}. {step.title}
              </h3>
              <p className="mt-2 max-w-prose leading-relaxed text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <footer className="border-t">
        <p className="mx-auto max-w-7xl px-4 py-6 text-sm text-muted-foreground sm:px-6">
          {SITE_NAME} is not made by or connected with Pinterest.
        </p>
      </footer>
    </main>
  );
}
