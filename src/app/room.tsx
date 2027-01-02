"use client";
import {
  FirstPaint,
  Opening,
  Progress,
  RoomNotice,
  type PendingAction,
} from "./progress";
import { isRoomPath, sharePath } from "../social";
import { CheckIn, deadlineText } from "./check-in";
import { Explore } from "./explore";
import { WelcomeIcon } from "./welcome-icon";
import { WaitingRoom } from "./waiting-room";
import "./waiting-room.css";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useQuery, useConvexConnectionState } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import {
  categories,
  questions,
  defaultFirm,
  type Details,
  type Category,
} from "../details";
import { Destination, localDay } from "./destination";
import { ShareActions, message as inviteMessage } from "./share-actions";
import { Invitation } from "./invitation";
import { RoomPreview } from "./room-preview";
import { Welcome, type WelcomeArt, type Entry } from "./welcome";
import w from "./welcome.module.css";
import { Voice } from "./voice";
import { Chat, useUpdates, appendHistory } from "./room-updates";
import { ConfirmedPlan, Admission } from "./confirmed-plan";
import { GroupMatch } from "./group-match";
import { FindArea } from "./outing";
import type { Location } from "../server/location";
import { checkpoint, type Checkpoint } from "../solCheckpoint";
import { Conversation } from "./conversation";
import s from "./room.module.css";

const icons = {
  arrow: "M4 12h16m-6-6 6 6-6 6",
  lock: "M6 10h12v11H6z M8 10V7a4 4 0 0 1 8 0v3m-4 5v2",
  copy: "M9 9h11v12H9z M15 6V3H4v12h2",
  person:
    "M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2 M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  group:
    "M2 20v-1a6 6 0 0 1 12 0v1M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 3.2a4 4 0 0 1 0 7.6M17 13.4a6 6 0 0 1 5 5.6v1",
  link: "M9 15l6-6M9 7l2-2a5.65 5.65 0 0 1 8 8l-2 2m-2 2-2 2a5.65 5.65 0 0 1-8-8l2-2",
  plus: "M12 4v16M4 12h16",
  help: "M9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3v.1M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0",
};
function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={icons[name]} />
    </svg>
  );
}
type Private = FunctionReturnType<typeof api.guests.resume>;
type Access = FunctionReturnType<typeof api.guests.connect>;
type Invite = { roomId: Id<"rooms">; invite?: string };
export type Identity = Private & Access & Invite;
function fromHash(hash: string): Invite | null {
  const match = /^#room=([a-z0-9]{16,64})(?:\.([a-f0-9]{64}))?$/.exec(hash);
  return match ? { roomId: match[1] as Id<"rooms">, invite: match[2] } : null;
}
function invitation({ roomId, invite }: Invite) {
  return (
    location.origin +
    sharePath("room") +
    "#room=" +
    roomId +
    (invite ? "." + invite : "")
  );
}
class RequestError extends Error {
  status: number;
  constructor(status: number) {
    super("Request failed");
    this.status = status;
  }
}
async function send<T>(op: string, data: object): Promise<T> {
  const response = await fetch("/api/guest", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ op, ...data }),
    signal: AbortSignal.timeout(
      op === "voice" ? 35000 : op === "converse" ? 30000 : 12000,
    ),
  });
  if (!response.ok) throw new RequestError(response.status);
  return response.json();
}
function errorMessage(error: unknown) {
  if (error instanceof RequestError) {
    if (error.status === 412)
      return "This decision changed. Check the latest round before responding.";
    if (error.status === 429)
      return "Search is cooling down or today’s development limit was reached. Try again later.";
    if (error.status === 403)
      return "This link or session is unavailable. Check with the host or use your private recovery link.";
    if (error.status === 409)
      return "You already have a session here. Reopen the room to continue.";
  }
  return "Couldn’t reach Huddle. Check your connection and try again.";
}
async function resume(link: Invite): Promise<Identity> {
  const auth = { roomId: link.roomId };
  const access = await send<Access>("connect", auth);
  const me = await send<Private>("resume", auth);
  return { ...link, ...access, ...me };
}
function Action({
  children,
  pending,
  disabled,
}: {
  disabled?: boolean;
  children: ReactNode;
  pending?: boolean;
}) {
  return (
    <button
      disabled={pending || disabled}
      className={s.primary}
      aria-busy={pending || undefined}
    >
      {pending ? <Progress>Saving reply…</Progress> : children}
      {!pending && <Icon name="arrow" />}
    </button>
  );
}

export default function Huddle({ art }: { art: WelcomeArt }) {
  const [screen, open] = useState<
    "joined" | "profile" | "host" | "recovery" | "returning"
  >();
  const [failure, fail] = useState<"closed" | "full" | "invalid">();
  const [me, setMe] = useState<Identity>();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [step, setStep] = useState<Entry>("welcome");
  const [day, setDay] = useState("");
  const [city, setCity] = useState<Location & { region?: string }>();
  const [preview, setPreview] = useState(false);
  const [hostName, setHostName] = useState("");
  const [outingTitle, setOutingTitle] = useState("");
  const titleInput = useRef<HTMLInputElement>(null);
  const join = step === "join";
  const [loading, setLoading] = useState(false);
  const [resumeError, setResumeError] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    const link = fromHash(location.hash);
    if (!link && location.hash.startsWith("#room=")) {
      setStep("join");
      fail("invalid");
    }
    if (link) {
      setLoading(true);
      resume(link)
        .then((m) => {
          // Restoring an existing session is not a new check-in.
          if (current) setMe(m);
        })
        .catch((e) => {
          if (!current) return;
          // A network failure tells us nothing about membership.
          if (!(e instanceof RequestError && e.status === 403)) {
            setResumeError(errorMessage(e));
            return;
          }
          setInvite(link);
          setStep("join");
          if (!link.invite) setError(errorMessage(e));
        })
        .finally(() => {
          if (current) setLoading(false);
        });
    }
    const reload = () => location.reload();
    window.addEventListener("hashchange", reload);
    return () => {
      current = false;
      window.removeEventListener("hashchange", reload);
    };
  }, []);
  async function enter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const form = new FormData(e.currentTarget);
    if (pending) return;
    const name = preview ? hostName : String(form.get("name") ?? "").trim();
    const title = outingTitle.trim();
    if (!name || (!join && !title))
      return setError("Please fill in each field.");
    if (!join) {
      if (!city) return setError("Choose an outing city.");
      if (!day || day < localDay(city.zone))
        return setError("Pick today or a later date.");
      if (!preview) {
        setHostName(name);
        setPreview(true);
        return;
      }
    }
    setPending(true);
    try {
      let link = invite;
      if (join) {
        if (!link?.invite) {
          const value = String(form.get("link")).trim();
          const url = URL.canParse(value) ? new URL(value) : null;
          link =
            url && url.origin === location.origin && isRoomPath(url.pathname)
              ? fromHash(url.hash)
              : null;
          if (
            link &&
            url &&
            [sharePath("plan"), sharePath("invite")].includes(url.pathname)
          ) {
            setLoading(true);
            location.assign(url.href);
            return;
          }
          if (!link?.invite)
            return setError("Paste the full room invitation from your friend.");
        }
        try {
          await send("join", {
            ...link,
            name,
            avatar: Number(form.get("avatar")),
          });
          open("joined");
        } catch (e) {
          if (e instanceof RequestError && [410, 422, 403].includes(e.status))
            return fail(
              e.status === 410
                ? "closed"
                : e.status === 422
                  ? "full"
                  : "invalid",
            );
          if (!(e instanceof RequestError && e.status === 409)) throw e;
          open("returning");
        }
      } else if (city) {
        const { region: _region, ...place } = city;
        link = await send<Invite>("create", {
          name,
          title,
          isIdea: step === "idea",
          destination: { ...place, day, stops: 1 },
        });
      }
      if (!link) return;
      history.replaceState(null, "", invitation(link));
      // Creation/join already committed. A failed read must never resubmit it.
      setLoading(true);
      try {
        setMe(await resume(link));
      } catch (e) {
        setResumeError(errorMessage(e));
      } finally {
        setLoading(false);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }
  if (loading || resumeError) return <FirstPaint pending error={resumeError} />;
  if (!me && preview && city)
    return (
      <RoomPreview
        art={art}
        city={city}
        title={outingTitle.trim()}
        day={day}
        pending={pending}
        error={error}
        create={enter}
        edit={() => {
          setError("");
          setPreview(false);
          requestAnimationFrame(() => titleInput.current?.focus());
        }}
      />
    );
  if (
    !me &&
    join &&
    invite &&
    !invite.invite &&
    [sharePath("plan"), sharePath("invite")].includes(location.pathname)
  )
    return <Admission roomId={invite.roomId} send={send} />;
  if (!me && join)
    return (
      <CheckIn
        failure={failure}
        send={send}
        enter={enter}
        manual={!invite?.invite}
        pending={pending}
        error={error}
        back={() => location.assign("/")}
      />
    );
  if (!me)
    return (
      <FirstPaint>
        <Welcome
          art={art}
          step={step}
          pending={pending}
          choose={(next) => {
            setStep(next);
            setHostName("");
            setOutingTitle("");
            setDay("");
            setError("");
            setCity(undefined);
            setInvite(null);
            if (invite) history.replaceState(null, "", "/");
          }}
        >
          <section className={s.panel + " " + w.card} aria-label="Room details">
            <form key={step} onSubmit={enter}>
              <fieldset disabled={pending}>
                <label>
                  Your name
                  <div className={s.field}>
                    <Icon name="person" />
                    <input
                      name="name"
                      defaultValue={hostName}
                      required
                      maxLength={40}
                      placeholder="e.g. Tobi"
                      autoComplete="nickname"
                    />
                  </div>
                </label>
                <label>
                  {step === "idea" ? "Your outing idea" : "Outing name"}
                  <div className={s.field}>
                    <Icon name="group" />
                    <input
                      required
                      name="title"
                      ref={titleInput}
                      value={outingTitle}
                      onChange={(e) => setOutingTitle(e.target.value)}
                      aria-describedby="title-count"
                      placeholder={
                        step === "idea"
                          ? "e.g. Picnic or Dinner at Terra Kulture"
                          : "e.g. Saturday plans"
                      }
                      maxLength={48}
                    />
                  </div>
                  <span
                    id="title-count"
                    aria-hidden="true"
                    className={w.counter}
                  >
                    {outingTitle.length} / 48 characters
                  </span>
                </label>

                {city ? (
                  <Destination
                    city={city}
                    day={day}
                    select={(value) => {
                      setDay(value);
                      setError("");
                    }}
                    change={() => {
                      setCity(undefined);
                      setDay("");
                      setError("");
                    }}
                  />
                ) : (
                  <FindArea onPick={setCity} />
                )}
              </fieldset>
              {error && <p role="alert">{error}</p>}
              {city && (
                <button type="submit" disabled={pending || !day}>
                  Preview room
                </button>
              )}
            </form>
          </section>
        </Welcome>
      </FirstPaint>
    );
  return (
    <Session
      key={me.viewer}
      preview={preview}
      enter={() => setPreview(false)}
      screen={screen}
      update={(profile) => setMe({ ...me, ...profile })}
      back={() => open(undefined)}
      me={me}
      open={open}
      setSaved={(answer) => setMe({ ...me, answer })}
    />
  );
}
function PrivateLayout({ children }: { children: ReactNode }) {
  const help = useRef<HTMLDialogElement>(null);
  return (
    <main className={s.page}>
      <div className={s.scenery} />
      <header className={s.header}>
        <a href="/" aria-label="Huddle home">
          <img width="146" src="/brand/peekaboo-light.svg" alt="Huddle" />
        </a>
        <button className={s.help} onClick={() => help.current?.showModal()}>
          <Icon name="help" />
          How it works
        </button>
      </header>
      <div className={s.stage}>
        <section className={s.intro + " " + s.roomIntro}>
          <h1>
            Gather
            <br />
            <em>your crew.</em>
          </h1>
          <p>
            One shared room. A little space for everyone to answer privately.
          </p>
        </section>

        <section className={s.panel} aria-label="Huddle room">
          {children}{" "}
        </section>
      </div>
      <dialog className={s.dialog} ref={help} aria-label="How it works">
        <h2>How it works</h2>
        <ol>
          <li>Start a room and send friends the invite link.</li>
          <li>Answer privately. Include your ride home in your budget.</li>
          <li>Come back anytime to see how many friends are ready.</li>
        </ol>
        <p>
          Names are visible. Answers stay private, though small groups may guess
          who replied. A reply doesn’t commit you to going.
        </p>
        <button className={s.primary} onClick={() => help.current?.close()}>
          Got it
        </button>
      </dialog>
    </main>
  );
}

type Snapshot = NonNullable<FunctionReturnType<typeof api.guests.watch>>;
type RoomProps = {
  me: Identity;
  open: (screen: "profile" | "host" | "recovery") => void;
  setSaved: (answer: Identity["answer"]) => void;
};

// Keep one verified subscription across check-in, controls and the room.
function Session({
  preview,
  enter,
  screen,
  update,
  back,
  ...props
}: RoomProps & {
  preview: boolean;
  enter: () => void;
  screen?: "joined" | "returning" | "profile" | "host" | "recovery";
  update: (profile: Pick<Identity, "name" | "avatar">) => void;
  back: () => void;
}) {
  const { me } = props;
  // Serialize private writes across screen changes. A stale tab cannot replace
  // a newer checkpoint, and a delayed write cannot recreate a confirmed draft.
  const [draftSync] = useState(() => ({
    revision: me.unfinished?.revision ?? 0,
    latest: me.unfinished
      ? checkpoint.parse(JSON.parse(me.unfinished.body))
      : undefined,
    queue: Promise.resolve(),
  }));
  const [draftStatus, setDraftStatus] = useState("");
  function autosave(value: Checkpoint) {
    if (me.answer || JSON.stringify(value) === JSON.stringify(draftSync.latest))
      return;
    draftSync.latest = value;
    setDraftStatus("Saving draft…");
    draftSync.queue = draftSync.queue.then(async () => {
      if (value !== draftSync.latest) return;
      try {
        draftSync.revision = await send<number>("saveDraft", {
          roomId: me.roomId,
          round: me.round,
          revision: draftSync.revision,
          body: JSON.stringify(value),
        });
        if (value === draftSync.latest) setDraftStatus("Draft saved");
      } catch {
        if (value === draftSync.latest) setDraftStatus("Draft not synced");
      }
    });
  }

  const data = useQuery(api.guests.watch, {
    roomId: me.roomId,
    viewer: me.viewer,
  });
  const { isWebSocketConnected } = useConvexConnectionState();
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, me.expiresAt - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [me.expiresAt]);
  if (expired || data === null)
    return (
      <RoomNotice title="Session ended">
        Use your private recovery link or return to your active device.
      </RoomNotice>
    );
  if (!data) return <Opening />;
  if (preview && me.role === "host" && me.invite) {
    const notice = !isWebSocketConnected
      ? "Connecting to Huddle…"
      : !data.entryOpen || data.phase !== "collecting"
        ? "Entry is closed."
        : data.names.length >= 12
          ? "The room is full."
          : "";
    return (
      <Invitation
        link={notice ? undefined : invitation(me)}
        notice={notice}
        enter={enter}
      />
    );
  }
  if (screen)
    return (
      <CheckIn
        me={me}
        data={data}
        screen={screen}
        send={send}
        update={update}
        back={back}
      />
    );
  return (
    <Room
      {...props}
      unfinished={me.answer ? undefined : draftSync.latest}
      autosave={autosave}
      draftStatus={draftStatus}
      snapshot={data}
      isWebSocketConnected={isWebSocketConnected}
    />
  );
}

function Room({
  me,
  open,
  setSaved,
  snapshot,
  unfinished,
  autosave,
  draftStatus,
  isWebSocketConnected,
}: RoomProps & {
  snapshot: Snapshot;
  unfinished?: Checkpoint;
  autosave: (draft: Checkpoint) => void;
  draftStatus: string;
  isWebSocketConnected: boolean;
}) {
  const { roomId, viewer } = me;
  // The HTTP acknowledgement can arrive before the subscription advances.
  const [answered, setAnswered] = useState<number>();
  const data =
    snapshot.decision && answered === snapshot.decision.current.version
      ? { ...snapshot, decision: { ...snapshot.decision, submitted: true } }
      : snapshot;
  const [hiddenResult, hideResult] = useState<number>();
  const [adjust, setAdjust] = useState<{ index: number; version: number }>();
  const historyKey = "huddle:sol:" + roomId + ":" + viewer.slice(-16);
  const updates = useUpdates(
    () => hideResult(undefined),
    data?.decision,
    data?.reveal?.options.length ? data.reveal.expires : undefined,
    !!data && data.round !== me.round,
  );
  const [exploring, setExploring] = useState(
    () => location.pathname === sharePath("explore"),
  );
  const canExplore =
    !!me.destination &&
    data?.phase === "collecting" &&
    data.round === me.round &&
    !data.frozenCount &&
    !data.searching &&
    !data.reveal;
  // Copying the browser URL should preview the shared activity. Never put a
  // guest's response, private chat or invitation key in a request path.
  const stage = data?.decision?.current.stage;
  const activity =
    stage === "confirmed"
      ? "plan"
      : stage === "vote" || stage === "runoff"
        ? "vote"
        : exploring && canExplore
          ? "explore"
          : "room";
  useEffect(() => {
    if (!data || !fromHash(location.hash)) return;
    const path = sharePath(activity);
    const hash = activity === "plan" ? "#room=" + roomId : location.hash;
    if (location.pathname !== path || location.hash !== hash)
      history.replaceState(null, "", path + hash);
  }, [activity, !!data, roomId]);
  const [step, setStep] = useState<
    "trip" | "detail" | "room" | "time" | "budget" | "review"
  >("room");
  const [availability, setTime] = useState(me.answer?.availability ?? "");
  const [amount, setAmount] = useState(
    typeof me.answer?.budgetNaira === "number"
      ? String(me.answer.budgetNaira)
      : "",
  );
  const [flexible, setFlexible] = useState(
    me.answer?.budgetNaira === "flexible",
  );
  const [details, setDetails] = useState<Details>({});
  const [category, setCategory] = useState<Category>("origin");
  const [description, setDescription] = useState("");
  const [firm, setFirm] = useState(false);
  function editDetail(key: Category) {
    setCategory(key);
    setDescription(details[key]?.text ?? "");
    setFirm(details[key]?.firm ?? defaultFirm(key));
    setError("");
    setStep("detail");
  }
  const dest = me.destination;
  const saved = me.answer;
  const [voiceActive, setVoiceActive] = useState(false);
  const [hint, setHint] = useState("");
  const [completeBudget, setCompleteBudget] = useState(false);
  const [editing, setEditing] = useState(false);
  function startReply() {
    setHint("");
    setMessage("");
    setError("");

    setDetails(saved?.details ?? {});
    setTime(saved?.availability ?? "");
    setAmount(
      typeof saved?.budgetNaira === "number" ? String(saved.budgetNaira) : "",
    );
    setFlexible(saved?.budgetNaira === "flexible");
    setCompleteBudget(!!saved);
    setEditing(false);
    setStep(dest ? "trip" : saved ? "review" : "time");
  }
  function transcribe(audio: string) {
    return send<string | null>("voice", {
      roomId,
      round: me.round,
      consent: true,
      audio,
    });
  }
  const [error, setError] = useState("");
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null,
  );
  const pending = !!pendingAction;
  const [message, setMessage] = useState("");

  const sheet = useRef<HTMLDialogElement>(null);
  const [panel, setPanel] = useState<"invite" | "profile" | "close">("profile");
  function show(panel: "invite" | "profile" | "close") {
    setPanel(panel);

    setMessage("");
    setError("");
    sheet.current?.showModal();
  }

  if (data.round !== me.round)
    return (
      <RoomNotice
        title="Suggestions are open again"
        retry="Join the new round"
        updates={
          <>
            {updates.bell}
            {updates.panel}
          </>
        }
      >
        Everyone gets a fresh reply. Check your limits and include your ride
        home.
      </RoomNotice>
    );
  if (data.decision?.winner && dest)
    return (
      <ConfirmedPlan
        key={roomId + me.round}
        me={me}
        dest={dest}
        winner={data.decision.winner}
        title={data.title}
        late={!data.decision.eligible}
        requests={data.requests}
        connected={isWebSocketConnected}
        send={send}
        bell={updates.bell}
        panel={updates.panel}
      />
    );
  const round = me.round;
  const collecting = data.phase === "collecting" && round === data.round;
  const editable = collecting && !data.frozenCount;
  const budget = flexible ? "flexible" : Number(amount);
  async function perform(
    key: string,
    label: string,
    task: () => Promise<void>,
  ) {
    if (pending) return;
    setPendingAction({ key, label });
    setError("");
    setMessage("");
    try {
      await task();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPendingAction(null);
    }
  }
  function next(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (voiceActive || pending || !editable) return;
    setError("");
    setMessage("");
    if (step === "time") {
      if (!availability.trim()) return setError("Enter when you’re free.");
      setStep(completeBudget ? "review" : "budget");
    } else if (step === "budget") {
      if (!flexible && !/^\d{1,9}$/.test(amount))
        return setError("Enter a whole amount or choose flexible.");
      setCompleteBudget(true);
      setHint("");
      setStep("review");
    } else if (step === "detail") {
      const changed = { ...details };
      if (description.trim())
        changed[category] = { text: description.trim(), firm };
      else delete changed[category];
      setDetails(changed);
      setStep("review");
    } else if (step === "review")
      void perform("save", "Saving your reply…", async () => {
        const answer = {
          availability: availability.trim(),
          budgetNaira: budget as number | "flexible",
          details,
        };
        await send("save", {
          roomId,
          round,
          answer,
        });
        setSaved(answer);
        setStep("room");
        setMessage("");
      });
  }
  if (step === "room" || data.decision) {
    const invite =
      data.entryOpen && me.invite && data.names.length < 12
        ? invitation(me)
        : undefined;
    const date = dest
      ? new Intl.DateTimeFormat("en-GB", {
          weekday: "long",
          day: "numeric",
          month: "long",
          timeZone: "UTC",
        }).format(new Date(dest.day)) +
        " · " +
        dest.city
      : undefined;
    const host = me.role === "host" && collecting;
    const plan =
      dest && host
        ? () =>
            perform("plan", "Starting the search…", async () => {
              await send("plan", { roomId, round });
            })
        : undefined;
    if (
      dest &&
      (collecting || data.decision) &&
      data.reveal &&
      data.reveal.expires !== hiddenResult
    ) {
      const result = data.reveal;
      const decision = data.decision;
      if (
        adjust &&
        decision?.current.stage === "review" &&
        decision.current.version === adjust.version &&
        !decision.submitted &&
        decision.eligible
      ) {
        const first = decision.current.choices[0]!;
        return (
          <Chat
            historyKey={historyKey}
            name={result.options[first]!.name}
            suggestion={
              adjust.index === first
                ? ""
                : "Could we try " +
                  result.options[adjust.index]!.name +
                  " instead?"
            }
            cancel={() => setAdjust(undefined)}
            blocked={pending || !isWebSocketConnected}
            pending={pending}
            error={isWebSocketConnected ? error : "Reconnecting…"}
            transcribe={transcribe}
            confirm={(text) =>
              perform("request", "Sending your request…", async () => {
                const options = result.options;
                let preferred = options.findIndex((o) =>
                  text.toLowerCase().includes(o.name.toLowerCase()),
                );
                if (preferred < 0 && /later|earlier/i.test(text)) {
                  const direction = /later/i.test(text) ? 1 : -1;
                  preferred = options.findIndex(
                    (o) => (o.start - options[first]!.start) * direction > 0,
                  );
                } else if (
                  preferred < 0 &&
                  /cheap|cost|budget|fare|price/i.test(text)
                ) {
                  const prices = await send<
                    FunctionReturnType<typeof api.planning.mine>
                  >("myCosts", { roomId, round, expires: result.expires });
                  const totals = prices?.map((c) =>
                    c.travelMinor === null || c.admissionMinor === null
                      ? Infinity
                      : c.travelMinor + c.admissionMinor,
                  );
                  if (totals && Math.min(...totals) < totals[first]!)
                    preferred = totals.indexOf(Math.min(...totals));
                }
                await send("respond", {
                  roomId,
                  round,
                  version: adjust.version,
                  choice: null,
                  ...(preferred >= 0 && preferred !== first
                    ? { preferred }
                    : {}),
                });
                setAnswered(adjust.version);
                setAdjust(undefined);
              })
            }
          />
        );
      }
      return (
        <>
          {updates.panel}
          <GroupMatch
            title={data.title}
            key={result.expires + "-" + (data.decision?.current.version ?? 0)}
            controls={{
              host: me.role === "host",
              decision: data.decision,
              bell: updates.bell,
              busy: pendingAction,
              adjust: (index) => {
                updates.clear();
                setAdjust({ index, version: decision!.current.version });
              },
              act: (op, payload) =>
                perform(
                  op,
                  op === "startDecision"
                    ? "Starting review…"
                    : op === "respond"
                      ? "Sending your response…"
                      : "Reopening the room…",
                  async () => {
                    await send(op, { roomId, round, ...payload });
                    if (op === "respond")
                      setAnswered(decision?.current.version);
                  },
                ),
            }}
            result={result}
            dest={dest}
            back={() => hideResult(result.expires)}
            retry={plan}
            review={editable ? startReply : undefined}
            blocked={pending || !isWebSocketConnected}
            error={isWebSocketConnected ? error : "Reconnecting…"}
            loading={pendingAction}
            readCosts={() =>
              send("myCosts", {
                roomId,
                round,
                expires: result.expires,
                expected: [...result.options, ...(result.more ?? [])].map(
                  (o) => o.url,
                ),
              })
            }
          />
        </>
      );
    }

    if (exploring && canExplore && dest)
      return (
        <Explore
          destination={dest}
          date={date!}
          back={() => setExploring(false)}
          request={(op, payload) => send(op, { roomId, round, ...payload })}
        />
      );
    return (
      <div className="waiting decision-room">
        {updates.panel}
        <WaitingRoom
          bell={updates.bell}
          decision={data.decision}
          remaining={updates.remaining}
          title={data.title}
          date={date}
          name={me.name}
          avatar={me.avatar ?? 0}
          host={host}
          roster={data.names.map((n, i) => [n, data.avatars[i] ?? 0])}
          ready={data.progress?.ready}
          saved={!!saved}
          searching={!!data.searching}
          closed={!data.entryOpen}
          frozen={data.frozenCount}
          deadline={
            dest && data.deadline
              ? deadlineText(data.deadline, dest.zone)
              : undefined
          }
          connected={isWebSocketConnected}
          busy={pending}
          loading={pendingAction ?? undefined}
          editable={editable}
          result={!!data.reveal}
          sharing={invite ? <ShareActions link={invite} /> : undefined}
          explore={
            canExplore && dest ? (
              <button
                className="subAction"
                disabled={pending}
                onClick={() => setExploring(true)}
              >
                <WelcomeIcon name="pin" />
                Explore places
              </button>
            ) : undefined
          }
          onInvite={invite ? () => show("invite") : undefined}
          onReply={startReply}
          onProfile={() => show("profile")}
          onControls={() => open("host")}
          onClose={() => show("close")}
          onPlan={data.reveal ? undefined : plan}
        >
          {error && <p role="alert">{error}</p>}
          {me.role === "host" && data.frozenCount && !data.decision?.winner && (
            <button
              className="secondary"
              disabled={pending || !isWebSocketConnected}
              aria-busy={pendingAction?.key === "reopen" || undefined}
              onClick={() => {
                if (confirm("Open entry and ask everyone to reply again?"))
                  void perform("reopen", "Opening a new round…", async () => {
                    await send("reopen", {
                      roomId,
                      round,
                      version: data.decision?.current.version ?? 0,
                    });
                  });
              }}
            >
              {pendingAction?.key === "reopen" ? (
                <Progress>{pendingAction.label}</Progress>
              ) : (
                "Start a new round"
              )}
            </button>
          )}
          {dest && data.reveal && (
            <button className="primary" onClick={() => hideResult(undefined)}>
              {data.decision?.winner
                ? "See group choice"
                : updates.voting &&
                    data.decision?.eligible &&
                    !data.decision.submitted
                  ? "Vote on the map"
                  : data.decision
                    ? "Back to map"
                    : "View search result"}
            </button>
          )}
        </WaitingRoom>
        <dialog ref={sheet} aria-labelledby="room-action">
          {panel === "invite" ? (
            <>
              <h2 id="room-action">Invite friends</h2>
              {invite ? (
                <>
                  <p>{inviteMessage}</p>
                  <ShareActions link={invite} />
                </>
              ) : (
                <p>Entry is unavailable.</p>
              )}
            </>
          ) : panel === "close" ? (
            <>
              <h2 id="room-action">Close entry?</h2>
              <p>
                New friends won’t be able to join. People already here can still
                reply. You can’t undo this.
              </p>
              {error && <p role="alert">{error}</p>}
              <button
                className="primary"
                disabled={pending}
                aria-busy={pendingAction?.key === "closeEntry" || undefined}
                onClick={() => {
                  void perform("closeEntry", "Closing entry…", async () => {
                    await send("closeEntry", { roomId, round });
                    sheet.current?.close();
                  });
                }}
              >
                {pendingAction?.key === "closeEntry" ? (
                  <Progress>{pendingAction.label}</Progress>
                ) : (
                  "Confirm closing entry"
                )}
              </button>
            </>
          ) : (
            <>
              <h2 id="room-action">Your profile</h2>
              <button className="primary" onClick={() => open("profile")}>
                Edit my profile
              </button>
              <button className="secondary" onClick={() => open("recovery")}>
                Switch devices
              </button>
            </>
          )}
          <button
            className="secondary"
            disabled={pending}
            onClick={() => sheet.current?.close()}
          >
            Back to room
          </button>
        </dialog>
      </div>
    );
  }
  if (dest && step === "trip") {
    return (
      <Conversation
        unfinished={unfinished}
        autosave={autosave}
        draftStatus={draftStatus}
        opening={data?.solOpening}
        dest={dest}
        saved={saved}
        pending={pending}
        editable={editable}
        error={error}
        converse={({ message, focus, draft, previous, summary }) =>
          send("converse", {
            roomId,
            round,
            message,
            focus,
            previous,
            summary,
            draft,
            consent: true,
          })
        }
        transcribe={transcribe}
        onBack={() => {
          setError("");
          setStep("room");
        }}
        onSave={(answer, messages) => {
          if (pending || !editable) return;
          void perform("save", "Saving your reply…", async () => {
            await send("save", { roomId, round, answer });

            appendHistory(historyKey, messages);
            setSaved(answer);
            setStep("room");
          });
        }}
      />
    );
  }
  return (
    <PrivateLayout>
      <form data-arrive="" onSubmit={next} key={step} autoComplete="off">
        <div className={s.banner}>
          <span className={s.badge}>
            <Icon name="lock" />
            Only you
          </span>
          <span>Sol</span>
        </div>
        {step === "detail" ? (
          <>
            <h2>{questions[category][0]}</h2>
            <label>
              {questions[category][1]}
              <input
                maxLength={160}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
            <Voice
              onActive={setVoiceActive}
              key={category + me.round}
              prompt={questions[category][0]}
              limit={160}
              disabled={pending || !editable}
              apply={setDescription}
              transcribe={transcribe}
            />
            {category === "dealBreakers" ? (
              <p>These are always firm.</p>
            ) : (
              <label className={s.check}>
                <input
                  type="checkbox"
                  checked={firm}
                  onChange={(e) => setFirm(e.target.checked)}
                />
                This is a firm requirement
              </label>
            )}
            <p>Clear the field to remove it. Only you see this answer.</p>
          </>
        ) : step === "time" ? (
          <>
            <h2>When are you free?</h2>
            <p>Give a day or a time range local to the outing.</p>
            <label>
              Availability
              <input
                value={availability}
                maxLength={160}
                required
                onChange={(e) => setTime(e.target.value)}
                placeholder="Saturday after 3 PM"
              />
            </label>
          </>
        ) : step === "budget" ? (
          <>
            <h2>What’s your maximum?</h2>
            <p>
              {hint} Include your ride home. Your friends won’t see this amount.
            </p>
            <label>
              Budget (₦)
              <input
                inputMode="numeric"
                disabled={flexible}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="10000"
              />
            </label>
            <label className={s.check}>
              <input
                type="checkbox"
                checked={flexible}
                onChange={(e) => setFlexible(e.target.checked)}
              />
              I’m flexible
            </label>
          </>
        ) : (
          <>
            <h2>Check your reply</h2>

            <dl>
              <dt>Availability</dt>
              <dd>{availability}</dd>
              <dd>
                <button
                  className={s.text}
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setEditing(true);
                    setStep("time");
                  }}
                >
                  Edit availability
                </button>
              </dd>
              <dt>Maximum including transport</dt>
              <dd>
                {flexible
                  ? "Flexible"
                  : "₦" + Number(amount).toLocaleString("en-NG")}
              </dd>
              <dd>
                <button
                  className={s.text}
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    setEditing(true);
                    setStep("budget");
                  }}
                >
                  Edit budget
                </button>
              </dd>
            </dl>
            <h3>Anything else? (optional)</h3>
            <p>Tap a detail to add or change it.</p>
            {categories.map((key) => (
              <button
                className={s.detail}
                type="button"
                key={key}
                disabled={pending}
                onClick={() => editDetail(key)}
              >
                <span>
                  {questions[key][0]}
                  {details[key] && (
                    <small>
                      {details[key].text} ·{" "}
                      {details[key].firm ? "Firm" : "Flexible"}
                    </small>
                  )}
                </span>
                <span aria-hidden>{details[key] ? "Edit" : "+"}</span>
              </button>
            ))}
          </>
        )}
        {!voiceActive && (
          <Action pending={pending} disabled={!editable}>
            {step === "review" ? "Confirm reply" : "Continue"}
          </Action>
        )}
        <button
          type="button"
          className={s.text}
          disabled={pending}
          onClick={() => {
            setStep(
              step === "detail"
                ? "review"
                : step === "budget" && !editing
                  ? "time"
                  : "room",
            );
            setMessage("");
            setError("");
          }}
        >
          {step === "budget" && !editing ? "Back" : "Cancel"}
        </button>
      </form>
      <div role="status" className={s.feedback}>
        {message}
      </div>
      {error && <p role="alert">{error}</p>}
    </PrivateLayout>
  );
}
