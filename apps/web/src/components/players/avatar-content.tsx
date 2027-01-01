import {
  CrownIcon,
  PaddleIcon,
  PickleballIcon,
  StarIcon,
  TargetIcon,
  TrophyIcon,
  UserRoundIcon,
  ZapIcon,
} from "@/components/ui/icons";
import { getAvatarInitials } from "@/lib/domain/avatar";

export interface AvatarContentProps {
  readonly name: string;
  readonly avatarIcon?: string | null;
  readonly iconClassName?: string;
  readonly fallbackText?: string;
}

export function AvatarContent({
  name,
  avatarIcon,
  iconClassName = "w-4 h-4 text-black",
  fallbackText,
}: AvatarContentProps) {
  switch (avatarIcon) {
    case "paddle":
      return <PaddleIcon className={iconClassName} />;
    case "pickleball":
      return <PickleballIcon className={iconClassName} />;
    case "trophy":
      return <TrophyIcon className={iconClassName} />;
    case "zap":
      return <ZapIcon className={iconClassName} />;
    case "star":
      return <StarIcon className={iconClassName} />;
    case "target":
      return <TargetIcon className={iconClassName} />;
    case "crown":
      return <CrownIcon className={iconClassName} />;
    case "initials":
    default: {
      const initials = getAvatarInitials(name);
      if (initials) {
        return <>{initials}</>;
      }
      if (fallbackText) {
        return <>{fallbackText}</>;
      }
      return <UserRoundIcon className={iconClassName} />;
    }
  }
}

