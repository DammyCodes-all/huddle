import type { ComponentProps } from "react";

// Some browsers don't propagate the page's reduced-motion preference into
// an SVG loaded as an image. Select the settled artwork in the page itself.
export function SolPose({
  pose,
  src,
  ...props
}: Omit<ComponentProps<"img">, "alt"> & { pose: string }) {
  const base = "/brand/sol-" + pose;
  return (
    <picture style={{ display: "contents" }}>
      <source
        media="(prefers-reduced-motion: reduce)"
        srcSet={base + ".png 1x, " + base + "@2x.png 2x"}
      />
      <img {...props} src={src ?? base + ".svg"} alt="" />
    </picture>
  );
}
