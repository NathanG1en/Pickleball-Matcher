import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import type { CourtWeatherForecast } from "@relly/api-client";
import { formatRelativePollDate } from "@relly/core/polls/format";
import { borders, colors, radii, typography } from "@relly/design-tokens";
import {
  CalendarIcon,
  CloudIcon,
  CloudLightningIcon,
  CloudRainIcon,
  CloudSnowIcon,
  CloudSunIcon,
  RellyText,
  SunIcon,
} from "@/components/ui";
import Svg, { Circle, Line, Rect } from "react-native-svg";

export function formatPollTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function formatPollRelativeDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return formatRelativePollDate(d);
}

export function formatPollDateCommaTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const day = formatRelativePollDate(d);
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${day}, ${time}`;
}

export function formatLocalInputPreview(localDateTime: string): string {
  const d = new Date(localDateTime);
  if (Number.isNaN(d.getTime())) return localDateTime || "Pick date & time";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const yyyy = d.getFullYear();
  const h = d.getHours();
  const ampm = h >= 12 ? "PM" : "AM";
  const hr12 = String(h % 12 || 12).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${mm}/${dd}/${yyyy}, ${hr12}:${min} ${ampm}`;
}

export function shiftLocalDateTime(localDateTime: string, minutesDelta: number): string {
  const base = new Date(localDateTime);
  const d = Number.isNaN(base.getTime()) ? new Date() : new Date(base.getTime() + minutesDelta * 60_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function buildPresetLocalDateTime(daysFromToday: number, hour: number, minute: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  d.setHours(hour, minute, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function WeatherConditionIcon({ condition }: { readonly condition: CourtWeatherForecast["condition"] }) {
  switch (condition) {
    case "clear":
      return <SunIcon size={14} color={colors.ink} />;
    case "partly_cloudy":
      return <CloudSunIcon size={14} color={colors.ink} />;
    case "cloudy":
    case "fog":
      return <CloudIcon size={14} color={colors.ink} />;
    case "rain":
      return <CloudRainIcon size={14} color={colors.ink} />;
    case "storm":
      return <CloudLightningIcon size={14} color={colors.ink} />;
    case "snow":
      return <CloudSnowIcon size={14} color={colors.ink} />;
  }
}

export function WeatherPill({ forecast }: { readonly forecast: CourtWeatherForecast }) {
  return (
    <View style={styles.weatherPill}>
      <View style={styles.weatherTemp}>
        <WeatherConditionIcon condition={forecast.condition} />
        <RellyText variant="mono" style={styles.weatherTempText}>
          {forecast.tempF}°
        </RellyText>
      </View>
      <RellyText variant="bold" style={styles.weatherMeta}>
        {forecast.precipProbability}% rain
      </RellyText>
      <RellyText variant="bold" style={styles.weatherMeta}>
        {forecast.windMph} mph
      </RellyText>
    </View>
  );
}

const SPOTS = [
  [13, 8],
  [13, 20],
  [43, 8],
  [43, 20],
] as const;

export function courtFillText(count: number): string {
  const open = (4 - (count % 4)) % 4;
  const full = Math.floor(count / 4);
  if (open === 0) return full === 1 ? "Full court" : `${full} full courts`;
  if (full === 0) return `${open} more for doubles`;
  return `${open} more for ${full + 1} courts`;
}

export function CourtFill({ count }: { readonly count: number }) {
  if (count < 1) return null;
  const total = Math.ceil(count / 4);
  const firstCourt = Math.max(0, total - 3);
  const courts = Array.from({ length: total - firstCourt }, (_, i) => firstCourt + i);

  return (
    <View style={styles.courtFillRow}>
      <View style={styles.miniCourtsWrap}>
        {courts.map((court) => (
          <Svg key={court} width={56} height={28} viewBox="0 0 56 28">
            <Rect
              x={1}
              y={1}
              width={54}
              height={26}
              rx={5}
              fill={colors.surface}
              stroke={colors.ink}
              strokeWidth={1.6}
            />
            <Line x1={28} y1={1} x2={28} y2={27} stroke={colors.ink} strokeWidth={1.4} />
            {SPOTS.map(([x, y], spotIdx) => {
              const filled = court * 4 + spotIdx < count;
              return (
                <Circle
                  key={spotIdx}
                  cx={x}
                  cy={y}
                  r={3.8}
                  fill={filled ? colors.accent : colors.white}
                  stroke={colors.ink}
                  strokeWidth={1.3}
                />
              );
            })}
          </Svg>
        ))}
      </View>
      <RellyText variant="bold" style={styles.courtFillText}>
        {courtFillText(count)}
      </RellyText>
    </View>
  );
}

/**
 * Compact formatted datetime box (`01/03/2027, 06:30 PM [📅]`) matching web's native datetime input;
 * tapping expands the preset chips, step buttons, and raw editable input.
 */
export function PollDateTimeField({
  label,
  value,
  onChange,
  presets,
}: {
  readonly label?: string;
  readonly value: string;
  readonly onChange: (next: string) => void;
  readonly presets?: readonly { readonly label: string; readonly value: string }[];
}) {
  const [editing, setEditing] = useState(false);

  return (
    <View style={styles.dateFieldGroup}>
      {label ? (
        <RellyText variant="extrabold" style={styles.dateFieldLabel}>
          {label}
        </RellyText>
      ) : null}
      <Pressable onPress={() => setEditing((v) => !v)} accessibilityRole="button">
        <View style={styles.dateBox}>
          <RellyText variant="extrabold" style={styles.dateFormattedVal} numberOfLines={1}>
            {formatLocalInputPreview(value)}
          </RellyText>
          <CalendarIcon size={17} color={colors.ink} />
        </View>
      </Pressable>
      {editing ? (
        <View style={styles.dateEditor}>
          <View style={styles.dateEditBox}>
            <TextInput
              value={value}
              onChangeText={onChange}
              placeholder="YYYY-MM-DDTHH:MM"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.dateTextInput}
            />
          </View>
          <View style={styles.quickShiftRow}>
            {(presets ?? []).map((preset) => (
              <Pressable key={preset.label} onPress={() => onChange(preset.value)}>
                <View style={styles.shiftChip}>
                  <RellyText variant="bold" style={styles.shiftText}>
                    {preset.label}
                  </RellyText>
                </View>
              </Pressable>
            ))}
            <Pressable onPress={() => onChange(shiftLocalDateTime(value, -30))}>
              <View style={styles.shiftChip}>
                <RellyText variant="bold" style={styles.shiftText}>
                  −30m
                </RellyText>
              </View>
            </Pressable>
            <Pressable onPress={() => onChange(shiftLocalDateTime(value, 30))}>
              <View style={styles.shiftChip}>
                <RellyText variant="bold" style={styles.shiftText}>
                  +30m
                </RellyText>
              </View>
            </Pressable>
            <Pressable onPress={() => onChange(shiftLocalDateTime(value, 24 * 60))}>
              <View style={styles.shiftChip}>
                <RellyText variant="bold" style={styles.shiftText}>
                  +1d
                </RellyText>
              </View>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  weatherPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
    borderRadius: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.warning,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  weatherTemp: { flexDirection: "row", alignItems: "center", gap: 4 },
  weatherTempText: { fontSize: 12, color: colors.ink },
  weatherMeta: { fontSize: 12, color: colors.ink },
  courtFillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  miniCourtsWrap: { flexDirection: "row", gap: 4 },
  courtFillText: { fontSize: 12, color: colors.mutedStrong },
  dateFieldGroup: { gap: 6 },
  dateFieldLabel: { fontSize: 11, letterSpacing: 0.5, color: colors.ink },
  dateBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
  },
  dateFormattedVal: { flex: 1, fontSize: 15, color: colors.ink },
  dateEditor: { gap: 8 },
  dateEditBox: {
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    justifyContent: "center",
  },
  dateTextInput: {
    flex: 1,
    minHeight: 38,
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  quickShiftRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  shiftChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.control,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.canvas,
  },
  shiftText: { fontSize: 12, color: colors.ink },
});
