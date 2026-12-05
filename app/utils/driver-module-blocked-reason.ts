/** Tooltip when a catalog module needs a newer HamBench build than this app provides. */
export function moduleRequiresNewerHamBench(minApiVersion: string): string {
  const trimmed = minApiVersion.trim();

  if (trimmed.length > 0) {
    return `Requires HamBench ${trimmed} or newer`;
  }

  return 'Requires a newer version of HamBench';
}