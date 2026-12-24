/** How every view says how many transfers name no transaction (ADR-031, amendment 12). */
export const reportedWords = (count: number) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? "transfer" : "transfers"} reported, no signature`;
