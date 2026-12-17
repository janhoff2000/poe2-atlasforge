import { useId } from "react";
import { Input } from "@/components/ui/input";

export function LeagueInput({ label, value, onChange, className }: {
  label: string; value: string; onChange: (value: string) => void; className?: string;
}) {
  const id = useId();
  return <>
    <Input aria-label={label} placeholder="Standard" list={id} className={className}
      value={value} onChange={event => onChange(event.target.value)} />
    <datalist id={id}>{["Conquerors of Wraeclast", "HC Conquerors of Wraeclast", "Standard", "Hardcore"].map(league =>
      <option key={league} value={league} />)}</datalist>
  </>;
}
