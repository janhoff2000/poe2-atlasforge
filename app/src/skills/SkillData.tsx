import { createContext, useContext, type ReactNode } from "react";
import { skills, type CalcResult, type Skills } from "@/engine";
import { useEngine, type Loaded } from "@/use-engine";

const SkillData = createContext<Loaded<Skills> | null>(null);

export function SkillProvider({ result, children }: { result: CalcResult | null; children: ReactNode }) {
  const data = useEngine(result ? skills : null, [result]);
  return <SkillData.Provider value={data}>{children}</SkillData.Provider>;
}

export function useSkills() {
  const data = useContext(SkillData);
  if (!data) throw new Error("SkillProvider is missing");
  return data;
}
