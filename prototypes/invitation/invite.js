const link = document.getElementById("link").textContent;
const message = document.getElementById("message").textContent;
const handoff = document.getElementById("handoff");
const copy = document.getElementById("copy");
const statusLabel = copy.querySelector("span");
const manual = document.getElementById("manual");
const address = document.getElementById("address");

handoff.querySelector(".bubble").textContent = message + "\n\n" + link;
document.getElementById("share").onclick = () => handoff.showModal();
document.getElementById("continue").onclick = () =>
  document.getElementById("room").showModal();

let reset;
copy.onclick = async () => {
  clearTimeout(reset);
  try {
    await navigator.clipboard.writeText(link);
    manual.hidden = true;
    statusLabel.textContent = "Link copied";
    reset = setTimeout(() => (statusLabel.textContent = "Copy link"), 2500);
  } catch {
    statusLabel.textContent = "Copy link";
    manual.hidden = false;
    address.value = link;
    address.focus();
    address.select();
  }
};
