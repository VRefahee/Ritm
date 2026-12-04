(function () {
    var GLOBAL_KEY = 'study_rhythm_theme';

    function normalizeTheme(val) {
        return val === 'light' ? 'light' : 'dark';
    }

    function safeGet(key) {
        try {
            return localStorage.getItem(key);
        } catch (e) {
            return null;
        }
    }

    function safeSet(key, val) {
        try {
            localStorage.setItem(key, val);
        } catch (e) {}
    }

    function syncButtons(theme) {
        document.querySelectorAll('[data-theme-choice]').forEach(function (btn) {
            var active = btn.getAttribute('data-theme-choice') === theme;
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
    }

    function applyTheme(theme, persist) {
        var next = normalizeTheme(theme);
        document.documentElement.setAttribute('data-theme', next);
        if (persist) {
            safeSet(GLOBAL_KEY, next);
        }
        syncButtons(next);
        return next;
    }

    var initial = safeGet(GLOBAL_KEY) || 'dark';
    applyTheme(initial, false);

    function bindSwitcher() {
        syncButtons(document.documentElement.getAttribute('data-theme') || 'dark');
        document.querySelectorAll('[data-theme-choice]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                applyTheme(btn.getAttribute('data-theme-choice'), true);
            });
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindSwitcher);
    } else {
        bindSwitcher();
    }

    window.StudyTheme = {
        get: function () {
            return normalizeTheme(document.documentElement.getAttribute('data-theme'));
        },
        set: function (theme) {
            return applyTheme(theme, true);
        },
        toggle: function () {
            return applyTheme(this.get() === 'dark' ? 'light' : 'dark', true);
        }
    };
})();
