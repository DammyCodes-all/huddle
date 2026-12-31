"use client";
import { SolPose } from "../sol-pose";
import { useState } from "react";
import s from "./gallery.module.css";

const poses = [
  "Welcome",
  "Listening",
  "Waiting",
  "Exploring",
  "Thinking",
  "Celebrating",
];
const activities = ["Cinema", "Games", "Picnic", "Dinner"];
function Art({ name, size }: { name: string; size: number }) {
  if (name.startsWith("sol-"))
    return (
      <SolPose pose={name.slice(4).toLowerCase()} width={size} height={size} />
    );
  return (
    <img
      src={`/brand/${name.toLowerCase()}.svg`}
      alt=""
      width={size}
      height={size}
    />
  );
}
export default function Gallery() {
  const [choice, choose] = useState("Picnic");
  const [amount, setAmount] = useState("10000");
  const [confirmed, confirm] = useState(false);
  const valid = /^[1-9]\d{0,8}$/.test(amount);
  return (
    <main className={s.page}>
      <div className={s.wrap}>
        <header>
          <img width="142" src="/brand/wordmark-light.svg" alt="Huddle" />
          <b>DESIGN PLAYGROUND</b>
        </header>
        <section>
          <h1>Meet Sol.</h1>
          <p>One sunny face, six ways to help friends get outside.</p>
          <div className={s.grid}>
            {poses.map((p) => (
              <figure key={p}>
                <Art name={"sol-" + p} size={156} />
                <figcaption>{p}</figcaption>
              </figure>
            ))}
          </div>
        </section>
        <div className={s.pair}>
          <section>
            <h2>What sounds fun?</h2>
            <p>Choose an activity to try the controls.</p>
            <div className={s.choices}>
              {activities.map((a) => (
                <button
                  type="button"
                  key={a}
                  aria-pressed={choice === a}
                  onClick={() => {
                    choose(a);
                    confirm(false);
                  }}
                >
                  <Art name={"activity-" + a} size={58} />
                  {a}
                  {choice === a && <span aria-hidden>✓</span>}
                </button>
              ))}
            </div>
            <label htmlFor="amount">Your limit (₦)</label>
            <input
              id="amount"
              value={amount}
              inputMode="numeric"
              aria-invalid={!valid}
              aria-describedby="hint"
              onChange={(e) => {
                setAmount(e.target.value);
                confirm(false);
              }}
            />
            <small id="hint">
              {valid
                ? "Include your ride home. Preview only."
                : "Enter a positive whole amount up to nine digits."}
            </small>
            <button
              className={s.action}
              disabled={!valid}
              onClick={() => confirm(!confirmed)}
            >
              {confirmed ? "Reset preview" : "Preview confirmation"}
            </button>
          </section>
          <section>
            <h2>Saturday plans</h2>
            <p>Sample invitation · Lagos</p>
            <div className={s.scene} key={String(confirmed)}>
              <Art
                name={confirmed ? "sol-celebrating" : "pin-sol"}
                size={112}
              />
            </div>
            <h3 aria-live="polite">
              {confirmed ? choice + " confirmed!" : choice + " with friends"}
            </h3>
            <div className={s.row}>
              {["#ffcd9e", "#c8bdff", "#a4ead5"].map((c, i) => (
                <span key={c} style={{ background: c }}>
                  {["AY", "TO", "BO"][i]}
                </span>
              ))}
              <b>3 friends</b>
            </div>
            <div className={s.row}>
              {[1, 2, 3].map((i) => (
                <Art key={i} name={"pin-" + i} size={44} />
              ))}
              <button disabled>Loading…</button>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
