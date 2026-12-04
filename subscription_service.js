/**
 * لایه مدیریت دسترسی (SubscriptionService)
 * در ماه اول BILLING_ENABLED برابر false است تا همه ۷ روز و تمام امکانات رایگان باز باشند.
 * برای فعال‌سازی پلن‌های اشتراک در آینده، کافی است BILLING_ENABLED را به true تغییر دهید.
 */
window.SubscriptionService = (function () {
    const BILLING_ENABLED = false;
    const STORAGE_KEY = 'rhythm_system_subscription_v1';

    function getState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && parsed.planId) {
                    return parsed;
                }
            }
        } catch (e) {}

        return {
            planId: 'free',
            planName: 'نسخه رایگان ماه اول',
            activatedAt: null,
        };
    }

    function activateLocalPlan(planId) {
        const names = {
            free: 'نسخه رایگان ماه اول',
            weekly: 'سیستم هفتگی حفظ ریتم',
            monthly: 'سیستم ماهانه پایدار',
        };
        const safeId = names[planId] ? planId : 'free';
        const nextState = {
            planId: safeId,
            planName: names[safeId],
            activatedAt: safeId === 'free' ? null : new Date().toISOString(),
        };
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
        } catch (e) {}
        return nextState;
    }

    function canAccessDay(dayIndex) {
        if (!BILLING_ENABLED || dayIndex === 0) {
            return true;
        }
        const st = getState();
        return st.planId === 'weekly' || st.planId === 'monthly';
    }

    function isBillingEnabled() {
        return BILLING_ENABLED;
    }

    function isSubscribed() {
        if (!BILLING_ENABLED) {
            return false;
        }
        const st = getState();
        return st.planId === 'weekly' || st.planId === 'monthly';
    }

    return {
        getState,
        activateLocalPlan,
        canAccessDay,
        isBillingEnabled,
        isSubscribed,
    };
})();
