import { useEffect } from "react";
import type { InputService } from "../input/inputService";
import { Action } from "../input/actions";
import { useGame } from "../state/store";

export function TitleScreen({ input }: { input?: InputService }) {
  const setScreen = useGame((s) => s.setScreen);

  // Wire Confirm (gamepad A / Enter) to start the game — not just mouse click.
  useEffect(() => {
    if (!input) return;
    return input.onPress((a) => {
      if (useGame.getState().screen !== "title") return;
      if (a === Action.Confirm) setScreen("game");
    });
  }, [input, setScreen]);

  return (
    <div className="relative h-full w-full overflow-hidden grid place-items-center"
         style={{ background: "linear-gradient(180deg,#7fd4ff 0%,#bde6ff 45%,#a7e88a 75%,#7ec850 100%)" }}>
      <style>{`
        @keyframes cv-float { 0%,100%{transform:translateY(0) rotate(-6deg)} 50%{transform:translateY(-22px) rotate(6deg)} }
        @keyframes cv-twinkle { 0%,100%{opacity:.3;transform:scale(.8)} 50%{opacity:1;transform:scale(1.2)} }
        @keyframes cv-pop { 0%{transform:scale(.85);opacity:0} 60%{transform:scale(1.05)} 100%{transform:scale(1);opacity:1} }
        @keyframes cv-pulse { 0%,100%{transform:scale(1);box-shadow:0 8px 0 #4527a0,0 0 30px rgba(124,77,255,.6)} 50%{transform:scale(1.05);box-shadow:0 8px 0 #4527a0,0 0 48px rgba(124,77,255,.9)} }
        @keyframes cv-bob { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-10px)} }
        @keyframes cv-cloud { from{transform:translateX(-20vw)} to{transform:translateX(120vw)} }
      `}</style>

      {[{t:"8%",d:"38s",s:1},{t:"20%",d:"52s",s:.7},{t:"14%",d:"46s",s:1.3}].map((c,i)=>(
        <div key={i} style={{ position:"absolute", top:c.t, left:0, fontSize:`${70*c.s}px`,
          opacity:.85, animation:`cv-cloud ${c.d} linear ${i*-12}s infinite` }}>☁️</div>
      ))}

      {[{l:"12%",t:"60%",e:"💎",d:"6s"},{l:"82%",t:"30%",e:"💎",d:"7.5s"},{l:"70%",t:"68%",e:"🔮",d:"6.8s"},{l:"24%",t:"24%",e:"⭐",d:"5s"}].map((c,i)=>(
        <div key={i} style={{ position:"absolute", left:c.l, top:c.t, fontSize:"40px",
          filter:"drop-shadow(0 6px 8px rgba(0,0,0,.25))", animation:`cv-float ${c.d} ease-in-out ${i*-1.3}s infinite` }}>{c.e}</div>
      ))}
      {Array.from({length:14}).map((_,i)=>(
        <div key={`s${i}`} style={{ position:"absolute", left:`${(i*67)%100}%`, top:`${(i*37)%90}%`,
          width:6, height:6, borderRadius:"50%", background:"#fff",
          animation:`cv-twinkle ${2+(i%4)}s ease-in-out ${i*-0.4}s infinite` }}/>
      ))}

      <div className="relative z-10 flex flex-col items-center gap-8" style={{ animation:"cv-pop .6s ease-out both" }}>
        <div className="text-center" style={{ animation:"cv-bob 4s ease-in-out infinite" }}>
          <h1 className="font-black leading-none tracking-tight"
              style={{ fontSize:"clamp(48px,9vw,104px)",
                background:"linear-gradient(180deg,#fff 0%,#ffe680 55%,#ff9d3c 100%)",
                WebkitBackgroundClip:"text", backgroundClip:"text", color:"transparent",
                WebkitTextStroke:"3px #5b3a00",
                filter:"drop-shadow(0 6px 0 rgba(91,58,0,.35))" }}>
            Crystal Valley
          </h1>
          <p className="mt-2 font-bold text-white" style={{ fontSize:"clamp(14px,2vw,22px)",
             textShadow:"0 2px 0 rgba(0,0,0,.35)" }}>
            A math adventure with Numeri ✨
          </p>
        </div>

        <button
          onClick={() => setScreen("game")}
          className="text-white font-black rounded-3xl px-12 py-5"
          style={{ fontSize:"clamp(22px,3vw,34px)",
            background:"linear-gradient(180deg,#9b6bff,#6d3bef)",
            border:"4px solid #fff", animation:"cv-pulse 2s ease-in-out infinite",
            textShadow:"0 2px 0 rgba(0,0,0,.3)" }}>
          ▶ Play&nbsp;&nbsp;<span style={{fontSize:".8em",opacity:.9}}>Ⓐ / Enter</span>
        </button>
      </div>

      <svg viewBox="0 0 1200 160" preserveAspectRatio="none"
           style={{ position:"absolute", bottom:0, left:0, width:"100%", height:"22%" }}>
        <path d="M0,80 Q300,10 600,70 T1200,60 V160 H0 Z" fill="#6db84a"/>
        <path d="M0,110 Q350,60 700,110 T1200,100 V160 H0 Z" fill="#5aa83c"/>
      </svg>
    </div>
  );
}
