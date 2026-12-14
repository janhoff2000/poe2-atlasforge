import { useId } from "react";

const orb = { cx: 12, cy: 12, r: 10 };
const setting = "M3.34 7Q6 10 6 14Q6 18 10 18Q14 18 17 20.66";
const reflections = "M8 7Q11 4 15 5M17.5 15 19 12";

export function SkillOrb({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} width="24" height="24" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle {...orb} />
      <path d={setting} />
      <path d={reflections} />
    </svg>
  );
}

export function SkillGemIllustration() {
  const glass = useId();
  return (
    <svg aria-hidden="true" width="184" height="100" viewBox="0 0 184 100" className="text-primary">
      <defs>
        <radialGradient id={glass} cx="40%" cy="28%" r="74%">
          <stop stopColor="white" stopOpacity=".72" />
          <stop offset=".54" stopColor="currentColor" />
          <stop offset=".9" stopColor="currentColor" stopOpacity=".32" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".8" />
        </radialGradient>
      </defs>
      <g fill="none" stroke="currentColor">
        <circle cx="92" cy="50" r="46" opacity=".22" strokeDasharray="2 5" />
        <circle cx="92" cy="50" r="39" opacity=".42" />
        <path d="M5 50h48m78 0h48" opacity=".35" />
        <circle cx="27" cy="50" r="5" className="fill-background" />
        <circle cx="157" cy="50" r="5" className="fill-background" />
      </g>
      <g transform="translate(56 14) scale(3)" strokeLinecap="round" strokeLinejoin="round">
        <circle {...orb} fill={`url(#${glass})`} />
        <path d={`${setting}A10 10 0 0 1 3.34 7Z`} className="fill-background" />
        <path d={setting} fill="none" stroke="white" strokeOpacity=".52" strokeWidth=".45" />
        <circle {...orb} fill="none" stroke="currentColor" strokeWidth=".85" />
        <path d={reflections} fill="none" stroke="white" strokeOpacity=".78" strokeWidth="1.1" />
      </g>
    </svg>
  );
}
