---
name: pixel-sprite-art
description: Create, improve, animate, or integrate original pixel-art game sprites and user-provided sprite sheets. Use for character and NPC animations, directional movement, furniture and seated poses, tile and prop sprites, sprite-sheet exports, or pixel-art animation previews.
---

# Pixel sprite art

## Match the game

- Inspect the sprites, asset loader, animation definitions, and rendering settings. Record the native frame size, direction and frame order, animation timing, origin, and the scale used in the game. For a new project, choose a native resolution and palette that preserve the silhouette at the intended display size.
- Treat supplied frames as source art. Preserve their palette, proportions, and silhouettes when the task is to import or assemble them. Trace which image or frame each direction uses, including any intentional mirroring.
- Follow the engine's existing naming and layout conventions. Keep a consistent pivot across animation states. Use the ground contact point for characters or the established attachment point for props. Preserve transparent padding that positions the pivot within each cell.
- Review one frame in context before extending a new style to a whole sheet. Check it at native scale and at the scale players will actually see.

## Animate and layer

- Establish readable key poses before adding in-between frames. For walking and running, place the contact, passing, and lifted poses first. Keep step timing and foot placement consistent with the in-game speed to reduce sliding. Use a stronger stride and clearer weight shift for running while preserving the character's build.
- Check the silhouette in every direction. Preserve head and shoulder volume when turning sideways. For north-facing sprites, use the back of the hair and clothes, and show arms only where they would be visible around the torso. Check asymmetric clothing, accessories, and lighting before mirroring east to west.
- Move hair, loose fabric, and their shading with the underlying shapes. Let secondary motion lag the main pose slightly, then settle. Keep outline thickness and light direction consistent across frames. Compare the first and last frames at playback speed. For one-shot actions, hold the final pose and return to idle when the game calls for it.
- For a seated character, place the hips on the cushion and shorten the visible lower body. For a north-facing chair, check that the avatar's back and head meet the backrest. Layer the visible backrest over the appropriate body pixels. Test the result with every affected seat type and direction. Check the sit and stand transitions with the furniture in place.
- Keep motion, camera zoom, and animation playback separate where the engine allows. Verify the first and last frames when switching between idle, walk, run, and seated animations so the character's anchor stays steady.

## Export and verify

- Export game assets as lossless PNG with transparency when the loader expects it. Keep cell geometry and frame indexing consistent with the loader. If the task changes the sheet layout, update the loader and playback definitions together and check their normal in-game entry points.
- Preserve crisp pixels with nearest-neighbor sampling and integer scaling for enlarged previews. Increase the native art resolution only when the project needs additional detail. At the final scale, inspect edges, transparent borders, stray pixels, and whether the artwork still matches adjacent tiles and props.
- Review a frame strip for alignment and an animated preview for timing. Show the directions and animation states that changed. Include an in-game view when composition depends on a chair, desk, wall, or other object.
- Report the files changed, including frame dimensions and cadence when they matter. State which directions and actions were actually checked.

## Optional preview helper

Use `scripts/sprite_preview.py` for uniformly spaced sprite sheets without gutters. It requires Python 3 and Pillow. It reads a single row, prints the selected frames' alpha bounds, and writes either a transparent PNG strip or a GIF on a neutral background. Inspect the reported bounds for unexpected changes. A moving limb can legitimately change the bounds.

Run from this skill folder. Row and starting frame are zero-based. By default the helper selects the rest of the row.

```sh
python scripts/sprite_preview.py /path/to/run.png --frame-size 32 48 --row 2 --count 8 --scale 4 --fps 12 --output /path/to/run-east.gif
```
