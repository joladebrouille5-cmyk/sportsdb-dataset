import { describe, expect, it, vi } from "vitest";
import { createSound, type AudioBackend } from "./sound";

function fakeBackend() {
  return {
    load: vi.fn(async () => {}),
    play: vi.fn(),
    loop: vi.fn(),
    fade: vi.fn(),
    stopAll: vi.fn(),
  } satisfies AudioBackend;
}

describe("son", () => {
  it("rien ne joue avant unlock()", () => {
    const b = fakeBackend();
    const sound = createSound(b);
    sound.setVolumes({ sfx: 1, ambience: 1 });
    sound.ambience("menu");
    sound.play("tap");
    sound.swell(1.4, 300);
    expect(b.load).not.toHaveBeenCalled();
    expect(b.play).not.toHaveBeenCalled();
    expect(b.loop).not.toHaveBeenCalled();
    expect(b.fade).not.toHaveBeenCalled();

    sound.unlock();
    expect(b.load).toHaveBeenCalledTimes(1);
    expect(b.loop).toHaveBeenCalledWith("menu", expect.any(Number), expect.any(Number));
    sound.play("tap");
    expect(b.play).toHaveBeenCalledWith("tap", 1, expect.any(Number));
  });

  it("volume des effets à 0 : play n'appelle pas le backend", () => {
    const b = fakeBackend();
    const sound = createSound(b);
    sound.unlock();
    sound.setVolumes({ sfx: 0, ambience: 0.5 });
    sound.play("tap");
    sound.play("goal_roar", { volume: 1 });
    expect(b.play).not.toHaveBeenCalled();

    sound.setVolumes({ sfx: 0.5, ambience: 0.5 });
    sound.play("coin", { volume: 0.5, rate: 1 });
    expect(b.play).toHaveBeenCalledWith("coin", 0.25, 1);
  });

  it("ambience(stadium) puis ambience(menu) fait un fondu croisé", () => {
    const b = fakeBackend();
    const sound = createSound(b);
    sound.unlock();
    sound.ambience("stadium", 900);
    const level = b.loop.mock.calls[0]![1];
    expect(b.loop).toHaveBeenCalledWith("stadium", level, 900);
    expect(level).toBeGreaterThan(0);

    sound.ambience("menu", 900);
    expect(b.fade).toHaveBeenCalledWith("stadium", 0, 900);
    expect(b.loop).toHaveBeenLastCalledWith("menu", level, 900);
    expect(b.stopAll).not.toHaveBeenCalled();
  });

  it("suspend() arrête tout ; resume() relance seulement l'ambiance en cours", () => {
    const b = fakeBackend();
    const sound = createSound(b);
    sound.unlock();
    sound.ambience("stadium");
    sound.ambience("menu");
    sound.play("whistle");

    sound.suspend();
    expect(b.stopAll).toHaveBeenCalledTimes(1);
    sound.play("tap");
    sound.ambience("tunnel");
    expect(b.play).toHaveBeenCalledTimes(1);
    expect(b.loop).toHaveBeenCalledTimes(2);

    sound.resume();
    expect(b.loop).toHaveBeenCalledTimes(3);
    expect(b.loop).toHaveBeenLastCalledWith("tunnel", expect.any(Number), expect.any(Number));
    expect(b.play).toHaveBeenCalledTimes(1);
  });

  it("swell ne dépasse jamais 1,6 fois le volume d'ambiance réglé", () => {
    const b = fakeBackend();
    const sound = createSound(b);
    sound.unlock();
    for (const ambience of [0.3, 1]) {
      sound.setVolumes({ sfx: 1, ambience });
      sound.ambience(null, 0);
      sound.ambience("stadium", 0);
      const level = b.loop.mock.lastCall![1];

      sound.swell(1.3, 400);
      expect(b.fade.mock.lastCall![1]).toBeCloseTo(1.3 * level);
      for (const huge of [1.7, 3, 50]) {
        sound.swell(huge, 400);
        const [id, to] = b.fade.mock.lastCall!;
        expect(id).toBe("stadium");
        expect(to).toBeCloseTo(1.6 * level);
        expect(to).toBeLessThanOrEqual(1);
      }
    }
  });
});
