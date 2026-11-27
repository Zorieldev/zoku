export const EditNoteIcon = ({ size = 16, className = "", color = "currentColor", ...props }) => (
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
    <line x1="3" y1="6" x2="14" y2="6" />
    <line x1="3" y1="10" x2="11" y2="10" />
    <line x1="3" y1="14" x2="9" y2="14" />
    <path d="m13 19 6-6 3 3-6 6h-3v-3Z" />
  </svg>
);

export default EditNoteIcon;
