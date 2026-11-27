export const LibraryIcon = ({ size = 20, className = "", color = "currentColor", ...props }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="1.85"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
    {...props}
  >
    <path d="M4 5a1.5 1.5 0 0 1 1.5-1.5h3v17h-3A1.5 1.5 0 0 1 4 19V5Z" />
    <path d="M4 8h4.5" />
    <g data-part="book-mid">
      <rect x="8.5" y="3.5" width="4.5" height="17" />
      <path d="M8.5 8h4.5" />
      <path d="M8.5 16h4.5" />
    </g>
    <g data-part="book-tilt">
      <path d="M13 4.5 17.6 3.4 21.3 19.4 16.7 20.5 Z" />
      <path d="m14 9 4.5-1" />
    </g>
  </svg>
);

export default LibraryIcon;
