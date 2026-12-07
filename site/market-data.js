/* Urban Genetics Atlas — compact market browser delivery + market analysis */
'use strict';
const MARKET_PIPELINE_VERSION = 'market-v1.3';
const MARKET_ANALYSIS_VERSION = 'market-analysis-v1.1';
const MARKET_EXPOSURE_VERSION = 'market-exposure-v2.0';
const MARKET_TRANSACTION_VERSION = 'market-transaction-v1.0';
const MARKET_TRANSACTION_EXPOSURE_VERSION = 'market-transaction-exposure-v1.0';
const MARKET_R2_BASE = 'https://pub-c831f6efbc4341068a1653dcf6c592b9.r2.dev';
const MARKET_LOCAL_URL = 'https://pub-c831f6efbc4341068a1653dcf6c592b9.r2.dev/releases/V2RC-20261106T052258Z/v2/entity-market-demographics/v0.1/market/v0.1/market-context.json';
const MARKET_LEGACY_LOCAL_URL = './data/market/site/market-context.json';
const MARKET_REMOTE_URL = MARKET_LOCAL_URL;
let marketContext = null;
let marketContextUrl = null;
let selectedMarketFeature = null;
let marketPanelReferenceFeature = null;

const HK_MARKET_DISTRICTS = new Set(['Central and Western','Eastern','Southern','Wan Chai']);
const KOWLOON_MARKET_DISTRICTS = new Set(['Kowloon City','Kwun Tong','Sham Shui Po','Wong Tai Sin','Yau Tsim Mong']);

function marketCleanDistrict(v){ return String(v || '').trim().replace(/\s+District$/i,'').trim(); }
function marketRegionFor(d){ d=marketCleanDistrict(d); if(!d)return null; if(HK_MARKET_DISTRICTS.has(d))return 'Hong Kong'; if(KOWLOON_MARKET_DISTRICTS.has(d))return 'Kowloon'; return 'New Territories'; }
function marketEsc(v){ return String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function marketClamp(v,lo=0,hi=1){ return Math.max(lo,Math.min(hi,v)); }
function marketFormatValue(v,unit){
    const n=Number(v); if(!Number.isFinite(n)) return '—';
    if(unit==='HKD_per_m2') return `HK$${Math.round(n).toLocaleString()}/m²`;
    if(unit==='HKD_per_m2_per_month') return `HK$${Math.round(n).toLocaleString()}/m²/mo`;
    if(unit==='percent') return `${n.toLocaleString(undefined,{maximumFractionDigits:1})}%`;
    if(unit==='units') return `${Math.round(n).toLocaleString()} units`;
    return n.toLocaleString();
}
function marketFormatTrend(v){ const n=Number(v); if(!Number.isFinite(n))return '—'; return `${n>0?'+':''}${n.toFixed(1)}%`; }
function marketTrendArrow(v){ const n=Number(v); if(!Number.isFinite(n) || Math.abs(n)<0.25)return '→'; return n>0?'↑':'↓'; }
function marketTrendClass(v){ const n=Number(v); if(!Number.isFinite(n) || Math.abs(n)<0.25)return 'market-trend-flat'; return n>0?'market-trend-up':'market-trend-down'; }
function marketMomentumTrend(a){ const vals=[Number(a?.price_trend_12m_pct),Number(a?.rent_trend_12m_pct)].filter(Number.isFinite); return vals.length?vals.reduce((x,y)=>x+y,0)/vals.length:null; }
function marketScore(v){ const n=Number(v); return Number.isFinite(n)?`${Math.round(marketClamp(n)*100)}/100`:'—'; }
function marketExposureLabel(v){ return typeof v==='number'&&Number.isFinite(v)?Math.round(marketClamp(v)*100)+'/100 overlap · fixed scale':'Unassessed'; }
function marketIsLocal(){ return location.protocol==='file:' || ['localhost','127.0.0.1','::1'].includes(location.hostname); }

function marketRefreshExposureTheme(){
    const select=document.getElementById('theme');
    if(['Market Exposure','Transaction Exposure','Transaction Pulse'].includes(select?.value)){
        select.dispatchEvent(new Event('change'));
    }
}

async function marketFetch(){
    const urls=marketIsLocal()?[MARKET_LOCAL_URL,MARKET_LEGACY_LOCAL_URL,MARKET_REMOTE_URL]:[MARKET_REMOTE_URL,MARKET_LOCAL_URL]; let lastError=null;
    for(const url of urls){
        try{
            const r=await fetch(url,{cache:'no-store'}); if(!r.ok) throw new Error(`${r.status} ${r.statusText}`);
            const data=await r.json();
            if(data.pipeline_version!==MARKET_PIPELINE_VERSION) throw new Error(`pipeline mismatch: ${data.pipeline_version}`);
            if(data.analytics?.version!==MARKET_ANALYSIS_VERSION) throw new Error(`market analysis mismatch: ${data.analytics?.version||'missing'}`);
            if(data.analytics?.exposure_version!==MARKET_EXPOSURE_VERSION) throw new Error(`market exposure mismatch: ${data.analytics?.exposure_version||'missing'}`);
            if(data.analytics?.transaction_activity?.version!==MARKET_TRANSACTION_VERSION) throw new Error(`market transaction mismatch: ${data.analytics?.transaction_activity?.version||'missing'}`);
            marketContext=data; marketContextUrl=url;
            window.UGA_MARKET_CONTEXT=data;
            window.UGA_MARKET_ANALYTICS=data.analytics;
            marketRenderSnapshot();
            marketRenderIdle();
            marketRefreshExposureTheme();
            window.UGARefreshMarketContextOverlay?.();
            window.UGARefreshOpenInfoPanel?.();
            window.dispatchEvent(new CustomEvent('uga-market-ready'));
            return;
        }catch(e){ lastError=e; }
    }
    const snapshot=document.getElementById('marketSnapshotPanel');
    if(snapshot){
        snapshot.innerHTML='<div class="market-snapshot-loading">12-month snapshot unavailable.</div>';
    }
    marketSetStatus(`Market data unavailable${lastError?`: ${lastError.message}`:''}`,'error');
}
function marketSetStatus(html,state='ready'){
    const el=document.getElementById('marketDataStatus'); if(!el)return; el.dataset.state=state; el.innerHTML=html;
}
function marketRenderSnapshot(){
    const el=document.getElementById('marketSnapshotPanel');
    if(!el || !marketContext)return;
    const regions=(window.UGA_MARKET_CURRENT_ANALYTICS||marketContext.analytics)?.regions||{};
    const rows=[
        ['Hong Kong','Hong Kong Island'],
        ['Kowloon','Kowloon'],
        ['New Territories','New Territories']
    ].map(([key,label])=>{
        const r=regions[key]||{};
        return `<div class="market-snapshot-row"><span class="market-snapshot-region">${marketEsc(label)}</span><span class="market-snapshot-metric"><small>Price</small><strong class="${marketTrendClass(r.price_trend_12m_pct)}">${marketTrendArrow(r.price_trend_12m_pct)} ${marketEsc(marketFormatTrend(r.price_trend_12m_pct))}</strong></span><span class="market-snapshot-metric"><small>Rent</small><strong class="${marketTrendClass(r.rent_trend_12m_pct)}">${marketTrendArrow(r.rent_trend_12m_pct)} ${marketEsc(marketFormatTrend(r.rent_trend_12m_pct))}</strong></span><span class="market-snapshot-momentum ${marketTrendClass((Number(r.price_trend_12m_pct)+Number(r.rent_trend_12m_pct))/2)}">${marketEsc(r.momentum_label||'—')}</span></div>`;
    }).join('');
    const periods=Object.values(regions).flatMap(r=>[r?.latest_price_date,r?.latest_rent_date].filter(Boolean));
    const latest=periods.length?[...periods].sort().at(-1):'—';
    el.innerHTML=`<div class="market-snapshot-head"><strong>12-month snapshot</strong><span>${marketEsc(latest)}</span></div><div class="market-snapshot-rows">${rows}</div>`;
}
function marketRenderIdle(){
    if(!marketContext)return;
    const c=marketContext.counts||{};
    marketSetStatus(`<div class="market-ready"><strong>Market evidence loaded</strong><span>${Number(c.latest_observations||0).toLocaleString()} latest observations · 12-month trends · 24-month price/rent history · Land Registry transaction activity</span><span>Select a place to connect this evidence with local Urban Genetics conditions. Select another to compare: the previous place stays in this panel while the current selection appears in the map popup.</span></div>`);
}
function marketNumericProperty(p,key){ const raw=p?.[key]; if(raw===null||raw===undefined||raw==='')return null; const n=Number(raw); return Number.isFinite(n)?n:null; }
function marketExposureFor(feature,analytics){
    const p=feature?.properties||{};
    const dp=marketNumericProperty(p,'development_pressure_raw_01') ?? marketNumericProperty(p,'Development Pressure v2');
    const capacityOpportunity=marketNumericProperty(p,'capacity_opportunity_mid_01') ?? marketNumericProperty(p,'Analysis_v2_Capacity_Opportunity');
    const rawMomentum=analytics?.market_momentum;
    const momentum=(rawMomentum===null||rawMomentum===undefined||rawMomentum==='')?null:Number(rawMomentum);
    if(dp===null||capacityOpportunity===null||!Number.isFinite(momentum))return null;
    const pressure=marketClamp(dp);
    const capacity=marketClamp(capacityOpportunity);
    const localOpportunity=(pressure+capacity)/2;
    const exposure=marketClamp(momentum*localOpportunity);
    return {
        development_pressure_v2:dp,
        pressure_component:pressure,
        capacity_opportunity:capacityOpportunity,
        capacity_component:capacity,
        local_opportunity:localOpportunity,
        market_momentum:momentum,
        market_exposure:exposure
    };
}
function marketTransactionForDistrict(district){
    const activity=(window.UGA_MARKET_CURRENT_ANALYTICS||marketContext?.analytics)?.transaction_activity;
    if(!activity || !district)return null;
    const cleaned=marketCleanDistrict(district);
    const sourceGeography=activity.had_to_source?.[cleaned];
    if(!sourceGeography)return null;
    const a=activity.geographies?.[sourceGeography];
    if(!a)return null;
    return {source_geography:sourceGeography,source_label:sourceGeography, ...a};
}
function marketTransactionExposureFor(transaction,exposure){
    const pulse=transaction?.transaction_pulse;
    const local=exposure?.local_opportunity;
    if(!Number.isFinite(pulse)||!Number.isFinite(local))return null;
    return marketClamp(pulse*local);
}
function marketFormatMoneyMillions(v){
    const n=Number(v); if(!Number.isFinite(n))return '—';
    if(Math.abs(n)>=1000)return `HK$${(n/1000).toFixed(n>=10000?1:2)}bn`;
    return `HK$${Math.round(n).toLocaleString()}m`;
}
function marketTransactionSparkline(series,trend){
    const rows=(series||[]).filter(d=>Number.isFinite(Number(d.transactions)));
    if(rows.length<2)return '';
    const vals=rows.map(d=>Number(d.transactions)); let lo=Math.min(...vals),hi=Math.max(...vals); if(hi===lo){lo-=1;hi+=1;}
    const points=vals.map((v,i)=>{const x=2+(i/(vals.length-1))*96; const y=25-((v-lo)/(hi-lo))*22; return `${x.toFixed(2)},${y.toFixed(2)}`;}).join(' ');
    const start=rows[0]?.date||''; const end=rows.at(-1)?.date||'';
    return `<div class="market-spark market-transaction-spark ${marketTrendClass(trend)}"><div class="market-spark-head"><span>ASP building-unit transactions</span><small>${marketEsc(start)} → ${marketEsc(end)}</small></div><svg viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><line x1="2" y1="25" x2="98" y2="25"></line><polyline points="${points}"></polyline></svg></div>`;
}
function marketTransactionBlock(ctx){
    const t=ctx.transaction; if(!t)return '';
    return `<div class="market-group market-transaction-group"><div class="market-group-title">Transaction Activity</div><div class="market-transaction-head"><div><span>Transaction Pulse</span><strong>${marketScore(t.transaction_pulse)}</strong><small>${marketEsc(t.pulse_label||'—')}</small></div><div><span>Transaction Exposure</span><strong>${marketScore(ctx.transactionExposure)}</strong><small>Pulse × local opportunity</small></div><div><span>12-month direction</span><strong class="${marketTrendClass(t.trend_12m_pct)}">${marketTrendArrow(t.trend_12m_pct)} ${marketEsc(marketFormatTrend(t.trend_12m_pct))}</strong><small>3-month average vs year ago</small></div></div><div class="market-trend-cards"><div><span>Latest ASP count</span><strong>${Number(t.latest_transactions||0).toLocaleString()}</strong></div><div><span>Latest consideration</span><strong>${marketEsc(marketFormatMoneyMillions(t.latest_consideration_m_hkd))}</strong></div><div><span>Recent 3m average</span><strong>${Number(t.recent_3m_avg||0).toLocaleString(undefined,{maximumFractionDigits:0})}</strong></div><div><span>Vs recent norm</span><strong>${Number.isFinite(Number(t.activity_ratio))?(Number(t.activity_ratio)*100).toFixed(0)+'%':'—'}</strong></div></div>${marketTransactionSparkline(t.series,t.trend_12m_pct)}<div class="market-transaction-source">Source geography: ${marketEsc(t.source_geography||'—')} · ${marketEsc(t.latest_date||'—')} · Land Registry ASP building-unit registrations.</div></div>`;
}

function marketObsFor(feature){
    if(!marketContext || !feature)return null;
    const p=feature.properties||{}; const hexId=p['Hex ID'] ?? p['Hex_ID'] ?? p['hex_id'];
    const district=marketCleanDistrict(p.had_name_en || p.HAD_EN || p['HAD_EN']); const region=marketRegionFor(district);
    const analytics=region?((window.UGA_MARKET_CURRENT_ANALYTICS||marketContext.analytics)?.regions?.[region]||null):null;
    const exposure=marketExposureFor(feature,analytics);
    const transaction=marketTransactionForDistrict(district);
    return {hexId,district:district||null,region,analytics,exposure,transaction,transactionExposure:marketTransactionExposureFor(transaction,exposure),
        districtObs:district?(marketContext.districts?.[district]||[]):[],
        regionObs:region?(marketContext.regions?.[region]||[]):[],
        territoryObs:marketContext.territory?.['Hong Kong']||[]};
}
function marketBySource(obs,source){ return (obs||[]).filter(x=>x.source_id===source); }
function marketClassGrid(title,obs){
    if(!obs.length)return '';
    const by={}; for(const o of obs){ if(o.property_class)by[o.property_class]=o; }
    const classes=['A','B','C','D','E'];
    return `<div class="market-group"><div class="market-group-title">${marketEsc(title)}</div><div class="market-class-grid">${classes.map(c=>{const o=by[c];return `<div class="market-class-cell"><span>${c}</span><strong>${o?marketEsc(marketFormatValue(o.value,o.unit)):'—'}</strong></div>`}).join('')}</div><div class="market-date">${marketEsc(obs[0]?.date||'')}</div></div>`;
}
function marketDistrictGrid(obs){
    if(!obs.length)return '';
    const preferred=['Stock at 2024 year-end','Completions in 2024','No. Vacant at 2024 year-end','% Vacant','Completions as a % of 2023 Stock','Stock at 2023 year-end'];
    const by=new Map(obs.map(o=>[o.label,o]));
    const ordered=[...preferred.map(k=>by.get(k)).filter(Boolean),...obs.filter(o=>!preferred.includes(o.label))];
    return `<div class="market-group"><div class="market-group-title">District stock / activity</div><div class="market-stat-list">${ordered.map(o=>`<div><span>${marketEsc(o.label)}</span><strong>${marketEsc(marketFormatValue(o.value,o.unit))}</strong><small>${marketEsc(o.date||'')}</small></div>`).join('')}</div></div>`;
}
function marketSparkline(series,label,trend){
    const rows=(series||[]).filter(d=>Number.isFinite(Number(d.index)));
    if(rows.length<2)return '';
    const vals=rows.map(d=>Number(d.index)); let lo=Math.min(...vals),hi=Math.max(...vals); if(hi===lo){lo-=1;hi+=1;}
    const points=vals.map((v,i)=>{const x=2+(i/(vals.length-1))*96; const y=25-((v-lo)/(hi-lo))*22; return `${x.toFixed(2)},${y.toFixed(2)}`;}).join(' ');
    const start=rows[0]?.date||''; const end=rows.at(-1)?.date||'';
    return `<div class="market-spark ${marketTrendClass(trend)}"><div class="market-spark-head"><span>${marketEsc(label)}</span><small>${marketEsc(start)} → ${marketEsc(end)}</small></div><svg viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><line x1="2" y1="25" x2="98" y2="25"></line><polyline points="${points}"></polyline></svg></div>`;
}
function marketAnalyticsBlock(ctx){
    const a=ctx.analytics; if(!a)return '';
    const e=ctx.exposure; const momentum=Number(a.market_momentum);
    const method=e?`<details class="market-method-detail"><summary>Method and limitations</summary><div><p><strong>Market Momentum</strong> = 50% normalised 12-month regional price trend + 50% normalised 12-month regional rent trend.</p><p><strong>Local Opportunity</strong> = 50% Development Pressure + 50% of the underlying Capacity Context measure.</p><p><strong>The Capacity Context input</strong> combines the proportion of supported capacity remaining with the absolute amount of remaining GFA.</p><p><strong>Market Exposure</strong> = Market Momentum × Local Opportunity.</p><p>This is contextual analysis—not a valuation, investment recommendation or forecast.</p><div class="market-exposure-meta">Local opportunity ${marketScore(e.local_opportunity)} · pressure ${marketScore(e.pressure_component)} · capacity context ${marketScore(e.capacity_component)}</div></div></details>`:'';
    return `<div class="market-analytics"><div class="market-analytics-head"><div><span>Market Momentum</span><strong class="${marketTrendClass(marketMomentumTrend(a))}">${marketTrendArrow(marketMomentumTrend(a))} ${marketScore(momentum)}</strong><small class="${marketTrendClass(marketMomentumTrend(a))}">${marketEsc(a.momentum_label||'')}</small></div><div><span>Market Exposure</span><strong>${e?marketScore(e.market_exposure):'—'}</strong><small>${e?marketEsc(marketExposureLabel(e.market_exposure)):'Unassessed'}</small></div></div><div class="market-trend-cards"><div><span>Price trend · 12m</span><strong class="${marketTrendClass(a.price_trend_12m_pct)}">${marketTrendArrow(a.price_trend_12m_pct)} ${marketEsc(marketFormatTrend(a.price_trend_12m_pct))}</strong></div><div><span>Rent trend · 12m</span><strong class="${marketTrendClass(a.rent_trend_12m_pct)}">${marketTrendArrow(a.rent_trend_12m_pct)} ${marketEsc(marketFormatTrend(a.rent_trend_12m_pct))}</strong></div></div><div class="market-spark-grid">${marketSparkline(a.price_series,'Price · Class A–E composite',a.price_trend_12m_pct)}${marketSparkline(a.rent_series,'Rent · Class A–E composite',a.rent_trend_12m_pct)}</div>${method}</div>`;
}
// === MARKET TWO-HEX COMPARISON V1 START ===
function marketFeatureHexId(feature){
    const p=feature?.properties||{};
    const v=p['Hex ID'] ?? p['Hex_ID'] ?? p['hex_id'];
    return v===null||v===undefined ? null : String(v);
}
function marketPanelHtml(ctx,role='selected'){
    const prices=marketBySource(ctx.regionObs,'rvd_pd_price_class_monthly'); const rents=marketBySource(ctx.regionObs,'rvd_pd_rent_class_monthly'); const yields=marketBySource(ctx.territoryObs,'rvd_pd_yield_monthly'); const district=marketBySource(ctx.districtObs,'rvd_pd_stock_completions_vacancy_district');
    const roleText=role==='previous'?'Previous comparison':'Current area';
    const roleHint=role==='previous'?'Compared with the current area in the map popup.':'Select another area to retain this one for comparison.';
    const labId=ctx.hexId===null||ctx.hexId===undefined?'Area context':`LAB-ID-${ctx.hexId}`;
    return `<div class="market-selection"><div class="market-selection-context ${role==='previous'?'is-previous':'is-current'}"><strong>${roleText}</strong><span>${roleHint}</span></div><div class="market-selection-head"><strong>${marketEsc(labId)}</strong><span>${marketEsc([ctx.district,ctx.region].filter(Boolean).join(' · ')||'Territory context only')}</span></div><div class="market-report-role" data-role="lens"><strong>Market Lenses</strong><span>Market movement and activity interpreted in relation to the local context.</span></div>${marketAnalyticsBlock(ctx)}${marketTransactionBlock(ctx)}<div class="market-report-role" data-role="evidence"><strong>Market Evidence</strong><span>Official observations retained at their published regional, district or territory geography.</span></div>${marketClassGrid('Regional private domestic prices',prices)}${marketClassGrid('Regional private domestic rents',rents)}${marketClassGrid('Hong Kong private domestic yields',yields)}${marketDistrictGrid(district)}</div>`;
}
window.UGA_MARKET_REPORT=Object.freeze({
    version:'V2_MARKET_REPORT_BRIDGE_V0_1',
    reportHtml(record){
        const ctx=marketObsFor({properties:record||{}});
        return ctx ? marketPanelHtml(ctx,'selected') : '';
    }
});
function marketRenderFeature(feature){
    const ctx=marketObsFor(feature);
    if(!ctx)return;

    const nextId=marketFeatureHexId(feature);
    const currentId=marketFeatureHexId(selectedMarketFeature);

    if(!selectedMarketFeature){
        selectedMarketFeature=feature;
        marketPanelReferenceFeature=feature;
        marketSetStatus(marketPanelHtml(ctx,'selected'));
    }else if(nextId!==currentId){
        // The hex that was current becomes the persistent comparison reference.
        // This makes the panel one selection behind the popup: A/A on first
        // click, A/B on second, B/C on third, and so on.
        const previousCtx=marketObsFor(selectedMarketFeature);
        marketPanelReferenceFeature=selectedMarketFeature;
        selectedMarketFeature=feature;
        if(previousCtx) marketSetStatus(marketPanelHtml(previousCtx,'previous'));
    }

    // The popup always describes the current map selection.
    marketAppendPopup(ctx);
}
window.UGAMarketCompareState=function(){
    return {
        currentHex:marketFeatureHexId(selectedMarketFeature),
        panelHex:marketFeatureHexId(marketPanelReferenceFeature),
        mode:selectedMarketFeature && marketPanelReferenceFeature && marketFeatureHexId(selectedMarketFeature)!==marketFeatureHexId(marketPanelReferenceFeature) ? 'compare' : (selectedMarketFeature?'single':'idle')
    };
};
// === MARKET TWO-HEX COMPARISON V1 END ===
function marketAppendPopup(ctx){
    const popup=document.getElementById('popup'); if(!popup || !popup.classList.contains('visible'))return;
    const existing=popup.querySelector('.market-popup-section'); if(existing)existing.remove();
    const prices=marketBySource(ctx.regionObs,'rvd_pd_price_class_monthly'); const rents=marketBySource(ctx.regionObs,'rvd_pd_rent_class_monthly'); const yields=marketBySource(ctx.territoryObs,'rvd_pd_yield_monthly'); const district=marketBySource(ctx.districtObs,'rvd_pd_stock_completions_vacancy_district');
    const classA=(xs)=>xs.find(o=>o.property_class==='A'); const vacancy=district.find(o=>o.label==='% Vacant'); const a=ctx.analytics; const e=ctx.exposure;
    const section=document.createElement('div'); section.className='ugs-section market-popup-section';
    section.innerHTML=`<div class="ugs-section-title">Market Context</div><div class="market-popup-grid">${ctx.region?`<div><span>Region</span><strong>${marketEsc(ctx.region)}</strong></div>`:''}${ctx.district?`<div><span>District</span><strong>${marketEsc(ctx.district)}</strong></div>`:''}${a?`<div><span>Price trend · 12m</span><strong class="${marketTrendClass(a.price_trend_12m_pct)}">${marketTrendArrow(a.price_trend_12m_pct)} ${marketEsc(marketFormatTrend(a.price_trend_12m_pct))}</strong></div><div><span>Rent trend · 12m</span><strong class="${marketTrendClass(a.rent_trend_12m_pct)}">${marketTrendArrow(a.rent_trend_12m_pct)} ${marketEsc(marketFormatTrend(a.rent_trend_12m_pct))}</strong></div><div><span>Market momentum · Lens</span><strong class="${marketTrendClass(marketMomentumTrend(a))}">${marketTrendArrow(marketMomentumTrend(a))} ${marketScore(a.market_momentum)}</strong></div>`:''}${e?`<div><span>Market exposure · Lens</span><strong>${marketScore(e.market_exposure)} · ${marketEsc(marketExposureLabel(e.market_exposure))}</strong></div>`:''}${ctx.transaction?`<div><span>Transaction pulse · Lens</span><strong>${marketScore(ctx.transaction.transaction_pulse)} · ${marketEsc(ctx.transaction.pulse_label||'—')}</strong></div><div><span>Transaction exposure · Lens</span><strong>${marketScore(ctx.transactionExposure)}</strong></div><div><span>ASP transactions · Evidence</span><strong>${Number(ctx.transaction.latest_transactions||0).toLocaleString()} · ${marketEsc(ctx.transaction.source_geography||'')}</strong></div>`:''}${classA(prices)?`<div><span>Class A price · Evidence</span><strong>${marketEsc(marketFormatValue(classA(prices).value,classA(prices).unit))}</strong></div>`:''}${classA(rents)?`<div><span>Class A rent · Evidence</span><strong>${marketEsc(marketFormatValue(classA(rents).value,classA(rents).unit))}</strong></div>`:''}${classA(yields)?`<div><span>Class A yield · Evidence</span><strong>${marketEsc(marketFormatValue(classA(yields).value,classA(yields).unit))}</strong></div>`:''}${vacancy?`<div><span>District vacancy · Evidence</span><strong>${marketEsc(marketFormatValue(vacancy.value,vacancy.unit))}</strong></div>`:''}</div><div class="market-popup-note">Price, rent, yield and transaction activity retain the geography of their official source. Exposure Lenses connect those wider signals to local Development Pressure and Capacity Context; they are not property valuations, forecasts or invented 100 m observations.</div>`;
    const target=popup.querySelector('[data-place-market],.ugs-popup') || popup;
    const methodology=target.querySelector('.ugs-methodology');
    if(methodology){
        target.insertBefore(section,methodology);
    }else{
        target.appendChild(section);
    }
}
function marketBindModule(){
    const section=document.getElementById('marketSection'); const chevron=document.getElementById('marketSectionToggle'); if(!section || !chevron)return;
    const toggle=()=>{ const willCollapse=!section.classList.contains('collapsed'); section.classList.toggle('collapsed',willCollapse); section.classList.toggle('expanded',!willCollapse); chevron.setAttribute('aria-expanded',String(!willCollapse)); chevron.setAttribute('aria-label',willCollapse?'Expand Market':'Collapse Market'); chevron.textContent=willCollapse?'▸':'▾'; };
    chevron.addEventListener('click',toggle);
}
function marketBindMap(){
    if(typeof map==='undefined')return;
    const bind=()=>map.on('click',(e)=>{
        const f=map.queryRenderedFeatures(e.point,{layers:['atlas']})[0]||null;
        if(f){
            setTimeout(()=>marketRenderFeature(f),0);
        }
        // Clicking away may clear the popup, but deliberately leaves the
        // Market panel selection history intact for comparison.
    });
    if(map.loaded())bind(); else map.on('load',bind);
}
marketBindModule(); marketFetch(); marketBindMap();

// === MARKET TRANSACTION V1 TEST MARKER ===
