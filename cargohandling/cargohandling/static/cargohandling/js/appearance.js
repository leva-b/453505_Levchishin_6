"use strict";

// Элементы настройки создаются после включения флажка.
const appearanceToggle = document.querySelector("#appearance-toggle");
const appearanceForm = document.querySelector("#appearance-form");
const appearanceControls = document.querySelector("#appearance-controls");
const appearanceKey = "cargo-appearance";
const defaults = { size: 100, primary: "", background: "" };
const palette = getComputedStyle(document.documentElement);
const originalColors = {
    primary: palette.getPropertyValue("--plum").trim(),
    background: palette.getPropertyValue("--page").trim(),
};
let appearance = { ...defaults };
const appearanceDialog = document.querySelector("#appearance-dialog");
const openSettings = document.querySelector("#appearance-open");
if (!("commandForElement" in openSettings)) {
    openSettings.addEventListener("click", () => appearanceDialog.showModal());
}
const heroPhoto = document.querySelector(".hero-photo");
const scheme = document.querySelector('iframe[src$="delivery-scheme.html"]');

function updateScheme() {
    const body = scheme?.contentDocument?.body;
    if (!body) return;
    body.style.fontSize = appearanceToggle.checked ? appearance.size + "%" : "";
    body.style.color = appearance.primary;
    body.style.backgroundColor = appearance.background;
}

function applyAppearance() {
    const body = document.body;
    const enabled = appearanceToggle.checked;
    body.classList.toggle("reader-active", enabled);
    body.style.setProperty("--reader-scale", enabled ? appearance.size / 100 : "");
    document.documentElement.style.setProperty("--theme-primary", appearance.primary);
    document.documentElement.style.setProperty("--theme-background", appearance.background);
    updateScheme();
}

// Высота фотографии на главной зависит от высоты соседнего текста.
function measureHero() {
    heroPhoto.style.height = "";
    document.body.style.removeProperty("--reader-scale");
    if (appearanceToggle.checked) heroPhoto.style.height = heroPhoto.offsetHeight + "px";
    applyAppearance();
}

function saveAppearance() {
    try {
        if (appearanceToggle.checked) {
            sessionStorage.setItem(appearanceKey, JSON.stringify(appearance));
        } else {
            sessionStorage.removeItem(appearanceKey);
        }
    } catch {
        // При отключённом хранилище настройки действуют на текущей странице.
    }
}

function renderAppearance() {
    appearanceControls.replaceChildren();
    appearanceControls.hidden = !appearanceToggle.checked;
    if (!appearanceToggle.checked) appearance = { ...defaults };
    if (heroPhoto) measureHero();
    else applyAppearance();
    if (!appearanceToggle.checked) return;

    for (const [name, caption] of [
        ["size", "Размер текста"], ["primary", "Цвет шапки и основного текста"],
        ["background", "Фон страницы"],
    ]) {
        const label = document.createElement("label");
        const input = document.createElement("input");
        label.textContent = caption + " ";
        input.name = name;
        input.type = name === "size" ? "range" : "color";
        if (name === "size") {
            input.min = "80";
            input.max = "150";
            input.step = "1";
        }
        input.defaultValue = appearance[name] || originalColors[name];
        label.append(input);
        if (name === "size") {
            const value = document.createElement("span");
            value.textContent = appearance.size + "%";
            label.append(" ", value);
        }
        appearanceControls.append(label);
    }
}

function applyFormValues() {
    if (appearanceToggle.checked) {
        const fields = appearanceForm.elements;
        appearance.size = fields.size.valueAsNumber;
        appearanceControls.querySelector("span").textContent = appearance.size + "%";
        for (const name of ["primary", "background"]) {
            const input = fields.namedItem(name);
            if (appearance[name] || input.value !== input.defaultValue) appearance[name] = input.value;
        }
    }
    applyAppearance();
    saveAppearance();
}

appearanceToggle.addEventListener("change", () => {
    renderAppearance();
    saveAppearance();
});
appearanceControls.addEventListener("input", applyFormValues);
appearanceControls.addEventListener("change", applyFormValues);
appearanceForm.addEventListener("submit", applyFormValues);
scheme?.addEventListener("load", updateScheme);
if (heroPhoto) {
    window.addEventListener("resize", measureHero);
    heroPhoto.addEventListener("load", measureHero);
    document.fonts.ready.then(measureHero);
}

function restoreAppearance() {
    try {
        const saved = JSON.parse(sessionStorage.getItem(appearanceKey));
        appearanceToggle.checked = Boolean(saved);
        appearance = { ...defaults, ...saved };
        if (saved && !("primary" in saved)) {
            // Перенос настроек из формы с отдельными цветами шапки и текста.
            appearance = {
                size: saved.size ?? defaults.size,
                primary: (saved.headerColors && saved.headerBackground) || (saved.colors && saved.text) || "",
                background: (saved.colors && saved.background) || "",
            };
        }
    } catch {
        appearanceToggle.checked = false;
    }
    renderAppearance();
}
restoreAppearance();
window.addEventListener("pageshow", event => {
    if (event.persisted) restoreAppearance();
});
