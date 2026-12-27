// Two brief showers timed to Sol's jumps. The layer is decorative and never
// takes focus or intercepts an invitation tap.
export function celebrate(layer: HTMLElement, sol: HTMLElement) {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (motion.matches || !layer.animate) return;
  const box = sol.getBoundingClientRect();
  const origin = box.left + box.width / 2;
  const height = box.top + box.height * 0.32;
  const width = layer.clientWidth;
  const viewportHeight = layer.clientHeight;
  const colors = ["#092bd5", "#ffd514", "#f23824", "#44bc96", "#ff87ac"];
  const count = width < 600 ? 38 : 68;
  for (let i = 0; i < count; i++) {
    const piece = document.createElement("i");
    const side = i % 2 === 0 ? 1 : -1;
    const second = i >= count * 0.62;
    const x = second
      ? side === 1
        ? 0
        : width
      : origin + side * box.width * 0.31;
    const y = second ? viewportHeight * 0.55 : height;
    piece.style.cssText = `position:absolute;left:${x}px;top:${y}px;background:${colors[i % colors.length]};width:7px;height:${i % 3 ? 14 : 7}px;border-radius:${i % 3 ? 2 : 7}px`;
    layer.appendChild(piece);
    const dx = side * (0.08 + Math.random() * 0.49) * width;
    const rise =
      (second ? y * 3.7 : height * 2.9) * (0.6 + Math.random() * 0.8);
    const turn = side * (240 + Math.random() * 600);
    const frames = Array.from({ length: 25 }, (_, j) => {
      const t = j / 24;
      const left = dx * (1 - (1 - t) ** 2);
      const top = (rise + viewportHeight * 0.8) * t * t - rise * t;
      return {
        transform: `translate(${left}px,${top}px) rotate(${turn * t}deg) rotateX(${turn * 2 * t}deg)`,
        opacity: Math.min(1, t * 18, (1 - t) * 4),
      };
    });
    const flight = piece.animate(frames, {
      duration: 1100 + Math.random() * 450,
      delay: (second ? 880 : 280) + Math.random() * 125,
      fill: "backwards",
    });
    flight.onfinish = () => piece.remove();
  }
  const stop = () => layer.replaceChildren();
  motion.addEventListener("change", stop);
  return () => {
    motion.removeEventListener("change", stop);
    stop();
  };
}
