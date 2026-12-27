// Run against a production build connected to the anonymous local Convex backend.
import assert from "node:assert/strict";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api.js";

const origin = "http://127.0.0.1:3101";
const db = new ConvexHttpClient("http://127.0.0.1:3210", { logger: false });

function client() {
  let cookie = "";
  return async (op, fields, status = 200) => {
    const response = await fetch(origin + "/api/guest", {
      method: "POST",
      headers: { origin, cookie, "content-type": "application/json" },
      body: JSON.stringify({ op, ...fields }),
    });
    assert.equal(response.status, status, op);
    assert.match(response.headers.get("cache-control"), /no-store/);
    const session = response.headers.get("set-cookie");
    if (session) {
      assert.match(session, /HttpOnly/i);
      cookie = session.split(";")[0];
    }
    return response.json();
  };
}

const host = client(),
  guest = client(),
  outsider = client();
const title = "Picnic";
const destination = {
  city: "Lagos",
  country: "NG",
  currency: "NGN",
  digits: 2,
  lat: 6.45,
  lon: 3.39,
  zone: "Africa/Lagos",
  day: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
};
const plan = { name: "Tola", title, isIdea: true };
await host("create", plan, 400);
for (const title of [undefined, "", "  ", 42])
  await host("create", { ...plan, destination, title }, 400);
await host("create", { ...plan, destination, isIdea: "false" }, 400);
for (const day of [undefined, "2000-01-01", "2030-02-30"])
  await host("create", { ...plan, destination: { ...destination, day } }, 400);
const invitation = await host("create", { ...plan, destination });
assert.deepEqual(Object.keys(invitation).sort(), ["invite", "roomId"]);
const { roomId } = invitation;
await guest("join", { ...invitation, name: "Ada" });
await outsider("connect", { roomId }, 403);
const watch = (viewer) => db.query(api.guests.watch, { roomId, viewer });
assert.equal(await watch(invitation.invite), null);
const trip = {
  from: 720,
  until: 900,
  currency: "NGN",
  budgetMinor: 254500,
  interest: "park",
  travel: null,
};
await guest("save", {
  roomId,
  round: 1,
  answer: { availability: "Afternoon", trip },
});
assert.equal((await host("resume", { roomId })).answer, null);
assert.deepEqual((await guest("resume", { roomId })).answer.trip, trip);
for (const member of [host, guest]) {
  const { viewer } = await member("connect", { roomId });
  assert.deepEqual(await watch(viewer), {
    title,
    avatars: [0, 0],
    names: ["Ada", "Tola"],
    phase: "collecting",
    round: 1,
    entryOpen: true,
    progress: null,
  });
}
console.log("Shared idea, private availability and local date checks passed.");
