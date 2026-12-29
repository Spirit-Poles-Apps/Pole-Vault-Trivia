import { Frame } from "../components/Frame";
import { SOCIAL_LINKS } from "../links";
import { useBodyTheme } from "../lib/useBodyTheme";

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
