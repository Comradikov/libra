"""Personal colour palettes available to a signed-in teacher."""


def palette(name, accent, paper, highlight, motif):
    return {
        "name": name,
        "accent": accent,
        "paper": paper,
        "highlight": highlight,
        "motif": motif,
    }


PALETTES = {
    "blue": palette("Синий", "#345bdc", "#b7dcfc", "#ffb766", "spines"),
    "purple": palette("Фиолетовый", "#7739bf", "#d6bbff", "#ffa777", "fan"),
    "indigo": palette("Индиго", "#49479c", "#bbbcff", "#c0ee8a", "arches"),
    "ocean": palette("Морской", "#146d94", "#a3dff1", "#ffc371", "arches"),
    "teal": palette("Бирюзовый", "#00776f", "#8be2cc", "#ffd477", "fan"),
    "emerald": palette("Изумрудный", "#14704b", "#afe6b4", "#e9c6f8", "spines"),
    "olive": palette("Оливковый", "#636b29", "#dce3a3", "#ffac83", "fan"),
    "amber": palette("Янтарный", "#896006", "#ffe094", "#9bdad6", "arches"),
    "copper": palette("Медный", "#a45520", "#ffc7a0", "#a9dce4", "spines"),
    "coral": palette("Коралловый", "#b44840", "#ffc1ad", "#ffda70", "fan"),
    "wine": palette("Бордовый", "#8e2c4a", "#f2b5cc", "#eac783", "arches"),
    "berry": palette("Малиновый", "#a33475", "#fac1df", "#ffb16f", "spines"),
    "lavender": palette("Лавандовый", "#79619f", "#e0d3fc", "#e6f397", "fan"),
    "cocoa": palette("Какао", "#79533e", "#e5bf94", "#90d8b9", "spines"),
    "graphite": palette("Графитовый", "#4b5665", "#c3cfd8", "#d3ed6b", "arches"),
}
