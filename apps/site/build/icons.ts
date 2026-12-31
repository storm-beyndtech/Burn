/** The few drawings the frame needs. The marks belong to the companies they stand for. */
const icon = (view: number, path: string, how = 'fill="currentColor"') =>
  `<svg viewBox="0 0 ${view} ${view}" ${how} aria-hidden="true"><path d="${path}"/></svg>`;
const line = 'fill="none" stroke="currentColor" stroke-width="1.5"';

export const github = icon(
  16,
  "M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z",
);
export const discord = icon(
  24,
  "M20.3 5.1a19 19 0 0 0-4.7-1.5l-.6 1.2a17.8 17.8 0 0 0-6 0l-.6-1.2a19 19 0 0 0-4.7 1.5C.7 9.5-.1 13.8.3 18a19 19 0 0 0 5.8 2.9l1.2-1.9-1.8-.9.4-.3a14 14 0 0 0 12.2 0l.4.3-1.8.9 1.2 1.9a19 19 0 0 0 5.8-2.9c.5-4.8-.8-9-3.4-12.9ZM8.3 15.5c-1 0-1.8-1-1.8-2.2s.8-2.2 1.8-2.2 1.8 1 1.8 2.2-.8 2.2-1.8 2.2Zm7.4 0c-1 0-1.8-1-1.8-2.2s.8-2.2 1.8-2.2 1.8 1 1.8 2.2-.8 2.2-1.8 2.2Z",
);
export const x = icon(24, "M4 3h4l12 18h-4zM19 3l-7 8m-1 2-7 8", line);
export const menu = icon(16, "M2 5h12M2 11h12", line);
/** The theme that is on: a moon in the dark, a sun in the light. */
export const theme =
  '<svg class="on-dark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg><svg class="on-light" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><circle cx="12" cy="12" r="3.25"/><path d="M12 2.5v3m0 13v3M2.5 12h3m13 0h3M5.3 5.3l2.1 2.1m9.2 9.2 2.1 2.1m0-13.4-2.1 2.1m-9.2 9.2-2.1 2.1"/></svg>';
export const pause =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path class="stop" d="M4 3v10m7-10v10" stroke="currentColor" stroke-width="2"/><path class="play" d="m4 2 9 6-9 6z" fill="currentColor"/></svg>';
export const reticle =
  '<svg class="reticle" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d="M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4"/><path class="cross" d="M6 8h4M8 6v4"/></svg>';
