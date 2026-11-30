// Act on press: internal links navigate the moment the primary mouse button
// goes down instead of waiting for release. A held click spends 100ms+ doing
// nothing; starting the navigation on press lets a prerendered target page
// land on screen at once. Touch and pen keep release, since a finger or pen
// down on a link may be the start of a scroll and must stay a scroll.
// Keyboard, middle/right clicks, modified clicks and external links keep
// their standard behavior.
(function() {
    document.addEventListener('pointerdown', function(event) {
        if (event.button !== 0 || event.pointerType === 'touch' || event.pointerType === 'pen') return;
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        var target = event.target;
        var link = target && target.closest ? target.closest('a') : null;
        if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
        if (!link.href || link.origin !== location.origin) return;
        location.href = link.href;
    });
})();

// Chromium handles warm pages itself through the speculation rules in the
// header (prefetch on hover or when a link becomes visible, prerender after a
// 200ms hover or on press). Browsers without that API (Firefox) get plain
// prefetch hints for every internal link once the page is idle, so clicks
// read from a warm cache.
(function() {
    if (HTMLScriptElement.supports && HTMLScriptElement.supports('speculationrules')) return;
    if (navigator.connection && navigator.connection.saveData) return;
    var warm = function() {
        var seen = {};
        document.querySelectorAll('a[href]').forEach(function(link) {
            if (link.target && link.target !== '_self') return;
            if (link.hasAttribute('download')) return;
            if (!link.href || link.origin !== location.origin) return;
            if (link.pathname === location.pathname && link.search === location.search) return;
            if (seen[link.href]) return;
            seen[link.href] = true;
            var hint = document.createElement('link');
            hint.rel = 'prefetch';
            hint.href = link.href;
            document.head.appendChild(hint);
        });
    };
    if (window.requestIdleCallback) requestIdleCallback(warm, { timeout: 2000 });
    else setTimeout(warm, 1500);
})();
