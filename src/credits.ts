import { UI } from './ui';

/** What is real, what is made up, and who to thank. */
const a = (href: string, text: string): string => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
export const CREDITS = `
<button class="tool close" id="close" aria-label="Close">${UI.closeIcon}</button>
<h2 id="credits-title">About this show</h2>
<p>An imagined Christmas Eve on plac Chrobrego, the square under the Sułkowski Castle in Bielsko-Biała, for day 24 of ${a('https://advent-of-slop.quesma.com', 'Advent of AI Slop')}. No such show is planned. The snow is wishful.</p>
<p><label>Picture <select id="quality"><option value="auto">Automatic</option><option value="sharp">Sharp</option><option value="light">Light</option></select></label><label><input type="checkbox" data-calm> Calm: one slow camera, no pulsing</label></p>
<h3>What is measured</h3>
<ul>
<li>Within 600 m of the square the buildings stand where the national 3D survey had them in 2017, as high as it measured them. The hills are measured too. The front of the castle is modelled by hand, from photographs. House fronts and shops are made up. Three trees are left out, for the view: the round one before the castle, a blue spruce on the square and one in the street.</li>
<li>The sky is that evening's: about 1,300 stars and the Moon in their places from 4.24 to 6 p.m. Our first star is Saturn, due south over the castle as the show ends, and drawn far brighter than life.</li>
<li>The lights farther out follow the real streets and houses, the ski slope on Dębowiec and the gondola line up Szyndzielnia. The places are real, the lights are made up.</li>
</ul>
<h3>What is danced</h3>
<ul>
<li>Four traditional carols set as four of the five national dances (the mazur is missing): ${a('https://pl.wikipedia.org/wiki/Lulaj%C5%BCe,_Jezuniu', 'Lulajże, Jezuniu')} as a kujawiak, ${a('https://pl.wikipedia.org/wiki/Przybie%C5%BCeli_do_Betlejem', 'Przybieżeli do Betlejem')} as a krakowiak, ${a('https://pl.wikipedia.org/wiki/Dzisiaj_w_Betlejem', 'Dzisiaj w Betlejem')} as an oberek, and ${a('https://pl.wikipedia.org/wiki/Pie%C5%9B%C5%84_o_Narodzeniu_Pa%C5%84skim', 'Bóg się rodzi')}, whose tune is a polonaise. The windows of the castle play the tune: low notes low on the wall.</li>
<li>The dancers wear the dress of Kujawy, Kraków and Łowicz, and for the polonaise a nobleman's kontusz. On the walls: lace, paper cuttings, striped wool, the kontusz sash, stained glass. ${a('https://en.wikipedia.org/wiki/Bielsko', 'Bielsko')} was a town of cloth makers. The car is a ${a('https://en.wikipedia.org/wiki/Fiat_126', 'Fiat 126p, the Maluch')}, built here from 1973 to 2000.</li>
</ul>
<h3>Sources</h3>
<ul>
<li>Buildings: ${a('https://www.geoportal.gov.pl', 'Modele 3D budynków, LoD2')}, Główny Geodeta Kraju, www.geoportal.gov.pl, state of 2017, obtained 24 December 2026; cropped, rounded, triangulated, castle front remodelled. Terrain: the 1 m model from the same office. An illustration, not a register; the office answers for none of it.</li>
<li>Streets, lamps, trees, paving, ski slope and gondola: © ${a('https://www.openstreetmap.org/copyright', 'OpenStreetMap contributors')}, ODbL. Far hills: ${a('https://registry.opendata.aws/terrain-tiles/', 'Terrain Tiles')}, Mapzen/Tilezen, produced using Copernicus data and information funded by the European Union (EU-DEM layers). Castle front: photographs on ${a('https://commons.wikimedia.org/wiki/Category:Bielsko-Bia%C5%82a_Castle', 'Wikimedia Commons')}.</li>
<li>Stars: ${a('http://tdc-www.harvard.edu/catalogs/bsc5.html', 'Yale Bright Star Catalogue')}. Saturn, Moon and Sun: JPL DE421 through ${a('https://rhodesmill.org/skyfield/', 'Skyfield')}.</li>
<li>Sound: arranged and rendered in code for this page, with samples of the ${a('https://github.com/peastman/sso', 'Sonatina Symphonic Orchestra')} by Mattias Westlund and others (${a('https://creativecommons.org/licenses/sampling+/1.0/', 'CC Sampling Plus 1.0')}).</li>
<li>Type: Brygada 1918 and Lato, both from Poland, and Lobster (SIL Open Font License). 3D with ${a('https://threejs.org', 'three.js')}.</li>
</ul>
<p>Made by Claude Opus 5.6 in Claude Code. ${a('https://github.com/jakozaur/advent-of-slop-24-dancing-lights', 'Source and how it was made')}.</p>`;
