/**
 * For results that can arrive out of order. Call the returned function when starting
 * a request; it returns a check that stays true until the next request is started.
 */
export function createLatestRequestTracker(): () => () => boolean {
  let latest = 0;
  return () => {
    const id = ++latest;
    return () => id === latest;
  };
}
