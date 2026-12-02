param(
    [string]$Root = 'D:\luludesk'
)
# Replaces every remaining upstream brand graphic with the Luludesk "Lu"
# wordmark.  The island mark SVG is exported as an SVG *path* (not <text>)
# so tools/render-island-tool-icons.mjs can re-render it through sharp
# without depending on an installed font.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

try { $fontFamily = [System.Drawing.FontFamily]::new('Segoe UI') }
catch { $fontFamily = [System.Drawing.FontFamily]::new('Arial') }

function New-LuPath {
    $gapEm = 16.0
    $cursor = 0.0
    $fmt = [System.Drawing.StringFormat]::GenericDefault
    $combined = [System.Drawing.Drawing2D.GraphicsPath]::new()
    foreach ($ch in 'Lu'.ToCharArray()) {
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
    return $combined
}

function Format-Num([single]$v) {
    return [string]::Format([Globalization.CultureInfo]::InvariantCulture, '{0:F2}', $v)
}

function Get-SvgPathData([System.Drawing.Drawing2D.GraphicsPath]$path) {
    $pts = $path.PathPoints
    $types = $path.PathTypes
    $sb = [System.Text.StringBuilder]::new()
    $i = 0
    while ($i -lt $pts.Count) {
        $kind = [int]$types[$i] -band 0x07
        $last = $i
        if ($kind -eq 0) {
            [void]$sb.Append('M' + (Format-Num $pts[$i].X) + ' ' + (Format-Num $pts[$i].Y))
            $i++
        } elseif ($kind -eq 1) {
            [void]$sb.Append(' L' + (Format-Num $pts[$i].X) + ' ' + (Format-Num $pts[$i].Y))
            $i++
        } elseif ($kind -eq 3) {
            if ($i + 2 -lt $pts.Count) {
                [void]$sb.Append(' C' + (Format-Num $pts[$i].X) + ' ' + (Format-Num $pts[$i].Y) +
                    ' ' + (Format-Num $pts[$i+1].X) + ' ' + (Format-Num $pts[$i+1].Y) +
                    ' ' + (Format-Num $pts[$i+2].X) + ' ' + (Format-Num $pts[$i+2].Y))
                $i += 3
                $last = $i - 1
            } else { $i++ }
        } else { $i++ }
        if ($last -lt $types.Count -and (([int]$types[$last]) -band 0x80) -ne 0) {
            [void]$sb.Append(' Z')
        }
    }
    return $sb.ToString()
}

# Scale the raw 100-unit glyph path into a centred square of $size px.
function Set-LuTransform([System.Drawing.Drawing2D.GraphicsPath]$path, [int]$size, [double]$ratio) {
    $b = $path.GetBounds()
    $scale = ($ratio * $size) / $b.Width
    $maxH = 0.58 * $size
    if (($b.Height * $scale) -gt $maxH) { $scale = $maxH / $b.Height }
    $tx = $size / 2 - ($b.X + $b.Width / 2) * $scale
    $ty = $size / 2 - ($b.Y + $b.Height / 2) * $scale
    $m = [System.Drawing.Drawing2D.Matrix]::new(
        [single]$scale, [single]0, [single]0, [single]$scale, [single]$tx, [single]$ty)
    $path.Transform($m)
    $m.Dispose()
}

function Save-LuPng([string]$file, [int]$size, [string]$ink, [string]$background, [double]$ratio) {
    $bmp = [System.Drawing.Bitmap]::new($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
        $bgColor = if ($background -eq '#00000000') { [System.Drawing.Color]::Transparent }
                   else { [System.Drawing.ColorTranslator]::FromHtml($background) }
        $g.Clear($bgColor)
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
        $p = New-LuPath
        Set-LuTransform $p $size $ratio
        $brush = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml($ink))
        $g.FillPath($brush, $p)
        $brush.Dispose()
        $p.Dispose()
        $bmp.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
        $g.Dispose()
        $bmp.Dispose()
    }
}

$islandDir = Join-Path $Root 'native-rebuild\platform\windows\dynamic_island\assets'
$identityDir = Join-Path $Root 'native-rebuild\packaging\notification-identity\Assets'

# White-on-transparent wordmark for the Dynamic Island toolbar (RCDATA 6209).
Save-LuPng (Join-Path $islandDir 'lume-mark-white.png') 256 '#FFFFFF' '#00000000' 0.72

# Path-only SVG: sharp/librsvg can render it without a font dependency.
$svgPath = New-LuPath
Set-LuTransform $svgPath 256 0.72
$d = Get-SvgPathData $svgPath
$svgPath.Dispose()
$svg = @"
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
  <!-- Luludesk "Lu" wordmark, exported as outlines from Segoe UI Bold.
       Kept as a path so sharp/librsvg renders it without a font dependency. -->
  <path fill="#FFFFFF" d="$d"/>
</svg>
"@
[IO.File]::WriteAllText((Join-Path $islandDir 'lume-mark-white.svg'), $svg, [System.Text.UTF8Encoding]::new($false))

# Sparse notification identity logos (square, white tile + dark ink).
Save-LuPng (Join-Path $identityDir 'Square44x44Logo.png') 44 '#14161A' '#FFFFFF' 0.82
Save-LuPng (Join-Path $identityDir 'Square150x150Logo.png') 150 '#14161A' '#FFFFFF' 0.72
Save-LuPng (Join-Path $identityDir 'StoreLogo.png') 50 '#14161A' '#FFFFFF' 0.82

Get-ChildItem -LiteralPath $islandDir -Filter 'lume-mark-white.*' | Select-Object Name, Length | Format-Table -AutoSize | Out-String
Get-ChildItem -LiteralPath $identityDir -Filter '*.png' | Select-Object Name, Length | Format-Table -AutoSize | Out-String
"SVG_PATH_LENGTH=$($d.Length)"
