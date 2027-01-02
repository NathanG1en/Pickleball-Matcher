import { useEffect, useRef, useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";

import type { CourtWeatherForecast, SavedCourt } from "@relly/api-client";
import { buildExternalMapUrl, type PlaceSuggestion } from "@relly/core/polls/location";
import { borders, colors, radii, typography } from "@relly/design-tokens";
import { MapPinIcon, RellyText, XIcon } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { WeatherPill } from "./poll-widgets";

export interface CourtLocationValue {
  readonly courtName: string;
  readonly address: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
}

/**
 * Mobile court search input with debounced `/api/v1/places` autocomplete,
 * group saved-court suggestions, selected address display, and inline weather pill.
 */
export function CourtLocationField({
  value,
  onChange,
  savedCourts = [],
  placeholder = "Search court, park, or address...",
  forecast = null,
}: {
  readonly value: CourtLocationValue;
  readonly onChange: (next: CourtLocationValue) => void;
  readonly savedCourts?: readonly SavedCourt[];
  readonly placeholder?: string;
  readonly forecast?: CourtWeatherForecast | null;
}) {
  const { api } = useAuth();
  const [focused, setFocused] = useState(false);
  const [remoteResults, setRemoteResults] = useState<readonly PlaceSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const trimmed = value.courtName.trim();

  useEffect(() => {
    if (!focused || trimmed.length < 2) {
      return;
    }

    const timer = setTimeout(() => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setSearching(true);
      api.places
        .search(trimmed, null, ctrl.signal)
        .then((res) => {
          if (!ctrl.signal.aborted) {
            setRemoteResults(res.suggestions);
            setSearching(false);
          }
        })
        .catch(() => {
          if (!ctrl.signal.aborted) {
            setRemoteResults([]);
            setSearching(false);
          }
        });
    }, 280);

    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [api.places, focused, trimmed]);

  const lower = trimmed.toLowerCase();
  const matchingSaved = savedCourts.filter(
    (c) => !lower || c.courtName.toLowerCase().includes(lower),
  );
  const visibleRemoteResults = focused && trimmed.length >= 2 ? remoteResults : [];
  const isSearching = focused && trimmed.length >= 2 && searching;

  const showDropdown =
    focused && (matchingSaved.length > 0 || visibleRemoteResults.length > 0 || isSearching);

  const hasResolvedAddress = Boolean(value.courtName.trim() && value.address);
  const mapUrl = hasResolvedAddress
    ? buildExternalMapUrl({
        courtName: value.courtName,
        address: value.address,
        latitude: value.latitude,
        longitude: value.longitude,
        preferAppleMaps: Platform.OS === "ios",
      })
    : null;

  return (
    <View style={styles.wrap}>
      {hasResolvedAddress && !focused ? (
        <View style={styles.selectedCard}>
          <MapPinIcon size={16} color={colors.ink} />
          <View style={styles.flex}>
            <RellyText variant="extrabold" style={styles.selectedTitle} numberOfLines={1}>
              {value.courtName}
            </RellyText>
            <RellyText variant="body" style={styles.selectedAddr} numberOfLines={2}>
              {value.address}
            </RellyText>
          </View>
          {mapUrl ? (
            <Pressable
              onPress={() => void Linking.openURL(mapUrl)}
              hitSlop={6}
              accessibilityRole="link"
            >
              <RellyText variant="extrabold" style={styles.openMapText}>
                Open Map
              </RellyText>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() =>
              onChange({ courtName: "", address: null, latitude: null, longitude: null })
            }
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Clear court"
          >
            <XIcon size={15} color={colors.ink} />
          </Pressable>
        </View>
      ) : (
        <View style={styles.inputBox}>
          <MapPinIcon size={16} color={colors.muted} />
          <TextInput
            value={value.courtName}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 180)}
            onChangeText={(text) =>
              onChange({
                courtName: text,
                address: null,
                latitude: null,
                longitude: null,
              })
            }
            placeholder={placeholder}
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
          {value.courtName.length > 0 ? (
            <Pressable
              onPress={() =>
                onChange({ courtName: "", address: null, latitude: null, longitude: null })
              }
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Clear court"
            >
              <XIcon size={15} color={colors.mutedStrong} />
            </Pressable>
          ) : null}
        </View>
      )}

      {forecast ? <WeatherPill forecast={forecast} /> : null}

      {showDropdown ? (
        <View style={styles.dropdown}>
          {matchingSaved.slice(0, 4).map((court) => (
            <Pressable
              key={`saved-${court.courtName}`}
              onPress={() => {
                onChange({
                  courtName: court.courtName,
                  address: court.address,
                  latitude: court.latitude,
                  longitude: court.longitude,
                });
                setFocused(false);
              }}
            >
              <View style={styles.suggestionRow}>
                <MapPinIcon size={14} color={colors.ink} />
                <View style={styles.flex}>
                  <RellyText variant="extrabold" style={styles.suggestionName} numberOfLines={1}>
                    {court.courtName}
                  </RellyText>
                  {court.address ? (
                    <RellyText variant="body" style={styles.suggestionAddr} numberOfLines={1}>
                      {court.address}
                    </RellyText>
                  ) : null}
                </View>
                <View style={styles.savedBadge}>
                  <RellyText variant="bold" style={styles.savedBadgeText}>
                    Saved
                  </RellyText>
                </View>
              </View>
            </Pressable>
          ))}

          {isSearching ? (
            <View style={styles.searchingRow}>
              <RellyText variant="bold" style={styles.suggestionAddr}>
                Searching places…
              </RellyText>
            </View>
          ) : null}

          {visibleRemoteResults.slice(0, 5).map((place) => (
            <Pressable
              key={place.id}
              onPress={() => {
                onChange({
                  courtName: place.name,
                  address: place.address || null,
                  latitude: place.latitude,
                  longitude: place.longitude,
                });
                setFocused(false);
              }}
            >
              <View style={[styles.suggestionRow, styles.rowBorder]}>
                <MapPinIcon size={14} color={colors.mutedStrong} />
                <View style={styles.flex}>
                  <RellyText variant="extrabold" style={styles.suggestionName} numberOfLines={1}>
                    {place.name}
                  </RellyText>
                  {place.address ? (
                    <RellyText variant="body" style={styles.suggestionAddr} numberOfLines={1}>
                      {place.address}
                    </RellyText>
                  ) : null}
                </View>
              </View>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  flex: { flex: 1 },
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    minHeight: 42,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  selectedCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  selectedTitle: { fontSize: 14, color: colors.ink },
  selectedAddr: { fontSize: 12, color: colors.mutedStrong, marginTop: 1 },
  openMapText: { fontSize: 12, color: colors.ink, textDecorationLine: "underline" },
  dropdown: {
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  suggestionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  searchingRow: { padding: 10, borderTopWidth: 1, borderTopColor: colors.divider },
  suggestionName: { fontSize: 13, color: colors.ink },
  suggestionAddr: { fontSize: 11, color: colors.mutedStrong },
  savedBadge: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.accentSoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  savedBadgeText: { fontSize: 10, color: colors.ink },
});
