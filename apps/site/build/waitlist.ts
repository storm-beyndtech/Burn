import { go } from "./home.ts";
import { links } from "./links.ts";

export const roles = [
  ["independent_investigator", "Independent investigator"],
  ["protocol_security", "Protocol security"],
  ["exchange_wallet_security", "Exchange or wallet security"],
  ["audit_firm", "Audit firm"],
  ["researcher", "Researcher"],
  ["other", "Other"],
] as const;

export const uses = [
  ["incident_tracing", "Trace stolen or suspicious funds"],
  ["security_monitoring", "Monitor protocol or wallet activity"],
  ["auditing", "Audit or review smart contract and token activity"],
  ["public_verification", "Verify and publish reproducible investigations"],
  ["research", "Academic, market, or security research"],
  ["other", "Other"],
] as const;

export type Source = "landing" | "case_binance_solana_2026" | "rugburn_waitlist";

const pick = (name: string, label: string, options: readonly (readonly [string, string])[]) =>
  `<div class="field"><label for="w-${name}">${label}</label><select id="w-${name}" name="${name}" required aria-describedby="w-${name}-wrong"><option value="">Choose one</option>${options
    .map(([value, text]) => `<option value="${value}">${text}</option>`)
    .join("")}</select><p class="wrong" id="w-${name}-wrong" hidden></p></div>`;

const type = (name: string, label: string, how: string) =>
  `<div class="field"><label for="w-${name}">${label}</label><input id="w-${name}" name="${name}" ${how} aria-describedby="w-${name}-wrong"><p class="wrong" id="w-${name}-wrong" hidden></p></div>`;

/** The one form, for the landing and later for a case's page. It works only with the script. */
export const waitlist = (source: Source) => `<section class="waitlist" id="waitlist">
<h1>Join the waitlist</h1>
<p class="lead">Burn is the open-source, verifiable forensics workstation and agent harness for Solana. Tell us what you investigate and we will contact you about early access.</p>
<form data-waitlist="${source}" action="${links.waitlist}" method="post" novalidate>
${type("email", "Email", 'type="email" required maxlength="254" autocomplete="email"')}
${pick("role", "Your role", roles)}
${pick("primary_use_case", "What you would use Burn for", uses)}
${type("x_handle", "X handle <span>optional</span>", 'type="text" maxlength="16" autocomplete="off" spellcheck="false"')}
${type("organization", "Organization <span>optional</span>", 'type="text" maxlength="120" autocomplete="organization"')}
<div class="trap" aria-hidden="true"><label for="w-website">Website</label><input id="w-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
<p class="note">We use these details only to contact you about Burn. To have them deleted, write to <a href="mailto:support@rugburn.io">support@rugburn.io</a>. See the <a href="${links.privacy}">privacy notice</a>.</p>
<p class="wrong" data-problem role="alert" hidden></p>
<button class="go" type="submit">${go("Join the waitlist")}</button>
</form>
</section>`;
