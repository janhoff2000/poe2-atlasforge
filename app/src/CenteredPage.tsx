import type { ReactNode } from "react";
import { VStack } from "@/components/ui/layout";
import { ScrollArea } from "@/components/ui/scroll-area";

const widths = { standard: "max-w-3xl", wide: "max-w-4xl", party: "max-w-[1200px]" };

export function CenteredPage({ children, width = "standard" }: {
  children: ReactNode;
  width?: keyof typeof widths;
}) {
  return (
    <ScrollArea className="min-h-0 flex-1 scheme-dark">
      <VStack align="center" padding="lg" gap="none">
        <VStack as="section" gap="lg" className={"w-full " + widths[width]}>
          {children}
        </VStack>
      </VStack>
    </ScrollArea>
  );
}
