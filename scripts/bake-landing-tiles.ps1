# One-off: bakes seamless landing-page tiles from the house art, mirroring
# prepareHouseTextures() in src/game/assets.ts (trim transparent margin, then
# crop the border so the tile repeats without seams).
Add-Type -AssemblyName System.Drawing

function Get-AlphaBox([System.Drawing.Bitmap]$bmp) {
  $minX = $bmp.Width; $minY = $bmp.Height; $maxX = -1; $maxY = -1
  for ($y = 0; $y -lt $bmp.Height; $y++) {
    for ($x = 0; $x -lt $bmp.Width; $x++) {
      if ($bmp.GetPixel($x, $y).A -gt 10) {
        if ($x -lt $minX) { $minX = $x }
        if ($x -gt $maxX) { $maxX = $x }
        if ($y -lt $minY) { $minY = $y }
        if ($y -gt $maxY) { $maxY = $y }
      }
    }
  }
  return @{ X = $minX; Y = $minY; W = ($maxX - $minX + 1); H = ($maxY - $minY + 1) }
}

function New-Cropped([System.Drawing.Bitmap]$src, $box, [int]$inset) {
  $w = $box.W - ($inset * 2)
  $h = $box.H - ($inset * 2)
  $out = New-Object System.Drawing.Bitmap($w, $h)
  $g = [System.Drawing.Graphics]::FromImage($out)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
  $dst = New-Object System.Drawing.Rectangle(0, 0, $w, $h)
  $srcRect = New-Object System.Drawing.Rectangle(($box.X + $inset), ($box.Y + $inset), $w, $h)
  $g.DrawImage($src, $dst, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  $g.Dispose()
  return $out
}

$outDir = Join-Path (Get-Location) 'public\assets\landing'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

# ── Floor: trim, then shave the 2px border → seamless plank tile ──
$floor = New-Object System.Drawing.Bitmap((Resolve-Path 'public\assets\house\cozy-house\floor.png').Path)
$box = Get-AlphaBox $floor
$tile = New-Cropped $floor $box 2
$tile.Save((Join-Path $outDir 'floor-tile.png'), [System.Drawing.Imaging.ImageFormat]::Png)
"floor  $($floor.Width)x$($floor.Height) -> trim $($box.W)x$($box.H) -> tile $($tile.Width)x$($tile.Height)"
$tile.Dispose(); $floor.Dispose()

# ── Wall: trim, stretch to 32x64, shave 3px each side → solid band ──
$wall = New-Object System.Drawing.Bitmap((Resolve-Path 'public\assets\house\cozy-house\wall-h.png').Path)
$wbox = Get-AlphaBox $wall
$stretched = New-Object System.Drawing.Bitmap(32, 64)
$g = [System.Drawing.Graphics]::FromImage($stretched)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
$g.DrawImage(
  $wall,
  (New-Object System.Drawing.Rectangle(0, 0, 32, 64)),
  (New-Object System.Drawing.Rectangle($wbox.X, $wbox.Y, $wbox.W, $wbox.H)),
  [System.Drawing.GraphicsUnit]::Pixel
)
$g.Dispose()
$band = New-Cropped $stretched @{ X = 0; Y = 0; W = 32; H = 64 } 0
$band2 = New-Object System.Drawing.Bitmap(26, 64)
$g2 = [System.Drawing.Graphics]::FromImage($band2)
$g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g2.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
$g2.DrawImage(
  $band,
  (New-Object System.Drawing.Rectangle(0, 0, 26, 64)),
  (New-Object System.Drawing.Rectangle(3, 0, 26, 64)),
  [System.Drawing.GraphicsUnit]::Pixel
)
$g2.Dispose()
$band2.Save((Join-Path $outDir 'wall-band.png'), [System.Drawing.Imaging.ImageFormat]::Png)
"wall   $($wall.Width)x$($wall.Height) -> trim $($wbox.W)x$($wbox.H) -> band $($band2.Width)x$($band2.Height)"
$band2.Dispose(); $band.Dispose(); $stretched.Dispose(); $wall.Dispose()
