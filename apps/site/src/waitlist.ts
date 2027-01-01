/** The version of the privacy notice the form showed, kept beside what it collected. */
export const NOTICE = "2026-12-31";

const missing: Readonly<Record<string, string>> = {
  email: "Enter your email address.",
  role: "Choose the role that fits best.",
  primary_use_case: "Choose what you would use Burn for.",
};

/** What is wrong with a field, or null. */
export function wrongWith(name: string, value: string): string | null {
  const text = value.trim();
  if (name in missing && text === "") return missing[name] ?? null;
  if (name === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text))
    return "That email address doesn’t look right.";
  if (name === "x_handle" && text !== "" && !/^@?[A-Za-z0-9_]{1,15}$/.test(text))
    return "An X handle has up to 15 letters, digits or underscores.";
  if (name === "organization" && text.length > 120) return "Keep this under 120 characters.";
  return null;
}

/** `?ref=` in the page's address, when it is a simple label. */
export const campaign = (search: string) => {
  const ref = new URLSearchParams(search).get("ref") ?? "";
  return /^[a-z0-9-]{1,64}$/.test(ref) ? ref : null;
};

const said = (status: number, wait: string | null) => {
  if (status === 409) return "This email is already on the waitlist.";
  if (status === 429) {
    const minutes = Math.ceil(Number(wait) / 60);
    return minutes > 0
      ? `Too many tries. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`
      : "Too many tries. Try again in a few minutes.";
  }
  if (status === 400) return "Something here isn’t right. Check each answer and try again.";
  return "That didn’t reach us. Nothing you typed is lost, so try again.";
};

/** Sends the form and says what happened. Nothing is sent, or read from the address, before that. */
export function joining(page: Document, send: typeof fetch) {
  for (const form of page.querySelectorAll<HTMLFormElement>("form[data-waitlist]")) {
    const button = form.querySelector<HTMLButtonElement>("button[type=submit]");
    const problem = form.querySelector<HTMLElement>("[data-problem]");
    const fields = [...form.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[name]")];
    if (!button || !problem) continue;

    const tell = (place: HTMLElement | null, words: string | null) => {
      if (!place) return;
      place.textContent = words;
      place.hidden = words === null;
    };
    const check = (field: HTMLInputElement | HTMLSelectElement) => {
      const wrong = wrongWith(field.name, field.value);
      field.setAttribute("aria-invalid", String(wrong !== null));
      tell(page.getElementById(`${field.id}-wrong`), wrong);
      return wrong === null;
    };
    for (const field of fields)
      field.addEventListener("input", () => {
        if (field.getAttribute("aria-invalid") === "true") check(field);
      });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (button.disabled) return;
      tell(problem, null);
      const bad = fields.filter((field) => !check(field));
      if (bad[0]) {
        bad[0].focus();
        return;
      }
      const words = button.firstChild;
      const label = words?.textContent ?? "";
      const say = (text: string) => {
        if (words) words.textContent = text;
      };
      button.disabled = true;
      say("Sending ");
      let status = 0;
      let wait: string | null = null;
      let emailed = false;
      try {
        const answer = await send(form.action, {
          method: "POST",
          credentials: "omit",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...Object.fromEntries(fields.map((field) => [field.name, field.value.trim()])),
            source: form.dataset.waitlist,
            campaign: campaign(location.search),
            privacy_notice_version: NOTICE,
          }),
        });
        status = answer.status;
        wait = answer.headers.get("Retry-After");
        if (status === 201)
          emailed = (await answer.json().catch(() => null))?.confirmation_email === true;
      } catch {
        // No answer at all: said below, like any other failure.
      }
      // Only a saved row is a yes.
      if (status === 201) {
        const done = page.createElement("p");
        done.className = "joined";
        done.tabIndex = -1;
        done.setAttribute("role", "status");
        done.textContent = `You are on the Burn Workstation waitlist. We will contact you by email.${emailed ? " A confirmation is on its way." : ""}`;
        form.replaceWith(done);
        done.focus();
        return;
      }
      button.disabled = false;
      say(label);
      tell(problem, said(status, wait));
    });
  }
}
