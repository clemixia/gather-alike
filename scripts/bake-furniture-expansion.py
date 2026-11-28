"""Bake the four-direction furniture atlas. Run with Python 3 and Pillow."""

import json
from math import ceil, cos, floor, pi, sin
from pathlib import Path

from PIL import Image, ImageColor, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
DIRECTIONS = ('south', 'west', 'north', 'east')
DEPTH = 0.64
OUTLINE = '#413435'
GRAPHITE = ('#626071', '#373746', '#4a4958')
STEEL = ('#8b8796', '#525461', '#676977')
OAK = ('#c8946e', '#935c46', '#794c3e')
WALNUT = ('#a87557', '#784d41', '#63443e')
PINK = ('#dc9eae', '#aa5c79', '#884e68')
PEARL = ('#eee4da', '#c8babe', '#a39ca8')


class Model:
    def __init__(self):
        self.faces = []

    def top(self, x0, y0, x1, y1, z, color):
        self.faces.append(([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], color))

    def front(self, x0, x1, y, z0, z1, color):
        self.faces.append(([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], color))

    def side(self, x, y0, y1, z0, z1, color):
        self.faces.append(([(x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1)], color))

    def box(self, x0, y0, z0, x1, y1, z1, colors):
        top, front, side = colors
        self.top(x0, y0, x1, y1, z1, top)
        for y in (y0, y1):
            self.front(x0, x1, y, z0, z1, front)
        for x in (x0, x1):
            self.side(x, y0, y1, z0, z1, side)

    def disc(self, x, y, radius, z, color):
        self.faces.append(([(x + cos(i * pi / 6) * radius, y + sin(i * pi / 6) * radius, z)
                            for i in range(12)], color))

    def stem(self, start, end, width, color):
        x0, y0, z0 = start
        x1, y1, z1 = end
        self.faces.extend([
            ([(x0 - width, y0, z0), (x0 + width, y0, z0), (x1 + width, y1, z1), (x1 - width, y1, z1)], color),
            ([(x0, y0 - width, z0), (x0, y0 + width, z0), (x1, y1 + width, z1), (x1, y1 - width, z1)], color),
        ])


def project(point, direction):
    x, y, z = point
    x, y = ((x, y), (-y, x), (-x, -y), (y, -x))[direction]
    return x, DEPTH * y - z, y + DEPTH * z


def render(model, direction):
    faces = [([project(point, direction) for point in face], ImageColor.getrgb(color))
             for face, color in model.faces]
    points = [point for face, _ in faces for point in face]
    left = floor(min(x for x, _, _ in points)) - 2
    top = floor(min(y for _, y, _ in points)) - 2
    width = ceil(max(x for x, _, _ in points)) - left + 2
    height = ceil(max(y for _, y, _ in points)) - top + 2
    image = Image.new('RGBA', (width, height))
    pixels = image.load()
    depth = [[float('-inf')] * width for _ in range(height)]
    for face, color in faces:
        pa, *remaining = [(x - left, y - top, z) for x, y, z in face]
        ax, ay, az = pa
        for pb, pc in zip(remaining, remaining[1:]):
            bx, by, bz = pb
            cx, cy, cz = pc
            area = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(area) < 1e-9:
                continue
            for y in range(max(0, floor(min(ay, by, cy))), min(height, ceil(max(ay, by, cy)))):
                for x in range(max(0, floor(min(ax, bx, cx))), min(width, ceil(max(ax, bx, cx)))):
                    px, py = x + .5, y + .5
                    a = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / area
                    b = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / area
                    c = 1 - a - b
                    if min(a, b, c) < -1e-9:
                        continue
                    value = a * az + b * bz + c * cz
                    if value >= depth[y][x] - 1e-8:
                        depth[y][x] = value
                        pixels[x, y] = (*color, 255)
    outlined = Image.new('RGBA', image.size, OUTLINE)
    outlined.putalpha(image.getchannel('A').filter(ImageFilter.MaxFilter(3)))
    outlined.alpha_composite(image)
    return outlined.crop(outlined.getbbox())


def gaming_chair():
    model = Model()
    for index in range(5):
        angle = 2 * pi * index / 5 + pi / 2
        x = 11 * cos(angle)
        y = 11 * sin(angle)
        model.stem((0, 0, 4), (x, y, 2), 1.5, '#5c5c6b')
        model.box(x - 1.6, y - 1.6, 0, x + 1.6, y + 1.6, 3, GRAPHITE)
    model.box(-2, -2, 3, 2, 2, 13, STEEL)
    model.box(-10, -9, 12, 10, 9, 16, GRAPHITE)
    model.box(-10, -8, 15, 10, 9, 18, PINK)
    model.box(-8, -7, 17, 8, 8, 19, GRAPHITE)
    model.box(-10, -10, 16, 10, -5, 36, PINK)
    model.box(-8, -10, 36, 8, -5, 44, GRAPHITE)
    model.box(-6, -10, 44, 6, -5, 47, GRAPHITE)
    model.box(-6.5, -5.2, 21, 6.5, -4, 41, GRAPHITE)
    model.box(-6, -4, 33, 6, -3, 38, ('#747084', '#56546a', '#56546a'))
    model.front(-2, 2, -2.95, 35, 36.5, '#e6bdc8')
    model.front(-4, 4, -10.05, 26, 37, '#404351')
    model.front(-2, 2, -10.1, 39, 42, '#b17491')
    for x in (-12, 10):
        model.box(x, 1, 14, x + 2, 3, 23, STEEL)
        model.box(x - .5, -2, 22, x + 2.5, 7, 25, GRAPHITE)
    return model


def gaming_desk():
    model = Model()
    for x in (-37, 33):
        for y in (-14, 11):
            model.box(x, y, 0, x + 4, y + 4, 26, GRAPHITE)
            model.box(x - 1, y - 1, 0, x + 5, y + 5, 2, STEEL)
    model.box(-36, -14, 7, 36, -11, 10, GRAPHITE)
    model.box(-38, -16, 22, 38, 16, 25, GRAPHITE)
    model.box(-40, -18, 25, 40, 18, 28, OAK)
    model.front(-37, 37, 18.05, 26, 27, '#dfac81')
    model.front(-33, 33, 16.1, 23, 24, '#b088b1')
    model.front(-33, 0, 16.2, 23, 24, '#8db5bd')
    for x in (-27, 27):
        model.disc(x, -11, 2.2, 28.05, '#51444b')
    for x, y, span in ((-36, -15, 17), (-22, 12, 26), (8, -13, 19), (18, 10, 17), (-34, 5, 9)):
        model.top(x, y, x + span, y + 1, 28.05, '#dba783')
    return model


def display(model, x, y, z, width, height, theme=0, tv=False):
    left = x - width / 2
    right = x + width / 2
    model.box(left, y - 2, z, right, y + 1, z + height, GRAPHITE)
    model.top(left + 1, y - 1.5, right - 1, y, z + height + .04, '#838090')
    ocean, sky, ground, accent = [
        ('#405577', '#777ea2', '#6b8c9d', '#d9b5bd'),
        ('#504762', '#8e6789', '#8f789d', '#e8acab'),
        ('#375a68', '#689a9d', '#587986', '#cbdeac'),
        ('#725574', '#b6819a', '#69688b', '#f6c6a6'),
    ][theme % 4]
    face = y + 1.04
    model.front(left + 2, right - 2, face, z + 2, z + height - 2, ocean)
    model.front(left + 2, right - 2, face + .02, z + 8, z + height - 2, sky)
    # Pixel horizon and staggered hills on each display.
    for column in range(2, width - 2, 3):
        crest = 4 + round(3 * sin(column * .38 + theme))
        model.front(left + column, min(left + column + 3, right - 2), face + .04,
                    z + 3, z + 5 + crest, ground)
    glow = left + width * .68
    model.front(glow - 2, glow + 2, face + .06, z + height - 7, z + height - 4, accent)
    if not tv:
        model.front(left + 4, left + 6, face + .06, z + height - 6, z + height - 4, '#c5dfd9')
        model.front(left + 4, left + 6, face + .06, z + height - 9, z + height - 7, '#d7b9d3')
    model.front(right - 4, right - 2, face + .02, z + .5, z + 1.5, '#a4c9bf')
    model.front(left + 3, right - 3, y - 2.04, z + 3, z + 7, '#292c38')
    for slot in range(5, width - 4, 3):
        model.front(left + slot, left + slot + 1, y - 2.08, z + 4, z + 6, '#626473')
    model.front(x - 3, x + 3, y - 2.08, z + 9, z + 11, '#777580')


def monitor(model, x, y, width, height, theme, mount=6):
    model.box(x - 5, y - 3, 0, x + 5, y + 5, 2, STEEL)
    model.box(x - 1.5, y - 2, 1, x + 1.5, y, mount + 5, GRAPHITE)
    display(model, x, y, mount, width, height, theme)


def monitor_set(count):
    model = Model()
    if count == 1:
        monitor(model, 0, 0, 34, 21, 0)
    elif count == 4:
        for index, x in enumerate((-14, 14)):
            monitor(model, x, 2, 26, 17, index)
            monitor(model, x, -4 - index, 26, 17, index + 2, 24)
    else:
        width = 27 if count == 2 else 25
        for index in range(count):
            x = (index - (count - 1) / 2) * (width + 2)
            monitor(model, x, abs(x) // 8, width, 18, index, 7 if index == 1 else 5)
    return model


def pc_set(white):
    model = Model()
    for index, x in enumerate((-24, 4)):
        monitor(model, x, index * 3, 26, 18, index + int(white), 6)
    case = PEARL if white else GRAPHITE
    model.box(21, -9, 0, 37, 8, 2, GRAPHITE)
    model.box(21, -10, 2, 37, 9, 29, case)
    model.box(22, -8, 29, 36, 8, 30, case)
    model.front(23, 35, 9.04, 4, 23, '#373647')
    for z, color in ((7, '#8cd0c5'), (16, '#d9a2c7')):
        model.front(25, 33, 9.08, z, z + 5, color)
        model.front(26, 32, 9.12, z - 1, z + 6, color)
        model.front(27, 31, 9.16, z + 1, z + 4, '#696281')
    model.front(31, 34, 9.06, 25, 27, '#afcdaa')
    for x in (20.96, 37.04):
        model.side(x, -7, 6, 5, 26, '#444455')
        model.side(x, -5, 4, 18, 21, '#798faf')
        model.side(x, -4, -1, 8, 16, '#cd90b3')
        model.side(x, 1, 4, 8, 16, '#92bfb9')
    model.front(23, 35, -10.04, 4, 24, '#484857')
    for z in range(6, 23, 3):
        model.front(24, 34, -10.08, z, z + 1, '#787887')
    for x in range(24, 34, 2):
        model.top(x, -6, x + 1, 3, 30.04, '#8f8794' if white else '#3c3d4c')
    return model


def keyboard():
    model = Model()
    model.box(-16, -6, 0, 16, 6, 2, GRAPHITE)
    model.box(-15, -5, 2, 15, 5, 3, ('#858292', '#ae829a', '#648d9b'))
    for r, y in enumerate((-4, -1, 2)):
        for column in range(9):
            x = -14 + column * 3
            color = ('#d7c8d3', '#aaa0ba', '#aaccca')[(r + column // 3) % 3]
            model.top(x + .4, y, x + 2.4, y + 1.8, 3.1, color)
    model.top(-8, 3.5, 6, 4.7, 3.15, '#efd4d0')
    model.top(13, -4, 14.5, 4, 3.05, '#626075')
    model.front(-14, 14, 6.05, .5, 1.5, '#cca0c1')
    return model


def flowers(tulips):
    model = Model()
    palette = ('#deaa89', '#b7735e', '#986455') if tulips else ('#b8bf9c', '#859571', '#71826a')
    model.box(-7, -6, 0, 7, 6, 3, palette)
    model.box(-8, -7, 2, 8, 7, 11, palette)
    model.box(-9, -8, 10, 9, 8, 13, palette)
    model.top(-7, -6, 7, 6, 13.06, '#654b3e')
    for x, y, z in ((-6, 1, 25), (-3, -4, 29), (3, 2, 31), (6, -3, 24)):
        model.stem((x * .6, y * .65, 12), (x, y, z), .9, '#627c62')
        side = -1 if x < 0 else 1
        model.stem((x * .8, y, z - 11), (x + side * 4, y + 3, z - 5), 1.5, '#91a778')
        if tulips:
            model.box(x - 2, y - 2, z - 2, x + 2, y + 2, z + 3, PINK)
            model.box(x - 3, y - 2.5, z, x + 3, y + 2.5, z + 4, ('#e2a6ae', '#c57f93', '#b47182'))
            model.top(x - 1, y - 1, x + 1.8, y + 1.5, z + 4.05, '#a55d7a')
            model.box(x - 3, y - 2, z + 3, x - 1, y + 1.5, z + 5, PINK)
        else:
            model.disc(x, y, 3.6, z + .5, '#f3e5cc')
            model.box(x - 2, y - 2, z - 1, x + 2, y + 2, z + .8, PEARL)
            model.disc(x, y, 1.7, z + 1, '#e0ab65')
    return model


def television():
    model = Model()
    for x in (-19, 19):
        model.box(x - 3, -3, 0, x + 3, 6, 2, STEEL)
        model.box(x - 1, -1, 1, x + 1, 2, 6, GRAPHITE)
    display(model, 0, 0, 4, 52, 29, 3, tv=True)
    model.box(-17, -4, 7, 17, -2, 15, GRAPHITE)
    return model


def television_console():
    model = Model()
    for x in (-31, 28):
        for y in (-9, 5):
            model.box(x, y, 0, x + 3, y + 3, 6, WALNUT)
    model.box(-34, -10, 4, 34, 10, 17, WALNUT)
    model.box(-35, -11, 16, 35, 11, 19, OAK)
    for x in (-31, 11):
        model.box(x, 10, 6, x + 20, 11, 15, ('#d7b58f', '#c49a78', '#a28375'))
        model.front(x + 2, x + 18, 11.06, 7, 8, '#a97b63')
        model.front(x + 8, x + 12, 11.1, 11, 12.5, '#775a55')
    model.front(-10, 10, 10.1, 6, 16, '#614642')
    model.front(-9, 9, 10.15, 10, 11.5, '#956e5b')
    model.front(-5, 5, 10.2, 12, 14, '#62616c')
    model.front(3, 4, 10.3, 12.4, 13.5, '#b9c69d')
    for x, y, length in ((-29, -6, 17), (-14, 5, 25), (7, -5, 21)):
        model.top(x, y, x + length, y + 1, 19.04, '#d4a57c')
    return model


# Main cloth, shaded edge, and two thread colors for each pattern.
MAT_STYLES = (
    ('rose-bloom', 'bloom', '#b97687', '#805969', '#e5b0b4', '#f4d2b6'),
    ('sage-check', 'check', '#829674', '#5b7058', '#a8b68d', '#cbd1a1'),
    ('cobalt-wave', 'wave', '#5e7ca4', '#435773', '#83a6c0', '#b8d3d6'),
    ('honey-sunburst', 'sunburst', '#bb8d52', '#86613f', '#e2b76d', '#f6da9c'),
    ('slate-stripe', 'stripe', '#626477', '#454756', '#888c9f', '#b6bac5'),
    ('lilac-stars', 'stars', '#8d76a3', '#695b7e', '#bea6ca', '#e6d4d8'),
    ('clay-diamond', 'diamond', '#b87560', '#865749', '#d6a080', '#ead1ab'),
    ('aqua-ripple', 'ripple', '#679599', '#496f73', '#94bdb2', '#c0d9cc'),
    ('cream-weave', 'weave', '#cbb38e', '#9b8269', '#e1cdad', '#f0dfbd'),
    ('forest-leaves', 'leaves', '#627f66', '#405d4d', '#8ba57a', '#b9c290'),
)

MAT_SIZES = {'small': (40, 29), 'medium': (64, 43), 'large': (90, 59)}


def draw_pattern(draw, pattern, w, h, color, accent):
    mid_x, mid_y = w // 2, h // 2
    if pattern == 'check':
        for y in range(0, h, 7):
            for x in range(0, w, 7):
                if (x // 7 + y // 7) % 2:
                    draw.rectangle((x, y, x + 6, y + 6), fill=color)
                draw.point((x, y), fill=accent)
    elif pattern == 'stripe':
        for x in range(3, w, 8):
            draw.rectangle((x, 0, x + 2, h), fill=color)
            draw.line((x + 4, 0, x + 4, h), fill=accent)
    elif pattern == 'wave':
        for y in range(1, h, 7):
            points = [(x, y + round(2 * sin(x / 5 + y / 8))) for x in range(w)]
            draw.line(points, fill=color, width=2)
            draw.line([(x, line_y + 2) for x, line_y in points], fill=accent)
    elif pattern == 'sunburst':
        for i in range(14):
            angle = i * pi / 7
            reach = max(w, h)
            point = (mid_x + reach * cos(angle), mid_y + reach * sin(angle))
            draw.line(((mid_x, mid_y), point), fill=color, width=2)
        draw.ellipse((mid_x - 5, mid_y - 5, mid_x + 5, mid_y + 5), fill=accent)
    elif pattern == 'ripple':
        for inset in range(3, min(mid_x, mid_y) - 1, 4):
            draw.ellipse((inset, inset, w - 1 - inset, h - 1 - inset), outline=color, width=2)
        draw.point((mid_x, mid_y), fill=accent)
    elif pattern == 'weave':
        for y in range(0, h, 4):
            for x in range((y // 4 % 2) * 4, w, 8):
                draw.line((x, y, x + 3, y), fill=color, width=2)
                draw.line((x + 3, y + 2, x + 6, y + 2), fill=accent)
    elif pattern == 'diamond':
        for sx, sy, ink in ((w / 2 - 5, h / 2 - 5, color), (w / 4, h / 4, accent)):
            draw.line(((mid_x, mid_y - sy), (mid_x + sx, mid_y), (mid_x, mid_y + sy),
                       (mid_x - sx, mid_y), (mid_x, mid_y - sy)), fill=ink, width=2)
        draw.rectangle((mid_x - 1, mid_y - 1, mid_x + 1, mid_y + 1), fill=accent)
    else:
        for y in range(5, h, 11):
            for x in range(6 + (y // 11 % 2) * 5, w, 12):
                if pattern == 'bloom':
                    for dx, dy in ((2, 0), (-2, 0), (0, 2), (0, -2)):
                        draw.rectangle((x + dx - 1, y + dy - 1, x + dx + 1, y + dy + 1), fill=color)
                    draw.rectangle((x - 1, y - 1, x + 1, y + 1), fill=accent)
                elif pattern == 'stars':
                    draw.line((x - 3, y, x + 3, y), fill=color)
                    draw.line((x, y - 3, x, y + 3), fill=color)
                    draw.point((x, y), fill=accent)
                else:
                    draw.polygon(((x - 3, y + 2), (x - 2, y - 1), (x + 3, y - 3), (x + 1, y + 1)), fill=color)
                    draw.line((x - 3, y + 2, x + 2, y - 2), fill=accent)


def floor_mat(shape, dimensions, style, direction):
    w, h = dimensions
    _, pattern, cloth, edge, thread, highlight = style
    mask = Image.new('L', dimensions)
    face = Image.new('RGB', dimensions, cloth)
    draw_pattern(ImageDraw.Draw(face), pattern, w, h, thread, highlight)
    draw_mask = ImageDraw.Draw(mask)
    outline = ImageDraw.Draw(face)
    if shape == 'oval':
        draw_mask.ellipse((0, 0, w - 1, h - 1), fill=255)
        outline.ellipse((0, 0, w - 1, h - 1), outline=edge, width=2)
        outline.ellipse((2, 2, w - 3, h - 3), outline=thread)
    else:
        draw_mask.rounded_rectangle((0, 0, w - 1, h - 1), radius=3, fill=255)
        outline.rounded_rectangle((0, 0, w - 1, h - 1), radius=3, outline=edge, width=2)
        outline.rounded_rectangle((2, 2, w - 3, h - 3), radius=2, outline=thread)
    for x in range(w // 2 - 3, w // 2 + 4):
        outline.point((x, 3), fill=highlight)
    face.putalpha(mask)
    turn = (None, Image.Transpose.ROTATE_270, Image.Transpose.ROTATE_180, Image.Transpose.ROTATE_90)[direction]
    if turn:
        face = face.transpose(turn)
    face = face.resize((face.width, round(face.height * DEPTH)), Image.Resampling.NEAREST)
    return face.crop(face.getbbox())


def pack(sprites):
    # Tall frames first keep the single atlas compact. A gap isolates nearest-filtered edges.
    atlas_width = 1024
    shelves = []
    positions = {}
    images = {}
    unique = {}
    for name, image in sorted(sprites.items(), key=lambda entry: -entry[1].height):
        key = (image.size, image.tobytes())
        if key in unique:
            positions[name] = positions[unique[key]]
            continue
        w, h = image.size
        shelf = next((row for row in shelves if row['right'] + w + 1 <= atlas_width), None)
        if shelf is None:
            top = shelves[-1]['top'] + shelves[-1]['height'] + 2 if shelves else 1
            shelf = {'top': top, 'height': h, 'right': 1}
            shelves.append(shelf)
        positions[name] = {'x': shelf['right'], 'y': shelf['top'], 'w': w, 'h': h}
        images[name] = image
        unique[key] = name
        shelf['right'] += w + 2
    atlas_height = shelves[-1]['top'] + shelves[-1]['height'] + 1
    if atlas_height > 1024:
        raise ValueError('Furniture atlas exceeds 1024 pixels in height')
    atlas = Image.new('RGBA', (atlas_width, atlas_height))
    for name, image in images.items():
        frame = positions[name]
        atlas.paste(image, (frame['x'], frame['y']))
    data = {'meta': {'size': {'w': atlas_width, 'h': atlas_height}},
            'frames': {name: {'frame': frame} for name, frame in sorted(positions.items())}}
    return atlas, data


def main():
    models = {
        'gaming-chair': gaming_chair(),
        'gaming-table': gaming_desk(),
        **{f'monitor-{count}': monitor_set(count) for count in range(1, 5)},
        'gaming-pc-white': pc_set(True),
        'gaming-pc-black': pc_set(False),
        'gaming-keyboard': keyboard(),
        'daisy-pot': flowers(False),
        'tulip-pot': flowers(True),
        'television': television(),
        'tv-table': television_console(),
    }
    sprites = {f'furniture-{key}-{name}': render(model, direction)
               for key, model in models.items() for direction, name in enumerate(DIRECTIONS)}
    for shape in ('oval', 'rectangle'):
        for size, dims in MAT_SIZES.items():
            for style in MAT_STYLES:
                for direction, name in enumerate(DIRECTIONS):
                    key = f'furniture-mat-{shape}-{size}-{style[0]}-{name}'
                    sprites[key] = floor_mat(shape, dims, style, direction)
    atlas, data = pack(sprites)
    atlas.save(ROOT / 'public/assets/furniture/expansion.png', optimize=True)
    path = ROOT / 'src/game/assets/furnitureExpansionAtlas.json'
    # One line per frame keeps the metadata readable in reviews.
    frames = ',\n'.join(f'    {json.dumps(key)}: {json.dumps(frame)}' for key, frame in data['frames'].items())
    path.write_text(f'{{\n  "meta": {json.dumps(data["meta"])},\n  "frames": {{\n{frames}\n  }}\n}}\n', encoding='utf-8')


if __name__ == '__main__':
    main()
