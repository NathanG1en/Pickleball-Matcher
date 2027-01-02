/** Harry's alert settings: votes on for the group, and the poll's own settings on top. */
export default async function seed({ api, data }) {
  const pollId = data.poll.split("/").pop();
  await api("PUT", "/push/preferences", {
    notifyNewCourtProposals: true, notifyPollVotes: true, notifyNewTimeProposals: true, groupId: data.groupId,
  }, data.token);
  await api("PUT", "/push/preferences", {
    notifyNewCourtProposals: true, notifyPollVotes: true, notifyNewTimeProposals: false, groupId: data.groupId, pollId,
  }, data.token);
}
