const get = (selector) => document.querySelector(selector);
const thread = get(".thread"),
  choices = get(".choices"),
  form = get("form"),
  input = get("input"),
  signal = get(".signal"),
  note = get(".note");
const disclaimer = note.textContent;
const questions = {
  availability: [
    "Availability",
    "When are you free on Saturday, Lagos time?",
    ["All day", "12–5 pm", "5–9 pm"],
    "Or type a time",
    "From 2 to 7 pm",
  ],
  budget: [
    "Budget including your ride home",
    "How much would you like to spend, including your ride home?",
    ["₦5,000", "₦10,000", "I’m flexible"],
    "Try 12k",
    "15000",
  ],
  interest: [
    "Interests",
    "What sounds fun?",
    ["Food", "Live music", "Art", "Skip"],
    "Or add an idea",
    "Live music",
  ],
  needs: [
    "Other needs",
    "Anything I should plan around?",
    ["Step-free access", "No clubs", "Skip"],
    "Food, access or deal-breakers",
    "No clubs",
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
  queueMicrotask(() => (thread.scrollTop = thread.scrollHeight));
}
function reset() {
  choices.replaceChildren();
  form.hidden = true;
  input.value = "";
  get(".voice").hidden = false;
  get(".send").setAttribute("aria-label", "Send reply");
  note.textContent = disclaimer;
}
function respond(value, next) {
  if (busy) return;
  busy = true;
  reset();
  message(value, true);
  signal.dataset.state = "thinking";
  setTimeout(
    () => {
      busy = false;
      signal.dataset.state = "reply";
      next();
      thread.focus({ preventScroll: true });
    },
    matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1050,
  );
}
function ask(key, showPrompt = true) {
  reset();
  current = key;
  const [, prompt, options, hint] = questions[key];
  if (showPrompt) message(prompt);
  for (const label of options) button(label, () => answer(label));
  form.hidden = false;
  input.placeholder = hint;
  if (editing) button("Cancel edit", review);
}
function save(value) {
  draft[current] = value;
  const next = Object.keys(questions).find((key) => !(key in draft));
  if (editing || !next) review();
  else ask(next);
}
function answer(value) {
  if (!value || busy) return;
  if (current !== "budget" || value === "I’m flexible") {
    respond(value, () =>
      save(value === "Skip" ? "No preference added" : value),
    );
    return;
  }
  const match = /^₦?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?(k)?$/i.exec(value);
  const amount =
    match &&
    Math.round(
      Number(match[1].replaceAll(",", "") + (match[2] || "")) *
        (match[3] ? 100000 : 100),
    );
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    note.textContent =
      "Enter one amount like 10k or ₦10,000, or choose flexible.";
    input.focus();
    return;
  }
  const money = "₦" + (amount / 100).toLocaleString("en-NG");
  respond(money, () => {
    message("Is " + money + " a firm maximum or a rough target?");
    for (const label of ["Firm maximum", "Rough target"])
      button(label, () => respond(label, () => save(money + " · " + label)));
    button("Change amount", () => ask("budget"));
  });
}
function review() {
  reset();
  editing = false;
  thread.replaceChildren();
  const title = document.createElement("h1");
  title.textContent = "Does this look right?";
  const list = document.createElement("div");
  list.className = "summary";
  for (const [key, [label]] of Object.entries(questions)) {
    const row = document.createElement("button");
    row.className = "row";
    const detail = document.createElement("span"),
      heading = document.createElement("small"),
      edit = document.createElement("b");
    heading.textContent = label;
    detail.append(heading, draft[key]);
    edit.textContent = "Edit";
    row.append(detail, edit);
    row.onclick = () => {
      editing = true;
      thread.replaceChildren();
      ask(key);
      if (draft[key] !== "No preference added" && draft[key] !== "I’m flexible")
        input.value =
          key === "budget" ? draft[key].split(" · ")[0] : draft[key];
      thread.focus();
    };
    list.append(row);
  }
  thread.append(title, list);
  thread.scrollTop = 0;
  button(
    "Confirm private reply",
    () => {
      reset();
      signal.dataset.state = "confirmed";
      thread.replaceChildren();
      message("That’s the end of the preview. Nothing was saved to a room.");
      button("Review again", review);
      button("Start over", () => location.reload());
      thread.focus();
    },
    true,
  );
}
form.onsubmit = (event) => {
  event.preventDefault();
  answer(input.value.trim());
};
input.oninput = () => (signal.dataset.state = input.value ? "typing" : "rest");
get(".voice").onclick = () => {
  const original = input.value;
  form.hidden = true;
  choices.replaceChildren();
  message(
    "Voice would send your recording to AssemblyAI for transcription. This preview uses a sample and won’t record you.",
  );
  function restore() {
    choices.replaceChildren();
    thread.lastElementChild.remove();
    ask(current, false);
    thread.scrollTop = thread.scrollHeight;
    input.value = original;
    input.focus();
  }
  button("Try sample transcript", () => {
    choices.replaceChildren();
    form.hidden = false;
    get(".voice").hidden = true;
    input.value = questions[current][4];
    note.textContent = "Sample transcript · Check or edit before sending.";
    get(".send").setAttribute("aria-label", "Use transcript");
    button("Discard transcript", restore);
    input.focus();
    input.select();
    thread.scrollTop = thread.scrollHeight;
  });
  button("Keep typing", restore);
  thread.focus();
};
ask("availability");
