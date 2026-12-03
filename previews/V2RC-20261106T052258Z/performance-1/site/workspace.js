/* Session-local report navigation. Only the active route is exposed to sharing. */
(() => {
    'use strict';
    const id = key => document.getElementById(key);
    const report = id('placeReportPanel'), body = id('placeReportBody'), controls = id('panel');
    const controlsButton = id('workspaceControls'), legacyButton = id('panelMinimize');
    const title = id('placeReportTitle'), subtitle = id('placeReportSubtitle');
    const dock = id('placeReportRestore'), reading = id('placeReportReading'), backButton = id('placeReportBack');
    const sourceApis = {
        'new-development': () => window.UGA_NEW_DEVELOPMENTS,
        'public-housing': () => window.UGA_PUBLIC_HOUSING,
        'private-resale': () => window.UGA_PRIVATE_RESALE
    };
    const sourceFields = ['view','selected','pinned','tab','page','choices','building','tablePage','recordSort','snapshotKind','snapshotSort'];
    const trail = [];
    let current = null, mode = 'normal', restoreMode = 'normal', layout, previousLayout;
    let controlsOpen = false, desktopControls = true, hooks, restoring = false, preview = null;
    let retainedScroll = 0, intent = 0;

    function viewport() {
        if (innerHeight >= innerWidth && innerWidth <= 1100) return 'sheet';
        const tablet = innerWidth <= 1440 && (matchMedia('(pointer:coarse)').matches || innerWidth/innerHeight < 1.45);
        if (innerWidth < 1280 || innerHeight < 600 || tablet) return 'compact';
        return 'wide';
    }
    function paintControls(open) {
        controlsOpen = open;
        document.documentElement.dataset.workspaceControls = open ? 'open' : 'folded';
        controlsButton.setAttribute('aria-expanded', String(open));
        controlsButton.title = open ? 'Minimise Atlas controls' : 'Open Atlas controls';
        controlsButton.setAttribute('aria-label', controlsButton.title);
        controls.inert = !open;
        // The original bottom sheet owns tabs and map/control layout on small screens.
        if (matchMedia('(max-width:900px)').matches && hooks) hooks.controls(!open);
    }
    function setControls(open) {
        if (open && layout !== 'wide' && current && mode !== 'minimised') minimise();
        if (layout === 'wide') desktopControls = open;
        paintControls(open);
    }
    function resize() {
        const next = viewport();
        const legacy = matchMedia('(max-width:900px)').matches;
        const boundary = next + '/' + legacy;
        if (boundary === previousLayout) return;
        previousLayout = boundary;
        layout = next;
        document.documentElement.dataset.workspaceLayout = layout;
        paintControls(layout === 'wide' ? desktopControls : false);
    }
    function identity(kind, name, detail = '', area = '') {
        title.textContent = name || kind;
        subtitle.textContent = detail || kind;
        dock.dataset.kind = kind;
        id('workspaceDockKind').textContent = kind + ' report';
        id('workspaceDockArea').textContent = area;
        id('workspaceDockEntity').textContent = name || kind;
        dock.setAttribute('aria-label', 'Restore ' + kind + ' report, ' + [name || kind,area].filter(Boolean).join(', '));
    }
    function paintMode() {
        report.dataset.workspaceMode = mode;
        dock.hidden = mode !== 'minimised';
        id('v2AddressSearch').classList.toggle('has-report-bar',!dock.hidden);
        const isReading = mode === 'reading';
        reading.setAttribute('aria-pressed', String(isReading));
        reading.title = isReading ? 'Return to map view' : 'Expand reading view';
        reading.setAttribute('aria-label', reading.title);
        const label = trail.length ? 'Back to previous report' : 'Back to map';
        backButton.title = label;
        backButton.setAttribute('aria-label', label);
    }
    function minimise(focus = false) {
        if (!current || mode === 'minimised') return;
        retainedScroll = body.scrollTop;
        restoreMode = mode;
        mode = 'minimised';
        paintMode();
        if (focus) dock.focus({preventScroll:true});
    }
    function reveal(focus = false) {
        if (layout !== 'wide') paintControls(false);
        if (mode === 'minimised') {
            mode = restoreMode;
            paintMode();
            body.scrollTop = retainedScroll;
        }
        if (focus) id('placeReportMinimise').focus({preventScroll:true});
    }
    function save() {
        if (!current) return;
        current.scroll = mode === 'minimised' ? retainedScroll : body.scrollTop;
        current.meta = {...body.dataset};
        current.name = title.textContent;
        current.subtitle = subtitle.textContent;
        current.kindTitle = dock.dataset.kind;
        current.area = id('workspaceDockArea').textContent;
        current.nodes = Array.from(body.childNodes);
        if (current.kind === 'native') hooks.suspend(body);
        current.focused = body.contains(document.activeElement) ? document.activeElement : null;
        trail.push(current);
        if (trail.length > 20) trail.shift();
    }
    function begin(route) {
        if (current?.key === route.key) return false;
        save();
        current = route;
        ++intent;
        preview = null;
        for (const key of Object.keys(body.dataset)) delete body.dataset[key];
        if (mode === 'minimised') mode = 'normal';
        retainedScroll = 0;
        body.scrollTop = 0;
        reveal();
        report.hidden = false;
        report.setAttribute('aria-hidden', 'false');
        paintMode();
        return true;
    }
    function filterKey(state){
        const keys=['segment','metric','minimum','period','source','types','query','branch','colour','filter','measure','min'];
        return JSON.stringify(keys.map(key=>state[key]));
    }
    function sourceRoute(kind, publication, label) {
        const state = sourceApis[kind]?.()?.state;
        const fields = state && Object.fromEntries(sourceFields.filter(k => k in state).map(k => [k,state[k]]));
        const view = fields?.view, selected = view === 'catalogue' ? fields.choices : fields?.selected;
        const key = JSON.stringify([kind,view,selected,view === 'compare' && fields.pinned,view === 'building-records' && fields.building,fields ? null : (publication.id || label)]);
        return {key,kind,fields,filters:state && filterKey(state),selection:window.UGA_V2_SELECTION.checkpoint()};
    }
    function native(state) {
        const focus = state.focus || state.selection.initialFocus, key = 'native/' + focus.type + '/' + focus.id;
        const changed = begin({key,kind:'native',selection:window.UGA_V2_SELECTION.checkpoint()});
        if (!changed && state.eventType === 'report_opened') reveal();
        return changed;
    }
    function external(kind, publication, label) {
        const route = sourceRoute(kind, publication, label);
        const changed = begin(route);
        current.fields = route.fields;
        current.filters = route.filters;
        return changed;
    }
    function close() {
        ++intent;
        hooks.cancel();
        trail.length = 0;
        current = preview = null;
        mode = restoreMode = 'normal';
        report.hidden = true;
        report.setAttribute('aria-hidden','true');
        delete report.dataset.externalReportKind;
        body.replaceChildren();
        hooks.clear();
        paintMode();
    }
    function back() {
        const previous = trail.pop();
        if (!previous) {minimise(true);return;}
        ++intent;
        hooks.cancel();
        current = previous;
        preview = null;
        mode = mode === 'minimised' ? 'normal' : mode;
        reveal();
        if (previous.kind === 'native') delete report.dataset.externalReportKind;
        else report.dataset.externalReportKind = previous.kind;
        restoring = true;
        try {
            window.UGA_V2_SELECTION.restore(previous.selection);
            const api = sourceApis[previous.kind]?.();
            if (api && previous.fields) {Object.assign(api.state, previous.fields);api.refreshMap?.();}
            for (const key of Object.keys(body.dataset)) delete body.dataset[key];
            Object.assign(body.dataset, previous.meta);
            const nodes = previous.nodes;
            delete previous.nodes;
            body.replaceChildren(...nodes);
            identity(previous.kindTitle, previous.name, previous.subtitle, previous.area);
            if (previous.kind === 'native' && !body.querySelector('article')) hooks.render();
            const incomplete = previous.kind === 'new-development' && body.querySelector('[data-nd-units-status],[data-nd-snapshot-status],[data-nd-registry-status]');
            if (api && (incomplete || previous.filters !== filterKey(api.state))) api.renderSharedReport();
            // A Mobility request can have finished while a previous article was detached.
            hooks.resume?.(body);
            body.scrollTop = previous.scroll;
            previous.focused?.focus({preventScroll:true});
            delete previous.focused;
        } finally {restoring = false;}
        paintMode();
    }

    function connect(callbacks) {
        hooks = callbacks;
        const search = id('v2AddressSearch');
        const positionReport = () => {
            report.style.setProperty('--below-search', Math.ceil(search.getBoundingClientRect().bottom + 8) + 'px');
        };
        new ResizeObserver(positionReport).observe(search);
        window.addEventListener('resize', positionReport);
        positionReport();
        resize();
        controlsButton.addEventListener('click', () => setControls(!controlsOpen));
        // Use the existing small-screen launcher, including keyboard activation.
        legacyButton.addEventListener('click', event => {
            if (!matchMedia('(max-width:900px)').matches) return;
            event.stopImmediatePropagation();
            if (!controlsOpen) hooks.dismissPopup();
            setControls(!controlsOpen);
        },true);
        id('placeReportMinimise').onclick = () => minimise(true);
        dock.onclick = () => reveal(true);
        reading.onclick = () => {mode = mode === 'reading' ? 'normal' : 'reading';paintMode();};
        backButton.onclick = back;
        id('placeReportClose').onclick = close;
        window.addEventListener('resize',resize);
        window.matchMedia('(max-width:900px)').addEventListener('change',() => requestAnimationFrame(() => {
            resize();
            if (matchMedia('(max-width:900px)').matches) hooks.controls(!controlsOpen);
        }));
        paintMode();
    }
    window.UGA_WORKSPACE = Object.freeze({
        connect,native,external,identity,back,close,minimise,reveal,setControls,
        get current(){return current?.key;},get kind(){return current?.kind;},get restoring(){return restoring;},
        get preview(){return preview;},setPreview(value){preview=value;},
        viewMap(){if (layout !== 'wide') minimise();},
        startNavigation(){return ++intent;},isCurrent(ticket){return intent===ticket;}
    });
})();
