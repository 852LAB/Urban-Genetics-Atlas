/* Source-native MTR geography for the Atlas map. */
window.createMtrGeography = function (map) {
    const directory = 'site/mtr-geography/v1/';
    const points = 'mtr-geography-points', venues = 'mtr-geography-venues';
    const panel = document.getElementById('panelScroll');
    const fabric = document.getElementById('fabricToggle');
    const network = document.getElementById('mtrToggle');
    const credit = document.getElementById('mtrGeographyCredit');
    const notices = new Set();
    let mobility, ready = false;
    const teal = '#16696e', light = '#fff';
    function labels(size) {
        return {'text-field':['get','label'], 'text-font':['Open Sans Regular'],
            'text-size':size, 'text-anchor':'left', 'text-offset':[0.65,0]};
    }
    const textPaint = {'text-color':'#16484d','text-halo-color':light,'text-halo-width':1.6};
    const filter = kind => ['==',['get','kind'],kind];
    const layers = [
        {id:'mtr-venue-fill',source:venues,type:'fill',minzoom:13,paint:{'fill-color':teal,'fill-opacity':0.14}},
        {id:'mtr-venue-outline',source:venues,type:'line',minzoom:13,paint:{'line-color':teal,'line-width':1.7}},
        {id:'mtr-station-point',source:points,type:'circle',filter:filter('station'),maxzoom:13,
            paint:{'circle-color':teal,'circle-radius':3.4,'circle-stroke-color':light,'circle-stroke-width':1.2}},
        {id:'mtr-venue-name',source:venues,type:'symbol',minzoom:13,
            layout:{...labels(12),'text-anchor':'center','text-offset':[0,0]},paint:textPaint},
        {id:'mtr-access-point',source:points,type:'circle',filter:filter('access'),minzoom:16,
            paint:{'circle-color':'#fff','circle-radius':4.7,'circle-stroke-color':teal,'circle-stroke-width':2}},
        {id:'mtr-access-label',source:points,type:'symbol',filter:filter('access'),minzoom:16,layout:labels(12),paint:textPaint}
    ];
    function shown() { return (fabric.checked && network.checked) || Boolean(mobility?.checked); }
    function refresh() {
        const enabled = shown();
        credit.hidden = !enabled;
        if (!ready) return;
        if (map.getLayer('mtr')) map.setLayoutProperty('mtr','visibility',enabled ? 'visible' : 'none');
        for (const layer of layers) {
            const needed = enabled && (layer.source === points || map.getZoom() >= 13);
            if (needed && !map.getSource(layer.source)) {
                const filename = layer.source === points ? 'points.geojson' : 'venues.geojson';
                map.addSource(layer.source,{type:'geojson',data:directory+filename,
                    attribution:'© Hong Kong SAR Government and relevant organisations · Lands Department · CSDI Portal · DATA.GOV.HK'});
            }
            if (!map.getLayer(layer.id) && map.getSource(layer.source)) {
                // Keep outlines and venue fill below the station and access symbols.
                const next = layers.slice(layers.indexOf(layer)+1).find(item=>map.getLayer(item.id));
                map.addLayer(layer, next?.id);
            }
            if (map.getLayer(layer.id)) {
                const visibility = enabled ? 'visible' : 'none';
                if (map.getLayoutProperty(layer.id,'visibility') !== visibility)
                    map.setLayoutProperty(layer.id,'visibility',visibility);
            }
        }
        if (!enabled && document.querySelector('#popup [data-mtr-inspection]')) hidePopup();
    }
    function mount() {
        const body = document.getElementById('ugMobilityCitywideBody');
        if (!body) return false;
        const label = document.createElement('label');
        label.className = 'toggle';
        mobility = document.createElement('input');
        mobility.type = 'checkbox';
        mobility.id = 'mobilityMtrGeography';
        label.append(mobility,document.createTextNode('MTR lines, stations and exits'));
        body.prepend(label);
        mobility.addEventListener('change',refresh);
        return true;
    }
    if (!mount()) {
        const observer = new MutationObserver(()=>{if(mount()) observer.disconnect();});
        observer.observe(panel,{childList:true,subtree:true});
    }
    map.on('load',()=>{ready=true;refresh();});
    map.on('zoomend',refresh);
    fabric.addEventListener('change',refresh);
    network.addEventListener('change',refresh);
    map.on('error',event=>{
        if ([points,venues].includes(event.sourceId)) {
            notices.add(event.sourceId);
            credit.querySelector('output').textContent = 'Some MTR geography could not load.';
        }
    });
    map.on('sourcedata',event=>{
        if (notices.has(event.sourceId) && event.isSourceLoaded) {
            notices.delete(event.sourceId);
            if (!notices.size) credit.querySelector('output').textContent = '';
        }
    });
    function inspect(point) {
        if (!shown() || !ready) return [];
        const ids = ['mtr-access-point','mtr-access-label','mtr-station-point','mtr-venue-name','mtr-venue-fill','mtr'];
        const active = ids.filter(id=>map.getLayer(id));
        if (!active.length) return [];
        // Tap tolerance applies to point symbols. Areas and lines require a direct hit.
        const box=[[point.x-4,point.y-4],[point.x+4,point.y+4]];
        const pointIds=active.filter(id=>id.includes('access') || id==='mtr-station-point');
        const nearby=pointIds.length ? map.queryRenderedFeatures(box,{layers:pointIds}) : [];
        const direct=map.queryRenderedFeatures(point,{layers:active});
        const unique=new Map();
        for (const f of [...direct,...nearby]) {
            const p=f.properties;
            const record=f.layer.id==='mtr' ? {kind:'line',key:p['Line Code'],name:p['Line Code']} : p;
            unique.set(record.kind+'/'+record.key,record);
        }
        const order={access:0,station:1,venue:2,line:3};
        return Array.from(unique.values()).sort((a,b)=>order[a.kind]-order[b.kind]);
    }
    return {inspect};
};
