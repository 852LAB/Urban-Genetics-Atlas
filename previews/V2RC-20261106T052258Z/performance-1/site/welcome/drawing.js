export function initialise(root, overlay){
const $=s=>root.querySelector(s);
const $$=s=>Array.from(root.querySelectorAll(s));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const land=$$('[data-year]'),planes=$$('.plane'),fullOffsets=[0,118,220,322,424];
let mode='planning',evidence='history',lens='signature',tracking=false;
let phase=4,timer=0,playing=false,year=2010;
const summaries={planning:'Each cell shows its dominant statutory zone. Select a colour to trace it across the harbour.',history:'Move the year to see when each part of the waterfront appears in the reclamation record.',people:'Warmer cells have more residents allocated from the 2021 Census through the building model.',lenses:'Read the same cells by urban character or by their development pressure.'};
const tour=['Recorded heights reveal the shape of the two shores.','MTR alignments connect the building clusters across Victoria Harbour.','Compare the waterfront’s formation with the distribution of residents.','Statutory planning adds the predominant zone in each cell.','Five drawings share the same harbour coordinates.'];
function drawYear(){const slider=$('#year');year=Number(slider.value);$('#yearValue').value=year;land.forEach(p=>{p.style.display=+p.dataset.year<=year?'':'none'})}
function caption(){
 const detail=mode==='planning'?'Commercial zoning covers 77.6% of its 100 m cell · plan S/H25/6.':mode==='history'?'Its recorded building point falls on a reclamation polygon dated 1972.':mode==='people'?'Its cell has zero allocated residents in the 2021 model.':lens==='signature'?'Its surrounding cell is classified as Vertical Mature.':'Its cell’s published Development Pressure score is 0.00.';
 $('#caption').textContent=tracking?'Central Plaza · '+detail:tour[phase];
}
function setPhase(n){
 phase=n;
 planes.forEach(plane=>{const i=Number(plane.dataset.tier);const pos=fullOffsets[i];const y=n===4?pos:(i<=n?pos:fullOffsets[n]+(i-n)*35);plane.style.transform='translateY('+y+'px)'});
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
 stop(true);mode=which;if(which==='history'||which==='people')evidence=which;
 $$('.tabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===which)));
 $$('.options').forEach(el=>el.hidden=el.dataset.for!==which);
 $('#read').textContent=summaries[which];
 $('#history').style.opacity=evidence==='history'?1:0;$('#people').style.opacity=evidence==='people'?1:0;
 $('#contextLabel').textContent=evidence==='history'?'Reclamation':'Residents';caption()
}
function selectLens(which){lens=which;$('#signature').style.opacity=which==='signature'?1:0;$('#pressure').style.opacity=which==='pressure'?1:0;$('#lensLabel').textContent=which==='signature'?'Signature':'Pressure';$$('[data-lens]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lens===which)));$('#legendLens').textContent=which==='signature'?'Colour identifies the five-axis Signature class.':'Yellow to red marks increasing modelled pressure.';caption()}
$$('[data-mode]').forEach(b=>b.onclick=()=>selectMode(b.dataset.mode));
$$('[data-lens]').forEach(b=>b.onclick=()=>selectLens(b.dataset.lens));
$('#year').oninput=()=>{stop(true);drawYear();caption()};
$('#locate').onclick=()=>track(!tracking);$('#motion').onclick=play;
reduced.addEventListener('change',()=>stop(true));
overlay.addEventListener('welcomeclosed',()=>stop(true));
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)stop(false)});
drawYear();selectMode('planning');selectLens('signature');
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
