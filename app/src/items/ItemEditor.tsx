import { defaultFilter } from "cmdk";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Disclosure } from "@/components/ui/disclosure";
import { Grid, HStack, VStack } from "@/components/ui/layout";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { itemBases, itemDraft, type ItemDraft, type ItemPreview, type ItemSource } from "@/engine";
import { useEngine } from "@/use-engine";
import { ItemTooltipView } from "./ItemTooltip";

const RARITIES = ["NORMAL", "MAGIC", "RARE"];
const EMPTY_RUNE = "None";

function sameSlot(a: { kind: string; index: number }, b: { kind: string; index: number }) {
  return a.kind === b.kind && a.index === b.index;
}

function replaceSlot<T extends { kind: string; index: number }>(edits: T[] | undefined, edit: T): T[] {
  return [...(edits ?? []).filter((entry) => !sameSlot(entry, edit)), edit];
}

function RollControl({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const [pending, setPending] = useState<number | null>(null);
  const adjusting = useRef(false);
  const percent = Math.round((pending ?? value) * 100) + "%";

  function commit(input: HTMLInputElement) {
    if (!adjusting.current) return;
    adjusting.current = false;
    setPending(null);
    if (input.valueAsNumber !== value) onChange(input.valueAsNumber);
  }

  return (
    <VStack gap="xs">
      <HStack gap="sm" justify="between">
        <Text as="label" htmlFor={id} variant="caption1" tone="secondary">{label}</Text>
        <Text variant="caption1">{percent}</Text>
      </HStack>
      <input
        id={id}
        className="w-full accent-primary"
        type="range"
        min={0}
        max={1}
        step={0.001}
        value={pending ?? value}
        disabled={disabled}
        aria-valuetext={percent}
        onPointerDown={event => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          adjusting.current = true;
        }}
        onLostPointerCapture={event => commit(event.currentTarget)}
        onKeyDown={event => {
          if (/^(Arrow(Left|Right|Up|Down)|Home|End|PageUp|PageDown)$/.test(event.key)) adjusting.current = true;
        }}
        onKeyUp={event => commit(event.currentTarget)}
        onBlur={event => commit(event.currentTarget)}
        onChange={event => {
          if (adjusting.current) setPending(event.currentTarget.valueAsNumber);
          else onChange(event.currentTarget.valueAsNumber);
        }}
      />
    </VStack>
  );
}

const BASE_BATCH = 40;

function BaseOptions({ bases, choose }: { bases: string[]; choose: (base: string) => void }) {
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(BASE_BATCH);
  const matches = useMemo(() => {
    const query = search.trim();
    if (!query) return bases;
    return bases.map(base => ({ base, score: defaultFilter(base, query) }))
      .filter(entry => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(entry => entry.base);
  }, [bases, search]);

  return (
    <Command shouldFilter={false}>
      <VStack gap="sm">
        <CommandInput aria-label="Search bases" placeholder="Search bases…" value={search}
          onValueChange={query => { setSearch(query); setLimit(BASE_BATCH); }} />
        <CommandList key={search} onScroll={event => {
          const list = event.currentTarget;
          if (limit < matches.length && list.scrollHeight - list.scrollTop - list.clientHeight < 120) {
            setLimit(limit + BASE_BATCH);
          }
        }}>
          <CommandEmpty>No matching bases.</CommandEmpty>
          {matches.slice(0, limit).map(base => (
            <CommandItem key={base} value={base} onSelect={() => choose(base)}>{base}</CommandItem>
          ))}
        </CommandList>
      </VStack>
    </Command>
  );
}

export function ItemEditor({
  initial,
  onSave,
}: {
  initial: ItemSource;
  onSave: (draft: ItemDraft) => Promise<boolean>;
}) {
  const { value: bases, error: baseError } = useEngine(() => itemBases(initial.slot ?? null), [initial.slot]);
  const [draft, setDraft] = useState<ItemDraft>({
    ...initial, slot: initial.item == null ? initial.slot : null, copy: false, affixes: [], rolls: [],
  });
  const [baseOpen, setBaseOpen] = useState(false);
  const [openList, setOpenList] = useState<string | null>(null);
  const [textOpen, setTextOpen] = useState(initial.text === "");
  const [textEdit, setTextEdit] = useState<string | null>(null);
  const [lastGood, setLastGood] = useState<{ draft: ItemDraft; preview: ItemPreview } | null>(null);
  const [failure, setFailure] = useState<{ draft: ItemDraft; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const hasSource = draft.item != null || Boolean(draft.base || draft.text?.trim());

  useEffect(() => {
    if (!hasSource) return;
    let active = true;
    void itemDraft(draft).then(
      (preview) => {
        if (active) {
          setLastGood({ draft, preview });
          setFailure(null);
        }
      },
      (error: unknown) => {
        if (active) setFailure({ draft, message: String(error) });
      },
    );
    return () => { active = false; };
  }, [draft, hasSource]);

  const previewError = failure?.draft === draft ? failure.message : null;
  const ready = hasSource && lastGood?.draft === draft;
  const pending = hasSource && !ready && previewError === null;
  const preview = hasSource ? lastGood?.preview : undefined;
  const sameSource = lastGood !== null && lastGood.draft.item === draft.item &&
    lastGood.draft.base === draft.base && lastGood.draft.text === draft.text &&
    lastGood.draft.rarity === draft.rarity;
  const current = sameSource ? preview : undefined;
  const rarity = current?.rarity ?? draft.rarity;
  const rarities = rarity && !RARITIES.includes(rarity) ? [...RARITIES, rarity] : RARITIES;
  const rawText = textEdit ?? current?.text ?? draft.text ?? "";
  const disabled = saving || !ready || textEdit !== null;
  const canChangeRarity = draft.text == null && Boolean(draft.base);
  const rollsDisabled = saving || textEdit !== null || previewError !== null ||
    lastGood?.draft.sockets !== draft.sockets || lastGood?.draft.runes !== draft.runes;

  function update(next: ItemDraft) {
    setSaveError(null);
    setDraft(next);
  }

  async function save(copy = false) {
    if (disabled) return;
    setSaving(true);
    setSaveError(null);
    try {
      if (!(await onSave({ ...draft, copy }))) setSaveError("Could not save this item.");
    } catch (error) {
      setSaveError(String(error));
    } finally {
      setSaving(false);
    }
  }

  function changeSocketCount(sockets: number) {
    if (!current) return;
    const runes = current.runes.slice(0, sockets);
    update({ ...draft, sockets, runes });
  }

  function changeRune(index: number, name: string) {
    if (!current) return;
    const runes = Array.from({ length: current.sockets }, (_, i) =>
      i === index ? name : current.runes[i] || EMPTY_RUNE,
    );
    update({ ...draft, runes });
  }

  return (
    <VStack gap="md" className="w-full min-w-0 max-w-[880px]">
      <Grid columns={{ base: 1, md: 2 }} align="start" gap="md" className="max-h-[70dvh] overflow-y-auto">
        <VStack gap="md" className="min-w-0 md:max-h-[70dvh] md:overflow-y-auto">
          <HStack gap="sm" wrap>
            <Popover open={baseOpen} onOpenChange={setBaseOpen}>
              <PopoverTrigger asChild>
                <Button type="button" variant="outline" aria-label="Choose a base item" disabled={saving}>
                  {draft.base ?? current?.base ?? "Choose a base"}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="start" flush>
                <BaseOptions bases={bases ?? []} choose={base => {
                  setBaseOpen(false);
                  if (base === (draft.base ?? current?.base)) return;
                  setTextEdit(null);
                  update({ copy: false, slot: initial.slot, base, rarity: draft.rarity, affixes: [], rolls: [] });
                }} />
              </PopoverContent>
            </Popover>
            <Select value={rarity ?? ""} onValueChange={(next) => {
              update({ ...draft, rarity: next, affixes: [], rolls: [] });
            }} disabled={disabled || !canChangeRarity}>
              <SelectTrigger aria-label="Rarity"><SelectValue placeholder="Rarity" /></SelectTrigger>
              <SelectContent>
                {rarities.map((value) => (
                  <SelectItem key={value} value={value}>{value[0] + value.slice(1).toLowerCase()}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </HStack>

          <Disclosure title="Item text" open={textOpen} onOpenChange={setTextOpen} className="rounded-lg border">
            <VStack gap="sm" padding="sm">
              <Textarea
                aria-label="Item text"
                placeholder="Paste an item from the game or Path of Building"
                value={rawText}
                className="max-h-64"
                disabled={saving}
                onChange={(event) => setTextEdit(event.currentTarget.value)}
              />
              {textEdit !== null && (
                <HStack gap="sm" justify="end">
                  <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={() => setTextEdit(null)}>
                    Discard edits
                  </Button>
                  <Button type="button" variant="outline" size="sm" disabled={saving || !rawText.trim()} onClick={() => {
                    update({ item: draft.item, copy: draft.copy, slot: draft.slot, text: rawText, affixes: [], rolls: [] });
                    setTextEdit(null);
                  }}>
                    Apply text
                  </Button>
                </HStack>
              )}
            </VStack>
          </Disclosure>

          {current && current.affixes.length > 0 && (
            <VStack gap="sm" as="section" aria-label="Affixes">
              <Text variant="headline">Affixes</Text>
              {current.affixes.map((slot) => {
                const label = `${slot.kind[0]?.toUpperCase() ?? ""}${slot.kind.slice(1)} ${slot.index}`;
                const choice = slot.choices.find((entry) => entry.id === slot.id);
                const edit = draft.affixes?.find((entry) => sameSlot(entry, slot));
                const setAffix = (id?: string, roll?: number) => update({
                  ...draft,
                  affixes: replaceSlot(draft.affixes, { kind: slot.kind, index: slot.index, id, roll }),
                });
                return (
                  <VStack key={`${slot.kind}:${slot.index}`} gap="xs">
                    <Text variant="caption1" tone="secondary">{label}</Text>
                    <Select value={slot.id ?? "none"} disabled={disabled} onOpenChange={open => setOpenList(open ? label : null)} onValueChange={(id) => {
                      setAffix(id === "none" ? undefined : id);
                    }}>
                      <SelectTrigger aria-label={label} className="w-full min-w-0">
                        <SelectValue>{choice?.label ?? slot.id ?? "None"}</SelectValue>
                      </SelectTrigger>
                      <SelectContent className="max-w-[min(420px,90vw)]">
                        <SelectItem value="none">None</SelectItem>
                        {slot.id && !choice && <SelectItem value={slot.id}>{slot.id}</SelectItem>}
                        {openList === label && slot.choices.map((entry) => (
                          <SelectItem key={entry.id} value={entry.id} textValue={entry.label} title={entry.lines.join("\n")}>
                            <Text variant="caption1">
                              {entry.label} · Level {entry.level}
                              <br />
                              <Text variant="caption1" tone="secondary">{entry.lines.join(" · ")}</Text>
                            </Text>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {choice?.has_range && slot.roll != null && (
                      <RollControl
                        label={`${label} roll`}
                        value={edit?.roll ?? slot.roll}
                        disabled={rollsDisabled || (edit !== undefined && edit.id !== slot.id)}
                        onChange={(roll) => setAffix(choice.id, roll)}
                      />
                    )}
                  </VStack>
                );
              })}
            </VStack>
          )}

          {current && current.rolls.length > 0 && (
            <VStack gap="sm" as="section" aria-label="Rolls">
              <Text variant="headline">Rolls</Text>
              {current.rolls.map((entry) => (
                <RollControl
                  key={`${entry.kind}:${entry.index}`}
                  label={entry.line}
                  value={draft.rolls?.find((edit) => sameSlot(edit, entry))?.roll ?? entry.roll}
                  disabled={rollsDisabled}
                  onChange={(roll) => update({ ...draft, rolls: replaceSlot(draft.rolls, { kind: entry.kind, index: entry.index, roll }) })}
                />
              ))}
            </VStack>
          )}

          {current && (current.max_sockets > 0 || current.sockets > 0) && (
            <VStack gap="sm" as="section" aria-label="Sockets">
              <HStack gap="sm" justify="between">
                <Text variant="headline">Sockets</Text>
                <Select value={String(current.sockets)} disabled={disabled} onValueChange={(value) => changeSocketCount(Number(value))}>
                  <SelectTrigger aria-label="Socket count"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Array.from({ length: Math.max(current.max_sockets, current.sockets) + 1 }, (_, count) => (
                      <SelectItem key={count} value={String(count)}>{count}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </HStack>
              {Array.from({ length: current.sockets }, (_, i) => {
                const rune = current.runes[i] || EMPTY_RUNE;
                const label = `Socket ${i + 1}`;
                return (
                  <HStack key={i} gap="sm" justify="between">
                    <Text variant="caption1" tone="secondary">{label}</Text>
                    <Select value={rune} disabled={disabled} onOpenChange={open => setOpenList(open ? label : null)} onValueChange={(name) => changeRune(i, name)}>
                      <SelectTrigger aria-label={label} className="max-w-[75%]"><SelectValue>{rune === EMPTY_RUNE ? "Empty" : rune}</SelectValue></SelectTrigger>
                      <SelectContent className="max-w-[min(420px,90vw)]">
                        <SelectItem value={EMPTY_RUNE}>Empty</SelectItem>
                        {rune !== EMPTY_RUNE && !current.rune_choices.some((choice) => choice.name === rune) && (
                          <SelectItem value={rune}>{rune}</SelectItem>
                        )}
                        {openList === label && current.rune_choices.filter((choice) => choice.name !== EMPTY_RUNE).map((choice) => {
                          const copies = current.runes.filter((name, index) => index !== i && name === choice.name).length;
                          return (
                            <SelectItem
                              key={choice.name}
                              value={choice.name}
                              disabled={choice.limit != null && copies >= choice.limit}
                              title={choice.lines.join("\n")}
                            >
                              {choice.name}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </HStack>
                );
              })}
            </VStack>
          )}
        </VStack>

        <VStack as="aside" aria-label="Item preview" gap="sm" className="min-w-0 md:max-h-[70dvh] md:overflow-y-auto">
          {preview && <ItemTooltipView tooltip={preview.tooltip} />}
          {pending && <Text variant="caption1" tone="secondary" role="status">Updating preview…</Text>}
          {!hasSource && <Text variant="callout" tone="secondary">Choose a base or paste item text to preview it.</Text>}
          {previewError !== null && (
            <VStack gap="xs" align="start">
              <Text variant="footnote" className="text-loss" role="alert">{previewError}</Text>
              {lastGood && lastGood.draft !== draft && (
                <Button type="button" variant="outline" size="sm" onClick={() => update(lastGood.draft)}>
                  Restore last preview
                </Button>
              )}
            </VStack>
          )}
        </VStack>
      </Grid>

      <HStack as="footer" gap="sm" justify="end" wrap>
        {baseError && <Text variant="footnote" className="text-loss" role="alert">{baseError}</Text>}
        {saveError && <Text variant="footnote" className="text-loss" role="alert">{saveError}</Text>}
        <Button variant="outline" disabled={disabled} onClick={async () => {
          if (!preview) return;
          try {
            await navigator.clipboard.writeText(preview.text);
            setSaveError(null);
          } catch (error) {
            setSaveError(String(error));
          }
        }}>Copy item text</Button>
        {draft.item != null && <Button variant="outline" disabled={disabled} onClick={() => void save(true)}>Save as copy</Button>}
        <Button type="button" disabled={disabled} onClick={() => void save()}>
          {saving ? "Saving…" : draft.slot ? "Equip in " + draft.slot : draft.item ? "Save item" : "Add to build"}
        </Button>
      </HStack>
    </VStack>
  );
}
