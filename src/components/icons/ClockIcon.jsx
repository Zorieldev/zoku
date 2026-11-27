export const ClockIcon = ({ size = 16, className = "", color = "currentColor", ...props }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
    {...props}
  >
    <circle cx="12" cy="12" r="10" />
    <line data-part="clock-hour" x1="12" y1="12" x2="16" y2="14" />
    <line data-part="clock-min" x1="12" y1="12" x2="12" y2="6" />
  </svg>
);

export default ClockIcon;
