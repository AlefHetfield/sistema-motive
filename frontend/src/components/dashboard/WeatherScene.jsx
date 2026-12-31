// A cena do tempo: céu, sol ou lua, nuvens e chuva sobre prédios com o telhado inclinado do logo, como os do
// gráfico de clientes. É só desenho (o texto fica no WeatherCard); as cores vêm de weather.css, por `data-sky`.
const GROUND = 148;
const BACK = [[190, 28, 44], [222, 30, 62], [256, 26, 50], [288, 36, 78], [328, 26, 60], [358, 36, 92], [400, 48, 70]];
const FRONT = [[0, 34, 20], [38, 26, 30], [68, 36, 18], [108, 28, 36], [140, 38, 24], [182, 28, 44], [214, 30, 32], [248, 34, 54], [286, 28, 38], [318, 34, 62], [356, 28, 44], [388, 30, 68], [422, 26, 52]];
const STARS = [[196, 22], [232, 46], [268, 18], [300, 38], [402, 26], [430, 52], [318, 12]];
const RAIN = [[204, 30], [226, 62], [246, 40], [268, 74], [288, 48], [312, 66], [334, 78], [356, 60], [380, 76], [402, 58], [424, 72], [440, 46], [216, 88], [300, 90]];
const CLOUDS = { partly: [[322, 34, 1]], cloudy: [[236, 14, .9], [316, 30, 1.15]], fog: [[300, 12, .9]], rain: [[226, 8, .95], [310, 14, 1.2]], storm: [[226, 8, .95], [310, 14, 1.2]] };

const roof = ([x, width, height]) => {
  const top = GROUND - height;
  return `M${x} ${GROUND}V${top + width * .445}L${x + width} ${top}V${GROUND}Z`;
};
// Janelas em duas colunas, abaixo da parte inclinada; acesas à noite.
const windows = ([x, width, height]) => Array.from({ length: Math.max(0, Math.floor((height - width * .445 - 8) / 11)) }, (_, row) => [0, 1]
  .filter(column => (x + row * 3 + column) % 5 !== 0)
  .map(column => [x + width * (column ? .6 : .2), GROUND - 10 - row * 11])).flat();

const Cloud = ({ x, y, scale }) => <g className="scene-cloud" transform={`translate(${x} ${y}) scale(${scale})`}>
  <path d="M12 38a12 12 0 0 1-1-24 20 20 0 0 1 37-5 15 15 0 0 1 23 11 9.500 9.500 0 0 1-1 18Z" />
</g>;

export default function WeatherScene({ kind, night }) {
  const wet = kind === 'rain' || kind === 'storm';
  return <svg className="weather-scene" viewBox="0 0 448 148" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    {night && kind === 'clear' && <g className="scene-star">{STARS.map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.4" />)}</g>}
    {(kind === 'clear' || kind === 'partly') && (night
      ? <path className="scene-moon" d="M372 18a24 24 0 1 0 14 42 20 20 0 0 1-14-42Z" />
      : <circle className="scene-sun" cx="352" cy="41" r="23" />)}
    <path className="scene-back" d={BACK.map(roof).join('')} />
    {CLOUDS[kind]?.map(([x, y, scale]) => <Cloud key={x} x={x} y={y} scale={scale} />)}
    {kind === 'storm' && <path className="scene-bolt" d="M352 52l-14 22h10l-6 18 20-25h-11l7-15Z" />}
    <path className="scene-front" d={FRONT.map(roof).join('')} />
    <g className="scene-window">{FRONT.flatMap(windows).map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="4" height="5" />)}</g>
    {wet && <path className="scene-rain" d={RAIN.map(([x, y]) => `M${x} ${y}l-5.800 13`).join('')} />}
    {kind === 'fog' && <path className="scene-fog" d="M176 66h180M236 84h206M190 102h150M270 120h178" />}
  </svg>;
}
