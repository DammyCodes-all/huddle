"use client";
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
import { FindArea, clock } from "./outing";
import type { Location } from "../server/location";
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
  return location.origin + "/#room=" + roomId + (invite ? "." + invite : "");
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
      op === "voice" ? 35000 : op === "suggest" ? 30000 : 12000,
    ),
  });
  if (!response.ok) throw new RequestError(response.status);
  return response.json();
}
function errorMessage(error: unknown) {
  if (error instanceof RequestError) {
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
}: {
  children: ReactNode;
  pending?: boolean;
}) {
  return (
    <button disabled={pending} className={s.primary}>
      {pending ? "One moment…" : children}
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
          if (current) {
            setMe(m);
            if (m.role === "guest") open("returning");
          }
        })
        .catch((e) => {
          if (!current) return;
          setInvite(link);
          setStep("join");
          if (!link.invite || !(e instanceof RequestError && e.status === 403))
            setError(errorMessage(e));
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
            url && url.origin === location.origin && url.pathname === "/"
              ? fromHash(url.hash)
              : null;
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
      setMe(await resume(link));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }
  // Only this tab's successful creation has a preview. Restored sessions and
  // guests bypass the celebration, even if the invitation is still open.
  if (me && preview && me.role === "host" && me.invite)
    return <CreatedRoom me={me} enter={() => setPreview(false)} />;
  if (!me && !loading && preview && city)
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
  if (!me && !loading && join)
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
  if (me && screen)
    return (
      <CheckIn
        key={me.viewer}
        me={me}
        screen={screen}
        send={send}
        update={(profile) => setMe({ ...me, ...profile })}
        back={() => open(undefined)}
      />
    );
  if (!me && !loading)
    return (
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
                <span id="title-count" aria-hidden="true" className={w.counter}>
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
                {pending ? "One moment…" : "Preview room"}
              </button>
            )}
          </form>
        </section>
      </Welcome>
    );
  return (
    <>
      {me ? (
        <Room
          key={me.viewer}
          me={me}
          open={open}
          setSaved={(answer) => setMe({ ...me, answer })}
        />
      ) : (
        <PrivateLayout>
          <p role="status">Opening your room…</p>
        </PrivateLayout>
      )}
    </>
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

function CreatedRoom({ me, enter }: { me: Identity; enter: () => void }) {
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
  const notice =
    expired || data === null
      ? "Session ended."
      : !isWebSocketConnected || !data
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

function PrivateCost({
  roomId,
  round,
  expires,
  index,
  dest,
}: {
  roomId: Id<"rooms">;
  round: number;
  expires: number;
  index: number;
  dest: { currency: string; digits: number };
}) {
  type Response = FunctionReturnType<typeof api.planning.mine>;
  const [cost, setCost] = useState<NonNullable<Response>[number] | null>();
  const [busy, setBusy] = useState(false);
  const amount = (n: number | null) =>
    n === null
      ? "Unknown"
      : dest.currency + " " + (n / 10 ** dest.digits).toFixed(dest.digits);
  async function read() {
    if (cost) {
      setCost(undefined);
      return;
    }
    setBusy(true);
    try {
      const prices = await send<Response>("myCosts", {
        roomId,
        round,
        expires,
      });
      setCost(prices?.[index] ?? null);
    } catch {
      setCost(null);
    } finally {
      setBusy(false);
    }
  }
  const sum =
    cost && cost.travelMinor !== null && cost.admissionMinor !== null
      ? cost.travelMinor + cost.admissionMinor
      : null;
  return (
    <>
      <button className={s.text} disabled={busy} onClick={read}>
        {cost ? "Hide my costs" : "View my private costs"}
      </button>
      {cost === null && (
        <p>Cost details unavailable. Check for a newer plan.</p>
      )}
      {cost && (
        <p>
          Only you can see this.
          <br />
          {cost.ceiling ? "Maximum travel" : "Travel"} including home ·{" "}
          {amount(cost.travelMinor)}
          <br />
          Meals, entry and activities · {amount(cost.admissionMinor)}
          <br />
          {sum !== null && Number.isSafeInteger(sum) ? (
            <>
              {cost.ceiling
                ? "Maximum total"
                : cost.estimated
                  ? "Estimated total"
                  : "Total"}{" "}
              · {amount(sum)}
            </>
          ) : (
            "Total unknown"
          )}
          {cost.estimated && (
            <>
              <br />
              Estimate using your rate. Traffic, tolls and other charges can
              change it.
            </>
          )}
        </p>
      )}
    </>
  );
}

function Room({
  me,
  open,
  setSaved,
}: {
  me: Identity;
  open: (screen: "profile" | "host" | "recovery") => void;
  setSaved: (answer: Identity["answer"]) => void;
}) {
  const { roomId, viewer } = me;
  const data = useQuery(api.guests.watch, { roomId, viewer });
  const { isWebSocketConnected } = useConvexConnectionState();
  const [expired, setExpired] = useState(false);
  const [exploring, setExploring] = useState(false);
  const [step, setStep] = useState<
    "trip" | "detail" | "sol" | "room" | "time" | "budget" | "review"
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
  const [note, setNote] = useState("");
  const [hint, setHint] = useState("");
  const [completeBudget, setCompleteBudget] = useState(false);
  const [editing, setEditing] = useState(false);
  function startReply() {
    setNote("");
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
    setStep(dest ? "trip" : saved ? "review" : "sol");
  }
  function transcribe(audio: string) {
    return send<string | null>("voice", {
      roomId,
      round: me.round,
      consent: true,
      audio,
    });
  }
  async function askSol() {
    let draft: FunctionReturnType<typeof api.solCheck.suggest> = null;
    try {
      draft = await send("suggest", {
        roomId,
        round: me.round,
        message: note.trim(),
        consent: true,
      });
    } catch {
      /* The structured form is independent of inference. */
    }
    setNote("");
    if (!draft) {
      setMessage(
        "Sol couldn’t draft that. You can still answer one step at a time.",
      );
      setStep("time");
      return;
    }
    const { availability, limit, amount, transportIncluded } = draft;
    const ready =
      limit === "flexible" || (limit === "firm" && transportIncluded === true);
    setDetails(draft.details ?? {});
    setTime(availability ?? "");
    setFlexible(limit === "flexible");
    setCompleteBudget(ready);
    if (amount !== null) {
      if (limit === "firm" && transportIncluded !== false)
        setAmount(String(amount));
      if (!ready)
        setHint(
          "You mentioned " +
            (limit === "approximate" ? "around " : "") +
            "₦" +
            amount.toLocaleString("en-NG") +
            ". " +
            (transportIncluded === false
              ? "Please include your ride home in the total."
              : ""),
        );
    }
    setStep(!availability ? "time" : ready ? "review" : "budget");
  }
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  const sheet = useRef<HTMLDialogElement>(null);
  const [panel, setPanel] = useState<"invite" | "profile" | "close">("profile");
  function show(panel: "invite" | "profile" | "close") {
    setPanel(panel);

    setMessage("");
    sheet.current?.showModal();
  }

  useEffect(() => {
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, me.expiresAt - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [me.expiresAt]);
  if (expired || data === null)
    return (
      <>
        <h2>Session ended</h2>
        <p>Use your private recovery link or return to your active device.</p>
        <a href="/">Back home</a>
      </>
    );
  if (!data)
    return (
      <p role="status">
        {isWebSocketConnected ? "Opening the room…" : "Connecting to Huddle…"}
      </p>
    );
  const round = me.round;
  const collecting = data.phase === "collecting" && round === data.round;
  const editable = collecting && !data.frozenCount;
  const budget = flexible ? "flexible" : Number(amount);
  async function perform(task: () => Promise<void>) {
    setPending(true);
    setError("");
    setMessage("");
    try {
      await task();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }
  function next(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (voiceActive || pending || !editable) return;
    setError("");
    setMessage("");
    if (step === "sol") {
      if (!note.trim()) return setError("Write a message or use the form.");
      void perform(askSol);
    } else if (step === "time") {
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
      void perform(async () => {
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
  if (step === "room") {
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
    const canExplore = editable && !data.searching && !data.reveal;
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
      <div className="waiting">
        <WaitingRoom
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
          editable={editable}
          result={!!data.reveal}
          sharing={invite ? <ShareActions link={invite} /> : undefined}
          onInvite={invite ? () => show("invite") : undefined}
          onReply={startReply}
          onProfile={() => show("profile")}
          onControls={() => open("host")}
          onClose={() => show("close")}
          onPlan={
            dest && host
              ? () =>
                  perform(async () => {
                    await send("plan", { roomId, round });
                  })
              : undefined
          }
        >
          {canExplore && dest && (
            <button
              className="secondary"
              disabled={pending}
              onClick={() => setExploring(true)}
            >
              <WelcomeIcon name="pin" />
              Explore places
            </button>
          )}
          {error && <p role="alert">{error}</p>}
          {dest && data.reveal && (
            <div data-arrive="" className="results" aria-live="polite">
              {data.reveal.options.length ? (
                <>
                  <h3>Best Match</h3>
                  {data.reveal.options.map((option, i) => {
                    const visits = [option, ...(option.onward ?? [])];
                    return (
                      <div key={JSON.stringify(visits.map((x) => x.url))}>
                        {i > 0 && <strong>Alternative</strong>}
                        {visits.length < (dest.stops ?? 1) && (
                          <p>
                            Shorter option · {visits.length} of {dest.stops}{" "}
                            stops
                          </p>
                        )}
                        {visits.map((visit, index) => (
                          <p key={visit.url}>
                            {visits.length > 1 && String(index + 1) + ". "}
                            <a
                              href={visit.url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {visit.name}
                            </a>
                            <br />
                            {clock(visit.start)}–
                            {clock(visit.start + visit.duration)} · {dest.zone}
                            <br />
                            <small>
                              {visit.facts?.siteHours
                                ? "Site hours checked. "
                                : "Special hours unconfirmed. "}
                              {visit.facts?.admissionMinor !== undefined && (
                                <>
                                  General admission · {dest.currency}{" "}
                                  {(
                                    visit.facts.admissionMinor /
                                    10 ** dest.digits
                                  ).toFixed(dest.digits)}
                                  .{" "}
                                </>
                              )}
                              {visit.facts?.menuMinor !== undefined &&
                                !visit.facts.mealTotal && (
                                  <>
                                    Example menu item · {dest.currency}{" "}
                                    {(
                                      visit.facts.menuMinor /
                                      10 ** dest.digits
                                    ).toFixed(dest.digits)}
                                    . Meal total unknown.{" "}
                                  </>
                                )}
                              {visit.facts?.lastEntry !== undefined && (
                                <>
                                  Last entry · {clock(visit.facts.lastEntry)}
                                  .{" "}
                                </>
                              )}
                              {visit.facts?.setMealMinor !== undefined && (
                                <>
                                  {visit.facts.mealTotal
                                    ? "Plan includes all-in set meal"
                                    : "Listed set meal"}{" "}
                                  · {dest.currency}{" "}
                                  {(
                                    visit.facts.setMealMinor /
                                    10 ** dest.digits
                                  ).toFixed(dest.digits)}
                                  .{" "}
                                </>
                              )}
                              {visit.facts?.extraCharge && (
                                <>
                                  Check additional charges
                                  {visit.facts.chargeMinor !== undefined && (
                                    <>
                                      {" "}
                                      including {dest.currency}{" "}
                                      {(
                                        visit.facts.chargeMinor /
                                        10 ** dest.digits
                                      ).toFixed(dest.digits)}
                                    </>
                                  )}
                                  .{" "}
                                </>
                              )}
                              {visit.facts?.stepFree !== undefined &&
                                (visit.facts.stepFree
                                  ? "Step-free entrance listed. "
                                  : "Step-free access restricted. ")}
                              {visit.facts?.accessibleToilet !== undefined &&
                                (visit.facts.accessibleToilet
                                  ? "Accessible toilet listed. "
                                  : "No accessible toilet listed. ")}
                              {visit.facts?.wheelchair === true
                                ? "Wheelchair access listed. Verify the route."
                                : visit.facts?.wheelchair === false
                                  ? "Wheelchair access may be restricted."
                                  : "Wheelchair access unconfirmed."}
                            </small>
                          </p>
                        ))}
                        <p>
                          {option.costIncomplete
                            ? "Some costs are unknown. "
                            : ""}
                          Check special opening hours before leaving.
                        </p>
                        <PrivateCost
                          key={data.reveal!.expires}
                          roomId={roomId}
                          round={round}
                          expires={data.reveal!.expires}
                          index={i}
                          dest={dest}
                        />
                      </div>
                    );
                  })}
                  <small>
                    Powered by <a href="https://www.geoapify.com/">Geoapify</a>{" "}
                    ·{" "}
                    <a href="https://www.openstreetmap.org/copyright">
                      © OpenStreetMap contributors
                    </a>{" "}
                    ·{" "}
                    <a href="https://openrouteservice.org/">OpenRouteService</a>
                  </small>
                </>
              ) : (
                <p>
                  We couldn’t verify a plan for this group. Try another date or
                  activity.
                </p>
              )}
            </div>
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
              <button
                className="primary"
                onClick={() => {
                  sheet.current?.close();
                  void perform(async () => {
                    await send("closeEntry", { roomId, round });
                  });
                }}
              >
                Confirm closing entry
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
          <button className="secondary" onClick={() => sheet.current?.close()}>
            Back to room
          </button>
        </dialog>
      </div>
    );
  }
  if (dest && step === "trip") {
    return (
      <Conversation
        dest={dest}
        saved={saved}
        pending={pending}
        editable={editable}
        error={error}
        suggest={(message) =>
          send("suggest", { roomId, round, message, consent: true })
        }
        transcribe={transcribe}
        onBack={() => {
          setError("");
          setStep("room");
        }}
        onSave={(answer) => {
          if (pending || !editable) return;
          void perform(async () => {
            await send("save", { roomId, round, answer });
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
        ) : step === "sol" ? (
          <>
            <h2>What works for you?</h2>
            <p>
              Tell me when you’re free and a comfortable budget, including your
              ride home.
            </p>
            <label>
              Your message
              <textarea
                value={note}
                disabled={pending}
                maxLength={480}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Saturday evening, 15k max including transport."
              />
            </label>
            <Voice
              onActive={setVoiceActive}
              key={"sol" + me.round}
              prompt="What works for you? Tell me when you’re free and a comfortable budget, including your ride home."
              limit={480}
              disabled={pending || !editable}
              apply={setNote}
              transcribe={transcribe}
            />
            <p className={s.consent}>
              “Send to Sol” shares this message with Cloudflare AI for a draft.
              Leave out names and addresses. You’ll check it before saving.
            </p>
          </>
        ) : step === "time" ? (
          <>
            <h2>When are you free?</h2>
            <p>Use Lagos time. You can give a day or a range.</p>
            <label>
              Availability
              <input
                value={availability}
                maxLength={160}
                required
                onChange={(e) => setTime(e.target.value)}
                placeholder="Saturday after 3 pm"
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
          <Action pending={pending || !editable}>
            {step === "sol"
              ? "Send to Sol"
              : step === "review"
                ? "Confirm reply"
                : "Continue"}
          </Action>
        )}
        {step === "sol" && (
          <button
            type="button"
            className={s.text}
            disabled={pending}
            onClick={() => {
              setNote("");
              setError("");
              setStep("time");
            }}
          >
            Use the form without AI
          </button>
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
            setNote("");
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
