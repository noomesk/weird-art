import { Pane } from "tweakpane";

// Tweakpane bound straight onto the params object in main.js. Most values are
// read every frame; the callbacks cover the ones that need work on change.
export function createControls(params, schemeNames, cb) {
  const pane = new Pane({ title: "prism currents", expanded: false });

  if (cb.presetNames.length) {
    pane
      .addBinding(params, "preset", {
        options: Object.fromEntries([["—", ""], ...cb.presetNames.map((n) => [n, n])]),
      })
      .on("change", (ev) => ev.value && cb.onPreset(ev.value));
  }
  pane.addButton({ title: "save image" }).on("click", () => cb.onSaveImage());
  // const copy = pane.addButton({ title: "copy preset" });
  // copy.on("click", async () => {
  //   copy.title = (await cb.onCopyPreset()) ? "copied!" : "logged to console";
  //   setTimeout(() => (copy.title = "copy preset"), 1500);
  // });

  // frame rate, smoothed in main.js; monitors poll it on their own
  const perf = pane.addFolder({ title: "performance", expanded: false });
  perf.addBinding(cb.stats, "fps", { readonly: true, view: "graph", min: 0, max: 144, label: "fps" });
  perf.addBinding(cb.stats, "fps", { readonly: true, label: "", format: (v) => v.toFixed(0) });
  perf.addBinding(cb.stats, "ms", { readonly: true, label: "frame (ms)", format: (v) => v.toFixed(1) });

  // tiles showing the simulation buffers and render targets
  const debug = pane.addFolder({ title: "debug buffers", expanded: false });
  cb.debugTiles.forEach((t, i) => {
    if (i > 0 && t.sim !== cb.debugTiles[i - 1].sim) debug.addBlade({ view: "separator" });
    debug.addBinding(cb.debug, t.key, { label: t.label });
  });

  // everything else
  const controls = pane.addFolder({ title: "Controls", expanded: false });

  // scheme, seed and re-roll for palette `which` (0 = first, 1 = second)
  const paletteBindings = (folder, which, schemeKey, seedKey) => {
    folder
      .addBinding(params, schemeKey, {
        label: "scheme",
        options: Object.fromEntries(schemeNames.map((n, i) => [n, i])),
      })
      .on("change", (ev) => cb.onScheme(which, ev.value));
    folder
      .addBinding(params, seedKey, { label: "palette seed", step: 1, min: 0 })
      .on("change", (ev) => cb.onSeed(which, ev.value));
    folder.addButton({ title: "re-roll palette" }).on("click", () => cb.onReroll(which));
  };

  paletteBindings(controls, 0, "scheme", "seed");
  controls.addBinding(params, "paletteScale", { label: "palette scale", min: 0, max: 4 });
  controls.addBinding(params, "paletteOffset", { label: "palette offset", min: -1, max: 1 });
  controls.addBinding(params, "unify", { label: "unify palettes", min: 0, max: 1 });
  controls.addBinding(params, "playing");
  controls.addBinding(params, "dark", { label: "dark mode" });

  const second = controls.addFolder({ title: "second palette", expanded: false });
  second.addBinding(params, "secondPalette", { label: "alternate" });
  second.addBinding(params, "switchTime", { label: "switch every (s)", min: 2, max: 120, step: 1 });
  paletteBindings(second, 1, "scheme2", "seed2");
  second.addButton({ title: "switch now" }).on("click", () => cb.onSwitch());

  const flow = controls.addFolder({ title: "current", expanded: false });
  flow.addBinding(params, "speed", { min: 0, max: 3 });
  flow.addBinding(params, "flowScale", { label: "swirl scale", min: 0.02, max: 0.3 });
  flow.addBinding(params, "flowSpeed", { label: "flow speed", min: 0, max: 10 });
  flow.addBinding(params, "evolve", { min: 0, max: 0.3 });
  flow.addBinding(params, "drift", { min: -3, max: 3 });
  flow.addBinding(params, "steer", { min: 0.2, max: 10 });
  flow.addBinding(params, "spawnRadius", { label: "ribbon width", min: 0.1, max: 4 });
  flow.addBinding(params, "lifeMin", { label: "life min (s)", min: 1, max: 30 });
  flow.addBinding(params, "lifeMax", { label: "life max (s)", min: 1, max: 30 });

  const container = controls.addFolder({ title: "shape", expanded: false });
  container.addBinding(params, "shape", {
    options: { slab: "slab", sphere: "sphere", torus: "torus", capsule: "capsule", "wave sheet": "wave" },
  });
  container.addBinding(params, "shapeSize", { label: "size", min: 4, max: 48 });
  container.addBinding(params, "cling", { min: 0, max: 1 });

  const prisms = controls.addFolder({ title: "prisms", expanded: false });
  prisms
    .addBinding(params, "count", { min: 1000, max: params.count, step: 1000 })
    .on("change", () => cb.onCount());
  prisms.addBinding(params, "size", { min: 0.05, max: 1.2 });
  prisms.addBinding(params, "stretch", { min: 0, max: 4 });
  prisms.addBinding(params, "spread", { label: "colour spread", min: 0, max: 4 });
  prisms.addBinding(params, "shimmer", { label: "colour drift", min: 0, max: 0.2 });
  prisms.addBinding(params, "gloss", { min: 0, max: 2 });
  prisms.addBinding(params, "uniformity", { min: 0, max: 1 });

  const view = controls.addFolder({ title: "camera", expanded: false });
  view.addBinding(params, "fov", { label: "fov (°)", min: 10, max: 90 });
  view.addBinding(params, "dof", { label: "depth of field" });
  view.addBinding(params, "focus", { label: "focus (± target)", min: -40, max: 60 });
  view.addBinding(params, "aperture", { min: 0, max: 12 });
  view.addBinding(params, "maxBlur", { label: "max blur (px)", min: 1, max: 30 });

  const look = controls.addFolder({ title: "look", expanded: false });
  look.addBinding(params, "lines", { label: "outlines", min: 0, max: 1 });
  look.addBinding(params, "ao", { label: "occlusion", min: 0, max: 1.5 });
  look.addBinding(params, "aoRadius", { label: "occlusion radius", min: 0.1, max: 3 });
  look.addBinding(params, "fog", { label: "fog distance", min: 20, max: 400 });
  look.addBinding(params, "nearFade", { label: "near fade", min: 0, max: 40 });

  return pane;
}
