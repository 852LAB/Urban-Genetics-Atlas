export function initialise(root, overlay){
const $=s=>root.querySelector(s);
const $$=s=>Array.from(root.querySelectorAll(s));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const land=$$('[data-year]'),planes=$$('.plane'),fullOffsets=[0,118,220,322,424];
let mode='built',lens='signature',tracking=false;
let phase=4,timer=0,playing=false,year=2010;
const summaries={built:'See where the constructed height, ages and GFA are concentrated.',planning:'Each cell shows its dominant statutory zone. Select a colour to trace it across the harbour.',history:'Move the year to see when each part of the waterfront appears in the reclamation record.',people:'Warmer cells have more residents allocated from the 2021 Census through the building model.',lenses:'Read the same cells by urban character or by their development pressure.'};
const tour=['Recorded heights reveal the shape of the two shores.','Reclamation records trace how the waterfront took shape.','The 2021 Census allocation reveals where residents are concentrated.','Statutory planning adds the predominant zone in each cell.','Five drawings share the same harbour coordinates.'];
function drawYear(){const slider=$('#year');year=Number(slider.value);$('#yearValue').value=year;land.forEach(p=>{p.style.display=+p.dataset.year<=year?'':'none'})}
function caption(){
 const detail=mode==='built'?'Recorded height 377 m · footprint 3,651.58 m².':mode==='planning'?'Commercial zoning covers 77.6% of its 100 m cell · plan S/H25/6.':mode==='history'?'Its recorded building point falls on a reclamation polygon dated 1972.':mode==='people'?'Its cell has zero allocated residents in the 2021 model.':lens==='signature'?'Its surrounding cell is classified as Vertical Mature.':'Its cell’s published Development Pressure score is 0.00.';
 $('#caption').textContent=tracking?'Central Plaza · '+detail:tour[phase];
}
const tierForMode = {built:0, history:1, people:2, planning:3, lenses:4};
const baseBands = [136, 108, 108, 108, 116];
const registerLines = $$('.register-lines path');
const facePivot = 105;

function setPhase(n){
 phase=n;
 const selected = tierForMode[mode];
 const weights = baseBands.map((height, tier) => height * (tier === selected ? 1.55 : .88));
 const total = weights.reduce((sum, height) => sum + height, 0);
 let top = 4;
 const layout = weights.map((weight, tier) => {
     const band = 580 * weight / total;
     const open = n === 4;
     const scale = open ? (tier === selected ? 1.29 : .79) : 1;
     // Leave headroom for the tallest extruded stem when Built Form opens.
     const centre = tier === 0 ? (selected === 0 ? 74 : 87) : 105;
     const offset = open ? top + band / 2 - centre :
         (tier <= n ? fullOffsets[tier] : fullOffsets[n] + (tier - n) * 35);
     top += band;
     return {offset, scale};
 });
 for(const plane of planes){
     const tier = Number(plane.dataset.tier);
     const {offset, scale} = layout[tier];
     plane.style.transform = 'translateY(' + offset + 'px)';
     plane.classList.toggle('is-focused', n === 4 && tier === selected);
     for(const face of plane.querySelectorAll('.plate-face')){
         face.style.transform = 'scaleY(' + scale + ')';
     }
 }
 // Span the same geographic points on the transformed first and last plates.
 const projectedY = (tier, y) => layout[tier].offset + facePivot + (y - facePivot) * layout[tier].scale;
 for(const line of registerLines){
     const start = projectedY(0, Number(line.dataset.top));
     const end = projectedY(4, Number(line.dataset.bottom));
     line.style.transform = 'translate(' + line.dataset.x + 'px,' + start + 'px) scaleY(' + (end - start) + ')';
 }
 $('#playText').textContent=playing?'Pause':phase===4?'Replay':'Resume';
 $('#playIcon').textContent=playing?'Ⅱ':'▷';
 if(reduced.matches){$('#playText').textContent='Replay';$('#motion').hidden=true}
 else $('#motion').hidden=false;
 caption()
}
function stop(finish){clearTimeout(timer);playing=false;setPhase(finish?4:phase)}
function next(){clearTimeout(timer);timer=setTimeout(()=>{if(phase===3)playing=false;setPhase(phase+1);if(playing)next()},1350)}
function play(){if(reduced.matches)return;if(playing){stop(false);return}if(tracking)track(false);playing=true;setPhase(phase===4?0:phase);next()}
function track(on){stop(true);tracking=on;$('#diagram').classList.toggle('tracking',on);$('#locate').setAttribute('aria-pressed',String(on));caption()}
function selectMode(which){
 mode=which;stop(true);
 $$('.tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===which)));
 $$('.options').forEach(el=>el.hidden=el.dataset.for!==which);
 $('#read').textContent=summaries[which];
 caption()
}
function selectLens(which){lens=which;$('#signature').style.opacity=which==='signature'?1:0;$('#pressure').style.opacity=which==='pressure'?1:0;$('#lensLabel').textContent=which==='signature'?'Signature':'Pressure';$$('[data-lens]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lens===which)));$('#legendLens').textContent=which==='signature'?'Colour identifies the five-axis Signature class.':'Yellow to red marks increasing modelled pressure.';caption()}
$$('[data-mode]').forEach(b=>b.onclick=()=>selectMode(b.dataset.mode));
$$('[data-lens]').forEach(b=>b.onclick=()=>selectLens(b.dataset.lens));
$('#year').oninput=()=>{stop(true);drawYear();caption()};
$('#locate').onclick=()=>track(!tracking);$('#motion').onclick=play;
reduced.addEventListener('change',()=>stop(true));
overlay.addEventListener('welcomeclosed',()=>stop(true));
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)stop(false)});
drawYear();selectMode('built');selectLens('signature');
if(!reduced.matches && !document.hidden && !overlay.classList.contains('hidden')) play();

let highlightedZone='';
$$('[data-zone]').forEach(button=>button.onclick=()=>{
 stop(true);
 highlightedZone=highlightedZone===button.dataset.zone?'':button.dataset.zone;
 $('#zoning').style.filter=highlightedZone?'grayscale(1)':'';
 $('#zoning').style.opacity=highlightedZone?'.37':'1';
 $$('[data-zone]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.zone===highlightedZone)));
 let count=0;
 $$('.zone-highlight').forEach(path=>{const active=path.dataset.key===highlightedZone;path.style.display=active?'':'none';if(active)count=Number(path.dataset.count)});
 $('#zoneCount').textContent=highlightedZone?count+' cells highlighted in this view. Select the colour again to clear.':'';
});

}
