/**
 * لایه هوشمند برنامه‌ریزی سمت کاربر (AIService — حالت آفلاین رایگان بدون نیاز به سرور یا کلید)
 */
window.AIService = (function () {
    const CONFIG = {
        mode: 'mock',
    };

    const PLAN_MODES = {
        normal: {
            id: 'normal',
            label: 'پلن عادی (متعادل)',
            shortDesc: 'ریتم متعادل و پایدار برای کل هفته',
            hourFactor: 1.0,
            blockDelta: 0,
        },
        intensive: {
            id: 'intensive',
            label: 'پلن فشرده (جمع‌بندی)',
            shortDesc: 'پارت‌های طولانی‌تر و تست زمان‌دار بیشتر',
            hourFactor: 1.25,
            blockDelta: 15,
        },
        exam: {
            id: 'exam',
            label: 'پلن امتحانات (شب‌امتحان)',
            shortDesc: 'تمرکز روی تعریف‌های مهم، نکات و حل نمونه‌سوال',
            hourFactor: 1.15,
            blockDelta: 0,
        },
        busy: {
            id: 'busy',
            label: 'پلن کم‌وقت (روزهای شلوغ)',
            shortDesc: 'پارت‌های کوتاه و سبک روی فصل‌های اصلی تا عقب نمونی',
            hourFactor: 0.65,
            blockDelta: -15,
        },
    };

    const SUBJECTS_BY_TRACK = {
        konkur_tajrobi: [
            { id: 'biology', name: 'زیست‌شناسی', category: 'تخصصی' },
            { id: 'chemistry', name: 'شیمی', category: 'تخصصی' },
            { id: 'math', name: 'ریاضی و حسابان', category: 'تخصصی' },
            { id: 'physics', name: 'فیزیک', category: 'تخصصی' },
            { id: 'persian', name: 'ادبیات فارسی', category: 'عمومی' },
            { id: 'english', name: 'زبان انگلیسی', category: 'عمومی' },
        ],
        konkur_riazi: [
            { id: 'math', name: 'حسابان و ریاضی گسسته', category: 'تخصصی' },
            { id: 'physics', name: 'فیزیک', category: 'تخصصی' },
            { id: 'chemistry', name: 'شیمی', category: 'تخصصی' },
            { id: 'persian', name: 'ادبیات فارسی', category: 'عمومی' },
            { id: 'english', name: 'زبان انگلیسی', category: 'عمومی' },
        ],
        konkur_ensani: [
            { id: 'persian', name: 'ادبیات و فنون', category: 'تخصصی' },
            { id: 'arabic', name: 'عربی تخصصی', category: 'تخصصی' },
            { id: 'math', name: 'ریاضی و آمار', category: 'تخصصی' },
            { id: 'english', name: 'زبان انگلیسی', category: 'عمومی' },
        ],
        final_school: [
            { id: 'math', name: 'ریاضی دوازدهم', category: 'نهایی' },
            { id: 'physics', name: 'فیزیک دوازدهم', category: 'نهایی' },
            { id: 'chemistry', name: 'شیمی دوازدهم', category: 'نهایی' },
            { id: 'persian', name: 'ادبیات فارسی', category: 'نهایی' },
            { id: 'english', name: 'زبان انگلیسی', category: 'نهایی' },
            { id: 'arabic', name: 'عربی و دینی', category: 'نهایی' },
        ],
        university: [
            { id: 'uni_automata', name: 'نظریه زبان‌ها و ماشین‌ها', category: 'مهندسی کامپیوتر' },
            { id: 'uni_os', name: 'سیستم‌عامل', category: 'مهندسی کامپیوتر' },
            { id: 'uni_ds', name: 'ساختمان داده و الگوریتم', category: 'مهندسی کامپیوتر' },
            { id: 'uni_db', name: 'پایگاه داده', category: 'مهندسی کامپیوتر' },
            { id: 'uni_major', name: 'شبکه‌های کامپیوتری', category: 'مهندسی کامپیوتر' },
        ],
    };

    const QUESTION_BANK = {
        math: {
            question: 'تو درس ریاضی، وقتی یه مبحث تازه (مثل تابع یا مشتق) می‌خوای بخونی چطوری؟',
            options: [
                { text: 'پایه‌م یکم ضعیفه و تو حل مثال‌های ساده هم گیر می‌کنم.', score: 1 },
                { text: 'درسنامه رو می‌فهمم ولی سر تست‌های ترکیبی کُند می‌شم.', score: 2 },
                { text: 'مفاهیم رو خوب بلدم و دنبال تست سخت و زمان‌دارم.', score: 3 },
            ],
        },
        physics: {
            question: 'سر حل مسائل فیزیک بیشتر کجاش برات سخت‌تره؟',
            options: [
                { text: 'نمی‌دونم از کدوم فرمول شروع کنم و تبدیل واحدها گیجم می‌کنه.', score: 1 },
                { text: 'سوالای روتین رو حل می‌کنم ولی نموداری و مفهومی وقتمو می‌گیره.', score: 2 },
                { text: 'مسئله رو سریع تحلیل می‌کنم و اشتباهم بیشتر بی‌دقتیه.', score: 3 },
            ],
        },
        chemistry: {
            question: 'تو مسائل و حفظیات شیمی الان وضعیتت چطوره؟',
            options: [
                { text: 'هم تو محاسباتش کُندم و هم حفظیات زود یادم می‌ره.', score: 1 },
                { text: 'مفاهیم رو بلدم ولی محاسباتش وقتم رو می‌گیره.', score: 2 },
                { text: 'هم نکته کتاب رو بلدم هم تکنیک حلش رو خوب زدم.', score: 3 },
            ],
        },
        biology: {
            question: 'تو زیست‌شناسی وقتی تست می‌زنی خروجی‌ت چطوریه؟',
            options: [
                { text: 'متن کتاب رو می‌خونم ولی سر تست گزینه‌ها شبیه هم به نظر میان.', score: 1 },
                { text: 'کتاب رو دقیق می‌خونم و حدود نصف تست‌ها رو درست می‌زنم.', score: 2 },
                { text: 'نکات ترکیبی و شکل‌ها رو بلدم و درصدم خوبه.', score: 3 },
            ],
        },
        persian: {
            question: 'تو ادبیات فارسی (قرابت، آرایه و دستور) خودتو تو چه حدی می‌بینی؟',
            options: [
                { text: 'تو آرایه و دستور پایه نیاز به یادگیری از صفر دارم.', score: 1 },
                { text: 'قرابت و لغت خوبه ولی دستور و آرایه‌های سخت چالش دارن.', score: 2 },
                { text: 'اکثر بخش‌ها رو با مرور روتین خوب می‌زنم.', score: 3 },
            ],
        },
        english: {
            question: 'تو زبان انگلیسی (گرامر و درک مطلب) الان کجایی؟',
            options: [
                { text: 'لغتم کمه و خوندن متن برام خسته‌کننده می‌شه.', score: 1 },
                { text: 'متن رو تقریباً می‌فهمم ولی سر گرامر و کلوز خطا دارم.', score: 2 },
                { text: 'ساختار جمله و لغت‌ها رو خوب بلدم و مرور سریع می‌خوام.', score: 3 },
            ],
        },
        arabic: {
            question: 'تو ترجمه و قواعد عربی چقدر راحتی؟',
            options: [
                { text: 'قواعد پایه یادم رفته و باید از اول ببینم.', score: 1 },
                { text: 'ترجمه رو می‌زنم ولی قواعد ترکیبی وقتمو می‌گیره.', score: 2 },
                { text: 'قواعد رو مسلطم و فقط رو سرعت تست کار می‌کنم.', score: 3 },
            ],
        },
        uni_automata: {
            question: 'تو نظریه زبان‌ها و ماشین‌ها (اتوماتا و تورینگ) الان چطوری؟',
            options: [
                { text: 'هنوز DFA/NFA و عبارات منظم هم برام جا نیفتاده.', score: 1 },
                { text: 'گرامر و اتوماتا رو بلدم ولی لم تزریق و تورینگ هنوز سخته.', score: 2 },
                { text: 'مباحث اصلی رو بلدم و دنبال حل نمونه سوالام.', score: 3 },
            ],
        },
        uni_os: {
            question: 'تو درس سیستم‌عامل (فرآیندها، سمافور و حافظه) الان چه خبر؟',
            options: [
                { text: 'مباحث فرآیند و بن‌بست (Deadlock) رو هنوز باز نکردم.', score: 1 },
                { text: 'مفاهیم رو خوندم ولی تو مسائل صفحه‌بندی و زمان‌بندی گیر می‌کنم.', score: 2 },
                { text: 'تئوری و مسائلش رو خوب بلدم و مرور امتحانی می‌خوام.', score: 3 },
            ],
        },
        uni_ds: {
            question: 'تو ساختمان داده و الگوریتم (درخت، گراف و پیچیدگی) وضعیتت چطوره؟',
            options: [
                { text: 'تحلیل Big-O و توابع بازگشتی هنوز برام گنگه.', score: 1 },
                { text: 'پشته و درخت رو بلدم ولی الگوریتم‌های گراف تمرین می‌خوان.', score: 2 },
                { text: 'تحلیل پیچیدگی و درخت/گراف رو خوب جمع کردم.', score: 3 },
            ],
        },
        uni_db: {
            question: 'تو پایگاه داده (ER، SQL و نرمال‌سازی) در چه حدی هستی؟',
            options: [
                { text: 'هنوز طراحی ER و نرمال‌سازی 3NF/BCNF جا نیفتاده.', score: 1 },
                { text: 'طراحی رو بلدم ولی کوئری‌های SQL و جبر رابطه‌ای یکم کندم.', score: 2 },
                { text: 'هم طراحی هم کوئری و تراکنش‌ها رو خوب بلدم.', score: 3 },
            ],
        },
        uni_major: {
            question: 'تو این درس الان جزوه و تمرینات تو چه وضعیه؟',
            options: [
                { text: 'تقریباً از صفر باید شروع کنم و پیش‌نیازها رو هم مرور کنم.', score: 1 },
                { text: 'یه دور کلاس و جزوه رو دیدم ولی هنوز خوب تمرین حل نکردم.', score: 2 },
                { text: 'درس رو دنبال کردم و فقط برنامه منظم مرور و حل سوال می‌خوام.', score: 3 },
            ],
        },
    };

    const STAMINA_QUESTIONS = [
        {
            id: 'focus_stamina',
            subjectId: 'general',
            subjectName: 'عادت تمرکز',
            question: 'الان چند دقیقه می‌تونی بدون چک کردن گوشی پیوسته درس بخونی؟',
            options: [
                { text: 'کمتر از ۲۵ دقیقه؛ خیلی زود حواسم پرت یا خسته می‌شه.', score: 1 },
                { text: 'حدود ۴۵ تا ۶۰ دقیقه تمرکز خوب دارم بعد یه استراحت کوتاه می‌خوام.', score: 2 },
                { text: 'راحت ۷۵ تا ۹۰ دقیقه بدون وقفه می‌خونم.', score: 3 },
            ],
        },
        {
            id: 'consistency_habit',
            subjectId: 'general',
            subjectName: 'ثبات تو برنامه',
            question: 'وقتی یه روز از برنامه عقب می‌افتی معمولاً چیکار می‌کنی؟',
            options: [
                { text: 'کلاً بی‌حوصله می‌شم و کل اون هفته رو ول می‌کنم.', score: 1 },
                { text: 'سعی می‌کنم فرداش جبران کنم ولی همه‌چی قاطی می‌شه.', score: 2 },
                { text: 'اونایی که مونده رو مرتب می‌کنم و آروم ادامه می‌دم.', score: 3 },
            ],
        },
    ];

    const WEEK_DAYS = [
        { key: 'sat', name: 'شنبه', isCatchupDay: false },
        { key: 'sun', name: 'یکشنبه', isCatchupDay: false },
        { key: 'mon', name: 'دوشنبه', isCatchupDay: false },
        { key: 'tue', name: 'سه‌شنبه', isCatchupDay: false },
        { key: 'wed', name: 'چهارشنبه', isCatchupDay: false },
        { key: 'thu', name: 'پنج‌شنبه', isCatchupDay: true },
        { key: 'fri', name: 'جمعه', isCatchupDay: true },
    ];

    function getPlanModes() {
        return Object.values(PLAN_MODES);
    }

    function getSubjectsForTrack(track) {
        return (SUBJECTS_BY_TRACK[track] || SUBJECTS_BY_TRACK.konkur_tajrobi).slice();
    }

    function getMode() {
        return CONFIG.mode;
    }

    async function generateAssessmentQuiz({ track, subjects, selfHours }) {
        await sleep(160);

        const questions = [];
        subjects.forEach((subj, idx) => {
            const template = QUESTION_BANK[subj.id] || QUESTION_BANK.uni_major;
            questions.push({
                id: 'q_' + subj.id + '_' + idx,
                subjectId: subj.id,
                subjectName: subj.name,
                question: template.question,
                options: template.options,
            });
        });

        for (const stQ of STAMINA_QUESTIONS) {
            if (questions.length < 6) {
                questions.push(stQ);
            }
        }

        while (questions.length < Math.min(4, 2 + STAMINA_QUESTIONS.length)) {
            const fallback = STAMINA_QUESTIONS[questions.length % STAMINA_QUESTIONS.length];
            questions.push({ ...fallback, id: fallback.id + '_' + questions.length });
        }

        return {
            mode: 'mock',
            track,
            questions: questions.slice(0, 6),
        };
    }

    async function evaluateAssessmentAndBuildWeek({
        track,
        subjects,
        quiz,
        answers,
        selfHours,
        planMode = 'normal',
        selectedChapters = {},
        otherPlansDailyHours = 0,
    }) {
        await sleep(220);

        const modeMeta = PLAN_MODES[planMode] || PLAN_MODES.normal;
        let totalScore = 0;
        let maxScore = 0;
        let staminaScore = 0;
        let staminaCount = 0;
        const subjectScores = {};

        quiz.questions.forEach((q) => {
            const selectedIdx = Number(answers[q.id] ?? 0);
            const opt = q.options[selectedIdx] || q.options[0];
            const sc = Number(opt.score || 1);

            totalScore += sc;
            maxScore += 3;

            if (q.subjectId === 'general') {
                staminaScore += sc;
                staminaCount += 1;
            } else {
                subjectScores[q.subjectId] = sc;
            }
        });

        const avgScore = maxScore > 0 ? totalScore / (maxScore / 3) : 1.5;
        const overallLevel = scoreToLevel(avgScore);

        const requestedHours = Math.max(1.5, Math.min(12, Number(selfHours) || 4));
        const avgStamina = staminaCount > 0 ? staminaScore / staminaCount : avgScore;
        let capacityFactor = 0.85;
        if (avgStamina <= 1.4) capacityFactor = 0.7;
        else if (avgStamina >= 2.5) capacityFactor = 0.95;

        // هماهنگی ساعت بین چند پلن مختلف: در صورت وجود پلن‌های دیگر، سقف ترکیبی منطقی رعایت می‌شود
        const rawPlanHours = requestedHours * capacityFactor * modeMeta.hourFactor;
        const maxCombinedCap = 9.0;
        const coordinatedCap = otherPlansDailyHours > 0
            ? Math.max(1.5, Math.min(8.5, maxCombinedCap - Math.min(4.5, otherPlansDailyHours * 0.4)))
            : 8.5;

        const realisticDailyHours = roundHalf(Math.max(1.5, Math.min(coordinatedCap, rawPlanHours)));
        const baseBlock = avgStamina <= 1.4 ? 45 : avgStamina >= 2.5 ? 75 : 60;
        const blockMinutes = Math.max(30, Math.min(90, baseBlock + modeMeta.blockDelta));

        const subjectSummaries = subjects.map((subj) => {
            const sScore = subjectScores[subj.id] || Math.round(avgScore);
            const chosenChaps = Array.isArray(selectedChapters[subj.id]) ? selectedChapters[subj.id] : [];
            return {
                id: subj.id,
                name: subj.name,
                level: scoreToLevel(sScore),
                chaptersCount: chosenChaps.length,
            };
        });

        const days = buildBalancedSevenDays({
            subjectSummaries,
            realisticDailyHours,
            blockMinutes,
            weekNumber: 1,
            planMode: modeMeta.id,
            selectedChapters,
        });

        const assessment = {
            overallLevel,
            scorePercent: Math.round((totalScore / Math.max(1, maxScore)) * 100),
            realisticDailyHours,
            requestedHours,
            recommendedBlockMinutes: blockMinutes,
            planMode: modeMeta.id,
            planModeLabel: modeMeta.label,
            subjectSummaries,
            guidance: buildGuidanceText(overallLevel, realisticDailyHours, blockMinutes, modeMeta),
        };

        return {
            mode: 'mock',
            track,
            assessment,
            weeklyPlan: {
                createdAt: new Date().toISOString(),
                weekNumber: 1,
                currentDayIndex: 0,
                days,
            },
        };
    }

    /**
     * بازچینی پایان هفته یا سبک‌تر کردن همین هفته بر اساس بازخورد واقعی دانشجو و نوع پلن
     */
    function replanWeekFromCheckin({ assessment, weeklyPlan, courseFeedbacks, feedbackNote, action, selectedChapters = {} }) {
        const currentWeek = Math.max(1, Number((weeklyPlan && weeklyPlan.weekNumber) || 1));
        const nextWeek = action === 'next_week' ? currentWeek + 1 : currentWeek;
        const modeMeta = PLAN_MODES[assessment.planMode] || PLAN_MODES.normal;

        let behindCount = 0;
        let aheadCount = 0;

        const updatedSummaries = (assessment.subjectSummaries || []).map((subj) => {
            const st = courseFeedbacks[subj.name] || 'مطابق برنامه';
            let nextLevel = subj.level;
            if (st === 'خیلی عقب ماندم') {
                behindCount += 2;
                nextLevel = 'ضعیف';
            } else if (st === 'کمی عقب ماندم') {
                behindCount += 1;
                if (nextLevel === 'مسلط') nextLevel = 'متوسط';
            } else if (st === 'جلوتر از برنامه') {
                aheadCount += 1;
                if (nextLevel === 'ضعیف') nextLevel = 'متوسط';
                else if (nextLevel === 'متوسط') nextLevel = 'مسلط';
            }
            return { ...subj, level: nextLevel };
        });

        let hoursDelta = 0;
        if (behindCount >= 2) hoursDelta = -0.5;
        else if (aheadCount > behindCount && aheadCount >= 1) hoursDelta = 0.5;

        const nextHours = roundHalf(Math.max(1.5, Math.min(8.5, Number(assessment.realisticDailyHours || 3.5) + hoursDelta)));
        const blockMinutes = Number(assessment.recommendedBlockMinutes || 60);

        const days = buildBalancedSevenDays({
            subjectSummaries: updatedSummaries,
            realisticDailyHours: nextHours,
            blockMinutes,
            weekNumber: nextWeek,
            planMode: modeMeta.id,
            selectedChapters,
        });

        const noteSuffix = feedbackNote ? ` (یادداشت تو: «${feedbackNote}»)` : '';
        const guidance = behindCount > 0
            ? `برنامه هفته ${nextWeek} (${modeMeta.label}) یکم سبک‌تر و با مرور بیشتر چیده شد (${nextHours} ساعت در روز) تا راحت برسی جبران کنی.${noteSuffix}`
            : `دمت گرم! ریتم هفته ${nextWeek} (${modeMeta.label}) با ${nextHours} ساعت مطالعه مفید در روز متناسب با سرعت خوبت تنظیم شد.${noteSuffix}`;

        return {
            assessment: {
                ...assessment,
                realisticDailyHours: nextHours,
                subjectSummaries: updatedSummaries,
                guidance,
            },
            weeklyPlan: {
                createdAt: new Date().toISOString(),
                weekNumber: nextWeek,
                currentDayIndex: 0,
                days,
            },
        };
    }

    function scoreToLevel(score) {
        if (score <= 1.45) return 'ضعیف';
        if (score <= 2.35) return 'متوسط';
        return 'مسلط';
    }

    function roundHalf(num) {
        return Math.round(num * 2) / 2;
    }

    function buildGuidanceText(level, dailyHours, blockMinutes, modeMeta = PLAN_MODES.normal) {
        const modeTag = modeMeta ? `در حالت «${modeMeta.label}» ` : '';
        if (level === 'ضعیف') {
            return `${modeTag}با پارت‌های ${blockMinutes} دقیقه‌ای و روزی ${dailyHours} ساعت مفید شروع می‌کنیم؛ این هفته پایه‌ها رو آروم می‌بندیم و آخر هفته جا برای جبران هست.`;
        }
        if (level === 'متوسط') {
            return `${modeTag}یه ریتم متعادل با ${dailyHours} ساعت مطالعه مفید تو روز (پارت‌های ${blockMinutes} دقیقه‌ای)؛ هرچی هم جا موند با یه کلیک می‌ره فردا یا پنج‌شنبه.`;
        }
        return `${modeTag}ریتم عالی با روزی ${dailyHours} ساعت و پارت‌های ${blockMinutes} دقیقه‌ای؛ تمرکز این هفته رو تست زمان‌دار و تحلیل نکات مهمه.`;
    }

    function pickChapterHint(subj, slot, selectedChapters = {}) {
        if (!window.StudyNotesService) return '';
        const chaps = window.StudyNotesService.getChaptersForSubject(subj);
        if (!chaps || chaps.length === 0) return '';
        const chosenIds = Array.isArray(selectedChapters[subj.id]) && selectedChapters[subj.id].length > 0
            ? selectedChapters[subj.id]
            : chaps.map((c) => c.id);
        const filtered = chaps.filter((c) => chosenIds.includes(c.id));
        const pool = filtered.length > 0 ? filtered : chaps;
        return pool[slot % pool.length].title || '';
    }

    function buildBalancedSevenDays({ subjectSummaries, realisticDailyHours, blockMinutes, weekNumber = 1, planMode = 'normal', selectedChapters = {} }) {
        const dailyBudgetMinutes = Math.max(60, Math.round(realisticDailyHours * 60));
        let taskCounter = 1;
        let globalSlot = (weekNumber - 1);

        return WEEK_DAYS.map((dayMeta, dayIdx) => {
            const tasks = [];

            if (!dayMeta.isCatchupDay) {
                let usedMinutes = 0;
                let lastSubjectId = null;

                while (usedMinutes + 30 <= dailyBudgetMinutes) {
                    const remaining = dailyBudgetMinutes - usedMinutes;
                    const duration = remaining >= blockMinutes ? blockMinutes : remaining;

                    let pickedIdx = globalSlot % subjectSummaries.length;
                    if (subjectSummaries.length > 1 && subjectSummaries[pickedIdx].id === lastSubjectId) {
                        globalSlot++;
                        pickedIdx = globalSlot % subjectSummaries.length;
                    }
                    const picked = subjectSummaries[pickedIdx];
                    lastSubjectId = picked.id;
                    globalSlot++;

                    const chapTitle = pickChapterHint(picked, globalSlot, selectedChapters);
                    const taskInfo = buildTaskTemplate(picked, globalSlot, duration, weekNumber, planMode);
                    tasks.push({
                        id: 't_' + (taskCounter++),
                        subject: picked.name,
                        chapterTitle: chapTitle,
                        level: picked.level,
                        title: duration < blockMinutes
                            ? `مرور سریع نکات مهمِ ${picked.name} (${duration} دقیقه)`
                            : taskInfo.title,
                        durationMinutes: duration,
                        type: duration < blockMinutes ? 'review' : taskInfo.type,
                        completed: false,
                        rolledFrom: null,
                    });
                    usedMinutes += duration;
                }
            } else if (dayIdx === 5) {
                const firstSubj = subjectSummaries[0];
                const slotDur = Math.min(blockMinutes, Math.max(30, Math.floor(dailyBudgetMinutes / 2)));
                tasks.push({
                    id: 't_' + (taskCounter++),
                    subject: firstSubj.name,
                    chapterTitle: pickChapterHint(firstSubj, 0, selectedChapters),
                    level: firstSubj.level,
                    title: `مرور خلاصه‌های هفته ${weekNumber} + چند تا سوال دست‌گرمی`,
                    durationMinutes: slotDur,
                    type: 'review',
                    completed: false,
                    rolledFrom: null,
                });
                tasks.push({
                    id: 't_' + (taskCounter++),
                    subject: 'تایم جبرانی',
                    chapterTitle: '',
                    level: 'متعادل',
                    title: 'جمع کردن کارهای تیک‌نخورده و عقب‌افتاده روزهای قبل',
                    durationMinutes: slotDur,
                    type: 'catchup',
                    completed: false,
                    rolledFrom: null,
                });
            } else {
                const reviewSubj = subjectSummaries[subjectSummaries.length - 1];
                const revDur = Math.min(blockMinutes, Math.max(30, Math.round(dailyBudgetMinutes * 0.55)));
                tasks.push({
                    id: 't_' + (taskCounter++),
                    subject: reviewSubj.name,
                    chapterTitle: pickChapterHint(reviewSubj, 1, selectedChapters),
                    level: reviewSubj.level,
                    title: 'جمع‌بندی آخر هفته + زدن آزمون آخر هفته در تب «خلاصه و آزمون»',
                    durationMinutes: revDur,
                    type: 'review',
                    completed: false,
                    rolledFrom: null,
                });
                tasks.push({
                    id: 't_' + (taskCounter++),
                    subject: 'مرور سبک و استراحت',
                    chapterTitle: '',
                    level: 'سبک',
                    title: 'چک‌لیست آخر هفته و شارژ شدن برای هفته بعد',
                    durationMinutes: Math.max(30, Math.min(45, dailyBudgetMinutes - revDur)),
                    type: 'light',
                    completed: false,
                    rolledFrom: null,
                });
            }

            return {
                key: dayMeta.key,
                dayName: dayMeta.name,
                isCatchupDay: dayMeta.isCatchupDay,
                tasks,
            };
        });
    }

    function buildTaskTemplate(subj, slot, blockMinutes, weekNumber = 1, planMode = 'normal') {
        const wNote = weekNumber > 1 ? ` (هفته ${weekNumber})` : '';
        if (planMode === 'exam') {
            return slot % 2 === 0
                ? { title: `مرور تعریف‌ها و نکات امتحانیِ مهم${wNote} (${blockMinutes} دقیقه)`, type: 'review' }
                : { title: `حل نمونه‌سوال امتحانی و تشریحی${wNote}`, type: 'practice' };
        }
        if (planMode === 'busy') {
            return { title: `لقمه کوتاه و متمرکزِ نکته + تست سریع${wNote} (${blockMinutes} دقیقه)`, type: 'study' };
        }
        if (subj.level === 'ضعیف') {
            return slot % 2 === 0
                ? { title: `خوندن آروم و قدم‌به‌قدم درسنامه${wNote} (${blockMinutes} دقیقه)`, type: 'study' }
                : { title: `حل مثال‌های ساده و جا انداختن فرمول‌ها${wNote}`, type: 'practice' };
        }
        if (subj.level === 'متوسط') {
            return slot % 2 === 0
                ? { title: `مرور خلاصه‌نکات و زدن ۱۵ تا تست آموزشی بدون عجله${wNote}`, type: 'study' }
                : { title: `چک کردن تست‌های غلط و نکته برداشتن از مباحث پرتکرار${wNote}`, type: 'practice' };
        }
        return slot % 2 === 0
            ? { title: `تست‌زنی زمان‌دار (شبیه‌ساز امتحان) + مدیریت زمان${wNote}`, type: 'practice' }
            : { title: `مرور نکات ترکیبی و حل سوالای چالشی‌تر${wNote}`, type: 'review' };
    }

    function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    return {
        getMode,
        getPlanModes,
        getSubjectsForTrack,
        generateAssessmentQuiz,
        evaluateAssessmentAndBuildWeek,
        replanWeekFromCheckin,
    };
})();
