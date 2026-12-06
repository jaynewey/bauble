import { tsParticles } from "@tsparticles/engine";
import { loadSnowPreset } from "@tsparticles/preset-snow";
import { onCleanup, onMount } from "solid-js";

const ready = loadSnowPreset(tsParticles);

export function Snowfall() {
  let container: Awaited<ReturnType<typeof tsParticles.load>>;
  onMount(async () => {
    await ready;
    container = await tsParticles.load({
      id: "snowfall",
      options: {
        preset: "snow",
        fullScreen: { enable: false },
        background: { color: "transparent" },
        particles: {
          number: { value: 60 },
          move: { speed: { min: 0.3, max: 0.8 } },
          size: { value: { min: 1, max: 4 } },
        },
      },
    });
  });
  onCleanup(() => container?.destroy());
  return <div id="snowfall" class="pointer-events-none fixed inset-0" />;
}
