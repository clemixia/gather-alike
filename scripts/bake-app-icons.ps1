# Builds the favicon / PWA icons from public/assets/logo/logo.png.
# Everything is scaled with nearest-neighbour by whole multiples of 48 so the
# pixel art stays crisp. Re-run this if the logo changes.
Add-Type -AssemblyName System.Drawing

$logoPath = (Resolve-Path 'public\assets\logo\logo.png').Path
$publicDir = (Resolve-Path 'public').Path

function Save-Icon {
  param(
    [string]$Name,
    [int]$Canvas,
    [int]$Art,
    [string]$Background = $null
  )

  $logo = New-Object System.Drawing.Bitmap($logoPath)
  $out = New-Object System.Drawing.Bitmap($Canvas, $Canvas)
  $g = [System.Drawing.Graphics]::FromImage($out)

  if ($Background) {
    $colour = [System.Drawing.ColorTranslator]::FromHtml($Background)
    $g.Clear($colour)
  }

  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
  $offset = [int](($Canvas - $Art) / 2)
  $g.DrawImage($logo, (New-Object System.Drawing.Rectangle($offset, $offset, $Art, $Art)))
  $g.Dispose()

  $target = Join-Path $publicDir $Name
  $out.Save($target, [System.Drawing.Imaging.ImageFormat]::Png)
  $bgLabel = if ($Background) { $Background } else { 'transparent' }
  Write-Host ("  {0,-24} {1}x{1}  art {2}px  bg {3}" -f $Name, $Canvas, $Art, $bgLabel)

  $out.Dispose()
  $logo.Dispose()
}

Write-Host 'Baking icons from public/assets/logo/logo.png (48x48):'

# Standard icons keep the transparent surround.
Save-Icon -Name 'pwa-192.png' -Canvas 192 -Art 192
Save-Icon -Name 'pwa-512.png' -Canvas 512 -Art 480

# Maskable needs an opaque fill and the art inside the centre safe zone.
Save-Icon -Name 'pwa-maskable-512.png' -Canvas 512 -Art 384 -Background '#fff7f8'

# Apple devices ignore transparency, so give this one the app background too.
Save-Icon -Name 'apple-touch-icon.png' -Canvas 180 -Art 144 -Background '#fff7f8'
