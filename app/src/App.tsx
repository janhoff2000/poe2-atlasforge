import { useEffect, useState, type ComponentType } from "react";
import {
  Calculator,
  ClipboardPaste,
  FilePlus2,
  Download,
  FolderOpen,
  GitCompareArrows,
  Network,
  NotebookPen,
  RotateCw,
  Shirt,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { SkillOrb } from "./skills/SkillOrb";
import { CalcsView } from "./calcs/CalcsView";
import { ConfigurationView } from "./ConfigurationView";
import { PartyView } from "./PartyView";
import { CompareView } from "./compare/CompareView";
import { labelColor } from "./lib/label-color";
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
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { HStack, Spacer, VStack } from "@/components/ui/layout";
import { ListRow } from "@/components/ui/list-row";
import { NavItem } from "@/components/ui/nav-item";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { ItemsView } from "@/items/ItemsView";
import { SkillsView } from "@/skills/SkillsView";
import { StatsSkillPicker } from "@/skills/StatsSkillPicker";
import { SkillProvider } from "@/skills/SkillData";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  CalcResult,
  type PassivePoints,
  type PointCount,
  DisplayStat,
  formatStat,
  describeBuild,
  loadBuild,
  newBuild,
  openSavedBuild,
  SavedBuild,
  SavedBuilds,
  savedBuilds,
  TreeLayout,
  treeLayout,
} from "@/engine";
import { PassiveTreeView } from "@/tree/PassiveTreeView";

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
    { id: "skills", label: "Skills", icon: SkillOrb, about: "Choose a skill gem, then add support gems to change how it works." },
    { id: "items", label: "Items", icon: Shirt, about: "" },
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
  about:
    "Import a build you saved in Path of Building (PoE2), or paste a build code. To bring in a character from your account, import it in Path of Building first and save it there.",
};
const allScreens = [...screenGroups.flat(), importScreen];

export default function App() {
  const [result, setResult] = useState<CalcResult | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "busy", message: "Starting the engine…" });
  const [screenId, setScreenId] = useState(importScreen.id);
  const [buildId, setBuildId] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [buildName, setBuildName] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedBuilds | null>(null);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [layout, setLayout] = useState<TreeLayout | null>(null);

  async function run(message: string, action: () => Promise<CalcResult>, then?: () => void) {
    setStatus({ kind: "busy", message });
    try {
      setResult(await action());
      setBuildId(id => id + 1);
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

  async function refreshSaved() {
    try {
      setSaved(await savedBuilds());
      setSavedError(null);
    } catch (err) {
      setSavedError(String(err));
    }
  }

  // PoB may have saved builds since we last looked, so read the folder again whenever it is shown.
  useEffect(() => {
    if (screenId === importScreen.id) refreshSaved();
  }, [screenId]);

  // The layout only changes with the tree version, and it is large, so fetch it once per version.
  const treeVersion = result?.allocation.version;
  useEffect(() => {
    if (treeVersion && layout?.version !== treeVersion) {
      treeLayout()
        .then(setLayout)
        .catch((err) => setStatus({ kind: "error", message: String(err) }));
    }
  }, [treeVersion]);

  const screen = allScreens.find((s) => s.id === screenId) ?? importScreen;
  const startNewBuild = () =>
    run("Creating a new build…", newBuild, () => {
      setBuildName("New build");
      setScreenId("tree");
    });
  const openBuild = (build: SavedBuild) =>
    run(`Importing ${build.name}…`, () => openSavedBuild(build.path), () => {
      setBuildName(build.name);
      setScreenId("tree");
    });
  const loadCode = (code: string) =>
    run("Loading the build…", () => loadBuild(code), () => {
      setCodeOpen(false);
      setBuildName("Imported build");
      setScreenId("tree");
    });

  return (
    <HStack align="stretch" gap="xs" padding="xs" className="h-screen bg-background text-foreground">
      <Sidebar current={screen.id} onNavigate={setScreenId} onNewBuild={startNewBuild} />

      <VStack as="main" fill aria-label={screen.label} className="overflow-hidden rounded-lg border bg-card">
        <BuildHeader
          buildName={buildName}
          result={result}
          points={screen.id === "tree" ? (result?.allocation.points ?? null) : null}
        />
        <SkillProvider result={result}>
          <HStack fill align="stretch" className="min-h-0">
            <VStack fill className="min-h-0 min-w-0">
              <CalcsView active={screen.id === "calcs"} result={result} onResult={setResult} />
              {result && <PartyView key={buildId} active={screen.id === "party"} about={screen.about} onResult={setResult} />}
              {screen.id === "calcs" || screen.id === "party" ? null : screen.id === importScreen.id ? (
                <ImportView
                  saved={saved}
                  error={savedError}
                  status={status}
                  onOpen={openBuild}
                  onRefresh={refreshSaved}
                  onPasteCode={() => setCodeOpen(true)}
                />
              ) : screen.id === "tree" ? (
                layout ? (
                  <PassiveTreeView layout={layout} allocation={result?.allocation ?? null} onResult={setResult} />
                ) : (
                  <NotBuiltYet screen={screen} note="Loading the tree…" />
                )
              ) : screen.id === "skills" ? (
                <SkillsView result={result} about={screen.about} onResult={setResult} />
              ) : screen.id === "configuration" ? (
                <ConfigurationView result={result} onResult={setResult} />
              ) : screen.id === "compare" && result ? (
                <CompareView result={result} layout={layout} name={buildName ?? "Current build"} onResult={setResult} />
              ) : screen.id === "items" ? (
                <ItemsView result={result} onResult={setResult} />
              ) : (
                <NotBuiltYet screen={screen} />
              )}
            </VStack>
            <StatColumn result={result} status={status} onResult={setResult} />
          </HStack>
        </SkillProvider>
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
            {saved && saved.builds.length > 0 && (
              <CommandGroup heading="Import build">
                {saved.builds.map((build) => (
                  <CommandItem
                    key={build.path}
                    value={build.path}
                    keywords={[build.name, build.folder, describeBuild(build)]}
                    onSelect={() => {
                      setPaletteOpen(false);
                      openBuild(build);
                    }}
                  >
                    <FolderOpen className="text-muted-foreground" />
                    {build.name}
                    <Text variant="footnote" tone="tertiary" as="span" lines={1}>
                      {describeBuild(build)}
                    </Text>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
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
              <CommandItem
                onSelect={() => {
                  setPaletteOpen(false);
                  setCodeOpen(true);
                }}
              >
                <ClipboardPaste className="text-muted-foreground" />
                Paste build code
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>

      <CodeDialog open={codeOpen} onOpenChange={setCodeOpen} status={status} onLoad={loadCode} />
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

/**
 * Which build is open and who the character is, on every screen; on the tree,
 * PoB's points counter too.
 */
function BuildHeader({
  buildName,
  result,
  points,
}: {
  buildName: string | null;
  result: CalcResult | null;
  points: PassivePoints | null;
}) {
  const character = result?.stats.character;
  return (
    <HStack as="header" gap="sm" paddingX="lg" paddingY="sm" className="h-12 shrink-0 border-b">
      <Text variant="headline" as="h1" lines={1} title={buildName ?? undefined}>
        {buildName ?? "Unnamed build"}
      </Text>
      {character && (
        <HStack gap="xs">
          {character.level != null && <Badge variant="outline">Level {character.level}</Badge>}
          {character.class_name && <Badge variant="outline">{character.class_name}</Badge>}
          {character.ascendancy && <Badge variant="outline">{character.ascendancy}</Badge>}
        </HStack>
      )}
      {points && (
        <>
          <Spacer />
          <PointsCounter points={points} />
        </>
      )}
    </HStack>
  );
}

/**
 * PoB's points counter: points spent of those a level-100 character has, per pool. Like PoB, it
 * never stops you from spending more; it turns red and the tooltip says what is over.
 */
function PointsCounter({ points }: { points: PassivePoints }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <HStack gap="md" tabIndex={0} aria-label="Passive points" className="cursor-default rounded-sm">
          <PointPool label="Passives" counts={[points.passives]} />
          {points.weapon_sets.length > 0 && <PointPool label="Weapon sets" counts={points.weapon_sets} />}
          <PointPool label="Ascendancy" counts={[points.ascendancy]} />
        </HStack>
      </TooltipTrigger>
      <TooltipContent side="bottom" align="end" className="max-w-xs">
        <VStack gap="xs" className="min-w-44">
          {points.required_level != null && <PointsDetail label="Required level" value={String(points.required_level)} />}
          {points.progress && <PointsDetail label="Progress" value={points.progress} />}
          <PointsDetail
            label="Extra points"
            value={`${points.extra_points > 0 ? "+" : ""}${points.extra_points}`}
          />
          {points.warnings.map((warning) => (
            <Text key={warning} variant="footnote" className="text-loss">
              {warning}
            </Text>
          ))}
        </VStack>
      </TooltipContent>
    </Tooltip>
  );
}

function PointsDetail({ label, value }: { label: string; value: string }) {
  return (
    <HStack gap="md">
      <Text variant="footnote" tone="tertiary">
        {label}
      </Text>
      <Spacer />
      <Text variant="footnote" weight="medium" className="tabular-nums">
        {value}
      </Text>
    </HStack>
  );
}

/** One pool's counts; weapon sets show one count each, in PoB's colour for the set. */
function PointPool({ label, counts }: { label: string; counts: PointCount[] }) {
  return (
    <HStack gap="xs" className="whitespace-nowrap">
      <Text variant="footnote" tone="tertiary">
        {label}
      </Text>
      {counts.map((count, i) => (
        <Text
          key={i}
          variant="footnote"
          weight="medium"
          className={count.used > count.max ? "text-loss tabular-nums" : "tabular-nums"}
          style={count.color && count.used <= count.max ? { color: count.color } : undefined}
        >
          {count.used}/{count.max}
        </Text>
      ))}
    </HStack>
  );
}

function ImportView({
  saved,
  error,
  status,
  onOpen,
  onRefresh,
  onPasteCode,
}: {
  saved: SavedBuilds | null;
  error: string | null;
  status: Status;
  onOpen: (build: SavedBuild) => void;
  onRefresh: () => void;
  onPasteCode: () => void;
}) {
  const [query, setQuery] = useState("");
  const busy = status.kind === "busy";
  const needle = query.trim().toLowerCase();
  const builds = (saved?.builds ?? []).filter(
    (b) => !needle || `${b.folder} ${b.name} ${describeBuild(b)}`.toLowerCase().includes(needle),
  );
  const folders = groupByFolder(builds);

  let empty: string | null = null;
  if (error) empty = error;
  else if (!saved) empty = "Looking for your builds…";
  else if (!saved.dir) empty = "Path of Building (PoE2) hasn't saved a build on this computer yet.";
  else if (saved.builds.length === 0) empty = "Path of Building's build folder is empty.";
  else if (builds.length === 0) empty = `No build matches “${query.trim()}”.`;

  return (
    <ScrollArea className="min-h-0 flex-1">
      <VStack align="center" padding="xl">
        <VStack as="section" gap="lg" className="w-full max-w-3xl">
          <VStack gap="xs">
            <Text variant="title2" as="h2">
              Import a build
            </Text>
            <Text tone="secondary">{importScreen.about}</Text>
          </VStack>

          <HStack gap="sm">
            <VStack fill>
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by name, class or ascendancy"
                aria-label="Filter builds"
                autoFocus
              />
            </VStack>
            <Button variant="outline" size="icon" aria-label="Read the build folder again" title="Read the build folder again" onClick={onRefresh}>
              <RotateCw />
            </Button>
            <Button variant="outline" onClick={onPasteCode}>
              <ClipboardPaste />
              Paste build code
            </Button>
          </HStack>

          {status.kind === "error" && (
            <Text variant="subheadline" lines={2} className="text-destructive" title={status.message}>
              {status.message}
            </Text>
          )}

          {empty ? (
            <Text tone="secondary" className={error ? "text-destructive" : undefined}>
              {empty}
            </Text>
          ) : (
            <VStack gap="lg">
              {folders.map(([folder, group]) => (
                <VStack gap="xs" key={folder}>
                  {folder && (
                    <Text variant="caption1" tone="secondary" as="h3">
                      {folder}
                    </Text>
                  )}
                  <VStack as="ul" gap="none">
                    {group.map((build) => (
                      <li key={build.path}>
                        <ListRow
                          title={build.name}
                          detail={describeBuild(build)}
                          trailing={build.modified != null ? timeAgo(build.modified) : undefined}
                          disabled={busy}
                          onClick={() => onOpen(build)}
                        />
                      </li>
                    ))}
                  </VStack>
                </VStack>
              ))}
            </VStack>
          )}

          {saved?.dir && (
            <Text variant="footnote" tone="tertiary" lines={1} title={saved.dir}>
              From {saved.dir}
            </Text>
          )}
        </VStack>
      </VStack>
    </ScrollArea>
  );
}

/** "Level 92 Knight", as PoB's build list says it: the ascendancy if there is one, else the class. */
function groupByFolder(builds: SavedBuild[]): [string, SavedBuild[]][] {
  const folders = new Map<string, SavedBuild[]>();
  for (const build of builds) {
    folders.set(build.folder, [...(folders.get(build.folder) ?? []), build]);
  }
  return [...folders.entries()];
}

const relativeTime = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const timeUnits: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["week", 7 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

function timeAgo(epochSeconds: number): string {
  const seconds = epochSeconds - Date.now() / 1000;
  for (const [unit, size] of timeUnits) {
    if (Math.abs(seconds) >= size) return relativeTime.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

/** PoB's own way to share a build: a code from its Import/Export tab, which also travels in guides and chats. */
function CodeDialog({
  open,
  onOpenChange,
  status,
  onLoad,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  status: Status;
  onLoad: (code: string) => void;
}) {
  const [code, setCode] = useState("");
  const [tried, setTried] = useState(false);
  const busy = status.kind === "busy";
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setTried(false);
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Paste a build code</DialogTitle>
          <DialogDescription>
            In Path of Building, open the build, go to Import/Export Build, click Generate and then Copy. You can also paste a shared PoB link or the text of a saved build file.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setTried(false);
          }}
          aria-label="Build code"
          spellCheck={false}
          autoFocus
          className="h-40 resize-none"
        />
        <HStack gap="md">
          <Button
            disabled={busy || !code.trim()}
            onClick={() => {
              setTried(true);
              onLoad(code);
            }}
          >
            Load build
          </Button>
          {tried && status.kind === "error" && (
            <Text variant="subheadline" lines={2} className="text-destructive" title={status.message}>
              {status.message}
            </Text>
          )}
        </HStack>
      </DialogContent>
    </Dialog>
  );
}

/** Says what a screen will be for, so the empty app still explains PoB's tabs. */
function NotBuiltYet({ screen, note = "This screen isn't built yet." }: { screen: Screen; note?: string }) {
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
          {note}
        </Text>
      </VStack>
    </VStack>
  );
}

/** Always visible, like PoB's sidebar: every stat PoB shows, in PoB's groups and colours. */
function StatColumn({
  result,
  status,
  onResult,
}: {
  result: CalcResult | null;
  status: Status;
  onResult: (result: CalcResult) => void;
}) {
  const groups = groupStats(result?.stats.display ?? []);

  return (
    <VStack as="aside" aria-label="Character stats" className="w-72 shrink-0 border-l">
      <VStack paddingX="lg" paddingY="md" className="border-b">
        <StatsSkillPicker result={result} onResult={onResult} />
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
