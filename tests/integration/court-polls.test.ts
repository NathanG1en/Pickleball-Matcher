import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PostgresCourtPollRepository } from "@/lib/polls/postgres-court-poll-repository";
import { insertCompetitors } from "../fixtures/competitors";

const sql = postgres(
  process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  { prepare: false, onnotice: () => undefined },
);

const repo = new PostgresCourtPollRepository(sql);

async function seedGroupAndAccounts() {
  await insertCompetitors(sql, ["cmp_a_acc_host", "cmp_a_acc_p1", "cmp_a_acc_p2", "cmp_a_acc_outsider"]);
  await sql`
    insert into player_accounts (id, username, name, password_hash, skill_level, competitor_id)
    values
      ('acc_host', 'pollhost', 'Host Player', 'hash', 'intermediate', 'cmp_a_acc_host'),
      ('acc_p1', 'pollp1', 'Player One', 'hash', 'intermediate', 'cmp_a_acc_p1'),
      ('acc_p2', 'pollp2', 'Player Two', 'hash', 'intermediate', 'cmp_a_acc_p2'),
      ('acc_outsider', 'pollout', 'Outside Player', 'hash', 'intermediate', 'cmp_a_acc_outsider')
  `;
  await sql`
    insert into groups (id, name, owner_account_id)
    values ('grp_poll', 'Poll Club', 'acc_host')
  `;
}

describe("PostgresCourtPollRepository integration", () => {
  beforeEach(async () => {
    await sql`truncate groups, player_accounts, competitors cascade`;
    await seedGroupAndAccounts();
  });

  afterAll(async () => {
    await sql.end();
  });

  it("supports the full poll lifecycle, batched listGroupPolls, saved courts, and cascade delete", async () => {
    const t0 = new Date("2026-12-18T15:00:00Z");

    const poll1 = await repo.createPoll(
      {
        groupId: "grp_poll",
        createdByAccountId: "acc_host",
        title: "Saturday Morning",
        playAt: new Date("2026-12-19T15:00:00Z"),
        votingDeadline: new Date("2026-12-19T12:00:00Z"),
        options: [
          { courtName: "NC State", mapUrl: "https://maps.google.com/?q=ncsu" },
          { courtName: "Courtyards @ Oak", mapUrl: null },
        ],
        audienceAccountIds: ["acc_host", "acc_p1", "acc_p2"],
      },
      t0,
    );

    const poll2 = await repo.createPoll(
      {
        groupId: "grp_poll",
        createdByAccountId: "acc_host",
        title: "Sunday Evening",
        playAt: new Date("2026-12-20T22:00:00Z"),
        votingDeadline: new Date("2026-12-20T18:00:00Z"),
        options: [
          { courtName: "Millbrook Park", mapUrl: null },
          { courtName: "NC State", mapUrl: null },
        ],
        audienceAccountIds: ["acc_host", "acc_p1"],
      },
      new Date("2026-12-18T15:05:00Z"),
    );

    // Publish poll1 and verify idempotent event reuse
    const pub1 = await repo.publishPollAndEnsureEvent({
      pollId: poll1.poll.id,
      actorAccountId: "acc_host",
      title: "Saturday Morning",
      body: "Vote now",
      url: `/g/grp_poll/polls/${poll1.poll.id}`,
      now: new Date("2026-12-18T15:10:00Z"),
    });
    expect(pub1.poll.status).toBe("published");
    expect(pub1.reusedExistingEvent).toBe(false);

    const pub1Retry = await repo.publishPollAndEnsureEvent({
      pollId: poll1.poll.id,
      actorAccountId: "acc_host",
      title: "Saturday Morning",
      body: "Vote now",
      url: `/g/grp_poll/polls/${poll1.poll.id}`,
      now: new Date("2026-12-18T15:11:00Z"),
    });
    expect(pub1Retry.reusedExistingEvent).toBe(true);
    expect(pub1Retry.event.id).toBe(pub1.event.id);

    // Suggest a new court option and reject case-insensitive duplicates
    const withSuggestion = await repo.addPollOption({
      pollId: poll1.poll.id,
      courtName: "McCrimmon Pkwy",
      mapUrl: "https://maps.apple.com/?q=mccrimmon",
      now: new Date("2026-12-18T15:15:00Z"),
    });
    expect(withSuggestion.options).toHaveLength(3);
    await expect(
      repo.addPollOption({
        pollId: poll1.poll.id,
        courtName: "  mccrimmon pkwy ",
        mapUrl: null,
        now: new Date("2026-12-18T15:16:00Z"),
      }),
    ).rejects.toThrow("That court is already on this poll.");

    // Multi-select voting + switching to can't make it
    const opt0 = withSuggestion.options[0]!.id;
    const opt2 = withSuggestion.options[2]!.id;
    const afterVote1 = await repo.upsertResponse({
      pollId: poll1.poll.id,
      accountId: "acc_p1",
      cantMakeIt: false,
      selectedOptionIds: [opt0, opt2],
      now: new Date("2026-12-18T15:20:00Z"),
    });
    expect(afterVote1.totalResponded).toBe(1);
    expect(afterVote1.options.find((o) => o.id === opt0)?.voteCount).toBe(1);
    expect(afterVote1.options.find((o) => o.id === opt2)?.voteCount).toBe(1);

    const afterVote2 = await repo.upsertResponse({
      pollId: poll1.poll.id,
      accountId: "acc_p2",
      cantMakeIt: true,
      selectedOptionIds: [],
      now: new Date("2026-12-18T15:25:00Z"),
    });
    expect(afterVote2.totalResponded).toBe(2);
    expect(afterVote2.cantMakeItCount).toBe(1);

    // Batched listGroupPolls returns both polls in created_at desc order with full details
    const groupPolls = await repo.listGroupPolls("grp_poll", new Date("2026-12-18T15:30:00Z"));
    expect(groupPolls).toHaveLength(2);
    expect(groupPolls[0]?.poll.id).toBe(poll2.poll.id);
    expect(groupPolls[1]?.poll.id).toBe(poll1.poll.id);
    expect(groupPolls[1]?.totalResponded).toBe(2);
    expect(groupPolls[1]?.options).toHaveLength(3);

    // Confirm poll1 with adjusted play time
    const adjustedPlayAt = new Date("2026-12-19T16:00:00Z");
    const confirmed = await repo.confirmPollAndEnsureEvent({
      pollId: poll1.poll.id,
      confirmedOptionId: opt2,
      actorAccountId: "acc_host",
      notify: true,
      playAt: adjustedPlayAt,
      buildNotification: (option) => ({
        title: `Confirmed: ${option.courtName}`,
        body: "See you there",
        url: `/g/grp_poll/polls/${poll1.poll.id}`,
      }),
      now: new Date("2026-12-18T16:00:00Z"),
    });
    expect(confirmed.poll.status).toBe("confirmed");
    expect(confirmed.poll.confirmedOptionId).toBe(opt2);
    expect(confirmed.poll.playAt.toISOString()).toBe(adjustedPlayAt.toISOString());
    expect(confirmed.event?.eventType).toBe("poll_confirmed");

    // Saved group courts deduplicates NC State and preserves its mapUrl
    const savedCourts = await repo.listSavedGroupCourts("grp_poll");
    const ncState = savedCourts.find((c) => c.courtName === "NC State");
    expect(ncState?.mapUrl).toBe("https://maps.google.com/?q=ncsu");
    expect(savedCourts.map((c) => c.courtName)).toContain("McCrimmon Pkwy");

    // Deleting poll1 cascades cleanly
    expect(await repo.deletePoll(poll1.poll.id)).toBe(true);
    expect(await repo.getPollDetails(poll1.poll.id)).toBeNull();
    const remainingOptions = await sql`
      select id from court_poll_options where poll_id = ${poll1.poll.id}
    `;
    expect(remainingOptions).toHaveLength(0);
  });

  it("enforces database check and composite foreign key constraints", async () => {
    // voting_deadline must be before play_at
    await expect(
      sql`
        insert into court_polls (id, group_id, created_by_account_id, play_at, voting_deadline)
        values ('poll_bad_time', 'grp_poll', 'acc_host', '2026-12-19T15:00:00Z', '2026-12-19T15:00:00Z')
      `,
    ).rejects.toMatchObject({ code: "23514" });

    const pollA = await repo.createPoll({
      groupId: "grp_poll",
      createdByAccountId: "acc_host",
      title: "Poll A",
      playAt: new Date("2026-12-19T15:00:00Z"),
      votingDeadline: new Date("2026-12-19T12:00:00Z"),
      options: [
        { courtName: "Court A1", mapUrl: null },
        { courtName: "Court A2", mapUrl: null },
      ],
      audienceAccountIds: ["acc_host", "acc_p1"],
    });

    const pollB = await repo.createPoll({
      groupId: "grp_poll",
      createdByAccountId: "acc_host",
      title: "Poll B",
      playAt: new Date("2026-12-20T15:00:00Z"),
      votingDeadline: new Date("2026-12-20T12:00:00Z"),
      options: [
        { courtName: "Court B1", mapUrl: null },
        { courtName: "Court B2", mapUrl: null },
      ],
      audienceAccountIds: ["acc_host"],
    });

    // Cannot confirm Poll A with an option belonging to Poll B
    await expect(
      sql`
        update court_polls
        set confirmed_option_id = ${pollB.options[0]!.id}
        where id = ${pollA.poll.id}
      `,
    ).rejects.toMatchObject({ code: "23503" });

    // Cannot insert a response for an account outside court_poll_audience
    await expect(
      sql`
        insert into court_poll_responses (id, poll_id, account_id, cant_make_it)
        values ('resp_outsider', ${pollA.poll.id}, 'acc_outsider', false)
      `,
    ).rejects.toMatchObject({ code: "23503" });
  });

  it("tracks push subscriptions scoped to poll audience and preserves delivery logs when pruning expired endpoints", async () => {
    const poll = await repo.createPoll({
      groupId: "grp_poll",
      createdByAccountId: "acc_host",
      title: "Push Test",
      playAt: new Date("2026-12-19T15:00:00Z"),
      votingDeadline: new Date("2026-12-19T12:00:00Z"),
      options: [
        { courtName: "Court 1", mapUrl: null },
        { courtName: "Court 2", mapUrl: null },
      ],
      audienceAccountIds: ["acc_host", "acc_p1"],
    });

    const p1Sub = await repo.upsertPushSubscription({
      accountId: "acc_p1",
      endpoint: "https://push.example/p1-phone",
      p256dh: "p256dh-key",
      auth: "auth-key",
      deviceLabel: "iPhone",
    });
    await repo.upsertPushSubscription({
      accountId: "acc_outsider",
      endpoint: "https://push.example/outsider",
      p256dh: "p256dh-key-2",
      auth: "auth-key-2",
    });

    const audienceSubs = await repo.listPushSubscriptionsForPollAudience(poll.poll.id);
    expect(audienceSubs.map((s) => s.endpoint)).toEqual(["https://push.example/p1-phone"]);

    const published = await repo.publishPollAndEnsureEvent({
      pollId: poll.poll.id,
      actorAccountId: "acc_host",
      title: "Push Test",
      body: "Vote now",
      url: `/g/grp_poll/polls/${poll.poll.id}`,
    });

    const delivery = await repo.ensureDeliveryRecord({
      eventId: published.event.id,
      subscription: p1Sub,
    });
    await repo.updateDeliveryRecord({
      deliveryId: delivery.id,
      status: "expired",
      httpStatus: 410,
      errorMessage: "Gone",
    });
    await repo.deletePushSubscriptionByEndpoint(p1Sub.endpoint);

    expect(await repo.listPushSubscriptionsForAccount("acc_p1")).toHaveLength(0);
    const deliveryRows = await sql`
      select status, subscription_id, http_status
      from poll_notification_deliveries
      where id = ${delivery.id}
    `;
    expect(deliveryRows[0]).toMatchObject({
      status: "expired",
      subscription_id: null,
      http_status: 410,
    });
  });
});
