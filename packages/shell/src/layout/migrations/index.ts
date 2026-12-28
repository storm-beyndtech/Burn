/** Takes a stored layout from one version to the next. */
export type Migration = (envelope: Record<string, unknown>) => Record<string, unknown>;

/**
 * The steps in order: the first takes version 1 to 2. None yet. A change to what is stored adds one
 * here, in a file of its own, with a test on a layout stored by the version before.
 */
export const migrations: readonly Migration[] = [];
