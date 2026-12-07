/* Navigate at the grain of the released evidence. Mapped points and catalogue
   suggestions never contribute Building identifiers to the analytical model. */
(() => {
    'use strict';
    const cache = new Map();
    let archive;
    function cached(key, load) {
        if (!cache.has(key)) {
            const value = Promise.resolve().then(load);
            cache.set(key,value);
            value.catch(() => {if (cache.get(key) === value) cache.delete(key);});
            if (cache.size > 120) cache.delete(cache.keys().next().value);
        }
        return cache.get(key);
    }
    function contains(feature, x, y) {
        let inside = false;
        for (const ring of feature.loadGeometry()) {
            for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                const a = ring[j], b = ring[i];
                const cross = (x-a.x)*(b.y-a.y) - (y-a.y)*(b.x-a.x);
                if (Math.abs(cross) < 1e-8 && x >= Math.min(a.x,b.x) && x <= Math.max(a.x,b.x) &&
                    y >= Math.min(a.y,b.y) && y <= Math.max(a.y,b.y)) return true;
                if ((a.y > y) !== (b.y > y) && x < (b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x) inside = !inside;
            }
        }
        return inside;
    }
    async function cellsAt(coords) {
        const spec = window.UGA_V2_SITE_CONFIG.map;
        const [lng,lat] = coords, z = spec.maxzoom, scale = 2**z;
        const x = (lng+180)*scale/360, y = (1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*scale/2;
        archive ||= new pmtiles.PMTiles(spec.pmtilesUrl);
        const bytes = await archive.getZxy(z,Math.floor(x),Math.floor(y));
        if (!bytes) return [];
        const layer = UGA_PUBLICATION_VECTOR.decode(bytes.data)[spec.sourceLayer];
        if (!layer) return [];
        const found = new Set();
        for (let i=0;i<layer.length;i++) {
            const f = layer.feature(i), id = f.properties[spec.idField];
            if (id != null && f.type === 3 && contains(f,(x%1)*f.extent,(y%1)*f.extent)) found.add(String(id));
        }
        return [...found];
    }
    function element(tag, text) {
        const el=document.createElement(tag);
        if (text) el.textContent=text;
        return el;
    }
    function group(parent,label,note) {
        const box=element('section');
        box.append(element('h4',label));
        if (note) box.append(element('p',note));
        parent.append(box);
        return box;
    }
    function link(parent,type,id,label,note) {
        parent.insertAdjacentHTML('beforeend',window.UGA_V2_REPORT.relationButton({type,id,label},note));
    }
    function populate(host, run) {
        let pending = false;
        async function load() {
            if (pending) return;
            pending = true;
            host.replaceChildren(element('p','Loading records…'));
            try {const content=await run();host.replaceChildren(content);}
            catch {
                const retry=element('button','Retry');
                retry.type='button'; retry.onclick=load;
                host.replaceChildren(element('p','Records are temporarily unavailable.'),retry);
                pending=false;
            }
        }
        return load;
    }
    function disclosure(parent,label,run) {
        const details=element('details'), content=element('div'), load=populate(content,run);
        details.append(element('summary',label),content);
        details.addEventListener('toggle',()=>{if(details.open) load();});
        parent.append(details);
        return details;
    }
    function list(parent,type,rows) {
        function append(target,row) {
            const name=type==='hex' ? 'LAB-ID-'+row.id : row.displayLabelEn || row.label || row.name || row.id;
            link(target,type,row.id,name,type==='hex' ? 'Place' : (type==='lot'?'Lot':'Building')+' · '+row.id);
        }
        rows.slice(0,8).forEach(row=>append(parent,row));
        if(rows.length>8) {
            const more=element('details');
            more.append(element('summary','Show '+(rows.length-8)+' more'));
            rows.slice(8).forEach(row=>append(more,row));parent.append(more);
        }
    }
    function intersections(parent, id, type) {
        const fromCell=type==='hex';
        disclosure(parent,fromCell?'Buildings and Lots intersecting this cell':'Places and Lots intersecting this Building',async()=>{
            const provider=window.UGA_V2_ENTITY_PROVIDER;
            const result=await cached(type+'/'+id,()=>fromCell?provider.resolveHex(id):provider.resolveBuilding(id));
            const node=element('div');
            node.append(element('p',fromCell?'These footprints intersect the analytical cell. Their relationship to the Market source is unverified.':'These polygon intersections belong to the identified Building. They describe its geographic context.'));
            const groups=fromCell?[['building','Buildings',result.buildings],['lot','Lots',result.lots]]:[['hex','Places',result.hexes],['lot','Lots',result.lots]];
            for (const [type,label,rows] of groups) {
                const g=group(node,label);
                if(rows?.length) list(g,type,rows);else g.append(element('p','No recorded intersection.'));
            }
            return node;
        });
    }
    async function point(spec) {
        const coords=spec.coordinates, node=element('div');
        if (!Array.isArray(coords) || coords.length!==2 || !coords.every(Number.isFinite)) {
            node.append(element('p','This source has no mapped reference point.'));return node;
        }
        const ids=await cached('point/'+coords.join(','),()=>cellsAt(coords));
        if(!ids.length) node.append(element('p','The source point falls outside the released analytical cells.'));
        if(ids.length>1) node.append(element('p','The point touches more than one mapped cell.'));
        for(const id of ids) {
            link(node,'hex',id,'LAB-ID-'+id,'Place at the source reference point');
            intersections(node,id,'hex');
        }
        return node;
    }
    function mount(body,spec,opened) {
        const article=body.querySelector('article');
        if (!article) return;
        const section=element('details');
        section.className='workspace-connections';
        section.dataset.workspaceConnections='';
        section.append(element('summary','Connected entities'));
        const matched = new Map(spec.buildings.map(b=>[String(b.id),b]));
        if(matched.size) {
            const g=group(section,'Linked Buildings');
            for(const [id,b] of matched) {
                link(g,'building',id,b.name || 'Building '+id,b.basis+' · '+id);
                intersections(g,id,'building');
            }
        }
        const g=group(section,'Mapped source-point context','The Place locates the published reference point. Prices and source observations retain their original geography.');
        const p=element('div');g.append(p);
        const loadPoint=populate(p,()=>point(spec));
        section.addEventListener('toggle',()=>{if(section.open) loadPoint();});
        const queries=[...new Set(spec.queries.filter(v=>typeof v==='string' && v.trim().length>=2))];
        if(queries.length) disclosure(section,'Building candidates by name or address',async()=>{
            const results=await Promise.all(queries.map(q=>cached('search/'+q,()=>window.UGA_V2_ENTITY_PROVIDER.search(q,{limit:25}))));
            const rows=new Map();
            for(const r of results.flat()){
                const id=String(r.entityId || r.entity_id || '');
                if(id && (r.entityType || r.entity_type)==='building' && !matched.has(id)) rows.set(id,{id,name:r.displayLabelEn || r.display_label_en});
            }
            const host=element('div');
            host.append(element('p',rows.size?'Catalogue matches for inspection. A matching name or address alone does not establish a source association.':'No further Building candidates were returned by the catalogue.'));
            list(host,'building',[...rows.values()]);
            return host;
        });
        const status=element('p');status.dataset.navigationStatus='';status.setAttribute('role','status');section.append(status);
        const head=article.querySelector(':scope > .ug-nd-heading, :scope > h2');
        const anchor=head?.nextElementSibling?.matches('p')?head.nextElementSibling:head;
        if(anchor) anchor.after(section);else article.prepend(section);
        section.open=Boolean(opened);
    }
    window.UGA_CONNECTED_ENTITIES=Object.freeze({mount});
})();
