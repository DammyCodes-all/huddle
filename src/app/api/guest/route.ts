import { Temporal } from "@js-temporal/polyfill";
import { bestCity } from "../../../server/live";
import { location, outingDay } from "../../../server/location";
import { ConvexHttpClient } from "convex/browser";
import { ConvexError } from "convex/values";
import { NextRequest, NextResponse } from "next/server";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { messageLimit } from "../../../solLimits";
import { focuses } from "../../../server/solConversation";

const guests = api.guests;
const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
};
function fail(status: number) {
  return NextResponse.json(
    { error: "Request unavailable" },
    { status, headers },
  );
}
function cookieName(roomId: string) {
  return (
    (process.env.NODE_ENV === "production" ? "__Host-" : "") +
    "huddle-" +
    roomId
  );
}
function setSession(data: {
  roomId: Id<"rooms">;
  session: string;
  expiresAt: number;
  invite?: string;
}) {
  const { roomId, session, expiresAt, invite } = data;
  const response = NextResponse.json({ roomId, invite }, { headers });
  response.cookies.set(cookieName(roomId), session, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: new Date(expiresAt),
  });
  return response;
}

// Only forward explicitly selected fields. Never accept a session from a request body.
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  // TLS ends at the hosted preview proxy. Accept only the exact configured preview origin.
  const preview = process.env.CODEX_PREVIEW_HOST;
  const samePreview = preview && origin === "https://" + preview;
  if (
    !origin ||
    (!samePreview &&
      origin !== request.nextUrl.protocol + "//" + request.headers.get("host"))
  )
    return fail(403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return fail(415);
  const data = await request.json().catch(() => null);
  if (!data || typeof data !== "object") return fail(400);
  const { op, name, invite, token, round, answer } = data;

  try {
    if (op === "cities") {
      if (typeof data.query !== "string" || typeof data.country !== "string")
        return fail(400);
      const result = await bestCity(data.query, data.country);
      return NextResponse.json(result, { headers });
    }
    const url = process.env.NEXT_PUBLIC_CONVEX_URL;
    if (!url) return fail(503);
    const db = new ConvexHttpClient(url, { logger: false });
    if (op === "create") {
      const selected = location.safeParse(data.destination).data;
      if (
        !selected ||
        selected.currency !== data.destination.currency ||
        selected.digits !== data.destination.digits
      )
        return fail(400);
      const day = outingDay(data.destination.day, selected.zone, Date.now());
      if (
        !day ||
        (data.isIdea !== undefined && typeof data.isIdea !== "boolean") ||
        typeof name !== "string" ||
        (data.title !== undefined && typeof data.title !== "string") ||
        (data.isIdea && !data.title?.trim())
      )
        return fail(400);
      return setSession(
        await db.mutation(guests.create, {
          name,
          title: data.title,
          isIdea: data.isIdea,
          destination: { ...selected, day, stops: 1 },
        }),
      );
    }
    if (
      typeof data.roomId !== "string" ||
      !/^[a-z0-9]{16,64}$/.test(data.roomId)
    )
      return fail(400);
    const roomId = data.roomId as Id<"rooms">;
    const session = request.cookies.get(cookieName(roomId))?.value;
    if (
      session &&
      (op === "recover" ||
        op === "join" ||
        op === "claimEntry" ||
        op === "requestEntry")
    ) {
      // A valid membership must never be silently overwritten on a shared device.
      try {
        await db.query(guests.shared, { roomId, session });
        return fail(409);
      } catch (error) {
        if (
          !(error instanceof ConvexError) ||
          error.data !== "Access unavailable"
        )
          throw error;
      }
    }
    if (op === "recover") {
      if (typeof token !== "string") return fail(400);
      return setSession(await db.mutation(guests.recover, { roomId, token }));
    }
    if (op === "join") {
      if (typeof name !== "string" || typeof invite !== "string")
        return fail(400);

      return setSession(
        await db.mutation(guests.join, {
          roomId,
          name,
          invite,
          avatar: data.avatar,
        }),
      );
    }
    const admissionCookie = cookieName(roomId) + "-request";
    if (op === "requestEntry") {
      if (typeof name !== "string") return fail(400);
      const { token, code } = await db.mutation(guests.requestEntry, {
        roomId,
        name,
      });
      const response = NextResponse.json({ code }, { headers });
      response.cookies.set(admissionCookie, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/",
        maxAge: 600,
      });
      return response;
    }
    if (op === "claimEntry") {
      const token = request.cookies.get(admissionCookie)?.value;
      if (!token) return fail(403);
      const result = await db.mutation(guests.claimEntry, { roomId, token });
      return result ? setSession(result) : NextResponse.json(null, { headers });
    }
    if (!session) return fail(403);
    const auth = { roomId, session };
    switch (op) {
      case "voice": {
        if (
          data.consent !== true ||
          !Number.isSafeInteger(round) ||
          typeof data.audio !== "string" ||
          data.audio.length > 682668
        )
          return fail(400);
        const audio = Uint8Array.from(Buffer.from(data.audio, "base64")).buffer;
        const text = await db.action(api.solCheck.voice, {
          ...auth,
          round,
          consent: true,
          audio,
        });
        return NextResponse.json(text, { headers });
      }
      case "saveDraft":
        if (
          !Number.isSafeInteger(round) ||
          !Number.isSafeInteger(data.revision) ||
          typeof data.body !== "string" ||
          data.body.length > 200000
        )
          return fail(400);
        return NextResponse.json(
          await db.mutation(guests.saveDraft, {
            ...auth,
            round,
            body: data.body,
            revision: data.revision,
          }),
          { headers },
        );
      case "converse": {
        if (
          data.consent !== true ||
          (data.message !== null &&
            (typeof data.message !== "string" ||
              !data.message.trim() ||
              data.message.length > messageLimit)) ||
          (data.focus !== null &&
            (typeof data.focus !== "string" ||
              !(focuses as readonly string[]).includes(data.focus))) ||
          typeof data.draft !== "object" ||
          data.draft === null ||
          !Number.isSafeInteger(round)
        )
          return fail(400);
        const result = await db.action(api.solCheck.converse, {
          ...auth,
          round,
          message: data.message as string | null,
          ...(data.summary !== undefined ? { summary: data.summary } : {}),
          ...(data.previous !== undefined
            ? {
                previous: Array.isArray(data.previous)
                  ? data.previous
                  : [data.previous],
              }
            : {}),
          focus: data.focus as (typeof focuses)[number] | null,
          draft: data.draft,
          consent: true,
        });
        return NextResponse.json(result, { headers });
      }
      case "connect":
        return NextResponse.json(await db.mutation(guests.connect, auth), {
          headers,
        });
      case "resume":
        return NextResponse.json(await db.query(guests.resume, auth), {
          headers,
        });
      case "shared":
        return NextResponse.json(await db.query(guests.shared, auth), {
          headers,
        });
      case "issueRecovery": {
        const recovery = await db.mutation(guests.issueRecovery, auth);
        // The fragment stays out of HTTP paths, server logs and referrers.
        return NextResponse.json(
          {
            link: origin + "/recover#" + roomId + "." + recovery.token,
            expiresAt: recovery.expiresAt,
          },
          { headers },
        );
      }
      case "signOut":
        await db.mutation(guests.signOut, auth);
        return setSession({ roomId, session: "", expiresAt: 0 });
      case "myCosts":
        if (
          data.expected !== undefined &&
          (!Array.isArray(data.expected) ||
            data.expected.length > 10 ||
            data.expected.some((x: unknown) => typeof x !== "string"))
        )
          return fail(400);
        if (!Number.isSafeInteger(round) || !Number.isSafeInteger(data.expires))
          return fail(400);
        return NextResponse.json(
          await db.query(api.planning.mine, {
            ...auth,
            round,
            expires: data.expires,
            ...(data.expected ? { expected: data.expected } : {}),
          }),
          { headers },
        );
      case "browse":
      case "places":
      case "placeChange": {
        if (!Number.isSafeInteger(round)) return fail(400);
        const input = { ...auth, round };
        if (op === "placeChange") {
          if (
            typeof data.url !== "string" ||
            data.url.length > 180 ||
            !["save", "remove", "share"].includes(data.action)
          )
            return fail(400);
          await db.mutation(api.explore.change, {
            ...input,
            url: data.url,
            action: data.action,
          });
        }
        if (op === "browse") await db.mutation(api.explore.start, input);
        return NextResponse.json(await db.query(api.explore.read, input), {
          headers,
        });
      }
      case "admit":
        if (typeof data.id !== "string" || typeof data.allow !== "boolean")
          return fail(400);
        await db.mutation(guests.admit, {
          ...auth,
          id: data.id as Id<"admissions">,
          allow: data.allow,
        });
        break;
      case "myPlan":
      case "revise":
      case "rsvp":
        if (!Number.isSafeInteger(round)) return fail(400);
        if (op === "myPlan")
          return NextResponse.json(
            await db.query(api.decisions.myPlan, { ...auth, round }),
            { headers },
          );
        if (op === "revise")
          await db.mutation(api.decisions.revise, { ...auth, round });
        else {
          if (!["Going", "Maybe", "Can’t make it"].includes(data.reply))
            return fail(400);
          await db.mutation(api.decisions.rsvp, {
            ...auth,
            round,
            reply: data.reply,
          });
        }
        break;
      case "startDecision":
        if (data.slot !== undefined && !Number.isSafeInteger(data.slot))
          return fail(400);
        if (data.selected !== undefined && typeof data.selected !== "string")
          return fail(400);
        if (![round, data.expires, data.minutes].every(Number.isSafeInteger))
          return fail(400);
        await db.mutation(api.decisions.start, {
          ...auth,
          round,
          expires: data.expires,
          minutes: data.minutes,
          ...(data.slot !== undefined ? { slot: data.slot } : {}),
          ...(data.selected !== undefined ? { selected: data.selected } : {}),
        });
        break;
      case "respond":
      case "reopen":
        if (![round, data.version].every(Number.isSafeInteger))
          return fail(400);
        if (op === "respond") {
          if (data.choice !== null && !Number.isSafeInteger(data.choice))
            return fail(400);
          await db.mutation(api.decisions.respond, {
            ...auth,
            round,
            version: data.version,
            ...(Number.isSafeInteger(data.preferred)
              ? { preferred: data.preferred }
              : {}),
            choice: data.choice,
          });
        } else
          await db.mutation(api.decisions.reopen, {
            ...auth,
            round,
            version: data.version,
          });
        break;
      case "plan":
        if (!Number.isSafeInteger(round)) return fail(400);
        await db.mutation(api.planning.request, { ...auth, round });
        break;
      case "profile":
        if (
          !Number.isSafeInteger(round) ||
          typeof name !== "string" ||
          !Number.isInteger(data.avatar)
        )
          return fail(400);
        await db.mutation(guests.profile, {
          ...auth,
          round,
          name,
          avatar: data.avatar,
        });
        break;
      case "deadline": {
        if (!Number.isSafeInteger(round)) return fail(400);
        let deadline = null;
        if (data.time !== null) {
          const { destination } = await db.query(guests.resume, auth);
          if (
            !destination ||
            typeof data.time !== "string" ||
            !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(data.time) ||
            data.time.slice(0, 10) >= destination.day
          )
            return fail(400);
          try {
            deadline = Temporal.PlainDateTime.from(data.time).toZonedDateTime(
              destination.zone,
              { disambiguation: "reject" },
            ).epochMilliseconds;
            if (deadline <= Date.now()) return fail(400);
          } catch {
            return fail(400);
          }
        }
        await db.mutation(guests.deadline, { ...auth, round, deadline });
        break;
      }
      case "freeze":
        if (![round, data.count, data.deadline].every(Number.isSafeInteger))
          return fail(400);
        await db.mutation(guests.freeze, {
          ...auth,
          round,
          count: data.count,
          deadline: data.deadline,
        });
        break;
      case "closeEntry":
        if (!Number.isSafeInteger(round)) return fail(400);
        await db.mutation(guests.closeEntry, { ...auth, round });
        break;
      case "save":
        if (
          !Number.isSafeInteger(round) ||
          typeof answer?.availability !== "string" ||
          !(
            answer.trip ||
            answer.budgetNaira === "flexible" ||
            Number.isSafeInteger(answer.budgetNaira)
          )
        )
          return fail(400);
        await db.mutation(guests.save, {
          ...auth,
          round,
          answer: {
            availability: answer.availability,
            budgetNaira: answer.budgetNaira,
            details: answer.details,
            trip: answer.trip,
          },
        });
        break;
      default:
        return fail(400);
    }
    return NextResponse.json({ ok: true }, { headers });
  } catch (error) {
    if (
      error instanceof ConvexError &&
      error.data === "This decision is unavailable. Check the room."
    )
      return fail(412);
    if (error instanceof ConvexError && error.data === "Entry closed")
      return fail(410);
    if (error instanceof ConvexError && error.data === "Room full")
      return fail(422);
    if (error instanceof ConvexError && error.data === "Search limit")
      return fail(429);
    // Convex validation errors may contain input. Keep them out of responses and logs.
    return fail(error instanceof ConvexError ? 403 : 503);
  }
}
