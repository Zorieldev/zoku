export const BarChartIcon = ({ size = 16, className = "", color = "currentColor", ...props }) => (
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
    <line data-part="bar-3" x1="18" y1="20" x2="18" y2="10" />
    <line data-part="bar-2" x1="12" y1="20" x2="12" y2="4" />
    <line data-part="bar-1" x1="6" y1="20" x2="6" y2="14" />
  </svg>
);

export default BarChartIcon;
