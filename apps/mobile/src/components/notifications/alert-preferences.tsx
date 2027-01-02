import { useQuery } from "@tanstack/react-query";
import { Pressable, StyleSheet, View } from "react-native";

import type { PollAlertPreferences } from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { BellIcon, BellOffIcon, BottomSheet, Button, LockIcon, RellyText, Toggle } from "@/components/ui";
import { useAlertPreferences } from "@/hooks/use-alert-preferences";
import { useDeviceAlerts, type DeviceAlerts } from "@/hooks/use-device-alerts";
import { useAuth } from "@/lib/auth-context";

const ITEMS: readonly {
  readonly key: keyof PollAlertPreferences;
  readonly label: string;
  readonly description: string;
}[] = [
  { key: "notifyNewCourtProposals", label: "New courts", description: "When someone suggests a spot" },
  { key: "notifyPollVotes", label: "Votes", description: "Vote updates & changes" },
  { key: "notifyNewTimeProposals", label: "New times", description: "Alternate play time ideas" },
];

type AlertPreferences = ReturnType<typeof useAlertPreferences>;

function StatusDot({ on }: { readonly on: boolean }) {
  return <View className={on ? "bg-lime-600" : "bg-red-600"} style={styles.dot} />;
}

function AlertSwitches({ alerts }: { readonly alerts: AlertPreferences }) {
  return (
    <>
      <View>
        {ITEMS.map((item, index) => (
          <View key={item.key} style={[styles.row, index > 0 && styles.rowBorder]}>
            <View style={styles.flex}>
              <RellyText variant="extrabold" style={styles.label}>
                {item.label}
              </RellyText>
              <RellyText variant="body" style={styles.description}>
                {item.description}
              </RellyText>
            </View>
            <Toggle
              value={alerts.preferences[item.key]}
              disabled={alerts.busy}
              accessibilityLabel={item.label}
              onChange={() => alerts.toggle(item.key)}
            />
          </View>
        ))}
      </View>
      {alerts.error ? (
        <RellyText variant="bold" accessibilityRole="alert" style={styles.error}>
          {alerts.error}
        </RellyText>
      ) : null}
      <View style={styles.footer}>
        <LockIcon size={14} color={colors.muted} />
        <RellyText variant="body" style={styles.description}>
          Final court confirmations are always sent.
        </RellyText>
      </View>
    </>
  );
}

/** Shown in a group's or poll's sheet while alerts are off on this phone. */
function AlertsOffNotice({ device }: { readonly device: DeviceAlerts }) {
  return (
    <View style={styles.offCard}>
      <View style={styles.offRow}>
        <View style={[styles.bell, styles.bellSmall]}>
          <BellOffIcon size={16} color={colors.mutedStrong} />
        </View>
        <View style={styles.flex}>
          <View style={styles.inline}>
            <StatusDot on={false} />
            <RellyText variant="extrabold" style={styles.label}>
              Notifications are off on this device
            </RellyText>
          </View>
          <RellyText variant="body" style={styles.description}>
            Turn them on to receive poll updates and confirmations.
          </RellyText>
        </View>
      </View>
      {device.message ? (
        <RellyText variant="bold" accessibilityRole="alert" style={styles.error}>
          {device.message}
        </RellyText>
      ) : null}
      <Button label={device.enableLabel} loading={device.busy} onPress={device.enable} />
    </View>
  );
}

/** A group's or poll's switches, with a way back to the settings they follow when they have none. */
function ScopedAlertsSheet({
  visible,
  onClose,
  title,
  source,
  resetLabel,
  device,
  alerts,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly source: string;
  readonly resetLabel: string;
  readonly device: DeviceAlerts;
  readonly alerts: AlertPreferences;
}) {
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={device.enabled ? `On for this device · ${source}` : undefined}
      headerRight={
        device.enabled && alerts.hasOverride ? (
          <Pressable accessibilityRole="button" disabled={alerts.busy} hitSlop={10} onPress={alerts.reset}>
            <RellyText variant="extrabold" style={styles.reset}>
              {resetLabel}
            </RellyText>
          </Pressable>
        ) : undefined
      }
    >
      {device.enabled ? <AlertSwitches alerts={alerts} /> : <AlertsOffNotice device={device} />}
    </BottomSheet>
  );
}

/** One poll's alerts, opened from its `···` menu (`PollNotificationPreferencesCard` in the PWA). */
export function PollAlertsSheet({
  visible,
  onClose,
  groupId,
  pollId,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly groupId: string;
  readonly pollId: string;
}) {
  const { api } = useAuth();
  const groupQuery = useQuery({
    queryKey: ["group", groupId],
    queryFn: () => api.groups.get(groupId),
    enabled: visible,
  });
  const device = useDeviceAlerts();
  const alerts = useAlertPreferences({ groupId, pollId });
  const group = groupQuery.data?.group.name ?? "this group";
  const source = alerts.hasOverride
    ? `Custom for this poll (overrides ${group})`
    : alerts.source === "group"
      ? `Using ${group} settings`
      : "Using default alerts";

  return (
    <ScopedAlertsSheet
      visible={visible}
      onClose={onClose}
      title="THIS POLL'S ALERTS"
      source={source}
      resetLabel="Reset"
      device={device}
      alerts={alerts}
    />
  );
}

/** One group's alerts, opened from the bell on its Polls tab. */
export function GroupAlertsSheet({
  visible,
  onClose,
  groupId,
  groupName,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly groupId: string;
  readonly groupName: string;
}) {
  const device = useDeviceAlerts();
  const alerts = useAlertPreferences({ groupId });
  return (
    <ScopedAlertsSheet
      visible={visible}
      onClose={onClose}
      title={`${groupName.toUpperCase()} ALERTS`}
      source={alerts.hasOverride ? `Custom for ${groupName}` : "Using default alerts"}
      resetLabel="Use default"
      device={device}
      alerts={alerts}
    />
  );
}

/** Settings → Alerts: the switch for this phone, then the account's defaults. */
export function AlertSettings() {
  const device = useDeviceAlerts();
  const alerts = useAlertPreferences();
  const on = device.enabled;

  return (
    <View style={styles.settings}>
      <View className={on ? "bg-lime-50" : "bg-neutral-50"} style={styles.card}>
        <View style={styles.deviceRow}>
          <View style={[styles.bell, on && styles.bellOn]}>
            {on ? <BellIcon size={20} /> : <BellOffIcon size={20} color={colors.mutedStrong} />}
          </View>
          <View style={styles.flex}>
            <RellyText variant="display" style={styles.heading}>
              PUSH NOTIFICATIONS
            </RellyText>
            <View style={styles.inline}>
              <StatusDot on={on} />
              <RellyText variant="bold" style={styles.status}>
                {on ? "On for this device" : "Off on this device"}
              </RellyText>
            </View>
          </View>
          <Toggle
            size="lg"
            value={on}
            disabled={device.busy || !device.synced}
            accessibilityLabel="Push notifications on this device"
            onChange={on ? device.disable : device.enable}
          />
        </View>
        {device.message ? (
          <RellyText variant="bold" accessibilityRole="alert" style={styles.warning}>
            {device.message}
          </RellyText>
        ) : null}
      </View>

      <View className="bg-white" style={styles.card}>
        <RellyText variant="display" style={styles.heading}>
          DEFAULT ALERTS
        </RellyText>
        {on ? (
          <AlertSwitches alerts={alerts} />
        ) : (
          <RellyText variant="body" style={styles.description}>
            Turn on Push Notifications above to customize default alerts.
          </RellyText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  settings: { gap: spacing.lg },
  card: {
    gap: 12,
    padding: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.card,
  },
  deviceRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  bell: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.divider,
  },
  bellSmall: { width: 32, height: 32, borderRadius: 8 },
  bellOn: { backgroundColor: colors.accent },
  heading: { fontSize: 18, lineHeight: 22, color: colors.ink },
  inline: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 8, height: 8, borderRadius: radii.pill },
  status: { fontSize: 12, color: colors.mutedStrong },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  label: { fontSize: 14, lineHeight: 18, color: colors.ink },
  description: { fontSize: 12, lineHeight: 16, color: colors.muted },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  offCard: {
    gap: 12,
    padding: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.surface,
  },
  offRow: { flexDirection: "row", gap: 10 },
  warning: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.hostRow,
    fontSize: 12,
    color: colors.ink,
  },
  error: { fontSize: 12, color: colors.dangerText },
  reset: { fontSize: 12, color: colors.ink, textDecorationLine: "underline" },
});
