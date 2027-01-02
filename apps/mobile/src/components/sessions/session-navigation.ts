import { useLocalSearchParams, useRouter } from "expo-router";

/** Where Back goes: the screen before this one, or the group when the session was opened by a link. */
export function useSessionBack(groupId: string) {
  const router = useRouter();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const fromProfile = from === "profile";
  return {
    label: fromProfile ? "Profile" : "Group",
    headerLabel: fromProfile ? "Back to profile" : "Back to group",
    goBack: () => {
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: "/g/[groupId]", params: { groupId } });
    },
  };
}
