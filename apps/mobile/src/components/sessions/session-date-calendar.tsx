import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { borders, colors, radii } from "@relly/design-tokens";
import { toLocalDateInputValue } from "@relly/core";
import { ChevronRightIcon, RellyText } from "@/components/ui";
import { addMonths, calendarWeeks, monthOf } from "@/lib/calendar-month";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

/** Month calendar for a day up to today, in place of the browser's date field. */
export function SessionDateCalendar({
  value,
  onChange,
}: {
  /** Local `YYYY-MM-DD`. */
  readonly value: string;
  readonly onChange: (value: string) => void;
}) {
  const [shown, setShown] = useState(() => monthOf(value));
  const today = toLocalDateInputValue();
  const current = monthOf(today);
  const isCurrentMonth = shown.year === current.year && shown.month === current.month;

  return (
    <View style={styles.box}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" hitSlop={8} style={styles.arrow} onPress={() => setShown(addMonths(shown, -1))}>
          <View style={styles.flipped}>
            <ChevronRightIcon size={18} />
          </View>
        </Pressable>
        <RellyText variant="extrabold" style={styles.month}>
          {new Date(shown.year, shown.month, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </RellyText>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" accessibilityState={{ disabled: isCurrentMonth }} disabled={isCurrentMonth} hitSlop={8} style={styles.arrow} onPress={() => setShown(addMonths(shown, 1))}>
          <ChevronRightIcon size={18} color={isCurrentMonth ? colors.disabledBorder : colors.ink} />
        </Pressable>
      </View>
      <View style={styles.week}>
        {WEEKDAYS.map((day, index) => (
          <RellyText key={index} variant="bold" style={styles.weekday}>{day}</RellyText>
        ))}
      </View>
      {calendarWeeks(shown).map((week, index) => (
        <View key={index} style={styles.week}>
          {week.map((day, dayIndex) => {
            if (!day) return <View key={dayIndex} style={styles.cell} />;
            const selected = day.value === value;
            // Both are YYYY-MM-DD, so text order is date order.
            const future = day.value > today;
            return (
              <Pressable
                key={dayIndex}
                accessibilityRole="button"
                accessibilityLabel={day.value}
                accessibilityState={{ selected, disabled: future }}
                disabled={future}
                style={styles.cell}
                onPress={() => onChange(day.value)}
              >
                <View style={[styles.day, selected && styles.daySelected]}>
                  <RellyText variant={selected ? "extrabold" : "bold"} style={[styles.dayText, future && styles.dayFuture]}>
                    {day.day}
                  </RellyText>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    padding: 10,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: 4 },
  arrow: { padding: 8 },
  flipped: { transform: [{ rotate: "180deg" }] },
  month: { fontSize: 15, color: colors.ink },
  week: { flexDirection: "row" },
  weekday: { flex: 1, textAlign: "center", fontSize: 11, lineHeight: 20, color: colors.muted },
  cell: { flex: 1, height: 38, alignItems: "center", justifyContent: "center" },
  day: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    borderWidth: borders.default,
    borderColor: "transparent",
  },
  daySelected: { borderColor: colors.ink, backgroundColor: colors.accent },
  dayText: { fontSize: 14, color: colors.ink },
  dayFuture: { color: colors.disabledBorder },
});
