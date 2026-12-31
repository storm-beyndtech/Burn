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

  it("puts a copy button on a command, and on nothing else", () => {
    expect(html("```sh\nburn --help\n```")).toContain("data-copy");
    expect(html("```json\n{}\n```")).not.toContain("data-copy");
  });

  it("needs a title above a page", () => {
    expect(split("---\ntitle: One: two\n---\nText").fields).toEqual({ title: "One: two" });
    expect(() => split("Text")).toThrow("needs a title");
  });
});
