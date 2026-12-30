import { test, beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import { convexTest } from "convex-test";
import schema from "../convex/schema.ts";
import { api } from "../convex/_generated/api.js";
beforeEach(() =>
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 150000 }),
);
afterEach(() => mock.timers.reset());
const guest = api.guests;
async function setup() {
  const t = convexTest(schema, {
    "./_generated/api.js": () => import("../convex/_generated/api.js"),
    "./batches.ts": () => import("../convex/batches.ts"),
    "./guests.ts": () => import("../convex/guests.ts"),
  });
  const { roomId, session, invite } = await t.mutation(guest.create, {
    name: "Sam",
  });
  const join = () => t.mutation(guest.join, { roomId, name: "Sam", invite });
  const other = await join();
  const host = { roomId, session },
    member = { roomId, session: other.session };
  return { t, host, member, join, invite };
}
const answer = { availability: "Saturday", budgetNaira: 12000 };
test("same names do not share identities, replies or host access", async () => {
  const { t, host, member, invite } = await setup();
  const before = await t.query(guest.shared, host);
  await t.mutation(guest.save, { ...member, round: 1, answer });
  assert.deepEqual(await t.query(guest.resume, member), {
    name: "Sam",
    role: "guest",
    phase: "collecting",
    round: 1,
    answer,
  });
  assert.equal((await t.query(guest.resume, host)).answer, null);
  assert.deepEqual(await t.query(guest.shared, host), before);
  assert.deepEqual(before, {
    round: 1,
    entryOpen: true,
    phase: "collecting",
    progress: null,
  });
  await t.run(async (ctx) => {
    await ctx.db.insert("snapshots", {
      roomId: host.roomId,
      round: 1,
      ready: 1,
      total: 2,
    });
  });
  assert.deepEqual(await t.query(guest.shared, member), {
    ...before,
    progress: { ready: 1, total: 2 },
  });
  const outsider = await t.mutation(guest.create, { name: "Sam" });
  for (const session of [invite, outsider.session, "Sam", host.roomId]) {
    const forged = { roomId: host.roomId, session };
    await assert.rejects(t.query(guest.shared, forged));
    await assert.rejects(t.query(guest.resume, forged));
    await assert.rejects(
      t.mutation(guest.save, { ...forged, round: 1, answer }),
    );
  }
  await assert.rejects(t.mutation(guest.closeEntry, { ...member, round: 1 }));
  await assert.rejects(t.mutation(guest.save, { ...host, round: 2, answer }));
  await t.run(async (ctx) => ctx.db.patch(host.roomId, { phase: "planning" }));
  await assert.rejects(t.mutation(guest.save, { ...member, round: 1, answer }));
  await assert.rejects(t.mutation(guest.closeEntry, { ...host, round: 1 }));
});
test("recovery is room-bound, single use and replaces earlier links and the previous session", async () => {
  const { t, member, host } = await setup();
  await t.mutation(guest.save, { ...member, round: 1, answer });
  const { roomId } = host;
  const previous = await t.mutation(guest.issueRecovery, member);
  const { token } = await t.mutation(guest.issueRecovery, member);
  const other = await t.mutation(guest.create, { name: "Jo" });
  await assert.rejects(
    t.mutation(guest.recover, { roomId: other.roomId, token }),
  );
  await assert.rejects(
    t.mutation(guest.recover, { roomId, token: previous.token }),
  );
  await assert.rejects(t.query(guest.resume, { roomId, session: token }));
  const { session } = await t.mutation(guest.recover, { roomId, token });
  await assert.rejects(t.mutation(guest.recover, { roomId, token }));
  await assert.rejects(t.query(guest.resume, member));
  assert.deepEqual(
    (await t.query(guest.resume, { roomId, session })).answer,
    answer,
  );
  const next = await t.mutation(guest.issueRecovery, { roomId, session });
  await t.mutation(guest.signOut, { roomId, session });
  await assert.rejects(
    t.mutation(guest.recover, { roomId, token: next.token }),
  );
  await assert.rejects(t.query(guest.resume, { roomId, session }));
});
test("expired and disabled credentials cannot authorize recovery or private reads", async () => {
  for (const state of ["link", "session", "disabled"]) {
    const { t, member } = await setup();
    const { token } = await t.mutation(guest.issueRecovery, member);
    await t.run(async (ctx) => {
      const row = await ctx.db
        .query("credentials")
        .filter((q) => q.neq(q.field("recoveryHash"), undefined))
        .unique();
      assert.ok(row);
      if (state === "disabled")
        await ctx.db.patch(row.memberId, { active: false });
      else
        await ctx.db.patch(
          row._id,
          state === "link" ? { recoveryExpiresAt: 0 } : { expiresAt: 1 },
        );
    });
    await assert.rejects(
      t.mutation(guest.recover, { roomId: member.roomId, token }),
    );
    if (state !== "link") await assert.rejects(t.query(guest.resume, member));
  }
});
test("capacity and closed entry are enforced at admission", async () => {
  const { t, join, host } = await setup();
  for (let i = 2; i < 12; i++) await join();
  await assert.rejects(join());
  const second = await setup();
  await second.t.mutation(guest.closeEntry, { ...second.host, round: 1 });
  await assert.rejects(second.join());
  assert.equal((await t.query(guest.shared, host)).entryOpen, true);
});
test("invalid admissions and edits never overwrite the confirmed answer", async () => {
  const { t, member, host, invite } = await setup();
  await assert.rejects(
    t.mutation(guest.join, {
      roomId: host.roomId,
      name: "Sam",
      invite: member.session,
    }),
  );
  await assert.rejects(
    t.mutation(guest.join, { roomId: host.roomId, name: "  ", invite }),
  );
  await t.mutation(guest.save, { ...member, round: 1, answer });
  for (const budgetNaira of [-1, 0.5, NaN, Infinity]) {
    await assert.rejects(
      t.mutation(guest.save, {
        ...member,
        round: 1,
        answer: { ...answer, budgetNaira },
      }),
    );
  }
  assert.deepEqual((await t.query(guest.resume, member)).answer, answer);
  const { token } = await t.mutation(guest.issueRecovery, member);
  const stored = await t.run(async (ctx) => [
    await ctx.db.get(host.roomId),
    await ctx.db.query("credentials").collect(),
  ]);
  for (const secret of [member.session, host.session, invite, token])
    assert.ok(!JSON.stringify(stored).includes(secret));
});
test("concurrent recovery attempts can only transfer the session once", async () => {
  const { t, member } = await setup();
  const { token } = await t.mutation(guest.issueRecovery, member);
  const redeem = () =>
    t.mutation(guest.recover, { roomId: member.roomId, token });
  const results = await Promise.allSettled([redeem(), redeem()]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
});

test("a fixed window combines replies without identifying responders", async () => {
  const { t, host, member, invite } = await setup();
  const { viewer } = await t.mutation(guest.connect, host);
  const args = { roomId: host.roomId, viewer };
  const watch = () => t.query(guest.watch, args);
  const before = await watch();
  assert.deepEqual(before, {
    phase: "collecting",
    entryOpen: true,
    round: 1,
    progress: null,
    title: "Our day out",
    avatars: [0, 0],
    names: ["Sam", "Sam"],
  });
  for (const session of [viewer, invite])
    await assert.rejects(
      t.query(guest.resume, { roomId: host.roomId, session }),
    );
  assert.equal(await t.query(guest.watch, { ...args, viewer: invite }), null);
  await t.mutation(guest.save, { ...member, round: 1, answer });
  mock.timers.tick(14999);
  assert.deepEqual(await watch(), before);
  await t.mutation(guest.save, { ...host, round: 1, answer });
  assert.equal(
    await t.run(
      async (ctx) => (await ctx.db.query("pendingBatches").collect()).length,
    ),
    1,
  );
  mock.timers.tick(1);
  await t.finishInProgressScheduledFunctions();
  assert.deepEqual(await watch(), {
    ...before,
    progress: { ready: 2, total: 2 },
  });
  await t.mutation(guest.save, {
    ...member,
    round: 1,
    answer: { ...answer, budgetNaira: 1 },
  });
  assert.equal(
    await t.run(
      async (ctx) => (await ctx.db.query("pendingBatches").collect()).length,
    ),
    0,
  );
  const { token } = await t.mutation(guest.issueRecovery, host);
  await t.mutation(guest.recover, { roomId: host.roomId, token });
  assert.equal(await watch(), null);
});
test("a stale batch cannot publish a previous round", async () => {
  const { t, host } = await setup();
  await t.mutation(guest.save, { ...host, round: 1, answer });
  await t.run((ctx) => ctx.db.patch(host.roomId, { round: 2 }));
  mock.timers.tick(15000);
  await t.finishInProgressScheduledFunctions();
  assert.deepEqual(
    await t.run((ctx) => ctx.db.query("snapshots").collect()),
    [],
  );
});
test("concurrent applicants compete for a single final place", async () => {
  const { t, join } = await setup();
  for (let i = 2; i < 11; i++) await join();
  const result = await Promise.allSettled([join(), join()]);
  assert.equal(result.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(
    await t.run(
      async (ctx) => (await ctx.db.query("members").collect()).length,
    ),
    12,
  );
});
test("private optional details survive edits without changing a cap or appearing in the room", async () => {
  const { t, host, member } = await setup();
  const details = {
    interests: { text: "Art", firm: false },
    origin: { text: "Yaba", firm: true },
    dealBreakers: { text: "No clubs", firm: true },
  };
  const save = () =>
    t.mutation(guest.save, {
      ...member,
      round: 1,
      answer: { ...answer, details },
    });
  await save();
  details.interests.text = "Music";
  await save();
  assert.deepEqual((await t.query(guest.resume, member)).answer, {
    ...answer,
    details,
  });
  assert.equal((await t.query(guest.resume, host)).answer, null);
  assert.doesNotMatch(
    JSON.stringify(await t.query(guest.shared, host)),
    /Music|Yaba|clubs|details/,
  );
  details.dealBreakers.firm = false;
  await assert.rejects(save());
  details.dealBreakers.firm = true;
  details.origin.text = "x".repeat(161);
  await assert.rejects(save());
  assert.equal(
    (await t.query(guest.resume, member)).answer?.details?.origin?.text,
    "Yaba",
  );
});

test("legacy saves retain private requirements while an explicit reset clears them", async () => {
  const { t, member } = await setup();
  const details = { dietary: { text: "No nuts", firm: true } };
  const save = (value: typeof answer & { details?: typeof details | {} }) =>
    t.mutation(guest.save, { ...member, round: 1, answer: value });
  await save({ ...answer, details });
  await save({ ...answer, availability: "Sunday" });
  assert.deepEqual(
    (await t.query(guest.resume, member)).answer?.details,
    details,
  );
  await save({ ...answer, details: {} });
  assert.deepEqual((await t.query(guest.resume, member)).answer, answer);
});

test("dated rooms isolate travel consent, keep minor units and reject legacy currency edits", async () => {
  const { t } = await setup();
  const destination = {
    city: "London",
    country: "GB",
    currency: "GBP",
    digits: 2,
    lat: 51.5,
    lon: -0.12,
    zone: "Europe/London",
    day: "2027-01-15",
  };
  await assert.rejects(
    t.mutation(guest.create, {
      name: "Alex",
      destination: { ...destination, currency: "USD" },
    }),
  );
  const { roomId, session, invite } = await t.mutation(guest.create, {
    name: "Alex",
    destination,
  });
  const host = { roomId, session };
  const other = await t.mutation(guest.join, { roomId, invite, name: "Tess" });
  const member = { roomId, session: other.session };
  const trip = {
    from: 720,
    until: 1020,
    budgetMinor: 2545,
    currency: "GBP",
    interest: "park" as const,
    travel: {
      consent: true as const,
      area: "Private area",
      lat: 51.5,
      lon: -0.11,
      mode: "walk" as const,
    },
  };
  const save = (
    value: typeof trip | (Omit<typeof trip, "travel"> & { travel: null }),
  ) =>
    t.mutation(guest.save, {
      ...member,
      round: 1,
      answer: { availability: "Afternoon", trip: value },
    });
  await assert.rejects(t.mutation(guest.save, { ...member, round: 1, answer }));
  await assert.rejects(save({ ...trip, currency: "NGN" }));
  await assert.rejects(save({ ...trip, until: 719 }));
  await assert.rejects(save({ ...trip, budgetMinor: 11.5 }));
  await save(trip);
  assert.equal((await t.query(guest.resume, host)).answer, null);
  const { viewer } = await t.mutation(guest.connect, host);
  assert.doesNotMatch(
    JSON.stringify(await t.query(guest.watch, { roomId, viewer })),
    /Private area|2545|travel|consent/,
  );
  assert.deepEqual((await t.query(guest.resume, member)).answer?.trip, trip);
  await save({ ...trip, travel: null });
  assert.equal(
    (await t.query(guest.resume, member)).answer?.trip?.travel,
    null,
  );
});

test("voice cooldown permits immediate Sol review and rejects late transcription", async () => {
  const { internal } = await import("../convex/_generated/api.js");
  const { t, member, host } = await setup();
  const auth = { ...member, round: 1 };
  const before = await t.query(guest.shared, host);
  const id = await t.mutation(internal.guests.beginTurn, {
    ...auth,
    voice: true,
  });
  assert.ok(id);
  assert.equal(
    await t.mutation(internal.guests.beginTurn, { ...auth, voice: true }),
    null,
  );
  assert.ok(await t.mutation(internal.guests.beginTurn, auth));
  assert.equal(
    await t.mutation(internal.guests.finishTurn, { ...auth, id }),
    false,
  );
  assert.deepEqual(await t.query(guest.shared, host), before);
  assert.equal((await t.query(guest.resume, member)).answer, null);
});

test("shared ideas show the same title and sorted names without identifying the host", async () => {
  const { t, host: outsider } = await setup();
  const title = "Picnic by the lagoon";
  const { roomId, invite, session } = await t.mutation(guest.create, {
    name: "Tola",
    title,
  });
  const other = await t.mutation(guest.join, { roomId, invite, name: "Ada" });
  const expected = {
    phase: "collecting",
    round: 1,
    entryOpen: true,
    progress: null,
    title,
    avatars: [0, 0],
    names: ["Ada", "Tola"],
  };
  for (const key of [session, other.session]) {
    const { viewer } = await t.mutation(guest.connect, {
      roomId,
      session: key,
    });
    assert.deepEqual(await t.query(guest.watch, { roomId, viewer }), expected);
  }
  const { viewer } = await t.mutation(guest.connect, outsider);
  assert.equal(await t.query(guest.watch, { roomId, viewer }), null);
});

test("profile edits preserve membership and only publish the paired name and avatar", async () => {
  const { t, host, member, invite } = await setup();
  const profile = { ...member, round: 1, name: " Ada ", avatar: 11 };
  for (const avatar of [-1, 12, 1.5])
    await assert.rejects(t.mutation(guest.profile, { ...profile, avatar }));
  await assert.rejects(t.mutation(guest.profile, { ...profile, round: 2 }));
  await assert.rejects(
    t.mutation(guest.profile, { ...profile, session: invite }),
  );
  await t.mutation(guest.profile, profile);
  const { viewer } = await t.mutation(guest.connect, host);
  const data = await t.query(guest.watch, { roomId: host.roomId, viewer });
  assert.deepEqual(data?.names, ["Ada", "Sam"]);
  assert.deepEqual(data?.avatars, [11, 0]);
  assert.equal((await t.query(guest.resume, member)).role, "guest");
});

test("Sol drafts stay private, survive recovery, reject stale writes and clear on confirmation", async () => {
  const { t, member, host, join } = await setup();
  const other = { roomId: host.roomId, session: (await join()).session };
  const body = JSON.stringify({
    draft: { time: null, budget: null, interest: null, details: {} },
    messages: [{ text: "Private example", mine: true }],
  });
  const payload = { ...member, round: 1, revision: 0, body };
  const before = await t.query(guest.shared, host);
  assert.equal(await t.mutation(guest.saveDraft, payload), 1);
  assert.deepEqual(await t.query(guest.shared, host), before);
  for (const person of [host, other]) {
    assert.equal((await t.query(guest.resume, person)).unfinished, undefined);
    const { viewer } = await t.mutation(guest.connect, person);
    assert.ok(
      !JSON.stringify(
        await t.query(guest.watch, { roomId: host.roomId, viewer }),
      ).includes("Private example"),
    );
  }
  assert.equal((await t.query(guest.resume, member)).answer, null);
  await assert.rejects(t.mutation(guest.saveDraft, payload));
  await assert.rejects(
    t.mutation(guest.saveDraft, { ...payload, round: 2, revision: 1 }),
  );
  await assert.rejects(
    t.mutation(guest.saveDraft, { ...payload, revision: 1, body: "{}" }),
  );
  const { token } = await t.mutation(guest.issueRecovery, member);
  const { session } = await t.mutation(guest.recover, {
    roomId: member.roomId,
    token,
  });
  const moved = { roomId: member.roomId, session };
  await assert.rejects(t.query(guest.resume, member));
  assert.deepEqual((await t.query(guest.resume, moved)).unfinished, {
    revision: 1,
    body,
  });
  await t.mutation(guest.save, { ...moved, round: 1, answer });
  assert.equal((await t.query(guest.resume, moved)).unfinished, undefined);
  await assert.rejects(t.mutation(guest.saveDraft, { ...payload, session }));
  assert.equal(
    await t.run(
      async (ctx) => (await ctx.db.query("solDrafts").collect()).length,
    ),
    0,
  );
});
