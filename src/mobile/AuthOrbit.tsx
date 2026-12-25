// The orbital illustration has no data or interaction. Keep it static and local.
export function AuthOrbit() {
  return <svg className="auth-orbit" viewBox="-400 -340 800 680" aria-hidden="true" fill="none">
    <defs>
      <radialGradient id="aura">
        <stop stopColor="#44eecd" stopOpacity=".45"/>
        <stop offset=".56" stopColor="#1a9cae" stopOpacity=".2"/>
        <stop offset="1" stopColor="#1368a5" stopOpacity="0"/>
      </radialGradient>
      <radialGradient id="sphere" cx=".68" cy=".84" r=".86">
        <stop stopColor="#080e17"/>
        <stop offset=".58" stopColor="#091724"/>
        <stop offset=".81" stopColor="#103546"/>
        <stop offset=".94" stopColor="#19606e"/>
        <stop offset="1" stopColor="#489a9a"/>
      </radialGradient>
      <radialGradient id="atmosphere">
        <stop offset=".68" stopColor="#3cfad9" stopOpacity="0"/>
        <stop offset=".93" stopColor="#46ffe6" stopOpacity=".2"/>
        <stop offset=".99" stopColor="#80ffea" stopOpacity=".64"/>
        <stop offset="1" stopColor="#ebfffd"/>
      </radialGradient>
      <linearGradient id="sun" x2=".65" y2=".85">
        <stop stopColor="white"/>
        <stop offset=".84" stopColor="white" stopOpacity="0"/>
      </linearGradient>
      <mask id="lit"><circle r="170" fill="url(#sun)"/></mask>
      <linearGradient id="track">
        <stop stopColor="#4ed4de" stopOpacity="0"/>
        <stop offset=".3" stopColor="#92fbef"/>
        <stop offset=".7" stopColor="#65def6"/>
        <stop offset="1" stopColor="#639af5" stopOpacity=".05"/>
      </linearGradient>
      <radialGradient id="beacon">
        <stop stopColor="white"/>
        <stop offset=".12" stopColor="#8dffef"/>
        <stop offset=".3" stopColor="#51fbed" stopOpacity=".4"/>
        <stop offset="1" stopColor="#44dfdd" stopOpacity="0"/>
      </radialGradient>
      <path id="trail" d="M-342 0a342 89 0 0 0 684 0"/>
    </defs>
    <circle cx="-46" cy="-48" r="290" fill="url(#aura)"/>
    <g fill="#cefff9">
      {Array.from({length:128}, (_,i) =>
        <circle key={i} cx={(i*193)%740-370} cy={(i*i*37)%593-296} r={i%7 ? .8 : 1.55} opacity={.16+i%5*.12}/>)}
    </g>
    <g transform="rotate(-26)" stroke="url(#track)">
      <ellipse rx="342" ry="89" strokeOpacity=".45"/>
      <ellipse rx="287" ry="71" strokeOpacity=".28"/>
      <ellipse rx="393" ry="112" strokeDasharray="2 7" strokeOpacity=".5"/>
    </g>
    <circle r="166" fill="url(#sphere)" stroke="#428fa5" strokeOpacity=".3"/>
    <g mask="url(#lit)">
      <circle r="166" fill="url(#atmosphere)" stroke="#bdfffa" strokeWidth="1.8"/>
      <circle r="168" stroke="#7affef" strokeOpacity=".4"/>
    </g>
    <g transform="rotate(-26)" stroke="url(#track)">
      <use href="#trail" strokeWidth="1.6"/>
      <use href="#trail" transform="scale(.84 .8)" opacity=".53"/>
      <use href="#trail" transform="scale(1.15 1.26)" strokeDasharray="2 7" opacity=".65"/>
      <circle cx="-215" cy="69" r="32" fill="url(#beacon)" stroke="none"/>
      <circle cx="-215" cy="69" r="5" fill="white"/>
      <circle cx="108" cy="66" r="4" fill="#bffaff"/>
    </g>
    <circle cx="-95" cy="-136" r="50" fill="url(#beacon)"/>
    <circle cx="-204" cy="-72" r="4" fill="#92faee"/>
    <path d="m-240 -150 2 9 9 2-9 2-2 9-2-9-9-2 9-2Z" fill="#ddfffa"/>
  </svg>
}
