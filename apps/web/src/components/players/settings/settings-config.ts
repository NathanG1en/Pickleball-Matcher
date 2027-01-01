import type React from "react";
import { GlobeIcon, LockIcon, UsersIcon } from "@/components/ui/icons";
import type { ProfileVisibilityLevel, ProfileVisibilitySettings } from "@/lib/domain/types";

export const PORTION_CONFIGS: {
  key: keyof ProfileVisibilitySettings;
  label: string;
  optionDescriptions: Record<ProfileVisibilityLevel, string>;
}[] = [
  {
    key: "profile",
    label: "Profile Page",
    optionDescriptions: {
      everyone: "Anyone can search for your profile and view your profile page.",
      group_members: "Only athletes in your shared groups can view your profile page.",
      only_you: "Your profile is completely private and hidden from search.",
    },
  },
  {
    key: "activities",
    label: "Activities & Past Sessions",
    optionDescriptions: {
      everyone: "Anyone viewing your profile can see your past session and match history.",
      group_members: "Only athletes in your shared groups can see your past session history.",
      only_you: "Only you can see your past session and match history.",
    },
  },
  {
    key: "ratingStats",
    label: "Rating & Stats",
    optionDescriptions: {
      everyone: "Anyone can view your DUPR rating, skill tier, win/loss stats, and rating chart.",
      group_members: "Only athletes in your shared groups can view your rating and stats.",
      only_you: "Only you can view your rating and stats.",
    },
  },
  {
    key: "chemistry",
    label: "Chemistry Spotlight",
    optionDescriptions: {
      everyone: "Anyone can view your best partner synergy and chemistry scores.",
      group_members: "Only athletes in your shared groups can view your partner synergy scores.",
      only_you: "Only you can view your partner synergy scores.",
    },
  },
  {
    key: "groups",
    label: "Groups",
    optionDescriptions: {
      everyone: "Anyone can view the groups and clubs you have joined.",
      group_members: "Only athletes in your shared groups can view your joined groups.",
      only_you: "Only you can view your joined groups.",
    },
  },
];

export const VISIBILITY_LEVEL_OPTIONS: {
  value: ProfileVisibilityLevel;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: "everyone", label: "Everyone", icon: GlobeIcon },
  { value: "group_members", label: "Group Members", icon: UsersIcon },
  { value: "only_you", label: "Only You", icon: LockIcon },
];

export function validateEmailFormat(val: string): { isValid: boolean; message: string | null } {
  const trimmed = val.trim();
  if (!trimmed) {
    return { isValid: false, message: "Email address is required." };
  }
  if (!trimmed.includes("@")) {
    return { isValid: false, message: "Double-check the spelling: missing '@' symbol." };
  }
  const atIndex = trimmed.lastIndexOf("@");
  const localPart = trimmed.slice(0, atIndex);
  const domainPart = trimmed.slice(atIndex + 1);

  if (!localPart) {
    return { isValid: false, message: "Please enter an email username before the '@'." };
  }
  if (!domainPart || !domainPart.includes(".")) {
    return { isValid: false, message: "Double-check the spelling and try again." };
  }
  const domainParts = domainPart.split(".");
  const tld = domainParts[domainParts.length - 1];
  if (!tld || tld.length < 2) {
    return { isValid: false, message: "Double-check the spelling and try again." };
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(trimmed)) {
    return { isValid: false, message: "Double-check the spelling and try again." };
  }
  return { isValid: true, message: null };
}
