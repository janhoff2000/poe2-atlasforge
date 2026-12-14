export function labelColor(color: string | null): string | undefined {
  return color ? `color-mix(in oklab, ${color} 85%, var(--foreground))` : undefined;
}
