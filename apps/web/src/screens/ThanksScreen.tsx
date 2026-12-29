import { Frame } from "../components/Frame";
import { SOCIAL_LINKS } from "../links";
import { useBodyTheme } from "../lib/useBodyTheme";

// Instagram and X (Twitter) come from the UCS Spirit master logo sheet. The
// sheet has no Facebook or YouTube marks, so those two are simple pink line
// icons drawn to match. Swap in official art by replacing the SVGs below.
function SocialIcon({ name }: { name: string }) {
  if (name.includes("Instagram")) return <img className="soc-ico" src="/images/social/instagram.png" alt="" />;
  if (name === "X") return <img className="soc-ico" src="/images/social/twitter.png" alt="" />;
  if (name === "Facebook")
    return (
      <svg className="soc-ico" viewBox="0 0 48 48" fill="none" stroke="#e4007c" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="24" cy="24" r="20" />
        <path stroke="none" fill="#e4007c" d="M26.5 40V26h4.6l.9-5.5h-5.5v-3c0-1.6.8-2.7 2.9-2.7h2.8v-4.7c-.5-.1-2.2-.2-4-.2-4.1 0-6.7 2.4-6.7 6.9v4.7h-4.7V26h4.7v14z" />
      </svg>
    );
  return (
    <svg className="soc-ico" viewBox="0 0 48 48" fill="none" stroke="#e4007c" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="9" width="40" height="30" rx="10" />
      <path d="M20 17.5v13l11-6.500z" fill="#e4007c" />
    </svg>
  );
}

export function ThanksScreen({ onNext }: { onNext: () => void }) {
  useBodyTheme("bg-finish");
  return (
    <Frame badge="Final" still right="Thanks">
      <p className="kicker">Good vaulting</p>
      <h1 className="title title-l">
        Thanks
        <br />
        <span className="outline">for playing</span>
      </h1>
      <p className="dim" style={{ marginBottom: 18 }}>
        Follow UCS Spirit for vault news, Summit updates and new gear.
      </p>
      <div className="standings" aria-label="UCS Spirit on social media">
        {SOCIAL_LINKS.map((s) => (
          <a
            key={s.name}
            className="st-row social-row"
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <SocialIcon name={s.name} />
            <span className="nm">{s.name}</span>
            <span className="run">{s.handle}</span>
            <span className="pts" aria-hidden="true">
              ↗
            </span>
          </a>
        ))}
      </div>
      <button className="btn btn-primary btn-block" style={{ marginTop: "auto" }} onClick={onNext}>
        Next
      </button>
    </Frame>
  );
}
