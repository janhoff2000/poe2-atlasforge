import { Progress as ProgressPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

type Props = {
  value: number;
  label: string;
  className?: string;
};

export function Progress({ value, label, className }: Props) {
  const percent = Math.min(100, Math.max(0, value));
  return (
    <ProgressPrimitive.Root
      aria-label={label}
      value={percent}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-primary/20", className)}
    >
      <ProgressPrimitive.Indicator
        className="h-full w-full rounded-full bg-primary motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out"
        style={{ transform: `translateX(${percent - 100}%)` }}
      />
    </ProgressPrimitive.Root>
  );
}
