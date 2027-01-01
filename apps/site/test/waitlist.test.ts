// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { waitlist } from "../build/waitlist.ts";
import { campaign, joining } from "../src/waitlist.ts";

const send = vi.fn<typeof fetch>();
const answers = (status: number, headers: Record<string, string> = {}) =>
  send.mockResolvedValueOnce(new Response(null, { status, headers }));

const at = <T extends Element = HTMLInputElement>(where: string) => {
  const found = document.querySelector<T>(where);
  if (!found) throw new Error(`no ${where}`);
  return found;
};
const fill = () => {
  at("[name=email]").value = " ada@example.com ";
  at("[name=role]").value = "researcher";
  at("[name=primary_use_case]").value = "research";
};
const submit = async () => {
  at<HTMLButtonElement>("button[type=submit]").click();
  await new Promise((done) => setTimeout(done));
};
const problem = () => at<HTMLElement>("[data-problem]");

beforeEach(() => {
  send.mockReset();
  document.body.innerHTML = waitlist("landing");
  joining(document, send);
});

describe("the waitlist form", () => {
  it("sends nothing until it is asked to", () => {
    fill();
    expect(send).not.toHaveBeenCalled();
  });

  it("speaks of a confirmation only when one was sent", async () => {
    answers(201);
    fill();
    await submit();
    expect(at("[role=status]").textContent).not.toContain("confirmation");
    document.body.innerHTML = waitlist("landing");
    joining(document, send);
    send.mockResolvedValueOnce(Response.json({ confirmation_email: true }, { status: 201 }));
    fill();
    await submit();
    expect(at("[role=status]").textContent).toContain("A confirmation is on its way.");
  });

  it("names what is missing, and goes to the first", async () => {
    await submit();
    expect(send).not.toHaveBeenCalled();
    expect(at("#w-email-wrong").textContent).toBe("Enter your email address.");
    expect(at("#w-role-wrong").textContent).toBe("Choose the role that fits best.");
    expect(document.activeElement).toBe(at("[name=email]"));
    expect(at("[name=email]").getAttribute("aria-invalid")).toBe("true");
  });

  it("sends what was typed, with where the form stands", async () => {
    answers(201);
    fill();
    await submit();
    const [to, how] = send.mock.calls[0] ?? [];
    expect(to).toBe("https://www.rugburn.io/api/burn-waitlist");
    expect(how?.credentials).toBe("omit");
    expect(JSON.parse(String(how?.body))).toEqual({
      email: "ada@example.com",
      role: "researcher",
      primary_use_case: "research",
      x_handle: "",
      organization: "",
      website: "",
      source: "landing",
      campaign: null,
      privacy_notice_version: "2026-12-31",
    });
    expect(document.querySelector("form")).toBeNull();
    expect(at("[role=status]").textContent).toContain("You are on the Burn Workstation waitlist.");
  });

  it.each([
    [409, {}, "already on the waitlist"],
    [429, { "Retry-After": "600" }, "Try again in 10 minutes."],
    [400, {}, "Check each answer"],
    [503, {}, "didn’t reach us"],
    [202, {}, "didn’t reach us"],
  ])("says what a %i means, and keeps what was typed", async (status, headers, words) => {
    answers(status, headers as Record<string, string>);
    fill();
    await submit();
    expect(problem().textContent).toContain(words);
    expect(at("[name=email]").value).toContain("ada@example.com");
    expect(at<HTMLButtonElement>("button[type=submit]").disabled).toBe(false);
  });

  it("says so when no answer comes", async () => {
    send.mockRejectedValueOnce(new TypeError("offline"));
    fill();
    await submit();
    expect(problem().hidden).toBe(false);
  });
});

it("takes only a simple label from the address", () => {
  expect(campaign("?ref=solana-week")).toBe("solana-week");
  expect(campaign("?ref=<b>")).toBeNull();
  expect(campaign("")).toBeNull();
});
