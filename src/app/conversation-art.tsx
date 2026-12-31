// Huddle artwork from the approved conversation study.
export function ConversationSol({ state }: { state: string }) {
  return (
    <div className="stage" aria-label="Sol" role="img">
      <div className="signal" data-state={state}>
        <div className="sun sol-wave">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 200 200"
            role="img"
            aria-label="Sol"
          >
            <g stroke="#101344" strokeLinejoin="round" fill="#101344">
              <path
                id="rays"
                fill="#FFD514"
                strokeWidth="7"
                d="M89 17Q100 33 111 17C124 -2 138 5 137 25Q136 41 152 36C176 28 183 42 170 58Q159 72 177 75C200 78 200 94 182 102Q166 110 180 122C197 138 188 150 168 148Q151 146 157 164C163 185 148 191 132 178Q119 167 112 184C103 203 88 199 84 180Q80 162 66 173C48 187 35 178 40 157Q44 141 26 142C3 143 0 128 17 115Q30 104 13 96C-5 87 2 71 22 71Q41 71 31 55C18 35 30 23 50 33Q66 41 65 23C63 3 78 0 89 17Z"
              />
              <g id="face" transform="rotate(-20 100 100)">
                <defs>
                  <clipPath id="sockets">
                    <path d="M60 80Q80 78 100 80C100 111 60 111 60 80ZM100 80Q120 78 140 80C140 111 100 111 100 80Z" />
                  </clipPath>
                </defs>
                <g id="eyes" strokeWidth="4.5">
                  <path
                    fill="white"
                    d="M60 80Q80 78 100 80C100 111 60 111 60 80ZM100 80Q120 78 140 80C140 111 100 111 100 80Z"
                  />
                  <g clipPath="url(#sockets)">
                    <path
                      id="pupils"
                      stroke="none"
                      d="M80 80H99Q99 94 92 99Q80 98 80 80M120 80H139Q139 94 132 99Q120 98 120 80"
                    />
                  </g>
                </g>
                <g id="smile" transform="translate(-1 2) scale(.94)">
                  <path
                    strokeWidth="5"
                    d="M76 114Q99 120 124 114C118 149 83 149 76 114Z"
                  />
                  <path
                    fill="#F23824"
                    stroke="none"
                    d="M82 121Q98 118 110 134Q94 144 82 121Z"
                  />
                </g>
              </g>
            </g>
          </svg>
          <span className="thought" aria-hidden="true">
            <i></i>
            <i></i>
            <i></i>
          </span>
        </div>
      </div>
    </div>
  );
}
export const stickers = {
  availability: (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="21" r="16" fill="#101344" />
      <circle cx="20" cy="19" r="16" fill="#ffd514" />
      <circle cx="20" cy="19" r="12" fill="white" />
      <path d="M20 11v8l6 3" fill="none" strokeWidth="2.5" />
      <circle cx="20" cy="19" r="2" fill="#f23824" />
    </svg>
  ),
  budget: (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path d="M4 14Q4 10 8 10L31 7V26H4Z" fill="#092bd5" />
      <path d="M9 15L12 3L30 6L27 18Z" fill="#88e6b1" />
      <path
        d="M5 13Q6 15 10 15H32Q35 15 35 19V31Q35 35 31 35H9Q4 35 4 30V13Z"
        fill="#84baff"
      />
      <rect x="24" y="20" width="13" height="10" rx="4" fill="#ffd514" />
      <circle cx="29" cy="25" r="1" />
    </svg>
  ),
  interest: (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path
        d="M20 35C16 32 3 24 3 15C3 5 15 2 20 11C26 2 37 6 37 15C37 24 25 32 20 35Z"
        fill="#ff715d"
      />
      <path d="M8 15Q8 11 12 11" stroke="white" fill="none" strokeWidth="3" />
    </svg>
  ),
  needs: (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path
        d="M8 35V6Q14 2 22 6T36 6L32 16L36 25Q30 28 22 24T8 24"
        fill="#d3bcff"
      />
      <path d="M15 14L19 18L27 12" fill="none" />
    </svg>
  ),
};
export const sendIcon = (
  <svg
    aria-hidden="true"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    color="#101344"
  >
    <path
      d="M12 5.5V19"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
    />
    <path
      d="M18 11C18 11 13.5811 5.00001 12 5C10.4188 4.99999 6 11 6 11"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
    />
  </svg>
);
export const lockIcon = (
  <svg
    aria-hidden="true"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    color="#101344"
  >
    <path
      d="M18 10.9971C17.6078 10.1968 16.5481 9.02153 14.3703 9.07154C14.3703 9.07154 12.6431 8.99652 10.6906 8.99652C8.73815 8.99652 7.82408 9.04224 6.25999 9.07154C5.25872 9.04653 3.35629 9.2716 2.48017 11.3472C1.90444 13.0976 1.87941 16.7736 2.22986 18.6241C2.30495 19.5744 2.80559 20.8998 4.35757 21.6C5.30878 22.1001 6.83573 21.9 7.98719 22.0001M5.98464 8.1963C5.93458 5.82065 5.83445 3.94514 8.58796 2.39472C9.51414 2.01962 10.8909 1.69453 12.5931 2.49475C14.3703 3.57004 14.5917 4.70802 14.7458 4.99543C15.1713 6.12074 14.9461 7.72117 14.9961 8.37135"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth="1.5"
    />
    <path
      d="M15.5 19.7351C15.5 20.9792 14.4911 21.9656 13.2552 21.9656C12.0194 21.9656 11 20.9792 11 19.7351C11 18.4911 12.0194 17.4915 13.2552 17.4915C14.4911 17.4915 15.5 18.4911 15.5 19.7351Z"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <path
      d="M22 15.8482L20.3731 14.3089C19.6 13.5692 18.95 14.2149 18.6264 14.4906L17.2156 15.8482L15.225 17.7909M17.2156 15.8482L18.825 17.3936"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth="1.5"
    />
  </svg>
);
