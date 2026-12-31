import { useState } from "react";
import { venueMedia } from "../venue-copy";
import { SolPose } from "./sol-pose";
import "./venue-image.css";

export function VenueImage({
  venue,
  className,
}: {
  venue: Parameters<typeof venueMedia>[0];
  className?: string;
}) {
  const photo = venueMedia(venue);
  const [failed, setFailed] = useState<string>();
  return (
    <span className="venue-image">
      {!photo || failed === photo.src ? (
        <SolPose
          pose="exploring"
          className={className ? className + " sol-fallback" : "sol-fallback"}
          width={80}
          height={80}
          draggable={false}
        />
      ) : (
        <img
          key={photo.src}
          draggable={false}
          className={className}
          src={photo.src}
          alt={photo.alt}
          width={photo.width}
          height={photo.height}
          loading="lazy"
          onError={() => setFailed(photo.src)}
        />
      )}
    </span>
  );
}
