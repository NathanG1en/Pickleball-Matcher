/**
 * Sessions for offline scores. The steps in `screens/38-offline-and-quick-play.mjs` change them, so
 * the PWA and the mobile app each get their own. Cho hosts them and the others are guests, so they
 * don't show up in anyone else's screens. Neville has an account in the session that ends: a host
 * may add late games, and a member may not.
 */
const GUESTS = ["Harry Potter", "Hermione Granger", "Ron Weasley", "Ginny Weasley", "Luna Lovegood", "Neville Longbottom", "Draco Malfoy"];

export default async function seedOffline({ api, data }) {
  const host = data.tokens.chochang;

  const { account: neville } = await api("GET", "/auth/me", undefined, data.tokens.neville);

  async function club(name, { withMember = false } = {}) {
    const created = await api("POST", "/groups", { name, isPublic: false }, host);
    const groupId = created.group?.id ?? created.id;
    for (const guest of GUESTS) {
      const isMember = withMember && guest === "Neville Longbottom";
      await api("POST", `/groups/${groupId}/players`, isMember ? { accountId: neville.id } : { name: guest }, host);
    }
    const { players } = await api("GET", `/groups/${groupId}/players`, undefined, host);
    return { groupId, players };
  }

  async function roundSession(name) {
    const { groupId, players } = await club("Room of Requirement");
    const base = `/groups/${groupId}/sessions`;
    const { session } = await api("POST", base, { name, courtCount: 2, playerIds: players.map(({ id }) => id) }, host);
    const { proposal } = await api("POST", `${base}/${session.id}/rounds/propose`, { seed: 7 }, host);
    await api("POST", `${base}/${session.id}/rounds/start`, { proposal }, host);
    return `/g/${groupId}/sessions/${session.id}`;
  }

  async function openPlay(name, options) {
    const { groupId, players } = await club("The Hog's Head", options);
    const base = `/groups/${groupId}/open-play`;
    const { session } = await api("POST", base, { name }, host);
    for (const player of players) {
      if (player.name !== "Cho Chang") await api("POST", `${base}/${session.id}/players`, { playerId: player.id }, host);
    }
    return `/g/${groupId}/sessions/${session.id}`;
  }

  data.offline = {};
  for (const app of ["web", "mobile"]) {
    data.offline[app] = {
      round: await roundSession("Patronus practice"),
      changed: await roundSession("Duelling club"),
      sent: await roundSession("Wand work"),
      game: await openPlay("Butterbeer break"),
      ended: await openPlay("Last orders", { withMember: true }),
    };
  }
}
