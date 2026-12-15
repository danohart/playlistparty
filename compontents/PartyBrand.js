import { Soundwave } from "react-bootstrap-icons";

export default function PartyBrand() {
  return (
    <span className="party-brand">
      <Soundwave size={28} aria-hidden="true" /> Playlist Party
    </span>
  );
}

// The same record sits on the cover and the smaller setup screens.
export function Record() {
  return (
    <svg className="party-record" viewBox="0 0 200 200" aria-hidden="true">
      <g transform="rotate(18 100 100)">
        <circle cx="100" cy="100" r="89" fill="currentColor" />
        {[51, 57, 63, 69, 75, 81].map((r) => (
          <circle
            key={r}
            cx="100"
            cy="100"
            r={r}
            stroke="#42645b"
            fill="none"
          />
        ))}
        <path
          d="M19 100a81 81 0 0 1 38-69M181 100a81 81 0 0 1-38 69"
          stroke="#fff7de"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="100" cy="100" r="44" fill="#c4fb72" />
        <g fill="currentColor">
          <ellipse cx="88" cy="88" rx="4" ry="10" />
          <ellipse cx="111" cy="88" rx="4" ry="10" />
          <circle cx="100" cy="103" r="3" />
        </g>
        <path
          d="M74 106c8 27 44 27 52 0m-55 1 6-2m46 0 6 2"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        />
      </g>
      <path
        fill="#fff7de"
        d="M161 0Q164 27 187 28Q164 31 161 56Q158 31 135 28Q158 26 161 0M29 132Q32 159 54 161Q32 164 29 190Q26 164 4 161Q26 159 29 132"
      />
      <path
        fill="currentColor"
        d="M33 5Q35 19 48 21Q35 23 33 37Q31 23 18 21Q31 19 33 5M168 157Q170 174 186 176Q170 178 168 195Q166 178 150 176Q166 174 168 157"
      />
    </svg>
  );
}
