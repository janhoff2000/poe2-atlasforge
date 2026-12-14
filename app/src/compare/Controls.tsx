import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { HStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";
import type { CompareEdit } from "@/engine";

export type Edit = (edit: CompareEdit) => void;

export function Choice({ label, value, options, busy, change }: {
  label: string; value: string; options: string[]; busy: boolean; change: (value: string) => void;
}) {
  return <Select disabled={busy || options.length < 2} value={value} onValueChange={change}>
    <SelectTrigger size="sm" aria-label={label} title={options[Number(value) - 1]} className="w-full min-w-0 disabled:opacity-80"><SelectValue /></SelectTrigger>
    <SelectContent>{options.map((option, i) => <SelectItem key={i} value={String(i + 1)}>{option}</SelectItem>)}</SelectContent>
  </Select>;
}

export function Toggle({ label, value, change }: { label: string; value: boolean; change: (value: boolean) => void }) {
  return <HStack as="label" gap="sm" className="cursor-pointer">
    <Checkbox checked={value} onCheckedChange={v => change(v === true)} />
    <Text as="span" variant="footnote">{label}</Text>
  </HStack>;
}
