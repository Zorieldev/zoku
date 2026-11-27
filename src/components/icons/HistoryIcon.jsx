export const HistoryIcon = ({ size = 20, className = "", color = "currentColor", ...props }) => (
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
    <g data-part="history-ring">
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </g>
    <path data-part="history-hand" d="M12 7v5l3 2" />
  </svg>
);

export default HistoryIcon;
