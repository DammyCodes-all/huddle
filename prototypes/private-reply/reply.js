const get = (selector) => document.querySelector(selector);
const thread = get(".thread"),
  choices = get(".choices"),
  form = get("form"),
  input = get("textarea"),
  signal = get(".signal"),
  note = get(".note");
const disclaimer = note.textContent;
const questions = {
  availability: [
    "Availability",
    "When are you free on Saturday, Lagos time?",
    ["All day", "12–5 pm", "5–9 pm"],
    "Or type a time",
  ],
  budget: [
    "Budget including your ride home",
    "How much would you like to spend, including your ride home?",
    ["₦5,000", "₦10,000", "I’m flexible"],
    "Try 12k",
  ],
  interest: [
    "Interests",
    "What sounds fun?",
    ["Food", "Live music", "Art", "Skip"],
    "Or add an idea",
  ],
  needs: [
    "Other needs",
    "Anything I should plan around?",
    ["Step-free access", "No clubs", "Skip"],
    "Food, access or deal-breakers",
  ],
};
let draft = {},
  current,
  editing = false,
  busy = false;
function button(label, action, primary = false) {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = () => {
    if (!busy) action();
  };
  if (primary) b.className = "cta";
  choices.append(b);
  return b;
}
function message(value, mine = false) {
  const p = document.createElement("p");
  p.textContent = value;
  if (mine) p.className = "mine";
  thread.append(p);
  // Measure after the quick replies and composer have taken their space.
  queueMicrotask(() =>
    thread.scrollTo({
      top: thread.scrollHeight,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    }),
  );
}
function reset() {
  choices.replaceChildren();
  form.hidden = true;
  input.value = "";
  input.style.height = "";
  get(".send").setAttribute("aria-label", "Send reply");
  note.textContent = disclaimer;
}
function respond(value, next) {
  if (busy) return;
  busy = true;
  get(".controls").style.minHeight = get(".controls").offsetHeight + "px";
  reset();
  message(value, true);
  signal.dataset.state = "thinking";
  setTimeout(
    () => {
      busy = false;
      signal.dataset.state = "reply";
      get(".controls").style.minHeight = "";
      next();
      thread.focus({ preventScroll: true });
    },
    matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 900,
  );
}
function ask(key, prompt = questions[key][1]) {
  reset();
  current = key;
  const [, , options, hint] = questions[key];
  message(prompt);
  for (const label of options) button(label, () => answer(label));
  form.hidden = false;
  input.placeholder = hint;
  if (editing)
    button("Cancel edit", () => {
      editing = false;
      renderCard(false);
    });
}
function askForNeed(list) {
  reset();
  current = "needs";
  editing = true;
  list.inert = true;
  message("Sure, what else would you like me to keep in mind?");
  const prompt = thread.lastElementChild;
  form.hidden = false;
  input.placeholder = "Tell Sol…";
  note.textContent =
    "Type or use the mic. You can check your reply before sending.";
  button("Never mind", () => {
    prompt.remove();
    list.inert = false;
    editing = false;
    showReviewActions(list);
    list.querySelector(".add:last-child").focus();
  });
  thread.focus({ preventScroll: true });
}
function save(value) {
  draft[current] = value;
  const next = Object.keys(questions).find((key) => !(key in draft));
  if (editing || !next) review({ updated: editing });
  else ask(next);
}
function answer(value) {
  if (!value || busy) return;
  if (
    current === "budget" &&
    /^(?:i(?:['’]m| am) )?flexible[.!]?$/i.test(value)
  )
    value = "I’m flexible";
  if (current !== "budget" || value === "I’m flexible") {
    respond(value, () =>
      save(value === "Skip" ? "No preference added" : value),
    );
    return;
  }
  // Accept common dictated currency formats, while keeping ambiguous limits editable.
  const spoken = value;
  value = value
    .replace(
      /^(?:my budget is |i(?:’|')m thinking |i (?:can|could|want to) spend |i have )/i,
      "",
    )
    .replace(/^(?:about|around)\s+/i, "")
    .replace(/[.!?]$/, "")
    .replace(/,? including (?:my |the )?ride home$/i, "")
    .replace(/\s*naira$/i, "")
    .replace(/^([a-z]+) thousand$/i, (phrase, word) => {
      const units =
        "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
          " ",
        );
      const n = units.indexOf(word.toLowerCase()) + 1;
      return n ? n + "k" : phrase;
    })
    .replace(/\s+thousand$/i, "k")
    .replace(/^₦\s*/, "₦");
  const match = /^₦?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?(k)?$/i.exec(value);
  const amount =
    match &&
    Math.round(
      Number(match[1].replaceAll(",", "") + (match[2] || "")) *
        (match[3] ? 100000 : 100),
    );
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    respond(spoken, () => {
      ask(
        "budget",
        "What single amount should I use, including your ride home? You can say 10k or choose flexible.",
      );
      button("Edit last reply", () => {
        input.value = spoken;
        input.oninput();
        input.focus();
      });
    });
    return;
  }
  const money = "₦" + (amount / 100).toLocaleString("en-NG");
  respond(spoken, () => {
    message("Is " + money + " a firm maximum or a rough target?");
    for (const label of ["Firm maximum", "Rough target"])
      button(label, () => respond(label, () => save(money + " · " + label)));
    button("Change amount", () => ask("budget"));
  });
}
function review({ initial = false, updated = false } = {}) {
  reset();
  editing = false;
  const previous = thread.querySelector(".summary");
  previous?.remove();
  message(
    updated
      ? current === "needs" && draft.needs !== "No preference added"
        ? "Got it. I’ve added that to your summary."
        : "Got it. Here’s your updated summary."
      : "Okay, I think we’ve got everything. Take a look before you confirm.",
  );
  note.textContent = "";
  const showCard = () => {
    signal.dataset.state = "reply";
    renderCard(initial);
  };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) showCard();
  else setTimeout(showCard, 850);
}
function renderCard(initial) {
  const list = document.createElement("section");
  list.className = "summary";
  const title = document.createElement("h1");
  title.textContent = "Your Saturday";
  list.append(title);
  for (const [key, [label]] of Object.entries(questions)) {
    const row = document.createElement("button");
    row.className = "answer";
    const skipped = draft[key] === "No preference added";
    const detail = document.createElement("strong");
    detail.textContent = skipped
      ? key === "interest"
        ? "+ Add an interest"
        : "+ Add a need"
      : draft[key];
    row.setAttribute(
      "aria-label",
      skipped ? detail.textContent : "Change " + label + ", " + draft[key],
    );
    if (skipped) {
      row.classList.add("add");
      row.append(detail);
    } else {
      const copy = document.createElement("span");
      const heading = document.createElement("small");
      heading.textContent = {
        availability: "Saturday · Lagos time",
        budget: "Budget including your ride home",
        interest: "Interests",
        needs: "Other needs",
      }[key];
      copy.append(heading, detail);
      row.append(get("#" + key + "-icon").content.cloneNode(true), copy);
    }
    row.onclick = () => {
      if (key === "needs" && skipped) return askForNeed(list);
      editing = true;
      list.remove();
      ask(key);
      if (!skipped && draft[key] !== "I’m flexible") {
        input.value =
          key === "budget" ? draft[key].split(" · ")[0] : draft[key];
        input.oninput();
      }
      thread.focus({ preventScroll: true });
    };
    list.append(row);
  }
  thread.append(list);
  showReviewActions(list, initial);
}
function showReviewActions(list, initial = false) {
  reset();
  note.textContent = "Tap an answer to change it before you confirm.";
  button(
    "Confirm private reply",
    () => {
      reset();
      signal.dataset.state = "confirmed";
      const historyNodes = Array.from(thread.children);
      thread.replaceChildren();
      message("That’s the end of the preview. Nothing was saved to a room.");
      button("Review again", () => {
        thread.replaceChildren(...historyNodes);
        signal.dataset.state = "reply";
        showReviewActions(list);
      });
      button("Start over", () => {
        if (location.search) history.replaceState(null, "", location.pathname);
        location.reload();
      });
      thread.focus();
    },
    true,
  );
  // Keep the start of a long recap visible on short phones.
  thread.scrollTo({
    top:
      thread.scrollTop +
      list.getBoundingClientRect().top -
      thread.getBoundingClientRect().top -
      10,
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
  if (!initial) thread.focus({ preventScroll: true });
}
form.onsubmit = (event) => {
  event.preventDefault();
  answer(input.value.trim());
};

input.oninput = () => {
  signal.dataset.state = input.value ? "typing" : "rest";
  input.style.height = "auto";
  input.style.height = input.scrollHeight + "px";
};
input.onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    form.requestSubmit();
  }
};
if (new URLSearchParams(location.search).has("review")) {
  draft = {
    availability: "5–9 pm",
    budget: "₦10,000 · Firm maximum",
    interest: "Live music",
    needs: "No preference added",
  };
  message(questions.availability[1]);
  message(draft.availability, true);
  message(questions.budget[1]);
  message("₦10,000", true);
  message("Is ₦10,000 a firm maximum or a rough target?");
  message("Firm maximum", true);
  message(questions.interest[1]);
  message(draft.interest, true);
  message(questions.needs[1]);
  message("Skip", true);
  queueMicrotask(() => review({ initial: true }));
} else ask("availability");
