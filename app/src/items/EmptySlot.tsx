import { useId, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";

export function EmptySlot({ icon, onCraft, onChoose, children }: {
  children?: ReactNode;
  icon?: LucideIcon;
  onCraft: () => void;
  onChoose?: () => void;
}) {
  return (
    <VStack fill align="center" justify="center" gap="md">
      <SlotIllustration icon={icon} />
      <Text variant="subheadline" weight="medium">{icon ? "Nothing equipped here" : "No gear for this slot"}</Text>
      <VStack align="center" gap="sm">
        {children}
        <Button size="sm" variant="outline" onClick={onChoose ?? onCraft}>{onChoose ? "Choose item" : "Craft item"}</Button>
      </VStack>
    </VStack>
  );
}

function SlotIllustration({ icon: Icon }: { icon?: LucideIcon }) {
  const steel = useId();
  const glow = useId();
  return (
    <svg aria-hidden="true" width="184" height="112" viewBox="0 0 184 112" className="text-primary">
      <defs>
        <linearGradient id={steel} x2="0" y2="1">
          <stop stopColor="currentColor" />
          <stop offset=".55" stopColor="currentColor" stopOpacity=".25" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".64" />
        </linearGradient>
        <radialGradient id={glow}>
          <stop stopColor="currentColor" stopOpacity=".42" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="92" cy="43" r="43" fill={`url(#${glow})`} />
      <g fill="none" stroke="currentColor">
        <circle cx="92" cy="56" r="51" opacity=".26" strokeDasharray="2 6" />
        <circle cx="92" cy="56" r="44" opacity=".42" />
        <path d="M7 56h32m106 0h32" opacity=".4" />
        <path d="m25 52 4 4-4 4-4-4zm134 0 4 4-4 4-4-4z" className="fill-background" />
      </g>
      {Icon ? (
        <g>
          <path d="M92 20 123 38V74L92 92 61 74V38Z" stroke="currentColor" fill={`url(#${steel})`} />
          <path d="M92 25 119 40.5V71.5L92 87 65 71.5V40.5Z" fill="black" fillOpacity=".52" stroke="white" strokeOpacity=".26" />
          <Icon x="74" y="38" size={36} strokeWidth={1.5} className="text-foreground" />
          <path d="m92 12 4 8-4 8-4-8zm0 72 4 8-4 8-4-8z" fill="currentColor" stroke="white" strokeOpacity=".48" />
        </g>
      ) : <Anvil steel={steel} />}
    </svg>
  );
}

function Anvil({ steel }: { steel: string }) {
  return (
    <>
      <path d="M48 91h88" stroke="currentColor" opacity=".4" />
      <g strokeLinejoin="round" stroke="white" strokeOpacity=".36" fill={`url(#${steel})`}>
        <path d="M53 52h18v12Q60 62 53 52Z" />
        <path d="M71 47h55v11h-8c-13 0-19 18-3 23H72c15-6 10-16-1-17Z" />
        <path d="m72 81-6 6v4h55v-4l-6-6Z" />
        <path d="M71 47h55v5H71zM66 87h55v4H66z" fill="currentColor" />
        <path d="m92 12 10 14-10 14-10-14Z" fill="currentColor" />
        <path d="m92 12 3 14H82Z" fill="white" fillOpacity=".68" />
        <path d="M95 26h7L92 40Z" fill="black" fillOpacity=".42" />
      </g>
      <path d="M76 37l-4-5m35 4 4-5m-8 12 8-2m-30 2-6-2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M80 47h24" stroke="white" strokeLinecap="round" strokeOpacity=".85" strokeWidth="2" />
    </>
  );
}
