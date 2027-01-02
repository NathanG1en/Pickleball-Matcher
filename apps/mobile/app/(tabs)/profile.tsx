import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";

import { AVATAR_COLORS, getSkillTier, type PlayerGender } from "@relly/core";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import {
  ProfileActivityTab,
  ProfileInsightsTab,
} from "@/components/profile/profile-tabs-content";
import {
  BottomSheet,
  Button,
  Card,
  ChevronRightIcon,
  GlobeIcon,
  PlayerAvatar,
  RellyMascot,
  RellyText,
  Screen,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { registerForPushNotificationsAsync } from "@/lib/push-notifications";

const PROFILE_TABS = ["Overview", "Activity", "Insights", "Matchups"] as const;
const SETTINGS_TABS = ["Account", "Privacy", "Alerts"] as const;

/**
 * 1:1 match of `apps/web/src/app/players/(own)/page.tsx` (`docs/pages/profile.md`):
 * - Default white avatar with circular black-bordered pencil badge (opens Customize Avatar sheet)
 * - `Edit Profile` sheet (display name, gender)
 * - `···` Options sheet (Settings, Replay Tutorial, Log Out)
 * - 3-tab User Settings sheet (`Account` | `Privacy` | `Alerts`)
 * - All 4 tabs (`Overview`, `Activity`, `Insights`, `Matchups`) backed by real `/api/v1/profile` data
 */
export default function ProfileScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { account: authAccount, api, signOut, refreshAccount } = useAuth();
  const [activeTab, setActiveTab] = useState<(typeof PROFILE_TABS)[number]>("Overview");
  const [avatarSheetOpen, setAvatarSheetOpen] = useState(false);
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [menuSheetOpen, setMenuSheetOpen] = useState(false);
  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<(typeof SETTINGS_TABS)[number]>("Account");
  const [editName, setEditName] = useState("");
  const [editGender, setEditGender] = useState<PlayerGender>("male");
  const [editColor, setEditColor] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pushStatus, setPushStatus] = useState<string | null>(null);

  const profileQuery = useQuery({
    queryKey: ["profile"],
    queryFn: () => api.profile.get(),
  });

  const groupsQuery = useQuery({
    queryKey: ["groups"],
    queryFn: () => api.groups.list(),
  });

  const account = profileQuery.data?.account ?? authAccount;
  const stats = profileQuery.data?.stats ?? {
    sessionCount: 0,
    wins: 0,
    losses: 0,
    winRatePercent: 0,
  };
  const bestPartner = profileQuery.data?.bestPartner ?? null;
  const history = profileQuery.data?.history ?? [];
  const milestones = profileQuery.data?.ratingMilestones ?? {
    peakDupr: null,
    bestSessionGainDupr: null,
  };
  const matchups = profileQuery.data?.matchups ?? {
    topChemistryPartners: [],
    mostPlayedPartners: [],
    rivals: {},
  };

  const updateProfile = useMutation({
    mutationFn: (input: {
      name?: string;
      gender?: PlayerGender;
      avatarColor?: string | null;
      isPublic?: boolean;
    }) => api.profile.update(input),
    onSuccess: () => {
      void refreshAccount();
      void queryClient.invalidateQueries({ queryKey: ["profile"] });
      setEditSheetOpen(false);
      setAvatarSheetOpen(false);
    },
  });

  function openAvatarSheet() {
    if (!account) return;
    setEditColor(account.avatarColor);
    setAvatarSheetOpen(true);
  }

  function openEditSheet() {
    if (!account) return;
    setEditName(account.name);
    setEditGender(account.gender === "female" ? "female" : "male");
    setEditSheetOpen(true);
  }

  async function enablePushAlerts() {
    const token = await registerForPushNotificationsAsync();
    setPushStatus(token ? "Push alerts enabled on this device." : "Notifications permission denied.");
  }

  function confirmDeleteAccount() {
    Alert.alert(
      "Delete Account",
      "This permanently deletes your Relly account. Past match history remains anonymized.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            try {
              await api.auth.deleteAccount();
              await signOut();
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  }

  const duprNum = Number(account?.dupr ?? 3.5);
  const tier = getSkillTier(Number.isFinite(duprNum) ? duprNum : 3.5);
  const groups = groupsQuery.data?.groups ?? [];
  const hasMatchups =
    matchups.topChemistryPartners.length > 0 ||
    matchups.mostPlayedPartners.length > 0 ||
    (matchups.rivals.mostFaced?.length ?? 0) > 0;

  return (
    <Screen>
      {account ? (
        <Card style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <Pressable
              onPress={openAvatarSheet}
              accessibilityRole="button"
              accessibilityLabel="Customize avatar"
            >
              <PlayerAvatar
                name={account.name}
                color={account.avatarColor}
                size={58}
                showEditBadge
              />
            </Pressable>
            <View style={styles.heroButtons}>
              <Button
                label="Edit Profile"
                variant="secondary"
                size="sm"
                onPress={openEditSheet}
              />
              <Button
                label="···"
                variant="secondary"
                size="sm"
                onPress={() => setMenuSheetOpen(true)}
                style={styles.moreBtn}
              />
            </View>
          </View>

          <View style={styles.identityBlock}>
            <RellyText variant="display" style={styles.name}>
              {account.name}
            </RellyText>
            <RellyText variant="body" style={styles.username}>
              @{account.username}
              {account.gender ? `  ·  ${account.gender === "female" ? "Female" : "Male"}` : ""}
            </RellyText>
            <View style={styles.visibilityPill}>
              <GlobeIcon size={13} color={colors.ink} />
              <RellyText variant="bold" style={styles.visibilityText}>
                {account.isPublic ? "Everyone" : "Private"}
              </RellyText>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.tierRow}>
            <View>
              <RellyText variant="bold" style={styles.tierLabel}>
                SKILL TIER
              </RellyText>
              <RellyText variant="extrabold" style={styles.tierValue}>
                {tier.name}
              </RellyText>
            </View>
            <View style={styles.ratingRow}>
              <RellyText variant="bold" style={styles.tierLabel}>
                RATING
              </RellyText>
              <View style={styles.ratingPill}>
                <RellyText variant="mono" style={styles.ratingPillText}>
                  {account.dupr}
                </RellyText>
              </View>
            </View>
          </View>
        </Card>
      ) : null}

      {/* Horizontal pill tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabStrip}
      >
        {PROFILE_TABS.map((tab) => {
          const active = activeTab === tab;
          return (
            <Pressable key={tab} onPress={() => setActiveTab(tab)} accessibilityRole="tab">
              <View style={[styles.tabPill, active && styles.tabPillActive]}>
                <RellyText
                  variant="bold"
                  style={[styles.tabPillText, active && styles.tabPillTextActive]}
                >
                  {tab}
                </RellyText>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "Overview" ? (
        <>
          <Card style={styles.statsCard}>
            <View style={styles.statsGrid}>
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statNum}>
                  {stats.sessionCount}
                </RellyText>
                <RellyText variant="body" style={styles.statLabel}>
                  Sessions
                </RellyText>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statNum}>
                  {stats.wins}
                </RellyText>
                <RellyText variant="body" style={styles.statLabel}>
                  Wins
                </RellyText>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statCol}>
                <RellyText variant="display" style={styles.statNum}>
                  {stats.losses}
                </RellyText>
                <RellyText variant="body" style={styles.statLabel}>
                  Losses
                </RellyText>
              </View>
            </View>

            <View style={styles.winRateRow}>
              <RellyText variant="mono" style={styles.winRateText}>
                {Math.round(stats.winRatePercent)}% WIN RATE
              </RellyText>
              <View style={styles.winRateBar}>
                <View
                  style={[
                    styles.winRateFill,
                    { width: `${Math.min(100, Math.max(0, stats.winRatePercent))}%` },
                  ]}
                />
              </View>
            </View>
          </Card>

          <View style={styles.recapWrap}>
            <View style={styles.recapMascot}>
              <RellyMascot pose="peek" size={76} hideExclamation />
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                Alert.alert("Season Recap", "Your 2026 Recap is available on Relly web.")
              }
            >
              {({ pressed }) => (
                <View
                  style={[
                    styles.recapBanner,
                    {
                      boxShadow: pressed ? "1px 1px 0px #000000" : "3px 3px 0px #000000",
                      transform: pressed
                        ? [{ translateX: 1.5 }, { translateY: 1.5 }]
                        : [{ translateX: 0 }, { translateY: 0 }],
                    },
                  ]}
                >
                  <RellyText variant="display" style={styles.recapTitle}>
                    YOUR 2026 RECAP
                  </RellyText>
                  <ChevronRightIcon size={20} color={colors.ink} />
                </View>
              )}
            </Pressable>
          </View>

          <Card style={styles.sectionCard}>
            <RellyText variant="display" style={styles.sectionTitle}>
              CHEMISTRY SPOTLIGHT
            </RellyText>
            {bestPartner ? (
              <View style={styles.partnerSpotlightRow}>
                <View style={styles.flex}>
                  <RellyText variant="extrabold" style={styles.groupName}>
                    @{bestPartner.username}
                  </RellyText>
                  <RellyText variant="body" style={styles.username}>
                    {bestPartner.matchesPlayed} doubles games together
                  </RellyText>
                </View>
                <View style={styles.ratingPill}>
                  <RellyText variant="mono" style={styles.ratingPillText}>
                    {Math.round(bestPartner.synergyScore)}
                  </RellyText>
                </View>
              </View>
            ) : (
              <RellyText variant="body" style={styles.bodyCopy}>
                Play with registered players to see who you click with.
              </RellyText>
            )}
          </Card>

          <Card style={styles.groupsCard}>
            <View style={styles.groupsHeader}>
              <RellyText variant="display" style={styles.sectionTitle}>
                MY GROUPS
              </RellyText>
              <View style={styles.groupsActions}>
                <Button
                  label="Create"
                  size="sm"
                  onPress={() => router.push("/(tabs)/groups")}
                />
                <Button
                  label="Find groups"
                  variant="secondary"
                  size="sm"
                  onPress={() => router.push("/(tabs)/groups")}
                />
              </View>
            </View>

            {groups.length === 0 ? (
              <RellyText variant="body" style={styles.username}>
                No groups yet.
              </RellyText>
            ) : (
              <View style={styles.groupList}>
                {groups.map((group) => (
                  <Pressable
                    key={group.id}
                    accessibilityRole="button"
                    onPress={() =>
                      router.push({ pathname: "/g/[groupId]", params: { groupId: group.id } })
                    }
                  >
                    {({ pressed }) => (
                      <View
                        style={[
                          styles.groupRow,
                          {
                            boxShadow: pressed ? "1px 1px 0px #000000" : "2px 2px 0px #000000",
                            transform: pressed
                              ? [{ translateX: 1 }, { translateY: 1 }]
                              : [{ translateX: 0 }, { translateY: 0 }],
                          },
                        ]}
                      >
                        <View style={styles.flex}>
                          <RellyText variant="extrabold" style={styles.groupName}>
                            {group.name}
                          </RellyText>
                          <RellyText variant="body" style={styles.username}>
                            {group.playerCount}{" "}
                            {group.playerCount === 1 ? "player" : "players"}
                          </RellyText>
                        </View>
                        <ChevronRightIcon size={18} color={colors.ink} />
                      </View>
                    )}
                  </Pressable>
                ))}
              </View>
            )}
          </Card>
        </>
      ) : null}

      {/* TAB 2: ACTIVITY */}
      {activeTab === "Activity" ? (
        <ProfileActivityTab
          recentGames={profileQuery.data?.dashboard?.recentGames ?? []}
          history={history}
        />
      ) : null}

      {/* TAB 3: INSIGHTS */}
      {activeTab === "Insights" ? (
        <ProfileInsightsTab
          history={history}
          peakDupr={milestones.peakDupr}
          ranges={profileQuery.data?.dashboard?.ranges}
          defaultRange={profileQuery.data?.dashboard?.defaultRange}
        />
      ) : null}

      {/* TAB 4: MATCHUPS */}
      {activeTab === "Matchups" ? (
        !hasMatchups ? (
          <View style={styles.dashedCard}>
            <RellyText variant="display" style={styles.matchupTitle}>
              NO MATCHUP HISTORY YET
            </RellyText>
            <RellyText variant="body" style={styles.matchupDesc}>
              Play doubles with registered players to unlock partner & rival stats.
            </RellyText>
          </View>
        ) : (
          <View style={styles.groupList}>
            {matchups.topChemistryPartners.length > 0 ? (
              <Card style={styles.sectionCard}>
                <RellyText variant="display" style={styles.sectionTitle}>
                  TOP CHEMISTRY PARTNERS
                </RellyText>
                {matchups.topChemistryPartners.slice(0, 5).map((p) => (
                  <View key={p.accountId} style={styles.matchupRow}>
                    <View style={styles.flex}>
                      <RellyText variant="extrabold" style={styles.groupName}>
                        {p.name}
                      </RellyText>
                      <RellyText variant="body" style={styles.username}>
                        @{p.username} · {p.wins}W / {p.matchesPlayed}G ({Math.round(p.winRate)}%)
                      </RellyText>
                    </View>
                    {p.synergyScore !== null ? (
                      <View style={styles.ratingPill}>
                        <RellyText variant="mono" style={styles.ratingPillText}>
                          {Math.round(p.synergyScore)}
                        </RellyText>
                      </View>
                    ) : null}
                  </View>
                ))}
              </Card>
            ) : null}

            {(matchups.rivals.mostFaced?.length ?? 0) > 0 ? (
              <Card style={styles.sectionCard}>
                <RellyText variant="display" style={styles.sectionTitle}>
                  RIVALS
                </RellyText>
                {(matchups.rivals.mostFaced ?? []).slice(0, 5).map((r) => (
                  <View key={r.accountId} style={styles.matchupRow}>
                    <View style={styles.flex}>
                      <RellyText variant="extrabold" style={styles.groupName}>
                        {r.name}
                      </RellyText>
                      <RellyText variant="body" style={styles.username}>
                        @{r.username} · {r.matchesPlayed} games
                      </RellyText>
                    </View>
                    <RellyText variant="mono" style={styles.ratingPillText}>
                      {r.wins}W–{r.losses}L
                    </RellyText>
                  </View>
                ))}
              </Card>
            ) : null}
          </View>
        )
      ) : null}

      {/* BOTTOM SHEET 1: Customize Avatar (pencil badge on avatar) */}
      <BottomSheet
        visible={avatarSheetOpen}
        onClose={() => setAvatarSheetOpen(false)}
        title="CUSTOMIZE AVATAR"
        footer={
          <Button
            label="Save Avatar"
            size="lg"
            loading={updateProfile.isPending}
            onPress={() => updateProfile.mutate({ avatarColor: editColor })}
          />
        }
      >
        {account ? (
          <View style={styles.avatarPreviewWrap}>
            <PlayerAvatar name={account.name} color={editColor} size={76} />
          </View>
        ) : null}
        <View style={styles.sheetGroup}>
          <RellyText variant="bold" style={styles.sheetLabel}>
            Background Color
          </RellyText>
          <View style={styles.swatchRow}>
            <Pressable onPress={() => setEditColor(null)}>
              <View
                style={[
                  styles.swatch,
                  { backgroundColor: colors.white },
                  editColor === null && styles.swatchActive,
                ]}
              />
            </Pressable>
            {AVATAR_COLORS.map((opt) => (
              <Pressable key={opt.id} onPress={() => setEditColor(opt.id)}>
                <View
                  style={[
                    styles.swatch,
                    { backgroundColor: opt.hex },
                    editColor === opt.id && styles.swatchActive,
                  ]}
                />
              </Pressable>
            ))}
          </View>
        </View>
      </BottomSheet>

      {/* BOTTOM SHEET 2: Edit Profile */}
      <BottomSheet
        visible={editSheetOpen}
        onClose={() => setEditSheetOpen(false)}
        title="EDIT PROFILE"
        footer={
          <Button
            label="Save Changes"
            size="lg"
            loading={updateProfile.isPending}
            disabled={!editName.trim()}
            onPress={() =>
              updateProfile.mutate({
                name: editName.trim(),
                gender: editGender,
              })
            }
          />
        }
      >
        <TextField
          label="Display name"
          value={editName}
          onChangeText={setEditName}
          placeholder="Your name"
        />

        <View style={styles.sheetGroup}>
          <RellyText variant="bold" style={styles.sheetLabel}>
            Gender
          </RellyText>
          <View style={styles.genderRow}>
            {(["male", "female"] as const).map((g) => (
              <Pressable key={g} style={styles.flex} onPress={() => setEditGender(g)}>
                <View style={[styles.genderChip, editGender === g && styles.genderChipActive]}>
                  <RellyText
                    variant="bold"
                    style={[styles.genderText, editGender === g && styles.genderTextActive]}
                  >
                    {g === "male" ? "Male" : "Female"}
                  </RellyText>
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      </BottomSheet>

      {/* BOTTOM SHEET 3: `···` Options Menu (`docs/pages/profile.md:55`) */}
      <BottomSheet
        visible={menuSheetOpen}
        onClose={() => setMenuSheetOpen(false)}
        title="ACCOUNT OPTIONS"
      >
        <Button
          label="Settings"
          variant="secondary"
          onPress={() => {
            setMenuSheetOpen(false);
            setSettingsTab("Account");
            setSettingsSheetOpen(true);
          }}
        />
        <Button
          label="Replay Tutorial"
          variant="secondary"
          onPress={() => {
            setMenuSheetOpen(false);
            router.push("/(tabs)/groups");
          }}
        />
        <Button
          label="Log Out"
          variant="danger"
          onPress={() => {
            setMenuSheetOpen(false);
            void signOut();
          }}
        />
      </BottomSheet>

      {/* BOTTOM SHEET 4: 3-Tab User Settings (`Account` | `Privacy` | `Alerts`) */}
      <BottomSheet
        visible={settingsSheetOpen}
        onClose={() => setSettingsSheetOpen(false)}
        title="SETTINGS"
      >
        <View style={styles.underlineTabs}>
          {SETTINGS_TABS.map((t) => {
            const active = settingsTab === t;
            return (
              <Pressable
                key={t}
                style={styles.flex}
                onPress={() => setSettingsTab(t)}
                accessibilityRole="tab"
              >
                <View style={[styles.underlineTab, active && styles.underlineTabActive]}>
                  <RellyText
                    variant={active ? "extrabold" : "bold"}
                    style={[styles.underlineText, !active && styles.underlineTextMuted]}
                  >
                    {t}
                  </RellyText>
                </View>
              </Pressable>
            );
          })}
        </View>

        {settingsTab === "Account" && account ? (
          <View style={styles.settingsBody}>
            <RellyText variant="bold" style={styles.privacyTitle}>
              Signed in as @{account.username}
            </RellyText>
            <RellyText variant="body" style={styles.username}>
              Recovery Email: {account.email || "None set"}
            </RellyText>
            <Button
              label="Edit Display Name & Gender"
              variant="secondary"
              onPress={() => {
                setSettingsSheetOpen(false);
                openEditSheet();
              }}
            />
            <Button
              label="Delete Account"
              variant="danger"
              loading={deleting}
              onPress={confirmDeleteAccount}
            />
          </View>
        ) : null}

        {settingsTab === "Privacy" && account ? (
          <View style={styles.settingsBody}>
            <View style={styles.privacyRow}>
              <View style={styles.flex}>
                <RellyText variant="bold" style={styles.privacyTitle}>
                  Public Profile
                </RellyText>
                <RellyText variant="body" style={styles.username}>
                  Let anyone find you in Players search and view your profile.
                </RellyText>
              </View>
              <Switch
                value={account.isPublic}
                disabled={updateProfile.isPending}
                onValueChange={(next) => updateProfile.mutate({ isPublic: next })}
                trackColor={{ false: colors.divider, true: colors.ink }}
                thumbColor={account.isPublic ? colors.accent : colors.white}
              />
            </View>
          </View>
        ) : null}

        {settingsTab === "Alerts" ? (
          <View style={styles.settingsBody}>
            <RellyText variant="body" style={styles.bodyCopy}>
              Receive court poll invites, final venue confirmations, and session alerts on this
              device.
            </RellyText>
            <Button
              label="Enable Push Notifications"
              onPress={() => void enablePushAlerts()}
            />
            {pushStatus ? (
              <RellyText variant="bold" style={styles.username}>
                {pushStatus}
              </RellyText>
            ) : null}
          </View>
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroCard: { gap: 14, borderRadius: 20 },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroButtons: { flexDirection: "row", alignItems: "center", gap: 8 },
  moreBtn: { paddingHorizontal: 12 },
  identityBlock: { gap: 4 },
  name: { fontSize: 30, lineHeight: 32, color: colors.ink },
  username: { fontSize: 13, color: colors.mutedStrong },
  visibilityPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  visibilityText: { fontSize: 12, color: colors.ink },
  divider: { height: 1, backgroundColor: colors.divider },
  tierRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  tierLabel: { fontSize: 11, letterSpacing: 0.5, color: colors.mutedStrong },
  tierValue: { fontSize: 15, color: colors.ink, marginTop: 2 },
  ratingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  ratingPill: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  ratingPillText: { fontSize: 14, color: colors.ink },
  tabStrip: { gap: 8, paddingVertical: 2 },
  tabPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: "#D4D4D4",
    backgroundColor: colors.white,
  },
  tabPillActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  tabPillText: { fontSize: 13, color: colors.ink },
  tabPillTextActive: { color: colors.white },
  statsCard: { gap: spacing.md, borderRadius: 20 },
  statsGrid: { flexDirection: "row", alignItems: "center" },
  statCol: { flex: 1, alignItems: "center", gap: 2 },
  statDivider: { width: 1, height: 44, backgroundColor: colors.divider },
  statNum: { fontSize: 28, lineHeight: 30, color: colors.ink },
  statLabel: { fontSize: 12, color: colors.mutedStrong },
  winRateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  winRateText: { fontSize: 12, color: colors.ink },
  winRateBar: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  winRateFill: { height: "100%", backgroundColor: colors.accent },
  recapWrap: { position: "relative", paddingTop: 22 },
  recapMascot: { position: "absolute", top: -18, right: 42, zIndex: 2 },
  recapBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  recapTitle: { fontSize: 22, color: colors.ink },
  sectionCard: { gap: 10, borderRadius: 20 },
  sectionTitle: { fontSize: 20, color: colors.ink },
  bodyCopy: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong },
  partnerSpotlightRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  groupsCard: { gap: spacing.md, borderRadius: 20 },
  groupsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  groupsActions: { flexDirection: "row", gap: 8 },
  groupList: { gap: 10 },
  groupRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  flex: { flex: 1 },
  groupName: { fontSize: 15, color: colors.ink },
  dashedCard: {
    backgroundColor: colors.white,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: colors.ink,
    borderRadius: 20,
    padding: spacing.xl,
    alignItems: "center",
    gap: 8,
  },
  matchupTitle: { fontSize: 20, color: colors.ink, textAlign: "center" },
  matchupDesc: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.mutedStrong,
    textAlign: "center",
  },
  matchupRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  avatarPreviewWrap: { alignItems: "center", paddingVertical: 8 },
  sheetGroup: { gap: 8 },
  sheetLabel: { fontSize: 14, color: colors.ink },
  genderRow: { flexDirection: "row", gap: 8 },
  genderChip: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  genderChipActive: { backgroundColor: colors.ink },
  genderText: { fontSize: 14, color: colors.ink },
  genderTextActive: { color: colors.accent },
  swatchRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: borders.default,
    borderColor: colors.ink,
  },
  swatchActive: { borderWidth: 3.5 },
  underlineTabs: {
    flexDirection: "row",
    borderBottomWidth: 1.5,
    borderBottomColor: colors.divider,
  },
  underlineTab: {
    paddingVertical: 10,
    alignItems: "center",
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  underlineTabActive: { borderBottomColor: colors.ink },
  underlineText: { fontSize: 14, color: colors.ink },
  underlineTextMuted: { color: colors.mutedStrong },
  settingsBody: { gap: 12, paddingTop: 4 },
  privacyRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  privacyTitle: { fontSize: 15, color: colors.ink },
});
