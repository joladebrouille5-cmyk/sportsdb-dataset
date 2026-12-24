/**
 * The coins taken and still in the air, which the counter does not show yet. Each take is released in its own time:
 * a second one does not let go of the first's coins, nor the first of the second's.
 */
export function coinHold(onChange: (held: number) => void, delay: number) {
  let held = 0;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const change = (by: number) => {
    held += by;
    onChange(held);
  };
  return {
    add(coins: number) {
      change(coins);
      const timer = setTimeout(() => {
        timers.delete(timer);
        change(-coins);
      }, delay);
      timers.add(timer);
    },
    clear() {
      timers.forEach(clearTimeout);
      timers.clear();
    },
  };
}
