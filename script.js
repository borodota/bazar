// ==========================================================================
// VAPEBAZAR PREMIUM ENGINE 3.0 — FULL REWORK
// ==========================================================================

window.cart = [];
window.products = [];
window.currentPopupProduct = null;
window.selectedFlavorInPopup = null;
window.currentCategory = "Все";
window.currentDeliveryMethod = "pickup";
window.appliedPromo = null;
window.currentSort = "default";
window.currentFilter = null;
window.wishlist = [];
window._activeBrand = null;

const PROMO_CODES = {
    "BORO":       { discount: 0.10, label: "Скидка 10% 🎉" },
    "НОВИЧОК10":  { discount: 0.10, label: "Скидка 10% для новичка 🎁" },
};
const MIN_ORDER_AMOUNT = 500;
const DELIVERY_COST = 250;
const FREE_DELIVERY_THRESHOLD = 2000;
const FEATURED_IDS = ["pod_aegis_hero_5", "pod_xros_5_mini", "dis_lost_mary_30000", "liq_anarhia_v2_brand"];
const RELATED_PRODUCTS = {
    "pod_aegis_hero_5":    ["isp_geekvape_b", "liq_anarhia_v2_brand", "rba_base"],
    "pod_xros_5":          ["cart_xros_all", "liq_narcoz", "liq_inflave"],
    "pod_xros_5_mini":     ["cart_xros_all", "liq_oggo_premium", "liq_annima_love"],
    "pod_knight_aio":      ["isp_manto_015", "rba_base", "liq_anarhia_v2_brand"],
    "pod_pasito2_le":      ["cart_pasito2", "isp_smoant_k", "liq_inflave"],
    "dis_lost_mary_30000": ["liq_anarhia_v2_brand", "liq_narcoz"],
    "dis_mfu_40000":       ["liq_podonki", "liq_inflave"],
    "dis_rick_morty_25000":["liq_annima_love", "liq_oggo_premium"],
    "liq_anarhia_v2_brand":["pod_xros_5_mini", "cart_xros_all"],
    "liq_podonki":         ["pod_xros_5_mini", "cart_xros_all"],
    "liq_narcoz":          ["pod_xros_5", "cart_xros_all"],
    "liq_inflave":         ["pod_xros_5", "pod_pasito2_le"],
};

window.tg = (window.Telegram && window.Telegram.WebApp) ? window.Telegram.WebApp : null;

// ── ОТПРАВКА ЗАКАЗОВ ──
// tg.sendData() работает ТОЛЬКО если магазин открыт через кнопку клавиатуры
// в чате бота; при открытии через меню/профиль/ссылку данные молча теряются.
// Поэтому шлём через Bot API.
//
// ⚠️ БЕЗОПАСНОСТЬ: токен бота НЕЛЬЗЯ держать в этом файле — он раздаётся
// публично через GitHub Pages. Токен живёт в секретных переменных релея
// (api/relay.js, развёрнут на Vercel), сюда попадает только его адрес.
const RELAY_URL = "https://bazar-amber.vercel.app/api/relay";
// Токена здесь БОЛЬШЕ НЕТ и быть не должно: этот файл раздаётся публично через
// GitHub Pages, любой может открыть его и забрать токен — так и утёк прошлый.
// Заказы уходят либо через релей (RELAY_URL), либо через tg.sendData().
// Пустая строка, а не удалённая константа: на неё завязаны загрузка аватарок
// и диагностика — они сами отключаются, когда токена нет.
const BOT_API_TOKEN = "";
const ORDER_ADMIN_IDS = [6163521938, 5289357165];
const MANAGER_TG = "BORO_DOTA";
const BOT_USERNAME = "VapeBazar_bot";

// ── БОНУСНАЯ ПРОГРАММА ──
const BONUS_RATE = 0.05;        // базовый % (Бронза); реальный % зависит от уровня
const BONUS_MAX_REDEEM = 0.20;  // баллами можно оплатить не больше 20% заказа
const REFERRAL_REWARD = 200;    // баллов пригласившему — начисляет БОТ после 1-го оплаченного заказа друга
const REFERRAL_DISCOUNT = 0.05; // скидка приглашённому на первый заказ
const BONUS_KEY = "vapeBonus";
window.bonusApplied = false;    // списывает ли клиент баллы в текущем заказе

// ── ТЕМА ОФОРМЛЕНИЯ (акцентный цвет приложения) ──
const THEME_KEY = "vapeTheme";
const VALID_THEMES = ["green", "purple", "pink", "blue", "gold"];

// ── УРОВНИ КЛИЕНТА (по сумме всех покупок) ──
const SPENT_KEY = "vapeTotalSpent";
const LEVELS = [
    { key: "bronze",   name: "Бронза",   min: 0,     rate: 0.05, icon: "🥉", color: "#cd7f32" },
    { key: "silver",   name: "Серебро",  min: 5000,  rate: 0.07, icon: "🥈", color: "#c7cdd6" },
    { key: "gold",     name: "Золото",   min: 15000, rate: 0.10, icon: "🥇", color: "#ffd166" },
    { key: "platinum", name: "Платина",  min: 40000, rate: 0.12, icon: "💠", color: "#7df9ff" }
];

// ── ВРЕМЯ РАБОТЫ МАГАЗИНА ──
const SHOP_OPEN_HOUR = 10;   // открытие 10:00
const SHOP_CLOSE_HOUR = 22;  // закрытие 22:00

function escHtml(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function storedList(key) {
    try {
        const value = JSON.parse(localStorage.getItem(key) || "[]");
        return Array.isArray(value) ? value : [];
    } catch (_) { return []; }
}

function newOrderId() {
    const bytes = new Uint8Array(5);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

async function relayRequest(payload, timeout = 12000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
        const response = await fetch(RELAY_URL, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload), signal: controller.signal
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.description || "Сервис временно недоступен");
        return data;
    } finally { clearTimeout(timer); }
}

async function tgApiSend(chatId, text, replyMarkup) {
    // Безопасный путь: через релей (токен скрыт на сервере воркера)
    const doSend = RELAY_URL
        ? async (body) => {
            const payload = {
                initData: (window.tg && window.tg.initData) || "",
                chatId: body.chat_id,
                text: body.text,
            };
            if (body.parse_mode) payload.parse_mode = body.parse_mode;
            if (body.reply_markup) payload.reply_markup = body.reply_markup;
            return relayRequest(payload);
        }
        : async () => {
            // Без релея слать напрямую нечем — токен из этого файла убран
            // намеренно (он публичный). Ошибка осознанная и читаемая, чтобы
            // не выглядело «молча ничего не произошло».
            throw new Error(
                "Отправка не настроена: задай RELAY_URL в script.js " +
                "(релей лежит в api/relay.js, деплоится на Vercel с BOT_TOKEN в переменных окружения)"
            );
        };

    const body = { chat_id: chatId, text, parse_mode: "HTML" };
    if (replyMarkup) body.reply_markup = replyMarkup;

    let data = await doSend(body);

    // если HTML не распарсился — шлём без разметки
    if (!data.ok && /can't parse entities|can't find end|unsupported start tag/i.test(data.description || "")) {
        console.warn("tgApiSend HTML failed:", data.description, "— retrying plain");
        const plainBody = { chat_id: chatId, text: text.replace(/<[^>]+>/g, "") };
        if (replyMarkup) plainBody.reply_markup = replyMarkup;
        data = await doSend(plainBody);
    }

    if (!data.ok) throw new Error(data.description || "sendMessage failed");
    return data;
}

// Шлёт текст всем админам; resolve = доставлено хотя бы одному
function notifyAdmins(text, replyMarkup) {
    return Promise.allSettled(ORDER_ADMIN_IDS.map(id => tgApiSend(id, text, replyMarkup)))
        .then(results => {
            if (!results.some(r => r.status === "fulfilled")) {
                const errs = results.map(r => r.reason?.message || "unknown error").join(" | ");
                throw new Error(errs);
            }
        });
}

function tgCurrentUser() {
    try { return (window.tg && window.tg.initDataUnsafe && window.tg.initDataUnsafe.user) || null; } catch (e) { return null; }
}

// ── Хелпер: вибро-отклик ──
function haptic(type) {
    if (!window.tg || !window.tg.HapticFeedback) return;
    try {
        if (type === "light") window.tg.HapticFeedback.impactOccurred("light");
        else if (type === "medium") window.tg.HapticFeedback.impactOccurred("medium");
        else if (type === "success") window.tg.HapticFeedback.notificationOccurred("success");
        else if (type === "error") window.tg.HapticFeedback.notificationOccurred("error");
        else if (type === "select") window.tg.HapticFeedback.selectionChanged();
    } catch (e) {}
}

function catalogPrice(p) {
    return p.priceLabel || (p.price > 0 ? fmt(p.price) + " ₽" : "Цену уточняйте");
}

function catalogStock(p) {
    if (p.preOrder) return "Под заказ";
    if (p.availabilityPending) return "Наличие уточняется";
    if (p.inStock === false) return "Нет в наличии";
    return Number.isInteger(p.stock) ? "В наличии · " + p.stock + " шт." : "В наличии";
}

function fitsCatalogStock(p, flavor, extra) {
    if (!p || p.inStock === false || !(p.price > 0)) return false;
    if (p.stock == null) return true;
    if (window.getCartQty(p.id) + extra > p.stock) return false;
    if (!p.variantStock) return true;
    const count = window.cart.filter(i => i.id === p.id && i.flavor === flavor)
        .reduce((sum, i) => sum + i.quantity, 0);
    return count + extra <= p.variantStock[flavor];
}

function canAddCatalogItem(p, flavor) {
    if (fitsCatalogStock(p, flavor, 1)) return true;
    window.showToast("Проверьте цену и доступное количество в карточке");
    return false;
}

function fmt(n) { return n.toLocaleString("ru-RU"); }

// ── БОНУСЫ: localStorage как быстрый кэш + зеркало в Telegram CloudStorage ──
function bonusGet() {
    const v = parseInt(localStorage.getItem(BONUS_KEY) || "0", 10);
    return (isNaN(v) || v < 0) ? 0 : v;
}
function bonusSet(v) {
    v = Math.max(0, Math.round(v || 0));
    localStorage.setItem(BONUS_KEY, String(v));
    try {
        if (window.tg && window.tg.CloudStorage && window.tg.CloudStorage.setItem) {
            window.tg.CloudStorage.setItem(BONUS_KEY, String(v), function () {});
        }
    } catch (e) {}
    return v;
}
// При старте подтягиваем баланс из облака (синхрон между устройствами клиента)
function bonusSyncFromCloud(cb) {
    try {
        if (window.tg && window.tg.CloudStorage && window.tg.CloudStorage.getItem) {
            window.tg.CloudStorage.getItem(BONUS_KEY, function (err, val) {
                if (!err && val != null && val !== "") {
                    const cloud = parseInt(val, 10);
                    if (!isNaN(cloud) && cloud > bonusGet()) localStorage.setItem(BONUS_KEY, String(cloud));
                }
                if (cb) cb();
            });
            return;
        }
    } catch (e) {}
    if (cb) cb();
}

// ── УРОВНИ: сумма всех покупок ──
function spentGet() {
    const v = parseInt(localStorage.getItem(SPENT_KEY) || "0", 10);
    return (isNaN(v) || v < 0) ? 0 : v;
}
function spentAdd(amount) {
    const v = spentGet() + Math.max(0, Math.round(amount || 0));
    localStorage.setItem(SPENT_KEY, String(v));
    try {
        if (window.tg && window.tg.CloudStorage && window.tg.CloudStorage.setItem) {
            window.tg.CloudStorage.setItem(SPENT_KEY, String(v), function () {});
        }
    } catch (e) {}
    return v;
}
function spentSyncFromCloud(cb) {
    try {
        if (window.tg && window.tg.CloudStorage && window.tg.CloudStorage.getItem) {
            window.tg.CloudStorage.getItem(SPENT_KEY, function (err, val) {
                if (!err && val != null && val !== "") {
                    const cloud = parseInt(val, 10);
                    if (!isNaN(cloud) && cloud > spentGet()) localStorage.setItem(SPENT_KEY, String(cloud));
                }
                if (cb) cb();
            });
            return;
        }
    } catch (e) {}
    if (cb) cb();
}
// ── ТЕМА: localStorage как быстрый кэш + зеркало в Telegram CloudStorage ──
function themeGet() {
    const t = localStorage.getItem(THEME_KEY);
    return VALID_THEMES.includes(t) ? t : "purple";
}
// Применяет тему к интерфейсу (атрибут на <body> + подсветка выбранного свотча).
window.applyTheme = function (t) {
    if (!VALID_THEMES.includes(t)) t = "purple";
    document.body.dataset.theme = t;
    document.querySelectorAll(".theme-swatch").forEach(function (s) {
        s.classList.toggle("active", s.dataset.theme === t);
    });
    window.syncTelegramAppearance?.();
};
// Сохраняет выбор пользователя (вызывается по клику на свотч).
window.setTheme = function (t) {
    if (!VALID_THEMES.includes(t)) return;
    haptic("select");
    localStorage.setItem(THEME_KEY, t);
    try {
        if (window.tg && window.tg.CloudStorage && window.tg.CloudStorage.setItem) {
            window.tg.CloudStorage.setItem(THEME_KEY, t, function () {});
        }
    } catch (e) {}
    window.applyTheme(t);
    window.showToast("Тема обновлена 🎨");
};
// При старте подтягиваем тему из облака (синхрон между устройствами клиента).
function themeSyncFromCloud(cb) {
    try {
        if (window.tg && window.tg.CloudStorage && window.tg.CloudStorage.getItem) {
            window.tg.CloudStorage.getItem(THEME_KEY, function (err, val) {
                if (!err && VALID_THEMES.includes(val)) {
                    localStorage.setItem(THEME_KEY, val);
                    window.applyTheme(val);
                }
                if (cb) cb();
            });
            return;
        }
    } catch (e) {}
    if (cb) cb();
}

function currentLevel() {
    const s = spentGet();
    let lvl = LEVELS[0];
    for (const l of LEVELS) if (s >= l.min) lvl = l;
    return lvl;
}
function nextLevel() {
    const s = spentGet();
    return LEVELS.find(l => l.min > s) || null;
}
function bonusRate() { return currentLevel().rate; }

// ── СНАПШОТЫ ЦЕН ДЛЯ ИЗБРАННОГО (уведомление о снижении) ──
function wishPricesGet() {
    try { return JSON.parse(localStorage.getItem("vapeWishPrices") || "{}"); } catch (e) { return {}; }
}
function wishPricesSet(m) { localStorage.setItem("vapeWishPrices", JSON.stringify(m)); }

// ── ИНИЦИАЛИЗАЦИЯ ──
window.initAccessibleControls = function () {
    const clickable = ".profile-card[onclick], .close-drawer-btn, .cart-bar, .product-card, .featured-card, .vpn-card, .theme-swatch, .cart-reminder-close, .cart-item-note-toggle";
    function enhance() {
        document.querySelectorAll(clickable).forEach(el => {
            if (el.tagName !== "BUTTON") { el.setAttribute("role", "button"); el.tabIndex = 0; }
            if (el.classList.contains("close-drawer-btn")) el.setAttribute("aria-label", "Закрыть окно");
            if (el.classList.contains("theme-swatch")) {
                const names = { green: "Зелёный", purple: "Фиолетовый", pink: "Розовый", blue: "Голубой", gold: "Золотой" };
                el.setAttribute("aria-label", names[el.dataset.theme] + " акцент");
            }
        });
        document.querySelectorAll(".wish-btn").forEach(el => el.setAttribute("aria-pressed", String(el.classList.contains("wished"))));
        document.querySelectorAll(".add-btn, .fc-add").forEach(el => el.setAttribute("aria-label", el.textContent.trim() || "Посмотреть товар"));
    }
    enhance();
    new MutationObserver(enhance).observe(document.body, { childList: true, subtree: true });
    document.addEventListener("keydown", event => {
        if ((event.key === "Enter" || event.key === " ") && event.target.matches(clickable) && event.target.tagName !== "BUTTON") {
            event.preventDefault(); event.target.click();
        }
    });
    const close = {
        productPopup: () => window.closeVapePopup(), cartPopup: () => window.cartBack(),
        referralPopup: () => window.closeReferral(), specialOrderPopup: () => window.closeSpecialOrder(),
        vpnStorePopup: () => window.closeVpnStore(), onboardingOverlay: () => window.closeOnboarding(),
        orderSuccessOverlay: () => window.closeOrderSuccess()
    };
    const layers = Array.from(document.querySelectorAll(".overlay, .onboarding-overlay, #orderSuccessOverlay"));
    const stack = [];
    function isOpen(el) { return el.id === "orderSuccessOverlay" ? el.style.display === "flex" : el.classList.contains("active") && el.style.display !== "none"; }
    function syncLayers() {
        let restoreFocus;
        layers.forEach(el => {
            const visible = isOpen(el);
            el.setAttribute("role", "dialog");
            el.setAttribute("aria-modal", "true");
            el.setAttribute("aria-label", el.querySelector(".drawer-title, .ob-title, .oso-title")?.textContent || "Окно магазина");
            const entry = stack.find(item => item.el === el);
            if (visible && !entry) {
                el.inert = false;
                stack.push({ el, previous: document.activeElement });
                const first = el.querySelector("button, input, [tabindex='0']");
                if (first) first.focus({ preventScroll: true });
            } else if (!visible && entry) {
                stack.splice(stack.indexOf(entry), 1);
                restoreFocus = entry.previous;
            }
        });
        const top = stack.at(-1)?.el;
        document.body.classList.toggle("has-open-dialog", !!top);
        layers.forEach(el => { el.inert = el !== top; el.setAttribute("aria-hidden", String(el !== top)); });
        document.querySelectorAll("#appHeader, .tab-section, .bottom-tabs, .cart-bar").forEach(el => { el.inert = !!top; });
        if (top && !top.contains(document.activeElement)) {
            top.querySelector("button, input, [tabindex='0']")?.focus({ preventScroll: true });
        } else if (!top && restoreFocus?.isConnected) {
            restoreFocus.focus({ preventScroll: true });
        }
    }
    const observer = new MutationObserver(syncLayers);
    layers.forEach(el => observer.observe(el, { attributes: true, attributeFilter: ["class", "style"] }));
    syncLayers();
    document.addEventListener("keydown", event => {
        const top = stack.at(-1)?.el;
        if (!top) return;
        if (event.key === "Escape" && close[top.id]) { event.preventDefault(); close[top.id](); }
        if (event.key !== "Tab") return;
        const focusable = Array.from(top.querySelectorAll("button, input, select, textarea, a[href], [tabindex='0']")).filter(el => !el.disabled && el.getClientRects().length);
        if (!focusable.length) { event.preventDefault(); return; }
        const first = focusable[0], last = focusable.at(-1);
        if (event.shiftKey && (document.activeElement === first || !top.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && (document.activeElement === last || !top.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    });
};

window.initVapeApp = function () {
    let raw = window.VAPE_PRODUCTS || window.products;
    if (typeof raw !== "undefined") {
        window.products = Array.isArray(raw) ? raw : Object.values(raw).filter(i => i && i.id);
        if (window.products.length > 0) {
            // показываем скелетон пока каталог не отрисован
            window.showSkeletons(6);
            window.renderCategories();
            window._renderBrandChips();
            window.renderFeatured();
            window.renderCombos();
            requestAnimationFrame(() => window.filterVapeProducts());
        }
    } else {
        window.showSkeletons(6);
        setTimeout(window.initVapeApp, 100);
    }
};

document.addEventListener("DOMContentLoaded", () => {
    // #4: Splash screen — hide after 1200ms, remove after fade
    var splash = document.getElementById("splashScreen");
    if (splash) setTimeout(function() { splash.classList.add("hidden"); setTimeout(function() { splash.remove(); }, 400); }, 240);

    // Тему применяем первым делом — чтобы не мигало дефолтным цветом
    window.applyTheme(themeGet());

    // Загрузка сохранённых данных
    window.cart = storedList("vapeCart").filter(i => i && typeof i.id === "string" && Number.isInteger(i.quantity) && i.quantity > 0 && Number.isFinite(i.price) && i.price >= 0);
    window.wishlist = storedList("vapeWishlist").filter(id => typeof id === "string");

    window.initVapeApp();
    window.updateCartCounters();
    window.initReferralCode();
    window.checkIncomingReferral();
    // сначала возрастной гейт, онбординг — только после подтверждения 18+
    if (window.ageVerified()) {
        window.checkOnboarding();
    } else {
        window.showAgeGate();
    }

    if (window.tg) {
        window.tg.ready();
        window.tg.expand();
        try { window.tg.disableVerticalSwipes && window.tg.disableVerticalSwipes(); } catch (e) {}
        const u = window.tg.initDataUnsafe && window.tg.initDataUnsafe.user;
        if (u) {
            if (u.username) {
                const f = document.getElementById("customerTelegram");
                if (f) f.value = "@" + u.username;
            }
        }
    }
    window.initTelegramLayout();
    window.setupProfile();
    bonusSyncFromCloud(() => window.updateBonusUI());
    spentSyncFromCloud(() => window.updateLevelUI());
    themeSyncFromCloud();
    window.renderShopStatus();
    setInterval(window.renderShopStatus, 60000);
    window.checkWishlistPriceDrops();
    window.checkAbandonedCart();
    window.switchTab("catalog");
    let scrollTicking = false;
    window.addEventListener("scroll", () => {
        if (scrollTicking) return;
        scrollTicking = true;
        requestAnimationFrame(() => {
            const h = document.getElementById("appHeader");
            if (h) {
                const shouldScroll = window.scrollY > 10;
                if (h._scrolled !== shouldScroll) {
                    h.classList.toggle("scrolled", shouldScroll);
                    h._scrolled = shouldScroll;
                }
            }
            scrollTicking = false;
        });
    }, { passive: true });
    // #6: кнопка "Наверх"
    window.addEventListener('scroll', function() {
        const btn = document.getElementById('scrollTopBtn');
        if (!btn) return;
        btn.style.display = window.scrollY > 350 ? 'flex' : 'none';
        btn.style.alignItems = 'center';
        btn.style.justifyContent = 'center';
    }, { passive: true });
    window.initSwipeToClose();
    window.initAccessibleControls();
});

// Telegram's stable viewport and safe areas also change after orientation / theme changes.
window.syncTelegramAppearance = function () {
    document.body.dataset.appearance = window.tg?.colorScheme === "light" ? "light" : "dark";
    const bg = getComputedStyle(document.body).getPropertyValue("--bg").trim();
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = bg;
    for (const method of ["setHeaderColor", "setBackgroundColor", "setBottomBarColor"]) {
        try { window.tg?.[method]?.(bg); } catch (_) { /* Older Telegram clients retain their default chrome. */ }
    }
};

window.initTelegramLayout = function () {
    window.syncTelegramAppearance();
    let maxHeight = window.innerHeight;
    const syncViewport = (event) => {
        if (event?.isStateStable === false) return;
        const tg = window.tg;
        const root = document.documentElement;
        for (const edge of ["top", "bottom", "left", "right"]) {
            root.style.setProperty(`--tg-safe-${edge}`, `${Math.max(0, tg?.safeAreaInset?.[edge] || 0)}px`);
            root.style.setProperty(`--tg-content-${edge}`, `${Math.max(0, tg?.contentSafeAreaInset?.[edge] || 0)}px`);
        }
        const visual = window.visualViewport;
        // Pin the footer to the stable viewport; use visualViewport only while typing.
        const editing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "");
        const stable = tg?.viewportStableHeight || window.innerHeight;
        const height = Math.min(stable, editing && visual ? visual.height : window.innerHeight);
        maxHeight = Math.max(maxHeight, stable, window.innerHeight);
        const keyboard = editing && maxHeight - height > 110;
        document.body.classList.toggle("keyboard-open", keyboard);
        root.style.setProperty("--app-height", `${Math.max(240, height)}px`);
    };
    syncViewport();
    window.addEventListener("resize", syncViewport, { passive: true });
    window.visualViewport?.addEventListener("resize", syncViewport, { passive: true });
    document.addEventListener("focusin", syncViewport);
    document.addEventListener("focusout", () => setTimeout(syncViewport, 120));
    try {
        window.tg?.onEvent?.("themeChanged", window.syncTelegramAppearance);
        for (const event of ["viewportChanged", "safeAreaChanged", "contentSafeAreaChanged"]) window.tg?.onEvent?.(event, syncViewport);
    } catch (_) {}
};

// ── 3D TILT НА КАРТОЧКАХ (оптимизирован: rAF + кеш rect) ──
window.initCardTilt = function () {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const TILT_SELECTOR = ".product-card, .featured-card";
    let activeCard = null;
    let activeRect = null;
    let pendingX = 0, pendingY = 0;
    let rafScheduled = false;

    function paint() {
        rafScheduled = false;
        if (!activeCard || !activeRect) return;
        const px = pendingX - activeRect.left;
        const py = pendingY - activeRect.top;
        const cx = activeRect.width / 2;
        const cy = activeRect.height / 2;
        const rx = ((py - cy) / cy) * -6;
        const ry = ((px - cx) / cx) * 6;
        activeCard.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) scale(0.98)`;
    }
    function schedule(x, y) {
        pendingX = x; pendingY = y;
        if (rafScheduled) return;
        rafScheduled = true;
        requestAnimationFrame(paint);
    }
    function reset() {
        if (!activeCard) return;
        const c = activeCard;
        c.style.transition = "transform 0.35s cubic-bezier(0.34,1.56,0.64,1)";
        c.style.transform = "";
        setTimeout(() => { c.style.transition = ""; c.style.willChange = ""; }, 360);
        activeCard = null; activeRect = null;
    }
    document.addEventListener("touchstart", e => {
        const card = e.target.closest(TILT_SELECTOR);
        if (!card) return;
        activeCard = card;
        activeRect = card.getBoundingClientRect();
        card.style.willChange = "transform";
        card.style.transition = "transform 0.10s ease-out";
        const t = e.touches[0];
        schedule(t.clientX, t.clientY);
    }, { passive: true });
    document.addEventListener("touchmove", e => {
        if (!activeCard) return;
        const t = e.touches[0];
        schedule(t.clientX, t.clientY);
    }, { passive: true });
    document.addEventListener("touchend", reset, { passive: true });
    document.addEventListener("touchcancel", reset, { passive: true });
};

// ── ТАБЫ ──
window.switchTab = function (target) {
    window._tabScroll = window._tabScroll || {};
    if (window._activeTab) window._tabScroll[window._activeTab] = window.scrollY;
    window._activeTab = target;
    document.querySelectorAll(".tab-section").forEach(s => {
        s.classList.toggle("active", s.dataset.tab === target);
    });
    document.querySelectorAll(".tab-btn").forEach(b => {
        b.classList.toggle("active", b.dataset.target === target);
        if (b.dataset.target === target) b.setAttribute("aria-current", "page");
        else b.removeAttribute("aria-current");
    });
    document.body.classList.remove("tab-active-catalog","tab-active-wishlist","tab-active-history","tab-active-profile");
    document.body.classList.add("tab-active-" + target);
    if (target === "wishlist") window.renderWishlistPage();
    if (target === "history") window.renderHistoryPage();
    if (target === "profile") { window.updateBonusUI(); window.updateLevelUI(); }
    window.scrollTo({ top: window._tabScroll[target] || 0, behavior: "instant" });
    window.hideBackButton();
    if (window.tg && window.tg.HapticFeedback) {
        try { window.tg.HapticFeedback.selectionChanged(); } catch(e) {}
    }
};

// ── ПРОФИЛЬ ──
// Палитра как в самом Telegram: цветной кружок с инициалами для тех,
// у кого нет фото (или фото скрыто приватностью). Цвет — детерминированно по id.
const AVATAR_GRADIENTS = [
    ["#ff916b", "#ff5e62"], // красно-оранжевый
    ["#ffd16b", "#ffa14a"], // оранжевый
    ["#9aa6ff", "#6a5cff"], // фиолетовый
    ["#9ee87f", "#54cb68"], // зелёный
    ["#5ce6d4", "#28b9c9"], // бирюзовый
    ["#74d6fd", "#2a9ef1"], // голубой
    ["#e6a4f5", "#d564ec"], // розовый
];
function _applyInitialsAvatar(avatarEl, fallbackEl, u) {
    const a = (u.first_name || "").trim().charAt(0);
    const b = (u.last_name || "").trim().charAt(0);
    const initials = ((a + b) || (u.username || "V").charAt(0)).toUpperCase();
    if (fallbackEl) {
        fallbackEl.innerText = initials;
        fallbackEl.style.color = "#ffffff";
        fallbackEl.style.display = "flex";
    }
    const g = AVATAR_GRADIENTS[Math.abs(Number(u.id) || 0) % AVATAR_GRADIENTS.length];
    if (avatarEl) avatarEl.style.background = "linear-gradient(135deg," + g[0] + " 0%," + g[1] + " 100%)";
}

window.setupProfile = function () {
    const u = (window.tg && window.tg.initDataUnsafe && window.tg.initDataUnsafe.user) || null;
    const nameEl = document.getElementById("profileName");
    const handleEl = document.getElementById("profileHandle");
    const fallbackEl = document.getElementById("profileAvatarFallback");
    const imgEl = document.getElementById("profileAvatarImg");
    const avatarEl = document.getElementById("profileAvatar");
    if (u) {
        const fullName = [u.first_name, u.last_name].filter(Boolean).join(" ") || "Пользователь";
        if (nameEl) nameEl.innerText = fullName;
        if (handleEl) handleEl.innerText = u.username ? "@" + u.username : "VAPEBAZAR Premium";

        // 1) Всегда сразу рисуем телеграм-стиль аватар (инициалы на цветном фоне).
        //    Так аватарка есть ВСЕГДА, даже если реальное фото недоступно.
        _applyInitialsAvatar(avatarEl, fallbackEl, u);

        // 2) Поверх пытаемся подгрузить настоящее фото профиля.
        //    Приоритет: photo_url → кэш → t.me CDN → relay → прямой Bot API
        const _avatarCacheKey = "vbAvatarUrl_" + u.id;
        const _avatarCached = localStorage.getItem(_avatarCacheKey);
        function _tryAvatarSrc(src) {
            if (!imgEl) return;
            _setAvatarImg(imgEl, src, fallbackEl, function () {
                localStorage.removeItem(_avatarCacheKey);
            });
        }
        if (u.photo_url && imgEl) {
            localStorage.setItem(_avatarCacheKey, u.photo_url);
            _tryAvatarSrc(u.photo_url);
        } else if (_avatarCached && imgEl) {
            _tryAvatarSrc(_avatarCached);
        } else if (u.username && imgEl) {
            // Публичный CDN Telegram по username — не нужен токен или relay
            const cdnUrl = "https://t.me/i/userpic/320/" + u.username + ".jpg";
            _setAvatarImg(imgEl, cdnUrl, fallbackEl, function () {
                // username CDN не сработал — пробуем прямой Bot API
                if (BOT_API_TOKEN && u.id) _loadAvatarDirect(u.id, imgEl, fallbackEl);
            });
        } else if (RELAY_URL && window.tg && window.tg.initData && imgEl) {
            fetch(RELAY_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ initData: window.tg.initData, action: "getAvatar" }),
            })
            .then(function (r) { return r.ok ? r.blob() : Promise.reject(); })
            .then(function (blob) { if (imgEl) _tryAvatarSrc(URL.createObjectURL(blob)); })
            .catch(function () {});
        } else if (BOT_API_TOKEN && u.id && imgEl) {
            _loadAvatarDirect(u.id, imgEl, fallbackEl);
        }
    } else {
        // Открыто не из Telegram — нейтральный аватар
        if (nameEl) nameEl.innerText = "Гость";
        if (handleEl) handleEl.innerText = "VAPEBAZAR Premium";
        if (fallbackEl) { fallbackEl.innerText = "V"; fallbackEl.style.display = "flex"; }
    }
    if (localStorage.getItem("vapeNewsletterSub") === "1") {
        const pSub = document.getElementById("profileNewsletterSub");
        if (pSub) pSub.innerText = "✓ Вы подписаны на акции";
    }
};

function _setAvatarImg(imgEl, src, fallbackEl, onError) {
    imgEl.onload = function () {
        imgEl.style.display = "block";
        if (fallbackEl) fallbackEl.style.display = "none";
    };
    imgEl.onerror = function () {
        if (onError) onError();
        /* оставляем телеграм-стиль аватар (инициалы) */
    };
    imgEl.src = src;
}

// Прямая загрузка аватара через Bot API (fallback, пока релей не настроен).
// getUserProfilePhotos → getFile → ссылка на файл в img.src.
async function _loadAvatarDirect(userId, imgEl, fallbackEl) {
    try {
        const base = "https://api.telegram.org/bot" + BOT_API_TOKEN;
        const photosResp = await fetch(base + "/getUserProfilePhotos?user_id=" + userId + "&limit=1");
        const photos = await photosResp.json();
        if (!photos.ok || !photos.result.total_count) return; // нет фото — остаётся буква
        const sizes = photos.result.photos[0];
        const chosen = sizes[Math.min(1, sizes.length - 1)]; // средний размер
        const fileResp = await fetch(base + "/getFile?file_id=" + encodeURIComponent(chosen.file_id));
        const file = await fileResp.json();
        if (!file.ok) return;
        const url = "https://api.telegram.org/file/bot" + BOT_API_TOKEN + "/" + file.result.file_path;
        _setAvatarImg(imgEl, url, fallbackEl);
    } catch (e) { /* сеть/приватность — остаётся fallback (буква) */ }
}

// Диагностика аватара — вызывается тапом по аватарке. Показывает, ПОЧЕМУ
// фото не подгрузилось: приватность, бот не видит юзера, CORS/сеть и т.д.
window.diagnoseAvatar = async function () {
    haptic("light");
    const u = tgCurrentUser();
    const lines = ["🔍 Диагностика аватара", ""];
    if (!u) {
        lines.push("Telegram-пользователь не определён.");
        lines.push("Открой магазин через кнопку бота, а не по прямой ссылке.");
        return _showDiag(lines);
    }
    lines.push("ID: " + u.id);
    lines.push("Имя: " + (u.first_name || "—"));
    lines.push("photo_url от Telegram: " + (u.photo_url ? "есть ✓" : "нет"));
    lines.push("RELAY_URL: " + (RELAY_URL ? "настроен ✓" : "пуст"));
    lines.push("BOT_API_TOKEN: " + (BOT_API_TOKEN ? "задан ✓" : "нет"));
    lines.push("");

    if (u.photo_url) {
        lines.push("✅ Фото должно показываться (photo_url есть).");
        lines.push("Если не видно — проверь интернет.");
        return _showDiag(lines);
    }
    if (!BOT_API_TOKEN && !RELAY_URL) {
        lines.push("⚠️ Нет ни релея, ни токена — фото взять неоткуда.");
        return _showDiag(lines);
    }
    try {
        const base = "https://api.telegram.org/bot" + BOT_API_TOKEN;
        const r = await fetch(base + "/getUserProfilePhotos?user_id=" + u.id + "&limit=1");
        const j = await r.json();
        if (!j.ok) {
            lines.push("❌ Bot API ответил ошибкой:");
            lines.push((j.error_code || "") + " " + (j.description || ""));
        } else if (!j.result.total_count) {
            lines.push("⚠️ total_count = 0 — у бота НЕТ доступа к фото.");
            lines.push("Причина обычно одна из:");
            lines.push("1) Настройки → Конфиденциальность → Фото профиля стоит ограничение. Поставь «Все».");
            lines.push("2) Ты не нажимал /start у бота. Открой бота и нажми Старт.");
        } else {
            lines.push("✅ Bot API видит фото (total_count=" + j.result.total_count + ").");
            lines.push("Код должен его показывать — перезагрузи приложение.");
        }
    } catch (e) {
        lines.push("❌ Запрос к api.telegram.org не прошёл:");
        lines.push(String(e.message || e));
        lines.push("");
        lines.push("Это CORS/сеть в WebView Telegram.");
        lines.push("Решение — поднять релей и вписать RELAY_URL.");
    }
    _showDiag(lines);
};
function _showDiag(lines) {
    const msg = lines.join("\n");
    try {
        if (window.tg && window.tg.showPopup) {
            window.tg.showPopup({ title: "Аватар", message: msg.slice(0, 480) });
            return;
        }
        if (window.tg && window.tg.showAlert) { window.tg.showAlert(msg); return; }
    } catch (e) {}
    alert(msg);
}

window.showOnboardingPromo = function () {
    if (window.tg && window.tg.HapticFeedback) { try { window.tg.HapticFeedback.impactOccurred("light"); } catch(e) {} }
    const overlay = document.getElementById("onboardingOverlay");
    if (overlay) overlay.classList.add("active");
};

// ── СПЕЦЗАКАЗ ──
window._prepayAccepted = false;
window.openSpecialOrder = function () {
    haptic("light");
    const u = window.tg && window.tg.initDataUnsafe && window.tg.initDataUnsafe.user;
    if (u && u.username) {
        const tg = document.getElementById("soTelegram");
        if (tg && !tg.value) tg.value = "@" + u.username;
    }
    document.getElementById("specialOrderPopup").classList.add("active");
    window.setupBackButton(window.closeSpecialOrder);
};
window.closeSpecialOrder = function () {
    const popup = document.getElementById("specialOrderPopup");
    popup.classList.remove("active");
    const drawer = popup.querySelector(".drawer");
    if (drawer) drawer.style.transform = "";
    window.hideBackButton();
};
window.toggleSpecialPrepay = function () {
    window._prepayAccepted = !window._prepayAccepted;
    const el = document.getElementById("prepayCheck");
    if (el) el.classList.toggle("checked", window._prepayAccepted);
    haptic("select");
};
window.submitSpecialOrder = function () {
    if (window._specialOrderInFlight) return; // защита от двойной заявки при быстром повторном тапе
    const name = (document.getElementById("soName").value || "").trim();
    const link = (document.getElementById("soLink").value || "").trim();
    const details = (document.getElementById("soDetails").value || "").trim();
    const qty = parseInt(document.getElementById("soQty").value || "1");
    const tgUser = (document.getElementById("soTelegram").value || "").trim();
    const phone = (document.getElementById("soPhone").value || "").trim();

    if (!name) { haptic("error"); window.showToast("Укажи название товара"); return; }
    if (!tgUser && !phone) { haptic("error"); window.showToast("Укажи Telegram или телефон"); return; }
    if (!window._prepayAccepted) { haptic("error"); window.showToast("Подтверди согласие на предоплату"); return; }

    haptic("success");
    const payload = {
        type: "special_order",
        product_name: name,
        link: link,
        details: details,
        quantity: qty,
        telegram: tgUser,
        phone: phone,
        prepay_accepted: true
    };
    const user = tgCurrentUser();
    const customerId = user ? user.id : "";
    const usernameText = (user && user.username) ? "@" + user.username : "Скрыт";

    const adminText =
        `📦 <b>СПЕЦЗАКАЗ ПОД ЗАКАЗ</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +
        `👤 <b>Клиент:</b> ${escHtml(usernameText)}\n` +
        `🆔 <b>ID:</b> <code>${customerId || "не определён"}</code>\n` +
        `📞 <b>Телефон:</b> <code>${escHtml(phone || "—")}</code>\n` +
        `💬 <b>Telegram:</b> ${escHtml(tgUser || usernameText)}\n\n` +
        `🏷️ <b>Товар:</b> ${escHtml(name)}\n` +
        `🎨 <b>Детали:</b> ${escHtml(details || "—")}\n` +
        `🔗 <b>Ссылка:</b> ${escHtml(link || "—")}\n` +
        `#️⃣ <b>Кол-во:</b> ${qty} шт.\n\n` +
        `⚠️ Клиент согласен на предоплату.`;
    const kbSo = customerId ? { inline_keyboard: [[{ text: "📞 Связаться", url: "tg://user?id=" + customerId }]] } : undefined;

    window._specialOrderInFlight = true;
    window.showToast("Отправляем заявку…");
    notifyAdmins(adminText, kbSo).then(() => {
        if (customerId) {
            tgApiSend(customerId,
                `✅ <b>Заявка на спецзаказ принята!</b>\n\n` +
                `Менеджер свяжется в течение 1–2 часов чтобы согласовать сумму предоплаты и сроки.\n\n` +
                `🧑‍💻 @${MANAGER_TG}`
            ).catch(() => {});
        }
        window.showToast("Заявка отправлена ✓");
        window._specialOrderInFlight = false;
        setTimeout(() => {
            window.closeSpecialOrder();
            document.getElementById("soName").value = "";
            document.getElementById("soLink").value = "";
            document.getElementById("soDetails").value = "";
            document.getElementById("soQty").value = "1";
            document.getElementById("soPhone").value = "";
            window._prepayAccepted = false;
            document.getElementById("prepayCheck").classList.remove("checked");
        }, 800);
    }).catch((err) => {
        window._specialOrderInFlight = false;
        haptic("error");
        console.error("Special order send error:", err);
        const msg = `Заявка не отправлена. Напишите @${MANAGER_TG} напрямую.`;
        if (window.tg && window.tg.showPopup) {
            window.tg.showPopup({ title: "Ошибка отправки", message: msg, buttons: [{ type: "ok" }] });
        } else {
            window.showToast("❌ " + msg, 5000);
        }
    });
};

// ── VPN-МАГАЗИН ──
window.VPN_TARIFFS = [
    { id: "trial", name: "Пробный",  days: 7,   price: 50 },
    { id: "month", name: "Месяц",    days: 30,  price: 150 },
    { id: "q",     name: "3 месяца", days: 90,  price: 400 },
    { id: "half",  name: "Полгода",  days: 180, price: 700 },
    { id: "year",  name: "Год",      days: 365, price: 1200 },
];

window.VPN_DEVICE_MULTIPLIERS = { 1: 1, 2: 1.5, 3: 2, 5: 3 }; // 5 = «семейный» пакет
window._vpnDevices = 1;

window.openVpnStore = function () {
    haptic("light");
    document.getElementById("vpnStorePopup").classList.add("active");
    window.setupBackButton(window.closeVpnStore);
    window.selectVpnDevices(1);
};
window.closeVpnStore = function () {
    const popup = document.getElementById("vpnStorePopup");
    if (popup) popup.classList.remove("active");
    window.hideBackButton();
};

window.vpnPriceFor = function (t, devices) {
    const mult = window.VPN_DEVICE_MULTIPLIERS[devices] || 1;
    return Math.round(t.price * mult);
};

window.selectVpnDevices = function (devices) {
    haptic("light");
    window._vpnDevices = devices;
    [1, 2, 3, 5].forEach(n => {
        const el = document.getElementById(`vpnDev${n}`);
        if (el) el.classList.toggle("active", devices === n);
    });
    window.VPN_TARIFFS.forEach(t => {
        const el = document.getElementById(`vpnPrice-${t.id}`);
        if (el) el.textContent = `${window.vpnPriceFor(t, devices)} ₽`;
    });
};

window.buyVpn = function (tariffId) {
    if (window._vpnBuyInFlight) return; // защита от двойного тапа
    const t = window.VPN_TARIFFS.find(x => x.id === tariffId);
    if (!t) return;

    // Заявку оформляет БОТ, а не эта страница: раньше Mini App слал её напрямую
    // в Bot API с токеном, зашитым в script.js. Токен раздавался публично через
    // GitHub Pages, и после его отзыва покупка перестала работать совсем.
    // Переход по deep-link надёжнее: не нужен ни токен, ни релей, и работает
    // при любом способе открытия приложения (кнопка, меню, прямая ссылка).
    window._vpnBuyInFlight = true;
    haptic("success");

    const link = `https://t.me/${BOT_USERNAME}?start=vpn_${encodeURIComponent(t.id)}_${window._vpnDevices}`;
    const reset = () => { window._vpnBuyInFlight = false; };

    if (window.tg && window.tg.openTelegramLink) {
        try {
            window.tg.openTelegramLink(link);
            setTimeout(reset, 1500);
            return;
        } catch (e) { /* ниже — обычное открытие ссылки */ }
    }
    try {
        window.open(link, "_blank");
    } catch (e) {
        window.showToast(`Напишите @${MANAGER_TG} — оформим VPN вручную`, 5000);
    }
    setTimeout(reset, 1500);
};

// Цветовая тема карточки по категории
function _catTheme(cat) {
    if (!cat) return "default";
    if (cat.includes("Apple") || cat.includes("iPhone") || cat.includes("MacBook") || cat.includes("AirPods") || cat.includes("Watch")) return "apple";
    if (cat.includes("Samsung")) return "samsung";
    if (cat.includes("Консол") || cat.includes("PlayStation") || cat.includes("Nintendo")) return "gaming";
    if (cat.includes("Под-систем") || cat.includes("Мод")) return "pod";
    if (cat.includes("Одноразк")) return "disposable";
    if (cat.includes("Жидкост")) return "liquid";
    if (cat.includes("Расходник") || cat.includes("Картридж") || cat.includes("Испаритель")) return "consumable";
    return "default";
}
function _catIcon(cat) {
    if (!cat) return null;
    if (cat.includes("Apple") || cat.includes("iPhone") || cat.includes("MacBook")) return "🍎";
    if (cat.includes("AirPods")) return "🎧";
    if (cat.includes("Watch")) return "⌚";
    if (cat.includes("Samsung")) return "📱";
    if (cat.includes("PlayStation")) return "🎮";
    if (cat.includes("Nintendo")) return "🕹";
    if (cat.includes("Консол")) return "🎮";
    if (cat.includes("Под-систем") || cat.includes("Мод")) return "⚡";
    if (cat.includes("Одноразк")) return "💨";
    if (cat.includes("Жидкост")) return "💧";
    if (cat.includes("Расходник") || cat.includes("Картридж") || cat.includes("Испаритель")) return "🔋";
    return null;
}

// Сгенерированные обложки заполняют карточки, у которых пока нет реального фото.
// Индивидуальная фотография из products.js всегда имеет приоритет.
function _categoryArtwork(category) {
    const theme = _catTheme(category);
    const files = {
        pod: "card-pod.webp",
        liquid: "card-liquid.webp",
        disposable: "card-disposable.webp",
        consumable: "card-accessories.webp",
        apple: "card-tech.webp",
        samsung: "card-tech.webp",
        gaming: "card-gaming.webp",
        default: "card-accessories.webp",
    };
    return "img/" + (files[theme] || files.default);
}

function _productImage(product) {
    return product && product.image ? "img/" + product.image : _categoryArtwork(product && product.category);
}

// ── КАТЕГОРИИ ──
window.renderCategories = function () {
    const container = document.getElementById("categories");
    if (!container) return;
    const cats = ["Все"];
    window.products.forEach(p => { if (p.category && !cats.includes(p.category)) cats.push(p.category); });
    container.innerHTML = "";
    cats.forEach(cat => {
        const btn = document.createElement("button");
        btn.className = `cat-btn ${cat === window.currentCategory ? "active" : ""}`;
        btn.type = "button";
        btn.setAttribute("aria-pressed", String(cat === window.currentCategory));
        btn.innerText = cat;
        btn.onclick = () => {
            haptic("select");
            window.currentCategory = cat;
            document.querySelectorAll(".cat-btn").forEach(b => { b.classList.remove("active"); b.setAttribute("aria-pressed", "false"); });
            btn.classList.add("active");
            btn.setAttribute("aria-pressed", "true");
            window.filterVapeProducts();
            btn.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
        };
        container.appendChild(btn);
    });
};

// ── ХИТЫ ──
window.renderFeatured = function () {
    const section = document.getElementById("featuredSection");
    const list = document.getElementById("featuredList");
    if (!section || !list) return;
    const featured = window.products.filter(p => FEATURED_IDS.includes(p.id) || p.isNew);
    if (featured.length === 0) return;
    section.style.display = "block";
    list.innerHTML = "";
    featured.slice(0, 8).forEach(p => {
        const card = document.createElement("div");
        card.className = "featured-card";
        card.dataset.catTheme = _catTheme(p.category);
        const imgSrc = _productImage(p);
        const artClass = p.image ? "" : " category-art";
        const fcLetter = p.name ? p.name.charAt(0).toUpperCase() : "V";
        const fcImg = imgSrc
            ? `<img src="${imgSrc}" class="${artClass}" alt="${escHtml(p.name)}" style="width:100%;height:100%;object-fit:${p.image ? "contain" : "cover"};padding:${p.image ? "7px" : "0"};" loading="lazy" decoding="async" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
               <div class="fc-placeholder" style="display:none;">${fcLetter}</div>`
            : `<div class="fc-placeholder">${fcLetter}</div>`;
        let badge = "";
        if (p.isNew) badge = '<div class="fc-badge new">New</div>';
        else if (p.tags && p.tags.some(t => t.includes("ХИТ") || t.includes("HOT"))) badge = '<div class="fc-badge hot">Хит</div>';
        card.innerHTML = `
            ${badge}
            <div class="fc-img">${fcImg}</div>
            <div class="fc-name">${p.name}</div>
            <div class="fc-footer">
                <div class="fc-price">${catalogPrice(p)}</div>
                <button class="fc-add"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></button>
            </div>`;
        card.onclick = () => { haptic("light"); window.handleCardClick(p.id); };
        const addBtn = card.querySelector(".fc-add");
        if (addBtn) {
            addBtn.onclick = (e) => {
                e.stopPropagation();
                haptic("light");
                window.handleCardClick(p.id);
            };
        }
        list.appendChild(card);
    });
};

// ── ВЫГОДНЫЕ НАБОРЫ (КОМБО) ──
window.renderCombos = function () {
    const section = document.getElementById("combosSection");
    const list = document.getElementById("combosList");
    if (!section || !list) return;
    const combos = window.VAPE_COMBOS || [];
    if (!combos.length) { section.style.display = "none"; return; }
    section.style.display = "block";
    list.innerHTML = "";
    combos.forEach(c => {
        const save = (c.oldPrice || 0) - c.price;
        const card = document.createElement("div");
        card.className = "combo-card";
        card.innerHTML = `
            <div class="combo-top">
                <span class="combo-emoji">${c.emoji || "🎁"}</span>
                ${save > 0 ? `<span class="combo-save">выгода ${fmt(save)} ₽</span>` : ""}
            </div>
            <div class="combo-name">${c.name}</div>
            <div class="combo-items">${(c.items || []).map(i => "• " + i).join("<br>")}</div>
            <div class="combo-footer">
                <div class="combo-prices">
                    ${c.oldPrice ? `<span class="combo-old">${fmt(c.oldPrice)} ₽</span>` : ""}
                    <span class="combo-price">${fmt(c.price)} ₽</span>
                </div>
                <button class="combo-add" onclick="window.addCombo('${c.id}')">В корзину</button>
            </div>`;
        list.appendChild(card);
    });
};

window.addCombo = function (comboId) {
    const c = (window.VAPE_COMBOS || []).find(x => x.id === comboId);
    if (!c) return;
    haptic("success");
    const existing = window.cart.find(i => i.id === c.id);
    if (existing) existing.quantity += 1;
    else window.cart.push({
        id: c.id,
        name: (c.emoji ? c.emoji + " " : "") + c.name,
        price: c.price,
        flavor: "Набор: " + (c.items || []).join(", "),
        quantity: 1
    });
    window.updateCartCounters();
    window.animateFlyToCart();
    window.showToast("Набор добавлен в корзину 🎁");
};

// ── СТАТУС МАГАЗИНА (открыто/закрыто по времени) ──
window.getShopStatus = function () {
    const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Magadan", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
    const open = h >= SHOP_OPEN_HOUR && h < SHOP_CLOSE_HOUR;
    return {
        open,
        text: open ? "Открыто" : "Закрыто",
        sub: open ? `до ${SHOP_CLOSE_HOUR}:00` : `с ${SHOP_OPEN_HOUR}:00`
    };
};
window.renderShopStatus = function () {
    const el = document.getElementById("shopStatus");
    if (!el) return;
    const s = window.getShopStatus();
    el.className = "shop-status " + (s.open ? "open" : "closed");
    el.innerHTML = `<span class="ss-dot" aria-hidden="true"></span><span class="ss-text">Магадан</span><span class="ss-sub">· ${s.open ? "до " + SHOP_CLOSE_HOUR + ":00" : "с " + SHOP_OPEN_HOUR + ":00"}</span>`;
    el.setAttribute("aria-label", `Магадан. ${s.text} ${s.sub}`);
};

// ── ДОЖИМ БРОШЕННОЙ КОРЗИНЫ ──
window.checkAbandonedCart = function () {
    const banner = document.getElementById("cartReminder");
    if (!banner) return;
    const ts = parseInt(localStorage.getItem("vapeCartTs") || "0", 10);
    // показываем, если корзина не пуста и заполнена больше 20 минут назад (значит уходил и вернулся)
    if (window.cart.length > 0 && ts && (Date.now() - ts > 20 * 60 * 1000)) {
        const { total } = window.calcOrderTotals();
        const qty = window.cart.reduce((s, i) => s + i.quantity, 0);
        const txt = document.getElementById("cartReminderText");
        if (txt) txt.innerHTML = `🛒 В корзине <b>${qty} ${window.plural(qty, "товар", "товара", "товаров")}</b> на <b>${fmt(total)} ₽</b> — заверши заказ!`;
        banner.style.display = "flex";
    }
};
window.dismissCartReminder = function () {
    const b = document.getElementById("cartReminder");
    if (b) b.style.display = "none";
};

// ── УВЕДОМЛЕНИЕ О СНИЖЕНИИ ЦЕНЫ В ИЗБРАННОМ ──
window.checkWishlistPriceDrops = function () {
    const snaps = wishPricesGet();
    let dropped = 0;
    (window.wishlist || []).forEach(id => {
        const p = window.products.find(x => x.id === id);
        if (p && p.price > 0 && snaps[id] != null && p.price < snaps[id]) dropped++;
    });
    if (dropped > 0) {
        setTimeout(() => window.showToast(`🔻 Цена снизилась на ${dropped} ${window.plural(dropped, "товаре", "товарах", "товарах")} из избранного!`, 4500), 1200);
        const wishTab = document.querySelector('.tab-btn[data-target="wishlist"]');
        if (wishTab && !wishTab.classList.contains("active")) wishTab.style.color = "var(--neon-green)";
    }
};

// ── СКЕЛЕТОН-КАРТОЧКИ ──
window.showSkeletons = function (count) {
    const grid = document.getElementById("products");
    if (!grid) return;
    grid.innerHTML = Array.from({ length: count }, () =>
        `<div class="skeleton-card">
            <div class="skeleton-box skeleton-img"></div>
            <div class="skeleton-box skeleton-line"></div>
            <div class="skeleton-box skeleton-line short"></div>
        </div>`
    ).join("");
};

// ── РЕНДЕР ТОВАРОВ — пагинация через IntersectionObserver ──
// Рисуем первые 20, остальные догружаем лениво при скролле.
const _RENDER_PAGE = 20;
let _renderList = [];
let _renderOffset = 0;
let _renderObserver = null;

function _buildProductCard(p, animIdx) {
    const card = document.createElement("div");
    const out = p.inStock === false;
    card.className = "product-card" + (out ? " out-of-stock" : "");
    card.dataset.productId = p.id;
    card.dataset.catTheme = _catTheme(p.category);
    const imgSrc = p.image ? `img/${p.image}` : "";
    const art = window.storeProductArt(p.category);
    const isWished = (window.wishlist || []).includes(p.id);
    const oldPriceHtml = p.oldPrice > p.price ? `<span class="product-old-price">${fmt(p.oldPrice)} ₽</span>` : "";
    let tags = "";
    if (out || Number.isInteger(p.stock)) tags += `<span class="tag ${out ? "tag-out" : ""}">${catalogStock(p)}</span>`;
    if (p.preOrder) tags += '<span class="tag tag-preorder">Под заказ</span>';
    if (!out && (p.isNew || (p.tags && p.tags.some(t => t.includes("NEW"))))) tags += '<span class="tag tag-new">Новинка</span>';
    if (p.oldPrice > p.price) tags += '<span class="tag tag-sale">Скидка</span>';
    if (!out && p.lowStock) tags += `<span class="tag tag-low">Осталось ${p.lowStock} шт.</span>`;
    card.innerHTML = `
        <div class="product-image-wrapper">
            <span class="card-category">${p.illustration ? "Иллюстрация" : escHtml(p.category || "Каталог")}</span>
            <button class="wish-btn${isWished ? " wished" : ""}" aria-label="В избранное" aria-pressed="${isWished}" onclick="event.stopPropagation();window.toggleWishlist('${p.id}')">♡</button>
            ${imgSrc ? `<img src="${escHtml(imgSrc).replace(/"/g, "&quot;")}" class="product-img" alt="${escHtml(p.name).replace(/"/g, "&quot;")}" loading="lazy" decoding="async" onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">` : ""}
            <div class="product-img-placeholder" style="${imgSrc ? "display:none;" : "display:flex;"}">${art}</div>
        </div>
        <div class="card-body">
            <div class="product-name">${escHtml(p.name)}</div>
            <div class="product-brand">${escHtml(p.brand || "")}</div>
            ${tags ? `<div class="product-tags">${tags}</div>` : ""}
            <div class="product-footer">
                <div class="product-price-wrap">${oldPriceHtml}<div class="product-price">${catalogPrice(p)}</div></div>
                <div class="card-action" id="action-${p.id}"></div>
            </div>
        </div>`;
    card.tabIndex = 0;
    card.setAttribute("aria-label", p.name);
    card.onclick = () => { haptic("light"); window.handleCardClick(p.id); };
    return card;
}

function _renderNextPage(grid, animate) {
    if (_renderObserver) { _renderObserver.disconnect(); _renderObserver = null; }
    // #4: показываем скелетоны перед первой страницей если грид пустой
    if (_renderOffset === 0 && grid.children.length === 0) {
        window.showSkeletons(6);
    }
    const page = _renderList.slice(_renderOffset, _renderOffset + _RENDER_PAGE);
    const frag = document.createDocumentFragment();
    page.forEach((p, i) => {
        const card = _buildProductCard(p, animate ? i : -1);
        frag.appendChild(card);
    });
    _renderOffset += page.length;
    // убираем старый sentinel перед вставкой новых карточек
    const sentinel = grid.querySelector(".products-sentinel");
    if (sentinel) grid.removeChild(sentinel);
    // #4: убираем скелетоны (они там если первая страница)
    if (_renderOffset <= _RENDER_PAGE) { grid.innerHTML = ""; }
    grid.appendChild(frag);
    // рендерим кнопки +/степперы (после того как карточки в DOM)
    page.forEach(p => window.renderCardAction(p));
    if (_renderOffset < _renderList.length) {
        // добавляем новый sentinel — когда появится в viewport, догрузим следующую страницу
        const next = document.createElement("div");
        next.className = "products-sentinel";
        next.style.cssText = "grid-column:1 / -1;height:1px;pointer-events:none;";
        grid.appendChild(next);
        _renderObserver = new IntersectionObserver(entries => {
            if (entries[0].isIntersecting) _renderNextPage(grid, false);
        }, { rootMargin: "300px" });
        _renderObserver.observe(next);
    } else {
        _appendProductsCTA(grid);
    }
}

function _appendProductsCTA(grid) {
    const cta = document.createElement("div");
    cta.className = "no-results-cta";
    cta.style.cssText = "grid-column:span 2;margin-top:10px;";
    cta.onclick = () => { haptic("light"); window.openSpecialOrder(); };
    cta.innerHTML = `
        <div class="nrc-icon">🔎</div>
        <div class="nrc-text">
            <div class="nrc-title">Не нашёл нужное?</div>
            <div class="nrc-sub">Напиши — найдём под заказ и предложим лучшую цену.</div>
        </div>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`;
    grid.appendChild(cta);
}

window.renderProducts = function (list) {
    const grid = document.getElementById("products");
    if (!grid) return;
    if (_renderObserver) { _renderObserver.disconnect(); _renderObserver = null; }
    grid.innerHTML = "";
    _renderList = list || [];
    _renderOffset = 0;
    if (_renderList.length === 0) {
        grid.innerHTML = `<div class="catalog-empty"><h2>Пока ничего не нашли</h2><p>Попробуйте другой запрос или сбросьте фильтры.</p><button class="empty-reset" onclick="window.clearCatalogFilters()">Показать все товары</button></div>`;
        _appendProductsCTA(grid);
        return;
    }
    _renderNextPage(grid, true);
};

// Кнопка + или степпер на карточке
window.renderCardAction = function (p) {
    const wrap = document.getElementById(`action-${p.id}`);
    if (!wrap) return;
    const qty = window.getCartQty(p.id);
    const hasFlavors = p.flavors && p.flavors.length > 0;

    if (p.availabilityPending || (p.inStock !== false && !p.price)) {
        wrap.innerHTML = '<button class="card-notify">Уточнить</button>';
        wrap.querySelector("button").onclick = e => { e.stopPropagation(); window.openSupport(); };
        return;
    }
    if (p.inStock === false) {
        wrap.innerHTML = '<button class="card-notify">Уведомить</button>';
        wrap.querySelector("button").onclick = e => { e.stopPropagation(); window.handleCardClick(p.id); };
        return;
    }

    if (qty === 0) {
        wrap.innerHTML = `<button class="add-btn" id="addbtn-${p.id}">+</button>`;
        wrap.querySelector(".add-btn").onclick = (e) => {
            e.stopPropagation();
            haptic("light");
            // Если у товара есть вкусы — открываем попап для выбора. Иначе сразу в корзину.
            if (hasFlavors) window.handleCardClick(p.id);
            else window.quickAdd(p.id);
        };
    } else {
        // Степпер показываем только для товаров без вкусов (иначе непонятно какой вкас менять)
        if (hasFlavors) {
            wrap.innerHTML = `<button class="add-btn has-items" aria-label="В корзине: ${qty}. Выбрать вариант">+</button>`;
            wrap.querySelector(".add-btn").onclick = (e) => { e.stopPropagation(); haptic("light"); window.handleCardClick(p.id); };
        } else {
            wrap.innerHTML = `
                <div class="card-stepper">
                    <button id="minus-${p.id}" aria-label="Уменьшить количество">−</button>
                    <span>${qty}</span>
                    <button id="plus-${p.id}" aria-label="Увеличить количество">+</button>
                </div>`;
            wrap.querySelector(`#minus-${p.id}`).onclick = (e) => { e.stopPropagation(); haptic("light"); window.quickChange(p.id, -1); };
            wrap.querySelector(`#plus-${p.id}`).onclick = (e) => { e.stopPropagation(); haptic("light"); window.quickChange(p.id, 1); };
        }
    }
};

// Быстрое добавление без вкусов
window.quickAdd = function (productId) {
    const p = window.products.find(p => p.id === productId);
    if (!canAddCatalogItem(p, "Стандарт")) return;
    const existing = window.cart.find(i => i.id === productId && i.flavor === "Стандарт");
    if (existing) existing.quantity += 1;
    else window.cart.push({ id: p.id, name: p.name, price: p.price, flavor: "Стандарт", quantity: 1 });
    window.updateCartCounters();
    window.renderCardAction(p);
    window.markCardInCart(productId);
    window.animateFlyToCart();
    window.showToast("Добавлено в корзину");
};

window.quickChange = function (productId, delta) {
    const item = window.cart.find(i => i.id === productId && i.flavor === "Стандарт");
    if (!item) return;
    if (delta > 0 && !canAddCatalogItem(window.products.find(p => p.id === productId), item.flavor)) return;
    item.quantity += delta;
    if (item.quantity <= 0) {
        window.cart = window.cart.filter(i => !(i.id === productId && i.flavor === "Стандарт"));
    }
    const p = window.products.find(p => p.id === productId);
    window.updateCartCounters();
    window.renderCardAction(p);
    window.markCardInCart(productId);
};

window.markCardInCart = function (productId) {
    const card = document.querySelector(`.product-card[data-product-id="${productId}"]`);
    if (card) card.classList.toggle("in-cart", window.getCartQty(productId) > 0);
};

window.getCartQty = function (productId) {
    return window.cart.filter(i => i.id === productId).reduce((s, i) => s + i.quantity, 0);
};

// ── ПОПАП ТОВАРА ──
window.handleCardClick = function (id) {
    const p = window.products.find(p => p.id === id);
    if (p) window.openVapePopup(p);
};

window.openVapePopup = function (product) {
    window.currentPopupProduct = product;
    window.selectedFlavorInPopup = null;
    const category = _catTheme(product.category);
    const variantLabel = ["pod", "apple", "samsung", "gaming"].includes(category) ? "Выберите цвет / модель" : ["liquid", "disposable"].includes(category) ? "Выберите вкус" : "Выберите вариант";
    const label = document.getElementById("popupVariantLabel");
    if (label) label.textContent = variantLabel;
    const selection = document.getElementById("popupSelection");
    if (selection) selection.textContent = "Не выбран";
    const artworkNote = document.getElementById("popupArtworkNote");
    if (artworkNote) artworkNote.hidden = !!product.image && !product.illustration;
    const availability = document.getElementById("popupAvailability");
    if (availability) {
        availability.textContent = catalogStock(product);
        availability.classList.toggle("unavailable", product.inStock === false || !!product.preOrder);
    }
    const addButton = document.getElementById("popupAddButton");
    if (addButton) addButton.textContent = product.flavors?.length ? "Выбрать вариант" : "В корзину";
    document.getElementById("popupName").innerText = product.name;
    document.getElementById("popupBrand").innerText = product.brand || "";
    const imgSrc = product.image ? "img/" + product.image : "";
    const letter = product.name ? product.name.charAt(0).toUpperCase() : "V";
    const img = document.getElementById("popupImg");
    img.alt = product.name;
    const ph = document.getElementById("popupPlaceholder");
    if (imgSrc) {
        img.src = imgSrc; img.classList.toggle("category-art", !product.image); img.style.display = "block"; ph.style.display = "none";
        img.onerror = () => { img.style.display = "none"; ph.style.display = "flex"; };
    } else { img.style.display = "none"; ph.style.display = "flex"; }
    ph.innerHTML = window.storeProductArt(product.category);
    // цветовая тема плейсхолдера в попапе
    const popupImgWrap = document.getElementById("popupImgWrapper");
    if (popupImgWrap) popupImgWrap.dataset.catTheme = _catTheme(product.category);
    document.getElementById("popupDesc").innerText = product.description || "Подробности уточнит менеджер.";
    document.getElementById("popupFooterPrice").innerText = `${catalogPrice(product)}`;
    const fc = document.getElementById("popupFlavors");
    const fb = document.getElementById("popupFlavorsBlock");
    fc.innerHTML = "";
    if (product.flavors && product.flavors.length > 0) {
        fb.style.display = "block";
        product.flavors.forEach(flavor => {
            const btn = document.createElement("button");
            btn.className = "flavor-badge";
            btn.type = "button";
            btn.setAttribute("aria-pressed", "false");
            const name = typeof flavor === "object" ? flavor.name : flavor;
            btn.innerText = product.variantStock ? name + " · " + product.variantStock[name] + " шт." : name;
            btn.onclick = () => { haptic("select"); window.selectVapeFlavor(name, btn); };
            fc.appendChild(btn);
        });
    } else { fb.style.display = "none"; }
    window.renderRelatedProducts(product.id);
    // #39: share button
    (function () {
        var existingShare = document.getElementById("popupShareBtn");
        if (existingShare) existingShare.remove();
        var scrollContent = document.querySelector("#productPopup .popup-scroll-content");
        if (!scrollContent) return;
        var btn = document.createElement("button");
        btn.id = "popupShareBtn";
        btn.className = "share-btn";
        btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg> Поделиться';
        var p = product;
        btn.onclick = function () {
            haptic("light");
            if (navigator.share) {
                navigator.share({ title: p.name, text: p.name + " — " + catalogPrice(p) + "\nVAPEBAZAR", url: "https://t.me/VapeBazar_bot/shop" }).catch(function () {});
            } else if (window.tg && window.tg.switchInlineQuery) {
                try { window.tg.switchInlineQuery(p.name + " " + catalogPrice(p)); } catch (e) {}
            } else if (window.tg && window.tg.showPopup) {
                try { window.tg.showPopup({ message: p.name + "\n" + catalogPrice(p) + "\nVAPEBAZAR — @VapeBazar_bot" }); } catch (e) {}
            }
        };
        scrollContent.appendChild(btn);
    })();
    window.updatePopupStockState(product);
    const scroll = document.querySelector("#productPopup .popup-scroll-content");
    if (scroll) scroll.scrollTop = 0;
    document.getElementById("productPopup").classList.add("active");
    window.setupBackButton(window.closeVapePopup);
};

window.selectVapeFlavor = function (name, el) {
    window.selectedFlavorInPopup = name;
    document.querySelectorAll(".flavor-badge").forEach(b => { b.classList.remove("active"); b.setAttribute("aria-pressed", "false"); });
    el.classList.add("active");
    el.setAttribute("aria-pressed", "true");
    const selection = document.getElementById("popupSelection");
    if (selection) selection.textContent = "Выбран";
    const addButton = document.getElementById("popupAddButton");
    if (addButton) addButton.textContent = "В корзину";
};

window.closeVapePopup = function () {
    const popup = document.getElementById("productPopup");
    popup.classList.remove("active");
    const drawer = popup.querySelector(".drawer");
    if (drawer) drawer.style.transform = "";
    window.hideBackButton();
};

window.addToCart = function () {
    if (!window.currentPopupProduct) return;
    const p = window.currentPopupProduct;
    if (p.inStock === false) { window.showToast("Ожидаем поступление товара"); return; }
    if (p.flavors && p.flavors.length > 0 && !window.selectedFlavorInPopup) {
        haptic("select");
        document.getElementById("popupFlavorsBlock")?.scrollIntoView({ behavior: "smooth", block: "center" });
        document.querySelector("#popupFlavors button")?.focus({ preventScroll: true });
        window.showToast("Выберите подходящий вариант");
        return;
    }
    const flavor = window.selectedFlavorInPopup || "Стандарт";
    if (!canAddCatalogItem(p, flavor)) return;
    const existing = window.cart.find(i => i.id === p.id && i.flavor === flavor);
    if (existing) existing.quantity += 1;
    else window.cart.push({ id: p.id, name: p.name, price: p.price, flavor, quantity: 1 });
    haptic("success");
    // #7: neon glow flash on the add-to-cart button
    const addBtn = document.querySelector(".popup-add-btn");
    if (addBtn) {
        addBtn.classList.add("btn-add-cart-flash");
        setTimeout(function() { addBtn.classList.remove("btn-add-cart-flash"); }, 600);
    }
    window.updateCartCounters();
    window.renderCardAction(p);
    window.markCardInCart(p.id);
    window.closeVapePopup();
    window.animateFlyToCart();
    window.showToast("Добавлено в корзину");
};

// ── ТОСТ + АНИМАЦИЯ ──
window.showToast = function (text, duration) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.innerText = text;
    t.classList.add("show");
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => t.classList.remove("show"), duration || 2000);
};
// тап по тосту — скрыть сразу
document.addEventListener("DOMContentLoaded", () => {
    const t = document.getElementById("toast");
    if (t) t.addEventListener("click", () => { clearTimeout(window._toastTimer); t.classList.remove("show"); });
});

window.animateFlyToCart = function () {
    const dot = document.getElementById("flyDot");
    const bar = document.getElementById("cartBar");
    if (!dot || !bar) return;
    const r = bar.getBoundingClientRect();
    const sx = window.innerWidth / 2, sy = window.innerHeight / 2;
    const ex = r.left + 40, ey = r.top + r.height / 2;
    dot.style.cssText = `left:${sx}px;top:${sy}px;opacity:1;transform:scale(1);transition:none;`;
    requestAnimationFrame(() => requestAnimationFrame(() => {
        dot.style.cssText = `left:${ex}px;top:${ey}px;opacity:0;transform:scale(0.3);transition:all 0.55s cubic-bezier(0.4,0,0.2,1);`;
    }));
};

window.updateCartCounters = function () {
    const qty = window.cart.reduce((s, i) => s + i.quantity, 0);
    const el = document.getElementById("cartCount");
    if (el) { el.innerText = qty; el.classList.toggle("show", qty > 0); }
    const { total } = window.calcOrderTotals();
    const bt = document.getElementById("cartBarTotal");
    if (bt) bt.innerText = `${fmt(total)} ₽`;
    const sub = document.getElementById("cartBarSub");
    if (sub) sub.innerText = qty > 0 ? `${qty} ${window.plural(qty, "товар", "товара", "товаров")}` : "Пусто";
    const bar = document.getElementById("cartBar");
    if (bar) bar.classList.toggle("hidden", qty === 0);
    document.body?.classList.toggle("has-cart", qty > 0);
    try { localStorage.setItem("vapeCart", JSON.stringify(window.cart)); } catch(e) {}
    // отметка времени для «дожима» брошенной корзины
    try {
        if (window.cart.length > 0) {
            if (!localStorage.getItem("vapeCartTs")) localStorage.setItem("vapeCartTs", String(Date.now()));
        } else {
            localStorage.removeItem("vapeCartTs");
        }
    } catch (e) {}
};

window.plural = function (n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
    return many;
};

// Товары «под заказ» (телефоны Apple) — тонкая маржа: на них НЕ действуют
// промокоды, реферальная скидка и баллы (ни начисление, ни списание).
window.isBonusable = function (item) {
    const p = window.products.find(x => x.id === item.id);
    return !(p && (p.preOrder || p.noBonus));
};

// ── РАСЧЁТ ──
window.calcOrderTotals = function () {
    const subtotal = window.cart.reduce((s, i) => s + i.price * i.quantity, 0);
    // сумма товаров, на которые распространяются скидки и баллы (без телефонов)
    const bonusableSubtotal = window.cart.reduce((s, i) => window.isBonusable(i) ? s + i.price * i.quantity : s, 0);
    let discount = 0;
    if (window.appliedPromo) {
        discount = Math.round(bonusableSubtotal * window.appliedPromo.discount);
    } else if (window.referralDiscountActive) {
        discount = Math.round(bonusableSubtotal * REFERRAL_DISCOUNT);
    }
    const afterDiscount = subtotal - discount;
    const deliveryCost = (window.currentDeliveryMethod === "delivery" && afterDiscount < FREE_DELIVERY_THRESHOLD) ? DELIVERY_COST : 0;
    // баллы лояльности: списать можно не больше 20% от суммы БОНУСНЫХ товаров и не больше баланса
    const maxRedeem = Math.max(0, Math.min(bonusGet(), Math.floor((bonusableSubtotal - discount) * BONUS_MAX_REDEEM)));
    const bonusUsed = window.bonusApplied ? maxRedeem : 0;
    const total = Math.max(0, afterDiscount - bonusUsed + deliveryCost);
    return { subtotal, bonusableSubtotal, discount, deliveryCost, maxRedeem, bonusUsed, total };
};

// ── КОРЗИНА ──
// Корзина может лежать в localStorage днями — подтягиваем актуальные цены
// из каталога перед показом, чтобы в заказ не ушла случайно устаревшая цена.
window.refreshCartPrices = function () {
    if (!window.cart || !window.products) return false;
    let changed = false;
    window.cart.forEach(item => {
        const p = window.products.find(pr => pr.id === item.id);
        if (p && typeof p.price === "number" && p.price !== item.price) {
            item.price = p.price;
            changed = true;
        }
    });
    if (changed) window.updateCartCounters();
    return changed;
};

window.openVapeCart = function (preserveStep = false) {
    const nextStep = preserveStep === true ? window._checkoutStep || "cart" : "cart";
    if (window._swipeCloseTimer) { clearTimeout(window._swipeCloseTimer); window._swipeCloseTimer = null; }
    if (window.refreshCartPrices()) {
        window.showToast("Цены на некоторые товары обновились");
    }
    const _popup = document.getElementById("cartPopup");
    const _drawer = _popup && _popup.querySelector(".drawer");
    if (_drawer) _drawer.style.transform = "";
    haptic("light");
    const listEl = document.getElementById("cartItemsList");
    const form = document.getElementById("orderFormBlock");
    const btn = document.getElementById("checkoutBtn");
    if (btn && !window._checkoutInFlight) { btn.disabled = false; btn.style.opacity = ""; btn.removeAttribute("aria-busy"); }
    const summary = document.getElementById("summaryBlock");
    if (listEl) {
        listEl.innerHTML = "";
        if (window.cart.length === 0) {
            listEl.innerHTML = `<div class="cart-empty"><div class="cart-empty-icon"><svg class="ui-icon" aria-hidden="true"><use href="#i-bag"/></svg></div><div class="cart-empty-text">Здесь будет ваш заказ</div><p>Добавляйте понравившиеся товары из каталога.</p></div>`;
            if (form) form.style.display = "none";
            if (summary) summary.style.display = "none";
            if (btn) { btn.innerText = "Перейти в каталог"; btn.onclick = () => { window.closeVapeCart(); window.switchTab("catalog"); }; }
        } else {
            if (form) form.style.display = "none";
            if (summary) summary.style.display = "block";
            setTimeout(window.prefillCheckoutForm, 50);
            window.cart.forEach((item, idx) => {
                const row = document.createElement("div");
                row.className = "cart-item";
                const product = window.products.find(p => p.id === item.id);
                const img = product ? _productImage(product) : "img/card-accessories.webp";
                row.innerHTML = `
                    <img class="cart-item-image ${product?.image ? "" : "category-art"}" src="${img}" alt="" loading="lazy">
                    <div class="cart-item-info">
                        <div class="cart-item-name">${escHtml(item.name)}</div>
                        <div class="cart-item-flavor">${escHtml(item.flavor)}</div>
                        <div class="cart-item-price">${fmt(item.price)} ₽</div>
                    </div>
                    <div class="cart-stepper">
                        <button aria-label="Уменьшить количество" onclick="window.changeQty(${idx},-1)">−</button>
                        <span>${item.quantity}</span>
                        <button aria-label="Увеличить количество" onclick="window.changeQty(${idx},1)">+</button>
                    </div>
                    <div class="cart-item-note-row">
                        <span class="cart-item-note-toggle" onclick="window._toggleCartNote(${idx})">Комментарий к товару</span>
                        <input type="text" id="cartNote_${idx}" class="cart-item-note-input" aria-label="Пометка к товару" maxlength="160" placeholder="без коробки, подарок…" value="${escHtml(item.note)}" oninput="window._setCartNote(${idx},this.value)" style="${item.note?'':'display:none'}">
                    </div>`;
                listEl.appendChild(row);
            });
        }
    }
    // #16: pre-fill saved delivery address
    var addrEl = document.getElementById("deliveryAddress");
    var savedAddr = localStorage.getItem("vapeSavedAddr");
    if (savedAddr && addrEl) addrEl.value = savedAddr;
    // #8: рендер сохранённых адресов
    window._renderSavedAddrs();

    window.updateCartTotalDisplay();
    document.getElementById("cartPopup").classList.add("active");
    window.setCheckoutStep(nextStep, false);
};

window.setCheckoutStep = function (step, focus = true) {
    if (window._checkoutInFlight) return;
    const empty = window.cart.length === 0;
    const details = !empty && step === "details";
    if (details && window.calcOrderTotals().subtotal < MIN_ORDER_AMOUNT) {
        window.showToast(`Минимальная сумма товаров — ${fmt(MIN_ORDER_AMOUNT)} ₽`);
        return;
    }
    window._checkoutStep = details ? "details" : "cart";
    const form = document.getElementById("orderFormBlock");
    if (form) form.style.display = details ? "block" : "none";
    for (const [id, hide] of [["cartItemsList", details], ["cartBenefits", details || empty], ["checkoutBack", !details], ["checkoutSteps", empty]]) {
        const el = document.getElementById(id); if (el) el.hidden = hide;
    }
    const title = document.getElementById("cartTitle");
    if (title) title.textContent = details ? "Оформление заказа" : "Корзина";
    const subtitle = document.getElementById("cartSubtitle");
    const qty = window.cart.reduce((sum, item) => sum + item.quantity, 0);
    if (subtitle) subtitle.textContent = empty ? "" : details ? "Проверьте данные перед отправкой" : `${qty} ${window.plural(qty, "товар", "товара", "товаров")}`;
    document.querySelectorAll("#checkoutSteps [data-step]").forEach(el => {
        if (el.dataset.step === window._checkoutStep) el.setAttribute("aria-current", "step");
        else el.removeAttribute("aria-current");
    });
    const btn = document.getElementById("checkoutBtn");
    if (btn && !empty) {
        btn.textContent = details ? "Отправить заказ" : "Продолжить";
        btn.onclick = details ? window.checkoutVapeOrder : () => window.setCheckoutStep("details");
    }
    const hint = document.getElementById("checkoutHint");
    if (hint) {
        hint.hidden = empty;
        hint.textContent = details ? "Менеджер подтвердит наличие и время получения" : "Далее — получение и контактные данные";
    }
    if (details) window.prefillCheckoutForm();
    const scroll = document.querySelector("#cartPopup .popup-scroll-content");
    if (scroll) scroll.scrollTop = 0;
    if (focus) document.getElementById(details ? "checkoutBack" : "checkoutBtn")?.focus({ preventScroll: true });
    window.setupBackButton(window.cartBack);
};

window.cartBack = function () {
    if (window._checkoutInFlight) return;
    if (window._checkoutStep === "details") window.setCheckoutStep("cart");
    else window.closeVapeCart();
};

window.updateCartTotalDisplay = function () {
    const { subtotal, discount, deliveryCost, bonusUsed, total } = window.calcOrderTotals();
    const set = (id, val) => { const e = document.getElementById(id); if (e) e.innerText = val; };
    set("cartTotalPrice", `${fmt(total)} ₽`);
    set("sumSubtotal", `${fmt(subtotal)} ₽`);

    const dRow = document.getElementById("sumDiscountRow");
    if (dRow) { dRow.style.display = discount > 0 ? "flex" : "none"; set("sumDiscount", `−${fmt(discount)} ₽`); }

    const bRow = document.getElementById("sumBonusRow");
    if (bRow) { bRow.style.display = bonusUsed > 0 ? "flex" : "none"; set("sumBonus", `−${fmt(bonusUsed)} ₽`); }

    const delRow = document.getElementById("sumDeliveryRow");
    if (delRow) {
        if (window.currentDeliveryMethod === "delivery") {
            delRow.style.display = "flex";
            set("sumDelivery", deliveryCost === 0 ? "Бесплатно" : `${fmt(deliveryCost)} ₽`);
        } else delRow.style.display = "none";
    }

    const note = document.getElementById("deliveryNote");
    if (note) {
        if (window.currentDeliveryMethod === "delivery") {
            note.style.display = "block";
            if (deliveryCost === 0) { note.innerText = "🎁 Бесплатная доставка!"; note.style.color = "var(--neon-green)"; }
            else { note.innerText = `🚚 Ещё ${fmt(FREE_DELIVERY_THRESHOLD - (subtotal - discount))} ₽ до бесплатной доставки`; note.style.color = "var(--text-secondary)"; }
        } else note.style.display = "none";
    }

    window.updateDeliveryProgress();

    const minNote = document.getElementById("minOrderNote");
    if (minNote) {
        if (subtotal > 0 && subtotal < MIN_ORDER_AMOUNT) {
            minNote.style.display = "block";
            minNote.innerText = `Минимальная сумма товаров ${fmt(MIN_ORDER_AMOUNT)} ₽ — ещё ${fmt(MIN_ORDER_AMOUNT - subtotal)} ₽`;
        } else {
            minNote.style.display = "none";
        }
    }

    window.updateBonusUI();
    window.updateCartCounters();
};

// ── БОНУСНЫЙ ТОГГЛ В КОРЗИНЕ + БАЛАНС В ПРОФИЛЕ ──
window.updateBonusUI = function () {
    const bal = bonusGet();
    const pb = document.getElementById("profileBonusBalance");
    if (pb) pb.innerText = fmt(bal);

    const row = document.getElementById("bonusRow");
    if (!row) return;
    const { maxRedeem } = window.calcOrderTotals();
    if (bal > 0 && maxRedeem > 0 && window.cart.length > 0) {
        row.style.display = "flex";
        const sub = document.getElementById("bonusRowSub");
        if (sub) sub.innerText = window.bonusApplied
            ? `Списываем ${fmt(maxRedeem)} ₽`
            : `Доступно ${fmt(maxRedeem)} ₽ из ${fmt(bal)}`;
        const tog = document.getElementById("bonusToggle");
        if (tog) tog.classList.toggle("on", !!window.bonusApplied);
    } else {
        row.style.display = "none";
    }
};

window.toggleBonusRedeem = function () {
    haptic("select");
    window.bonusApplied = !window.bonusApplied;
    window.updateCartTotalDisplay();
};

window.openBonusInfo = function () {
    const bal = bonusGet();
    const rate = Math.round(bonusRate() * 100);
    window.showToast(bal > 0
        ? `💎 У вас ${fmt(bal)} баллов. Списывайте до 20% заказа в корзине. Ваш уровень даёт +${rate}% баллами с заказа.`
        : `💎 Бонусы копятся с заказов: +${rate}% баллами. 1 балл = 1 ₽, можно оплатить до 20% заказа.`, 4500);
};

// ── УРОВЕНЬ КЛИЕНТА В ПРОФИЛЕ ──
window.updateLevelUI = function () {
    const lvl = currentLevel();
    const next = nextLevel();
    const spent = spentGet();
    // Рамка аватара отражает уровень клиента (см. body[data-level] в CSS)
    document.body.dataset.level = lvl.key;
    const card = document.getElementById("levelCard");
    if (!card) return;

    const iconEl = document.getElementById("levelIcon");
    const nameEl = document.getElementById("levelName");
    const rateEl = document.getElementById("levelRate");
    const barEl = document.getElementById("levelProgress");
    const hintEl = document.getElementById("levelHint");

    if (iconEl) iconEl.innerText = lvl.icon;
    if (nameEl) { nameEl.innerText = lvl.name; nameEl.style.color = lvl.color; }
    if (rateEl) rateEl.innerText = `+${Math.round(lvl.rate * 100)}% баллами`;

    if (next) {
        const span = next.min - lvl.min;
        const pct = Math.max(0, Math.min(100, Math.round((spent - lvl.min) / span * 100)));
        if (barEl) { barEl.style.width = pct + "%"; barEl.style.background = lvl.color; }
        if (hintEl) hintEl.innerText = `Ещё ${fmt(next.min - spent)} ₽ до уровня «${next.name}»`;
    } else {
        if (barEl) { barEl.style.width = "100%"; barEl.style.background = lvl.color; }
        if (hintEl) hintEl.innerText = "Максимальный уровень — спасибо! 💜";
    }
};

window.changeQty = function (idx, delta) {
    haptic("light");
    const productId = window.cart[idx].id;
    const catalogItem = window.products.find(p => p.id === productId);
    if (delta > 0 && catalogItem && !canAddCatalogItem(catalogItem, window.cart[idx].flavor)) return;
    window.cart[idx].quantity += delta;
    if (window.cart[idx].quantity <= 0) window.cart.splice(idx, 1);
    const p = window.products.find(p => p.id === productId);
    if (p) { window.renderCardAction(p); window.markCardInCart(productId); }
    window.openVapeCart(true);
};

window.closeVapeCart = function () {
    const popup = document.getElementById("cartPopup");
    popup.classList.remove("active");
    const drawer = popup.querySelector(".drawer");
    if (drawer) drawer.style.transform = "";
    window.hideBackButton();
};

// ── ПРОМОКОД ──
window.applyPromoCode = function () {
    const input = document.getElementById("promoInput");
    const msg = document.getElementById("promoMessage");
    if (!input || !msg) return;
    const code = input.value.trim().toUpperCase();
    const promo = PROMO_CODES[code];
    if (promo) {
        haptic("success");
        window.appliedPromo = promo;
        msg.innerText = `✅ ${promo.label} применена!`;
        msg.style.color = "var(--neon-green)";
        input.disabled = true;
        document.getElementById("promoApplyBtn").disabled = true;
    } else if (!window.referralDiscountActive && _looksLikeRefCode(code)) {
        // Кто-то ввёл реферальный код вручную (например «VAPE61635219» или числовой ID).
        // Применяем как реферальную скидку 5%, если у этого клиента ещё не была скидка.
        const myId = String((window.tg && window.tg.initDataUnsafe && window.tg.initDataUnsafe.user && window.tg.initDataUnsafe.user.id) || "");
        const refId = code.replace(/^VAPE/, ""); // убираем префикс, оставляем числовой ID
        // блок само-реферала, в т.ч. старого усечённого кода (VAPE61635219 ← id 6163521938)
        const isSelf = refId && myId && (refId === myId || myId.startsWith(refId) || refId.startsWith(myId));
        if (refId && !isSelf) {
            haptic("success");
            if (!localStorage.getItem("vapeReferredBy")) {
                localStorage.setItem("vapeReferredBy", refId);
            }
            window.referralDiscountActive = true;
            msg.innerText = "✅ Реферальная скидка 5% применена!";
            msg.style.color = "var(--neon-green)";
            input.disabled = true;
            document.getElementById("promoApplyBtn").disabled = true;
        } else {
            haptic("error");
            msg.innerText = "❌ Нельзя использовать свой же реферальный код";
            msg.style.color = "var(--neon-red)";
        }
    } else if (window.referralDiscountActive && _looksLikeRefCode(code)) {
        haptic("error");
        msg.innerText = "✅ Реферальная скидка уже активна!";
        msg.style.color = "var(--neon-green)";
    } else {
        haptic("error");
        window.appliedPromo = null;
        msg.innerText = "❌ Неверный промокод";
        msg.style.color = "var(--neon-red)";
    }
    window.updateCartTotalDisplay();
};

// Реферальные коды: VAPE + цифры (старый формат) или только цифры (Telegram ID)
function _looksLikeRefCode(code) {
    return /^VAPE\d{4,}$/.test(code) || /^\d{5,}$/.test(code);
}

// ── ДОСТАВКА ──
// ── ОПЛАТА ──
window.currentPayMethod = "cash";
window._changeAmount = null;

window.selectPayTab = function(type) {
    haptic("select");
    window.currentPayMethod = type;
    document.getElementById("payTabCash").classList.toggle("active", type === "cash");
    document.getElementById("payTabTransfer").classList.toggle("active", type === "transfer");
    document.getElementById("payTabCash").setAttribute("aria-pressed", String(type === "cash"));
    document.getElementById("payTabTransfer").setAttribute("aria-pressed", String(type === "transfer"));
    document.getElementById("cashOptions").style.display = type === "cash" ? "" : "none";
    document.getElementById("transferInfo").style.display = type === "transfer" ? "" : "none";
    if (type === "transfer") { window._changeAmount = null; }
};

window.toggleChange = function() {
    const on = document.getElementById("needChange").checked;
    document.getElementById("changeBlock").style.display = on ? "" : "none";
    if (!on) { window._changeAmount = null; document.getElementById("changeCustom").value = ""; document.querySelectorAll(".change-chip").forEach(c => c.classList.remove("sel")); }
};

window.pickChange = function(amount, el) {
    haptic("light");
    window._changeAmount = amount;
    document.getElementById("changeCustom").value = "";
    document.querySelectorAll(".change-chip").forEach(c => c.classList.remove("sel"));
    el.classList.add("sel");
};

window.onChangeCustom = function() {
    const v = parseInt(document.getElementById("changeCustom").value);
    window._changeAmount = isNaN(v) ? null : v;
    document.querySelectorAll(".change-chip").forEach(c => c.classList.remove("sel"));
};

window.selectDeliveryTab = function (method) {
    haptic("select");
    window.currentDeliveryMethod = method;
    document.getElementById("tabPickup").classList.toggle("active", method === "pickup");
    document.getElementById("tabDelivery").classList.toggle("active", method === "delivery");
    document.getElementById("tabPickup").setAttribute("aria-pressed", String(method === "pickup"));
    document.getElementById("tabDelivery").setAttribute("aria-pressed", String(method === "delivery"));
    document.getElementById("pickupInfoCard").style.display = method === "pickup" ? "flex" : "none";
    document.getElementById("deliveryAddressWrapper").style.display = method === "delivery" ? "block" : "none";
    window.updateCartTotalDisplay();
};

// ── ПОИСК ──
// Debounced wrapper — вызывается из oninput. Кнопка «×» появляется сразу,
// а тяжёлый фильтр+рендер запускается только после паузы в 250 мс.
window._filterDebounced = function () {
    const input = document.getElementById("searchInput");
    const q = (input ? input.value : "").trim();
    const clearBtn = document.getElementById("searchClear");
    if (clearBtn) clearBtn.style.display = q ? "block" : "none";
    clearTimeout(window._filterTimer);
    window._filterTimer = setTimeout(window.filterVapeProducts, 250);
};

window.filterVapeProducts = function () {
    const input = document.getElementById("searchInput");
    const q = (input ? input.value : "").trim().toLowerCase();
    const clearBtn = document.getElementById("searchClear");
    if (clearBtn) clearBtn.style.display = q ? "block" : "none";
    let filtered = window.products.filter(p => {
        const matchCat = window.currentCategory === "Все" || p.category === window.currentCategory;
        const searchable = [p.name, p.brand, ...(p.flavors || []).map(f => typeof f === "object" ? f.name : f)].filter(Boolean).join(" ").toLowerCase();
        const matchQ = !q || q.split(/\s+/).every(term => searchable.includes(term));
        if (window._activeBrand && p.brand !== window._activeBrand) return false;
        return matchCat && matchQ;
    });
    if (window.currentFilter === "sale")    filtered = filtered.filter(p => p.oldPrice);
    else if (window.currentFilter === "instock") filtered = filtered.filter(p => p.inStock !== false && !p.preOrder);
    else if (window.currentFilter === "new") filtered = filtered.filter(p => p.isNew);
    if (window.currentSort === "price-asc")  filtered = [...filtered].sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    else if (window.currentSort === "price-desc") filtered = [...filtered].sort((a, b) => (b.price ?? -Infinity) - (a.price ?? -Infinity));
    const noMods = window.currentSort === "default" && !window.currentFilter;
    const featured = document.getElementById("featuredSection");
    const showCollections = window.currentCategory === "Все" && !q && noMods && !window._activeBrand;
    if (featured) featured.style.display = showCollections ? "block" : "none";
    const combos = document.getElementById("combosSection");
    if (combos) combos.style.display = showCollections && (window.VAPE_COMBOS || []).length ? "block" : "none";
    const label = document.getElementById("allProductsLabel");
    if (label) label.innerText = q ? "Результаты поиска" : (window.currentCategory === "Все" ? "Все товары" : window.currentCategory);
    const countEl = document.getElementById("resultsCount");
    if (countEl) countEl.textContent = filtered.length + " " + window.plural(filtered.length, "товар", "товара", "товаров");
    window.updateFilterBadge();
    window.renderProducts(filtered);
};

window.toggleFilters = function () {
    const panel = document.getElementById("catalogFilters");
    if (!panel) return;
    panel.hidden = !panel.hidden;
    document.getElementById("filterToggle")?.setAttribute("aria-expanded", String(!panel.hidden));
    haptic("select");
};

window.updateFilterBadge = function () {
    const count = Number(window.currentSort !== "default") + Number(!!window.currentFilter) + Number(!!window._activeBrand);
    const badge = document.getElementById("filterCount");
    if (badge) { badge.textContent = count; badge.hidden = count === 0; }
};

window.clearCatalogFilters = function () {
    const search = document.getElementById("searchInput");
    if (search) search.value = "";
    window.currentCategory = "Все";
    window._activeBrand = null;
    window.currentSort = "default";
    window.currentFilter = null;
    window.renderCategories();
    window._renderBrandChips();
    window.updateFilterChips();
    window.filterVapeProducts();
};

window.clearSearch = function () {
    const input = document.getElementById("searchInput");
    if (input) input.value = "";
    window.filterVapeProducts();
};

// ── КНОПКА НАЗАД (Telegram) ──
window.setupBackButton = function (callback) {
    if (!window.tg || !window.tg.BackButton) return;
    try {
        if (window._backCallback) window.tg.BackButton.offClick(window._backCallback);
        window._backCallback = callback;
        window.tg.BackButton.show();
        window.tg.BackButton.onClick(callback);
    } catch (e) {}
};

window.hideBackButton = function () {
    if (!window.tg || !window.tg.BackButton) return;
    // Closing one sheet restores navigation for the sheet or page underneath.
    const active = Array.from(document.querySelectorAll(".overlay.active")).at(-1);
    const handlers = { productPopup: window.closeVapePopup, cartPopup: window.cartBack, referralPopup: window.closeReferral, specialOrderPopup: window.closeSpecialOrder, vpnStorePopup: window.closeVpnStore };
    if (active && handlers[active.id]) { window.setupBackButton(handlers[active.id]); return; }
    if (window._activeTab && window._activeTab !== "catalog") { window.setupBackButton(() => window.switchTab("catalog")); return; }
    try {
        window.tg.BackButton.hide();
        if (window._backCallback) window.tg.BackButton.offClick(window._backCallback);
    } catch (e) {}
};

// ── КОНФЕТТИ ──
window.showConfetti = function () {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const colors = ["#00f07c","#00c9ff","#ffab00","#ff2d55","#ffffff","#a78bfa"];
    const count = 90;
    const container = document.createElement("div");
    container.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden;";
    for (let i = 0; i < count; i++) {
        const p = document.createElement("div");
        const size = 6 + Math.random() * 7;
        p.className = "confetti-piece";
        p.style.cssText = [
            `left:${Math.random() * 100}%`,
            `top:-20px`,
            `width:${size}px`,
            `height:${size * 0.55}px`,
            `background:${colors[Math.floor(Math.random() * colors.length)]}`,
            `animation-duration:${1400 + Math.random() * 900}ms`,
            `animation-delay:${Math.random() * 500}ms`,
        ].join(";");
        container.appendChild(p);
    }
    document.body.appendChild(container);
    setTimeout(() => { try { container.remove(); } catch(e) {} }, 3500);
};

// ── PULL-TO-REFRESH ──
(function initPullToRefresh() {
    let startY = 0, pulling = false, triggered = false;
    let ind = null;
    function getInd() {
        if (!ind) {
            ind = document.createElement("div");
            ind.className = "ptr-indicator";
            ind.innerHTML = `<svg class="ptr-spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 12a9 9 0 11-6.219-8.56"/></svg> Обновление…`;
            document.body.appendChild(ind);
        }
        return ind;
    }
    document.addEventListener("touchstart", e => {
        if (window.scrollY === 0) { startY = e.touches[0].clientY; pulling = true; triggered = false; }
    }, { passive: true });
    document.addEventListener("touchmove", e => {
        if (!pulling) return;
        const dy = e.touches[0].clientY - startY;
        if (dy > 55 && !triggered) { triggered = true; getInd().classList.add("visible"); haptic("light"); }
    }, { passive: true });
    document.addEventListener("touchend", () => {
        if (!pulling) return;
        pulling = false;
        if (triggered) {
            triggered = false;
            setTimeout(() => {
                try { getInd().classList.remove("visible"); } catch(e){}
                if (typeof window.applyFilters === "function") window.applyFilters();
                window.showToast("Каталог обновлён");
            }, 600);
        }
    });
})();

// ── ФОРМАТИРОВАНИЕ ТЕЛЕФОНА ──
window.fmtPhone = function(el) {
    let v = el.value.replace(/\D/g, "");
    if (v.startsWith("8")) v = "7" + v.slice(1);
    if (v.startsWith("7")) {
        const d = v.slice(1);
        let out = "+7";
        if (d.length > 0) out += " (" + d.slice(0,3);
        if (d.length >= 3) out += ") " + d.slice(3,6);
        if (d.length >= 6) out += "-" + d.slice(6,8);
        if (d.length >= 8) out += "-" + d.slice(8,10);
        el.value = out;
    } else if (v.length > 0) {
        el.value = "+" + v.slice(0,15);
    }
};

// ── АВТОЗАПОЛНЕНИЕ ФОРМЫ ──
window.prefillCheckoutForm = function() {
    const user = tgCurrentUser ? tgCurrentUser() : null;
    if (!user) return;
    const nameEl = document.getElementById("customerName");
    if (nameEl && !nameEl.value) {
        const fullName = [user.first_name, user.last_name].filter(Boolean).join(" ");
        if (fullName) nameEl.value = fullName;
    }
    const tgEl = document.getElementById("customerTelegram");
    if (tgEl) {
        if (user.username && !tgEl.value) tgEl.value = "@" + user.username;
    }
};

// ── ОФОРМЛЕНИЕ ──
window.checkoutVapeOrder = function () {
    if (window._checkoutInFlight) return;
    if (!window.cart || window.cart.length === 0) { window.closeVapeCart(); return; }
    if (window.refreshCartPrices()) { window.openVapeCart(); window.showToast("Цены обновились. Проверьте итог и оформите заказ ещё раз."); return; }
    const unavailable = window.cart.find(item => {
        const product = window.products.find(p => p.id === item.id) || (window.VAPE_COMBOS || []).find(p => p.id === item.id);
        return !fitsCatalogStock(product, item.flavor, 0);
    });
    if (unavailable) { window.showToast("Товар больше недоступен: " + unavailable.name + ". Удалите его из корзины.", 5000); return; }
    window.prefillCheckoutForm();
    const name    = (document.getElementById("customerName")?.value || "").trim();
    const username = (document.getElementById("customerTelegram")?.value || "").trim();
    const phone   = (document.getElementById("customerPhone")?.value || "").replace(/\D/g,"");
    const address = (document.getElementById("deliveryAddress")?.value || "").trim();
    var selectedSlot = (document.querySelector('input[name="timeSlot"]:checked') || {}).value || "";

    function shakeField(id) {
        const el = document.getElementById(id)?.closest(".input-icon-group") || document.getElementById(id);
        if (!el) return;
        el.classList.add("error");
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(() => el.classList.remove("error"), 900);
        const inp = document.getElementById(id);
        if (inp) setTimeout(() => inp.focus(), 300);
    }
    if (!name)     { haptic("error"); shakeField("customerName");     window.showToast("✍️ Введите ваше имя"); return; }
    if (phone.length < 10 || phone.length > 15) { haptic("error"); shakeField("customerPhone"); window.showToast("📞 Введите номер телефона"); return; }
    if (!username && !tgCurrentUser()?.id) { haptic("error"); shakeField("customerTelegram"); window.showToast("Введите @username в Telegram"); return; }
    if (window.currentDeliveryMethod === "delivery" && !address) {
        haptic("error"); shakeField("deliveryAddress"); window.showToast("Укажите адрес доставки"); return;
    }
    const phoneFormatted = document.getElementById("customerPhone")?.value || phone;
    // #16: save delivery address to localStorage
    var addrElSave = document.getElementById("deliveryAddress");
    if (addrElSave && addrElSave.value.trim()) localStorage.setItem("vapeSavedAddr", addrElSave.value.trim());
    // #8: Сохраняем в список адресов (макс 4)
    var addrs = storedList("vapeSavedAddrs").filter(a => typeof a === "string");
    var addrVal = addrElSave ? addrElSave.value.trim() : '';
    if (addrVal && !addrs.includes(addrVal)) {
        addrs.unshift(addrVal);
        if (addrs.length > 4) addrs.pop();
        localStorage.setItem('vapeSavedAddrs', JSON.stringify(addrs));
    }

    const { subtotal, bonusableSubtotal, discount, deliveryCost, bonusUsed, total } = window.calcOrderTotals();
    if (subtotal < MIN_ORDER_AMOUNT) { haptic("error"); window.showToast(`Минимум ${MIN_ORDER_AMOUNT} ₽ (сейчас ${subtotal} ₽)`); return; }

    // нарядный список товаров для сообщений в Telegram
    const itemsList = window.cart.map(i =>
        `▪️ ${i.name} · ${i.flavor}${i.note ? ' [' + i.note + ']' : ''}\n      ${i.quantity} шт × ${fmt(i.price)} ₽  =  ${fmt(i.price * i.quantity)} ₽`
    ).join("\n");
    // плоский текст для локальной истории заказов
    let itemsText = window.cart.map(i => `• ${i.name} [${i.flavor}]${i.note ? ' [' + i.note + ']' : ''} — ${i.quantity} шт. × ${i.price} ₽ = ${i.price * i.quantity} ₽`).join("\n");
    if (discount > 0) itemsText += `\n🎁 Скидка (${window.appliedPromo ? window.appliedPromo.label : "По приглашению друга"}): −${discount} ₽`;
    if (deliveryCost > 0) itemsText += `\n🚚 Доставка: ${deliveryCost} ₽`;

    const orderData = {
        order_id: newOrderId(),
        date: new Date().toLocaleString("ru-RU", { timeZone: "Asia/Magadan" }),
        name: name,
        phone: phoneFormatted,
        delivery: window.currentDeliveryMethod === "pickup" ? "Самовывоз" : "Доставка",
        address: window.currentDeliveryMethod === "pickup" ? "Марчеканский переулок, 15" : address,
        products: itemsText,
        comment: [
            window.appliedPromo ? `Промокод: ${Object.keys(PROMO_CODES).find(k => PROMO_CODES[k] === window.appliedPromo)}` : null,
            window.referralDiscountActive ? `Реферал: ${localStorage.getItem("vapeReferredBy") || ""}` : null,
            localStorage.getItem("vapeNewsletterSub") === "1" ? "Рассылка: да" : null,
        ].filter(Boolean).join(", ") || "Нет",
        total,
        subtotal, discount, delivery_cost: deliveryCost,
        _status: "new"
    };

    const user = tgCurrentUser();
    const customerId = user ? user.id : "";
    const usernameText = (user && user.username) ? "@" + user.username : username;

    const isPickup = window.currentDeliveryMethod === "pickup";
    // #9: добавляем время доставки в комментарий
    if (!isPickup && selectedSlot) {
        orderData.comment = (orderData.comment !== 'Нет' ? orderData.comment + ', ' : '') + 'Время: ' + selectedSlot;
    }
    // Оплата
    const isCash = window.currentPayMethod !== "transfer";
    const changeAmt = window._changeAmount || parseInt(document.getElementById("changeCustom")?.value || "0") || null;
    const needChange = document.getElementById("needChange")?.checked && changeAmt;
    if (isCash && document.getElementById("needChange")?.checked && (!changeAmt || changeAmt < total)) {
        window.showToast("Укажите сумму для сдачи не меньше суммы заказа"); return;
    }
    const payLabel = isCash
        ? ("💵 Наличка" + (needChange ? ` (сдача с ${changeAmt.toLocaleString("ru-RU")} ₽)` : ""))
        : "💳 Перевод";
    orderData.payment = payLabel;
    const promoLabel = window.appliedPromo ? window.appliedPromo.label : "";
    // итоговый блок: товары, скидка, доставка
    const totalsBlock =
        `🧾 Товары: ${fmt(subtotal)} ₽\n` +
        (discount > 0 ? `🎁 Скидка (${escHtml(promoLabel)}): −${fmt(discount)} ₽\n` : "") +
        (bonusUsed > 0 ? `💎 Баллами: −${fmt(bonusUsed)} ₽\n` : "") +
        (isPickup ? "" : `🚚 Доставка: ${deliveryCost > 0 ? fmt(deliveryCost) + " ₽" : "бесплатно 🎉"}\n`);

    const adminText =
        `🆕 <b>НОВЫЙ ЗАКАЗ #${orderData.order_id}</b>\n` +
        `📅 ${orderData.date}\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━\n\n` +

        `👤 <b>КЛИЕНТ</b>\n` +
        `├ Имя: ${escHtml(name)}\n` +
        `├ Телефон: <code>${escHtml(phoneFormatted)}</code>\n` +
        (username ? `├ Telegram: ${escHtml(username)}\n` : "") +
        `└ ID: <code>${customerId || "не определён"}</code>\n\n` +

        `🛒 <b>СОСТАВ ЗАКАЗА</b>\n` +
        `<blockquote>${escHtml(itemsList)}</blockquote>\n\n` +

        `📍 <b>ПОЛУЧЕНИЕ</b>\n` +
        `├ Способ: ${isPickup ? "🏃 Самовывоз" : "🚚 Доставка курьером"}\n` +
        (isPickup ? "" : `├ Время: ${selectedSlot || "любое"}\n`) +
        `└ Адрес: ${escHtml(orderData.address)}\n\n` +

        `💬 Комментарий: <i>${escHtml(orderData.comment)}</i>\n` +
        `💳 Оплата: <b>${escHtml(orderData.payment || "—")}</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━\n` +
        totalsBlock +
        `\n💰 <b>ИТОГО К ПОЛУЧЕНИЮ: ${fmt(total)} ₽</b>\n\n` +
        `📊 Статус: <b>🆕 Новый</b>`;

    // баллы: % зависит от уровня клиента, считаем от реально потраченных на товары денег
    const bonusEarned = Math.max(0, Math.round((bonusableSubtotal - discount - bonusUsed) * bonusRate()));
    // кто пригласил этого клиента (Telegram ID), либо 0 — нужно боту для реф-награды
    const refId = (window.referralDiscountActive && /^\d+$/.test(localStorage.getItem("vapeReferredBy") || "")) ? localStorage.getItem("vapeReferredBy") : "0";

    // В кнопку «Принять» зашиваем earn/redeem/ref — бот сверяет и начисляет баллы
    const acceptData = `st_accept_${orderData.order_id}_${customerId}_${total}_${bonusEarned}_${bonusUsed}_${refId}`;
    const kb = { inline_keyboard: [
        [ { text: "✅ Принять", callback_data: acceptData },
          { text: "📦 В сборке", callback_data: `st_pack_${orderData.order_id}_${customerId}_${total}` } ],
        [ { text: "🚚 Отправлен", callback_data: `st_ship_${orderData.order_id}_${customerId}_${total}` },
          { text: "🎯 Выполнен", callback_data: `st_done_${orderData.order_id}_${customerId}_${total}` } ],
        [ { text: "❌ Отменить заказ", callback_data: `st_cancel_${orderData.order_id}_${customerId}_${total}` } ]
    ]};
    if (customerId) kb.inline_keyboard.push([{ text: "📞 Связаться с клиентом", url: "tg://user?id=" + customerId }]);

    // Показ ошибки — alert() заблокирован в Telegram Mobile, используем showPopup/showToast.
    function _showError(err) {
        haptic("error");
        console.error("Order send error:", err);
        const msg = "Заказ не отправлен. Напишите @" + MANAGER_TG + " — корзина сохранена.";
        // Причину показываем прямо в окне: из Telegram консоль не открыть, а без
        // текста ошибки разбираться приходится вслепую.
        const detail = String((err && err.message) || err || "").slice(0, 200);
        const full = detail ? msg + "\n\nПричина: " + detail : msg;
        if (window.tg && window.tg.showPopup) {
            window.tg.showPopup({ title: "Ошибка отправки", message: full, buttons: [{ type: "ok" }] });
        } else {
            window.showToast("❌ " + full, 7000);
        }
    }

    // Блокируем кнопку на время отправки — защита от двойного заказа при повторном тапе
    const checkoutBtnEl = document.getElementById("checkoutBtn");
    window._checkoutInFlight = true;
    if (checkoutBtnEl) { checkoutBtnEl.disabled = true; checkoutBtnEl.style.opacity = "0.6"; checkoutBtnEl.setAttribute("aria-busy", "true"); checkoutBtnEl.textContent = "Отправляем…"; }
    function _unlock() {
        window._checkoutInFlight = false;
        if (checkoutBtnEl) { checkoutBtnEl.disabled = false; checkoutBtnEl.style.opacity = ""; checkoutBtnEl.removeAttribute("aria-busy"); checkoutBtnEl.textContent = "Отправить заказ"; }
    }

    // ── Отправка заказа ───────────────────────────────────────────────────
    // Раньше заказ уходил напрямую в Bot API с токеном, вписанным в этот файл.
    // Файл публичный (GitHub Pages), токен утёк и был отозван — заказы перестали
    // доходить. Теперь: если настроен релей — шлём через него, иначе через
    // tg.sendData(), который бот принимает сам и токена не требует.
    const orderPayload = Object.assign({}, orderData, {
        earn: bonusEarned,
        redeem: bonusUsed,
        ref_id: localStorage.getItem("vapeReferredBy") || "0"
    });

    // Подтверждение клиенту нужно только на пути через релей: при sendData
    // его отправляет сам бот, получив заказ.
    const clientText =
        `✅ <b>Заказ #${orderData.order_id} отправлен!</b>\n` +
        `📅 ${orderData.date}\n\n` +
        `🛒 <b>Ваш заказ</b>\n` +
        `<blockquote>${escHtml(itemsList)}</blockquote>\n\n` +
        totalsBlock +
        `\n💰 <b>К оплате: ${fmt(total)} ₽</b>\n` +
        (bonusEarned > 0 ? `💎 +${fmt(bonusEarned)} баллов зачислим после подтверждения\n` : "") +
        `\n📍 ${isPickup ? "Самовывоз: " : "Доставка: "}${escHtml(orderData.address)}\n\n` +
        `🧑‍💻 Наш директор @${MANAGER_TG} свяжется с вами для подтверждения.\n` +
        `🔔 Мы пришлём уведомление, когда статус заказа изменится!`;

    // Успешный sendData закрывает Mini App, поэтому списания и очистка корзины
    // делаются ДО отправки. Снимок — чтобы вернуть всё назад, если не ушло.
    function _snapshot() {
        return {
            cart: window.cart.slice(),
            bonus: bonusGet(),
            spent: localStorage.getItem(SPENT_KEY),
            history: localStorage.getItem("vapeOrders"),
            bonusApplied: window.bonusApplied,
            promo: window.appliedPromo,
            refActive: window.referralDiscountActive,
            refUsed: localStorage.getItem("vapeRefUsed")
        };
    }
    function _restore(s) {
        window.cart = s.cart;
        bonusSet(s.bonus);
        window.appliedPromo = s.promo;
        window.referralDiscountActive = s.refActive;
        window.bonusApplied = s.bonusApplied;
        for (const [key, value] of [[SPENT_KEY, s.spent], ["vapeOrders", s.history]]) {
            if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
        }
        const overlay = document.getElementById("orderSuccessOverlay");
        if (overlay) overlay.style.display = "none";
        window._pendingOrderLog = null;
        if (s.refUsed === null) localStorage.removeItem("vapeRefUsed");
        else localStorage.setItem("vapeRefUsed", s.refUsed);
        window.updateCartCounters();
        window.updateBonusUI();
        window.updateLevelUI();
    }

    function _applySuccess() {
        haptic("success");
        bonusSet(bonusGet() - bonusUsed + bonusEarned);
        window.bonusApplied = false;
        spentAdd(subtotal - discount);
        window.updateLevelUI();
        window.saveOrderToHistory(orderData);
        window.referralDiscountActive = false;
        localStorage.setItem("vapeRefUsed", "1");
        window.cart = []; window.appliedPromo = null;
        window.updateCartCounters();
        window.updateBonusUI();
        window.showConfetti();
        window.closeVapeCart();
        window.showOrderSuccess(orderData.order_id, bonusEarned);
    }

    window.showToast("Отправляем заказ…");

    const keyboardLaunch = new URLSearchParams(window.location.search).get("source") === "keyboard";
    if (RELAY_URL && window.tg && window.tg.initData) {
        notifyAdmins(adminText, kb).then(() => {
            if (customerId) tgApiSend(customerId, clientText).catch(() => {});
            _applySuccess();
        }).catch((err) => {
            _showError(err);
        }).finally(_unlock);
        return;
    }

    if (!(keyboardLaunch && window.tg && window.tg.sendData)) {
        _unlock();
        _showError(new Error("Откройте магазин кнопкой «🛍️ Открыть Магазин» в чате @" + BOT_USERNAME));
        return;
    }

    const serializedOrder = JSON.stringify(orderPayload);
    if (new TextEncoder().encode(serializedOrder).length > 4096) {
        _unlock();
        _showError(new Error("В заказе слишком много текста. Сократите пометки или разделите корзину на два заказа."));
        return;
    }
    const snap = _snapshot();
    _applySuccess();
    window._pendingOrderLog = null; // заказ уходит боту целиком, дублировать нечем
    try {
        window.tg.sendData(serializedOrder);
    } catch (e) {
        _restore(snap);
        _unlock();
        _showError(e);
        return;
    }
    // sendData не возвращает квитанцию: время закрытия окна не доказывает сбой.
    // Итоговое подтверждение приходит отдельным сообщением от бота.
    window._pendingOrderLog = null;
    _unlock();
};

// ==========================================================================
// VAPEBAZAR EXTENDED FEATURES
// ==========================================================================

// ── СВЯЗАННЫЕ ТОВАРЫ ──
window.renderRelatedProducts = function (productId) {
    const section = document.getElementById("relatedSection");
    const list = document.getElementById("relatedList");
    if (!section || !list) return;
    const relIds = RELATED_PRODUCTS[productId] || [];
    const relProds = relIds.map(id => window.products.find(p => p.id === id)).filter(Boolean);
    if (relProds.length === 0) { section.style.display = "none"; return; }
    list.innerHTML = "";
    relProds.forEach(rp => {
        const card = document.createElement("div");
        card.className = "related-card";
        const letter = rp.name.charAt(0).toUpperCase();
        const imgSrc = _productImage(rp);
        card.innerHTML = `
            <div class="rc-img">${imgSrc ? `<img src="${imgSrc}" class="${rp.image ? "" : "category-art"}" alt="${escHtml(rp.name)}" loading="lazy" decoding="async" onerror="this.parentElement.innerText='${letter}'">` : letter}</div>
            <div class="rc-name">${rp.name}</div>
            <div class="rc-price">${catalogPrice(rp)}</div>`;
        card.onclick = () => { haptic("light"); window.openVapePopup(rp); };
        list.appendChild(card);
    });
    section.style.display = "block";
};

// ── УВЕДОМЛЕНИЕ О НАЛИЧИИ ──
window.updatePopupStockState = function (product) {
    const addRow = document.getElementById("popupAddRow");
    const notifyBtn = document.getElementById("notifyBtn");
    if (!addRow || !notifyBtn) return;
    const inquire = product.availabilityPending || (product.inStock !== false && !product.price);
    const inStock = product.inStock !== false && !inquire;
    addRow.style.display = inStock ? "flex" : "none";
    notifyBtn.style.display = inStock ? "none" : "block";
    notifyBtn.onclick = inquire ? window.openSupport : window.notifyWhenAvailable;
    if (inquire) {
        notifyBtn.textContent = "Уточнить у менеджера";
        notifyBtn.disabled = false;
    } else if (!inStock) {
        const notifs = storedList("vapeNotifications");
        if (notifs.includes(product.id)) {
            notifyBtn.innerHTML = "✓ Уведомим вас о наличии";
            notifyBtn.disabled = true;
        } else {
            notifyBtn.innerHTML = "🔔 Уведомить о наличии";
            notifyBtn.disabled = false;
        }
    }
};

window.notifyWhenAvailable = function () {
    const p = window.currentPopupProduct;
    if (!p) return;
    haptic("success");
    const notifs = storedList("vapeNotifications");
    if (!notifs.includes(p.id)) notifs.push(p.id);
    localStorage.setItem("vapeNotifications", JSON.stringify(notifs));
    const btn = document.getElementById("notifyBtn");
    if (btn) { btn.innerHTML = "✓ Уведомим вас о наличии"; btn.disabled = true; }
    window.showToast("Мы сообщим, когда товар появится!");
    const nu = tgCurrentUser();
    notifyAdmins(
        `🔔 <b>Запрос наличия</b>\n` +
        `Клиент: ${nu && nu.username ? "@" + nu.username : "Скрыт"}\n` +
        `Товар: ${escHtml(p.name)}\n` +
        `ID: <code>${nu ? nu.id : "не определён"}</code>`
    ).catch(() => {});
};

// ── ПРОГРЕСС-БАР ДОСТАВКИ ──
window.updateDeliveryProgress = function () {
    const fill = document.getElementById("dpFill");
    const text = document.getElementById("dpText");
    const remain = document.getElementById("dpRemain");
    if (!fill) return;
    const { subtotal, discount } = window.calcOrderTotals();
    const current = subtotal - discount;
    const progress = Math.min(current / FREE_DELIVERY_THRESHOLD * 100, 100);
    fill.style.width = progress + "%";
    if (current >= FREE_DELIVERY_THRESHOLD) {
        if (text) { text.innerText = "🎁 Бесплатная доставка доступна!"; text.style.color = "var(--neon-green)"; }
        if (remain) remain.innerText = "";
    } else {
        const left = FREE_DELIVERY_THRESHOLD - current;
        if (text) { text.innerText = "До бесплатной доставки"; text.style.color = ""; }
        if (remain) remain.innerText = `ещё ${fmt(left)} ₽`;
    }
};

// ── РАССЫЛКА ──
window.updateNewsletterBanner = function () {
    const banner = document.getElementById("newsletterBanner");
    if (!banner) return;
    const subscribed = localStorage.getItem("vapeNewsletterSub") === "1";
    banner.style.display = subscribed ? "none" : "flex";
};

window.subscribeNewsletter = function () {
    if (localStorage.getItem("vapeNewsletterSub") === "1") {
        window.showToast("Вы уже подписаны ✓");
        return;
    }
    haptic("success");
    localStorage.setItem("vapeNewsletterSub", "1");
    const btn = document.getElementById("nlBtn");
    if (btn) { btn.innerText = "✓ Вы подписаны"; btn.classList.add("subscribed"); btn.disabled = true; }
    const pSub = document.getElementById("profileNewsletterSub");
    if (pSub) pSub.innerText = "✓ Вы подписаны на акции";
    window.showToast("Подписка оформлена! 🎉");
    const su = tgCurrentUser();
    notifyAdmins(
        `📣 Новая подписка на рассылку: ${su && su.username ? "@" + su.username : "Скрыт"} (<code>${su ? su.id : "не определён"}</code>)`
    ).catch(() => {});
    setTimeout(() => {
        const banner = document.getElementById("newsletterBanner");
        if (banner) banner.style.display = "none";
    }, 2500);
};

// ── ИСТОРИЯ ЗАКАЗОВ ──
window.saveOrderToHistory = function (orderData) {
    try {
        const history = storedList("vapeOrders").filter(o => o && typeof o === "object" && Number.isFinite(o.total));
        history.unshift(Object.assign({}, orderData, { _savedAt: Date.now() }));
        if (history.length > 30) history.splice(30);
        localStorage.setItem("vapeOrders", JSON.stringify(history));
    } catch (e) {}
};

window.renderHistoryPage = function () {
    const content = document.getElementById("historyContent");
    if (!content) return;
    const history = storedList("vapeOrders").filter(o => o && typeof o === "object" && Number.isFinite(o.total));
    if (history.length === 0) {
        content.innerHTML = `<div class="order-history-empty"><div class="ohe-icon">🛍️</div><div class="ohe-text">Заказов пока нет</div></div>`;
        return;
    }
    content.innerHTML = "";
    history.forEach(order => {
        const statusMap = {
            "new": { label: "🆕 Новый", cls: "hi-status-new" },
            "accept": { label: "🟡 Принят", cls: "hi-status-accept" },
            "pack": { label: "📦 В сборке", cls: "hi-status-pack" },
            "ship": { label: "🚚 В пути", cls: "hi-status-ship" },
            "done": { label: "✅ Выполнен", cls: "hi-status-done" },
            "cancel": { label: "❌ Отменён", cls: "hi-status-cancel" },
        };
        const st = statusMap[order._status] || statusMap["new"];
        const item = document.createElement("div");
        item.className = "history-item" + (order._status === "done" ? " hi-done" : "") + (order._status === "cancel" ? " hi-cancelled" : "");
        item.innerHTML = `
            <div class="hi-header">
                <span class="hi-order-id">Заказ #${escHtml(order.order_id)}</span>
                <span class="hi-date">${escHtml(order.date)}</span>
            </div>
            <span class="hi-status ${st.cls}">${st.label}</span>
            <div class="hi-total">${fmt(order.total)} ₽</div>
            <div class="hi-items">${escHtml(order.products)}</div>
            <div class="hi-delivery">${escHtml(order.delivery)} · ${escHtml(order.address)}</div>`;
        content.appendChild(item);
    });
};

window.openOrderHistory = function () { window.switchTab("history"); };
window.closeOrderHistory = function () { window.switchTab("catalog"); };

// ── РЕФЕРАЛЬНАЯ СИСТЕМА ──
// Реферальная «личность» = реальный Telegram ID. Именно по нему БОТ начисляет
// награду пригласившему — код из localStorage для этого не годится (его легко
// подделать/очистить). Для гостей без Telegram оставляем случайный код только
// ради отображения.
window.initReferralCode = function () {
    const u = window.tg && window.tg.initDataUnsafe && window.tg.initDataUnsafe.user;
    if (u && u.id) {
        window._myRefId = String(u.id);
    } else {
        let code = localStorage.getItem("vapeRefCode");
        if (!code) {
            code = "VAPE" + Math.random().toString(36).slice(2, 7).toUpperCase();
            localStorage.setItem("vapeRefCode", code);
        }
        window._myRefId = code;
    }
    window._myRefCode = window._myRefId;
    const display = document.getElementById("refCodeDisplay");
    if (display) display.innerText = window._myRefCode;
};

window.checkIncomingReferral = function () {
    const u = window.tg && window.tg.initDataUnsafe && window.tg.initDataUnsafe.user;
    const myId = u && u.id ? String(u.id) : "";
    const startParam = (window.tg && window.tg.initDataUnsafe && window.tg.initDataUnsafe.start_param) || "";
    if (startParam.startsWith("ref_") && !localStorage.getItem("vapeReferredBy")) {
        const refId = startParam.slice(4);
        // защита от само-реферала: нельзя пригласить самого себя
        if (refId && refId !== myId) {
            localStorage.setItem("vapeReferredBy", refId);
            window.referralDiscountActive = true;
            setTimeout(() => window.showToast("🎁 Реферальная скидка 5% применена!"), 800);
        }
    } else if (localStorage.getItem("vapeReferredBy") && !localStorage.getItem("vapeRefUsed")) {
        // повторно скидку не даём, если уже был оплаченный заказ по рефералке
        if (localStorage.getItem("vapeReferredBy") !== myId) window.referralDiscountActive = true;
    }
};

window.openReferral = function () {
    haptic("light");
    window.initReferralCode();
    const stats = document.getElementById("refStats");
    if (stats) {
        const referredBy = localStorage.getItem("vapeReferredBy");
        if (referredBy && !localStorage.getItem("vapeRefUsed")) {
            stats.innerText = "✓ Скидка 5% активна на ваш следующий заказ";
            stats.style.color = "var(--neon-green)";
        } else {
            const inviteCount = parseInt(localStorage.getItem("vapeInviteCount") || "0");
            stats.innerText = inviteCount > 0 ? `Ты пригласил ${inviteCount} ${window.plural(inviteCount, "друга", "друзей", "друзей")}` : "";
            stats.style.color = "var(--text-secondary)";
        }
    }
    document.getElementById("referralPopup").classList.add("active");
    window.setupBackButton(window.closeReferral);
};

window.closeReferral = function () {
    const popup = document.getElementById("referralPopup");
    popup.classList.remove("active");
    const drawer = popup.querySelector(".drawer");
    if (drawer) drawer.style.transform = "";
    window.hideBackButton();
};

// ── ИЗБРАННОЕ ──
window.toggleWishlist = function (productId) {
    haptic("light");
    window.wishlist = window.wishlist || [];
    const idx = window.wishlist.indexOf(productId);
    const snaps = wishPricesGet();
    if (idx === -1) {
        window.wishlist.push(productId);
        const p = window.products.find(x => x.id === productId);
        if (p) snaps[productId] = p.price;  // запоминаем цену для отслеживания снижения
        window.showToast("Добавлено в избранное ♥");
    } else {
        window.wishlist.splice(idx, 1);
        delete snaps[productId];
        window.showToast("Удалено из избранного");
    }
    wishPricesSet(snaps);
    localStorage.setItem("vapeWishlist", JSON.stringify(window.wishlist));
    document.querySelectorAll(`.wish-btn`).forEach(btn => {
        const onclick = btn.getAttribute("onclick") || "";
        if (onclick.includes(`'${productId}'`)) {
            btn.classList.toggle("wished", window.wishlist.includes(productId));
            btn.setAttribute("aria-pressed", String(window.wishlist.includes(productId)));
        }
    });
    const wishTab = document.querySelector('.tab-btn[data-target="wishlist"]');
    if (wishTab) wishTab.style.color = window.wishlist.length > 0 && !wishTab.classList.contains("active") ? "var(--neon-red)" : "";
};

window.renderWishlistPage = function () {
    const content = document.getElementById("wishlistContent");
    if (!content) return;
    window.wishlist = window.wishlist || [];
    if (window.wishlist.length === 0) {
        content.innerHTML = `<div class="order-history-empty"><div class="ohe-icon">♡</div><div class="ohe-text">Список избранного пуст</div></div>`;
        return;
    }
    content.innerHTML = "";
    // #20: "Add all to cart" button
    const addAllBtn = document.createElement("button");
    addAllBtn.className = "action-btn structural-success-btn";
    addAllBtn.style.cssText = "margin-bottom:14px;";
    addAllBtn.innerText = "Добавить всё в корзину";
    addAllBtn.onclick = function () {
        haptic("success");
        var added = 0;
        window.wishlist.forEach(function (id) {
            var p = window.products.find(function (x) { return x.id === id; });
            if (!p) return;
            // Only add items without flavors directly; flavored items still need popup
            if ((!p.flavors || !p.flavors.length) && fitsCatalogStock(p, "Стандарт", 1)) {
                var existing = window.cart.find(function (i) { return i.id === p.id && i.flavor === "Стандарт"; });
                if (existing) existing.quantity += 1;
                else window.cart.push({ id: p.id, name: p.name, price: p.price, flavor: "Стандарт", quantity: 1 });
                added++;
            }
        });
        window.updateCartCounters();
        if (added > 0) window.showToast("Добавлено " + added + " " + window.plural(added, "товар", "товара", "товаров") + " в корзину");
        else window.showToast("Товары требуют выбора вкуса — открой каждый");
    };
    content.appendChild(addAllBtn);
    const snaps = wishPricesGet();
    window.wishlist.forEach(id => {
        const p = window.products.find(x => x.id === id);
        if (!p) return;
        const row = document.createElement("div");
        row.className = "wishlist-item";
        const imgSrc = _productImage(p);
        const letter = p.name.charAt(0).toUpperCase();
        const dropped = (p.price > 0 && snaps[id] != null && p.price < snaps[id]);
        const priceHtml = dropped
            ? `<div class="wi-price"><span class="wi-old">${fmt(snaps[id])} ₽</span> <span class="wi-new">${catalogPrice(p)}</span> <span class="wi-drop">🔻 −${fmt(snaps[id] - p.price)}</span></div>`
            : `<div class="wi-price">${catalogPrice(p)}</div>`;
        row.innerHTML = `
            <div class="wi-img">${imgSrc ? `<img src="${imgSrc}" class="${p.image ? "" : "category-art"}" alt="${escHtml(p.name)}" loading="lazy" decoding="async" onerror="this.parentElement.innerText='${letter}'">` : letter}</div>
            <div class="wi-info">
                <div class="wi-name">${p.name}</div>
                <div class="wi-brand">${p.brand || ""}</div>
                ${priceHtml}
            </div>
            <button class="fc-add" onclick="window.switchTab('catalog');setTimeout(()=>window.handleCardClick('${p.id}'),300)">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
            </button>`;
        content.appendChild(row);
    });
    // клиент увидел изменения — обновляем снапшоты на текущие цены
    window.wishlist.forEach(id => {
        const p = window.products.find(x => x.id === id);
        if (p) snaps[id] = p.price;
    });
    wishPricesSet(snaps);
};

window.openWishlist = function () { window.switchTab("wishlist"); };
window.closeWishlist = function () { window.switchTab("catalog"); };

// ── ФИЛЬТРЫ И СОРТИРОВКА ──
window.selectFilterChip = function (el, type, value) {
    haptic("select");
    if (type === "sort") {
        window.currentSort = (window.currentSort === value) ? "default" : value;
    } else {
        window.currentFilter = (window.currentFilter === value) ? null : value;
    }
    window.updateFilterChips();
    window.filterVapeProducts();
    window.scrollTo({ top: 0, behavior: "smooth" });
};

window.resetFilters = function () {
    haptic("select");
    window.currentSort = "default";
    window.currentFilter = null;
    window._activeBrand = null;
    window._renderBrandChips();
    window.updateFilterChips();
    window.filterVapeProducts();
    window.scrollTo({ top: 0, behavior: "smooth" });
};

window.updateFilterChips = function () {
    document.querySelectorAll(".filter-chip").forEach(b => b.classList.remove("active"));
    if (window.currentSort === "default" && !window.currentFilter) {
        document.querySelector(".filter-chip[data-reset]") && document.querySelector(".filter-chip[data-reset]").classList.add("active");
    } else {
        document.querySelectorAll(`.filter-chip[data-value="${window.currentSort}"], .filter-chip[data-value="${window.currentFilter}"]`).forEach(b => b.classList.add("active"));
    }
};

// ── ВОЗРАСТНОЙ ГЕЙТ 18+ ──
window.ageVerified = function () { return localStorage.getItem("vapeAgeVerified") === "1"; };

window.showAgeGate = function () {
    const g = document.getElementById("ageGate");
    if (!g) return;
    g.style.display = "flex";
    requestAnimationFrame(() => g.classList.add("active"));
};

window.confirmAge = function () {
    haptic("success");
    localStorage.setItem("vapeAgeVerified", "1");
    const g = document.getElementById("ageGate");
    if (g) {
        g.classList.remove("active");
        setTimeout(() => { g.style.display = "none"; }, 350);
    }
    window.checkOnboarding();  // онбординг — только после подтверждения возраста
};

window.denyAge = function () {
    haptic("error");
    const box = document.getElementById("ageGateBox");
    if (box) box.innerHTML =
        '<div class="ob-emoji">🚫</div>' +
        '<div class="ob-title">Доступ запрещён</div>' +
        '<div class="ob-sub">Магазин доступен только лицам старше 18 лет.<br>Возвращайтесь, когда вам исполнится 18.</div>';
};

// ── ТАЙМЕР АКЦИИ НА HERO-БАННЕРЕ (отсчёт до конца дня) ──
window.startHeroTimer = function () {
    const elH = document.getElementById("htH");
    const elM = document.getElementById("htM");
    const elS = document.getElementById("htS");
    if (!elH || !elM || !elS) return;
    const pad = n => String(n).padStart(2, "0");
    let prevDiff = -1;
    function tick() {
        const now = new Date();
        const diff = Math.max(0, Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59) - now) / 1000));
        if (diff !== prevDiff) {
            prevDiff = diff;
            elH.textContent = pad(Math.floor(diff / 3600));
            elM.textContent = pad(Math.floor((diff % 3600) / 60));
            elS.textContent = pad(diff % 60);
        }
        window._heroRafId = requestAnimationFrame(tick);
    }
    if (window._heroRafId) cancelAnimationFrame(window._heroRafId);
    if (window._heroTimerInt) { clearInterval(window._heroTimerInt); window._heroTimerInt = null; }
    window._heroRafId = requestAnimationFrame(tick);
};

// ── ОНБОРДИНГ ──
window.checkOnboarding = function () {
    if (localStorage.getItem("vapeOnboarded")) return;
    const overlay = document.getElementById("onboardingOverlay");
    if (overlay) setTimeout(() => overlay.classList.add("active"), 500);
};

window.closeOnboarding = function () {
    haptic("success");
    localStorage.setItem("vapeOnboarded", "1");
    const overlay = document.getElementById("onboardingOverlay");
    if (overlay) {
        overlay.classList.remove("active");
        setTimeout(() => { overlay.style.display = "none"; }, 400);
    }
};

// ── SWIPE TO CLOSE ──
window.initSwipeToClose = function () {
    const closeMap = {
        "productPopup":  () => window.closeVapePopup(),
        "cartPopup":     () => window.closeVapeCart(),
        "referralPopup": () => window.closeReferral(),
        "specialOrderPopup": () => window.closeSpecialOrder(),
        "vpnStorePopup": () => window.closeVpnStore(),
    };
    document.querySelectorAll(".overlay").forEach(overlay => {
        const drawer = overlay.querySelector(".drawer");
        if (!drawer) return;
        let startY = 0, lastY = 0, dragging = false;
        drawer.addEventListener("touchstart", e => {
            if (!e.target.closest(".drawer-handle, .drawer-header")) return;
            startY = e.touches[0].clientY; lastY = startY; dragging = true;
            drawer.style.transition = "none";
        }, { passive: true });
        drawer.addEventListener("touchmove", e => {
            if (!dragging) return;
            lastY = e.touches[0].clientY;
            const dy = Math.max(0, lastY - startY);
            drawer.style.transform = `translateY(${dy}px)`;
        }, { passive: true });
        drawer.addEventListener("touchend", () => {
            if (!dragging) return;
            dragging = false;
            drawer.style.transition = "";
            if (lastY - startY > 100) {
                const fn = closeMap[overlay.id];
                if (fn) {
                    drawer.style.transform = "translateY(100%)";
                    window._swipeCloseTimer = setTimeout(() => {
                        window._swipeCloseTimer = null;
                        fn();
                    }, 200);
                }
            } else {
                drawer.style.transform = "";
            }
        });
        drawer.addEventListener("touchcancel", () => {
            dragging = false;
            drawer.style.transition = "";
            drawer.style.transform = "";
        }, { passive: true });
    });
};

// ── ПОДДЕРЖКА ──
window.openSupport = function () {
    haptic("light");
    const url = "https://t.me/BORO_DOTA";
    if (window.tg && window.tg.openTelegramLink) {
        try { window.tg.openTelegramLink(url); return; } catch(e) {}
    }
    window.open(url, "_blank");
};

// ── ORDER SUCCESS OVERLAY (#17) ──
window.showOrderSuccess = function (orderNum, bonusEarned) {
    var overlay = document.getElementById("orderSuccessOverlay");
    if (!overlay) return;
    var numEl = document.getElementById("osoNum");
    var bonusEl = document.getElementById("osoBonus");
    if (numEl) numEl.innerText = "#" + orderNum;
    if (bonusEl) bonusEl.innerText = bonusEarned ? "Ожидается +" + bonusEarned + " баллов после подтверждения" : "";
    overlay.style.display = "flex";
    haptic("success");
};

window.closeOrderSuccess = function () {
    var overlay = document.getElementById("orderSuccessOverlay");
    if (overlay) overlay.style.display = "none";
    // sendData вызывается только при оформлении из кнопки клавиатуры бота.
    window._pendingOrderLog = null;
    window.updateCartCounters();
    window.closeVapeCart();
};

window.shareReferral = function () {
    haptic("medium");
    if (!window._myRefId) window.initReferralCode();
    const refId = window._myRefId || window._myRefCode || "VAPESHOP";
    const botName = "vapebazar_bot";
    // startapp открывает Mini App и передаёт ref_<id> в start_param — так скидка
    // 5% применяется у друга автоматически, а бот узнаёт, кто кого пригласил.
    const shareUrl = `https://t.me/${botName}?startapp=ref_${refId}`;
    const text = `🛍 Заходи в VAPEBAZAR — лучший вейп-магазин!\nПо моей ссылке получишь скидку 5% на первый заказ 🎁`;
    if (window.tg && window.tg.openTelegramLink) {
        try {
            window.tg.openTelegramLink(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(text)}`);
            const count = parseInt(localStorage.getItem("vapeInviteCount") || "0");
            localStorage.setItem("vapeInviteCount", count + 1);
            return;
        } catch (e) {}
    }
    if (navigator.share) {
        navigator.share({ title: "VAPEBAZAR", text, url: shareUrl }).catch(() => {});
    } else {
        navigator.clipboard && navigator.clipboard.writeText(shareUrl)
            .then(() => window.showToast("Ссылка скопирована!"))
            .catch(() => window.showToast("Скопируй: " + shareUrl));
    }
};

// ── #5 ФИЛЬТР ПО БРЕНДУ ──
window.setBrandFilter = function(brand) {
    haptic("select");
    window._activeBrand = (window._activeBrand === brand) ? null : brand;
    window._renderBrandChips();
    window.filterVapeProducts();
    window.scrollTo({ top: 0, behavior: "smooth" });
};

window._renderBrandChips = function() {
    const row = document.getElementById("brandFilterRow");
    if (!row) return;
    const brands = [];
    (window.products || []).forEach(p => { if (p.brand && !brands.includes(p.brand)) brands.push(p.brand); });
    brands.sort();
    const all = [null, ...brands];
    row.innerHTML = all.map(b => {
        const isActive = (b === null && window._activeBrand === null) || (b === window._activeBrand);
        const label = b === null ? "Все бренды" : b;
        return `<button class="filter-chip${isActive ? " active" : ""}" onclick="window.setBrandFilter(${b === null ? "null" : "'" + b.replace(/'/g, "\\'") + "'"})">${label}</button>`;
    }).join("");
};

// ── #8 СОХРАНЁННЫЕ АДРЕСА ──
window._renderSavedAddrs = function() {
    const row = document.getElementById('savedAddrsRow');
    const addrEl = document.getElementById('deliveryAddress');
    if (!row || !addrEl) return;
    const addrs = storedList("vapeSavedAddrs").filter(a => typeof a === "string");
    if (addrs.length === 0) { row.style.display = 'none'; return; }
    row.style.display = 'flex';
    row.replaceChildren();
    addrs.forEach((address, index) => {
        const chip = document.createElement("span");
        chip.className = "saved-addr-chip";
        const select = document.createElement("button");
        select.type = "button";
        select.textContent = address.length > 22 ? address.slice(0, 20) + "…" : address;
        select.title = address;
        select.onclick = () => { addrEl.value = address; };
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "×";
        remove.setAttribute("aria-label", "Удалить адрес: " + address);
        remove.onclick = () => window._deleteSavedAddr(index);
        chip.append(select, remove);
        row.appendChild(chip);
    });
};
window._deleteSavedAddr = function(i) {
    const addrs = storedList("vapeSavedAddrs").filter(a => typeof a === "string");
    addrs.splice(i, 1);
    localStorage.setItem('vapeSavedAddrs', JSON.stringify(addrs));
    window._renderSavedAddrs();
};

// ── #11 ПОМЕТКИ К ТОВАРУ В КОРЗИНЕ ──
window._toggleCartNote = function(idx) {
    var inp = document.getElementById('cartNote_' + idx);
    if (!inp) return;
    var show = inp.style.display === 'none';
    inp.style.display = show ? 'block' : 'none';
    if (show) inp.focus();
};
window._setCartNote = function(idx, val) {
    if (window.cart[idx]) {
        window.cart[idx].note = val.slice(0, 160);
        localStorage.setItem("vapeCart", JSON.stringify(window.cart));
    }
};

// ── УВЕЛИЧЕНИЕ ИЗОБРАЖЕНИЙ (IMAGE ZOOM) ──
window.initImageZoom = function() {
    document.addEventListener('click', function(e) {
        if (!e.target.matches('.product-img, .popup-image-center .product-img')) return;
        if (e.target.style.display === 'none') return;

        const src = e.target.src;
        if (!src || src.includes('data:')) return;

        // Создаём модальное окно для просмотра
        const lightbox = document.createElement('div');
        lightbox.className = 'image-lightbox';
        lightbox.innerHTML = `
            <div class="lightbox-overlay"></div>
            <div class="lightbox-container">
                <button class="lightbox-close">✕</button>
                <img src="${src}" alt="Увеличенное изображение" class="lightbox-image">
                <div class="lightbox-controls">
                    <button class="lightbox-zoom-out">−</button>
                    <span class="lightbox-zoom-level">100%</span>
                    <button class="lightbox-zoom-in">+</button>
                </div>
            </div>
        `;
        document.body.appendChild(lightbox);

        // Анимация появления
        requestAnimationFrame(() => lightbox.classList.add('active'));

        let zoom = 100;
        const img = lightbox.querySelector('.lightbox-image');
        const level = lightbox.querySelector('.lightbox-zoom-level');

        lightbox.querySelector('.lightbox-zoom-in').addEventListener('click', () => {
            zoom = Math.min(zoom + 10, 200);
            img.style.transform = `scale(${zoom / 100})`;
            level.textContent = zoom + '%';
        });

        lightbox.querySelector('.lightbox-zoom-out').addEventListener('click', () => {
            zoom = Math.max(zoom - 10, 100);
            img.style.transform = `scale(${zoom / 100})`;
            level.textContent = zoom + '%';
        });

        const closeLightbox = () => {
            lightbox.classList.remove('active');
            setTimeout(() => lightbox.remove(), 300);
        };

        lightbox.querySelector('.lightbox-close').addEventListener('click', closeLightbox);
        lightbox.querySelector('.lightbox-overlay').addEventListener('click', closeLightbox);

        // Закрытие по Escape
        const escHandler = (e) => {
            if (e.key === 'Escape') {
                closeLightbox();
                document.removeEventListener('keydown', escHandler);
            }
        };
        document.addEventListener('keydown', escHandler);
    });
};

// ── TOUCH GESTURES (СВАЙП ДЛЯ КАРУСЕЛИ) ──
window.initTouchGestures = function() {
    const carousels = document.querySelectorAll('.featured-list, .related-list, .categories-container, .filter-bar');

    carousels.forEach(carousel => {
        let startX = 0;
        let currentX = 0;

        carousel.addEventListener('touchstart', (e) => {
            startX = e.touches[0].clientX;
            currentX = startX;
        }, { passive: true });

        carousel.addEventListener('touchmove', (e) => {
            currentX = e.touches[0].clientX;
        }, { passive: true });

        carousel.addEventListener('touchend', () => {
            const diff = startX - currentX;
            if (Math.abs(diff) > 50) {
                if (diff > 0) {
                    // Свайп влево
                    carousel.scrollBy({ left: 100, behavior: 'smooth' });
                } else {
                    // Свайп вправо
                    carousel.scrollBy({ left: -100, behavior: 'smooth' });
                }
            }
        });
    });
};

// ── ПЛАВНАЯ АНИМАЦИЯ ЗАГРУЗКИ КОНТЕНТА ──
window.animateContentIn = function(element) {
    if (!element) return;
    element.style.opacity = '0';
    element.style.transform = 'translateY(8px)';

    requestAnimationFrame(() => {
        element.style.transition = 'opacity 0.3s ease-out, transform 0.3s ease-out';
        element.style.opacity = '1';
        element.style.transform = 'translateY(0)';
    });
};

// ── PRELOAD ИЗОБРАЖЕНИЙ ДЛЯ ПРОИЗВОДИТЕЛЬНОСТИ ──
window.preloadImages = function(urls) {
    if (!Array.isArray(urls)) return;
    urls.forEach(url => {
        if (!url || typeof url !== 'string') return;
        const img = new Image();
        img.src = url;
    });
};

// ── GUIDE / TUTORIAL ДЛЯ НОВЫХ ПОЛЬЗОВАТЕЛЕЙ ──
window.showOnboardingGuide = function() {
    // Показываем гайд только при первом визите
    const hasSeenGuide = localStorage.getItem('vapeSeenGuide');
    if (hasSeenGuide) return;

    const guide = document.createElement('div');
    guide.className = 'onboarding-guide';
    guide.innerHTML = `
        <div class="onboarding-overlay"></div>
        <div class="onboarding-container">
            <button class="onboarding-close" onclick="this.closest('.onboarding-guide').remove();localStorage.setItem('vapeSeenGuide','1')">✕</button>
            <div class="onboarding-steps">
                <div class="onboarding-step active" data-step="1">
                    <div class="onboarding-emoji">🛍️</div>
                    <h2>Добро пожаловать в VAPEBAZAR!</h2>
                    <p>Выбирай товары, собирай баллы и становись VIP. Начни с каталога →</p>
                </div>
                <div class="onboarding-step" data-step="2">
                    <div class="onboarding-emoji">💎</div>
                    <h2>Копи баллы</h2>
                    <p><b>+5%</b> баллов за каждый заказ. Минимум 100 баллов = 100₽ скидка</p>
                </div>
                <div class="onboarding-step" data-step="3">
                    <div class="onboarding-emoji">👑</div>
                    <h2>Стань VIP</h2>
                    <p>Сделай 10 заказов = VIP бесплатно. Или 299₽/месяц. Скидка -5% на всё!</p>
                </div>
                <div class="onboarding-step" data-step="4">
                    <div class="onboarding-emoji">🎁</div>
                    <h2>Приглаши друзей</h2>
                    <p>По реф. ссылке: друг получит -50₽, ты получишь +200 баллов</p>
                </div>
            </div>
            <div class="onboarding-nav">
                <button class="onboarding-prev" onclick="window._guidePrev()">← Назад</button>
                <div class="onboarding-dots">
                    <span class="dot active" data-step="1" onclick="window._guideGo(1)"></span>
                    <span class="dot" data-step="2" onclick="window._guideGo(2)"></span>
                    <span class="dot" data-step="3" onclick="window._guideGo(3)"></span>
                    <span class="dot" data-step="4" onclick="window._guideGo(4)"></span>
                </div>
                <button class="onboarding-next" onclick="window._guideNext()">Далее →</button>
            </div>
            <button class="onboarding-done" onclick="this.closest('.onboarding-guide').remove();localStorage.setItem('vapeSeenGuide','1')">Начать!</button>
        </div>
    `;

    document.body.appendChild(guide);
    requestAnimationFrame(() => guide.classList.add('active'));

    window._currentGuideStep = 1;
};

window._guideNext = function() {
    if (window._currentGuideStep < 4) {
        window._guideGo(window._currentGuideStep + 1);
    }
};

window._guidePrev = function() {
    if (window._currentGuideStep > 1) {
        window._guideGo(window._currentGuideStep - 1);
    }
};

window._guideGo = function(step) {
    const guide = document.querySelector('.onboarding-guide');
    if (!guide) return;

    guide.querySelectorAll('.onboarding-step').forEach(s => s.classList.remove('active'));
    guide.querySelectorAll('.onboarding-step[data-step="' + step + '"]').forEach(s => s.classList.add('active'));

    guide.querySelectorAll('.dot').forEach(d => d.classList.remove('active'));
    guide.querySelectorAll('.dot[data-step="' + step + '"]').forEach(d => d.classList.add('active'));

    window._currentGuideStep = step;
};

// ── TIPS И TOOLTIPS ──
window.showTip = function(text, duration = 3000) {
    const tip = document.createElement('div');
    tip.className = 'floating-tip';
    tip.innerHTML = `<div class="tip-icon">💡</div><div class="tip-text">${escHtml(text)}</div>`;
    document.body.appendChild(tip);

    requestAnimationFrame(() => tip.classList.add('show'));

    setTimeout(() => {
        tip.classList.remove('show');
        setTimeout(() => tip.remove(), 300);
    }, duration);
};

// Инициализация интерактивных функций при загрузке
document.addEventListener('DOMContentLoaded', () => {
    window.initImageZoom();
    window.initTouchGestures();
    // Preload избранные товары
    const featured = window.products.filter(p => ["pod_aegis_hero_5", "pod_xros_5_mini", "dis_lost_mary_30000", "liq_anarhia_v2_brand"].includes(p.id));
    window.preloadImages(featured.filter(p => p.image).map(p => "img/" + p.image));
    // Возрастной экран и промокод уже показаны выше. Не перекрываем их вторым гайдом.
});
