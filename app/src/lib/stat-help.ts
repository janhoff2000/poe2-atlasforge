export const fullDpsHelp =
  "Total damage per second from skills marked “Include in Full DPS”. Choose skills you use together, such as an attack and a totem.";

export function dpsHelp(label: string) {
  if (label === "Full DPS") return fullDpsHelp;
  if (label === "Combined DPS" || label === "Skill DPS") {
    return "Damage per second from the selected skill, including hits and damage over time, such as poison or burning.";
  }
}

export const gemQualityHelp =
  "At 0% (the default), gems work normally without a bonus. Quality bonuses vary by gem. Arc can chain to more enemies.";
