import { useState, type ReactNode } from "react";
import { venueMedia } from "../venue-copy";
import "./venue-image.css";

export function VenueImage({
  venue,
  fallback,
  className,
}: {
  venue: Parameters<typeof venueMedia>[0];
  fallback: ReactNode;
  className?: string;
}) {
  const photo = venueMedia(venue);
  const [failed, setFailed] = useState<string>();
  if (!photo) return className ? null : fallback;
  if (failed === photo.src) return fallback;
  const example = photo.kind === "example";
  return (
    <span className="venue-image">
      <img
        draggable={false}
        className={className}
        src={photo.src}
        alt={photo.alt}
        width={photo.width}
        height={photo.height}
        loading="lazy"
        onError={() => setFailed(photo.src)}
      />
      {example && (
        <span className="example-caption" aria-label="Activity example only">
          Example
        </span>
      )}
    </span>
  );
}
