import type { ReactNode } from "react";
import Svg, { Circle, G, Line, Path, Polyline, Rect } from "react-native-svg";

import { colors } from "@relly/design-tokens";
import type { IconProps } from "@/components/ui/icons";

/** The icons only session screens use, drawn from the same paths as the PWA's. */

function Outline({
  size = 16,
  color = colors.ink,
  strokeWidth = 2,
  fill = "none",
  children,
}: IconProps & { readonly fill?: string; readonly children: ReactNode }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </Svg>
  );
}

export function GearIcon(props: IconProps) {
  return (
    <Outline {...props}>
      <Path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <Circle cx={12} cy={12} r={3} />
    </Outline>
  );
}

export function ShuffleIcon(props: IconProps) {
  return (
    <Outline {...props}>
      <Path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.6-8.6c.8-1.1 2-1.7 3.3-1.7H22" />
      <Path d="m18 2 4 4-4 4" />
      <Path d="M2 6h1.4c1.3 0 2.5.6 3.3 1.7l6.6 8.6c.8 1.1 2 1.7 3.3 1.7H22" />
      <Path d="m18 14 4 4-4 4" />
    </Outline>
  );
}

export function CrownIcon({ filled = false, ...props }: IconProps & { readonly filled?: boolean }) {
  return (
    <Outline {...props} fill={filled ? (props.color ?? colors.ink) : "none"}>
      <Path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14" />
    </Outline>
  );
}

export function UserPlusIcon(props: IconProps) {
  return (
    <Outline {...props}>
      <Path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <Circle cx={9} cy={7} r={4} />
      <Line x1={19} x2={19} y1={8} y2={14} />
      <Line x1={22} x2={16} y1={11} y2={11} />
    </Outline>
  );
}

export function PinIcon({ filled = false, ...props }: IconProps & { readonly filled?: boolean }) {
  return (
    <Outline {...props} fill={filled ? (props.color ?? colors.ink) : "none"}>
      <G transform="rotate(45 12 12)">
        <Line x1={12} y1={17} x2={12} y2={22} />
        <Path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a1 1 0 0 0 0-2H8a1 1 0 0 0 0 2h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z" />
      </G>
    </Outline>
  );
}

export function LinkIcon(props: IconProps) {
  return (
    <Outline {...props}>
      <Path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <Path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </Outline>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <Outline {...props}>
      <Path d="M12 17V3" />
      <Path d="m6 11 6 6 6-6" />
      <Path d="M19 21H5" />
    </Outline>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <Outline {...props}>
      <Rect width={14} height={14} x={8} y={8} rx={2} />
      <Path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </Outline>
  );
}

export function SwapIcon(props: IconProps) {
  return (
    <Outline {...props}>
      <Path d="m16 3 4 4-4 4" />
      <Path d="M20 7H4" />
      <Path d="m8 21-4-4 4-4" />
      <Path d="M4 17h16" />
    </Outline>
  );
}

export function UndoIcon(props: IconProps) {
  return (
    <Outline {...props}>
      <Path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <Path d="M3 3v5h5" />
    </Outline>
  );
}

export function LogOutIcon(props: IconProps) {
  return (
    <Outline {...props}>
      <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <Polyline points="16 17 21 12 16 7" />
      <Line x1={21} x2={9} y1={12} y2={12} />
    </Outline>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <Outline {...props}>
      <Path d="M3 6h18" />
      <Path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
      <Path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
      <Line x1={10} x2={10} y1={11} y2={17} />
      <Line x1={14} x2={14} y1={11} y2={17} />
    </Outline>
  );
}

export function AlertIcon(props: IconProps) {
  return (
    <Outline {...props}>
      <Path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <Line x1={12} x2={12} y1={9} y2={13} />
      <Line x1={12} x2={12.01} y1={17} y2={17} />
    </Outline>
  );
}

/** The app's lime ball. Pass `x` and `y` to place it inside another drawing. */
export function PickleballIcon({ size = 14, x, y }: { readonly size?: number; readonly x?: number; readonly y?: number }) {
  return (
    <Svg width={size} height={size} x={x} y={y} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={10} fill={colors.accent} stroke={colors.ink} strokeWidth={2} />
      <G fill={colors.ink}>
        <Circle cx={9} cy={7} r={1.4} />
        <Circle cx={16} cy={9} r={1.4} />
        <Circle cx={11} cy={12} r={1.4} />
        <Circle cx={7} cy={16} r={1.4} />
        <Circle cx={15} cy={17} r={1.4} />
      </G>
    </Svg>
  );
}
