// Compact cut lettering for the title. Glyphs use a common 100-unit cap height.
const shapes = {
  B:'M0 0H65L78 13V40L69 49L80 60V87L67 100H0Z M26 21V39H52V21Z M26 59V79H54V59Z',
  A:'M0 100L27 0H64L91 100H63L59 81H31L27 100Z M36 60H54L45 21Z',
  S:'M79 32H52V21H27V38L67 42L79 54V86L65 100H14L0 86V68H27V79H52V62L12 58L0 46V14L14 0H65L79 14Z',
  E:'M0 0H72V22H27V39H67V60H27V78H72V100H0Z',
  J:'M12 0H76V85L61 100H14L0 86V59H26V78H49V22H12Z',
  U:'M0 0H27V78H54V0H81V85L66 100H15L0 85Z',
  M:'M0 0H34L48 52L62 0H96V100H71V44L55 100H40L25 44V100H0Z',
  P:'M0 0H65L79 14V56L65 70H27V100H0Z M27 22V48H52V22Z',
  R:'M0 0H65L79 14V51L65 65L85 100H55L37 66H27V100H0Z M27 22V44H52V22Z'
};
function row(text,widths,y) {
  let x=0;
  return [...text].map((letter,i)=>{
    const path = `<path transform="translate(${x} ${y})" d="${shapes[letter]}"/>`;
    x+=widths[i]+8;
    return path;
  }).join('');
}
export const wordmark = `<svg viewBox="0 0 574 211" aria-hidden="true" fill="currentColor" fill-rule="evenodd">
  <g transform="translate(40 1) skewX(-10)">
    ${row('BASE',[80,91,79,72],0)}
    ${row('JUMPER',[76,81,96,79,72,85],109)}
    <path fill="#ff6929" d="M363 48L535 0L433 55L424 83L412 64L387 76L407 54Z"/>
  </g></svg>`;
export const flag = '<svg viewBox="0 0 22 16" aria-hidden="true"><path fill="#e43c32" d="M0 0H22V16H0Z"/><path stroke="#fff" stroke-width="4" d="M8 0V16M0 8H22"/><path stroke="#122a49" stroke-width="2" d="M8 0V16M0 8H22"/></svg>';
