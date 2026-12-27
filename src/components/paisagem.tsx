import { useId } from "react"

/** Cada camada acompanha a rolagem da apresentação. A mesma ilustração fica parada na entrada do Android. */
export function Paisagem() {
  const id = useId()
  return (
    <svg className="paisagem" aria-hidden="true" viewBox="0 0 1600 448" fill="none">
      <defs>
        <linearGradient id={`${id}-sol`} x2="0" y2="1">
          <stop stopColor="#ffe88b" />
          <stop offset="1" stopColor="#ffac28" />
        </linearGradient>
        <linearGradient id={`${id}-terra`} x2=".15" y2="1">
          <stop stopColor="#95b339" />
          <stop offset="1" stopColor="#126338" />
        </linearGradient>
        <linearGradient id={`${id}-vale`} x2=".05" y2="1">
          <stop stopColor="#4f923c" />
          <stop offset="1" stopColor="#063d29" />
        </linearGradient>
        <linearGradient id={`${id}-folha`}>
          <stop stopColor="#095934" />
          <stop offset=".65" stopColor="#458f38" />
          <stop offset="1" stopColor="#a4bc44" />
        </linearGradient>
        <pattern id={`${id}-graos`} width="9" height="8" patternUnits="userSpaceOnUse">
          <rect width="9" height="8" fill="#de8718" />
          <rect width="8" height="7" rx="2.7" fill="#ffd039" />
          <path d="M1 3Q3 0 6 2" stroke="#ffe88e" strokeWidth="1.6" />
        </pattern>
        <g id={`${id}-arvore`}>
          <path d="M-2 0v-21h4V0" fill="#25452a" />
          <path d="M0-92C-8-89-18-36-12-23S9-11 12-23 8-87 0-92" fill="#12583a" />
          <path d="M0-92C-8-89-18-36-12-23Q-9-15 0-16Q-5-46 0-92" fill="#36763a" />
        </g>
        <g id={`${id}-casa`}>
          <path fill="#ee9a49" d="M0 0v-43h116V0Z" />
          <path fill="#ffedbf" d="M0 0v-43l28-26 29 26V0Z" />
          <path fill="#a44228" d="m-7-40 35-32h63l33 32H56L28-65 1-40Z" />
          <path fill="#7c3324" d="M28-72h63l32 32H57Z" />
          <path fill="#193f2d" d="M18 0v-32h21V0M69-29h13v16H69zm25 0h12v16H94z" />
          <circle cx="28" cy="-46" r="6" fill="#b47032" />
        </g>
        <g id={`${id}-espiga`}>
          <path d="M0 0Q16-125-8-246" stroke="#12522f" strokeWidth="10" />
          <path d="M5-113Q-27-242-103-257Q-78-265-46-249T5-113" fill="#377c31" />
          <path d="M3-141Q24-234 112-226Q56-217 3-141" fill="#378137" />
          <path d="M-7-217Q-9-244-21-263M-8-217Q-5-256-8-273M-8-219L9-254" stroke="#d89929" strokeWidth="3" />
          <g transform="translate(2 -36) rotate(26)">
            <path d="M-4-133Q-14-157-4-166M0-132Q-2-157 10-158M3-133Q7-148 15-148" stroke="#d3962c" strokeWidth="3" />
            <path d="M0-148C-26-147-34-14 0-10S30-143 0-148" fill={`url(#${id}-graos)`} />
            <path d="M4-12Q-32-56-18-126Q-56-64 4-12" fill="#76a533" />
            <path d="M-5-6Q5-92 30-108Q24-74 60-71Q27-73 26-87Q33-32-5-6" fill="#4b912e" />
            <path d="M-3-9Q-1-76 30-108Q7-74-3-9" fill="#a6c43c" />
          </g>
          <path d="M2-25Q-17-156-126-146Q-70-145-37-81T2-25" fill={`url(#${id}-folha)`} />
          <path d="M2-36Q-15-126-107-144Q-18-118 2-36" fill="#8cae37" />
          <path d="M0 0Q17-114 148-102Q74-80 56-45T0 0" fill="#12613a" />
          <path d="M3-5Q46-99 148-102Q48-90 3-5" fill="#61a037" />
        </g>
        <g id={`${id}-roda`}>
          <circle r="29" fill="#163b2e" stroke="#173628" strokeWidth="6" strokeDasharray="6 3" />
          <circle r="19" fill="#e9a72b" />
          <circle r="12" fill="#ffd45a" />
          <circle r="6" fill="#875729" />
        </g>
      </defs>
      <circle className="poente" cx="1190" cy="171" r="92" fill={`url(#${id}-sol)`} />
      <path
        className="nuvens"
        d="M1010 143h123m-65 12h116m69-46h83m-107 9h68M218 99h119m-39-10h82"
        stroke="#fff9dc"
        strokeWidth="6"
        strokeLinecap="round"
        opacity=".74"
      />
      <path
        className="aves"
        d="M412 97q13-6 24 6 5-14 19-14m-5-23q9-4 16 4 3-9 14-10m12 55q9-4 16 4 3-9 14-10"
        stroke="#416851"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path fill="#a3be8c" d="M0 95Q120 202 240 155T490 166T762 209T971 193T1164 189T1381 140T1600 123V448H0" />
      <path fill="#719e6c" d="M0 176Q187 115 354 182T647 212T984 210T1261 165T1600 153V448H0" />
      <path fill="#abc248" d="M0 140Q215 159 405 223T802 224T1120 191T1600 198V448H0" />
      <path fill="#60943e" d="M0 158Q207 148 482 246T1040 212T1600 224V448H0" />
      <path fill="#f1bd37" d="M524 232Q801 183 1000 218T1600 184V448H0V301Z" />
      <path fill="#ffd958" d="M374 272Q606 177 1000 218Q783 194 374 298m412-77q69-13 224 2-64-3-224-2" />
      <path fill="#72a041" d="M826 248Q1039 208 1198 221T1600 151V448H0V244Z" />
      <g className="sede">
        <g transform="translate(292 227)">
          <use href={`#${id}-arvore`} x="-67" />
          <use href={`#${id}-arvore`} transform="translate(-36) scale(1.36)" />
          <use href={`#${id}-arvore`} transform="translate(135) scale(1.1)" />
          <use href={`#${id}-arvore`} x="167" />
          <use href={`#${id}-casa`} transform="translate(-13 4) scale(.71)" />
          <use href={`#${id}-casa`} transform="translate(31 10) scale(.98)" />
        </g>
      </g>
      <g transform="translate(1265 214)">
        <use href={`#${id}-arvore`} transform="scale(.84)" />
        <use href={`#${id}-arvore`} transform="translate(25) scale(1.13)" />
        <use href={`#${id}-arvore`} x="52" />
        <use href={`#${id}-arvore`} transform="translate(92) scale(.78)" />
      </g>
      <path fill={`url(#${id}-terra)`} d="M0 177Q236 208 430 236T934 272T1600 166V448H0Z" />
      <path fill="#b9c945" d="M0 183Q314 220 581 264Q161 222 0 248M0 278Q261 234 565 265Q248 247 0 354" />
      <path fill="#ebbd32" d="M0 360Q510 202 1032 277T1600 275V448H0Z" />
      <path d="M80 397Q546 206 1046 280M337 404Q647 219 1050 281M558 407Q814 240 1078 285" stroke="#ffd756" strokeWidth="17" />
      <path fill={`url(#${id}-vale)`} d="M0 276Q376 261 732 333T1600 244V448H0Z" />
      <path fill="#307f37" d="M1600 194Q1145 213 918 318T110 448H1600Z" />
      <path
        fill="#7bad35"
        d="M1600 195Q1177 231 987 321Q1216 239 1600 232M1600 246Q1266 237 1010 329Q1300 258 1600 293M1600 318Q1282 254 1031 333Q1354 289 1600 395"
      />
      <path fill="#155d32" d="M0 405Q316 307 767 335T1600 400V448H0Z" />
      <path
        fill="#468e30"
        d="M475 448Q687 343 916 340Q674 366 589 448M709 448Q828 348 948 342Q853 369 837 448M986 448Q1018 383 976 346Q1072 366 1134 448M1252 448Q1154 369 994 342Q1259 376 1419 448"
      />
      <g className="trator">
        <g transform="translate(838 304) rotate(3)">
          <ellipse fill="#855523" opacity=".5" cy="25" rx="100" ry="7" />
          <path d="M-62 1h128v-34l-66-8-8-45h-54l-12 74" fill="#125c3b" />
          <path d="M-59-78h24v35h-28zm29 0h17l7 35h-24" fill="#9ed7bf" />
          <path d="M-72-84h72M28-41v-26h5" stroke="#1f4237" strokeWidth="7" />
          <path d="M-73-89H1v7h-74zm84 56 50 4v15H11z" fill="#409943" />
          <path d="M4-26h56v5H4" fill="#ffd369" />
          <g transform="translate(-46)">
            <use className="pneu" href={`#${id}-roda`} />
          </g>
          <g transform="translate(47 10) scale(.68)">
            <use className="pneu dianteiro" href={`#${id}-roda`} />
          </g>
          <path d="M-63-62l22-16h6v4l-27 20" fill="white" opacity=".52" />
        </g>
      </g>
      <g stroke="#193f26" strokeWidth="8">
        <path d="M111 286 556 340M111 308 556 355" />
        <path d="M159 264v91m74-80v82m64-73v72m61-63v67m54-61v67m51-59v61m46-56v59m44-53v54" />
      </g>
      <path className="primeiro-plano" fill="#083f2c" d="M0 374Q158 347 358 413T753 434Q1003 385 1196 414T1600 367V448H0Z" />
      <path fill="#083f2c" d="M0 272Q139 251 294 378Q392 341 651 448H0M1600 258Q1397 223 1232 399Q1118 404 1072 448H1600" />
      <g className="esquerda">
        <use href={`#${id}-espiga`} transform="translate(274 489) rotate(9) scale(.71)" />
        <use href={`#${id}-espiga`} transform="translate(82 468) rotate(-15) scale(1.55)" />
        <use href={`#${id}-espiga`} transform="translate(129 473) scale(1.09)" />
      </g>
      <g className="direita">
        <use href={`#${id}-espiga`} transform="translate(1550 484) scale(-1.61 1.61) rotate(-12)" />
        <use href={`#${id}-espiga`} transform="translate(1425 492) scale(-1.02 1.02)" />
        <use href={`#${id}-espiga`} transform="translate(1280 500) scale(-.71 .71) rotate(3)" />
      </g>
    </svg>
  )
}
