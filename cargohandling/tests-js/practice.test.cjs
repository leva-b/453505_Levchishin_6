const test = require("node:test");
const assert = require("node:assert/strict");
const logic = require("../cargohandling/static/cargohandling/js/practice-logic.js");

test("Транспонирование прямоугольной таблицы после добавления строки", () => {
    const source = [[1, 2], [3, 4], [5, 6]];
    assert.deepEqual(logic.transpose(source), [[1, 3, 5], [2, 4, 6]]);
    assert.deepEqual(logic.transpose(logic.transpose(source)), source);
});

test("Лимиты строки, столбца, соседи и повторное снятие выделения", () => {
    const selected = [[true, false, false], [false, false, false], [false, false, true]];
    assert.equal(logic.canSelect(selected, 0, 0, 1), true);
    assert.equal(logic.canSelect(selected, 0, 1, 3), false);
    assert.equal(logic.canSelect(selected, 0, 2, 1), false);
    assert.equal(logic.canSelect(selected, 1, 0, 1), false);
    assert.equal(logic.canSelect(selected, 1, 1, 1), true);
});

test("Вариант 6 учитывает число вещей, а не среднее по пассажирам", () => {
    const result = logic.baggageMatches([
        {surname: "А", items: 1, weight: 1},
        {surname: "Б", items: 9, weight: 18},
    ]);
    assert.equal(result.average, 1.9);
    assert.deepEqual(result.matches.map(person => person.surname), ["Б"]);
    const boundary = logic.baggageMatches([
        {surname: "А", items: 1, weight: 5},
        {surname: "Б", items: 1, weight: 5.6},
    ]);
    assert.equal(boundary.matches.length, 2);
    assert.equal(logic.baggageMatches([
        {items: 1, weight: 1}, {items: 1, weight: 10},
    ]).matches.length, 0);
});

test("Обе реализации наследуют методы и применяют декоратор после сеттера", () => {
    for (const [Base, Child] of [[logic.Delivery, logic.ExpressDelivery],
        [logic.DeliveryClass, logic.ExpressDeliveryClass]]) {
        const delivery = new Child(120, 2, 30);
        assert.ok(delivery instanceof Base);
        assert.equal(delivery.cost(), 270);
        delivery.distance = 130;
        assert.equal(delivery.cost(), 290);
        assert.equal(delivery.hours(), 130 / 80);
        assert.match(delivery.describe(), /130/);
        delivery.cost = logic.withDiscount(delivery.cost, 10);
        assert.equal(delivery.cost(), 261);
        assert.throws(() => { delivery.distance = -1; });
    }
});
