import { useId } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { HStack } from "@/components/ui/layout";
import { Text } from "@/components/ui/text";
import { HelpTooltip } from "@/components/ui/tooltip";

export function LabeledCheckbox({
  label,
  accessibleLabel,
  labelFirst,
  checked,
  disabled,
  hint,
  onChange,
}: {
  label: string;
  /** For screen readers, when `label` is too short to say what the box is for. */
  accessibleLabel?: string;
  labelFirst?: boolean;
  checked: boolean;
  disabled?: boolean;
  hint?: string;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  const text = (
    <Text
      as="label"
      htmlFor={id}
      variant="subheadline"
      className={disabled ? "opacity-50" : "cursor-pointer"}
    >
      {label}
    </Text>
  );
  const box = (
    <Checkbox
      id={id}
      checked={checked}
      disabled={disabled}
      aria-label={accessibleLabel}
      onCheckedChange={(state) => onChange(state === true)}
    />
  );
  return (
    <HelpTooltip hint={hint} side="bottom">
      <HStack gap="sm" tabIndex={disabled && hint ? 0 : undefined} className={disabled && hint ? "cursor-not-allowed" : undefined}>
        {labelFirst ? text : box}
        {labelFirst ? box : text}
      </HStack>
    </HelpTooltip>
  );
}
