"""Personal colour palettes available to a signed-in teacher."""


def palette(name, accent, paper, highlight):
    return {
        "name": name,
        "accent": accent,
        "paper": paper,
        "highlight": highlight,
    }


PALETTES = {
    "blue": palette("Синий", "#345bdc", "#b7dcfc", "#ffb766"),
    "avocado": palette("Авокадо", "#51732e", "#d3ec9a", "#ffc38a"),
    "purple": palette("Фиолетовый", "#7739bf", "#d6bbff", "#ffa777"),
    "hearts": palette("Розовые сердца", "#ac386b", "#ffd3e0", "#ffbbab"),
    "emerald": palette("Изумрудный", "#14704b", "#afe6b4", "#e9c6f8"),
    "cosmos": palette("Космос", "#51408e", "#bdb6ff", "#ffcba1"),
    "river": palette("Речка", "#286d83", "#b7e6da", "#f4d47c"),
    "sand": palette("Барханы", "#87612e", "#f7daad", "#ffb980"),
    "stars": palette("Звёздная карта", "#394c95", "#bbceff", "#ffe38c"),
    "ocean": palette("Морской", "#146d94", "#a3dff1", "#ffc371"),
    "indigo": palette("Индиго", "#49479c", "#bbbcff", "#c0ee8a"),
    "teal": palette("Бирюзовый", "#00776f", "#8be2cc", "#ffd477"),
    "olive": palette("Оливковый", "#636b29", "#dce3a3", "#ffac83"),
    "amber": palette("Янтарный", "#896006", "#ffe094", "#9bdad6"),
    "copper": palette("Медный", "#a45520", "#ffc7a0", "#a9dce4"),
    "coral": palette("Коралловый", "#b44840", "#ffc1ad", "#ffda70"),
    "wine": palette("Бордовый", "#8e2c4a", "#f2b5cc", "#eac783"),
    "berry": palette("Малиновый", "#a33475", "#fac1df", "#ffb16f"),
    "lavender": palette("Лавандовый", "#79619f", "#e0d3fc", "#e6f397"),
    "cocoa": palette("Какао", "#79533e", "#e5bf94", "#90d8b9"),
    "graphite": palette("Графитовый", "#4b5665", "#c3cfd8", "#d3ed6b"),
    "aurora": palette("Полярное сияние", "#23655a", "#9ceacb", "#c1bcff"),
    "glacier": palette("Ледник", "#44768a", "#cceff4", "#e7c2f2"),
    "citrus": palette("Мандарин", "#a64f29", "#ffd1a1", "#d7e985"),
    "cherry": palette("Сакура", "#9d5670", "#ffdae5", "#efd4a3"),
    "forest": palette("Еловый лес", "#315e47", "#bad8ad", "#f1c887"),
    "storm": palette("Гроза", "#475678", "#bdc9ee", "#ffe57e"),
    "butterfly": palette("Бабочки", "#84538c", "#edc7ff", "#a1e5da"),
    "music": palette("Винил", "#59415c", "#e8bece", "#ffb56c"),
    "kite": palette("Бумажный змей", "#316f9f", "#b5ddf4", "#ffb386"),
    "honey": palette("Медовый улей", "#865b22", "#ffe890", "#ffe2c1"),
}
