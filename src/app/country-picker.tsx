import { useEffect, useId, useRef, useState } from "react";
import {
  countries,
  countryCode,
  countryName,
  matchingCountries,
} from "../countries";
import { WelcomeIcon } from "./welcome-icon";
import form from "./room.module.css";
import s from "./country-picker.module.css";

export function CountryPicker({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState(false);
  const [index, setIndex] = useState(0);
  const [touched, setTouched] = useState(false);
  const code = countryCode(value);
  const options = filter ? matchingCountries(value) : countries;
  const active = options[index];
  const invalid = !open && touched && !!value.trim() && !code;
  function show() {
    setFilter(false);
    setIndex(
      Math.max(
        0,
        countries.findIndex((c) => c.code === code),
      ),
    );
    setOpen(true);
  }
  function pick(name: string) {
    onChange(name);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const viewport = window.visualViewport;
    function reveal() {
      const field = input.current;
      if (!field || !viewport) return;
      const rect = field.getBoundingClientRect();
      // Leave room for the first few options above the software keyboard.
      const bottom = viewport.offsetTop + viewport.height;
      const space = Math.min(166, viewport.height / 2);
      const delta = Math.min(
        rect.top - viewport.offsetTop - 32,
        rect.bottom + space - bottom,
      );
      if (delta > 0) window.scrollBy(0, delta);
    }
    reveal();
    viewport?.addEventListener("resize", reveal);
    return () => viewport?.removeEventListener("resize", reveal);
  }, [open]);
  useEffect(() => {
    const panel = list.current;
    if (!open || !panel) return;
    const item = panel.children[index];
    if (!(item instanceof HTMLElement)) return;
    if (item.offsetTop < panel.scrollTop) panel.scrollTop = item.offsetTop;
    else if (
      item.offsetTop + item.offsetHeight >
      panel.scrollTop + panel.clientHeight
    )
      panel.scrollTop = item.offsetTop + item.offsetHeight - panel.clientHeight;
  }, [index, open, filter, value]);
  return (
    <>
      <label htmlFor={id}>Country</label>
      <div className={form.field + " " + s.field}>
        <input
          ref={input}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          aria-controls={open ? id + "-list" : undefined}
          aria-activedescendant={
            open && active ? id + "-" + active.code : undefined
          }
          aria-invalid={invalid}
          aria-describedby={invalid ? id + "-error" : undefined}
          placeholder="Choose a country"
          autoComplete="off"
          spellCheck={false}
          maxLength={100}
          value={value}
          disabled={disabled}
          onFocus={(e) => {
            show();
            e.currentTarget.select();
          }}
          onClick={() => {
            if (!open) show();
          }}
          onBlur={() => {
            setOpen(false);
            setTouched(true);
            if (code) onChange(countryName(code));
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setFilter(true);
            setIndex(0);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape" && open) {
              e.preventDefault();
              setOpen(false);
            }
            if (e.key === "Enter") {
              e.preventDefault();
              if (!open) show();
              else if (active) pick(active.name);
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              if (!open) show();
              else
                setIndex((i) =>
                  Math.max(
                    0,
                    Math.min(
                      options.length - 1,
                      i + (e.key === "ArrowDown" ? 1 : -1),
                    ),
                  ),
                );
            }
          }}
        />
        <button
          type="button"
          data-detail
          tabIndex={-1}
          disabled={disabled}
          aria-label={open ? "Hide countries" : "Show countries"}
          aria-expanded={open}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (open) setOpen(false);
            else {
              input.current?.focus();
              show();
            }
          }}
        >
          <WelcomeIcon name="next" />
        </button>
      </div>
      {open && (
        <>
          <div
            ref={list}
            className={s.list}
            id={id + "-list"}
            tabIndex={-1}
            role="listbox"
            aria-label="Countries"
            onMouseDown={(e) => e.preventDefault()}
          >
            {options.map((c, i) => (
              <div
                role="option"
                id={id + "-" + c.code}
                key={c.code}
                aria-selected={index === i}
                onClick={() => pick(c.name)}
              >
                {c.name}
                <span aria-hidden="true">{c.code}</span>
              </div>
            ))}
          </div>
          {!options.length && (
            <div role="status" className={s.empty}>
              No matching country
            </div>
          )}
        </>
      )}
      {invalid && (
        <div id={id + "-error"} role="alert" className={s.empty}>
          Enter a country name or two-letter code.
        </div>
      )}
    </>
  );
}
