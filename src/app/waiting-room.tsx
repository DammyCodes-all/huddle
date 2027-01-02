import { Avatar } from "./avatars";
import { Progress, type PendingAction } from "./progress";
import { SolPose } from "./sol-pose";
import { WelcomeIcon as Icon } from "./welcome-icon";

export const states = [
  [
    "First in",
    "welcome",
    "Who’s ",
    "coming?",
    "Share the invite so your friends can join and reply in their own time.",
  ],
  [
    "Gathering",
    "waiting",
    "The crew’s ",
    "gathering.",
    "Tell Sol what works for you. Your friends can reply whenever they’re ready.",
  ],
  [
    "Reply saved",
    "waiting",
    "You’re ",
    "all set.",
    "Come back anytime to see how the group’s doing.",
  ],
  [
    "Ready",
    "celebrating",
    "Everyone’s ",
    "ready!",
    "All the replies are in. Close entry when everyone you’re expecting has joined.",
  ],
  [
    "Searching",
    "thinking",
    "Sol’s ",
    "on it.",
    "Sol is checking places and times for your group.",
  ],
] as const;
import { useRef, useEffect, type ReactNode } from "react";

type Props = {
  bell?: ReactNode;
  decision?: import("./decision").Controls["decision"];
  remaining?: string;
  name: string;
  avatar: number;
  host: boolean;
  title: string;
  date?: string;
  roster: [string, number][];
  ready?: number;
  saved: boolean;
  searching: boolean;
  closed: boolean;
  frozen?: number;
  deadline?: string;
  connected?: boolean;
  busy?: boolean;
  loading?: PendingAction;
  editable?: boolean;
  result?: boolean;
  onInvite?: () => void;
  sharing?: ReactNode;
  explore?: ReactNode;
  onReply: () => void;
  onPlan?: () => void;
  onClose: () => void;
  onProfile: () => void;
  onControls: () => void;
  children?: ReactNode;
};
export function WaitingRoom({
  bell,
  decision,
  remaining,
  name,
  avatar,
  host,
  title,
  date,
  roster,
  ready,
  saved,
  searching,
  closed,
  frozen,
  deadline,
  connected = true,
  busy = false,
  loading,
  editable = true,
  result,
  onInvite,
  sharing,
  explore,
  onReply,
  onPlan,
  onClose,
  onProfile,
  onControls,
  children,
}: Props) {
  const vote =
    decision?.current.stage === "vote" || decision?.current.stage === "runoff";
  const done = !!decision?.winner,
    waiting = decision?.submitted;
  const status = done
    ? "Group choice"
    : waiting
      ? "Response saved"
      : vote
        ? "Voting is open"
        : decision?.current.stage === "wheel"
          ? "Another tie"
          : "Plan ready";
  const total = roster.length;
  const allReady = total > 1 && ready === total;
  const stage = searching
    ? 4
    : total === 1
      ? 0
      : allReady || frozen
        ? 3
        : saved
          ? 2
          : 1;
  const [, pose, lead, end, description] = states[stage];
  const canInvite = !closed && total < 12 && onInvite;
  const canPlan = stage === 3 && host && onPlan;
  const inviteStage = canInvite && total === 1;
  const showTalk = inviteStage || (!searching && editable && canPlan);

  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);
  const action = canPlan
    ? closed
      ? "Find a plan"
      : "Close entry"
    : saved
      ? "Edit my reply"
      : "Talk to Sol";
  const primary = canPlan ? (closed ? onPlan : onClose) : onReply;
  const planning = canPlan && closed && loading?.key === "plan";
  return (
    <>
      <header>
        <a href="/">
          <img src="/brand/wordmark.svg" alt="Huddle" />
        </a>
        <button className="account" disabled={busy} onClick={onProfile}>
          <Avatar id={avatar} />
          <bdi>{name}</bdi> <Icon name="edit" />
        </button>
        {bell}
      </header>
      <main>
        <aside>
          <SolPose
            key={pose}
            pose={
              done
                ? "celebrating"
                : waiting
                  ? "waiting"
                  : decision
                    ? "exploring"
                    : pose
            }
            width="254"
            height="254"
          />
          <h1 ref={heading} tabIndex={-1}>
            {done
              ? "Plan "
              : waiting
                ? "Hang "
                : vote
                  ? "Time to "
                  : decision
                    ? "Take a "
                    : result
                      ? "Search "
                      : frozen && !searching
                        ? "Replies "
                        : lead}
            <em>
              {done
                ? "chosen!"
                : waiting
                  ? "tight."
                  : vote
                    ? "vote!"
                    : decision
                      ? "look."
                      : result
                        ? "complete."
                        : frozen && !searching
                          ? "locked."
                          : end}
            </em>
          </h1>
          <p>
            {done
              ? "See the group’s choice. Attendance is still up to you."
              : waiting
                ? "This room will update when the group is ready."
                : vote && decision?.eligible
                  ? "Pick your favourite on the map or abstain."
                  : result
                    ? "See what Sol found for your group."
                    : frozen && !searching
                      ? "Only confirmed replies are included in this round."
                      : stage === 0 && !canInvite
                        ? "You can reply while you wait for your friends."
                        : stage === 3
                          ? !host
                            ? "The host can ask Sol to find a plan for the group."
                            : closed
                              ? "Entry is closed. Ask Sol to find a plan for everyone."
                              : description
                          : description}
          </p>
        </aside>
        <section data-arrive="">
          <div className="line">
            <span className="tag">
              {!connected
                ? "Reconnecting…"
                : decision
                  ? status
                  : searching
                    ? "Planning"
                    : closed
                      ? "Entry closed"
                      : total === 12
                        ? "Room full"
                        : "Room open"}
            </span>
            {host && (
              <button className="text" disabled={busy} onClick={onControls}>
                Room controls <Icon name="next" />
              </button>
            )}
          </div>
          <h2>{title}</h2>
          {date && (
            <p className="date">
              <Icon name="calendar" />
              {date}
            </p>
          )}{" "}
          {deadline && !frozen && (
            <p className="deadline">Reply deadline · {deadline}</p>
          )}
          <div className="crew">
            <div className="friends">
              <div className="faces" aria-hidden="true">
                {roster.slice(0, 6).map(([person, id], i) => {
                  // Keep existing faces still when the alphabetized roster grows.
                  const duplicate = roster
                    .slice(0, i)
                    .filter(([n, face]) => n === person && face === id).length;
                  return (
                    <Avatar
                      key={JSON.stringify([person, id, duplicate])}
                      id={id}
                    />
                  );
                })}
                {total > 6 && <span>+{total - 6}</span>}
              </div>
              {canInvite && total > 1 && (
                <button
                  className="addFriend"
                  aria-label="Invite friends"
                  title="Invite friends"
                  aria-haspopup="dialog"
                  onClick={onInvite}
                >
                  <svg
                    aria-hidden="true"
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  >
                    <path d="M5 12h14M12 5v14" />
                  </svg>
                </button>
              )}
            </div>
            {total > 1 ? (
              <button
                className="text"
                onClick={() => dialog.current?.showModal()}
              >
                {total} joined <Icon name="next" />
              </button>
            ) : (
              <b>Just you for now</b>
            )}
          </div>
          {decision ? (
            <div className="summary" role="status">
              <strong>{vote ? "Voting closes in " + remaining : status}</strong>
              <p>
                {vote
                  ? "One private vote each. No live totals."
                  : done
                    ? "The chosen plan is on the map."
                    : "Individual replies stay private."}
              </p>
            </div>
          ) : (
            <div className="summary" aria-live="polite">
              <div className="line">
                <strong key={searching ? "searching" : ready + "-" + total}>
                  {searching
                    ? "Looking for options"
                    : stage === 0
                      ? "Waiting for friends"
                      : frozen
                        ? "Planning with " + frozen + " replies"
                        : ready === undefined
                          ? "Waiting for replies"
                          : ready + " of " + total + " ready"}
                </strong>
                {searching && (
                  <div className="dots">
                    <i />
                    <i />
                    <i />
                  </div>
                )}
              </div>
              {total > 1 && !searching && !frozen && ready !== undefined && (
                <progress
                  aria-label="Confirmed replies"
                  value={ready}
                  max={total}
                />
              )}
              {searching && (
                <p>Results will appear here when the search finishes.</p>
              )}
              {stage === 0 && <p>You can reply before anyone else joins.</p>}
              {stage === 3 && !frozen && (
                <p>Everyone has replied. Attendance comes later.</p>
              )}
            </div>
          )}
          {inviteStage
            ? sharing
            : !searching &&
              (editable || canPlan) && (
                <button
                  className="primary"
                  disabled={busy || !connected}
                  aria-busy={planning || undefined}
                  onClick={primary}
                >
                  {planning && loading ? (
                    <Progress>{loading.label}</Progress>
                  ) : (
                    <>
                      {action === "Talk to Sol" ? (
                        <Icon name="chat" />
                      ) : (
                        <Icon
                          name={action === "Edit my reply" ? "edit" : "plan"}
                        />
                      )}
                      {action}
                    </>
                  )}
                </button>
              )}
          {(showTalk || explore) && (
            <div className="subActions">
              {showTalk && (
                <button className="subAction" disabled={busy} onClick={onReply}>
                  {saved ? <Icon name="edit" /> : <Icon name="chat" />}
                  {saved ? "Edit my reply" : "Talk to Sol"}
                </button>
              )}
              {explore}
            </div>
          )}
          {children}
        </section>
      </main>
      <dialog ref={dialog} aria-label="Who’s here?">
        <h2>Who’s here?</h2>
        <div className="roster">
          {roster.map(([person, id], i) => (
            <div key={i}>
              <Avatar id={id} />
              <bdi>{person}</bdi>
            </div>
          ))}
        </div>
        <button className="secondary" onClick={() => dialog.current?.close()}>
          Back to room
        </button>
      </dialog>
    </>
  );
}
