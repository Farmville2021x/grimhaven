// Coordinates model URL loads so a second caller waits for the in-flight
// request. Treating "already loading" as "already done" used to re-enter
// plant scatter and overflow the stack.

export function createLoadGate() {
  const inflight = new Map();

  function loadUrls(urls, after, hooks) {
    const start = [];
    const wait = [];
    for (const url of urls || []) {
      if (!url || start.includes(url) || wait.includes(url)) continue;
      if (hooks.settled(url)) continue;
      if (inflight.has(url) || (hooks.inFlight && hooks.inFlight(url))) wait.push(url);
      else start.push(url);
    }
    if (!start.length && !wait.length) {
      if (after) after();
      return;
    }
    let left = start.length + wait.length;
    const done = () => {
      left -= 1;
      if (left === 0 && after) after();
    };
    for (const url of wait) {
      const list = inflight.get(url);
      if (list) list.push(done);
      else if (hooks.waitFor) hooks.waitFor(url, done);
      else done();
    }
    for (const url of start) {
      const list = [done];
      inflight.set(url, list);
      hooks.start(url, () => {
        const cbs = inflight.get(url) || list;
        inflight.delete(url);
        for (const cb of cbs) cb();
      });
    }
  }

  return { loadUrls, inflight };
}
