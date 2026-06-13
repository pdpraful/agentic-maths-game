import Phaser from "phaser";

/**
 * Audio asset key mapping: zone number → Phaser audio key for background music.
 */
export const ZONE_MUSIC: Record<number, string> = {
  1: "music_sunny_meadow",
  2: "music_river_crossing",
  3: "music_crystal_cave",
};

/**
 * Audio asset key mapping: logical SFX name → Phaser audio key.
 */
export const SFX: Record<string, string> = {
  castle_interact: "sfx_castle_open",
  portal_spawn: "sfx_fanfare",
  portal_enter: "sfx_whoosh",
  dialogue_open: "sfx_pop",
};

/** Duration (ms) for crossfading between zone music tracks. */
const CROSSFADE_DURATION = 2000;

/**
 * AudioManager — singleton service registered in the Phaser registry as "audio".
 *
 * Responsibilities:
 * - Play per-zone ambient music with crossfade transitions
 * - Play one-shot sound effects
 * - Gracefully handle missing assets, autoplay blocks, and absent sound managers
 */
export class AudioManager {
  private scene: Phaser.Scene;
  private currentZoneId: number | null = null;
  private currentMusic: Phaser.Sound.BaseSound | null = null;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  /**
   * Crossfades to the ambient music track for the given zone.
   * If the same zone's music is already playing, does nothing.
   */
  playZoneMusic(zoneId: number): void {
    // Same zone already playing — no-op
    if (this.currentZoneId === zoneId && this.currentMusic) return;

    const key = ZONE_MUSIC[zoneId];
    if (!key) return;

    // Check that sound manager exists and the asset is loaded
    if (!this.scene.sound || !this.scene.cache.audio.exists(key)) return;

    try {
      // Fade out current music
      if (this.currentMusic) {
        const outgoing = this.currentMusic;
        this.scene.tweens.add({
          targets: outgoing,
          volume: 0,
          duration: CROSSFADE_DURATION,
          onComplete: () => {
            outgoing.stop();
            outgoing.destroy();
          },
        });
      }

      // Start new zone music and fade in
      const newMusic = this.scene.sound.add(key, {
        loop: true,
        volume: 0,
      });
      newMusic.play();

      this.scene.tweens.add({
        targets: newMusic,
        volume: 0.5,
        duration: CROSSFADE_DURATION,
      });

      this.currentMusic = newMusic;
      this.currentZoneId = zoneId;
    } catch (e: unknown) {
      // Gracefully handle DOMException from autoplay block or other audio errors
      if (e instanceof DOMException || (e instanceof Error && e.name === "NotAllowedError")) {
        // Browser blocked autoplay — continue silently
        return;
      }
      // For any other unexpected error, also continue silently
    }
  }

  /**
   * Plays a one-shot sound effect by logical key (e.g. "castle_interact").
   * Silently skips if the asset isn't loaded or audio is unavailable.
   */
  playSfx(key: string): void {
    const assetKey = SFX[key];
    if (!assetKey) return;

    // Check sound manager and asset availability
    if (!this.scene.sound || !this.scene.cache.audio.exists(assetKey)) return;

    try {
      this.scene.sound.play(assetKey);
    } catch (e: unknown) {
      // Gracefully handle DOMException from autoplay block or other audio errors
      if (e instanceof DOMException || (e instanceof Error && e.name === "NotAllowedError")) {
        return;
      }
      // Continue silently for any error
    }
  }

  /**
   * Fades out all audio and stops playback.
   */
  stopAll(): void {
    if (!this.scene.sound) return;

    try {
      if (this.currentMusic) {
        const outgoing = this.currentMusic;
        this.scene.tweens.add({
          targets: outgoing,
          volume: 0,
          duration: CROSSFADE_DURATION,
          onComplete: () => {
            outgoing.stop();
            outgoing.destroy();
          },
        });
        this.currentMusic = null;
        this.currentZoneId = null;
      }
    } catch {
      // Continue silently
    }
  }
}
