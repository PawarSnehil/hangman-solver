// Sound and illustration are independent of scoring and input timing.
const Arcade = (() => {
  let audio;
  const toggle = document.getElementById('sound');
  const muted = '<path d="m17 9 5 6m0-6-5 6"/>';
  const audible = '<path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>';
  function icon(on) {
    toggle.setAttribute('aria-pressed',on);
    toggle.title = on ? 'Mute sounds' : 'Enable sounds';
    toggle.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 9h4l6-5v16l-6-5H3Z"/>' + (on ? audible : muted) + '</svg>';
  }
  function tone(hz, end, length, offset=0, type='sine') {
    if (!audio || toggle.getAttribute('aria-pressed') !== 'true') return;
    const start = audio.currentTime + offset;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(hz,start);
    osc.frequency.exponentialRampToValueAtTime(end,start+length);
    gain.gain.setValueAtTime(0.09,start);
    gain.gain.exponentialRampToValueAtTime(0.0001,start+length);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start+length);
  }
  icon(false);
  toggle.hidden = !window.AudioContext;
  toggle.onclick = () => {
    audio ??= new AudioContext();
    audio.resume();
    icon(toggle.getAttribute('aria-pressed') !== 'true');
    tone(740,880,0.22);
  };

  function shoot(turn, won) {
    tone(188,34,0.19,0,'triangle');
    if (won) [523,659,784,1046].forEach((note,i)=>tone(note,note,0.39,0.07+i*0.11));
    else if (turn.hit) tone(986,1360,0.34,0.07);
    else tone(360,90,0.37,0.06);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const layer = document.getElementById('shots');
    const x = won ? 453 : 355;
    const y = won ? 91 : turn.hit ? 126 : 195;
    const fire = document.createElementNS('http://www.w3.org/2000/svg','g');
    const color = turn.hit ? '#ffec9a' : '#ff826b';
    fire.innerHTML = `<path d="M269 128 L${x} ${y}" fill="none" stroke="${color}" stroke-width="2"/>
      <path d="M267 128l6-13 3 9 22-6-14 10 10 8-18-3-3 9Z" fill="#fff1a3"/>
      <g transform="translate(${x} ${y})"><circle r="19" stroke="${color}" fill="#241521" stroke-width="3"/>
        <text text-anchor="middle" y="8" font-size="23" font-weight="bold" fill="${color}">${won?'★':turn.letter.toUpperCase()}</text>
      </g>`;
    layer.append(fire);
    const fade = [{opacity:1},{opacity:0}];
    for (const el of [...fire.children].slice(0,2)) el.animate(fade,{duration:180,fill:'forwards'});
    for (let i=0;i<12;i++) {
      const spark = document.createElementNS(fire.namespaceURI,'rect');
      spark.setAttribute('width',3);
      spark.setAttribute('height',5);
      spark.setAttribute('fill',color);
      fire.append(spark);
      const distance = 33+(i%3)*8;
      const dx = Math.cos(Math.PI*i/6)*distance, dy = Math.sin(Math.PI*i/6)*distance;
      spark.animate([{transform:`translate(${x}px,${y}px)`},
        {transform:`translate(${x+dx}px,${y+dy}px)`,opacity:0}],{duration:480,fill:'forwards'});
    }
    const flight = fire.children[2].animate([{translate:'0 0'}, {translate:'0 -24px',opacity:0}],
      {duration:650,easing:'ease-in',fill:'forwards'});
    flight.onfinish = () => fire.remove();
  }
  return {shoot};
})();
