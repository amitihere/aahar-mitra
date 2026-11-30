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
      <rect width="36" height="36" rx="10" fill="currentColor" fillOpacity="0.14" />
      <path
        d="M18 7C13.5 9.8 13.5 14 18 16.5C22.5 14 22.5 9.8 18 7Z"
        fill="currentColor"
      />
      <path
        d="M9 19.5C9 24.47 13.03 28.5 18 28.5C22.97 28.5 27 24.47 27 19.5H9Z"
        fill="currentColor"
        fillOpacity="0.9"
      />
    </svg>
  );
}
