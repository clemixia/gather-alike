#!/usr/bin/env python3
"""Inspect a row of grid-aligned sprite frames and export a pixel-crisp preview."""

import argparse
from pathlib import Path

try:
    from PIL import Image
except ImportError:
    raise SystemExit("This optional preview helper requires Pillow (python -m pip install Pillow).")


def positive_int(value):
    number = int(value)
    if number < 1:
        raise argparse.ArgumentTypeError("Expected a positive integer.")
    return number


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sheet", type=Path, help="Source sprite sheet")
    parser.add_argument("--frame-size", type=positive_int, nargs=2, metavar=("WIDTH", "HEIGHT"), required=True)
    parser.add_argument("--row", type=int, default=0, help="Zero-based frame row")
    parser.add_argument("--start", type=int, default=0, help="Zero-based starting column")
    parser.add_argument("--count", type=positive_int, help="Number of frames to read")
    parser.add_argument("--scale", type=positive_int, default=4, help="Integer preview scale")
    parser.add_argument("--fps", type=float, default=10, help="Preview rate for GIF exports")
    parser.add_argument("--output", type=Path, required=True, help="Destination PNG strip or GIF")
    args = parser.parse_args()

    output_format = args.output.suffix.lower()
    if output_format not in {".png", ".gif"}:
        parser.error("Use a .png or .gif output path.")
    if args.sheet.resolve() == args.output.resolve() or (
        args.output.exists() and args.sheet.exists() and args.sheet.samefile(args.output)
    ):
        parser.error("Choose a separate file for the preview.")
    if not 1 <= args.fps <= 100:
        parser.error("--fps must be between 1 and 100.")

    try:
        with Image.open(args.sheet) as image:
            sheet = image.convert("RGBA")
    except OSError as error:
        parser.error(f"Could not read the sprite sheet. {error}")

    width, height = args.frame_size
    columns, leftover_width = divmod(sheet.width, width)
    rows, leftover_height = divmod(sheet.height, height)
    if leftover_width or leftover_height or not columns or not rows:
        parser.error("The sheet dimensions must be exact multiples of the frame size.")
    if not 0 <= args.row < rows or not 0 <= args.start < columns:
        parser.error("The selected row or starting column is outside the sheet.")
    count = args.count if args.count is not None else columns - args.start
    if args.start + count > columns:
        parser.error("The selected frames extend past the end of the row.")

    scaled_size = (width * args.scale, height * args.scale)
    frames = []
    top = args.row * height
    print(f"Grid: {columns} columns × {rows} rows, {width} × {height} pixels per frame.")
    for column in range(args.start, args.start + count):
        left = column * width
        frame = sheet.crop((left, top, left + width, top + height))
        bounds = frame.getchannel("A").getbbox()
        print(f"Row {args.row}, column {column}: alpha bounds {bounds if bounds else 'empty'}")
        frames.append(frame.resize(scaled_size, Image.Resampling.NEAREST))

    try:
        if output_format == ".png":
            gap = args.scale
            strip = Image.new("RGBA", (count * scaled_size[0] + (count - 1) * gap, scaled_size[1]))
            for index, frame in enumerate(frames):
                strip.paste(frame, (index * (scaled_size[0] + gap), 0))
            strip.save(args.output)
        else:
            background = Image.new("RGBA", scaled_size, "#4c4653")
            gif_frames = [Image.alpha_composite(background, frame).convert("RGB") for frame in frames]
            # GIF stores frame delays in hundredths of a second.
            duration = max(10, round(100 / args.fps) * 10)
            gif_frames[0].save(args.output, save_all=True, append_images=gif_frames[1:], duration=duration, loop=0)
    except OSError as error:
        parser.error(f"Could not write the preview. {error}")
    print(f"Saved {args.output}")


if __name__ == "__main__":
    main()
