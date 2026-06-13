// Numeri — the math companion, now an actual little character with a face and
// moods. Used in the challenge overlay (and reusable elsewhere). Pure SVG so it
// stays crisp at any size and needs no assets.

export type Mood = "idle" | "think" | "happy" | "oops";

export function Numeri({ mood = "idle", size = 64 }: { mood?: Mood; size?: number }) {
  // Eyes/mouth per mood.
  const eye = mood === "happy" ? "happy" : mood === "oops" ? "sad" : "open";
  const lookUp = mood === "think";
  const ey = lookUp ? 27 : 30; // pupil y
  const anim =
    mood === "happy" ? "nm-bounce .5s ease-out" :
    mood === "oops" ? "nm-wob .5s ease-in-out" :
    "nm-bob 3s ease-in-out infinite";

  return (
    <div style={{ width: size, height: size, flex: "none", animation: anim }}>
      <style>{`
        @keyframes nm-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
        @keyframes nm-bounce{0%{transform:scale(1)}40%{transform:scale(1.18) translateY(-8px)}100%{transform:scale(1)}}
        @keyframes nm-wob{0%,100%{transform:rotate(0)}30%{transform:rotate(-9deg)}70%{transform:rotate(9deg)}}
        @keyframes nm-spark{0%,100%{opacity:0;transform:scale(.5)}50%{opacity:1;transform:scale(1)}}
      `}</style>
      <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label={`Numeri looking ${mood}`}>
        {/* body */}
        <circle cx="32" cy="32" r="26" fill="#7c4dff" />
        <circle cx="32" cy="32" r="26" fill="none" stroke="#d1c4e9" strokeWidth="3" />
        {/* cheeks when happy */}
        {mood === "happy" && (<>
          <circle cx="17" cy="38" r="4" fill="#ff9ec4" opacity="0.7" />
          <circle cx="47" cy="38" r="4" fill="#ff9ec4" opacity="0.7" />
        </>)}
        {/* eyes */}
        {eye === "happy" ? (<>
          <path d="M18 30 Q24 24 30 30" fill="none" stroke="#26155c" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M34 30 Q40 24 46 30" fill="none" stroke="#26155c" strokeWidth="3.5" strokeLinecap="round" />
        </>) : eye === "sad" ? (<>
          <circle cx="24" cy="31" r="4" fill="#26155c" />
          <circle cx="40" cy="31" r="4" fill="#26155c" />
          <path d="M19 25 L29 28 M45 25 L35 28" stroke="#26155c" strokeWidth="2.5" strokeLinecap="round" />
        </>) : (<>
          <circle cx="24" cy={ey} r="4.5" fill="#26155c" />
          <circle cx="40" cy={ey} r="4.5" fill="#26155c" />
          <circle cx="25.6" cy={ey - 1.6} r="1.5" fill="#fff" />
          <circle cx="41.6" cy={ey - 1.6} r="1.5" fill="#fff" />
        </>)}
        {/* mouth */}
        {mood === "happy" ? (
          <path d="M22 40 Q32 50 42 40" fill="#3a1d6e" stroke="#26155c" strokeWidth="2" />
        ) : mood === "oops" ? (
          <path d="M25 44 Q32 39 39 44" fill="none" stroke="#26155c" strokeWidth="3" strokeLinecap="round" />
        ) : mood === "think" ? (
          <circle cx="32" cy="42" r="3" fill="none" stroke="#26155c" strokeWidth="3" />
        ) : (
          <path d="M24 41 Q32 47 40 41" fill="none" stroke="#26155c" strokeWidth="3" strokeLinecap="round" />
        )}
        {/* sparkles when happy */}
        {mood === "happy" && (<>
          <text x="6" y="16" fontSize="12" style={{ animation: "nm-spark .8s ease-in-out infinite" }}>✨</text>
          <text x="50" y="14" fontSize="12" style={{ animation: "nm-spark .8s ease-in-out .2s infinite" }}>✨</text>
        </>)}
        {/* thinking bubble */}
        {mood === "think" && <text x="48" y="14" fontSize="14">💭</text>}
      </svg>
    </div>
  );
}
