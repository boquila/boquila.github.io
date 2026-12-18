// Leave navigation to the link. Assigning location on pointerdown can race
// the native click. Only add prefetch hints where speculation rules are absent.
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
