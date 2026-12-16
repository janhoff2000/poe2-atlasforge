import { useEffect, useRef, type ReactNode } from "react";
import { ArrowDown } from "lucide-react";
import { VStack } from "@/components/ui/layout";

const path = [
  [1328, 493],
  [1345, 539],
  [1353, 552],
  [1356, 567],
  [1354, 587],
  [1364, 633],
  [1371, 651],
  [1371, 670],
  [1363, 686],
  [1335, 752],
  [1316, 805],
  [1296, 752],
  [1197, 752],
  [1139, 743],
  [1091, 733],
  [1056, 693],
  [1021, 650],
  [1085, 650],
  [1082, 627],
  [1105, 630],
  [1114, 659],
];

export function PassivePath() {
  return (
    <svg className="passive-path" aria-hidden="true" viewBox="0 28 1920 1004">
      <polyline
        points={path.join(" ")}
        fill="none"
        stroke="#ffda91"
        strokeWidth="3"
        pathLength="1"
        strokeDasharray="1"
      />
      {path.map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r="5"
          fill="#fff2ca"
          style={{ opacity: `clamp(0, var(--trail) * ${path.length} - ${i}, 1)` }}
        />
      ))}
    </svg>
  );
}

function ramp(value: number, start: number, end: number) {
  return Math.max(0, Math.min(1, (value - start) / (end - start)));
}

export function Flight({ children }: { children: ReactNode }) {
  const scene = useRef<HTMLDivElement>(null);
  const movie = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = movie.current;
    const track = scene.current;
    const main = track?.parentElement;
    if (!video || !track || !main) return;
    const stage = video.parentElement;
    const intro = track.querySelector<HTMLElement>(".intro");
    const skip = track.querySelector<HTMLElement>(".skip-flight");
    if (!stage) return;
    const motion = matchMedia(
      "(prefers-reduced-motion: no-preference) and (min-width: 1024px) and (min-height: 640px)",
    );
    let target = 0;
    function seek() {
      if (
        video &&
        !video.seeking &&
        video.readyState >= 1 &&
        Math.abs(video.currentTime - target) > 0.018
      )
        video.currentTime = target;
    }
    const draw = () => {
      if (!main.classList.contains("animated")) return;
      const { top, height } = track.getBoundingClientRect();
      const p = ramp(-top, 0, height - stage.offsetHeight);
      target = ramp(p, 0, 0.81) * Math.max(0, video.duration - 1 / 24);
      seek();

      if (intro) intro.inert = p > 0.26;
      if (skip) skip.hidden = p > 0.63;
      main.style.setProperty("--copy", String(1 - ramp(p, 0, 0.26)));
      main.style.setProperty("--fog", String(1 - ramp(p, 0.68, 0.92)));
      main.style.setProperty("--trail", String(ramp(p, 0.82, 0.99)));
      main.style.setProperty("--zoom", String(1 + 0.85 * (1 - ramp(p, 0.8, 1))));
      main.style.setProperty("--glow", String(ramp(p, 0.78, 0.85) * (1 - ramp(p, 0.985, 1))));
    };
    const activate = () => {
      if (!motion.matches || video.error || video.readyState < 2) return;
      // Avoid inserting scroll distance after someone has scrolled past the poster.
      if (!main.classList.contains("animated") && track.getBoundingClientRect().top < 0) return;
      main.classList.add("animated");
      draw();
    };
    const reset = () => {
      main.classList.remove("animated");
      if (intro) intro.inert = false;
      if (skip) skip.hidden = false;
    };
    const configure = () => {
      reset();
      if (motion.matches) {
        video.src = "/glide.mp4";
      } else {
        video.removeAttribute("src");
        video.load();
      }
    };
    video.addEventListener("loadeddata", activate);
    video.addEventListener("seeked", seek);
    video.addEventListener("error", reset);
    motion.addEventListener("change", configure);
    window.addEventListener("scroll", draw, { passive: true });
    window.addEventListener("resize", draw);
    configure();
    return () => {
      motion.removeEventListener("change", configure);
      window.removeEventListener("scroll", draw);
      window.removeEventListener("resize", draw);
      video.removeEventListener("loadeddata", activate);
      video.removeEventListener("seeked", seek);
      video.removeEventListener("error", reset);
    };
  }, []);
  return (
    <VStack ref={scene} className="flight">
      <VStack as="section" className="hero">
        <video
          ref={movie}
          aria-hidden="true"
          muted
          playsInline
          preload="auto"
          poster="/moonrise.webp"
        />
        {children}
        <a className="skip-flight" href="#features">
          Explore features <ArrowDown size={14} />
        </a>
      </VStack>
    </VStack>
  );
}
