(function () {
    const COPY = window.SITE_COPY;
    const AI = window.AIService;
    const SUB = window.SubscriptionService;
    const NOTES = window.StudyNotesService;

    const LEGACY_STATE_KEY = 'rhythm_system_app_state_v1';
    const PLANS_STORE_KEY = 'rhythm_system_plans_v2';

    let store = loadStore();
    let activeQuiz = null;
    let selectedSubjectIds = new Set(['math', 'physics']);
    let customSubjects = [];
    let selectedChaptersMap = {};
    let fullWeekVisible = false;
    let activeWeekendExam = null;
    let deferredInstallPrompt = null;

    function esc(val) {
        return String(val ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function createPlanId() {
        return 'plan_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    }

    function loadStore() {
        try {
            const raw = localStorage.getItem(PLANS_STORE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.plans)) {
                    return parsed;
                }
            }
        } catch (e) {}

        // مهاجرت خودکار از نسخه تک‌پلن قبلی به ساختار چندپلنی بدون از دست رفتن اطلاعات
        try {
            const legacyRaw = localStorage.getItem(LEGACY_STATE_KEY);
            if (legacyRaw) {
                const legacy = JSON.parse(legacyRaw);
                if (legacy && legacy.weeklyPlan && Array.isArray(legacy.weeklyPlan.days)) {
                    const id = createPlanId();
                    const migrated = {
                        id,
                        name: 'پلن اصلی من',
                        mode: (legacy.assessment && legacy.assessment.planMode) || 'normal',
                        track: legacy.track || 'konkur_tajrobi',
                        subjects: Array.isArray(legacy.subjects) ? legacy.subjects : [],
                        selectedChapters: legacy.selectedChapters || {},
                        assessment: legacy.assessment || null,
                        weeklyPlan: legacy.weeklyPlan,
                        lastRolloverMessage: legacy.lastRolloverMessage || null,
                        weekendExamResult: legacy.weekendExamResult || null,
                    };
                    return { activePlanId: id, plans: [migrated] };
                }
            }
        } catch (e) {}

        return { activePlanId: null, plans: [] };
    }

    function getActivePlan() {
        if (!store || !Array.isArray(store.plans) || store.plans.length === 0) {
            return null;
        }
        return store.plans.find((p) => p.id === store.activePlanId) || store.plans[0];
    }

    function saveStore() {
        try {
            localStorage.setItem(PLANS_STORE_KEY, JSON.stringify(store));
            const active = getActivePlan();
            if (active) {
                localStorage.setItem(LEGACY_STATE_KEY, JSON.stringify(active));
            } else {
                localStorage.removeItem(LEGACY_STATE_KEY);
            }
        } catch (e) {}
    }

    function switchTab(tabId) {
        document.querySelectorAll('.tab-btn').forEach((b) => {
            const active = b.dataset.tab === tabId;
            b.classList.toggle('active', active);
            b.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        document.querySelectorAll('.mobile-nav-btn').forEach((b) => {
            const active = b.dataset.tab === tabId;
            b.classList.toggle('active', active);
            b.setAttribute('aria-current', active ? 'page' : 'false');
        });
        document.querySelectorAll('.tab-panel').forEach((p) => {
            p.classList.toggle('active', p.id === tabId);
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    document.querySelectorAll('.tab-btn, .mobile-nav-btn').forEach((btn) => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // ۱. پر کردن متن‌ها و حالت‌های پلن از copy.js و ai_service.js
    function hydrateCopy() {
        document.title = COPY.meta.pageTitle;
        document.getElementById('nav-brand-name').textContent = COPY.meta.brandName;
        document.getElementById('nav-brand-tag').textContent = COPY.meta.brandTag;
        document.getElementById('nav-ai-mode').textContent =
            AI.getMode() === 'gemini' ? COPY.nav.modeBadgeGemini : COPY.nav.modeBadgeMock;

        document.getElementById('hero-eyebrow').textContent = COPY.hero.eyebrow;
        document.getElementById('hero-headline').textContent = COPY.hero.headline;
        document.getElementById('hero-subheadline').textContent = COPY.hero.subheadline;
        const overviewEl = document.getElementById('hero-overview-list');
        if (overviewEl && Array.isArray(COPY.hero.overviewPoints)) {
            overviewEl.innerHTML = COPY.hero.overviewPoints.map((p) => `<li>${esc(p)}</li>`).join('');
        }
        document.getElementById('hero-cta-primary').textContent = COPY.hero.primaryCta;
        document.getElementById('hero-cta-demo').textContent = COPY.hero.secondaryCta;
        document.getElementById('hero-proofs').innerHTML = COPY.hero.proofPoints
            .map((p) => `<li>${esc(p)}</li>`)
            .join('');

        document.getElementById('adv-title').textContent = COPY.advantages.sectionTitle;
        document.getElementById('adv-subtitle').textContent = COPY.advantages.sectionSubtitle;
        document.getElementById('adv-cards').innerHTML = COPY.advantages.cards
            .map(
                (c) => `
                <article class="card" style="margin-bottom:0;">
                    <span class="adv-badge">${esc(c.badge)}</span>
                    <h3 style="margin:0 0 8px;">${esc(c.title)}</h3>
                    <p style="margin:0; color:var(--muted); font-size:0.92rem;">${esc(c.description)}</p>
                </article>
            `
            )
            .join('');

        document.getElementById('how-title').textContent = COPY.howItWorks.title;
        document.getElementById('how-steps').innerHTML = COPY.howItWorks.steps
            .map(
                (s) => `
                <article class="card" style="margin-bottom:0;">
                    <div class="step-num">${esc(s.num)}</div>
                    <h3 style="margin:0 0 6px; font-size:1rem;">${esc(s.title)}</h3>
                    <p style="margin:0; color:var(--muted); font-size:0.9rem;">${esc(s.text)}</p>
                </article>
            `
            )
            .join('');

        document.getElementById('quiz-title').textContent = COPY.quiz.sectionTitle;
        document.getElementById('quiz-subtitle').textContent = COPY.quiz.sectionSubtitle;
        document.getElementById('quiz-track-label').textContent = COPY.quiz.trackLabel;
        document.getElementById('quiz-hours-label').textContent = COPY.quiz.hoursLabel;
        document.getElementById('quiz-subjects-label').textContent = COPY.quiz.subjectsLabel;
        document.getElementById('start-quiz-btn').textContent = COPY.quiz.startQuizBtn;
        document.getElementById('submit-quiz-btn').textContent = COPY.quiz.submitQuizBtn;
        document.getElementById('reset-quiz-btn').textContent = COPY.quiz.resetQuizBtn;
        document.getElementById('quiz-result-title').textContent = COPY.quiz.resultTitle;
        document.getElementById('enter-dashboard-btn').textContent = COPY.quiz.enterDashboardBtn;

        document.getElementById('track-select').innerHTML = COPY.quiz.tracks
            .map((t) => `<option value="${esc(t.value)}">${esc(t.label)}</option>`)
            .join('');

        const planModeSel = document.getElementById('plan-mode-select');
        if (planModeSel && typeof AI.getPlanModes === 'function') {
            planModeSel.innerHTML = AI.getPlanModes()
                .map((m) => `<option value="${esc(m.id)}">${esc(m.label)} — ${esc(m.shortDesc)}</option>`)
                .join('');
        }

        document.getElementById('dash-title').textContent = COPY.dashboard.sectionTitle;
        document.getElementById('dash-subtitle').textContent = COPY.dashboard.sectionSubtitle;
        document.getElementById('dash-rebuild-btn').textContent = COPY.dashboard.rebuildBtn;
        document.getElementById('dash-rollover-btn').textContent = COPY.dashboard.rolloverBtn;
        document.getElementById('dash-next-day-btn').textContent = COPY.dashboard.nextDaySimBtn;
        document.getElementById('dash-prev-day-btn').textContent = COPY.dashboard.prevDayBtn;
        document.getElementById('dash-locked-title').textContent = COPY.dashboard.lockedTitle;
        document.getElementById('dash-locked-text').textContent = COPY.dashboard.lockedText;
        document.getElementById('dash-unlock-demo-btn').textContent = COPY.dashboard.unlockDemoBtn;

        document.getElementById('sub-title').textContent = COPY.subscription.sectionTitle;
        document.getElementById('sub-subtitle').textContent = COPY.subscription.sectionSubtitle;
        document.getElementById('sub-deactivate-btn').textContent = COPY.subscription.deactivateDemoBtn;
        document.getElementById('footer-note').textContent = COPY.footer.note;
    }

    // وضعیت آنلاین / آفلاین در نوار بالا
    function updateNetworkPill() {
        const pill = document.getElementById('nav-network-pill');
        if (!pill) return;
        const online = navigator.onLine !== false;
        pill.textContent = online ? 'آنلاین' : 'آفلاین (ذخیره روی گوشی)';
        pill.className = 'pill ' + (online ? 'pill-ok' : 'pill-warn');
    }
    window.addEventListener('online', updateNetworkPill);
    window.addEventListener('offline', updateNetworkPill);

    // ۲. مدیریت چند پلن مطالعه یک کاربر
    function getOtherPlansDailyHours(excludePlanId = null) {
        return (store.plans || []).reduce((sum, p) => {
            if (excludePlanId && p.id === excludePlanId) return sum;
            const hrs = Number((p.assessment && p.assessment.realisticDailyHours) || 0);
            return sum + hrs;
        }, 0);
    }

    function renderPlansManager() {
        const gridEl = document.getElementById('plans-list-grid');
        const noteEl = document.getElementById('plans-coordination-note');
        if (!gridEl) return;

        if (!store.plans || store.plans.length === 0) {
            gridEl.innerHTML = `
                <div class="notice-box notice-info" style="margin-bottom:0;">
                    هنوز پلنی نساختی! رو «+ ساخت پلن جدید» یا «بزن بریم تعیین‌سطح رایگان» کلیک کن تا اولین پلنت ساخته بشه.
                </div>
            `;
            return;
        }

        const totalDailyHours = store.plans.reduce(
            (sum, p) => sum + Number((p.assessment && p.assessment.realisticDailyHours) || 0),
            0
        );
        if (noteEl) {
            noteEl.textContent =
                store.plans.length > 1
                    ? `الان ${store.plans.length} تا پلن داری (جمع هماهنگ‌شده ساعت روزانه بین پلن‌ها: ${totalDailyHours.toFixed(1)} ساعت). با یه کلیک بینشون جابه‌جا شو!`
                    : 'می‌تونی یه پلن دیگه هم (مثلاً پلن امتحانات یا روزهای کم‌وقت) کنار این بسازی و راحت بینشون سوییچ کنی.';
        }

        gridEl.innerHTML = store.plans
            .map((p) => {
                const isActive = p.id === store.activePlanId;
                const hrs = (p.assessment && p.assessment.realisticDailyHours) || '-';
                const wk = (p.weeklyPlan && p.weeklyPlan.weekNumber) || 1;
                const modeLabel = (p.assessment && p.assessment.planModeLabel) || 'عادی و متعادل';
                return `
                    <article class="plan-pill-card ${isActive ? 'active' : ''}">
                        <div>
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px;">
                                <strong>${esc(p.name)}</strong>
                                <span class="pill ${isActive ? 'pill-info' : ''}">${isActive ? 'فعال' : `هفته ${wk}`}</span>
                            </div>
                            <div style="font-size:0.8rem; color:var(--muted);">
                                مدل: ${esc(modeLabel)} · روزی ${hrs} ساعت
                            </div>
                        </div>
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            <button type="button" class="btn ${isActive ? 'btn-primary' : 'btn-outline'} btn-sm switch-plan-btn" data-plan-id="${esc(p.id)}">
                                ${isActive ? 'باز کردن داشبورد' : 'فعال کردن این پلن'}
                            </button>
                            ${store.plans.length > 1 ? `<button type="button" class="btn btn-outline btn-sm delete-plan-btn" data-plan-id="${esc(p.id)}">حذف</button>` : ''}
                        </div>
                    </article>
                `;
            })
            .join('');

        gridEl.querySelectorAll('.switch-plan-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                store.activePlanId = btn.dataset.planId;
                saveStore();
                syncQuizSelectorsFromActivePlan();
                renderPlansManager();
                renderDashboard();
                renderNotesSection();
                renderWeekendExamSection();
                renderCheckinSection();
                switchTab('tab-today');
            });
        });

        gridEl.querySelectorAll('.delete-plan-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                if (store.plans.length <= 1) return;
                const targetId = btn.dataset.planId;
                store.plans = store.plans.filter((p) => p.id !== targetId);
                if (store.activePlanId === targetId) {
                    store.activePlanId = store.plans[0] ? store.plans[0].id : null;
                }
                saveStore();
                renderPlansManager();
                renderDashboard();
                renderNotesSection();
                renderWeekendExamSection();
                renderCheckinSection();
            });
        });
    }

    function openNewPlanSetup(defaultName = '') {
        const nextNum = (store.plans ? store.plans.length : 0) + 1;
        document.getElementById('plan-name-input').value = defaultName || `پلن ${nextNum}`;
        document.getElementById('quiz-questions-box').style.display = 'none';
        document.getElementById('quiz-result-box').style.display = 'none';
        document.getElementById('quiz-setup-box').style.display = 'block';
        switchTab('tab-quiz');
    }

    document.getElementById('create-new-plan-btn').addEventListener('click', () => {
        openNewPlanSetup('');
    });

    function syncQuizSelectorsFromActivePlan() {
        const active = getActivePlan();
        if (!active) return;
        const trackEl = document.getElementById('track-select');
        if (trackEl && [...trackEl.options].some((o) => o.value === active.track)) {
            trackEl.value = active.track;
        }
        if (Array.isArray(active.subjects) && active.subjects.length > 0) {
            selectedSubjectIds = new Set(active.subjects.map((s) => s.id));
            active.subjects.forEach((s) => {
                if (!AI.getSubjectsForTrack(getCurrentTrack()).some((x) => x.id === s.id)) {
                    if (!customSubjects.some((c) => c.id === s.id)) customSubjects.push(s);
                }
            });
        }
        if (active.selectedChapters) {
            selectedChaptersMap = JSON.parse(JSON.stringify(active.selectedChapters));
        }
        renderSubjectChips();
    }

    // ۳. مدیریت درس‌ها و انتخاب فصل‌ها
    function getCurrentTrack() {
        const el = document.getElementById('track-select');
        return el ? el.value : 'konkur_tajrobi';
    }

    function getAllSubjectsForTrack() {
        return [...AI.getSubjectsForTrack(getCurrentTrack()), ...customSubjects];
    }

    function resetSubjectsForTrack(track) {
        const trackSubjects = AI.getSubjectsForTrack(track);
        selectedSubjectIds = new Set(trackSubjects.slice(0, 3).map((s) => s.id));
        customSubjects.forEach((cs) => selectedSubjectIds.add(cs.id));
        renderSubjectChips();
    }

    function renderSubjectChips() {
        const container = document.getElementById('subject-chips');
        const allSubjects = getAllSubjectsForTrack();
        container.innerHTML = allSubjects
            .map((s) => {
                const isSelected = selectedSubjectIds.has(s.id);
                return `
                    <button type="button" class="subject-chip ${isSelected ? 'selected' : ''}" data-id="${esc(s.id)}">
                        <span>${isSelected ? '✓' : '+'}</span>
                        <span>${esc(s.name)}</span>
                    </button>
                `;
            })
            .join('');

        container.querySelectorAll('.subject-chip').forEach((btn) => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.id;
                if (selectedSubjectIds.has(id)) {
                    selectedSubjectIds.delete(id);
                } else {
                    selectedSubjectIds.add(id);
                }
                renderSubjectChips();
            });
        });

        renderChapterSelectors();
    }

    function getSelectedSubjects() {
        return getAllSubjectsForTrack().filter((s) => selectedSubjectIds.has(s.id));
    }

    function renderChapterSelectors() {
        const box = document.getElementById('chapter-selectors-box');
        if (!box || !NOTES) return;
        const subjects = getSelectedSubjects();
        if (subjects.length === 0) {
            box.innerHTML = '<p style="margin:0; font-size:0.84rem; color:var(--muted);">اول درس‌ها رو انتخاب کن تا فصل‌هاشون بیاد بالا.</p>';
            return;
        }

        box.innerHTML = subjects
            .map((subj) => {
                const chaps = NOTES.getChaptersForSubject(subj);
                if (!Array.isArray(selectedChaptersMap[subj.id]) || selectedChaptersMap[subj.id].length === 0) {
                    selectedChaptersMap[subj.id] = chaps.map((c) => c.id);
                }
                const chosen = selectedChaptersMap[subj.id];
                const chipsHtml = chaps
                    .map((ch) => {
                        const isSel = chosen.includes(ch.id);
                        return `
                            <button type="button" class="subject-chip chapter-pick-chip ${isSel ? 'selected' : ''}" data-subj-id="${esc(subj.id)}" data-chap-id="${esc(ch.id)}">
                                <span>${isSel ? '✓' : '+'}</span>
                                <span>${esc(ch.title)}</span>
                            </button>
                        `;
                    })
                    .join('');
                return `
                    <div class="chapter-group">
                        <div class="chapter-group-title">${esc(subj.name)}</div>
                        <div class="subject-chips" style="margin-bottom:0;">${chipsHtml}</div>
                    </div>
                `;
            })
            .join('');

        box.querySelectorAll('.chapter-pick-chip').forEach((btn) => {
            btn.addEventListener('click', () => {
                const sId = btn.dataset.subjId;
                const cId = btn.dataset.chapId;
                const curr = Array.isArray(selectedChaptersMap[sId]) ? selectedChaptersMap[sId] : [];
                if (curr.includes(cId)) {
                    if (curr.length > 1) {
                        selectedChaptersMap[sId] = curr.filter((x) => x !== cId);
                    }
                } else {
                    selectedChaptersMap[sId] = [...curr, cId];
                }
                renderChapterSelectors();
                renderNotesSection();
            });
        });

        renderNotesSection();
    }

    document.getElementById('add-custom-subject-btn').addEventListener('click', () => {
        const input = document.getElementById('custom-subject-input');
        const noticeEl = document.getElementById('quiz-setup-notice');
        const name = input.value.trim();
        noticeEl.innerHTML = '';
        if (!name) {
            noticeEl.innerHTML = '<div class="notice-box notice-warn">اول اسم درس رو بنویس بعد دکمه اضافه کردن رو بزن!</div>';
            input.focus();
            return;
        }
        const existing = getAllSubjectsForTrack().find((s) => s.name === name);
        if (existing) {
            selectedSubjectIds.add(existing.id);
        } else {
            const newId = 'custom_' + Date.now() + '_' + Math.floor(Math.random() * 100);
            customSubjects.push({ id: newId, name, category: 'دلخواه' });
            selectedSubjectIds.add(newId);
        }
        input.value = '';
        renderSubjectChips();
    });

    // ۴. آزمون تعیین‌سطح و ساخت پلن جدید
    document.getElementById('start-quiz-btn').addEventListener('click', async () => {
        const noticeEl = document.getElementById('quiz-setup-notice');
        noticeEl.innerHTML = '';
        const subjects = getSelectedSubjects();
        if (subjects.length === 0) {
            noticeEl.innerHTML = '<div class="notice-box notice-warn">حداقل یه درس رو انتخاب کن تا بریم سر سوالاش!</div>';
            return;
        }

        const btn = document.getElementById('start-quiz-btn');
        btn.disabled = true;

        try {
            const track = getCurrentTrack();
            const selfHours = document.getElementById('daily-hours-input').value;
            activeQuiz = await AI.generateAssessmentQuiz({ track, subjects, selfHours });

            const listEl = document.getElementById('quiz-questions-list');
            listEl.innerHTML = activeQuiz.questions
                .map(
                    (q, qIdx) => `
                    <div class="quiz-question">
                        <h4>${qIdx + 1}. (${esc(q.subjectName)}) ${esc(q.question)}</h4>
                        <div class="quiz-options">
                            ${q.options
                                .map(
                                    (opt, oIdx) => `
                                    <label class="quiz-opt">
                                        <input type="radio" name="q_${esc(q.id)}" value="${oIdx}" ${oIdx === 1 ? 'checked' : ''}>
                                        <span>${esc(opt.text)}</span>
                                    </label>
                                `
                                )
                                .join('')}
                        </div>
                    </div>
                `
                )
                .join('');

            document.getElementById('quiz-setup-box').style.display = 'none';
            document.getElementById('quiz-questions-box').style.display = 'block';
            document.getElementById('quiz-result-box').style.display = 'none';
        } catch (err) {
            noticeEl.innerHTML = `<div class="notice-box notice-warn">${esc(err.message)}</div>`;
        } finally {
            btn.disabled = false;
        }
    });

    document.getElementById('reset-quiz-btn').addEventListener('click', () => {
        document.getElementById('quiz-questions-box').style.display = 'none';
        document.getElementById('quiz-result-box').style.display = 'none';
        document.getElementById('quiz-setup-box').style.display = 'block';
    });

    document.getElementById('submit-quiz-btn').addEventListener('click', async () => {
        if (!activeQuiz) return;

        const answers = {};
        activeQuiz.questions.forEach((q) => {
            const checked = document.querySelector(`input[name="q_${CSS.escape(q.id)}"]:checked`);
            answers[q.id] = checked ? Number(checked.value) : 0;
        });

        const btn = document.getElementById('submit-quiz-btn');
        btn.disabled = true;

        try {
            const subjects = getSelectedSubjects();
            const planNameRaw = document.getElementById('plan-name-input').value.trim();
            const planMode = document.getElementById('plan-mode-select').value || 'normal';
            const planName = planNameRaw || 'پلن اصلی من';

            const existingSameName = store.plans.find((p) => p.name === planName);
            const targetId = existingSameName ? existingSameName.id : createPlanId();
            const otherHours = getOtherPlansDailyHours(targetId);

            const result = await AI.evaluateAssessmentAndBuildWeek({
                track: activeQuiz.track,
                subjects,
                quiz: activeQuiz,
                answers,
                selfHours: document.getElementById('daily-hours-input').value,
                planMode,
                selectedChapters: JSON.parse(JSON.stringify(selectedChaptersMap)),
                otherPlansDailyHours: otherHours,
            });

            const newPlanObj = {
                id: targetId,
                name: planName,
                mode: planMode,
                track: activeQuiz.track,
                subjects,
                selectedChapters: JSON.parse(JSON.stringify(selectedChaptersMap)),
                assessment: result.assessment,
                weeklyPlan: result.weeklyPlan,
                lastRolloverMessage: `پلن «${planName}» آماده شد و رو گوشی ذخیره شد!`,
                weekendExamResult: null,
            };

            if (existingSameName) {
                store.plans = store.plans.map((p) => (p.id === targetId ? newPlanObj : p));
            } else {
                store.plans.push(newPlanObj);
            }
            store.activePlanId = targetId;
            saveStore();

            renderAssessmentResult(result.assessment, planName);
            renderPlansManager();
            renderDashboard();
            renderNotesSection();
            renderWeekendExamSection();
            renderCheckinSection();
        } finally {
            btn.disabled = false;
        }
    });

    function renderAssessmentResult(a, planName = '') {
        const subjectBadges = a.subjectSummaries
            .map((s) => `<span class="pill pill-info">${esc(s.name)}: <strong>${esc(s.level)}</strong></span>`)
            .join(' ');

        document.getElementById('quiz-result-summary').innerHTML = `
            <div class="notice-box notice-ok">
                <strong>${planName ? esc(planName) + ' — ' : ''}سطح کلی تو: ${esc(a.overallLevel)}</strong> (${a.scorePercent}٪) —
                ظرفیت هماهنگ‌شده: <strong>${a.realisticDailyHours} ساعت تو روز</strong> (پارت‌های ${a.recommendedBlockMinutes} دقیقه‌ای)
                <p style="margin:8px 0 0;">${esc(a.guidance)}</p>
            </div>
            <div style="display:flex; flex-wrap:wrap; gap:8px;">${subjectBadges}</div>
        `;

        document.getElementById('quiz-questions-box').style.display = 'none';
        document.getElementById('quiz-result-box').style.display = 'block';
    }

    // ۵. رندر داشبورد امروز + کل هفته
    function renderDashboard() {
        const activePlan = getActivePlan();
        const emptyCard = document.getElementById('dashboard-empty-card');
        const activeCard = document.getElementById('dashboard-active-card');

        if (!activePlan || !activePlan.weeklyPlan) {
            emptyCard.style.display = 'block';
            activeCard.style.display = 'none';
            return;
        }

        emptyCard.style.display = 'none';
        activeCard.style.display = 'block';

        const { assessment, weeklyPlan } = activePlan;
        const dayIndex = Math.max(0, Math.min(weeklyPlan.days.length - 1, weeklyPlan.currentDayIndex || 0));
        const todayData = weeklyPlan.days[dayIndex];

        let totalTasks = 0;
        let doneTasks = 0;
        weeklyPlan.days.forEach((d) => {
            d.tasks.forEach((t) => {
                totalTasks++;
                if (t.completed) doneTasks++;
            });
        });

        const todayDone = todayData.tasks.filter((t) => t.completed).length;

        document.getElementById('dash-stats-bar').innerHTML = `
            <div class="stat-box"><span>${esc(COPY.dashboard.levelLabel)}</span><strong>${esc(assessment.overallLevel)}</strong></div>
            <div class="stat-box"><span>${esc(COPY.dashboard.capacityLabel)}</span><strong>${assessment.realisticDailyHours} ساعت</strong></div>
            <div class="stat-box"><span>کارهای امروز</span><strong>${todayDone} از ${todayData.tasks.length} انجام‌شده</strong></div>
            <div class="stat-box"><span>${esc(COPY.dashboard.weekProgressLabel)}</span><strong>${doneTasks} از ${totalTasks} تسک</strong></div>
        `;

        document.getElementById('dash-today-badge').textContent = `${COPY.dashboard.todayBadgePrefix} ${todayData.dayName}`;
        document.getElementById('dash-day-counter').textContent =
            `روز ${dayIndex + 1} از ${weeklyPlan.days.length}` + (todayData.isCatchupDay ? ' (جبران و مرور)' : '');
        document.getElementById('dash-week-pill').textContent = `هفته ${weeklyPlan.weekNumber || 1}`;
        document.getElementById('dash-active-plan-pill').textContent = `${activePlan.name} (${assessment.planModeLabel || 'عادی'})`;

        const noticeEl = document.getElementById('dash-rollover-notice');
        noticeEl.innerHTML = activePlan.lastRolloverMessage
            ? `<div class="notice-box notice-info">${esc(activePlan.lastRolloverMessage)}</div>`
            : '';

        const hasAccess = SUB.canAccessDay(dayIndex);
        document.getElementById('dash-locked-box').style.display = hasAccess ? 'none' : 'block';
        document.getElementById('dash-today-content').style.display = hasAccess ? 'block' : 'none';

        if (hasAccess) {
            const taskListEl = document.getElementById('dash-task-list');
            if (todayData.tasks.length === 0) {
                taskListEl.innerHTML = `
                    <div class="notice-box notice-ok">
                        <strong>${esc(COPY.dashboard.emptyDayTitle)}</strong><br>${esc(COPY.dashboard.emptyDayText)}
                    </div>
                `;
            } else {
                taskListEl.innerHTML = todayData.tasks
                    .map((task) => {
                        const rolledPill = task.rolledFrom
                            ? `<span class="pill pill-warn">${esc(COPY.dashboard.rolloverNoticePrefix)} ${esc(task.rolledFrom)}</span>`
                            : '';
                        const chapPill = task.chapterTitle
                            ? `<span class="pill">${esc(task.chapterTitle)}</span>`
                            : '';
                        return `
                            <div class="task-item ${task.completed ? 'done' : ''}">
                                <div class="task-left">
                                    <input type="checkbox" class="task-checkbox" data-task-id="${esc(task.id)}" ${task.completed ? 'checked' : ''}>
                                    <div>
                                        <div class="task-title">${esc(task.title)}</div>
                                        <div class="task-meta">
                                            <span class="pill pill-info">${esc(task.subject)}</span>
                                            ${chapPill}
                                            <span class="pill">${task.durationMinutes} دقیقه</span>
                                            <span class="pill">${esc(task.level)}</span>
                                            ${rolledPill}
                                        </div>
                                    </div>
                                </div>
                                <span class="pill ${task.completed ? 'pill-ok' : ''}">${task.completed ? 'انجام شد' : 'مونده'}</span>
                            </div>
                        `;
                    })
                    .join('');

                taskListEl.querySelectorAll('.task-checkbox').forEach((cb) => {
                    cb.addEventListener('change', () => {
                        const target = todayData.tasks.find((t) => t.id === cb.dataset.taskId);
                        if (target) {
                            target.completed = cb.checked;
                            saveStore();
                            renderDashboard();
                        }
                    });
                });
            }

            const isLastDay = dayIndex >= weeklyPlan.days.length - 1;
            const hasIncomplete = todayData.tasks.some((t) => !t.completed);
            document.getElementById('dash-rollover-btn').disabled = isLastDay || !hasIncomplete;
            document.getElementById('dash-next-day-btn').disabled = isLastDay;
            document.getElementById('dash-prev-day-btn').disabled = dayIndex <= 0;
        }

        renderFullWeekView();
    }

    function renderFullWeekView() {
        const activePlan = getActivePlan();
        const container = document.getElementById('dash-full-week-view');
        if (!activePlan || !activePlan.weeklyPlan) {
            container.innerHTML = '';
            return;
        }

        const days = activePlan.weeklyPlan.days || [];
        container.innerHTML = days
            .map((d) => {
                const rows = d.tasks.length
                    ? d.tasks
                        .map(
                            (t) => `
                            <tr>
                                <td>${esc(t.subject)}${t.chapterTitle ? `<br><small style="color:var(--muted);">${esc(t.chapterTitle)}</small>` : ''}</td>
                                <td>${esc(t.title)}${t.rolledFrom ? ` <small>(منتقل‌شده از ${esc(t.rolledFrom)})</small>` : ''}</td>
                                <td>${t.durationMinutes} دقیقه</td>
                                <td>${t.completed ? 'انجام‌شده ✓' : 'در انتظار'}</td>
                            </tr>
                        `
                        )
                        .join('')
                    : '<tr><td colspan="4" style="color:var(--muted);">برای این روز کاری ثبت نشده.</td></tr>';

                return `
                    <div class="week-day-card">
                        <div class="week-day-head">
                            <span>${esc(d.dayName)}${d.isCatchupDay ? ' (مرور و جبران)' : ''}</span>
                            <span style="font-size:0.8rem; color:var(--muted);">${d.tasks.length} تسک</span>
                        </div>
                        <table class="week-table">
                            <thead><tr><th>درس / فصل</th><th>کار پیشنهادی</th><th>مدت</th><th>وضعیت</th></tr></thead>
                            <tbody>${rows}</tbody>
                        </table>
                    </div>
                `;
            })
            .join('');
    }

    document.getElementById('toggle-week-view-btn').addEventListener('click', () => {
        fullWeekVisible = !fullWeekVisible;
        document.getElementById('dash-full-week-view').style.display = fullWeekVisible ? 'block' : 'none';
        document.getElementById('toggle-week-view-btn').textContent = fullWeekVisible
            ? 'بستن کل هفته'
            : 'دیدن کل هفته';
    });

    // چاپ آفلاین کل هفته (بدون نیاز به اینترنت)
    document.getElementById('print-plan-btn').addEventListener('click', () => {
        const activePlan = getActivePlan();
        if (!activePlan || !activePlan.weeklyPlan) return;
        document.body.classList.remove('print-notes-mode');
        window.print();
    });

    // دانلود آنلاین فایل برنامه هفتگی فرد
    document.getElementById('download-html-btn').addEventListener('click', () => {
        const noticeEl = document.getElementById('dash-download-notice');
        const activePlan = getActivePlan();
        if (!activePlan || !activePlan.weeklyPlan) return;

        if (navigator.onLine === false) {
            noticeEl.innerHTML =
                '<div class="notice-box notice-warn">الان آفلاینی! مشاهده کل هفته و «چاپ آفلاین» کاملاً کار می‌کنن، ولی برای دانلود فایل برنامه هفتگی باید به اینترنت وصل بشی.</div>';
            return;
        }
        noticeEl.innerHTML = '';

        const weekClone = document.getElementById('dash-full-week-view').cloneNode(true);
        weekClone.style.display = 'block';
        const html = `<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${esc(activePlan.name)} — هفته ${activePlan.weeklyPlan.weekNumber || 1}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;500;600;700;800&display=swap" rel="stylesheet"><style>body{font-family:"Vazirmatn",Tahoma,"Segoe UI",system-ui,sans-serif;font-size:14.5px;margin:24px;line-height:1.82;color:#0f172a;font-variant-numeric:tabular-nums}h2{margin-bottom:6px;line-height:1.45}.meta{color:#475569;margin-bottom:16px;font-size:13px}table{width:100%;border-collapse:collapse;margin-bottom:16px;font-size:13.5px}th,td{border:1px solid #cbd5e1;padding:9px 11px;text-align:right;vertical-align:top}th,.week-day-head{background:#f1f5f9}.week-day-head{padding:9px 12px;font-weight:700;display:flex;justify-content:space-between}.week-day-card{border:1px solid #cbd5e1;border-radius:10px;margin-bottom:14px;overflow:hidden}</style></head><body><h2>${esc(activePlan.name)} — هفته ${activePlan.weeklyPlan.weekNumber || 1}</h2><div class="meta">مدل پلن: ${esc((activePlan.assessment && activePlan.assessment.planModeLabel) || 'عادی')} | ساعت پیشنهادی: ${esc((activePlan.assessment && activePlan.assessment.realisticDailyHours) || '-')} ساعت در روز</div>${weekClone.innerHTML}</body></html>`;
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `rhythm-week-${activePlan.weeklyPlan.weekNumber || 1}.html`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    });

    // ۶. انتقال تسک‌های تیک‌نخورده و جابه‌جایی بین روزها
    function runRollover(advanceToNext) {
        const activePlan = getActivePlan();
        if (!activePlan || !activePlan.weeklyPlan) return;
        const days = activePlan.weeklyPlan.days;
        const currIdx = activePlan.weeklyPlan.currentDayIndex;
        if (currIdx >= days.length - 1) return;

        const today = days[currIdx];
        const nextIdx = currIdx + 1;
        const incomplete = today.tasks.filter((t) => !t.completed);
        let movedToNext = 0;
        let movedToCatchup = 0;

        if (incomplete.length > 0) {
            today.tasks = today.tasks.filter((t) => t.completed);
            const catchupIdx = days.findIndex((d, idx) => idx > currIdx && d.isCatchupDay);

            incomplete.forEach((task, i) => {
                const rolledTask = {
                    ...task,
                    rolledFrom: task.rolledFrom || today.dayName,
                };
                if (i === 0 || catchupIdx === -1 || catchupIdx === nextIdx) {
                    days[nextIdx].tasks.unshift(rolledTask);
                    movedToNext++;
                } else {
                    days[catchupIdx].tasks.push(rolledTask);
                    movedToCatchup++;
                }
            });

            const parts = [];
            if (movedToNext > 0) parts.push(`${movedToNext} مورد به ${days[nextIdx].dayName}`);
            if (movedToCatchup > 0) parts.push(`${movedToCatchup} مورد به تایم جبرانی (${days[catchupIdx].dayName})`);
            activePlan.lastRolloverMessage = `${incomplete.length} تسک مونده از ${today.dayName} بدون دردسر رفت به: ${parts.join(' و ')}.`;
        } else if (advanceToNext) {
            activePlan.lastRolloverMessage = `الان رو برنامه ${days[nextIdx].dayName} هستی.`;
        }

        if (advanceToNext) {
            activePlan.weeklyPlan.currentDayIndex = nextIdx;
        }
        saveStore();
        renderDashboard();
    }

    document.getElementById('dash-rollover-btn').addEventListener('click', () => runRollover(false));
    document.getElementById('dash-next-day-btn').addEventListener('click', () => runRollover(true));
    document.getElementById('dash-prev-day-btn').addEventListener('click', () => {
        const activePlan = getActivePlan();
        if (!activePlan || !activePlan.weeklyPlan || activePlan.weeklyPlan.currentDayIndex <= 0) return;
        activePlan.weeklyPlan.currentDayIndex -= 1;
        const dName = activePlan.weeklyPlan.days[activePlan.weeklyPlan.currentDayIndex].dayName;
        activePlan.lastRolloverMessage = `برگشتی به برنامه ${dName}.`;
        saveStore();
        renderDashboard();
    });

    // ۷. ناوبری سریع بین بخش‌ها
    document.getElementById('hero-cta-primary').addEventListener('click', () => openNewPlanSetup(''));
    document.getElementById('hero-cta-notes').addEventListener('click', () => switchTab('tab-study'));
    document.getElementById('enter-dashboard-btn').addEventListener('click', () => switchTab('tab-today'));
    document.getElementById('empty-go-quiz-btn').addEventListener('click', () => switchTab('tab-quiz'));
    document.getElementById('checkin-go-quiz-btn').addEventListener('click', () => switchTab('tab-quiz'));
    document.getElementById('sub-go-today-btn').addEventListener('click', () => switchTab('tab-today'));
    document.getElementById('dash-go-study-btn').addEventListener('click', () => switchTab('tab-study'));
    document.getElementById('dash-rebuild-btn').addEventListener('click', () => {
        const activePlan = getActivePlan();
        openNewPlanSetup(activePlan ? activePlan.name : 'پلن اصلی من');
    });

    function navigateQuickTarget(target) {
        if (target === 'quiz') {
            switchTab('tab-quiz');
            return;
        }
        if (target === 'today') {
            fullWeekVisible = false;
            document.getElementById('dash-full-week-view').style.display = 'none';
            document.getElementById('toggle-week-view-btn').textContent = 'دیدن کل هفته';
            switchTab('tab-today');
            return;
        }
        if (target === 'week') {
            fullWeekVisible = true;
            document.getElementById('dash-full-week-view').style.display = 'block';
            document.getElementById('toggle-week-view-btn').textContent = 'بستن کل هفته';
            switchTab('tab-today');
            const activePlan = getActivePlan();
            if (activePlan && activePlan.weeklyPlan) {
                requestAnimationFrame(() => {
                    const weekEl = document.getElementById('dash-full-week-view');
                    if (weekEl) weekEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                });
            }
            return;
        }
        if (target === 'notes') {
            switchTab('tab-study');
            showStudySubTab('notes');
            return;
        }
        if (target === 'exam') {
            switchTab('tab-study');
            showStudySubTab('exam');
            return;
        }
        if (target === 'plans') {
            const plansCard = document.getElementById('plans-manager-card');
            if (plansCard) plansCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
        }
        if (target === 'backup') {
            switchTab('tab-sub');
            requestAnimationFrame(() => {
                const el = document.getElementById('backup-card');
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
            return;
        }
        if (target === 'support') {
            switchTab('tab-sub');
            requestAnimationFrame(() => {
                const el = document.getElementById('feedback-card');
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
        }
    }

    document.querySelectorAll('[data-quick-go]').forEach((btn) => {
        btn.addEventListener('click', () => navigateQuickTarget(btn.dataset.quickGo));
    });

    // ساخت پلن نمونه آماده از هیرو
    document.getElementById('hero-cta-demo').addEventListener('click', async () => {
        const subjects = AI.getSubjectsForTrack('konkur_tajrobi').slice(0, 3);
        const quiz = await AI.generateAssessmentQuiz({ track: 'konkur_tajrobi', subjects, selfHours: 5 });
        const answers = {};
        quiz.questions.forEach((q, idx) => {
            answers[q.id] = idx % 2 === 0 ? 0 : 1;
        });

        const demoChapters = {};
        if (NOTES) {
            subjects.forEach((s) => {
                demoChapters[s.id] = NOTES.getChaptersForSubject(s).map((c) => c.id);
            });
        }

        const result = await AI.evaluateAssessmentAndBuildWeek({
            track: 'konkur_tajrobi',
            subjects,
            quiz,
            answers,
            selfHours: 5,
            planMode: 'normal',
            selectedChapters: demoChapters,
            otherPlansDailyHours: getOtherPlansDailyHours(null),
        });

        const demoId = createPlanId();
        const demoPlan = {
            id: demoId,
            name: 'پلن نمونه (تجربی)',
            mode: 'normal',
            track: 'konkur_tajrobi',
            subjects,
            selectedChapters: demoChapters,
            assessment: result.assessment,
            weeklyPlan: result.weeklyPlan,
            lastRolloverMessage: 'این یه پلن نمونه‌ست تا هم کارهای امروز، هم خلاصه و نکات و هم آزمون آخر هفته رو تست کنی!',
            weekendExamResult: null,
        };

        store.plans.push(demoPlan);
        store.activePlanId = demoId;
        saveStore();

        renderPlansManager();
        renderDashboard();
        renderNotesSection();
        renderWeekendExamSection();
        renderCheckinSection();
        switchTab('tab-today');
    });

    // ۸. تب «خلاصه، نکات مهم و آزمون آخر هفته»
    function getActiveStudyContext() {
        const activePlan = getActivePlan();
        if (activePlan && Array.isArray(activePlan.subjects) && activePlan.subjects.length > 0) {
            return {
                planName: activePlan.name,
                modeLabel: (activePlan.assessment && activePlan.assessment.planModeLabel) || 'عادی',
                subjects: activePlan.subjects,
                selectedChapters: activePlan.selectedChapters || {},
            };
        }
        return {
            planName: 'درس‌های انتخاب‌شده فعلی',
            modeLabel: 'پیش‌نمایش',
            subjects: getSelectedSubjects(),
            selectedChapters: selectedChaptersMap,
        };
    }

    function showStudySubTab(which) {
        const notesCard = document.getElementById('notes-card');
        const examCard = document.getElementById('weekend-exam-card');
        const notesBtn = document.getElementById('subtab-notes-btn');
        const examBtn = document.getElementById('subtab-exam-btn');
        const showNotes = which === 'notes';

        notesCard.style.display = showNotes ? 'block' : 'none';
        examCard.style.display = showNotes ? 'none' : 'block';
        notesBtn.className = 'btn btn-sm ' + (showNotes ? 'btn-primary' : 'btn-outline');
        examBtn.className = 'btn btn-sm ' + (showNotes ? 'btn-outline' : 'btn-primary');
    }

    document.getElementById('subtab-notes-btn').addEventListener('click', () => showStudySubTab('notes'));
    document.getElementById('subtab-exam-btn').addEventListener('click', () => showStudySubTab('exam'));

    function renderNotesSection() {
        const container = document.getElementById('notes-content');
        const scopeLabel = document.getElementById('notes-scope-label');
        if (!container || !NOTES) return;

        const ctx = getActiveStudyContext();
        const materials = NOTES.getStudyMaterials(ctx.subjects, ctx.selectedChapters);
        if (scopeLabel) {
            scopeLabel.textContent = `بر اساس: ${ctx.planName} (${materials.length} درس انتخاب‌شده)`;
        }

        if (materials.length === 0) {
            container.innerHTML = '<div class="notice-box notice-warn">هنوز درسی انتخاب نشده! یه سر برو تب «ساخت برنامه و فصل‌ها» و درس‌هاتو بردار.</div>';
            return;
        }

        container.innerHTML = materials
            .map(({ subject, chapters }) => {
                const chHtml = chapters
                    .map((ch) => {
                        const defsHtml = (ch.definitions || [])
                            .map((d) => `<div class="study-def-item"><strong>${esc(d.term)}:</strong> ${esc(d.meaning)}</div>`)
                            .join('');
                        const tipsHtml = (ch.examTips || [])
                            .map((t) => `<li>${esc(t)}</li>`)
                            .join('');

                        return `
                            <article class="study-chapter-card">
                                <h4>${esc(ch.title)}</h4>
                                <p style="margin:0 0 8px; color:var(--muted); font-size:0.86rem;">${esc(ch.summary)}</p>
                                <div class="study-box">
                                    <h5>تعریف‌های مهم</h5>
                                    ${defsHtml}
                                </div>
                                <div class="study-box tips">
                                    <h5>نکات امتحانی و تستی</h5>
                                    <ul>${tipsHtml}</ul>
                                </div>
                            </article>
                        `;
                    })
                    .join('');

                return `
                    <div style="margin-bottom:18px;">
                        <h3 style="margin:0 0 10px; font-size:1.05rem; color:var(--accent-link);">${esc(subject.name)}</h3>
                        ${chHtml}
                    </div>
                `;
            })
            .join('');
    }

    // دانلود آنلاین صفحه HTML تک‌صفحه‌ای خوش‌طرح برای تعریف‌ها و نکات
    document.getElementById('download-notes-html-btn').addEventListener('click', () => {
        const noticeEl = document.getElementById('notes-online-notice');
        if (navigator.onLine === false) {
            noticeEl.innerHTML =
                '<div class="notice-box notice-warn">دانلود فایل جزوه تعریف‌ها و نکات فقط وقتی آنلاینی فعاله! لطفاً به اینترنت وصل شو و دوباره امتحان کن.</div>';
            return;
        }
        const ctx = getActiveStudyContext();
        const materials = NOTES.getStudyMaterials(ctx.subjects, ctx.selectedChapters);
        if (materials.length === 0) {
            noticeEl.innerHTML = '<div class="notice-box notice-warn">اول چند تا درس و فصل انتخاب کن!</div>';
            return;
        }
        noticeEl.innerHTML = '<div class="notice-box notice-ok">جزوه تک‌صفحه‌ای خوش‌طرح تعریف‌ها و نکات آماده و دانلود شد!</div>';

        const html = NOTES.buildStandaloneNotesHtml(materials, ctx);
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'rhythm-definitions-notes.html';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    });

    // خروجی PDF تعریف‌ها و نکات (فقط در حالت آنلاین)
    document.getElementById('print-notes-pdf-btn').addEventListener('click', () => {
        const noticeEl = document.getElementById('notes-online-notice');
        if (navigator.onLine === false) {
            noticeEl.innerHTML =
                '<div class="notice-box notice-warn">خروجی PDF تعریف‌ها و نکات فقط در حالت آنلاین فعاله؛ وقتی اینترنت وصل شد همین دکمه رو بزن.</div>';
            return;
        }
        noticeEl.innerHTML = '';
        showStudySubTab('notes');
        document.body.classList.add('print-notes-mode');
        const cleanup = () => document.body.classList.remove('print-notes-mode');
        window.addEventListener('afterprint', cleanup, { once: true });
        window.print();
        setTimeout(cleanup, 1500);
    });

    // بخش آزمون آخر هفته (فراتر از خلاصه و نکات)
    function renderWeekendExamSection() {
        const activePlan = getActivePlan();
        const resultEl = document.getElementById('weekend-exam-result');
        const bodyEl = document.getElementById('weekend-exam-body');
        const emptyEl = document.getElementById('weekend-exam-empty');

        activeWeekendExam = null;
        bodyEl.style.display = 'none';
        emptyEl.style.display = 'block';

        if (activePlan && activePlan.weekendExamResult) {
            renderWeekendExamResult(activePlan.weekendExamResult);
        } else {
            resultEl.innerHTML = '';
        }
    }

    function renderWeekendExamResult(res) {
        const resultEl = document.getElementById('weekend-exam-result');
        const detailsHtml = (res.itemResults || [])
            .map(
                (item, idx) => `
                <div class="exam-review-item ${item.isCorrect ? 'ok' : 'bad'}">
                    <strong>${idx + 1}. (${esc(item.subjectName)} · ${esc(item.kind)}) — ${item.isCorrect ? 'درست زدی ✓' : 'نیاز به مرور'}</strong>
                    <div style="margin:4px 0;">${esc(item.question)}</div>
                    <div style="font-size:0.82rem; color:var(--muted);">پاسخ درست: <strong>${esc(item.options[item.correctIndex])}</strong></div>
                    <div style="font-size:0.82rem; margin-top:4px;">${esc(item.explanation)}</div>
                </div>
            `
            )
            .join('');

        resultEl.innerHTML = `
            <div class="notice-box ${res.percent >= 50 ? 'notice-ok' : 'notice-warn'}">
                <strong>نتیجه آزمون آخر هفته: ${res.correctCount} از ${res.totalCount} (${res.percent}٪)</strong>
                <p style="margin:6px 0 0;">${esc(res.feedback)}</p>
            </div>
            ${detailsHtml}
        `;
    }

    document.getElementById('start-weekend-exam-btn').addEventListener('click', () => {
        if (!NOTES) return;
        const ctx = getActiveStudyContext();
        activeWeekendExam = NOTES.generateWeekendExam(ctx.subjects, ctx.selectedChapters);

        const qContainer = document.getElementById('weekend-exam-questions');
        qContainer.innerHTML = activeWeekendExam.questions
            .map(
                (q, idx) => `
                <div class="quiz-question">
                    <h4>
                        ${idx + 1}.
                        <span class="pill pill-info" style="margin-left:4px;">${esc(q.kind)}</span>
                        (${esc(q.subjectName)}) ${esc(q.question)}
                    </h4>
                    <div class="quiz-options">
                        ${q.options
                            .map(
                                (opt, oIdx) => `
                                <label class="quiz-opt">
                                    <input type="radio" name="we_${esc(q.id)}" value="${oIdx}">
                                    <span>${esc(opt)}</span>
                                </label>
                            `
                            )
                            .join('')}
                    </div>
                </div>
            `
            )
            .join('');

        document.getElementById('weekend-exam-empty').style.display = 'none';
        document.getElementById('weekend-exam-body').style.display = 'block';
        document.getElementById('weekend-exam-result').innerHTML = '';
    });

    document.getElementById('submit-weekend-exam-btn').addEventListener('click', () => {
        if (!activeWeekendExam || !NOTES) return;
        const answers = {};
        activeWeekendExam.questions.forEach((q) => {
            const checked = document.querySelector(`input[name="we_${CSS.escape(q.id)}"]:checked`);
            answers[q.id] = checked ? Number(checked.value) : -1;
        });

        const graded = NOTES.evaluateWeekendExam(activeWeekendExam, answers);
        const activePlan = getActivePlan();
        if (activePlan) {
            activePlan.weekendExamResult = graded;
            saveStore();
        }
        document.getElementById('weekend-exam-body').style.display = 'none';
        renderWeekendExamResult(graded);
    });

    // ۹. بازچینی پایان هفته در تب ۵
    function renderCheckinSection() {
        const activePlan = getActivePlan();
        const emptyNote = document.getElementById('checkin-empty-note');
        const formWrap = document.getElementById('checkin-form-wrap');
        const listEl = document.getElementById('checkin-courses-list');

        if (!activePlan || !activePlan.assessment || !Array.isArray(activePlan.assessment.subjectSummaries)) {
            emptyNote.style.display = 'block';
            formWrap.style.display = 'none';
            return;
        }

        emptyNote.style.display = 'none';
        formWrap.style.display = 'block';

        listEl.innerHTML = activePlan.assessment.subjectSummaries
            .map(
                (s) => `
                <div class="checkin-course-item" data-subject-name="${esc(s.name)}">
                    <div>
                        <strong>${esc(s.name)}</strong>
                        <span class="pill" style="margin-right:6px;">سطح الان: ${esc(s.level)}</span>
                    </div>
                    <select class="checkin-status-select">
                        <option value="مطابق برنامه">خوب و طبق برنامه پیش رفتم</option>
                        <option value="کمی عقب ماندم">یه کم عقب افتادم (هفته بعد سبک‌تر بشه)</option>
                        <option value="خیلی عقب ماندم">خیلی عقب افتادم (نیاز به جبران و پایه)</option>
                        <option value="جلوتر از برنامه">عالی بودم، حتی جلوترم!</option>
                    </select>
                </div>
            `
            )
            .join('');
    }

    function applyCheckinReplan(action) {
        const activePlan = getActivePlan();
        if (!activePlan || !activePlan.assessment || !activePlan.weeklyPlan) return;
        const feedbacks = {};
        document.querySelectorAll('#checkin-courses-list .checkin-course-item').forEach((row) => {
            feedbacks[row.dataset.subjectName] = row.querySelector('.checkin-status-select').value;
        });
        const note = document.getElementById('checkin-feedback-input').value.trim();

        const updated = AI.replanWeekFromCheckin({
            assessment: activePlan.assessment,
            weeklyPlan: activePlan.weeklyPlan,
            courseFeedbacks: feedbacks,
            feedbackNote: note,
            action,
            selectedChapters: activePlan.selectedChapters || {},
        });

        activePlan.assessment = updated.assessment;
        activePlan.weeklyPlan = updated.weeklyPlan;
        activePlan.lastRolloverMessage = updated.assessment.guidance;
        saveStore();

        renderPlansManager();
        renderDashboard();
        renderCheckinSection();

        document.getElementById('checkin-notice').innerHTML =
            `<div class="notice-box notice-ok">حله! برنامه هفته ${updated.weeklyPlan.weekNumber} تو پلن «${esc(activePlan.name)}» آماده شد.</div>`;
        switchTab('tab-today');
    }

    document.getElementById('checkin-next-week-btn').addEventListener('click', () => applyCheckinReplan('next_week'));
    document.getElementById('checkin-replan-btn').addEventListener('click', () => applyCheckinReplan('replan_current'));

    // ۱۰. پشتیبان‌گیری JSON (چندپلنی و سازگار با نسخه قبلی) + پاک‌سازی محلی
    function showBackupNotice(msg, isOk = true) {
        const el = document.getElementById('backup-notice');
        el.innerHTML = `<div class="notice-box ${isOk ? 'notice-ok' : 'notice-warn'}">${esc(msg)}</div>`;
    }

    document.getElementById('export-backup-btn').addEventListener('click', () => {
        const activePlan = getActivePlan();
        if (!store.plans || store.plans.length === 0) {
            showBackupNotice('فعلاً پلن و برنامه‌ای ساخته نشده که ازش پشتیبان بگیری؛ اول یه برنامه بساز!', false);
            return;
        }
        const payload = {
            app: 'rhythm_system_static',
            version: 2,
            exportedAt: new Date().toISOString(),
            theme: window.StudyTheme ? window.StudyTheme.get() : 'dark',
            plansStore: store,
            appState: activePlan,
        };
        const dateTag = new Date().toISOString().slice(0, 10);
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `rhythm-backup-${dateTag}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showBackupNotice('فایل پشتیبان کل پلن‌ها و برنامه‌هات دانلود شد! حتی اگه آدرس سایت عوض بشه با همین فایل همه‌چی برمی‌گرده.', true);
    });

    document.getElementById('import-backup-btn').addEventListener('click', () => {
        document.getElementById('import-backup-file').click();
    });

    function sanitizePlanRecord(candidate, fallbackIdx = 0) {
        if (!candidate || !candidate.weeklyPlan || !Array.isArray(candidate.weeklyPlan.days) || !candidate.assessment) {
            return null;
        }
        const sanitizedDays = candidate.weeklyPlan.days.map((d, idx) => ({
            key: String(d.key || 'day_' + idx),
            dayName: String(d.dayName || 'روز ' + (idx + 1)),
            isCatchupDay: Boolean(d.isCatchupDay),
            tasks: Array.isArray(d.tasks)
                ? d.tasks.map((t, tIdx) => ({
                    id: String(t.id || 'imp_' + idx + '_' + tIdx),
                    subject: String(t.subject || 'درس'),
                    chapterTitle: t.chapterTitle ? String(t.chapterTitle) : '',
                    level: String(t.level || 'متوسط'),
                    title: String(t.title || 'مطالعه'),
                    durationMinutes: Math.max(10, Math.min(240, Number(t.durationMinutes) || 45)),
                    type: String(t.type || 'study'),
                    completed: Boolean(t.completed),
                    rolledFrom: t.rolledFrom ? String(t.rolledFrom) : null,
                }))
                : [],
        }));

        return {
            id: String(candidate.id || createPlanId() + '_' + fallbackIdx),
            name: String(candidate.name || `پلن بازیابی‌شده ${fallbackIdx + 1}`),
            mode: String(candidate.mode || (candidate.assessment && candidate.assessment.planMode) || 'normal'),
            track: String(candidate.track || 'konkur_tajrobi'),
            subjects: Array.isArray(candidate.subjects) ? candidate.subjects : [],
            selectedChapters: candidate.selectedChapters && typeof candidate.selectedChapters === 'object' ? candidate.selectedChapters : {},
            assessment: candidate.assessment,
            weeklyPlan: {
                createdAt: String(candidate.weeklyPlan.createdAt || new Date().toISOString()),
                weekNumber: Math.max(1, Number(candidate.weeklyPlan.weekNumber) || 1),
                currentDayIndex: Math.max(0, Math.min(Math.max(0, sanitizedDays.length - 1), Number(candidate.weeklyPlan.currentDayIndex) || 0)),
                days: sanitizedDays,
            },
            lastRolloverMessage: 'فایل پشتیبان با موفقیت برگشت! همه کارها، فصل‌ها و تیک‌هات سر جاشون هستن.',
            weekendExamResult: candidate.weekendExamResult || null,
        };
    }

    document.getElementById('import-backup-file').addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!file) return;

        try {
            const text = await file.text();
            const parsed = JSON.parse(text);

            let importedPlans = [];
            let nextActiveId = null;

            if (parsed && parsed.plansStore && Array.isArray(parsed.plansStore.plans)) {
                importedPlans = parsed.plansStore.plans.map((p, idx) => sanitizePlanRecord(p, idx)).filter(Boolean);
                nextActiveId = parsed.plansStore.activePlanId || null;
            } else {
                const candidate = parsed && parsed.appState ? parsed.appState : parsed;
                const cleanOne = sanitizePlanRecord(candidate, 0);
                if (cleanOne) {
                    importedPlans = [cleanOne];
                    nextActiveId = cleanOne.id;
                }
            }

            if (importedPlans.length === 0) {
                showBackupNotice('این فایل شبیه پشتیبان معتبر سیستم ریتم نیست!', false);
                return;
            }

            store = {
                activePlanId: importedPlans.some((p) => p.id === nextActiveId) ? nextActiveId : importedPlans[0].id,
                plans: importedPlans,
            };
            saveStore();

            if (parsed && (parsed.theme === 'light' || parsed.theme === 'dark') && window.StudyTheme) {
                window.StudyTheme.set(parsed.theme);
            }

            syncQuizSelectorsFromActivePlan();
            renderPlansManager();
            renderDashboard();
            renderNotesSection();
            renderWeekendExamSection();
            renderCheckinSection();
            showBackupNotice(`${importedPlans.length} پلن مطالعه با موفقیت از فایل پشتیبان بازیابی شد!`, true);
            switchTab('tab-today');
        } catch (err) {
            showBackupNotice('نتونستیم این فایل رو بخونیم؛ مطمئن شو فایل JSON سالم انتخاب کرده باشی.', false);
        }
    });

    document.getElementById('reset-local-btn').addEventListener('click', () => {
        document.getElementById('reset-confirm-row').style.display = 'block';
    });

    document.getElementById('confirm-reset-no-btn').addEventListener('click', () => {
        document.getElementById('reset-confirm-row').style.display = 'none';
    });

    document.getElementById('confirm-reset-yes-btn').addEventListener('click', () => {
        store = { activePlanId: null, plans: [] };
        saveStore();
        document.getElementById('reset-confirm-row').style.display = 'none';
        renderPlansManager();
        renderDashboard();
        renderNotesSection();
        renderWeekendExamSection();
        renderCheckinSection();
        showBackupNotice('همه پلن‌ها و داده‌های ذخیره‌شده تو این مرورگر پاک شدن. هر وقت خواستی یه برنامه جدید بساز!', true);
    });

    // ۱۱. بخش دسترسی رایگان (BILLING_ENABLED = false)
    function renderSubscriptionSection() {
        const billingEnabled = typeof SUB.isBillingEnabled === 'function' ? SUB.isBillingEnabled() : false;
        const tabSubBtn = document.getElementById('tab-btn-sub');
        const subTitleEl = document.getElementById('sub-title');
        const subSubtitleEl = document.getElementById('sub-subtitle');
        const gridEl = document.getElementById('sub-plans-grid');

        if (!billingEnabled) {
            if (tabSubBtn) tabSubBtn.textContent = 'پشتیبان و پشتیبانی';
            if (subTitleEl) subTitleEl.textContent = COPY.subscription.sectionTitle;
            if (subSubtitleEl) subSubtitleEl.textContent = COPY.subscription.sectionSubtitle;
            document.getElementById('sub-status-text').textContent = COPY.subscription.statusFreeText;
            document.getElementById('sub-deactivate-btn').style.display = 'none';
            gridEl.style.display = 'none';
            return;
        }

        const st = SUB.getState();
        const isSub = SUB.isSubscribed();
        gridEl.style.display = '';
        document.getElementById('sub-status-text').textContent = isSub
            ? `${COPY.subscription.statusActivePrefix} ${st.planName}`
            : COPY.subscription.statusFreeText;
        document.getElementById('sub-deactivate-btn').style.display = isSub ? 'inline-flex' : 'none';
    }

    document.getElementById('dash-unlock-demo-btn').addEventListener('click', () => {
        SUB.activateLocalPlan('weekly');
        renderSubscriptionSection();
        renderDashboard();
    });

    document.getElementById('sub-deactivate-btn').addEventListener('click', () => {
        SUB.activateLocalPlan('free');
        renderSubscriptionSection();
        renderDashboard();
    });

    // ۱۲. لینک‌های مستقیم چت شخصی تلگرام (نسخه وب و اپ) و روبیکا
    function extractHandle(rawValue) {
        const val = String(rawValue || '').trim();
        if (/^https?:\/\//i.test(val)) {
            const parts = val.replace(/\/+$/, '').split('/');
            return String(parts[parts.length - 1] || '').replace(/^@+/, '');
        }
        return val.replace(/^@+/, '');
    }

    function buildDirectChatUrl(baseDomain, rawValue) {
        const val = String(rawValue || '').trim();
        if (/^https?:\/\//i.test(val)) {
            return val;
        }
        return `https://${baseDomain}/${encodeURIComponent(extractHandle(val))}`;
    }

    function buildTelegramWebUrl(rawValue) {
        return `https://web.telegram.org/k/#@${encodeURIComponent(extractHandle(rawValue))}`;
    }

    function hydrateFeedbackLinks() {
        const cfg = window.FEEDBACK_CONFIG || {};
        const tgWebUrl = buildTelegramWebUrl(cfg.telegramUsername);
        const tgAppUrl = buildDirectChatUrl('t.me', cfg.telegramUsername);
        const rubikaUrl = buildDirectChatUrl('rubika.ir', cfg.rubikaUsername);

        ['direct-telegram-link', 'footer-telegram-link'].forEach((id) => {
            const el = document.getElementById(id);
            if (el) el.href = tgWebUrl;
        });
        const tgAppEl = document.getElementById('direct-telegram-app-link');
        if (tgAppEl) tgAppEl.href = tgAppUrl;

        ['direct-rubika-link', 'footer-rubika-link'].forEach((id) => {
            const el = document.getElementById(id);
            if (el) el.href = rubikaUrl;
        });

        const hintEl = document.getElementById('direct-handles-hint');
        if (hintEl) {
            const tgHandle = extractHandle(cfg.telegramUsername);
            const rbHandle = extractHandle(cfg.rubikaUsername);
            hintEl.textContent = `آیدی مستقیم پشتیبانی — تلگرام: @${tgHandle} | روبیکا: @${rbHandle} (در نسخه وب روبیکا می‌تونی همین آیدی رو جستجو کنی)`;
        }
    }

    // ۱۳. ثبت PWA (Service Worker و دکمه نصب برنامه در هدر و صفحه اول)
    function initPWA() {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('./sw.js').catch(() => {});
        }
        const INSTALL_MARK_KEY = 'rhythm_pwa_installed';
        const topBtn = document.getElementById('top-install-btn');
        const heroInstallBtn = document.getElementById('hero-install-btn');
        const backupInstallBtn = document.getElementById('pwa-install-btn');
        const installBtns = document.querySelectorAll('[data-install-trigger]');
        const guideBox = document.getElementById('top-install-guide');

        function isAppInstalled() {
            let marked = false;
            try {
                marked = localStorage.getItem(INSTALL_MARK_KEY) === '1';
            } catch (e) {}
            return (
                window.matchMedia('(display-mode: standalone)').matches ||
                window.navigator.standalone === true ||
                marked
            );
        }

        function applyInstallUIState() {
            const installed = isAppInstalled();
            if (topBtn) {
                topBtn.style.display = 'inline-flex';
                topBtn.classList.toggle('installed', installed);
                topBtn.textContent = installed ? '✓ نصب‌شده' : 'نصب برنامه';
            }
            if (heroInstallBtn) {
                heroInstallBtn.style.display = installed ? 'none' : 'inline-flex';
            }
            if (backupInstallBtn) {
                backupInstallBtn.style.display = 'inline-flex';
                backupInstallBtn.textContent = installed ? '✓ برنامه نصب‌شده است' : 'نصب برنامه (PWA)';
            }
        }

        function showInstallGuide(customText) {
            if (!guideBox) return;
            switchTab('tab-intro');
            const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent || '');
            const guideHtml = customText
                ? `<span>${esc(customText)}</span>`
                : isIOS
                  ? `<span>تو آیفون و آیپد، دکمه <strong>Share</strong> (مربع با فلش بالا) رو بزن و گزینه <strong>Add to Home Screen</strong> رو انتخاب کن تا برنامه مستقیم رو گوشیت نصب بشه.</span>`
                  : `<span>از منوی مرورگر (آیکون سه‌نقطه بالا یا پایین) گزینه <strong>Add to Home Screen / نصب برنامه</strong> رو بزن تا آیکون برنامه روی گوشی یا دسکتاپ اضافه بشه.</span>`;

            guideBox.innerHTML = `
                <div class="install-guide-head">
                    <strong>📲 راهنمای نصب سریع برنامه</strong>
                    <button type="button" class="btn btn-outline btn-sm" id="close-install-guide-btn" style="padding:3px 9px; font-size:0.76rem;">بستن</button>
                </div>
                ${guideHtml}
            `;
            guideBox.style.display = 'block';
            const closeBtn = document.getElementById('close-install-guide-btn');
            if (closeBtn) {
                closeBtn.addEventListener('click', () => {
                    guideBox.style.display = 'none';
                });
            }
        }

        applyInstallUIState();

        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredInstallPrompt = e;
            applyInstallUIState();
        });

        window.addEventListener('appinstalled', () => {
            deferredInstallPrompt = null;
            try {
                localStorage.setItem(INSTALL_MARK_KEY, '1');
            } catch (e) {}
            applyInstallUIState();
            showInstallGuide('عالی! برنامه با موفقیت نصب شد و الان می‌تونی از آیکون روی گوشی یا دسکتاپ بازش کنی.');
        });

        installBtns.forEach((btn) => {
            btn.addEventListener('click', async () => {
                if (isAppInstalled()) {
                    showInstallGuide('برنامه از قبل روی دستگاهت نصبه و راحت می‌تونی از آیکون صفحه اصلی بازش کنی.');
                    return;
                }
                if (deferredInstallPrompt) {
                    deferredInstallPrompt.prompt();
                    try {
                        const choice = await deferredInstallPrompt.userChoice;
                        if (choice && choice.outcome === 'accepted') {
                            deferredInstallPrompt = null;
                            try {
                                localStorage.setItem(INSTALL_MARK_KEY, '1');
                            } catch (e) {}
                            applyInstallUIState();
                            return;
                        }
                    } catch (e) {}
                    deferredInstallPrompt = null;
                    return;
                }
                showInstallGuide('');
            });
        });
    }

    // راه‌اندازی اولیه
    hydrateCopy();
    hydrateFeedbackLinks();
    updateNetworkPill();
    initPWA();

    const trackSelectEl = document.getElementById('track-select');
    resetSubjectsForTrack(trackSelectEl.value);
    syncQuizSelectorsFromActivePlan();
    trackSelectEl.addEventListener('change', () => resetSubjectsForTrack(trackSelectEl.value));

    renderPlansManager();
    renderSubscriptionSection();
    renderNotesSection();
    renderWeekendExamSection();
    renderCheckinSection();
    renderDashboard();
})();
