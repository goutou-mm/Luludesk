param(
    [string]$OutputDir = 'D:\luludesk\assets\brand',
    [string]$Ink = '#14161A',
    [string]$Letters = 'Lu'
)
# Luludesk brand mark: white square, centered "Lu" wordmark.
# Produces PNGs (1024/512/256), a multi-size Windows ICO (classic DIB frames)
# and an editable SVG.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null

$inkColor = [System.Drawing.ColorTranslator]::FromHtml($Ink)
try { $fontFamily = [System.Drawing.FontFamily]::new('Segoe UI') }
catch { $fontFamily = [System.Drawing.FontFamily]::new('Arial') }

function New-LuBitmap([int]$size) {
    $bmp = [System.Drawing.Bitmap]::new($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
        $g.Clear([System.Drawing.Color]::White)
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality

        # Build each glyph separately so the tracking is identical at every size.
        # Segoe UI's default "Lu" pair nearly touches at 16px; +16em keeps it legible.
        $gapEm = 16.0
        $cursor = 0.0
        $fmt = [System.Drawing.StringFormat]::GenericDefault
        $combined = [System.Drawing.Drawing2D.GraphicsPath]::new()
        foreach ($ch in $Letters.ToCharArray()) {
            $p = [System.Drawing.Drawing2D.GraphicsPath]::new()
            $p.AddString($ch.ToString(), $fontFamily, [int][System.Drawing.FontStyle]::Bold,
                100.0, [System.Drawing.PointF]::new(0, 0), $fmt)
            $p.FillMode = [System.Drawing.Drawing2D.FillMode]::Winding
            $b = $p.GetBounds()
            $shift = [System.Drawing.Drawing2D.Matrix]::new(
                [single]1, [single]0, [single]0, [single]1, [single]($cursor - $b.X), [single]0)
            $p.Transform($shift)
            $shift.Dispose()
            $combined.AddPath($p, $false)
            $p.Dispose()
            $cursor += $b.Width + $gapEm
        }
        $combined.FillMode = [System.Drawing.Drawing2D.FillMode]::Winding
        $path = $combined
        $bounds = $path.GetBounds()

        # Optical sizing: small icons need the glyph to fill more of the canvas.
        $ratio = if ($size -le 32) { 0.82 } elseif ($size -le 64) { 0.78 } else { 0.72 }
        $scale = ($ratio * $size) / $bounds.Width
        $maxH = 0.58 * $size
        if (($bounds.Height * $scale) -gt $maxH) { $scale = $maxH / $bounds.Height }

        # Center the actual glyph bounds, not the font's em box (avoids uneven side bearings).
        $tx = $size / 2 - ($bounds.X + $bounds.Width / 2) * $scale
        $ty = $size / 2 - ($bounds.Y + $bounds.Height / 2) * $scale
        $m = [System.Drawing.Drawing2D.Matrix]::new(
            [single]$scale, [single]0, [single]0, [single]$scale, [single]$tx, [single]$ty)
        $path.Transform($m)

        $brush = [System.Drawing.SolidBrush]::new($inkColor)
        $g.FillPath($brush, $path)
        $brush.Dispose()
        $path.Dispose()
        return $bmp
    } finally {
        $g.Dispose()
    }
}

# ICO frame = BITMAPINFOHEADER + 32bpp BGRA XOR bitmap (bottom-up) + AND mask.
# Classic DIB frames are readable by GDI+, Inno Setup, Resource Hacker and VS.
function Get-DibFrame([System.Drawing.Bitmap]$bmp) {
    $n = $bmp.Width
    $stride = $n * 4
    $maskRow = [int]([Math]::Ceiling($n / 32.0) * 4)
    $xorLen = $stride * $n
    $maskLen = $maskRow * $n
    $buf = [byte[]]::new(40 + $xorLen + $maskLen)

    $hdr = [System.IO.MemoryStream]::new($buf, $true)
    $bwH = [System.IO.BinaryWriter]::new($hdr)
    $bwH.Write([uint32]40)                 # biSize
    $bwH.Write([int32]$n)                  # biWidth
    $bwH.Write([int32]($n * 2))            # biHeight: XOR + AND mask
    $bwH.Write([uint16]1)                  # biPlanes
    $bwH.Write([uint16]32)                 # biBitCount
    $bwH.Write([uint32]0)                  # BI_RGB
    $bwH.Write([uint32]($xorLen + $maskLen))
    $bwH.Write([int32]0); $bwH.Write([int32]0)
    $bwH.Write([uint32]0); $bwH.Write([uint32]0)
    $bwH.Flush(); $bwH.Dispose()

    $data = $bmp.LockBits([System.Drawing.Rectangle]::new(0, 0, $n, $n),
        [System.Drawing.Imaging.ImageLockMode]::ReadOnly,
        [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $line = [byte[]]::new($stride)
    for ($y = 0; $y -lt $n; $y++) {
        $ptr = [IntPtr]::Add($data.Scan0, $y * $data.Stride)
        [System.Runtime.InteropServices.Marshal]::Copy($ptr, $line, 0, $stride)
        [Array]::Copy($line, 0, $buf, 40 + ($n - 1 - $y) * $stride, $stride)
    }
    $bmp.UnlockBits($data)
    # AND mask stays all-zero: the 32bpp alpha channel already carries transparency.
    return ,$buf
}

$pngSizes = 1024, 512, 256
$icoSizes = 16, 24, 32, 48, 64, 128, 256
$allSizes = @($pngSizes) + @($icoSizes) | Select-Object -Unique
$bitmaps = @{}
foreach ($s in $allSizes) { $bitmaps[$s] = New-LuBitmap $s }

foreach ($s in $pngSizes) {
    $bitmaps[$s].Save((Join-Path $OutputDir "Luludesk-$s.png"),
        [System.Drawing.Imaging.ImageFormat]::Png)
}

$frames = [System.Collections.Generic.List[byte[]]]::new()
foreach ($s in $icoSizes) { $frames.Add((Get-DibFrame $bitmaps[$s])) }

$count = $frames.Count
$ms = [System.IO.MemoryStream]::new()
$bw = [System.IO.BinaryWriter]::new($ms)
$bw.Write([uint16]0)       # reserved
$bw.Write([uint16]1)       # type: icon
$bw.Write([uint16]$count)
$offset = 6 + 16 * $count
for ($i = 0; $i -lt $count; $i++) {
    $s = $icoSizes[$i]
    $len = $frames[$i].Length
    $dim = if ($s -ge 256) { [byte]0 } else { [byte]$s }
    $bw.Write($dim)          # width  (0 means 256)
    $bw.Write($dim)          # height
    $bw.Write([byte]0)       # palette colours
    $bw.Write([byte]0)       # reserved
    $bw.Write([uint16]1)     # planes
    $bw.Write([uint16]32)    # bits per pixel
    $bw.Write([uint32]$len)
    $bw.Write([uint32]$offset)
    $offset += $len
}
foreach ($f in $frames) { $bw.Write($f) }
$bw.Flush()
[IO.File]::WriteAllBytes((Join-Path $OutputDir 'Luludesk.ico'), $ms.ToArray())
$bw.Dispose()

$svg = @"
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="#FFFFFF"/>
  <text x="256" y="256" text-anchor="middle" dominant-baseline="central"
        textLength="396" lengthAdjust="spacing"
        font-family="Segoe UI, Arial, Helvetica, sans-serif" font-weight="700"
        font-size="320" fill="$Ink">$Letters</text>
</svg>
"@
[IO.File]::WriteAllText((Join-Path $OutputDir 'Luludesk.svg'), $svg, [System.Text.UTF8Encoding]::new($false))

foreach ($s in $allSizes) { $bitmaps[$s].Dispose() }
Get-ChildItem -LiteralPath $OutputDir -File | Sort-Object Name |
    Select-Object Name, Length | Format-Table -AutoSize | Out-String
