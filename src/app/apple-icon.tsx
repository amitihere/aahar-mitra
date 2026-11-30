import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "#145C43",
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg width="108" height="108" viewBox="0 0 36 36" fill="none">
          <rect x="3" y="3" width="30" height="30" rx="9" fill="#21865B" />
          <path d="M18 8V28" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M8 18H28" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
