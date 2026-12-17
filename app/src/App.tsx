import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { version } from "../package.json";
import { RenameBuildDialog, type RenameTarget } from "./RenameBuildDialog";
import { AssistantSaveDialog } from "./AssistantSaveDialog";
import { AssistantSetup } from "./AssistantSetup";
import { UpdateNotice } from "./UpdateNotice";
import { NoteProvider, NotesView } from "./notes/Notes";
import {
  Calculator,
  ChevronDown,
  ChevronsUpDown,
  ClipboardPaste,
  FilePlus2,
  FileOutput,
  FolderOpen,
  GitCompareArrows,
  House,
  Network,
  NotebookPen,
  Pencil,
  RotateCw,
  Regex,
  Tag,
  Shirt,
  SlidersHorizontal,
  Trash2,
  TriangleAlert,
  Users,
  UserRoundPlus,
  ScanSearch,
} from "lucide-react";
import { OptimizeView, type SearchMode } from "./OptimizeView";
import { pointSummary } from "./point-summary";
import { SkillOrb } from "./skills/SkillOrb";
import { CalcsView } from "./calcs/CalcsView";
import { calculatorsLabel } from "./calcs/label";
import { ConfigurationView } from "./ConfigurationView";
import { PartyView } from "./PartyView";
import { ExportView, type Draft } from "./ExportView";
import { Variants } from "./Variants";
import { CompareView } from "./compare/CompareView";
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
import { HStack, Spacer, Stack, VStack } from "@/components/ui/layout";
import { NavItem } from "@/components/ui/nav-item";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Text } from "@/components/ui/text";
import { StatList } from "@/calcs/StatList";
import { Textarea } from "@/components/ui/textarea";
import { ItemsView } from "@/items/ItemsView";
import { TradeView } from "@/compare/TradeView";
import { RegexView } from "@/items/RegexView";
import { HomeView } from "./HomeView";
import { SkillsView } from "@/skills/SkillsView";
import { StatsSkillPicker } from "@/skills/StatsSkillPicker";
import { SkillProvider } from "@/skills/SkillData";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  CalcResult,
  type ClassArt,
  type PassivePoints,
  type PointCount,
  createBuild,
  editTree,
  describeBuild,
  loadBuild,
  latestTreeLayout,
  openSavedBuild,
  recycleBuild,
  SavedBuild,
  type BuildLibrary,
  buildLibraries,
  filterLibraries,
  TreeLayout,
  treeLayout,
} from "@/engine";
import { PassiveTreeView } from "@/tree/PassiveTreeView";
import { ClassPortrait, usePreloadClassPortraits } from "@/ClassPortrait";
import { CharacterDialog, type CharacterMode } from "@/CharacterDialog";
import { useEngine } from "@/use-engine";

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

const homeScreen: Screen = {
  id: "home", label: "Home", icon: House, about: "Review your gear, skills and passives together.",
};
const regexScreen: Screen = {
  id: "regex", label: "Regex", icon: Regex, about: "Build searches for equipment, maps and vendor shops.",
};
const tradeScreen: Screen = {
  id: "trade", label: "Trade", icon: Tag, about: "Check asking prices for drops or find gear like yours on PoE 2 Trade.",
};
const screenGroups: Screen[][] = [
  [
    homeScreen,
    { id: "tree", label: "Tree", icon: Network, about: "Spend passive points and see what each node changes." },
    { id: "skills", label: "Skills", icon: SkillOrb, about: "Choose a skill gem, then add support gems to change how it works." },
    { id: "items", label: "Items", icon: Shirt, about: "" },
    { id: "calcs", label: calculatorsLabel, icon: Calculator, about: "Every number broken down, so you can see where it comes from." },
  ],
  [
    { id: "configuration", label: "Configuration", icon: SlidersHorizontal, about: "Describe the fight: buffs you have up, the enemy's state, and boss stats." },
    { id: "notes", label: "Notes", icon: NotebookPen, about: "Your own notes for this build." },
  ],
  [
    { id: "compare", label: "Compare", icon: GitCompareArrows, about: "Put another build next to this one and compare the numbers." },
    { id: "optimize", label: "Optimize", icon: ScanSearch, about: "Compare passive paths and support gems for the stats you care about." },
    regexScreen,
    tradeScreen,
    { id: "party", label: "Party", icon: Users, about: "Add the auras and buffs your party members give you." },
  ],
];
const openScreen: Screen = {
  id: "open",
  label: "Open build",
  icon: FolderOpen,
  about: "Open a saved build from Wraeforge or Path of Building, or paste a build code.",
};
const exportScreen: Screen = {
  id: "export",
  label: "Export build",
  icon: FileOutput,
  about: "Share a Path of Building code or save a file for the in-game planner.",
};
const buildScreens = [openScreen, exportScreen];
const allScreens = [...screenGroups.flat(), ...buildScreens];

export default function App() {
  const [result, setResult] = useState<CalcResult | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "ready" });
  const [destination, setDestination] = useState<{ id: string; slot?: string; group?: number | "new"; node?: number }>(openScreen);
  const screenId = destination.id;
  const [searchMode, setSearchMode] = useState<SearchMode>("Both");
  function navigate(id: string, mode: SearchMode = "Both") {
    if (id === "optimize") setSearchMode(mode);
    setDestination({ id });
  }
  const [buildId, setBuildId] = useState(0);
  const [variantRevision, setVariantRevision] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [characterMode, setCharacterMode] = useState<CharacterMode | null>(null);
  const [renaming, setRenaming] = useState<RenameTarget | null>(null);
  const [saved, setSaved] = useState<BuildLibrary[] | null>(null);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [layout, setLayout] = useState<TreeLayout | null>(null);
  const creating = characterMode === "create";
  const latest = useEngine(creating ? latestTreeLayout : null, [creating]);
  const dialogLayout = creating ? latest.value : layout;
  usePreloadClassPortraits(dialogLayout);

  async function run(message: string, action: () => Promise<CalcResult>, keepScreen = false) {
    setStatus({ kind: "busy", message });
    try {
      setResult(await action());
      setDraft(null);
      setBuildId(id => id + 1);
      setStatus({ kind: "ready" });
      if (!keepScreen) setDestination(homeScreen);
      setRenaming(null);
      setPaletteOpen(false);
      setCharacterMode(null);
      setCodeOpen(false);
    } catch (err) {
      setStatus({ kind: "error", message: String(err) });
    }
  }

  // Ctrl+K opens the command palette from anywhere, as in Linear.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!paletteOpen && e.target instanceof Element && e.target.closest('[role="dialog"]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paletteOpen]);

  async function refreshSaved() {
    try {
      setSaved(await buildLibraries());
      setSavedError(null);
    } catch (err) {
      setSavedError(String(err));
    }
  }

  useEffect(() => {
    if (screenId === openScreen.id || paletteOpen) refreshSaved();
  }, [screenId, paletteOpen]);

  // The layout only changes with the tree version, and it is large, so fetch it once per version.
  const treeVersion = result?.allocation.version;
  useEffect(() => {
    if (!treeVersion || layout?.version === treeVersion) return;
    if (latest.value?.version === treeVersion) {
      setLayout(latest.value);
      return;
    }
    let active = true;
    treeLayout()
      .then(data => { if (active) setLayout(data); })
      .catch(err => { if (active) setStatus({ kind: "error", message: String(err) }); });
    return () => { active = false; };
  }, [treeVersion, layout, latest.value]);

  const availableScreens = result ? allScreens : [openScreen, regexScreen, tradeScreen];
  const screen = availableScreens.find((s) => s.id === screenId) ?? openScreen;
  const startNewBuild = () => setCharacterMode("create");
  const canEdit = status.kind !== "busy" && layout != null && layout.version === treeVersion;
  async function applyCharacter(name: string, choice: ClassArt, ascendancy: string | null) {
    if (characterMode === "create") {
      return run("Creating a new build…", () => createBuild(name || choice.name, choice.id, ascendancy));
    }
    setStatus({ kind: "busy", message: "Updating character…" });
    try {
      const updated = await editTree({ class: { id: choice.id, ascendancy } });
      if (updated) setResult(updated);
      setCharacterMode(null);
      setStatus({ kind: "ready" });
    } catch (error) {
      setStatus({ kind: "error", message: String(error) });
    }
  }
  const currentPath = result?.build_path;
  const openBuild = (build: SavedBuild) =>
    run(`Opening ${build.name}…`, () => openSavedBuild(build.path));
  const loadCode = (code: string) =>
    run("Loading the build…", () => loadBuild(code));

  return (
    <HStack align="stretch" gap="xs" padding="xs" className="h-screen bg-background text-foreground">
      <Sidebar current={screen.id} available={availableScreens} onNavigate={navigate} onNewBuild={startNewBuild} busy={status.kind === "busy"}>
        {result ? (
          <button type="button" disabled={!canEdit} onClick={() => setCharacterMode("class")}
            aria-haspopup="dialog" title="Change class or ascendancy"
            className="rounded-md outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring">
            <BuildProfile name={result.build_name} result={result} layout={layout} />
          </button>
        ) : (
          <button type="button" disabled={status.kind === "busy"} onClick={startNewBuild} aria-haspopup="dialog"
            className="rounded-md outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring">
            <HStack gap="sm" padding="sm">
              <HStack gap="none" justify="center" className="size-9 rounded-full border border-dashed border-muted-foreground/60">
                <UserRoundPlus aria-hidden className="size-5 text-muted-foreground" />
              </HStack>
              <Text variant="headline">Create build</Text>
            </HStack>
          </button>
        )}
      </Sidebar>

      <VStack as="main" fill aria-label={screen.label} className="overflow-hidden rounded-lg border bg-card">
        {result && <BuildHeader
          variants={<Variants key={buildId} variants={result.variants} disabled={!canEdit} onResult={updated => {
            setResult(updated);
            setVariantRevision(value => value + 1);
            setDestination({ id: screen.id });
          }} />}
          onOptimize={canEdit && (screen.id === "tree" || screen.id === "skills")
            ? () => navigate("optimize", screen.id === "tree" ? "Passives" : "Supports") : undefined}
          onAscendancy={canEdit ? () => setCharacterMode("ascendancy") : undefined}
          onRename={canEdit && currentPath ? () => setRenaming({ name: result.build_name, path: currentPath, modified: null }) : undefined}
          buildName={result.build_name}
          result={result}
          points={screen.id === "tree" ? (result?.allocation.points ?? null) : null}
        />}

        <SkillProvider key={buildId + "-" + variantRevision} result={result}>
          <NoteProvider result={result} onResult={setResult}>
          <HStack fill align="stretch" className="min-h-0">
            <VStack fill className="min-h-0 min-w-0">
              <CalcsView active={screen.id === "calcs"} result={result} onResult={setResult} />
              <RegexView active={screen.id === "regex"} />
              {result && <PartyView key={buildId} active={screen.id === "party"} about={screen.about} onResult={setResult} />}
              {result && screen.id === exportScreen.id && status.kind !== "busy" &&
                <ExportView result={result} draft={draft} setDraft={setDraft} />}

              {screen.id === "calcs" || screen.id === "party" || screen.id === "regex" ? null : screen.id === "trade" ? (
                <TradeView hasBuild={!!result} about={screen.about} />
              ) : screen.id === openScreen.id ? (
                <OpenBuildView
                  columnsFrom={result ? "xl" : "lg"}
                  saved={saved}
                  error={savedError}
                  status={status}
                  onOpen={openBuild}
                  onRename={setRenaming}
                  onRefresh={refreshSaved}
                  onReset={() => {
                    setResult(null);
                    setDestination(openScreen);
                    setStatus({ kind: "ready" });
                    setBuildId(id => id + 1);
                  }}
                  onPasteCode={() => setCodeOpen(true)}
                />
              ) : !result ? null : screen.id === exportScreen.id ? (
                status.kind === "busy" ? <Text role="status">{status.message}</Text> : null
              ) : screen.id === homeScreen.id ? (
                <HomeView result={result} layout={layout} about={screen.about} onOpen={setDestination}
                  points={result.allocation.points && <PointsCounter points={result.allocation.points} />} />
              ) : screen.id === "notes" ? (
                <NotesView onOpen={setDestination} />
              ) : screen.id === "tree" ? (
                layout?.version === result.allocation.version ? (
                  <PassiveTreeView layout={layout} allocation={result.allocation} onResult={setResult}
                    focusIds={destination.node !== undefined ? new Set([destination.node]) : undefined} />
                ) : (
                  <NotBuiltYet screen={screen} note="Loading the tree…" />
                )
              ) : screen.id === "skills" ? (
                <SkillsView result={result} about={screen.about} onResult={setResult} initialGroup={destination.group} />
              ) : screen.id === "configuration" ? (
                <ConfigurationView result={result} onResult={setResult} />
              ) : screen.id === "optimize" ? (
                <OptimizeView key={"optimize-" + buildId} result={result} layout={layout} about={screen.about} initial={searchMode} onResult={setResult} />
              ) : screen.id === "compare" ? (
                <CompareView result={result} layout={layout} name={result.build_name} onResult={setResult} />
              ) : screen.id === "items" ? (
                <ItemsView result={result} onResult={setResult} initialSlot={destination.slot} />
              ) : (
                <NotBuiltYet screen={screen} />
              )}
            </VStack>
            {result && <StatColumn key={buildId} result={result} status={status} onResult={setResult} />}
          </HStack>
          </NoteProvider>
        </SkillProvider>
      </VStack>

      <AssistantSaveDialog busy={status.kind === "busy"} currentPath={currentPath} onSaved={async (path, open) => {
        void refreshSaved();
        if (open || path === currentPath) {
          await run("Opening saved build…", () => openSavedBuild(path), path === currentPath);
        }
      }} />

      {renaming && <RenameBuildDialog build={renaming} onClose={() => setRenaming(null)} onRenamed={(name, openPath) => {
        if (openPath) {
          setResult(current => current && { ...current, build_name: name, build_path: openPath });
          setDraft(current => current?.name === renaming.name ? { ...current, name } : current);
        }
        setRenaming(null);
        void refreshSaved();
      }} />}

      <CommandDialog open={paletteOpen} onOpenChange={setPaletteOpen} title="Go to" description="Jump to a screen or run a command">
        <Command>
          <CommandInput placeholder="Go to a screen or run a command" />
          <CommandList>
            <CommandEmpty>Nothing matches.</CommandEmpty>
            <CommandGroup heading="Go to">
              {availableScreens.map((s) => (
                <CommandItem
                  key={s.id}
                  onSelect={() => {
                    navigate(s.id);
                    setPaletteOpen(false);
                  }}
                >
                  <s.icon className="text-muted-foreground" />
                  {s.label}
                </CommandItem>
              ))}
            </CommandGroup>
            {saved?.map(library => library.builds.length > 0 && (
              <CommandGroup key={library.source} heading={library.source}>
                {library.builds.map((build) => (
                  <CommandItem
                    key={build.path}
                    value={build.path}
                    keywords={[library.source, build.name, build.folder, describeBuild(build)]}
                    onSelect={() => {
                      setPaletteOpen(false);
                      openBuild(build);
                    }}
                  >
                    <FolderOpen className="text-muted-foreground" />
                    {[build.folder, build.name].filter(Boolean).join(" / ")}
                    <Text variant="footnote" tone="tertiary" as="span" lines={1}>
                      {describeBuild(build)}
                    </Text>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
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
      {characterMode && (
        <CharacterDialog
          mode={characterMode}
          current={result?.allocation ?? null}
          layout={dialogLayout}
          busy={status.kind === "busy"}
          error={creating && latest.error ? latest.error : status.kind === "error" ? status.message : null}
          onClose={() => setCharacterMode(null)}
          onApply={applyCharacter}
        />
      )}
    </HStack>
  );
}

function Sidebar({
  children,
  busy,
  current,
  available,
  onNavigate,
  onNewBuild,
}: {
  children: ReactNode;
  busy: boolean;
  current: string;
  available: Screen[];
  onNavigate: (id: string) => void;
  onNewBuild: () => void;
}) {
  return (
    <VStack as="nav" aria-label="Screens" gap="lg" paddingX="xs" paddingY="sm" className="w-56 shrink-0">
      {/* No Search button yet: until search covers nodes, items and settings it would only
          repeat this sidebar. Ctrl+K still opens it for keyboard users. */}
      <HStack paddingX="sm" align="baseline" gap="sm">
        <Text variant="headline" as="span">
          Wraeforge
        </Text>
        <Text as="span" variant="caption1" tone="secondary">v{version}</Text>
      </HStack>

      <VStack fill gap="lg" className="min-h-0 overflow-y-auto">
        {screenGroups.map((group) => (
          <VStack as="ul" gap="xs" key={group[0].id}>
            {group.map((s) => (
              <li key={s.id}>
                <NavItem icon={s.icon} disabled={!available.includes(s)} active={s.id === current} onClick={() => onNavigate(s.id)}>
                  {s.label}
                </NavItem>
              </li>
            ))}
          </VStack>
        ))}

        <Spacer />

        <VStack as="ul" gap="xs">
          {buildScreens.map((s) => (
            <li key={s.id}>
              <NavItem icon={s.icon} disabled={!available.includes(s)} active={current === s.id} onClick={() => onNavigate(s.id)}>
                {s.label}
              </NavItem>
            </li>
          ))}
          {available.includes(homeScreen) && <li>
            <NavItem icon={FilePlus2} onClick={onNewBuild}>
              New build
            </NavItem>
          </li>}
        </VStack>
      </VStack>
      <VStack gap="sm" className="shrink-0">
        <AssistantSetup />
        <UpdateNotice busy={busy} />
        <hr />
        {children}
      </VStack>
    </VStack>
  );
}

function BuildProfile({ name, result, layout }: { name: string; result: CalcResult; layout: TreeLayout | null }) {
  const { allocation, stats } = result;
  const background = layout?.classes.find(c => c.id === allocation.class_id)?.background;
  const sprite = layout?.version === allocation.version && background ? layout.sprites[background.sprite] : null;
  const detail = describeBuild(stats.character);
  return (
    <HStack gap="sm" padding="sm">
      <ClassPortrait version={allocation.version} sprite={sprite} size={36} className="ring-1 ring-border" />
      <VStack fill gap="none" className="min-w-0">
        <Text variant="headline" align="start" lines={1} title={name}>{name}</Text>
        <Text variant="footnote" align="start" tone="secondary" lines={1} title={detail}>{detail}</Text>
      </VStack>
      <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </HStack>
  );
}

/**
 * Which build is open and who the character is, on every screen; on the tree,
 * PoB's points counter too.
 */
function BuildHeader({
  variants,
  onOptimize,
  onAscendancy,
  onRename,
  buildName,
  result,
  points,
}: {
  variants: React.ReactNode;
  onAscendancy?: () => void;
  onRename?: () => void;
  onOptimize?: () => void;
  buildName: string;
  result: CalcResult | null;
  points: PassivePoints | null;
}) {
  const character = result?.stats.character;
  return (
    <Stack as="header" wrap axis={{ base: "vertical", lg: "horizontal" }} align={{ base: "stretch", lg: "center" }}
      justify={{ base: "center", lg: "between" }} gap="sm" padding="sm" className="min-h-12 shrink-0 border-b">
      <HStack gap={{ base: "xs", lg: "sm" }} paddingX="sm" wrap className="min-w-0 max-w-full">
        <HStack gap="xs" className="min-w-0 max-w-full">
          <Text variant="headline" as="h1" lines={1} title={buildName}>{buildName}</Text>
          <RenameButton label="Rename current build" onRename={onRename} />
        </HStack>
        {variants}
        {character && (
          <HStack gap="xs">
            {character.level != null && <Badge variant="outline">Character Lv. {character.level}</Badge>}
            {character.class_name && <Badge variant="outline">{character.class_name}</Badge>}
            <Badge asChild variant="outline" className="hover:bg-muted">
              <button type="button" aria-haspopup="dialog" disabled={!onAscendancy} onClick={onAscendancy}>
                {character.ascendancy ?? "Choose ascendancy"} <ChevronDown />
              </button>
            </Badge>
            <BuildWarnings warnings={result?.allocation.points?.warnings ?? []} />
          </HStack>
        )}
      </HStack>
      {(points || onOptimize) && <HStack gap="md" justify="between" wrap>
        {points && <PointsCounter points={points} level={character?.level} />}
        {onOptimize && <Button variant="outline" onClick={onOptimize}><ScanSearch />Optimize</Button>}
      </HStack>}
    </Stack>
  );
}

function BuildWarnings({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="ghost" className="text-loss hover:text-loss"
          aria-label={`Build warnings (${warnings.length})`} title="Build warnings">
          <TriangleAlert />{warnings.length}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Build warnings" className="w-80 max-h-[var(--radix-popover-content-available-height)] overflow-y-auto">
        <Text variant="headline">Build warnings</Text>
        <VStack as="ul" gap="sm">
          {warnings.map(warning => <VStack as="li" key={warning}><Text variant="subheadline">{warning}</Text></VStack>)}
        </VStack>
      </PopoverContent>
    </Popover>
  );
}

function PointsCounter({ points, level }: { points: PassivePoints; level?: number | null }) {
  const { used, max } = points.passives;
  const summary = pointSummary(points);
  const sets = points.weapon_sets.map(set => ({ ...set, max: points.set_limit }));
  const overBudget = used > points.level_limit;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <HStack gap="md" wrap tabIndex={0} aria-label="Passive points" className="cursor-help rounded-sm">
          <PointPool label="Passives" counts={[{ ...points.passives, max: points.level_limit }]} spentOnly={summary.incomplete} />
          {sets.length > 0 && <PointPool label="Weapon sets" counts={sets} spentOnly={summary.incomplete} />}
          <PointPool label="Ascendancy" counts={[points.ascendancy]} spentOnly />
        </HStack>
      </TooltipTrigger>
      <TooltipContent side="bottom" align="end" collisionPadding={8} className="w-80 max-w-[calc(100vw-16px)]">
        <VStack gap="none" className="w-full divide-y">
          <VStack gap="xs" paddingY="sm">
            <HStack justify="between">
              <Text variant="headline">Current character</Text>
              {level != null && <Badge variant="outline">Level {level}</Badge>}
            </HStack>
            {!points.manual_budget && <>
              <PointsDetail label="From leveling" value={String(points.level_points)} />
              <PointsDetail label="From quests" value={summary.questPoints} />
            </>}
            <PointsDetail label="Passives spent" value={summary.spent} />
            <PointsDetail label="Unspent passives" value={summary.available(points.available)} />
            {sets.length > 0 && <PointsDetail label="Limit per weapon set" value={summary.setLimit} />}
            <PointsDetail label="Ascendancy points spent" value={String(points.ascendancy.used)} />
            {points.extra_points !== 0 && <PointsDetail label="Bonus passives included" value={String(points.extra_points)} />}
            <Text variant="caption1" tone="secondary">{points.manual_budget
              ? "Uses saved manual totals. Switch to quest rewards in Configuration."
              : summary.explanation ?? "Edit your level and quest rewards in Configuration."}</Text>
            {overBudget && <Text variant="footnote" className="text-loss">This tree exceeds the configured budget.</Text>}
          </VStack>
          <VStack gap="xs" paddingY="sm">
            <Text variant="headline">Endgame limits</Text>
            <PointsDetail label="Passives at level 100" value={String(max)} />
            {points.weapon_sets.length > 0 && <PointsDetail label="Per weapon set" value={String(points.weapon_sets[0].max)} />}
            <PointsDetail label="Ascendancy points" value={String(points.ascendancy.max)} />
            <Text variant="caption1" tone="secondary">Assumes all point rewards. Weapon-set points are part of the passive total.</Text>
          </VStack>
        </VStack>
      </TooltipContent>
    </Tooltip>
  );
}

function PointsDetail({ label, value }: { label: string; value: string }) {
  return (
    <HStack gap="md">
      <Text variant="footnote" tone="secondary">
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
function PointPool({ label, counts, spentOnly }: { label: string; counts: PointCount[]; spentOnly?: boolean }) {
  return (
    <VStack gap="none" align="center" className="whitespace-nowrap">
      <Text variant="caption1" tone="secondary">{label}</Text>
      <HStack gap="sm">
        {counts.map((count, i) => (
          <Text key={i} variant="footnote" weight="medium" className="tabular-nums">
            <Text as="span" variant="footnote" weight="medium"
              className={count.used > count.max ? "text-loss" : undefined}
              style={count.color && count.used <= count.max ? { color: count.color } : undefined}>
              {count.used}
            </Text>
            <Text as="span" variant="footnote" tone="tertiary">{spentOnly ? " spent" : ` / ${count.max}`}</Text>
          </Text>
        ))}
      </HStack>
    </VStack>
  );
}

function RenameButton({ label, onRename }: { label: string; onRename?: () => void }) {
  return (
    <Button variant="ghost" size="icon-sm" disabled={!onRename} aria-haspopup="dialog"
      className="text-muted-foreground" title="Rename build" aria-label={label} onClick={onRename}>
      <Pencil />
    </Button>
  );
}

type DeleteTarget = { source: string; build: SavedBuild };

function DeleteBuildDialog({ target, onClose, onDeleted }: {
  target: DeleteTarget;
  onClose: () => void;
  onDeleted: (closed: boolean) => void;
}) {
  const { build, source } = target;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setPending(true);
    setError(null);
    try {
      onDeleted(await recycleBuild(build.path, build.modified));
    } catch (err) {
      setError(String(err));
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">Delete “{build.name}”?</DialogTitle>
          <DialogDescription>
            This moves the file from {source} to the Windows Recycle Bin. You can restore it from there.
          </DialogDescription>
        </DialogHeader>
        <Text variant="footnote" tone="secondary" className="wrap-anywhere">{build.path}</Text>
        {error && <Text role="alert" className="text-destructive wrap-anywhere">{error}</Text>}
        <HStack gap="sm" justify="end">
          <Button autoFocus variant="outline" disabled={pending} onClick={onClose}>Cancel</Button>
          <Button variant="destructive" disabled={pending} onClick={remove}>
            <Trash2 /> {pending ? "Moving…" : "Move to Recycle Bin"}
          </Button>
        </HStack>
      </DialogContent>
    </Dialog>
  );
}

function BuildColumns({ build, columnsFrom }: { build?: SavedBuild; columnsFrom: "lg" | "xl" }) {
  const variant = build ? "subheadline" : "footnote";
  const description = build && describeBuild(build);
  return (
    <HStack gap="md" paddingX="sm" paddingY="sm">
      <VStack fill gap="none" className="min-w-0">
        <Text as="span" align="start" variant={variant} tone={build ? "primary" : "secondary"} weight="medium" lines={1}>
          {build ? build.name : "Build"}
        </Text>
        {description && <VStack gap="none" hideAbove={columnsFrom}>
          <Text as="span" align="start" variant="footnote" tone="secondary">{description}</Text>
        </VStack>}
      </VStack>
      <HStack gap="md" className="shrink-0" hideBelow={columnsFrom}>
        <Text as="span" align="start" variant={variant} tone="secondary" className="w-12 tabular-nums">{build ? build.level ?? "—" : "Level"}</Text>
        <Text as="span" align="start" variant={variant} tone="secondary" className="w-24">{build ? build.class_name ?? "—" : "Class"}</Text>
        <Text as="span" align="start" variant={variant} tone="secondary" className="w-36">{build ? build.ascendancy ?? "—" : "Ascendancy"}</Text>
      </HStack>
      <Text as="span" variant="footnote" tone="secondary" align="end" className="w-28 shrink-0 tabular-nums">
        {build ? build.modified == null ? "—" : timeAgo(build.modified) : "Modified"}
      </Text>
    </HStack>
  );
}

function OpenBuildView({
  columnsFrom,
  saved,
  error,
  status,
  onOpen,
  onRename,
  onRefresh,
  onReset,
  onPasteCode,
}: {
  columnsFrom: "lg" | "xl";
  saved: BuildLibrary[] | null;
  error: string | null;
  status: Status;
  onOpen: (build: SavedBuild) => void;
  onRename: (build: SavedBuild) => void;
  onRefresh: () => void;
  onReset: () => void;
  onPasteCode: () => void;
}) {
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null);
  const busy = status.kind === "busy";
  const libraries = filterLibraries(saved ?? [], query);

  let empty: string | null = null;
  if (error) empty = error;
  else if (!saved) empty = "Looking for your builds…";
  else if (libraries.length === 0) empty = `No build matches “${query.trim()}”.`;

  return (
    <ScrollArea className="min-h-0 flex-1">
      <VStack align="center" padding="xl">
        <VStack as="section" gap="lg" className="w-full max-w-4xl">
          <VStack gap="xs">
            <Text variant="title2" as="h2">
              {openScreen.label}
            </Text>
            <Text tone="secondary">{openScreen.about}</Text>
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
            <Button variant="outline" size="icon" aria-label="Refresh builds" title="Refresh builds" onClick={onRefresh}>
              <RotateCw />
            </Button>
            <Button onClick={onPasteCode}>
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
              {libraries.map(library => (
                <VStack as="section" gap="sm" key={library.source}>
                  <HStack gap="sm">
                    <Text variant="headline" as="h3" className="shrink-0">{library.source}</Text>
                    <Text variant="footnote" tone="tertiary" lines={1} title={library.dir}>{library.dir}</Text>
                  </HStack>
                  {library.error ? (
                    <Text role="alert" className="text-destructive">{library.error}</Text>
                  ) : library.builds.length === 0 && (
                    <Text tone="secondary" variant="subheadline">No builds in this folder yet.</Text>
                  )}
                  {groupByFolder(library.builds).map(([folder, group]) => (
                    <VStack gap="xs" key={folder}>
                      {folder && (
                        <Text variant="caption1" tone="secondary" as="h4">
                          {folder}
                        </Text>
                      )}
                      <HStack gap="xs" className="border-b" hideBelow={columnsFrom} aria-hidden>
                        <VStack fill gap="none"><BuildColumns columnsFrom={columnsFrom} /></VStack>
                        <VStack gap="none" className="w-7" />
                        <VStack gap="none" className="w-7" />
                      </HStack>
                      <VStack as="ul" gap="none">
                        {group.map((build) => (
                          <HStack as="li" gap="xs" key={build.path}>
                            <VStack fill gap="none" className="min-w-0">
                              <button
                                type="button"
                                className="rounded-md hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                                title={[build.name, describeBuild(build)].filter(Boolean).join("\n")}
                                disabled={busy}
                                onClick={() => onOpen(build)}
                              >
                                <BuildColumns build={build} columnsFrom={columnsFrom} />
                              </button>
                            </VStack>
                            <RenameButton label={`Rename ${build.name} in ${library.source}`} onRename={busy ? undefined : () => onRename(build)} />
                            <Button variant="ghost" size="icon-sm" disabled={busy} aria-haspopup="dialog"
                              className="text-muted-foreground hover:text-destructive"
                              title="Delete build" aria-label={`Delete ${build.name} from ${library.source}`}
                              onClick={() => setDeleting({ source: library.source, build })}>
                              <Trash2 />
                            </Button>
                          </HStack>
                        ))}
                      </VStack>
                    </VStack>
                  ))}
                </VStack>
              ))}
            </VStack>
          )}
          {deleting && (
            <DeleteBuildDialog target={deleting} onClose={() => setDeleting(null)} onDeleted={closed => {
              if (closed) onReset();
              setDeleting(null);
              onRefresh();
            }} />
          )}
        </VStack>
      </VStack>
    </ScrollArea>
  );
}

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

function StatColumn({
  result,
  status,
  onResult,
}: {
  result: CalcResult | null;
  status: Status;
  onResult: (result: CalcResult) => void;
}) {
  return (
    <VStack as="aside" aria-label="Character stats" className="w-72 shrink-0 border-l">
      <VStack paddingX="md" paddingY="md" className="border-b">
        <StatsSkillPicker result={result} onResult={onResult} />
      </VStack>

      <ScrollArea className="min-h-0 flex-1">
        {result && <StatList stats={result.stats} />}
      </ScrollArea>

      <HStack paddingX="md" paddingY="sm" className="border-t">
        <Text variant="footnote" tone="tertiary" lines={1} title={status.kind === "error" ? status.message : undefined}>
          {status.kind === "busy" && status.message}
          {status.kind === "ready" && result && `Calculated in ${result.elapsed_ms.toFixed(0)} ms`}
          {status.kind === "error" && "The last action failed"}
        </Text>
      </HStack>
    </VStack>
  );
}
