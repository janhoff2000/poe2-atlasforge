import { useEffect, useState, type ComponentType } from "react";
import {
  Calculator,
  Download,
  FilePlus2,
  GitCompareArrows,
  Network,
  NotebookPen,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { HStack, Spacer, VStack } from "@/components/ui/layout";
import { NavItem } from "@/components/ui/nav-item";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { CalcResult, DisplayStat, formatStat, loadBuild, newBuild } from "@/engine";

type Status =
  | { kind: "busy"; message: string }
  | { kind: "ready" }
  | { kind: "error"; message: string };

type Screen = {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  /** One plain sentence on what the screen is for: PoB's tabs are hard to guess from their names. */
  about: string;
};

// The same screens as PoB's tabs, in the same order, so PoB players find everything.
const screenGroups: Screen[][] = [
  [
    { id: "tree", label: "Tree", icon: Network, about: "Spend passive points and see what each node changes." },
    { id: "skills", label: "Skills", icon: Sparkles, about: "Choose your skill gems and supports, and which skill the numbers are for." },
    { id: "items", label: "Items", icon: Shirt, about: "Equip gear and see what an item would change before you swap it." },
    { id: "calcs", label: "Calcs", icon: Calculator, about: "Every number broken down, so you can see where it comes from." },
  ],
  [
    { id: "configuration", label: "Configuration", icon: SlidersHorizontal, about: "Describe the fight: buffs you have up, the enemy's state, and boss stats." },
    { id: "notes", label: "Notes", icon: NotebookPen, about: "Your own notes for this build." },
  ],
  [
    { id: "compare", label: "Compare", icon: GitCompareArrows, about: "Put another build next to this one and compare the numbers." },
    { id: "party", label: "Party", icon: Users, about: "Add the auras and buffs your party members give you." },
  ],
];
const importScreen: Screen = {
  id: "import",
  label: "Import build",
  icon: Download,
  about: "Paste a build code from Path of Building (PoE2) or the contents of a saved build file.",
};
const allScreens = [...screenGroups.flat(), importScreen];

export default function App() {
  const [result, setResult] = useState<CalcResult | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "busy", message: "Starting the engine…" });
  const [screenId, setScreenId] = useState("import");
  const [paletteOpen, setPaletteOpen] = useState(false);

  async function run(message: string, action: () => Promise<CalcResult>, then?: () => void) {
    setStatus({ kind: "busy", message });
    try {
      setResult(await action());
      setStatus({ kind: "ready" });
      then?.();
    } catch (err) {
      setStatus({ kind: "error", message: String(err) });
    }
  }

  // The first call waits for the engine to finish booting.
  useEffect(() => {
    run("Starting the engine…", newBuild);
  }, []);

  // Ctrl+K opens the command palette from anywhere, as in Linear.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const screen = allScreens.find((s) => s.id === screenId) ?? importScreen;
  const startNewBuild = () => run("Creating a new build…", newBuild, () => setScreenId("tree"));

  return (
    <HStack align="stretch" gap="xs" padding="xs" className="h-screen bg-background text-foreground">
      <Sidebar current={screen.id} onNavigate={setScreenId} onNewBuild={startNewBuild} />

      <VStack as="main" fill className="overflow-hidden rounded-lg border bg-card">
        <BuildHeader title={screen.label} result={result} />
        <HStack fill align="stretch" className="min-h-0">
          <VStack fill className="min-h-0">
            {screen.id === "import" ? (
              <ImportView
                status={status}
                onLoad={(code) => run("Loading the build…", () => loadBuild(code), () => setScreenId("tree"))}
              />
            ) : (
              <NotBuiltYet screen={screen} />
            )}
          </VStack>
          <StatColumn result={result} status={status} />
        </HStack>
      </VStack>

      <CommandDialog open={paletteOpen} onOpenChange={setPaletteOpen} title="Go to" description="Jump to a screen or run a command">
        <Command>
          <CommandInput placeholder="Go to a screen or run a command" />
          <CommandList>
            <CommandEmpty>Nothing matches.</CommandEmpty>
            <CommandGroup heading="Go to">
              {allScreens.map((s) => (
                <CommandItem
                  key={s.id}
                  onSelect={() => {
                    setScreenId(s.id);
                    setPaletteOpen(false);
                  }}
                >
                  <s.icon className="text-muted-foreground" />
                  {s.label}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup heading="Build">
              <CommandItem
                onSelect={() => {
                  setPaletteOpen(false);
                  startNewBuild();
                }}
              >
                <FilePlus2 className="text-muted-foreground" />
                New build
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </HStack>
  );
}

function Sidebar({
  current,
  onNavigate,
  onNewBuild,
}: {
  current: string;
  onNavigate: (id: string) => void;
  onNewBuild: () => void;
}) {
  return (
    <VStack as="nav" aria-label="Screens" gap="lg" paddingX="xs" paddingY="sm" className="w-56 shrink-0">
      {/* No Search button yet: until search covers nodes, items and settings it would only
          repeat this sidebar. Ctrl+K still opens it for keyboard users. */}
      <HStack paddingX="sm">
        <Text variant="headline" as="span">
          Atlasforge
        </Text>
      </HStack>

      {screenGroups.map((group) => (
        <VStack as="ul" gap="xs" key={group[0].id}>
          {group.map((s) => (
            <li key={s.id}>
              <NavItem icon={s.icon} active={s.id === current} onClick={() => onNavigate(s.id)}>
                {s.label}
              </NavItem>
            </li>
          ))}
        </VStack>
      ))}

      <Spacer />

      <VStack as="ul" gap="xs">
        <li>
          <NavItem icon={Download} active={current === importScreen.id} onClick={() => onNavigate(importScreen.id)}>
            Import build
          </NavItem>
        </li>
        <li>
          <NavItem icon={FilePlus2} onClick={onNewBuild}>
            New build
          </NavItem>
        </li>
      </VStack>
    </VStack>
  );
}

/** The screen title and who the character is, on every screen. */
function BuildHeader({ title, result }: { title: string; result: CalcResult | null }) {
  const character = result?.stats.character;
  return (
    <HStack as="header" gap="sm" paddingX="lg" paddingY="sm" className="h-12 shrink-0 border-b">
      <Text variant="headline" as="h1">
        {title}
      </Text>
      {character && (
        <HStack gap="xs">
          {character.level != null && <Badge variant="outline">Level {character.level}</Badge>}
          {character.class_name && <Badge variant="outline">{character.class_name}</Badge>}
          {character.ascendancy && <Badge variant="outline">{character.ascendancy}</Badge>}
        </HStack>
      )}
    </HStack>
  );
}

function ImportView({ status, onLoad }: { status: Status; onLoad: (code: string) => void }) {
  const [code, setCode] = useState("");
  const busy = status.kind === "busy";
  return (
    <VStack fill align="center" justify="center" padding="xl">
      <VStack as="section" gap="lg" className="w-full max-w-xl">
        <VStack gap="xs">
          <Text variant="title2" as="h2">
            Import a build
          </Text>
          <Text tone="secondary">{importScreen.about}</Text>
        </VStack>
        <Textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          aria-label="Build code"
          spellCheck={false}
          className="h-40 resize-none"
        />
        <HStack gap="md">
          <Button disabled={busy || !code.trim()} onClick={() => onLoad(code)}>
            Load build
          </Button>
          {status.kind === "error" && (
            <Text variant="subheadline" lines={2} className="text-destructive" title={status.message}>
              {status.message}
            </Text>
          )}
        </HStack>
      </VStack>
    </VStack>
  );
}

/** Says what a screen will be for, so the empty app still explains PoB's tabs. */
function NotBuiltYet({ screen }: { screen: Screen }) {
  return (
    <VStack fill align="center" justify="center" padding="xl">
      <VStack gap="sm" align="center" className="max-w-sm">
        <screen.icon className="size-6 text-muted-foreground" />
        <Text variant="headline" as="h2" align="center">
          {screen.label}
        </Text>
        <Text tone="secondary" align="center">
          {screen.about}
        </Text>
        <Text variant="footnote" tone="tertiary" align="center">
          This screen isn't built yet.
        </Text>
      </VStack>
    </VStack>
  );
}

/** Always visible, like PoB's sidebar: every stat PoB shows, in PoB's groups and colours. */
function StatColumn({ result, status }: { result: CalcResult | null; status: Status }) {
  const groups = groupStats(result?.stats.display ?? []);
  const mainSkill = result?.stats.character.main_skill;

  return (
    <VStack as="aside" aria-label="Character stats" className="w-72 shrink-0 border-l">
      <VStack gap="xs" paddingX="lg" paddingY="md" className="border-b">
        <Text variant="caption1" tone="secondary">
          Main skill
        </Text>
        <Text variant="callout" weight="medium" lines={1}>
          {mainSkill ?? "None selected"}
        </Text>
      </VStack>

      <ScrollArea className="min-h-0 flex-1">
        <VStack gap="lg" paddingX="lg" paddingY="md">
          {groups.map((group) => (
            <VStack as="ul" gap="none" key={group[0].key}>
              {group.map((stat) => (
                <HStack as="li" key={stat.key} justify="between" gap="md" align="baseline" className="h-6">
                  <Text variant="subheadline" as="span" lines={1} style={{ color: labelColor(stat.color) }}>
                    {stat.label}
                  </Text>
                  <Text
                    variant="subheadline"
                    as="span"
                    weight="medium"
                    className={stat.value < 0 ? "text-loss tabular-nums" : "tabular-nums"}
                  >
                    {formatStat(stat)}
                  </Text>
                </HStack>
              ))}
            </VStack>
          ))}
        </VStack>
      </ScrollArea>

      <HStack paddingX="lg" paddingY="sm" className="border-t">
        <Text variant="footnote" tone="tertiary" lines={1} title={status.kind === "error" ? status.message : undefined}>
          {status.kind === "busy" && status.message}
          {status.kind === "ready" && result && `Calculated in ${result.elapsed_ms.toFixed(0)} ms`}
          {status.kind === "error" && "The last action failed"}
        </Text>
      </HStack>
    </VStack>
  );
}

function groupStats(stats: DisplayStat[]): DisplayStat[][] {
  const groups = new Map<number, DisplayStat[]>();
  for (const stat of stats) {
    groups.set(stat.group, [...(groups.get(stat.group) ?? []), stat]);
  }
  return [...groups.values()];
}

/** PoB's label colours, lifted slightly toward the text colour so the darker ones read on the panel. */
function labelColor(color: string | null): string | undefined {
  return color ? `color-mix(in oklab, ${color} 85%, var(--foreground))` : undefined;
}
