import { describe, expect, it } from "vitest";
import { render, split } from "../build/markdown.ts";

const html = (source: string) => render(source).html;

describe("Markdown for the site's pages", () => {
  it("keeps a table's columns when a cell is empty", () => {
    const rows = html("| Option | Default | Means |\n| --- | --- | --- |\n| `--rpc` | | Yours |\n");
    expect(rows).toContain("<tr><td><code>--rpc</code></td><td></td><td>Yours</td></tr>");
    expect(rows.match(/<th /g)).toHaveLength(3);
  });

  it("shows HTML as text", () => {
    expect(html("a <script>alert(1)</script> b")).not.toContain("<script>");
    expect(html("<img src=x onerror=alert(1)>")).not.toContain("<img");
  });

  it("sends a page of the docs, a file of the repo and another site where they are", () => {
    expect(html("[a](/docs/map/)")).toContain('href="/burn-by-rugburn/docs/map/"');
    expect(html("[a](repo:LICENSE)")).toContain("/Burn/blob/main/LICENSE");
    expect(html("[a](https://example.com/)")).toContain('href="https://example.com/"');
  });

  it("gives each heading a place to link to, and refuses two alike", () => {
    expect(render("## No signature\n").headings).toEqual([
      { level: 2, id: "no-signature", text: "No signature" },
    ]);
    expect(() => render("## One\n\n## One\n")).toThrow("two headings called one");
  });

  it("stops at what it can't draw", () => {
    expect(() => render("![a picture](x.png)")).toThrow("can't draw");
  });

  it("marks the parts of code, and refuses a language it has no rules for", () => {
    const shell = html("```sh\nburn fetch --rpc <url> # a note\n```");
    expect(shell).toContain('<span class="t-command">burn</span>');
    expect(shell).toContain('<span class="t-flag">--rpc</span>');
    expect(shell).toContain('<span class="t-place">&lt;url&gt;</span>');
    expect(shell).toContain("data-copy");
    expect(html('```json\n{ "a": "b" }\n```')).toContain(
      '<span class="t-key">&quot;a&quot;</span>',
    );
    expect(() => html("```cobol\nx\n```")).toThrow("no rules for code in cobol");
  });

  it("keeps every character of the code", () => {
    const source = '{ "a": [1, true, "<b>"] }';
    const shown = /<code>([\s\S]*)<\/code>/.exec(html(`\`\`\`json\n${source}\n\`\`\``))?.[1] ?? "";
    expect(
      shown
        .replace(/<[^>]+>/g, "")
        .replaceAll("&quot;", '"')
        .replaceAll("&lt;", "<")
        .replaceAll("&gt;", ">"),
    ).toBe(source);
  });

  it("draws tabs and cards, and the headings round them", () => {
    const page = render(":::tabs\n::tab One\n\nFirst\n\n::tab Two\n\nSecond\n:::\n\n## After\n");
    expect(page.html.match(/<input type="radio"/g)).toHaveLength(2);
    expect(page.html).toContain('<div class="panel"><p>Second</p></div>');
    expect(page.headings.map((each) => each.id)).toEqual(["after"]);
    expect(html(":::cards\n- [A](/docs/map/) The map.\n:::")).toContain(
      '<a href="/burn-by-rugburn/docs/map/"><b>A</b><span>The map.</span></a>',
    );
    expect(() => html(":::tabs\n::tab One\n\nFirst\n")).toThrow("never closed");
  });

  it("tells a callout from a quote", () => {
    expect(html("> [!warning] Take care.")).toContain('<aside class="callout warning">');
    expect(html("> Who paid?")).toBe("<blockquote><p>Who paid?</p></blockquote>");
    expect(() => html("> [!shout] No.")).toThrow("no callout called shout");
  });

  it("draws keys outside code only", () => {
    expect(html("Press Ctrl+K.")).toBe("<p>Press <kbd>Ctrl</kbd><kbd>K</kbd>.</p>");
    expect(html("`Ctrl+K`")).toBe("<p><code>Ctrl+K</code></p>");
  });

  it("needs a title above a page", () => {
    expect(split("---\ntitle: One: two\n---\nText").fields).toEqual({ title: "One: two" });
    expect(() => split("Text")).toThrow("needs a title");
  });
});
