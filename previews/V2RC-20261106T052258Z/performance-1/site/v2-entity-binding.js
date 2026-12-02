/* Urban Genetics Atlas V2 — entity/Hex report hydration boundary. */
(function attachUGAV2EntityBinding(root,factory){
    const api=factory();
    if(typeof module==='object'&&module.exports) module.exports=api;
    if(root) root.UGA_V2_ENTITY_BINDING=api;
})(typeof globalThis!=='undefined'?globalThis:this,function createEntityBinding(){
    'use strict';
    const VERSION='V2_ENTITY_REPORT_BINDING_V0_2';

    async function hexRecord(hexId,hexProvider,hexBinding,fieldAdapter){
        if(!hexId||!hexProvider||!hexBinding||!fieldAdapter) return null;
        const hydrated=await hexBinding.hydrateHex(
            {type:'hex',id:String(hexId),hexId:String(hexId)},
            hexProvider,
            fieldAdapter
        );
        return hydrated?.record||null;
    }

    async function climateRecord(hexId,climateProvider){
        if(!hexId||!climateProvider?.loadHex) return null;
        return climateProvider.loadHex(String(hexId));
    }

    function mergeRows(primary,secondary){
        const result=[]; const seen=new Set();
        for(const row of [...(primary||[]),...(secondary||[])]){
            const id=String(row?.id??row?.hexId??row?.buildingCsuid??row?.lotCsuid??'');
            if(!id||seen.has(id)) continue;
            seen.add(id); result.push(row);
        }
        return Object.freeze(result);
    }

    async function hydrate(selection,focus,services={}){
        const active=focus||selection?.initialFocus;
        if(!selection||!active) throw new Error('Selection and report focus are required.');
        const provider=services.entityProvider;
        const related = !provider ? null : active.type==='hex'
            ? provider.resolveHex(active.id) : provider.resolveEntity(active.type,active.id);
        function context(id){
            const area=hexRecord(id,services.hexProvider,services.hexBinding,services.fieldAdapter).then(record=>{
                services.onAreaRecord?.(record,relation?.entity,id);
                return record;
            });
            return Promise.all([area,
                climateRecord(id,services.climateProvider)]);
        }
        let relation, primaryHexId, record, climate;
        if(active.type==='hex'){
            primaryHexId=String(active.id);
            [relation,[record,climate]]=await Promise.all([related,context(primaryHexId)]);
        }else{
            relation=await related;
            primaryHexId=String(relation?.primaryHexId||'')||null;
            [record,climate]=await context(primaryHexId);
        }
        const sameOrigin=active.type===selection.initialFocus?.type && active.id===selection.initialFocus.id;
        const original=sameOrigin ? selection.entities : null;
        const entities={
            buildings:mergeRows(relation?.buildings,original?.buildings),
            lots:mergeRows(relation?.lots,original?.lots),
            hexes:mergeRows(relation?.hexes,original?.hexes)
        };
        return Object.freeze({
            ...selection,
            version:selection.version,
            primaryHexId,
            hexId:primaryHexId,
            record,
            place:sameOrigin ? selection.place : {},
            climateRecord:climate,
            climateState:!primaryHexId?'not_connected':climate?'loaded':'no_context',
            activeEntity:relation?.entity||null,
            entities:Object.freeze(entities),
            hydrationState:record?'loaded':relation?'entity_loaded':'not_loaded',
            methodVersion:relation?.methodVersion||selection.methodVersion
        });
    }

    return Object.freeze({version:VERSION,hydrate});
});
