/**
 * The documentation-style pages (/how-it-works, /proof) share this backdrop
 * instead of a stretched photographic background: a fixed, viewport-sized
 * layer of soft radial glows over the canvas color. Fixed + built from CSS
 * (not a scaled PNG) means it's pixel-crisp at any viewport size and never
 * mis-crops or re-tiles the way a single large background image did — it
 * looks identical whether the screen is 390px or 2560px wide, and stays put
 * as the page scrolls past it (a true ambient light source, not scenery).
 */
export function AmbientBackdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-canvas">
      <div className="absolute -right-40 -top-40 h-[560px] w-[560px] rounded-full bg-[#3D6FE0]/[0.16] blur-[140px]" />
      <div className="absolute -bottom-56 -left-40 h-[520px] w-[520px] rounded-full bg-[#3D6FE0]/[0.10] blur-[140px]" />
      <div className="absolute left-1/2 top-1/3 h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-accent/[0.05] blur-[160px]" />
    </div>
  );
}
