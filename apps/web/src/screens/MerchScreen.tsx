import { Frame } from "../components/Frame";
import { MERCH_URL } from "../links";
import { useBodyTheme } from "../lib/useBodyTheme";

export function MerchScreen({ onDone }: { onDone: () => void }) {
  useBodyTheme("bg-finish");
  return (
    <Frame badge="Final" still right="UCS Spirit">
      <p className="kicker">Rep the brand</p>
      <h1 className="title title-l">
        Check out
        <br />
        <span className="outline">our merch</span>
      </h1>
      <p className="dim">Tees, hoodies and more from UCS Spirit, in the store on our website.</p>
      <a
        className="btn btn-primary btn-block"
        style={{ marginTop: "auto", textAlign: "center", textDecoration: "none" }}
        href={MERCH_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        Shop UCS Spirit apparel
      </a>
      <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={onDone}>
        Play again
      </button>
    </Frame>
  );
}
