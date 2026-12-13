"use strict";

const sizeInput = document.querySelector("#matrix-size");
const limitInput = document.querySelector("#selection-limit");
const matrixContainer = document.querySelector("#matrix-container");
const matrixMessage = document.querySelector("#matrix-message");
let matrix = [];
let selected = [];
const randomNumber = () => Math.floor(Math.random() * 100);

function clearSelection() {
    selected = matrix.map(row => row.map(() => false));
}

function renderMatrix() {
    const table = document.createElement("table");
    table.className = "matrix-table";
    const caption = table.createCaption();
    caption.textContent = `Таблица ${matrix.length} × ${matrix[0].length}`;
    const body = table.createTBody();
    matrix.forEach((row, r) => {
        const tr = body.insertRow();
        row.forEach((number, c) => {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = number;
            button.dataset.row = r;
            button.dataset.column = c;
            button.setAttribute("aria-label", `Строка ${r + 1}, столбец ${c + 1}: ${number}`);
            button.setAttribute("aria-pressed", String(selected[r][c]));
            if (selected[r][c]) button.className = number % 2 === 0 ? "selected-even" : "selected-odd";
            tr.insertCell().append(button);
        });
    });
    matrixContainer.replaceChildren(table);
    document.querySelector("#matrix-row").disabled = matrix.length >= 20;
    document.querySelector("#matrix-column").disabled = matrix[0].length >= 20;
}

function createMatrix() {
    matrix = Array.from({ length: Number(sizeInput.value) }, () =>
        Array.from({ length: Number(sizeInput.value) }, randomNumber));
    clearSelection();
    renderMatrix();
    matrixMessage.textContent = "Создана новая таблица.";
}

document.querySelector("#matrix-form").addEventListener("submit", event => {
    event.preventDefault();
    createMatrix();
});

matrixContainer.addEventListener("click", event => {
    const button = event.target.closest("button[data-row]");
    if (!button || !limitInput.reportValidity()) return;
    const r = Number(button.dataset.row);
    const c = Number(button.dataset.column);
    if (!canSelect(selected, r, c, Number(limitInput.value))) {
        matrixMessage.textContent = "Достигнут лимит строки или столбца, либо выделен сосед слева или справа.";
        return;
    }
    selected[r][c] = !selected[r][c];
    button.className = selected[r][c] ? (matrix[r][c] % 2 === 0 ? "selected-even" : "selected-odd") : "";
    button.setAttribute("aria-pressed", String(selected[r][c]));
    matrixMessage.textContent = selected[r][c] ? "Ячейка выделена." : "Выделение снято.";
});

limitInput.addEventListener("input", () => {
    clearSelection();
    renderMatrix();
    matrixMessage.textContent = "Ограничение изменено. Выделение снято.";
});
document.querySelector("#matrix-transpose").addEventListener("click", () => {
    matrix = transpose(matrix);
    // После поворота вертикальные соседи становятся горизонтальными.
    clearSelection();
    renderMatrix();
    matrixMessage.textContent = "Таблица транспонирована. Выделение снято.";
});
document.querySelector("#matrix-row").addEventListener("click", () => {
    if (matrix.length >= 20) return;
    matrix.push(Array.from({ length: matrix[0].length }, randomNumber));
    selected.push(matrix[0].map(() => false));
    renderMatrix();
});
document.querySelector("#matrix-column").addEventListener("click", () => {
    if (matrix[0].length >= 20) return;
    matrix.forEach(row => row.push(randomNumber()));
    selected.forEach(row => row.push(false));
    renderMatrix();
});
createMatrix();

document.querySelector("#delivery-demo").addEventListener("submit", event => {
    event.preventDefault();
    const values = Object.fromEntries([...new FormData(event.target)].map(([key, value]) => [key, Number(value)]));
    const output = [];
    for (const [title, Base, Child] of [
        ["Прототипы", Delivery, ExpressDelivery],
        ["class / extends", DeliveryClass, ExpressDeliveryClass],
    ]) {
        const regular = new Base(values.distance, values.rate);
        const express = new Child(values.distance, values.rate, values.surcharge);
        output.push(title, regular.describe(),
            `Обычная: ${regular.cost().toFixed(2)} BYN, ${regular.hours().toFixed(2)} ч.`,
            `Экспресс: ${express.cost().toFixed(2)} BYN, ${express.hours().toFixed(2)} ч.`);
        express.distance = values.distance + 10;
        output.push(`Сеттер добавил 10 км, геттер вернул ${express.distance} км.`,
            `Стоимость изменённого маршрута: ${express.cost().toFixed(2)} BYN.`);
        express.cost = withDiscount(express.cost, values.discount);
        output.push(`После декоратора со скидкой ${values.discount}%: ${express.cost().toFixed(2)} BYN.`, "");
    }
    document.querySelector("#delivery-output").textContent = output.join("\n");
});

const passengersContainer = document.querySelector("#baggage-passengers");
let passengerId = 0;
function addPassenger(surname = "", items = 1, weight = 1) {
    passengerId++;
    const fieldset = document.createElement("fieldset");
    const legend = document.createElement("legend");
    legend.textContent = "Пассажир " + passengerId;
    fieldset.append(legend);
    const fields = document.createElement("div");
    fields.className = "form-fields";
    fieldset.append(fields);
    for (const [name, caption, value] of [
        ["surname", "Фамилия", surname], ["items", "Количество вещей", items], ["weight", "Общий вес, кг", weight],
    ]) {
        const label = document.createElement("label");
        label.textContent = caption + " ";
        const input = document.createElement("input");
        input.name = name;
        input.id = `passenger-${passengerId}-${name}`;
        label.htmlFor = input.id;
        input.required = true;
        input.value = value;
        if (name === "surname") {
            input.type = "text";
            input.maxLength = 100;
            input.pattern = ".*\\S.*";
        } else {
            input.type = "number";
            input.min = name === "items" ? "1" : "0.01";
            input.max = "100000";
            input.step = name === "items" ? "1" : "0.01";
        }
        fields.append(label, input);
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Удалить пассажира";
    remove.addEventListener("click", () => {
        fieldset.remove();
        document.querySelector("#baggage-result").textContent = "";
    });
    fieldset.append(remove);
    passengersContainer.append(fieldset);
}
document.querySelector("#baggage-add").addEventListener("click", () => addPassenger());
document.querySelector("#baggage-form").addEventListener("input", () => {
    document.querySelector("#baggage-result").textContent = "";
});
document.querySelector("#baggage-form").addEventListener("submit", event => {
    event.preventDefault();
    // Ассоциативный массив: ключ пассажира -> объект со сведениями о багаже.
    const passengers = {};
    passengersContainer.querySelectorAll("fieldset").forEach((fields, i) => {
        passengers[i] = {
            surname: fields.querySelector('[name="surname"]').value.trim(),
            items: Number(fields.querySelector('[name="items"]').value),
            weight: Number(fields.querySelector('[name="weight"]').value),
        };
    });
    const result = document.querySelector("#baggage-result");
    const people = Object.values(passengers);
    if (!people.length) {
        result.textContent = "Добавьте хотя бы одного пассажира.";
        return;
    }
    const { average, matches } = baggageMatches(people);
    const lines = [`Общий средний вес вещи: ${average.toFixed(3)} кг.`];
    matches.forEach(person => lines.push(
        `${person.surname}: ${(person.weight / person.items).toFixed(3)} кг на вещь.`));
    if (!matches.length) lines.push("Подходящих пассажиров нет.");
    result.textContent = lines.join("\n");
});
addPassenger("Иванов", 2, 10);
addPassenger("Петров", 3, 15.9);
addPassenger("Сидоров", 1, 6);
