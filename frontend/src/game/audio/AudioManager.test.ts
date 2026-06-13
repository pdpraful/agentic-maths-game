import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock Phaser to avoid canvas requirement in test environment
vi.mock("phaser", () => ({ default: {} }));

import { AudioManager, ZONE_MUSIC, SFX } from "./AudioManager";

// ── Mock helpers ─────────────────────────────────────────────────────────────

function createMockSound(key: string) {
  return {
    key,
    volume: 0,
    play: vi.fn(),
    stop: vi.fn(),
    destroy: vi.fn(),
  };
}

function createMockScene(options?: { hasSound?: boolean; loadedKeys?: string[] }) {
  const { hasSound = true, loadedKeys = [] } = options ?? {};

  const scene = {
    sound: hasSound
      ? {
          add: vi.fn((key: string, config: { loop?: boolean; volume?: number }) => {
            const s = createMockSound(key);
            s.volume = config?.volume ?? 1;
            return s;
          }),
          play: vi.fn(),
        }
      : null,
    cache: {
      audio: {
        exists: vi.fn((key: string) => loadedKeys.includes(key)),
      },
    },
    tweens: {
      add: vi.fn((config: { targets: unknown; volume?: number; onComplete?: () => void }) => {
        // Simulate tween completing immediately
        if (config.volume !== undefined && config.targets) {
          (config.targets as { volume: number }).volume = config.volume;
        }
        if (config.onComplete) {
          config.onComplete();
        }
        return { isPlaying: () => true };
      }),
    },
  };

  return scene;
}

describe("AudioManager", () => {
  const ALL_KEYS = [
    ZONE_MUSIC[1],
    ZONE_MUSIC[2],
    ZONE_MUSIC[3],
    SFX.castle_interact,
    SFX.portal_spawn,
    SFX.portal_enter,
    SFX.dialogue_open,
  ];

  let mockScene: ReturnType<typeof createMockScene>;
  let audio: AudioManager;

  beforeEach(() => {
    mockScene = createMockScene({ loadedKeys: ALL_KEYS });
    audio = new AudioManager(mockScene as unknown as import("phaser").Scene);
  });

  describe("playZoneMusic", () => {
    it("starts zone music when called for the first time", () => {
      audio.playZoneMusic(1);
      expect(mockScene.sound!.add).toHaveBeenCalledWith(ZONE_MUSIC[1], { loop: true, volume: 0 });
    });

    it("does nothing if same zone music is already playing", () => {
      audio.playZoneMusic(1);
      const callCount = mockScene.sound!.add.mock.calls.length;
      audio.playZoneMusic(1);
      expect(mockScene.sound!.add.mock.calls.length).toBe(callCount);
    });

    it("crossfades from one zone to another", () => {
      audio.playZoneMusic(1);
      audio.playZoneMusic(2);
      expect(mockScene.sound!.add).toHaveBeenCalledWith(ZONE_MUSIC[2], { loop: true, volume: 0 });
      // Should have triggered tweens for fade-out and fade-in
      expect(mockScene.tweens.add).toHaveBeenCalled();
    });

    it("does nothing for an invalid zone id", () => {
      audio.playZoneMusic(99);
      expect(mockScene.sound!.add).not.toHaveBeenCalled();
    });

    it("does nothing if audio asset is not loaded", () => {
      const sceneNoAssets = createMockScene({ loadedKeys: [] });
      const mgr = new AudioManager(sceneNoAssets as unknown as import("phaser").Scene);
      mgr.playZoneMusic(1);
      expect(sceneNoAssets.sound!.add).not.toHaveBeenCalled();
    });

    it("does nothing if sound manager is not available", () => {
      const sceneNoSound = createMockScene({ hasSound: false });
      const mgr = new AudioManager(sceneNoSound as unknown as import("phaser").Scene);
      expect(() => mgr.playZoneMusic(1)).not.toThrow();
    });
  });

  describe("playSfx", () => {
    it("plays a mapped sound effect", () => {
      audio.playSfx("castle_interact");
      expect(mockScene.sound!.play).toHaveBeenCalledWith(SFX.castle_interact);
    });

    it("plays portal_spawn sfx", () => {
      audio.playSfx("portal_spawn");
      expect(mockScene.sound!.play).toHaveBeenCalledWith(SFX.portal_spawn);
    });

    it("plays portal_enter sfx", () => {
      audio.playSfx("portal_enter");
      expect(mockScene.sound!.play).toHaveBeenCalledWith(SFX.portal_enter);
    });

    it("does nothing for an unknown SFX key", () => {
      audio.playSfx("unknown_key");
      expect(mockScene.sound!.play).not.toHaveBeenCalled();
    });

    it("does nothing if audio asset is not loaded", () => {
      const sceneNoAssets = createMockScene({ loadedKeys: [] });
      const mgr = new AudioManager(sceneNoAssets as unknown as import("phaser").Scene);
      mgr.playSfx("castle_interact");
      expect(sceneNoAssets.sound!.play).not.toHaveBeenCalled();
    });

    it("does nothing if sound manager is not available", () => {
      const sceneNoSound = createMockScene({ hasSound: false });
      const mgr = new AudioManager(sceneNoSound as unknown as import("phaser").Scene);
      expect(() => mgr.playSfx("portal_enter")).not.toThrow();
    });
  });

  describe("stopAll", () => {
    it("fades out current music and clears state", () => {
      audio.playZoneMusic(1);
      const tweensBefore = mockScene.tweens.add.mock.calls.length;
      audio.stopAll();
      // Should have added a fade-out tween
      expect(mockScene.tweens.add.mock.calls.length).toBeGreaterThan(tweensBefore);
    });

    it("does nothing if no music is playing", () => {
      expect(() => audio.stopAll()).not.toThrow();
    });

    it("does nothing if sound manager is not available", () => {
      const sceneNoSound = createMockScene({ hasSound: false });
      const mgr = new AudioManager(sceneNoSound as unknown as import("phaser").Scene);
      expect(() => mgr.stopAll()).not.toThrow();
    });

    it("allows new music to play after stopAll", () => {
      audio.playZoneMusic(1);
      audio.stopAll();
      audio.playZoneMusic(2);
      expect(mockScene.sound!.add).toHaveBeenCalledWith(ZONE_MUSIC[2], { loop: true, volume: 0 });
    });
  });

  describe("autoplay block handling", () => {
    it("handles DOMException gracefully in playZoneMusic", () => {
      mockScene.sound!.add.mockImplementation(() => {
        throw new DOMException("Autoplay blocked", "NotAllowedError");
      });
      expect(() => audio.playZoneMusic(1)).not.toThrow();
    });

    it("handles DOMException gracefully in playSfx", () => {
      mockScene.sound!.play.mockImplementation(() => {
        throw new DOMException("Autoplay blocked", "NotAllowedError");
      });
      expect(() => audio.playSfx("portal_enter")).not.toThrow();
    });

    it("handles generic errors gracefully in playSfx", () => {
      mockScene.sound!.play.mockImplementation(() => {
        throw new Error("Some audio error");
      });
      expect(() => audio.playSfx("portal_enter")).not.toThrow();
    });
  });
});
