import React from "react";

export default function BrandLogo({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" fill="rgba(255,255,255,0.18)" />
      <path
        d="M8 19C8 24.523 12.477 29 18 29C23.523 29 28 24.523 28 19H8Z"
        fill="currentColor"
      />
      <path
        d="M18 7C14.5 9.5 14 13 18 15.5C22 13 21.5 9.5 18 7Z"
        fill="currentColor"
        fillOpacity="0.9"
      />
    </svg>
  );
}
