import { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "../../src/tokens.css";
import "../../src/app/waiting-room.css";
import "../../src/app/motion.css";
import { GroupMatch } from "../../src/app/group-match";
import { Room, Chat, useUpdates } from "./ui";
import "./style.css";

const dest = {
  city: "Lagos",
  country: "NG",
  zone: "Africa/Lagos",
  currency: "NGN",
  digits: 2,
  day: "2027-01-02",
};
const result = {
  expires: Date.now() + 86400000,
  options: [
    ["Nike Art Gallery", 6.4315, 3.4819],
    ["Red Door Gallery", 6.424313, 3.423566],
    ["TCA Gallery", 6.440188, 3.434826],
  ].map(([name, lat, lon], i) => ({
    name,
    point: { lat, lon },
    activity: "gallery",
    url: "https://www.openstreetmap.org/?mlat=" + lat + "&mlon=" + lon,
    start: 720 + 90 * i,
    duration: 60,
    costIncomplete: false,
    facts: { admissionMinor: 0 },
  })),
};
const name = (i) => result.options[i].name;
const scenes = {
  alerts: "Notification artwork",
  room: "Room · voting opens",
  review: "Sol’s best match",
  adjust: "Private adjustment",
  vote: "Anonymous vote",
  reminder: "One minute left",
  runoff: "Runoff",
  wheel: "Wheel consent",
  empty: "No votes",
};
function Demo() {
  useEffect(() => {
    if (new URLSearchParams(location.search).get("review") === "plan")
      document.querySelector("#reviewPlan")?.click();
  }, []);
  const [stage, setStage] = useState("review"),
    [index, setIndex] = useState(0),
    [round, setRound] = useState(0),
    [choice, setChoice] = useState(0),
    [reason, setReason] = useState(""),
    [after, setAfter] = useState("");
  const [room, setRoom] = useState(false),
    [waiting, wait] = useState(false),
    [until, deadline] = useState(0),
    [now, tick] = useState(Date.now);
  const openMap = () => {
    setRoom(false);
    if (!room) document.querySelector("#reset")?.click();
  };
  const { bell, panel, push, clear, showcase } = useUpdates(openMap);
  const voting = stage === "vote" || stage === "runoff" || stage === "confirm";
  const seconds = Math.max(0, Math.ceil((until - now) / 1000));
  const time =
    Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  const previous = useRef("");
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => {
      wait(false);
      go("vote", 0);
    }, 4500);
    return () => clearTimeout(id);
  }, [waiting]);
  useEffect(() => {
    if (!voting || !until) return;
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [voting, until]);
  useEffect(() => {
    if (!voting || !until) return;
    if (seconds === 0) go("chosen", 1);
    else if (seconds <= 60 && previous.current !== until) {
      previous.current = until;
      push("reminder");
    }
  }, [seconds, until, voting]);
  const ref = useRef(null);
  useEffect(() => {
    if (stage !== "spin") return;
    const timer = setTimeout(
      () => go("chosen", Math.floor(Math.random() * 2)),
      1600,
    );
    return () => clearTimeout(timer);
  }, [stage]);
  function go(next, i = index) {
    if (next === "chosen") {
      setChoice(i);
      push("result", "The group chose " + name(i));
    }
    if (next === "vote" || next === "runoff") {
      if (stage !== "confirm" || ref.current?.open) {
        const t = Date.now();
        tick(t);
        deadline(t + (next === "vote" ? 300 : 120) * 1000);
        push(next);
      }
    }
    if (next === "review" && stage === "sent" && !ref.current?.open)
      push("change", "New option · " + name(i));
    if (next === "wheel") push("wheel");
    if (next === "empty") push("empty");
    if (next === "voted" || next === "adjust") clear();
    setStage(next);
    setIndex(i);
    setReason(
      next === "adjust" && i !== round
        ? "Could we try " + name(i) + " instead?"
        : "",
    );
    ref.current?.close();
    document.querySelector("#reset")?.click();
  }
  function start(next) {
    if (next === "alerts") {
      ref.current.close();
      showcase();
      return;
    }
    clear();
    wait(false);
    setRoom(false);
    if (next === "reminder") {
      go("vote", 0);
      clear();
      deadline(Date.now() + 60000);
      return;
    }
    if (next === "room") {
      setRoom(true);
      wait(true);
      setRound(2);
      setAfter("vote");
      go("sent", 2);
      return;
    }
    if (next === "review") push("plan");
    setRound(0);
    setChoice(0);
    go(next, 0);
  }
  const primary = (title, click) => (
    <button className="primary" onClick={click}>
      {title}
    </button>
  );
  const alt = (title, click) => <button onClick={click}>{title}</button>;
  const progress = (what, next) => {
    setChoice(index);
    setAfter(next);
    go(what);
  };
  const ballot = stage === "vote" || stage === "runoff";
  let label, message, buttons;
  if (stage === "review") {
    label =
      index === round
        ? round
          ? "Adjustment " + round + " of 2"
          : "Sol’s best match"
        : "Sol’s alternative";
    if (index === round) {
      if (round)
        message =
          "Would this time and location work better? Your firm limits still apply.";
      buttons = (
        <>
          {primary("I’m in", () => progress("sent", "chosen"))}
          {alt("Let’s adjust", () => go("adjust"))}
        </>
      );
    } else {
      message =
        "You’re comparing plans. The group is still considering " +
        name(round) +
        ".";
      buttons = (
        <>
          {primary("Back to plan", () => go("review", round))}
          {alt("Suggest this", () => {
            go("adjust");
          })}
        </>
      );
    }
  } else if (stage === "sent") {
    label = "Only you";
    message =
      after === "chosen"
        ? "You’re in. We’ll confirm if everyone agrees. You can still decide whether to attend."
        : "Your request is private. Sol will check the other plans against everyone’s limits.";
    buttons = primary("Simulate group replies", () => {
      if (after === "review") {
        setRound(round + 1);
        go("review", round + 1);
      } else if (after === "vote") {
        setRoom(true);
        wait(true);
      } else go(after, choice);
    });
  } else if (ballot) {
    label = stage === "vote" ? "Voting is open" : "Runoff · 2 tied";
    const excluded = stage === "runoff" && index === 2;
    message = excluded
      ? "This gallery didn’t reach the runoff. Pick pin 1 or 2."
      : "Tap a pin to compare plans. You get one private vote. Totals stay hidden until voting closes.";
    buttons = (
      <>
        {excluded
          ? primary("See tied plans", () => go(stage, 0))
          : primary("Vote for this", () => progress("confirm", stage))}
        {alt("Abstain", () => {
          setAfter(stage);
          setChoice(-1);
          go("confirm");
        })}
      </>
    );
  } else if (stage === "confirm") {
    label = "Only you";
    message =
      choice < 0
        ? "Abstain from this vote? You won’t be able to vote again."
        : "Vote for " + name(choice) + "? Once submitted, your vote is final.";
    buttons = (
      <>
        {primary(choice < 0 ? "Yes, abstain" : "Submit vote", () =>
          go("voted", choice < 0 ? index : choice),
        )}
        {alt("Go back", () => go(after))}
      </>
    );
  } else if (stage === "voted") {
    label = "Only you";
    message =
      choice < 0
        ? "You abstained. Your group won’t see your response."
        : "Your vote is in. Your group won’t see how you voted.";
    buttons = (
      <>
        {primary("Show result", () => go("chosen", 1))}
        {alt("Simulate tie", () =>
          go(after === "vote" ? "runoff" : "wheel", 0),
        )}
      </>
    );
  } else if (stage === "wheel") {
    label = "Tied again";
    message =
      "Let the wheel choose between Nike Art Gallery and Red Door Gallery? Everyone has to say yes.";
    buttons = (
      <>
        {primary("I agree", () => go("consent"))}
        {alt("No thanks", () => go("empty"))}
      </>
    );
  } else if (stage === "consent") {
    label = "Wheel consent";
    message = "You agreed. Try a sample outcome for the other five friends.";
    buttons = (
      <>
        {primary("All agree", () => {
          go("spin", 0);
        })}
        {alt("No consensus", () => go("empty"))}
      </>
    );
  } else if (stage === "spin") {
    label = "Everyone agreed";
    message = (
      <span className="picking">
        <i aria-hidden="true" /> Choosing between pins 1 and 2…
      </span>
    );
  } else if (stage === "empty") {
    label = "Suggestions open";
    message =
      "No plan was chosen. Everyone can suggest new places or try another date.";
    buttons = primary("Restart demo", () => start("review"));
  } else {
    label = "Group choice";
    message =
      "The group chose " +
      name(index) +
      ". Your attendance is still up to you.";
    buttons = primary("Restart demo", () => start("review"));
  }
  if (stage === "chosen" && choice !== index) {
    message =
      "The group chose " + name(choice) + ". You’re viewing an alternative.";
    buttons = primary("See group choice", () => go("chosen", choice));
  }
  const locked = stage === "spin";
  const controls = {
    index,
    setIndex: (i) => {
      if (locked) return;
      if (stage === "confirm") setStage(after);
      setIndex(i);
    },
    label,
    message,
    actions: <div className="response">{buttons}</div>,
  };
  const back = () => {
    clear();
    setRoom(true);
  };
  back.demo = () => {
    clear();
    ref.current.showModal();
  };
  back.bell = bell;
  back.status = voting
    ? "Vote · " + time + " left"
    : stage === "voted"
      ? "Response saved"
      : null;

  const privately = stage === "adjust";
  return (
    <>
      {room ? (
        <Room
          {...{
            bell,
            demo: back.demo,
            voting,
            waiting,
            stage,
            time,
            open: openMap,
            round,
          }}
        />
      ) : privately ? (
        <Chat
          name={name(round)}
          suggestion={reason}
          cancel={() => go("review", index)}
          confirm={() => progress("sent", round === 2 ? "vote" : "review")}
        />
      ) : (
        <GroupMatch
          title="Gallery day"
          back={back}
          presentation={{ ...controls, bell, status: back.status }}
          result={result}
          dest={dest}
          blocked={false}
          error=""
          readCosts={async () =>
            result.options.map((_, i) => ({
              travelMinor: (i + 1) * 100000,
              admissionMinor: 0,
              estimated: true,
            }))
          }
        />
      )}
      {panel}
      <dialog ref={ref} className="demo" aria-labelledby="demoTitle">
        <h2 id="demoTitle">Gallery day</h2>
        <p>
          Prototype only. Times, prices and group responses are examples.
          Nothing is sent.
        </p>
        <b>Jump to a moment</b>
        {Object.entries(scenes).map(([id, title]) => (
          <button key={id} onClick={() => start(id)}>
            {title}
          </button>
        ))}
        <button onClick={() => ref.current.close()}>Back to map</button>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")).render(<Demo />);
