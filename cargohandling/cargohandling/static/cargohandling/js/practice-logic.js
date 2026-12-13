"use strict";

function transpose(matrix) {
    return matrix[0].map((_, column) => matrix.map(row => row[column]));
}

function canSelect(selected, row, column, limit) {
    if (selected[row][column]) return true;
    const rowCount = selected[row].filter(Boolean).length;
    const columnCount = selected.filter(line => line[column]).length;
    return rowCount < limit && columnCount < limit
        && !selected[row][column - 1] && !selected[row][column + 1];
}

function baggageMatches(passengers) {
    const items = passengers.reduce((sum, person) => sum + person.items, 0);
    const weight = passengers.reduce((sum, person) => sum + person.weight, 0);
    const average = weight / items;
    const matches = passengers.filter(person =>
        Math.abs(person.weight / person.items - average) <= 0.3 + 1e-9);
    return { average, matches };
}

function positive(value) {
    if (!Number.isFinite(value) || value <= 0) throw new Error("Введите положительное число.");
    return value;
}

// Первый вариант: функции-конструкторы и цепочка прототипов.
function Delivery(distance, rate) {
    this.distance = distance;
    this.rate = positive(rate);
}

Object.defineProperty(Delivery.prototype, "distance", {
    get() { return this._distance; },
    set(value) { this._distance = positive(value); },
});
Delivery.prototype.cost = function () { return this.distance * this.rate; };
Delivery.prototype.hours = function () { return this.distance / 60; };
Delivery.prototype.describe = function () { return `Перевозка на ${this.distance} км`; };

function ExpressDelivery(distance, rate, surcharge) {
    Delivery.call(this, distance, rate);
    this.surcharge = positive(surcharge);
}
ExpressDelivery.prototype = Object.create(Delivery.prototype);
ExpressDelivery.prototype.constructor = ExpressDelivery;
ExpressDelivery.prototype.cost = function () {
    return Delivery.prototype.cost.call(this) + this.surcharge;
};
ExpressDelivery.prototype.hours = function () { return this.distance / 80; };

// Второй вариант: class и extends.
class DeliveryClass {
    constructor(distance, rate) {
        this.distance = distance;
        this.rate = positive(rate);
    }
    get distance() { return this._distance; }
    set distance(value) { this._distance = positive(value); }
    cost() { return this.distance * this.rate; }
    hours() { return this.distance / 60; }
    describe() { return `Перевозка на ${this.distance} км`; }
}

class ExpressDeliveryClass extends DeliveryClass {
    constructor(distance, rate, surcharge) {
        super(distance, rate);
        this.surcharge = positive(surcharge);
    }
    cost() { return super.cost() + this.surcharge; }
    hours() { return this.distance / 80; }
}

// Декоратор сохраняет this и аргументы исходного метода.
function withDiscount(method, percent) {
    return function (...args) {
        return method.apply(this, args) * (1 - percent / 100);
    };
}

// Те же функции проверяются из Node без браузера.
if (typeof module !== "undefined") {
    module.exports = { transpose, canSelect, baggageMatches, Delivery, ExpressDelivery,
        DeliveryClass, ExpressDeliveryClass, withDiscount };
}
