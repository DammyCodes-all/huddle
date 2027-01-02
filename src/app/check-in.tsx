"use client";
import {
  useState,
  useEffect,
  useRef,
  type ComponentProps,
  type ReactNode,
  type FormEvent,
} from "react";
import { WelcomeIcon as Icon } from "./welcome-icon";
import { SolPose } from "./sol-pose";
import { Avatar, Choices } from "./avatars";
import { Progress, type PendingAction } from "./progress";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import type { Identity } from "./room";
import "./check-in.css";
const intro = {
  room: [
    "waiting",
    "The crew’s ",
    "here.",
    "Everyone can see the group count. Your answers stay private.",
  ],
  guest: [
    "welcome",
    "You’re ",
    "invited!",
    "Join your friends now and reply when you’re ready.",
  ],
  avatars: [
    "exploring",
    "Find your ",
    "little twin.",
    "Pick a face for the room. You can change it later.",
  ],
  joined: ["celebrating", "You’re ", "in!", "Welcome to the crew."],
  returning: [
    "welcome",
    "Welcome ",
    "back!",
    "Your spot and your saved answers are still here.",
  ],
  profile: [
    "listening",
    "Make it ",
    "yours.",
    "Choose how your friends see you in this room.",
  ],
  recovery: [
    "thinking",
    "Switching ",
    "devices?",
    "Take your place in the room and your saved replies with you.",
  ],
  link: [
    "waiting",
    "Keep it ",
    "private.",
    "Only open this link on a device you trust.",
  ],
  transfer: [
    "listening",
    "One last ",
    "check.",
    "Make sure this is the device you want to use.",
  ],
  moved: [
    "welcome",
    "You’re ",
    "back!",
    "Your old device has been signed out.",
  ],
  expired: [
    "thinking",
    "Let’s ",
    "try again.",
    "Open the room on your signed-in device.",
  ],
  host: [
    "waiting",
    "Your room, ",
    "your call.",
    "Choose when to close entry and when you’d like replies.",
  ],
  deadline: [
    "thinking",
    "When’s ",
    "good?",
    "Set a reply deadline for everyone in the outing city’s time zone.",
  ],
  close: [
    "listening",
    "All ",
    "here?",
    "Friends who’ve already joined can still reply.",
  ],
  freeze: [
    "listening",
    "Ready to ",
    "plan?",
    "Sol will only use confirmed replies.",
  ],
  closed: [
    "waiting",
    "Entry is ",
    "closed.",
    "Friends who already joined can still come back.",
  ],
  full: [
    "waiting",
    "Full ",
    "house!",
    "This room has reached its limit of 12 friends.",
  ],
  invalid: [
    "thinking",
    "Lost the ",
    "link?",
    "This invitation is invalid or has expired.",
  ],
} as const;
function Action({
  children,
  icon,
  onClick,
  kind = "primary",
  submit = false,
  progress,
  ...props
}: ComponentProps<"button"> & {
  icon?: ComponentProps<typeof Icon>["name"];
  kind?: string;
  submit?: boolean;
  progress?: string;
}) {
  return (
    <button
      type={submit ? "submit" : "button"}
      className={kind}
      onClick={onClick}
      aria-busy={progress ? true : undefined}
      {...props}
    >
      {progress ? (
        <Progress>{progress}</Progress>
      ) : (
        <>
          {icon && <Icon name={icon} />}
          {children}
        </>
      )}
    </button>
  );
}
function Lock() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <rect x="4" y="10" width="16" height="11" rx="4" />
      <path d="M7 10V7a5 5 0 0 1 10 0v3M12 14v3" />
    </svg>
  );
}

type Page = keyof typeof intro;
export function Frame({ page, children }: { page: Page; children: ReactNode }) {
  const [pose, lead, end, copy] = intro[page];
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [page]);
  return (
    <div className="checkin">
      <header>
        <a href="/">
          <img src="/brand/wordmark.svg" alt="Huddle" />
        </a>
      </header>
      <main>
        <aside>
          <SolPose pose={pose} key={pose} width="240" height="240" />
          <h1 tabIndex={-1} ref={heading}>
            {lead}
            <em>{end}</em>
          </h1>
          <p>{copy}</p>
        </aside>
        <section key={page} data-arrive={page === "avatars" ? "picker" : ""}>
          {children}
        </section>
      </main>
    </div>
  );
}
type Profile = { name: string; avatar: number };
type Send = <T>(op: string, data: object) => Promise<T>;
type Screen = "joined" | "returning" | "profile" | "host" | "recovery";
type Props = {
  me?: Identity;
  data?: NonNullable<FunctionReturnType<typeof api.guests.watch>>;
  screen?: Screen;
  manual?: boolean;
  enter?: (e: FormEvent<HTMLFormElement>) => void;
  error?: string;
  pending?: boolean;
  send: Send;
  back: () => void;
  update?: (p: Profile) => void;
  failure?: "full" | "closed" | "invalid";
};
import { datedTime as deadlineText } from "../time";
export { deadlineText };
function localInput(ms: number, zone: string) {
  return new Intl.DateTimeFormat("sv-SE", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: zone,
  })
    .format(ms)
    .replace(" ", "T");
}
export function CheckIn({
  me,
  data,
  screen,
  manual,
  enter,
  error,
  pending,
  send,
  back,
  update,
  failure,
}: Props) {
  const [view, setView] = useState<Page>(screen ?? "guest");
  const page = failure && view === "guest" ? failure : view;
  const [name, setName] = useState(me?.name ?? "");
  const [invite, setInvite] = useState("");
  const [avatar, pick] = useState(me?.avatar ?? 0);
  const [draft, setDraft] = useState(avatar);
  const [notice, setNotice] = useState("");
  const [activity, setActivity] = useState<PendingAction | null>(null);
  const busy = !!activity;
  const [time, setTime] = useState("");
  const [snapshot, setSnapshot] = useState({ count: 0, deadline: 0 });
  const [link, setLink] = useState<{ link: string; expiresAt: number }>();
  const [now, setNow] = useState(Date.now);
  const [manualCopy, setManualCopy] = useState(false);
  const [copying, setCopying] = useState(false);
  const [copied, setCopied] = useState(false);
  const dest = me?.destination;
  const zone = dest?.zone ?? "UTC";
  const count = data?.progress?.ready ?? 0;
  const deadline = data?.deadline;
  const frozen = data?.frozenCount;
  const closed = !data?.entryOpen;
  const late = deadline && deadline <= now;
  const canSetDeadline =
    dest && localInput(now + 60000, zone).slice(0, 10) < dest.day;
  const auth = { roomId: me?.roomId, round: me?.round };
  useEffect(() => {
    if (page !== "link" && !me) return;
    const timer = setInterval(
      () => setNow(Date.now()),
      page === "link" ? 1000 : 10000,
    );
    return () => clearInterval(timer);
  }, [page, me]);
  function go(next: Page) {
    setNotice("");
    setView(next);
  }
  function cancel() {
    if (screen === "joined" || screen === "returning") go(screen);
    else back();
  }
  async function run(key: string, label: string, task: () => Promise<void>) {
    if (busy) return;
    setActivity({ key, label });
    setNotice("");
    try {
      await task();
    } catch {
      if (page === "freeze") {
        go("host");
        setNotice(
          "Check the latest reply count and deadline before trying again.",
        );
        return;
      }
      setNotice(
        "Couldn’t save that change. Check your connection and the latest room details, then try again.",
      );
    } finally {
      setActivity(null);
    }
  }
  function issue() {
    run("issue", "Creating link…", async () => {
      setLink(await send("issueRecovery", { roomId: me?.roomId }));
      setCopied(false);
      setManualCopy(false);
      setNow(Date.now());
      go("link");
    });
  }
  function saveDeadline(value: string | null) {
    run(
      value === null ? "remove" : "deadline",
      value === null ? "Removing deadline…" : "Saving deadline…",
      async () => {
        await send("deadline", { ...auth, time: value });
        go("host");
      },
    );
  }
  const label = (key: string) =>
    activity?.key === key ? activity.label : undefined;
  let card;
  switch (page) {
    case "profile":
    case "guest":
      card = (
        <form
          onSubmit={(e) => {
            if (page === "guest") return enter?.(e);
            e.preventDefault();
            const profile = { name: name.trim(), avatar };
            if (!profile.name)
              return setNotice("Enter a name your friends will recognise.");
            run("profile", "Saving profile…", async () => {
              await send("profile", { ...auth, ...profile });
              update?.(profile);
              cancel();
            });
          }}
        >
          <h2>{page === "profile" ? "Your profile" : "Join the room"}</h2>
          <label htmlFor="name">Your name</label>
          <input
            id="name"
            name="name"
            required
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Ada"
            autoComplete="nickname"
          />
          {manual && (
            <>
              <label htmlFor="invite">Invite link</label>
              <input
                id="invite"
                name="link"
                required
                value={invite}
                onChange={(e) => setInvite(e.target.value)}
                placeholder="Paste room link"
                autoComplete="off"
              />
            </>
          )}
          <input type="hidden" name="avatar" value={avatar} />
          <div className="line">
            <strong>Pick your avatar</strong>
            <Action
              kind="text"
              onClick={() => {
                setDraft(avatar);
                go("avatars");
              }}
            >
              See all <Icon name="next" />
            </Action>
          </div>
          <Choices pick={pick} selected={avatar} />
          <p className="privacy">
            <Lock />
            Friends see your name and avatar. Your answers stay private.
          </p>
          {error && <p role="alert">{error}</p>}
          <Action
            submit
            icon={me ? "edit" : "join"}
            progress={pending ? "Joining the room…" : label("profile")}
          >
            {me ? "Save changes" : "Join room"}
          </Action>
          {me ? (
            <Action kind="text" onClick={cancel}>
              Cancel
            </Action>
          ) : (
            <Action kind="text" onClick={() => go("recovery")}>
              Already joined?
            </Action>
          )}
        </form>
      );
      break;
    case "avatars":
      card = (
        <>
          <h2>Choose your avatar</h2>
          <Choices all selected={draft} pick={setDraft} />
          <Action
            onClick={() => {
              pick(draft);
              go(me ? "profile" : "guest");
            }}
          >
            Use this avatar
          </Action>
          <Action kind="text" onClick={() => go(me ? "profile" : "guest")}>
            Cancel
          </Action>
        </>
      );
      break;
    case "joined":
    case "returning":
      card = (
        <>
          <h2>{data?.title}</h2>
          {dest && (
            <p className="date">
              <Icon name="calendar" />
              {dest.day} · {dest.city}
            </p>
          )}
          <div className="profile">
            <Avatar id={me?.avatar ?? 0} />
            <bdi>{me?.name}</bdi>
            <Action
              icon="edit"
              kind="text"
              onClick={() => {
                pick(me?.avatar ?? 0);
                setName(me?.name ?? "");
                go("profile");
              }}
            >
              Edit
            </Action>
          </div>
          <p>
            {frozen
              ? "Planning has started. Replies are closed for this round."
              : deadline
                ? late
                  ? "The reply deadline has passed."
                  : "Reply by " + deadlineText(deadline, zone)
                : "You can come back to this room from the invite link on this device."}
          </p>
          <Action icon="next" onClick={back}>
            Go to room
          </Action>
          <Action kind="text" onClick={() => go("recovery")}>
            Switch devices
          </Action>
        </>
      );
      break;
    case "recovery":
      card = (
        <>
          <h2>Recover your place</h2>
          <ol>
            <li>Open the room on your signed-in device.</li>
            <li>Choose “Switch devices” and get a private link.</li>
            <li>Open it on your new device and confirm the move.</li>
          </ol>
          <p className="privacy">
            <Lock />
            Your name or the group invite alone can’t restore your answers.
          </p>

          {me && (
            <Action onClick={issue} progress={label("issue")}>
              Get private link
            </Action>
          )}
          <Action kind="text" onClick={() => (me ? cancel() : go("guest"))}>
            Back
          </Action>
        </>
      );
      break;
    case "link": {
      const left = Math.max(
        0,
        Math.ceil(((link?.expiresAt ?? 0) - now) / 1000),
      );
      card = (
        <>
          <h2>{left ? "Your private link" : "That link has expired"}</h2>
          {left && link ? (
            <>
              <div className="info">
                <strong className="date">
                  <Lock />
                  One use · {Math.floor(left / 60)}m{" "}
                  {String(left % 60).padStart(2, "0")}s left
                </strong>
              </div>
              <p>
                Keep this out of the group chat. Anyone with it can take over
                your place.
              </p>
              <Action
                progress={copying ? "Copying…" : undefined}
                disabled={copying}
                onClick={async () => {
                  setCopying(true);
                  try {
                    await navigator.clipboard.writeText(link.link);
                    setCopied(true);
                  } catch {
                    setManualCopy(true);
                  } finally {
                    setCopying(false);
                  }
                }}
              >
                {copied ? "Link copied" : "Copy private link"}
              </Action>
              {manualCopy && (
                <input
                  readOnly
                  aria-label="Private recovery link"
                  value={link.link}
                  onFocus={(e) => e.target.select()}
                />
              )}
            </>
          ) : (
            <Action onClick={issue} progress={label("issue")}>
              Get a fresh link
            </Action>
          )}
          <Action kind="text" onClick={cancel}>
            Back
          </Action>
        </>
      );
      break;
    }
    case "host":
      card = (
        <>
          <h2>Room controls</h2>
          <div className="info">
            <div className="row">
              <strong>
                {data?.avatars.length}{" "}
                {data?.avatars.length === 1 ? "person" : "people"} joined
              </strong>
              <span>
                {frozen
                  ? "Planning"
                  : data?.progress
                    ? count + " ready"
                    : "Updating…"}
              </span>
            </div>
            <div className="crew">
              {data?.avatars.map((id, i) => (
                <Avatar id={id} key={i} />
              ))}
            </div>
          </div>
          <div className="setting">
            <div>
              <strong>Room entry</strong>
              <p>
                {closed
                  ? "Closed to new guests"
                  : "Open to anyone with the link"}
              </p>
            </div>
            {!closed && (data?.avatars.length ?? 0) > 1 && (
              <Action kind="outline" onClick={() => go("close")}>
                Close entry
              </Action>
            )}
          </div>
          <div className="setting">
            <div>
              <strong>Reply deadline</strong>
              <p>
                {deadline
                  ? deadlineText(deadline, zone)
                  : canSetDeadline
                    ? "No deadline"
                    : "Deadlines must be set before the outing day."}
              </p>
            </div>
            {!frozen && (canSetDeadline || deadline) && (
              <Action
                kind="outline"
                onClick={() => {
                  setTime(deadline ? localInput(deadline, zone) : "");
                  go("deadline");
                }}
              >
                {deadline ? "Edit" : "Set time"}
              </Action>
            )}
          </div>
          {frozen ? (
            <p role="status">
              Planning with {frozen} replies. Late replies won’t change this
              round.
            </p>
          ) : late ? (
            <>
              <p>The deadline has passed. Only confirmed replies count.</p>
              {count >= 2 ? (
                <Action
                  onClick={() => {
                    setSnapshot({ count, deadline: deadline! });
                    go("freeze");
                  }}
                >
                  Continue with {count} replies
                </Action>
              ) : (
                <p>Wait for at least two confirmed replies.</p>
              )}
            </>
          ) : null}

          <Action kind={late && !frozen ? "text" : "primary"} onClick={back}>
            Back to room
          </Action>
        </>
      );
      break;
    case "deadline":
      card = (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveDeadline(time);
          }}
        >
          <h2>Reply deadline</h2>
          <p>
            Pick a time before {dest?.day}, local to {dest?.city}.
          </p>
          <label htmlFor="time">Time</label>
          <input
            type="datetime-local"
            id="time"
            value={time}
            min={localInput(now + 60000, zone)}
            max={
              dest?.day
                ? new Date(Date.parse(dest.day) - 60000)
                    .toISOString()
                    .slice(0, 16)
                : undefined
            }
            required
            onChange={(e) => setTime(e.target.value)}
          />
          <p className="privacy">
            <Icon name="info" />
            The deadline won’t start planning automatically.
          </p>
          <Action submit progress={label("deadline")}>
            Save deadline
          </Action>
          {deadline && (
            <Action
              kind="text"
              onClick={() => saveDeadline(null)}
              progress={label("remove")}
            >
              Remove deadline
            </Action>
          )}
          <Action kind="text" onClick={() => go("host")}>
            Cancel
          </Action>
        </form>
      );
      break;
    case "close":
    case "freeze":
      card = (
        <>
          <h2>{page === "close" ? "Close room entry?" : "Start planning?"}</h2>
          <p>
            {page === "close"
              ? "New friends won’t be able to join using the invitation link. You can’t undo this for this room."
              : "Entry will close and replies will lock. Only the " +
                snapshot.count +
                " confirmed replies will be used for this round."}
          </p>
          <Action
            progress={label(page)}
            onClick={() =>
              run(
                page,
                page === "close" ? "Closing entry…" : "Locking replies…",
                async () => {
                  if (page === "close") await send("closeEntry", auth);
                  else await send("freeze", { ...auth, ...snapshot });
                  go("host");
                },
              )
            }
          >
            {page === "close"
              ? "Close entry"
              : "Plan with " + snapshot.count + " replies"}
          </Action>
          <Action kind="text" onClick={() => go("host")}>
            Cancel
          </Action>
        </>
      );
      break;
    default:
      card = (
        <>
          <h2>
            {page === "closed"
              ? "No new guests"
              : page === "full"
                ? "All 12 spots are taken"
                : "Ask for a fresh invite"}
          </h2>
          <Action onClick={() => go("recovery")}>Already joined?</Action>
          <Action kind="text" onClick={back}>
            Back home
          </Action>
        </>
      );
  }
  return (
    <Frame page={page}>
      <fieldset
        disabled={busy || pending}
        style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
      >
        {card}
      </fieldset>
      {notice && <p role="alert">{notice}</p>}
    </Frame>
  );
}
