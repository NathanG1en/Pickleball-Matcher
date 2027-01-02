import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { borders, colors, spacing } from "@relly/design-tokens";
import { BoltIcon, Button, Card, GroupsIcon, RellyText } from "@/components/ui";
import { SessionDateField } from "./session-date-field";

/** Step 1: paired rounds, or open play on a chosen day. */
export function FormatStep({
  date,
  onDateChange,
  startingOpenPlay,
  onMatchmaking,
  onOpenPlay,
}: {
  readonly date: string;
  readonly onDateChange: (date: string) => void;
  readonly startingOpenPlay: boolean;
  readonly onMatchmaking: () => void;
  readonly onOpenPlay: () => void;
}) {
  return (
    <>
      <FormatCard
        icon={<BoltIcon size={16} color={colors.ink} strokeWidth={2.4} />}
        iconColor={colors.accent}
        title="PREDETERMINED MATCHMAKING"
        description="Auto-paired rounds with fair sit-outs."
      >
        <Button label="Start Matchmaking →" variant="dark" disabled={startingOpenPlay} onPress={onMatchmaking} />
      </FormatCard>
      <FormatCard
        icon={<GroupsIcon size={16} color={colors.ink} strokeWidth={2.4} />}
        iconColor={colors.sky}
        title="OPEN PLAY"
        description="Pick your own teams and log games."
      >
        <SessionDateField value={date} onChange={onDateChange} />
        <Button label="Start Open Play →" variant="dark" loading={startingOpenPlay} onPress={onOpenPlay} />
      </FormatCard>
    </>
  );
}

function FormatCard({
  icon,
  iconColor,
  title,
  description,
  children,
}: {
  readonly icon: ReactNode;
  readonly iconColor: string;
  readonly title: string;
  readonly description: string;
  readonly children: ReactNode;
}) {
  return (
    <Card style={styles.card}>
      <View style={styles.titleRow}>
        <View style={[styles.icon, { backgroundColor: iconColor }]}>{icon}</View>
        <RellyText variant="display" style={styles.title}>{title}</RellyText>
      </View>
      <RellyText style={styles.description}>{description}</RellyText>
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  icon: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 8,
  },
  title: { flex: 1, fontSize: 18, lineHeight: 24, color: colors.ink },
  description: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
});
