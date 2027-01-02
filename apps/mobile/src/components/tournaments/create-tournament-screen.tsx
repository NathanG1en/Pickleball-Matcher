import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { borders, colors, radii } from "@relly/design-tokens";
import { AlertBanner, BackButton, Button, MobileScrollStatusPill, PageHeader, RellyText, Screen } from "@/components/ui";
import { shades } from "./styles";

/** The page around each step of `/tournaments/new`, with the step count and scroll header. */
export function CreateTournamentScreen({
  step,
  title,
  compactTitle,
  subtitle,
  onBack,
  error,
  footer,
  children,
}: {
  readonly step: 1 | 2;
  readonly title: string;
  readonly compactTitle: string;
  readonly subtitle?: string;
  readonly onBack: () => void;
  readonly error?: string | null;
  /** Stays below the page while it scrolls. */
  readonly footer?: ReactNode;
  readonly children: ReactNode;
}) {
  const heading = (
    <View>
      <RellyText variant="display" accessibilityRole="header" style={styles.title}>
        {title.toUpperCase()}
      </RellyText>
      {subtitle ? (
        <RellyText variant="bold" style={styles.subtitle}>
          {subtitle}
        </RellyText>
      ) : null}
    </View>
  );
  return (
    <View style={styles.page}>
      <Screen
        scrollHeader={{
          title: compactTitle,
          onBack,
          backLabel: step === 1 ? "Back to group" : "Change format",
          rightSlot: <MobileScrollStatusPill label={`${step}/2`} />,
        }}
      >
        <PageHeader style={styles.header}>
          <View style={styles.topBar}>
            {step === 1 ? (
              <BackButton label="Group" onPress={onBack} />
            ) : (
              <Button label="← Change Format" size="sm" variant="secondary" onPress={onBack} style={styles.change} />
            )}
            <View style={styles.stepPill}>
              <RellyText variant="bold" style={styles.stepText}>
                Step {step} of 2
              </RellyText>
            </View>
          </View>
          {step === 1 ? heading : null}
        </PageHeader>
        <View style={styles.content}>
          {step === 2 ? heading : null}
          {children}
          {error ? <AlertBanner message={error} /> : null}
        </View>
      </Screen>
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  header: { gap: 24 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  change: { paddingHorizontal: 12 },
  stepPill: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  stepText: { fontSize: 12, lineHeight: 16, color: colors.ink },
  content: { gap: 24, paddingTop: 8 },
  title: { fontSize: 30, lineHeight: 36, color: colors.ink },
  subtitle: { marginTop: 4, fontSize: 14, lineHeight: 20, color: shades.neutral700 },
});
