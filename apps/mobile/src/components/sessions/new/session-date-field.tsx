import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { toLocalDateInputValue } from "@relly/core";
import { colors, radii, spacing, tones } from "@relly/design-tokens";
import { CalendarIcon, Dialog, PressBox, RellyText } from "@/components/ui";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

/** A `YYYY-MM-DD` day shown as `MM/DD/YYYY`, with a calendar that stops at today. */
export function SessionDateField({ value, onChange }: { readonly value: string; readonly onChange: (value: string) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [year, month, day] = value.split("-").map(Number) as [number, number, number];
  const [shown, setShown] = useState({ year, month });
  const today = toLocalDateInputValue();
  const first = new Date(shown.year, shown.month - 1, 1);
  const dayCount = new Date(shown.year, shown.month, 0).getDate();
  const move = (by: number) => {
    const next = new Date(shown.year, shown.month - 1 + by, 1);
    setShown({ year: next.getFullYear(), month: next.getMonth() + 1 });
  };
  const nextMonthStart = toLocalDateInputValue(new Date(shown.year, shown.month, 1));
  const pad = (number: number) => String(number).padStart(2, "0");

  return (
    <View style={styles.field}>
      <RellyText variant="bold" style={styles.label}>Session Date</RellyText>
      <PressBox
        offset={0}
        accessibilityLabel={`Session date, ${pad(month)}/${pad(day)}/${year}`}
        onPress={() => {
          setShown({ year, month });
          setIsOpen(true);
        }}
        style={styles.box}
      >
        <RellyText variant="bold" style={styles.value}>{pad(month)}/{pad(day)}/{year}</RellyText>
        <CalendarIcon size={16} color={colors.ink} />
      </PressBox>
      <Dialog visible={isOpen} onClose={() => setIsOpen(false)} title="Session Date">
        <View style={styles.monthRow}>
          <PressBox accessibilityLabel="Previous month" onPress={() => move(-1)} style={styles.step}>
            <RellyText variant="extrabold" style={styles.stepText}>‹</RellyText>
          </PressBox>
          <RellyText variant="extrabold" style={styles.month}>
            {first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
          </RellyText>
          <PressBox accessibilityLabel="Next month" disabled={nextMonthStart > today} onPress={() => move(1)} style={styles.step}>
            <RellyText variant="extrabold" style={styles.stepText}>›</RellyText>
          </PressBox>
        </View>
        <View style={styles.grid}>
          {WEEKDAYS.map((name, index) => (
            <View key={`name-${index}`} style={styles.cell}>
              <RellyText variant="bold" style={styles.weekday}>{name}</RellyText>
            </View>
          ))}
          {Array.from({ length: first.getDay() }, (_, index) => <View key={`blank-${index}`} style={styles.cell} />)}
          {Array.from({ length: dayCount }, (_, index) => {
            const date = toLocalDateInputValue(new Date(shown.year, shown.month - 1, index + 1));
            const disabled = date > today;
            const selected = date === value;
            return (
              <Pressable
                key={date}
                accessibilityRole="button"
                accessibilityLabel={date}
                accessibilityState={{ selected, disabled }}
                disabled={disabled}
                onPress={() => {
                  onChange(date);
                  setIsOpen(false);
                }}
                style={styles.cell}
              >
                <View style={[styles.day, selected && styles.daySelected]}>
                  <RellyText variant="bold" style={[styles.dayText, disabled && styles.dayDisabled]}>{index + 1}</RellyText>
                </View>
              </Pressable>
            );
          })}
        </View>
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 4 },
  label: { fontSize: 12, lineHeight: 16, color: tones.neutral700 },
  box: { minHeight: 44, justifyContent: "flex-start", gap: spacing.lg, borderColor: tones.neutral300, paddingHorizontal: 14 },
  value: { fontSize: 16, color: colors.ink },
  monthRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  month: { fontSize: 16, color: colors.ink },
  step: { width: 40, height: 40 },
  stepText: { fontSize: 20, lineHeight: 24, color: colors.ink },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: `${100 / 7}%`, height: 44, alignItems: "center", justifyContent: "center" },
  weekday: { fontSize: 12, color: colors.muted },
  day: { width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: radii.control },
  daySelected: { borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.accent },
  dayText: { fontSize: 15, color: colors.ink },
  dayDisabled: { color: tones.neutral400 },
});
