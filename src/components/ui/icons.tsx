import type { SVGProps } from "react";

export type IconProps = SVGProps<SVGSVGElement> & {
  className?: string;
};

const defaultProps = {
  "aria-hidden": true,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function PencilIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
      <path d="m15 5 4 4" />
    </svg>
  );
}

export function ZapIcon({ className, width, height, ...props }: IconProps) {
  const fallbackClassName = !width && !height && !className ? "h-4 w-4" : className;
  return (
    <svg
      {...defaultProps}
      width={width}
      height={height}
      className={fallbackClassName}
      {...props}
    >
      <path d="M4 14L14 3V10H20L10 21V14H4Z" />
    </svg>
  );
}

export function TrophyIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M7 2h10v6a5 5 0 0 1-10 0Z"/>
      <path d="M7 4H3v1a4 4 0 0 0 4.4 4"/>
      <path d="M17 4h4v1a4 4 0 0 1-4.4 4"/>
      <path d="M12 13v4"/>
      <rect x="7" y="17" width="10" height="5" rx="1"/>
    </svg>
    

    
  );
}

export function LockIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

export function GearIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function GlobeIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" />
      <path d="M2 12h20" />
    </svg>
  );
}

export function SearchIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

export function UserPlusIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <line x1="19" x2="19" y1="8" y2="14" />
      <line x1="22" x2="16" y1="11" y2="11" />
    </svg>
  );
}

export function UserIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

export function UsersIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function HandshakeIcon({ className, width, height, ...props }: IconProps) {
  const fallbackClassName = !width && !height && !className ? "h-4 w-4" : className;
  return (
    <svg
      {...defaultProps}
      width={width}
      height={height}
      className={fallbackClassName}
      {...props}
    >
      <path
        fill="currentColor"
        stroke="none"
        d="M11.87505 20.5004c0.08335 0 0.1792 -0.02085 0.2875 -0.0625 0.10835 -0.0417 0.19585 -0.09585 0.2625 -0.1625l8.425 -8.45c0.2167 -0.2167 0.3792 -0.4625 0.4875 -0.7375 0.10835 -0.275 0.1625 -0.5542 0.1625 -0.8375 0 -0.28335 -0.05415 -0.5667 -0.1625 -0.85 -0.1083 -0.28335 -0.2708 -0.53335 -0.4875 -0.75l-4.5 -4.50001c-0.21665 -0.216665 -0.46665 -0.379165 -0.75 -0.4875 -0.2833 -0.108335 -0.56665 -0.1625 -0.85 -0.1625 -0.2833 0 -0.5625 0.054165 -0.8375 0.1625 -0.275 0.108335 -0.5208 0.270835 -0.7375 0.4875l-0.45 0.45 2.025 2.05001c0.2167 0.2333 0.40835 0.50415 0.575 0.8125 0.1667 0.3083 0.25 0.6458 0.25 1.0125 0 0.6333 -0.2458 1.19165 -0.7375 1.675 -0.49165 0.4833 -1.05415 0.725 -1.6875 0.725 -0.41665 0 -0.7625 -0.0625 -1.0375 -0.1875 -0.275 -0.125 -0.52915 -0.3042 -0.7625 -0.5375l-1.825 -1.825 -4.525 4.525c-0.08332 0.0833 -0.14165 0.1708 -0.174985 0.2625 -0.033335 0.09165 -0.05 0.1875 -0.05 0.2875 0 0.21665 0.070835 0.3958 0.2125 0.5375 0.141685 0.14165 0.320835 0.2125 0.537485 0.2125 0.1 0 0.19585 -0.025 0.2875 -0.075 0.0917 -0.05 0.17085 -0.10835 0.2375 -0.175l2.925 -2.925c0.15 -0.15 0.325 -0.225 0.525 -0.225s0.375 0.075 0.525 0.225c0.15 0.15 0.225 0.325 0.225 0.525s-0.075 0.375 -0.225 0.525l-2.9 2.9c-0.0833 0.0833 -0.14165 0.175 -0.175 0.275 -0.0333 0.1 -0.05 0.2 -0.05 0.3 0 0.2 0.075 0.375 0.225 0.525 0.15 0.15 0.325 0.225 0.525 0.225 0.1 0 0.19585 -0.02085 0.2875 -0.0625 0.0917 -0.0417 0.17085 -0.09585 0.2375 -0.1625l2.925 -2.925c0.15 -0.15 0.325 -0.225 0.525 -0.225s0.375 0.075 0.525 0.225c0.15 0.15 0.225 0.325 0.225 0.525s-0.075 0.375 -0.225 0.525l-2.9 2.9c-0.06665 0.06665 -0.1208 0.15415 -0.1625 0.2625 -0.04165 0.1083 -0.0625 0.2125 -0.0625 0.3125 0 0.2 0.075 0.375 0.225 0.525 0.15 0.15 0.325 0.225 0.525 0.225 0.1 0 0.1917 -0.0167 0.275 -0.05 0.08335 -0.03335 0.1667 -0.0917 0.25 -0.175l2.925 -2.925c0.15 -0.15 0.325 -0.225 0.525 -0.225s0.375 0.075 0.525 0.225c0.15 0.15 0.225 0.325 0.225 0.525s-0.075 0.375 -0.225 0.525l-2.925 2.925c-0.0833 0.0833 -0.14165 0.175 -0.175 0.275 -0.0333 0.1 -0.05 0.19165 -0.05 0.275 0 0.2333 0.0667 0.41665 0.2 0.55 0.13335 0.1333 0.3167 0.2 0.55 0.2Zm0 1.5c-0.55 0 -1.04165 -0.2042 -1.475 -0.6125 -0.4333 -0.40835 -0.69165 -0.9125 -0.775 -1.5125 -0.56665 -0.08335 -1.04165 -0.3167 -1.425 -0.7 -0.3833 -0.38335 -0.61665 -0.85835 -0.7 -1.425 -0.56665 -0.08335 -1.0375 -0.32085 -1.4125 -0.7125 -0.375 -0.3917 -0.60415 -0.8625 -0.6875 -1.4125 -0.61665 -0.08335 -1.124985 -0.33335 -1.524985 -0.75 -0.4 -0.4167 -0.6 -0.9167 -0.6 -1.5 0 -0.28335 0.054165 -0.5667 0.1625 -0.85 0.108335 -0.28335 0.270835 -0.53335 0.4875 -0.75l4.549985 -4.55c0.28335 -0.28335 0.63335 -0.425 1.05 -0.425 0.4167 0 0.7667 0.14165 1.05 0.425l1.7 1.7c0.13335 0.1333 0.2792 0.2375 0.4375 0.3125 0.15835 0.075 0.3125 0.1125 0.4625 0.1125 0.2167 0 0.42085 -0.09585 0.6125 -0.2875 0.1917 -0.1917 0.2875 -0.39585 0.2875 -0.6125 0 -0.1 -0.02915 -0.2125 -0.0875 -0.3375 -0.0583 -0.125 -0.15415 -0.2542 -0.2875 -0.3875l-3.575 -3.57501c-0.21665 -0.216665 -0.46665 -0.379165 -0.75 -0.4875 -0.2833 -0.108335 -0.56665 -0.1625 -0.85 -0.1625 -0.2833 0 -0.5625 0.054165 -0.8375 0.1625 -0.275 0.108335 -0.5208 0.270835 -0.7375 0.4875L3.150065 7.9504c-0.333335 0.3333 -0.5375 0.7375 -0.6125 1.2125 -0.075 0.475 -0.020835 0.92915 0.1625 1.3625 0.083335 0.1833 0.083335 0.3708 0 0.5625 -0.083335 0.19165 -0.216665 0.32915 -0.4 0.4125 -0.183335 0.0833 -0.375 0.0833 -0.575 0 -0.2 -0.08335 -0.341665 -0.2167 -0.425 -0.4 -0.283335 -0.75 -0.366665 -1.49585 -0.25 -2.2375 0.116665 -0.7417 0.466665 -1.4042 1.05 -1.9875l3.774985 -3.77501c0.3667 -0.366665 0.78335 -0.6375 1.25 -0.8125 0.4667 -0.175 0.9417 -0.2625 1.425 -0.2625 0.48335 0 0.9542 0.0875 1.4125 0.2625 0.45835 0.175 0.87085 0.445835 1.2375 0.8125l0.45 0.45 0.45 -0.45c0.3667 -0.366665 0.78335 -0.6375 1.25 -0.8125 0.4667 -0.175 0.9417 -0.2625 1.425 -0.2625 0.48335 0 0.9542 0.0875 1.4125 0.2625 0.45835 0.175 0.87085 0.445835 1.2375 0.8125l4.475 4.47501c0.3667 0.36665 0.6417 0.7833 0.825 1.25 0.18335 0.46665 0.275 0.94165 0.275 1.425 0 0.4833 -0.09165 0.95415 -0.275 1.4125 -0.1833 0.4583 -0.4583 0.8708 -0.825 1.2375l-8.425 8.425c-0.21665 0.21665 -0.4625 0.3833 -0.7375 0.5 -0.275 0.11665 -0.5625 0.175 -0.8625 0.175Z"
      />
    </svg>
  );
}

export function SmartphoneIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <rect width="14" height="20" x="5" y="2" rx="2" ry="2" />
      <path d="M12 18h.01" />
    </svg>
  );
}

export function AlertTriangleIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <line x1="12" x2="12" y1="9" y2="13" />
      <line x1="12" x2="12.01" y1="17" y2="17" />
    </svg>
  );
}

export function InfoIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}

export function TargetIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

export function TargetBullseyeIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <circle cx="10.5" cy="13.5" r="8.5" />
      <circle cx="10.5" cy="13.5" r="4.5" />
      <circle cx="10.5" cy="13.5" r="1.25" fill="currentColor" />
      <path d="M21 3 10.5 13.5" />
      <path d="M18 2.5V6h3.5" />
    </svg>
  );
}

export function ShuffleIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.6-8.6c.8-1.1 2-1.7 3.3-1.7H22" />
      <path d="m18 2 4 4-4 4" />
      <path d="M2 6h1.4c1.3 0 2.5.6 3.3 1.7l6.6 8.6c.8 1.1 2 1.7 3.3 1.7H22" />
      <path d="m18 14 4 4-4 4" />
    </svg>
  );
}

export function ArrowDownToLineIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M12 17V3" />
      <path d="m6 11 6 6 6-6" />
      <path d="M19 21H5" />
    </svg>
  );
}

export function XIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

export function MailIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  );
}

export function MailWarningIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M22 10.5V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h12.5" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
      <path d="M20 14v4" />
      <path d="M20 22v.01" />
    </svg>
  );
}

export function CheckIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function CopyIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </svg>
  );
}

export function ChevronDownIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function ChevronLeftIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

export function ChevronRightIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

export function CalendarIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
      <line x1="16" x2="16" y1="2" y2="6" />
      <line x1="8" x2="8" y1="2" y2="6" />
      <line x1="3" x2="21" y1="10" y2="10" />
    </svg>
  );
}


export function ArrowRightIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}



export function PickleballIcon({ className = "h-6 w-6", ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false" {...props}>
      <circle cx="12" cy="12" r="10" fill="var(--neo-lime)" stroke="currentColor" strokeWidth="2" />
      <g fill="currentColor">
        <circle cx="9" cy="7" r="1.4" />
        <circle cx="16" cy="9" r="1.4" />
        <circle cx="11" cy="12" r="1.4" />
        <circle cx="7" cy="16" r="1.4" />
        <circle cx="15" cy="17" r="1.4" />
      </g>
    </svg>
  );
}

export function PinIcon({ className = "h-4 w-4", filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <svg
      {...defaultProps}
      fill={filled ? "currentColor" : "none"}
      className={className}
      {...props}
    >
      <g transform="rotate(45 12 12)">
        <line x1="12" y1="17" x2="12" y2="22" />
        <path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a1 1 0 0 0 0-2H8a1 1 0 0 0 0 2h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z" />
      </g>
    </svg>
  );
}

export function CrownIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14" />
    </svg>
  );
}

export function StarIcon({ className = "h-4 w-4", filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <svg
      {...defaultProps}
      fill={filled ? "currentColor" : "none"}
      className={className}
      {...props}
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

export function SwordsIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5" />
      <line x1="13" x2="19" y1="19" y2="13" />
      <line x1="16" x2="20" y1="16" y2="20" />
      <line x1="19" x2="21" y1="21" y2="19" />
      <polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5" />
      <line x1="5" x2="9" y1="14" y2="18" />
      <line x1="7" x2="4" y1="17" y2="20" />
      <line x1="3" x2="5" y1="19" y2="21" />
    </svg>
  );
}

export function RotateCwIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
      <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
      <path d="M16 16h5v5" />
    </svg>
  );
}

export function ArrowLeftRightIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="m16 3 4 4-4 4" />
      <path d="M20 7H4" />
      <path d="m8 21-4-4 4-4" />
      <path d="M4 17h16" />
    </svg>
  );
}

export function PinOffIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M12 17v5" />
      <path d="M15 9.34V6h1a1 1 0 0 0 0-2H7.89" />
      <path d="m2 2 20 20" />
      <path d="M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V17h12" />
    </svg>
  );
}

export function UserRoundIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <circle cx="12" cy="8" r="5" />
      <path d="M20 21a8 8 0 0 0-16 0" />
    </svg>
  );
}

export function ShieldMinusIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="M9 12h6" />
    </svg>
  );
}

export function ShieldPlusIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="M9 12h6" />
      <path d="M12 9v6" />
    </svg>
  );
}

export function Trash2Icon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M3 6h18" />
      <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
      <line x1="10" x2="10" y1="11" y2="17" />
      <line x1="14" x2="14" y1="11" y2="17" />
    </svg>
  );
}

export function LinkIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

export function RotateCcwIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  );
}

export function LogOutIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" x2="9" y1="12" y2="12" />
    </svg>
  );
}

export function ImportIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
      <polyline points="10 17 15 12 10 7" />
      <line x1="15" x2="3" y1="12" y2="12" />
    </svg>
  );
}

export function HomeIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  );
}

export function EyeIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function EyeOffIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
      <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
      <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
      <line x1="2" x2="22" y1="2" y2="22" />
    </svg>
  );
}

export function AlertCircleSolidIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <path
        fillRule="evenodd"
        d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-8-5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-1.5 0v-4.5A.75.75 0 0 1 10 5Zm0 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export function FilterIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
    </svg>
  );
}

export function PaddleIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <g transform="rotate(45 12 12)">
        <rect x="6.5" y="1.5" width="11" height="14.5" rx="4.5"/>
        <path d="M10.25 16v5.5a1 1 0 0 0 1 1h1.5a1 1 0 0 0 1-1V16"/>
      </g>
    </svg>
  );
}

export function ExternalLinkIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </svg>
  );
}

export function ArrowUpRightIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M7 17 17 7" />
      <path d="M7 7h10v10" />
    </svg>
  );
}

export function PauseIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M8 5v14" />
      <path d="M16 5v14" />
    </svg>
  );
}

export function PlusIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

export function PlayIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M7 4.5v15l12-7.5Z" fill="currentColor" />
    </svg>
  );
}

export function ShareIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  );
}

export function MapPinIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

export function SunIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2" />
      <path d="M12 20v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="m17.66 17.66 1.41 1.41" />
      <path d="M2 12h2" />
      <path d="M20 12h2" />
      <path d="m6.34 17.66-1.41 1.41" />
      <path d="m19.07 4.93-1.41 1.41" />
    </svg>
  );
}

export function CloudSunIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M12 2v2" />
      <path d="m4.93 4.93 1.41 1.41" />
      <path d="M20 12h2" />
      <path d="m19.07 4.93-1.41 1.41" />
      <path d="M15.947 12.65a4 4 0 0 0-5.925-4.128" />
      <path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z" />
    </svg>
  );
}

export function CloudIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
    </svg>
  );
}

export function CloudRainIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
      <path d="M16 14v6" />
      <path d="M8 14v6" />
      <path d="M12 16v6" />
    </svg>
  );
}

export function CloudLightningIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973" />
      <path d="m13 12-3 5h4l-3 5" />
    </svg>
  );
}

export function CloudSnowIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
      <path d="M8 15h.01" />
      <path d="M8 19h.01" />
      <path d="M12 17h.01" />
      <path d="M12 21h.01" />
      <path d="M16 15h.01" />
      <path d="M16 19h.01" />
    </svg>
  );
}

export function BellIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

export function BellOffIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg {...defaultProps} className={className} {...props}>
      <path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5" />
      <path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      <path d="m2 2 20 20" />
    </svg>
  );
}

export function FlameIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M15.3588 21.751C17.3819 21.1215 20 19.2545 20 15C20 10.3781 14.9439 5.41391 11.5727 2.84585C11.0161 2.42181 10.2157 2.72714 9.95605 3.37694C8.31029 7.49484 4 11.8536 4 15C4 18.1069 6.24558 20.3088 8.08142 21.3715" />
      <path
        opacity="0.55"
        d="M15.3588 21.751C14.9274 21.8852 14.6438 21.3823 14.9019 21.0114C15.7823 19.7462 16.8001 17.8163 16.8001 16.0004C16.8001 14.0498 15.156 11.7469 13.8722 10.3265C13.5787 10.0018 13.0667 10.2167 13.0507 10.6541C12.9977 12.1033 12.769 14.0422 11.7829 15.5618C11.6242 15.8064 11.2872 15.8266 11.1064 15.5979C10.7983 15.2083 10.4901 14.7269 10.182 14.3466C10.0161 14.1418 9.71611 14.139 9.52467 14.3202C8.77832 15.0269 7.7334 16.129 7.7334 17.5004C7.7334 18.4897 8.20479 19.7206 8.69077 20.674C8.91147 21.107 8.50204 21.615 8.08142 21.3715"
      />
    </svg>
  );
}
