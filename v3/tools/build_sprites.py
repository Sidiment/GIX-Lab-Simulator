"""Builds data/view/sprites.json: pixel-art recipes for every furniture type and the avatars.

A recipe is a list of rectangles [x, y, w, h, colour] drawn in order at 1 pixel = 1 unit.
The view's sprite system paints them once into cached canvases. Edit this file and re-run:

    python3 tools/build_sprites.py
"""
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = 16

INK = "#2b2d3a"
WOOD, WOOD_D, WOOD_L = "#c8945a", "#8a5a32", "#e3b781"
METAL, METAL_D, METAL_L = "#9aa3ad", "#5b6470", "#c9d0d8"
SCREEN, SCREEN_L = "#2f3646", "#6ec1e4"
YEL, RED, GRN, GRN_D, BLU, PUR, ORG = "#f2c94c", "#d9534f", "#5cb85c", "#2e7d32", "#4a7bd0", "#9b59b6", "#e67e22"
WHITE, CREAM = "#f4f1e8", "#e9e2cf"


class R:
    def __init__(self, w, h):
        self.w, self.h, self.ops = w, h, []

    def rect(self, x, y, w, h, c):
        self.ops.append([x, y, w, h, c])
        return self

    def box(self, x, y, w, h, fill, edge=INK, hi=None, shade=None):
        self.rect(x, y, w, h, edge)
        self.rect(x + 1, y + 1, w - 2, h - 2, fill)
        if hi:
            self.rect(x + 1, y + 1, w - 2, 1, hi)
        if shade:
            self.rect(x + 1, y + h - 2, w - 2, 1, shade)
        return self

    def out(self):
        return {"w": self.w, "h": self.h, "ops": self.ops}


def shadow(r, x, y, w, h):
    r.rect(x + 1, y + h - 2, w - 1, 2, "rgba(0,0,0,0.18)")


def bins(r, x, y, n, w=6, h=4):
    colours = [BLU, RED, YEL, GRN, ORG, PUR]
    for i in range(n):
        r.box(x + i * (w + 1), y, w, h, colours[i % len(colours)])


def wall_shelf_h():
    r = R(4 * T, 1 * T)
    shadow(r, 0, 0, 64, 16)
    r.box(0, 0, 64, 14, METAL_L, hi=WHITE, shade=METAL)
    r.rect(1, 7, 62, 1, METAL_D)
    bins(r, 3, 2, 8, 6, 4)
    bins(r, 3, 9, 8, 6, 3)
    return r.out()


def wall_shelf_v():
    r = R(1 * T, 4 * T)
    shadow(r, 0, 0, 16, 64)
    r.box(0, 0, 14, 64, METAL_L, hi=WHITE)
    for i in range(4):
        r.rect(1, 15 + i * 16, 12, 1, METAL_D)
    colours = [BLU, RED, YEL, GRN, ORG, PUR, BLU, YEL]
    for i in range(8):
        r.box(3, 3 + i * 7, 8, 5, colours[i])
    return r.out()


def table(r, x, y, w, h):
    shadow(r, x, y, w, h)
    r.box(x, y, w, h - 3, WOOD, hi=WOOD_L, shade=WOOD_D)
    r.rect(x + 2, y + h - 4, 2, 4, WOOD_D)
    r.rect(x + w - 4, y + h - 4, 2, 4, WOOD_D)


def monitor(r, x, y):
    r.box(x, y, 12, 9, SCREEN)
    r.rect(x + 2, y + 2, 8, 5, SCREEN_L)
    r.rect(x + 5, y + 9, 2, 2, INK)
    r.rect(x + 3, y + 11, 6, 1, INK)


def robot_bench():
    r = R(4 * T, 2 * T)
    table(r, 0, 2, 64, 30)
    monitor(r, 8, 6)
    # robot arm
    r.box(38, 18, 10, 6, METAL_D)
    r.rect(41, 10, 4, 9, WHITE); r.rect(40, 10, 1, 9, INK); r.rect(45, 10, 1, 9, INK)
    r.rect(41, 9, 12, 3, WHITE); r.rect(41, 8, 12, 1, INK); r.rect(41, 12, 12, 1, INK)
    r.rect(52, 9, 3, 7, ORG); r.rect(51, 15, 5, 2, INK)
    r.rect(24, 20, 8, 4, CREAM)
    return r.out()


def long_table():
    r = R(2 * T, 6 * T)
    shadow(r, 0, 0, 32, 96)
    r.box(0, 0, 32, 93, WOOD, hi=WOOD_L, shade=WOOD_D)
    for y in (10, 40, 70):
        monitor(r, 10, y)
    r.rect(4, 28, 8, 5, CREAM); r.rect(18, 58, 9, 5, BLU)
    return r.out()


def tool_cart():
    r = R(2 * T, 2 * T)
    shadow(r, 0, 0, 32, 32)
    r.box(1, 2, 30, 26, RED, hi="#ef7f7b", shade="#a83d3a")
    for i in range(3):
        r.rect(4, 11 + i * 5, 24, 1, "#a83d3a")
        r.rect(13, 13 + i * 5, 6, 1, METAL_L)
    r.rect(4, 4, 24, 5, METAL_D)
    r.rect(6, 5, 6, 2, YEL); r.rect(15, 5, 4, 2, METAL_L)
    r.rect(3, 28, 3, 3, INK); r.rect(26, 28, 3, 3, INK)
    return r.out()


def storage_rack():
    r = R(2 * T, 3 * T)
    shadow(r, 0, 0, 32, 48)
    r.box(0, 0, 32, 46, METAL, hi=METAL_L)
    for i in range(3):
        y = 4 + i * 14
        r.rect(1, y + 11, 30, 1, METAL_D)
        bins(r, 3, y + 3, 3, 8, 7)
    return r.out()


def cabinet():
    r = R(2 * T, 3 * T)
    shadow(r, 0, 0, 32, 48)
    r.box(0, 0, 32, 46, "#b8c2cc", hi=WHITE, shade=METAL_D)
    r.rect(15, 2, 2, 42, METAL_D)
    r.rect(12, 18, 2, 8, INK); r.rect(18, 18, 2, 8, INK)
    r.rect(3, 4, 10, 6, "#d6dde4"); r.rect(19, 4, 10, 6, "#d6dde4")
    return r.out()


def printer_3d():
    r = R(2 * T, 2 * T)
    shadow(r, 0, 0, 32, 32)
    r.box(1, 1, 30, 28, "#3a3f4b", hi="#555c6b")
    r.box(5, 6, 22, 16, "#20242c")
    r.rect(7, 18, 18, 2, ORG)
    r.rect(13, 9, 6, 4, METAL_L); r.rect(15, 13, 2, 3, ORG)
    r.rect(6, 24, 8, 3, SCREEN_L); r.rect(22, 24, 4, 3, GRN)
    return r.out()


def filament_rack():
    r = R(2 * T, 2 * T)
    shadow(r, 0, 0, 32, 32)
    r.box(0, 2, 32, 26, WOOD, hi=WOOD_L, shade=WOOD_D)
    spools = [WHITE, INK, ORG, BLU, GRN, RED]
    for i, c in enumerate(spools):
        x = 3 + (i % 3) * 9; y = 5 + (i // 3) * 11
        r.box(x, y, 8, 9, c)
        r.rect(x + 3, y + 3, 2, 3, METAL_D)
    return r.out()


def request_board():
    r = R(3 * T, 1 * T)
    r.box(0, 0, 48, 15, WOOD_D)
    r.rect(2, 2, 44, 11, "#d7b98a")
    notes = [(4, 3, YEL), (13, 4, "#ffd1dc"), (22, 3, "#bde0fe"), (31, 4, YEL), (39, 3, "#caffbf")]
    for x, y, c in notes:
        r.rect(x, y, 7, 8, c); r.rect(x + 3, y, 1, 1, RED)
    return r.out()


def lost_found_box():
    r = R(2 * T, 1 * T)
    shadow(r, 0, 0, 32, 16)
    r.box(0, 1, 32, 14, "#d9a55b", hi="#efc98d", shade="#9c6c2c")
    r.rect(2, 4, 28, 1, "#9c6c2c")
    r.rect(10, 7, 12, 5, WHITE)
    r.rect(13, 8, 1, 3, BLU); r.rect(15, 8, 1, 3, BLU); r.rect(17, 8, 3, 1, BLU); r.rect(17, 10, 3, 1, BLU)
    return r.out()


def cnc_router():
    r = R(4 * T, 3 * T)
    shadow(r, 0, 0, 64, 48)
    r.box(0, 0, 64, 46, METAL_D, hi=METAL)
    r.box(5, 8, 54, 34, "#d8c39a")
    for y in range(12, 40, 6):
        r.rect(6, y, 52, 1, "#c2ab80")
    r.box(2, 18, 60, 6, "#30343d")
    r.box(26, 14, 12, 14, ORG)
    r.rect(31, 28, 2, 4, METAL_L)
    return r.out()


def table_saw():
    r = R(3 * T, 2 * T)
    shadow(r, 0, 0, 48, 32)
    r.box(0, 2, 48, 26, METAL_L, hi=WHITE, shade=METAL_D)
    r.rect(22, 6, 3, 18, INK); r.rect(23, 8, 1, 14, RED)
    r.rect(4, 4, 2, 22, YEL)
    r.box(17, 4, 13, 5, "rgba(120,190,255,0.55)")
    r.rect(3, 28, 3, 3, INK); r.rect(42, 28, 3, 3, INK)
    return r.out()


def workbench():
    r = R(3 * T, 2 * T)
    table(r, 0, 2, 48, 30)
    r.rect(5, 7, 10, 3, METAL_D); r.rect(18, 8, 6, 6, YEL); r.rect(30, 9, 12, 2, RED)
    return r.out()


def solder_station():
    r = R(3 * T, 2 * T)
    table(r, 0, 2, 48, 30)
    r.box(5, 7, 12, 9, "#3a3f4b"); r.rect(7, 9, 6, 3, RED)
    r.rect(20, 8, 2, 10, METAL_L); r.rect(19, 18, 4, 2, INK)
    r.box(28, 8, 14, 10, GRN_D); r.rect(30, 10, 3, 2, YEL); r.rect(35, 13, 4, 2, METAL_L)
    return r.out()


def scope_bench():
    r = R(3 * T, 2 * T)
    table(r, 0, 2, 48, 30)
    r.box(6, 5, 20, 14, "#cfd6dd")
    r.rect(8, 7, 11, 9, "#10231a")
    for i, y in enumerate([12, 10, 12, 14, 12, 10, 12, 14, 12, 10, 12]):
        r.rect(8 + i, y, 1, 1, "#56e39f")
    r.rect(21, 8, 3, 2, BLU); r.rect(21, 12, 3, 2, YEL)
    r.box(31, 9, 11, 8, METAL_D); r.rect(33, 11, 5, 2, SCREEN_L)
    return r.out()


def stool():
    r = R(T, T)
    r.rect(4, 11, 8, 3, "rgba(0,0,0,0.15)")
    r.box(3, 3, 10, 9, YEL, hi="#f9e08a")
    r.rect(4, 12, 2, 3, INK); r.rect(10, 12, 2, 3, INK)
    return r.out()


def chair():
    r = R(T, T)
    r.box(3, 2, 10, 6, BLU)
    r.box(3, 7, 10, 6, "#5d8de0")
    r.rect(4, 13, 2, 2, INK); r.rect(10, 13, 2, 2, INK)
    return r.out()


def plant():
    r = R(T, T)
    r.rect(3, 13, 10, 2, "rgba(0,0,0,0.15)")
    r.box(4, 9, 8, 6, "#b5653a")
    r.box(2, 1, 12, 10, GRN, edge=GRN_D)
    r.rect(5, 3, 3, 3, "#8fd18f"); r.rect(9, 5, 2, 2, "#8fd18f")
    return r.out()


def desk():
    r = R(2 * T, T)
    r.box(0, 2, 32, 11, WHITE, hi=WHITE, shade=METAL)
    r.rect(3, 13, 2, 3, INK); r.rect(27, 13, 2, 3, INK)
    return r.out()


def round_table():
    r = R(2 * T, 2 * T)
    r.rect(5, 26, 22, 3, "rgba(0,0,0,0.15)")
    r.rect(6, 3, 20, 24, INK); r.rect(3, 6, 26, 18, INK)
    r.rect(7, 4, 18, 22, WHITE); r.rect(4, 7, 24, 16, WHITE)
    r.rect(13, 12, 6, 6, YEL)
    return r.out()


def sofa():
    r = R(3 * T, T)
    r.box(0, 1, 48, 14, "#6fa38b", hi="#93c3ad", shade="#4b7a64")
    r.rect(2, 7, 44, 1, "#4b7a64")
    r.rect(15, 8, 1, 6, "#4b7a64"); r.rect(31, 8, 1, 6, "#4b7a64")
    return r.out()


def meeting_table():
    r = R(5 * T, 2 * T)
    shadow(r, 0, 0, 80, 32)
    r.box(0, 3, 80, 24, "#f0d9ff", hi=WHITE, shade=PUR)
    r.rect(30, 10, 20, 9, SCREEN); r.rect(32, 12, 16, 5, SCREEN_L)
    return r.out()


def lecture_row():
    r = R(6 * T, T)
    r.box(0, 1, 96, 9, WHITE, hi=WHITE, shade=METAL)
    for x in range(4, 96, 12):
        r.box(x, 10, 8, 6, BLU)
    return r.out()


def lectern():
    r = R(2 * T, T)
    r.box(2, 1, 28, 13, WOOD, hi=WOOD_L, shade=WOOD_D)
    r.rect(10, 4, 12, 6, SCREEN)
    return r.out()


def bench_outdoor():
    r = R(3 * T, T)
    r.box(0, 3, 48, 9, WOOD, hi=WOOD_L, shade=WOOD_D)
    r.rect(4, 12, 3, 3, INK); r.rect(41, 12, 3, 3, INK)
    return r.out()


def tree():
    r = R(2 * T, 2 * T)
    r.rect(6, 27, 20, 4, "rgba(0,0,0,0.2)")
    r.rect(14, 20, 4, 9, "#7a4a28")
    r.rect(5, 2, 22, 22, GRN_D); r.rect(2, 6, 28, 14, GRN_D)
    r.rect(6, 3, 20, 19, GRN); r.rect(3, 7, 26, 11, GRN)
    r.rect(8, 5, 6, 4, "#8fd18f"); r.rect(17, 10, 5, 3, "#8fd18f")
    return r.out()


sprites = {
    "wall-shelf-h": wall_shelf_h(), "wall-shelf-v": wall_shelf_v(), "robot-bench": robot_bench(),
    "long-table": long_table(), "tool-cart": tool_cart(), "storage-rack": storage_rack(),
    "cabinet": cabinet(), "printer-3d": printer_3d(), "filament-rack": filament_rack(),
    "request-board": request_board(), "lost-found-box": lost_found_box(), "cnc-router": cnc_router(),
    "table-saw": table_saw(), "workbench": workbench(), "solder-station": solder_station(),
    "scope-bench": scope_bench(), "stool": stool(), "chair": chair(), "plant": plant(), "desk": desk(),
    "round-table": round_table(), "sofa": sofa(), "meeting-table": meeting_table(),
    "lecture-row": lecture_row(), "lectern": lectern(), "bench-outdoor": bench_outdoor(), "tree": tree(),
}

out = {
    "version": 1,
    "note": "Generated by tools/build_sprites.py. Each op is [x, y, w, h, colour] in pixels.",
    "sprites": sprites,
    "avatars": {
        "note": "Avatar colours players can pick. The avatar renderer draws body, hair and skin from these.",
        "options": [
            {"id": "sun", "shirt": "#f2c94c", "hair": "#4a3426", "skin": "#f1c7a3"},
            {"id": "sky", "shirt": "#4a7bd0", "hair": "#1f1f24", "skin": "#e0ac85"},
            {"id": "leaf", "shirt": "#5cb85c", "hair": "#b5653a", "skin": "#f6d5b8"},
            {"id": "berry", "shirt": "#9b59b6", "hair": "#2b2d3a", "skin": "#c68b62"},
            {"id": "ember", "shirt": "#d9534f", "hair": "#e3b781", "skin": "#f1c7a3"},
            {"id": "ink", "shirt": "#2f3646", "hair": "#8a5a32", "skin": "#a8714f"}
        ]
    }
}
path = os.path.join(ROOT, "data", "view", "sprites.json")
json.dump(out, open(path, "w"), separators=(",", ":"))
print("wrote", path, len(sprites), "sprites")
