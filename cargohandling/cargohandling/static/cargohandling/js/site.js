"use strict";

// Ротация работает, пока вкладка видима и имеет фокус.
const bannerSection = document.querySelector("[data-banner-interval]");
if (bannerSection) {
    const banners = [...bannerSection.querySelectorAll(".banner")];
    const interval = Number(bannerSection.dataset.bannerInterval) * 1000;
    let current = 0;
    let timer;

    function showBanner(index) {
        current = (index + banners.length) % banners.length;
        banners.forEach((banner, i) => { banner.hidden = i !== current; });
        document.querySelector("#banner-position").textContent = `${current + 1} / ${banners.length}`;
    }

    function restartBanners() {
        clearInterval(timer);
        if (document.hasFocus() && !document.hidden && banners.length > 1) {
            timer = setInterval(() => showBanner(current + 1), interval);
        }
    }

    bannerSection.classList.add("rotating");
    bannerSection.querySelector(".banner-controls").hidden = false;
    document.querySelector("#banner-prev").addEventListener("click", () => {
        showBanner(current - 1);
        restartBanners();
    });
    document.querySelector("#banner-next").addEventListener("click", () => {
        showBanner(current + 1);
        restartBanners();
    });
    window.addEventListener("focus", restartBanners);
    window.addEventListener("blur", () => clearInterval(timer));
    document.addEventListener("visibilitychange", restartBanners);
    showBanner(0);
    restartBanners();
}

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
if (!reducedMotion.matches && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add("revealed");
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.15 });
    document.querySelectorAll("main img:not(.hero-photo):not(.banner img)").forEach(img => {
        img.classList.add("scroll-image");
        observer.observe(img);
    });
}

document.querySelectorAll(".service-grid > li, .contact-card").forEach(card => {
    card.classList.add("depth-card");
    card.addEventListener("pointermove", event => {
        if (event.pointerType !== "mouse" || reducedMotion.matches) return;
        const rect = card.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width - 0.5;
        const y = (event.clientY - rect.top) / rect.height - 0.5;
        card.style.transform = `perspective(700px) rotateX(${-y * 10}deg) rotateY(${x * 10}deg)`;
    });
    card.addEventListener("pointerleave", () => { card.style.transform = ""; });
});

const birthForm = document.querySelector("#birth-form");
const birthInput = document.querySelector("#birth-date");
const today = new Date();
const dateString = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
birthInput.max = dateString(today);
birthInput.min = "1900-01-01";
birthForm.addEventListener("submit", event => {
    event.preventDefault();
    const [year, month, day] = birthInput.value.split("-").map(Number);
    const birth = new Date(year, month - 1, day);
    const now = new Date();
    let age = now.getFullYear() - year;
    if (now.getMonth() < month - 1 || (now.getMonth() === month - 1 && now.getDate() < day)) age--;
    const result = document.querySelector("#birth-result");
    result.textContent = `Полных лет: ${age}.`;
    if (age < 18) {
        alert("Для использования сайта необходимо разрешение родителей.");
    } else {
        result.textContent += " День рождения: " + birth.toLocaleDateString("ru-RU", { weekday: "long" }) + ".";
    }
});

// Абсолютный срок в sessionStorage переживает обновления и переходы.
const countdown = document.querySelector("#visit-countdown");
let deadline = Date.now() + 60 * 60 * 1000;
try {
    const saved = Number(sessionStorage.getItem("visit-deadline"));
    if (Number.isFinite(saved) && saved > 0) deadline = saved;
    sessionStorage.setItem("visit-deadline", String(deadline));
} catch {
    countdown.title = "Хранилище браузера недоступно. После обновления таймер начнётся заново.";
}
function updateCountdown() {
    const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    countdown.textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
    return seconds;
}
updateCountdown();
const countdownTimer = setInterval(() => {
    if (updateCountdown() === 0) clearInterval(countdownTimer);
}, 1000);

const promoForm = document.querySelector("#promo-form");
if (promoForm) {
    let pending = false;
    promoForm.addEventListener("submit", async event => {
        event.preventDefault();
        if (pending) return;
        pending = true;
        const controls = [...promoForm.querySelectorAll("button")];
        const result = document.querySelector("#promo-result");
        controls.forEach(button => { button.disabled = true; });
        try {
            const response = await fetch(promoForm.action, { method: "POST", body: new FormData(promoForm) });
            if (!response.ok) throw new Error("Не удалось проверить промокод.");
            const data = await response.json();
            document.querySelector("#cart-discount").textContent = data.discount;
            document.querySelector("#cart-total").textContent = data.total;
            result.textContent = data.message;
        } catch {
            result.textContent = "Ошибка связи. Повторите проверку промокода.";
        } finally {
            pending = false;
            controls.forEach(button => { button.disabled = false; });
        }
    });
    document.querySelector("#promo-clear").addEventListener("click", () => {
        promoForm.elements.code.value = "";
        promoForm.requestSubmit();
    });
}
