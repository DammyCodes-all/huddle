// Keep the face still while the outer rays travel around it.
export function SolHead({ wink = false }: { wink?: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      aria-hidden="true"
    >
      <g stroke="#101344" strokeLinejoin="round" fill="#101344">
        <path
          className="sol-rays"
          fill="#FFD514"
          strokeWidth="7"
          d="M89 17Q100 33 111 17C124 -2 138 5 137 25Q136 41 152 36C176 28 183 42 170 58Q159 72 177 75C200 78 200 94 182 102Q166 110 180 122C197 138 188 150 168 148Q151 146 157 164C163 185 148 191 132 178Q119 167 112 184C103 203 88 199 84 180Q80 162 66 173C48 187 35 178 40 157Q44 141 26 142C3 143 0 128 17 115Q30 104 13 96C-5 87 2 71 22 71Q41 71 31 55C18 35 30 23 50 33Q66 41 65 23C63 3 78 0 89 17Z"
        />
        {wink ? (
          <g data-wink="" transform="rotate(-11 100 100)" strokeLinecap="round">
            <path
              fill="white"
              strokeWidth="6"
              d="M99 75 Q122 69 145 75 C145 112 101 114 99 75Z"
            />
            <ellipse cx="131" cy="84" rx="10" ry="12" stroke="none" />
            <path
              d="M56 76 Q71 79 86 90 Q70 89 54 97"
              fill="none"
              strokeWidth="9"
            />
            <path
              strokeWidth="6"
              d="M74 115 Q101 123 128 112 C122 148 86 155 74 115Z"
            />
            <path
              fill="#F23824"
              stroke="none"
              d="M81 121 Q99 118 111 136 Q94 146 81 121Z"
            />
          </g>
        ) : (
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
        )}
      </g>
    </svg>
  );
}
