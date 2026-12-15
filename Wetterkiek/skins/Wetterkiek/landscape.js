function landscape({ kind, night }) {
  let seed = 5
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const grove = (
    x,
    y,
    n,
    color,
    scale,
  ) => `<g transform="translate(${x} ${y}) scale(${scale})" fill="${color}">
    <path d="M2-4Q42-13 97-6L96 0Q52 4 3 0Z"/>
    ${all(n, () => `<circle cx="${rand() * 100}" cy="${-rand() * 8}" r="${4 + rand() * 9}"/>`)}
  </g>`
  const tree = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M-12 9l8-56-22-28 25 16 6-33 2 37 25-18-22 26-4 43 7 11Z" fill="var(--leaves)"/>
    ${grove(-45, -68, 37, 'var(--leaves)', 0.92)}
    ${grove(-34, -80, 24, 'var(--foliage)', 0.68)}
    ${grove(-26, -90, 26, 'var(--foliage)', 0.51)}
    ${grove(-15, -96, 22, 'var(--foliage)', 0.3)}
    ${grove(-34, -87, 27, 'var(--leaflit)', 0.32)}
    ${grove(-47, -76, 27, 'var(--leaflit)', 0.56)}
    ${grove(-25, -92, 21, 'var(--leaflit)', 0.34)}
    ${grove(-40, -63, 28, 'var(--leaves)', 0.49)}
  </g>`
  const dense = kind === 'downpour' || kind === 'thunder'
  const rain = kind === 'rain' || dense
  const clouds = rain || ['cloud', 'wind', 'fog', 'snow'].includes(kind)
  const flash =
    kind === 'thunder'
      ? `<g transform="translate(870 0)">
    <path d="M37 33L-7 96H12L-34 160 4 88H-18Z" fill="#a5a3ff" opacity=".8"/>
    <path d="M37 33L-8 92H9L-34 160 -1 96H-16Z" fill="#fffada"/>
    <path d="M1 106L21 123L18 130L42 154M10 63L-14 68L-38 86" stroke="#f3f5ff" stroke-width="1.5" fill="none"/>
  </g>`
      : ''
  const flakes =
    kind === 'snow'
      ? `<g fill="#fff">${all(360, () => `<circle cx="${rand() * 940 + 330}" cy="${rand() * 260}" r="${0.6 + rand() * 2.5}" opacity="${0.4 + rand() * 0.6}"/>`)}</g>`
      : ''
  const fog =
    kind === 'fog'
      ? `<g fill="#e1eaf2">
    <path d="M0 0H1200V260H0Z" opacity=".26"/>
    ${all(20, () => `<ellipse cx="${rand() * 880 + 360}" cy="${rand() * 125 + 93}" rx="${120 + rand() * 300}" ry="${2 + rand() * 19}" opacity=".21"/>`)}
  </g>`
      : ''
  const overcast = clouds
    ? `<g fill="var(--storm)">
    <path d="M0 0H1200V92Q1124 114 1063 86Q1022 104 970 83Q913 136 810 102Q744 130 677 91Q608 114 531 94Q426 131 315 89H0Z" opacity=".58"/>
    <path d="M0 0H1200V60Q1160 91 1082 62Q1055 76 1014 59Q978 100 880 76Q810 105 736 61Q694 82 640 70Q547 102 413 67H0Z" opacity=".86"/>
    <path d="M0 0H1200V20Q1135 61 1078 40Q1003 70 943 32Q868 70 810 39Q740 46 700 27Q600 73 540 38H0Z"/>
    <path d="M579 146q78-4 122-19t98 0q68-5 106 11l120 4-266 1Z" opacity=".52"/>
  </g>`
    : ''
  const streaks = rain
    ? `<g stroke="#d3edff" stroke-linecap="round">${all(dense ? 325 : 155, () => {
        const x = rand() * 920 + 340,
          y = rand() * 270 - 10,
          l = 5 + rand() * (dense ? 24 : 11)
        return `<path d="M${x} ${y}l-${l * (dense ? 0.58 : 0.28)} ${l}" stroke-width="${0.7 + rand() * 0.95}" opacity="${0.2 + rand() * 0.5}"/>`
      })}</g>`
    : ''
  const wind =
    kind === 'wind'
      ? `<g fill="none" stroke="#f1fbff" stroke-width="2.2" stroke-linecap="round" opacity=".85">
    <path d="M516 49h171c30 0 24-27 9-27q-11 0-12 9M580 60h202c24 0 23 25 6 25-7 0-9-5-9-9M733 103h148c28 0 22-27 8-27q-12 0-12 12M757 114h136M874 36h106M492 128h130"/>
    <path d="M911 145h123q12 0 11 8t-10 7M1110 69h72" opacity=".6"/>
  </g><g fill="#e2bb56">${all(24, () => `<path transform="translate(${530 + rand() * 660} ${rand() * 180 + 20}) rotate(${rand() * 72 - 36})" d="M0 0Q5-5 13-1Q6 4 0 0Z"/>`)}</g>`
      : ''
  const rime =
    kind === 'frost'
      ? `<g fill="#effcff" opacity=".8">${all(280, () => `<circle cx="${rand() * 940 + 290}" cy="${185 + rand() * 75}" r="${rand() * 1.5}"/>`)}
    <path d="M511 237q102-56 244-43-150 2-244 43M860 211q86-17 172-19l-150 21Z"/>
  </g>`
      : ''
  return `<svg class="landscape ${kind}${night ? ' after-sunset' : ''}" viewBox="0 0 1200 260" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stop-color="var(--sky)"/><stop offset=".43" stop-color="var(--haze)"/><stop offset=".68" stop-color="var(--gold)"/>
      </linearGradient>
      <linearGradient id="shade">
        <stop stop-color="#092b46" stop-opacity=".96"/><stop offset=".23" stop-color="#0b314b" stop-opacity=".85"/><stop offset=".53" stop-color="#123956" stop-opacity=".16"/><stop offset=".7" stop-color="#133455" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="glow"><stop stop-color="var(--disc)" stop-opacity=".7"/><stop offset="1" stop-color="var(--disc)" stop-opacity="0"/></radialGradient>
    </defs>
    <path fill="url(#sky)" d="M0 0H1200V260H0Z"/>
    ${kind === 'night' ? `<g opacity=".7">${all(110, () => `<circle cx="${rand() * 1200}" cy="${rand() * 145}" r="${0.3 + rand()}" fill="#f4fdff" opacity="${rand() * 0.82}"/>`)}</g>` : ''}
    ${
      clouds || kind === 'neutral'
        ? ''
        : `<g class="disc"><g transform="translate(0 ${kind === 'dusk' ? 59 : 0})">
      <circle cx="796" cy="100" r="152" fill="url(#glow)" opacity="${night ? 0.22 : 1}"/>
      ${night ? '<path d="M796 62a38 38 0 0 1 0 76A21 38 0 0 0 796 62" fill="#fff6d8"/>' : '<circle cx="796" cy="100" r="38" fill="var(--disc)"/>'}
    </g></g>`
    }
    <g fill="var(--cloud)">
      <path d="M225 5q120 0 177 25 39-2 63 13l118 6H225Z" opacity=".38"/>
      <path d="M887 61l80-5 30-7 62 1q14-15 45-13 22-18 50-16 20-10 55-12v48Z" opacity=".62"/>
      <path d="M328 122q87-2 123-15 30-21 73-25 53-4 86 13 40-7 72 8l111 9-103 2-46 6Z" opacity=".58"/>
      <path d="M698 133l84-8 76 1 33-7 132 7-8 5-174 3Z" opacity=".75"/>
      <path d="M825 96l62-5 27 3-10 2Z M481 138l114-4 59 3-101 3Z M632 43l55-4 35 3Z" opacity=".55"/>
    </g>
    ${overcast}${flash}
    <g fill="none" stroke="var(--bird)" stroke-width="2.1" stroke-linecap="round" opacity="${clouds || night ? 0 : 1}">
      <path d="M660 69q8-1 13 5 4-9 13-9M706 57q5-2 9 2 4-6 9-6M689 85q6-1 10 3 1-5 7-6M907 106q4-1 8 3 3-6 8-6"/>
    </g>
    <path fill="var(--isles)" opacity=".6" d="M0 157Q364 119 594 151T989 150T1200 132V260H0Z"/>
    <path fill="var(--hill)" d="M0 180Q260 164 420 150T730 166T1035 155L1200 139V260H0Z"/>
    <path fill="var(--dune)" d="M390 168Q595 180 768 171T976 170L1200 161V195H390Z"/>
    ${all(14, (i) => grove(390 + i * 60, 172 + 4 * Math.sin(i * 0.46), 28, 'var(--dune)', 0.52 + rand() * 0.4))}
    <path fill="var(--field)" d="M0 180Q270 157 574 170T981 181T1200 160V260H0Z"/>
    <path fill="var(--wheat)" d="M119 178Q380 140 669 183T1080 189L1200 174V260H0Z"/>
    <path fill="var(--dune)" d="M0 206Q485 201 722 198T1050 167T1200 161V260H0Z"/>
    <path fill="var(--field)" d="M0 225Q530 120 1020 230L1200 240V260H0Z"/>
    <path d="M525 260q105-55 244-66-103 18-169 66ZM673 260q45-43 121-64-69 27-85 64ZM760 260q21-38 62-57-32 19-30 57Z" fill="var(--wheat)" opacity=".6"/>
    ${grove(1080, 171, 24, 'var(--foliage)', 1.18)}
    <g transform="${kind === 'wind' ? 'translate(52 0) skewX(-15)' : ''}">${tree(1129, 182, 0.69)}${tree(1041, 190, 1.31)}</g>
    <path fill="var(--foliage)" d="M578 260Q739 220 935 198T1200 168V260Z"/>
    <path fill="var(--leaves)" d="M755 260Q888 224 1038 217T1200 186V260Z"/>
    ${all(380, () => {
      const x = 630 + rand() * 570,
        y = 270 - (x - 630) * 0.126 + 12 * rand(),
        h = rand() * 22
      return `<path fill="var(--leaves)" d="M${x} ${y}q-2 -${h * 0.6} -${h * 0.6} -${h}q${h * 0.45} ${h * 0.38} ${h * 0.8} ${h}Z"/>`
    })}
    ${streaks}${wind}${rime}${flakes}${fog}
    <path fill="url(#shade)" d="M0 0H1200V260H0Z"/>
  </svg>`
}
