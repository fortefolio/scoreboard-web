import React from "react";

interface SportIconProps {
  sport?: string | null;
  className?: string;
  size?: number | string;
}

export default function SportIcon({
  sport,
  className = "text-[15px]",
  size,
}: SportIconProps) {
  const normalized = (sport || "").toLowerCase();
  const dimensionProps = size
    ? { width: size, height: size }
    : { width: "1em", height: "1em" };

  // 1a. Badminton: shuttlecock SVG (matches mobile MaterialCommunityIcons "badminton")
  if (normalized.includes("badminton")) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`inline-block shrink-0 ${className}`}
        {...dimensionProps}
        aria-label="Badminton"
      >
        <path d="M5 19l4-4" />
        <circle cx="5" cy="19" r="2.2" fill="currentColor" stroke="none" />
        <path d="M7.2 14.8l7.3-11.3 6 6-11.3 7.3z" />
        <path d="M10.5 11.5l2 2" />
        <path d="M13 8.5l2.5 2.5" />
      </svg>
    );
  }

  // 1b. Table Tennis: paddle + ball SVG (matches mobile MaterialCommunityIcons "table-tennis")
  if (normalized.includes("table tennis") || normalized.includes("table_tennis")) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`inline-block shrink-0 ${className}`}
        {...dimensionProps}
        aria-label="Table Tennis"
      >
        <circle cx="11" cy="10" r="6" />
        <path d="M15.2 14.2L20 19" />
        <circle cx="18.5" cy="6.5" r="2.2" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  // 1c. Padel & Pickleball: racket/paddle icon
  if (normalized.includes("padel") || normalized.includes("pickleball")) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className={`inline-block shrink-0 ${className}`}
        {...dimensionProps}
        aria-label="Padel"
      >
        <path d="M18.5,16C19.9,16 21,17.1 21,18.5C21,19.9 19.9,21 18.5,21C17.1,21 16,19.9 16,18.5C16,17.1 17.1,16 18.5,16M10.5,1C3,1 3,3.7 3,9.8C3,13.2 6.4,16.9 9,18.1V23H12V18.1C14.6,16.9 18,13.2 18,9.8C18,3.6 18,1 10.5,1M15.4,4.2C15.7,4.6 15.8,5.2 15.9,6H15V3.8C15.2,3.9 15.3,4.1 15.4,4.2M16,9.8C16,9.9 16,10 16,10H15V7H16C16,7.8 16,8.7 16,9.8M14,14H11V11H14V14M7,14V11H10V14H7M5,9.8C5,8.8 5,7.9 5,7H6V10H5C5,9.9 5,9.8 5,9.8M7,7H10V10H7V7M11,3C12.4,3 13.4,3.2 14,3.3V6H11V3M10,6H7V3.4C7.6,3.2 8.6,3 10,3V6M11,10V7H14V10H11M6,3.8V6H5.1C5.2,5.2 5.3,4.6 5.6,4.2C5.7,4.1 5.8,4 6,3.8M5.2,11H6V12.7C5.7,12.1 5.4,11.6 5.2,11M8,15H10V16.3L9.8,16.2C9.2,16 8.6,15.5 8,15M11.2,16.3H11V15H13C12.4,15.5 11.8,16 11.2,16.3M15,12.7V11H15.8C15.6,11.5 15.3,12.1 15,12.7Z" />
      </svg>
    );
  }

  // 2. Tennis: outline tennisball (matches mobile Ionicons "tennisball-outline")
  if (normalized.includes("tennis")) {
    return (
      <svg
        viewBox="0 0 512 512"
        fill="none"
        stroke="currentColor"
        strokeWidth="36"
        className={`inline-block shrink-0 ${className}`}
        {...dimensionProps}
        aria-label="Tennis"
      >
        <circle cx="256" cy="256" r="200" />
        <path d="M456 256c-110 0-200-90-200-200" />
        <path d="M56 256c110 0 200 90 200 200" />
      </svg>
    );
  }

  // 3. Volleyball & Beach Volleyball: MaterialCommunityIcons "volleyball" (matches mobile)
  if (
    normalized.includes("beach volleyball") ||
    normalized.includes("beach_volleyball") ||
    normalized.includes("volleyball")
  ) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className={`inline-block shrink-0 ${className}`}
        {...dimensionProps}
        aria-label="Volleyball"
      >
        <path d="M19.04 4.85C17.34 3.2 15.33 2.25 13 2V5.62L22 10.8C21.72 8.5 20.73 6.5 19.04 4.85M12 22C15.44 22 18.16 20.62 20.17 17.86L17.06 16L8.07 21.2C9.32 21.73 10.64 22 12 22M13 11.41L21.15 16.07C21.59 15.13 21.88 14.14 22 13.11L13 7.93V11.41M3.88 17.81C4.54 18.72 5.26 19.46 6.05 20L15.04 14.9L12 13.15L3.88 17.81M11.04 2C10 2.09 9 2.36 8 2.8V13.15L11.04 11.41V2M2 12C2 13.39 2.3 14.77 2.89 16.12L6 14.28V4C3.33 6 2 8.65 2 12Z" />
      </svg>
    );
  }

  // 4. Football / Futsal / Soccer: Ionicons "football" (matches mobile)
  if (normalized.includes("football") || normalized.includes("futsal") || normalized.includes("soccer")) {
    return (
      <svg
        viewBox="0 0 512 512"
        fill="currentColor"
        className={`inline-block shrink-0 ${className}`}
        {...dimensionProps}
        aria-label="Football"
      >
        <path d="M256,48C141.31,48,48,141.31,48,256s93.31,208,208,208,208-93.31,208-208S370.69,48,256,48ZM399,352H353.78a8,8,0,0,1-6.91-4l-16.14-27.68a8,8,0,0,1-.86-6l14.86-59.92a8,8,0,0,1,4.65-5.45l28.1-11.9a8,8,0,0,1,8.34,1.3l41.63,35.82a8,8,0,0,1,2.69,7.26,174.75,174.75,0,0,1-24.28,66.68A8,8,0,0,1,399,352ZM134.52,237.13l28.1,11.9a8,8,0,0,1,4.65,5.45l14.86,59.92a8,8,0,0,1-.86,6L165.13,348a8,8,0,0,1-6.91,4H113a8,8,0,0,1-6.82-3.81,174.75,174.75,0,0,1-24.28-66.68,8,8,0,0,1,2.69-7.26l41.63-35.82A8,8,0,0,1,134.52,237.13Zm256.94-87.24-18.07,51.38A8,8,0,0,1,369,206l-29.58,12.53a8,8,0,0,1-8.26-1.24l-56.26-47.19A8,8,0,0,1,272,164V130.42a8,8,0,0,1,3.56-6.65l42.83-28.54a8,8,0,0,1,7.66-.67A176.92,176.92,0,0,1,390,142,8,8,0,0,1,391.46,149.89ZM193.6,95.23l42.84,28.54a8,8,0,0,1,3.56,6.65V164a8,8,0,0,1-2.86,6.13l-56.26,47.19a8,8,0,0,1-8.26,1.24L143,206a8,8,0,0,1-4.43-4.72l-18.07-51.38A8,8,0,0,1,122,142a176.92,176.92,0,0,1,64-47.48A8,8,0,0,1,193.6,95.23Zm17.31,327.46L191.18,373a8,8,0,0,1,.52-7l15.17-26a8,8,0,0,1,6.91-4h84.44a8,8,0,0,1,6.91,4l15.18,26a8,8,0,0,1,.53,7l-19.59,49.67a8,8,0,0,1-5.69,4.87,176.58,176.58,0,0,1-79,0A8,8,0,0,1,210.91,422.69Z" />
      </svg>
    );
  }

  // 5. Ultimate Frisbee: flying disc icon
  if (normalized.includes("ultimate") || normalized.includes("frisbee")) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`inline-block shrink-0 ${className}`}
        {...dimensionProps}
        aria-label="Ultimate Frisbee"
      >
        <ellipse cx="12" cy="11.5" rx="9.5" ry="4.2" transform="rotate(-14 12 11.5)" />
        <ellipse cx="12" cy="10.8" rx="5.5" ry="2" transform="rotate(-14 12 10.8)" />
        <path d="M5.5 16.2c2.2 1.2 4.8 1.5 7.4 1" />
        <path d="M3.2 14.2c1.2.4 2.2.5 3.1.4" />
      </svg>
    );
  }

  // 6. Basketball: outline basketball (matches mobile Ionicons "basketball-outline")
  if (normalized.includes("basketball")) {
    return (
      <svg
        viewBox="0 0 512 512"
        fill="none"
        stroke="currentColor"
        strokeWidth="36"
        className={`inline-block shrink-0 ${className}`}
        {...dimensionProps}
        aria-label="Basketball"
      >
        <circle cx="256" cy="256" r="200" />
        <path d="M56 256h400" />
        <path d="M256 56v400" />
        <path d="M120 110c60 55 92 100 92 146s-32 91-92 146" />
        <path d="M392 110c-60 55-92 100-92 146s32 91 92 146" />
      </svg>
    );
  }

  // Fallback: Trophy (matches mobile fallback Ionicons "trophy-outline")
  return (
    <svg
      viewBox="0 0 512 512"
      fill="none"
      stroke="currentColor"
      strokeWidth="32"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className}`}
      {...dimensionProps}
      aria-label="Sport"
    >
      <line x1="176" y1="464" x2="336" y2="464" />
      <line x1="256" y1="392" x2="256" y2="464" />
      <path d="M256,368A176,176,0,0,1,80,192V64H432V192A176,176,0,0,1,256,368Z" />
      <path d="M80,96H48a32,32,0,0,0-32,32v32c0,35.35,28.65,64,64,64H80" />
      <path d="M432,96h32a32,32,0,0,1,32,32v32c0,35.35-28.65,64-64,64H432" />
    </svg>
  );
}
